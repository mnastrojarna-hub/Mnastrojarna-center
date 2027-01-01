/**
 * Kdo úlohu posílá a kolik minut smí spotřebovat (SV28-02, TA28-04). Ostrý provoz: přihlášení do MCADu ověří databáze CADu a ta
 * také odečte minuty (`cad_server_take` nad `cad_billing_take_compute`). Místní režim: klíče uživatelů v souboru mimo repozitář,
 * uložené jen jako otisky, minuty počítá server sám.
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "./crypt";

export type Who = { user: string; firm: string; /** přednost tarifu */ priority: number; /** největší soubor [MB]; null = podle serveru */ fileMB: number | null; /** zbývající minuty; null = bez omezení */ minutes: number | null };
export type Denied = { denied: "login" | "firm" | "off" | "minutes" };
export interface Auth {
  who(token: string): Promise<Who | Denied>;
  /** odečte nejvýš `minutes` minut předem; vrací, kolik jich opravdu dostal */
  take(token: string, who: Who, job: string, minutes: number): Promise<number | Denied>;
  /** vrátí nevyužité minuty úlohy; opakované volání nic nezmění. false = zkusit později */
  settle(job: string, used: number): Promise<boolean>;
}
/** databáze neodpovídá – není to odmítnutí uživatele */
export class AuthDown extends Error {}

export const hashOf = (token: string): string => createHash("sha256").update(token).digest("hex");
const KEY = /^[\x21-\x7e]{16,4096}$/;

/* ───────── místní režim ───────── */
type LocalUser = { otisk: string; uzivatel: string; firma: string; minut?: number | null; prednost?: number; soubor_mb?: number | null };
const month = () => new Date().toISOString().slice(0, 7);
type Ledger = { month: string; used: Record<string, number>; jobs: Record<string, { firm: string; taken: number; done?: true }> };

export class LocalAuth implements Auth {
  private readonly ledger: string;
  constructor(private readonly file: string, dataDir: string) {
    this.ledger = path.join(dataDir, "minuty.json");
  }
  private users(): LocalUser[] {
    return fs.existsSync(this.file) ? (JSON.parse(fs.readFileSync(this.file, "utf8")) as { uzivatele: LocalUser[] }).uzivatele : [];
  }
  private read(): Ledger {
    const l = fs.existsSync(this.ledger) ? (JSON.parse(fs.readFileSync(this.ledger, "utf8")) as Ledger) : null;
    // nový měsíc začíná od nuly; rozběhlé úlohy zůstanou, aby se vyúčtovaly
    return l?.month === month() ? l : { month: month(), used: {}, jobs: Object.fromEntries(Object.entries(l?.jobs ?? {}).filter(([, j]) => !j.done)) };
  }
  async who(token: string): Promise<Who | Denied> {
    const h = hashOf(token);
    const u = this.users().find((x) => x.otisk === h);
    if (!u) return { denied: "login" };
    return { user: u.uzivatel, firm: u.firma, priority: u.prednost ?? 0, fileMB: u.soubor_mb ?? null, minutes: u.minut == null ? null : Math.max(0, u.minut - (this.read().used[u.firma] ?? 0)) };
  }
  async take(_t: string, who: Who, job: string, minutes: number): Promise<number | Denied> {
    const l = this.read();
    const got = who.minutes === null ? minutes : Math.min(minutes, who.minutes);
    if (got < 1) return { denied: "minutes" };
    l.used[who.firm] = (l.used[who.firm] ?? 0) + got;
    l.jobs[job] = { firm: who.firm, taken: got };
    writeAtomic(this.ledger, Buffer.from(JSON.stringify(l)));
    return got;
  }
  async settle(job: string, used: number): Promise<boolean> {
    const l = this.read();
    const j = l.jobs[job];
    if (!j || j.done) return true;
    l.used[j.firm] = Math.max(0, (l.used[j.firm] ?? 0) - Math.max(0, j.taken - used));
    l.jobs[job] = { ...j, done: true };
    writeAtomic(this.ledger, Buffer.from(JSON.stringify(l)));
    return true;
  }
}

/** přidá místního uživatele a vrátí jeho klíč; v souboru zůstane jen otisk */
export function addLocalUser(file: string, u: { user: string; firm: string; minutes: number | null }): string {
  const key = `mcad_${randomBytes(24).toString("base64url")}`;
  const cur = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as { uzivatele: LocalUser[] }) : { uzivatele: [] };
  cur.uzivatele.push({ otisk: hashOf(key), uzivatel: u.user, firma: u.firm, minut: u.minutes });
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeAtomic(file, Buffer.from(`${JSON.stringify(cur, null, 2)}\n`));
  return key;
}

/* ───────── databáze CADu ───────── */
type Row = { ok: boolean; reason?: string; user?: string; firm?: string; priority?: number; file_mb?: number | null; minutes?: number | null; taken?: number };

export class SupabaseAuth implements Auth {
  private readonly seen = new Map<string, { until: number; who: Who | Denied }>();
  constructor(private readonly o: { url: string; key: string; serverKey: string | null; fetch?: typeof fetch; now?: () => number }) {}
  private async rpc(name: string, token: string | null, body: unknown): Promise<unknown> {
    let r: Response;
    try {
      r = await (this.o.fetch ?? fetch)(`${this.o.url}/rest/v1/rpc/${name}`, { method: "POST", redirect: "error", headers: { apikey: this.o.key, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    } catch (e) {
      throw new AuthDown(`${name}: ${(e as Error).name}`);
    }
    if (r.status === 401 || r.status === 403) return { ok: false, reason: "login" };
    if (!r.ok) throw new AuthDown(`${name}: HTTP ${r.status}`);
    return r.json();
  }
  private denied(r: Row): Denied {
    return { denied: r.reason === "firm" || r.reason === "off" || r.reason === "minutes" ? r.reason : "login" };
  }
  async who(token: string): Promise<Who | Denied> {
    // přihlašovací klíč účtu je JWT; nic jiného do databáze neposílat
    if (!KEY.test(token) || token.split(".").length !== 3) return { denied: "login" };
    const now = (this.o.now ?? Date.now)();
    const h = hashOf(token);
    const hit = this.seen.get(h);
    if (hit && hit.until > now) return hit.who;
    const r = (await this.rpc("cad_server_who", token, {})) as Row;
    const who: Who | Denied = r.ok && r.user && r.firm ? { user: r.user, firm: r.firm, priority: r.priority ?? 0, fileMB: r.file_mb ?? null, minutes: r.minutes ?? null } : this.denied(r);
    if (this.seen.size > 5000) this.seen.clear();
    this.seen.set(h, { until: now + 30_000, who });
    return who;
  }
  async take(token: string, _who: Who, job: string, minutes: number): Promise<number | Denied> {
    const r = (await this.rpc("cad_server_take", token, { p_job: job, p_minutes: minutes })) as Row;
    this.seen.delete(hashOf(token));
    return r.ok && r.taken ? r.taken : this.denied(r);
  }
  async settle(job: string, used: number): Promise<boolean> {
    if (!this.o.serverKey) return true; // bez klíče serveru se minuty nevracejí
    try {
      return (await this.rpc("cad_server_settle", null, { p_key: this.o.serverKey, p_job: job, p_minutes: used })) === true;
    } catch (e) {
      if (e instanceof AuthDown) return false;
      throw e;
    }
  }
  /** řádek měření pro pozdější přehled v CRM */
  async load(row: unknown): Promise<void> {
    if (this.o.serverKey) await this.rpc("cad_server_load_add", null, { p_key: this.o.serverKey, p_row: row });
  }
}
