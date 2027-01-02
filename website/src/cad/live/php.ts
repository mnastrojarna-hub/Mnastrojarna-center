/**
 * Nouzový režim živé relace „omezené spojení“ (vlna 24, kolo 5 – K13, PHP-NOUZE + L10): přenos a úložiště přes
 * public/cad/share/store.php na webu (PHP 5.6.40 na Hosting90) – když služba Supabase Realtime nejde (síť bez WebSocketu,
 * výpadek služby). Dotazování po ~1 s: pomalejší, ale bez ztráty práce – neodeslané zprávy čekají ve frontě a odejdou
 * s dalším dotazem, příjem je od kurzoru (co uteklo během výpadku, přijde po obnovení; díry dorovná relace).
 *
 *  – PhpTransport / PhpRoom: jeden POST `?live=<téma>&k=<účastník>` = odeslání dávky + presence + příjem od kurzoru;
 *  – PhpStore: sloty `?live=slot&t=<téma>` – šifrovaná obálka pozvánky (zakladatel) a průběžný snímek relace (upravující);
 *  – MemoryStore: totéž v paměti pro testy (včetně kontroly tokenu).
 * Server nic nečte: zprávy, presence i sloty jsou šifrované v prohlížeči klíčem, který je jen v odkazu.
 */
import type { LiveConnState, LiveRoom, LiveTransport, PresenceState, WireMsg } from "./transport";
import { noteBug, quiet } from "../w28hlaseni/quiet";

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
const defFetch: FetchFn = (i, init) => fetch(i, init);

export type PhpRate = "fast" | "probe" | "off";
export type PhpTransportOptions = {
  /** adresa úložiště (`https://…/cad/share/`) */
  base: string;
  fetch?: FetchFn;
  /** dotazování v nouzovém režimu [ms] */
  pollMs?: number;
  /** řídké dotazování, když jde hlavní přenos (zjistí účastníky jen na PHP) [ms] */
  probeMs?: number;
  /** odeslání čekající dávky po [ms] */
  flushMs?: number;
  log?: (m: string) => void;
};
/** ovládání místnosti PHP pro AutoTransport */
export type PhpRoomCtl = {
  /** rychlost dotazování: fast = nouzový režim / souběh, probe = jen občas zjistit, kdo je jen na PHP, off = nedotazovat */
  setRate(r: PhpRate): void;
  /** přes co je tento účastník spojený (vidí ostatní – „sb“ = Supabase, „php“ = jen nouzový režim) */
  setVia(v: "sb" | "php"): void;
  /** účastníci, kteří jsou připojeni jen přes PHP (ne přes Supabase) */
  phpOnly(): string[];
  /** poslední úspěšný dotaz [ms epochy], 0 = žádný */
  lastOk(): number;
};
export type PhpRoom = LiveRoom & PhpRoomCtl;

const MAX_BATCH_BYTES = 900 * 1024;

export class PhpTransport implements LiveTransport {
  readonly kind = "php" as const;
  readonly base: string;
  private readonly f: FetchFn;
  readonly pollMs: number;
  readonly probeMs: number;
  readonly flushMs: number;
  readonly log: (m: string) => void;
  private rooms = new Set<PhpRoomImpl>();
  constructor(opts: PhpTransportOptions) {
    this.base = opts.base.replace(/\/?$/, "/");
    this.f = opts.fetch ?? defFetch;
    this.pollMs = opts.pollMs ?? 1000;
    this.probeMs = opts.probeMs ?? 8000;
    this.flushMs = opts.flushMs ?? 120;
    this.log = opts.log ?? (() => undefined);
  }
  /** @internal */
  request(topic: string, key: string, body: unknown, keepalive = false): Promise<Response> {
    return this.f(`${this.base}?live=${encodeURIComponent(topic)}&k=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", ...(keepalive ? { keepalive: true } : {}) });
  }
  state(): LiveConnState {
    let best: LiveConnState = "offline";
    for (const r of this.rooms) {
      const s = r.state();
      if (s === "online" || s === "limited") return "limited";
      if (s === "connecting") best = "connecting";
    }
    return best;
  }
  /**
   * Vstoupí do tématu: první dotaz (bez kurzoru) vrátí kurzor konce logu. Nejde-li úložiště (chybí PHP, starý skript bez
   * živé větve, síť), odmítne – AutoTransport pak nouzový režim nemá.
   */
  async join(topic: string, presenceKey: string, rate: PhpRate = "fast"): Promise<PhpRoom> {
    const r = new PhpRoomImpl(this, topic, presenceKey, rate);
    await r.first();
    this.rooms.add(r);
    return r.api;
  }
  /** @internal */
  drop(r: PhpRoomImpl) {
    this.rooms.delete(r);
  }
  close() {
    for (const r of [...this.rooms]) void r.leave();
    this.rooms.clear();
  }
}

class PhpRoomImpl {
  cursor: string | null = null;
  private queue: WireMsg[] = [];
  private meta: Record<string, unknown> | null = null;
  private metaDirty = false;
  private via: "sb" | "php" = "php";
  private raw: Record<string, { m: Record<string, unknown> | null; v: string }> = {};
  presence: PresenceState = {};
  private cbs = new Set<(m: WireMsg) => void>();
  private peerCbs = new Set<(p: PresenceState) => void>();
  private stateCbs = new Set<(s: LiveConnState) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dueAt = 0;
  private inflight = false;
  private left = false;
  private okAt = 0;
  private failSince = 0;
  private fails = 0;
  private st: LiveConnState = "connecting";
  readonly api: PhpRoom;
  constructor(
    readonly t: PhpTransport,
    readonly topic: string,
    readonly key: string,
    private rate: PhpRate,
  ) {
    this.api = {
      topic,
      send: async (msg) => {
        if (this.left) return false;
        this.queue.push(msg);
        if (this.queue.length > 5000) this.queue.splice(0, this.queue.length - 5000);
        this.schedule(this.t.flushMs);
        return true;
      },
      onMessage: (cb) => {
        this.cbs.add(cb);
        return () => void this.cbs.delete(cb);
      },
      track: (meta) => {
        this.meta = meta;
        this.metaDirty = true;
        this.schedule(this.rate === "fast" ? this.t.flushMs : 1500);
      },
      peers: () => this.presence,
      onPeers: (cb) => {
        this.peerCbs.add(cb);
        return () => void this.peerCbs.delete(cb);
      },
      state: () => this.state(),
      onState: (cb) => {
        this.stateCbs.add(cb);
        return () => void this.stateCbs.delete(cb);
      },
      leave: () => this.leave(),
      setRate: (r) => {
        if (this.rate === r) return;
        const was = this.rate;
        this.rate = r;
        if (r === "off") {
          if (this.timer) clearTimeout(this.timer);
          this.timer = null;
          this.dueAt = 0;
        } else this.schedule(was === "off" || r === "fast" ? 0 : this.interval());
      },
      setVia: (v) => {
        if (this.via === v) return;
        this.via = v;
        this.metaDirty = true; // ostatní uvidí změnu hned s dalším dotazem
        if (this.rate !== "off") this.schedule(this.rate === "fast" ? this.t.flushMs : 1500);
      },
      phpOnly: () => Object.entries(this.raw).filter(([k, v]) => k !== this.key && v.v !== "sb").map(([k]) => k),
      lastOk: () => this.okAt,
    };
  }
  state(): LiveConnState {
    return this.st;
  }
  private setState(s: LiveConnState) {
    if (this.st === s) return;
    this.st = s;
    for (const cb of this.stateCbs) cb(s);
  }
  private interval() {
    return this.rate === "fast" ? this.t.pollMs : this.t.probeMs;
  }
  /** první dotaz: kurzor konce logu (bez historie) – při chybě odmítne */
  async first() {
    const res = await this.t.request(this.topic, this.key, { c: null, v: this.via });
    const j = (await res.json().catch((bug0) => quiet(bug0, "php.j", null))) as { ok?: boolean; c?: string; p?: Record<string, { m: Record<string, unknown> | null; v: string }> } | null;
    if (!res.ok || !j?.ok || typeof j.c !== "string") throw new Error(`live php: ${res.status} ${(j as { error?: string } | null)?.error ?? ""}`.trim());
    this.cursor = j.c;
    // kdo je v relaci jen přes PHP, je známo hned po vstupu (AutoTransport přepne souběh dřív, než odejde první zpráva)
    this.applyPresence(j.p ?? {});
    this.okAt = Date.now();
    this.setState("limited");
    if (this.rate !== "off") this.schedule(this.rate === "fast" ? this.t.pollMs : 1500);
  }
  /** naplánuje dotaz nejpozději za `ms` (dřívější termín vyhrává) */
  private schedule(ms: number) {
    if (this.left || this.rate === "off") {
      if (this.rate === "off" && this.queue.length && !this.left) {
        /* fronta počká, až se rychlost zapne */
      }
      return;
    }
    const at = Date.now() + Math.max(0, ms);
    if (this.timer && this.dueAt <= at) return;
    if (this.timer) clearTimeout(this.timer);
    this.dueAt = at;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.dueAt = 0;
      void this.tick();
    }, Math.max(0, ms));
  }
  private async tick(): Promise<void> {
    if (this.left || this.rate === "off") return;
    if (this.inflight) {
      this.schedule(50);
      return;
    }
    this.inflight = true;
    // dávka zpráv do ~900 kB (zbytek v dalším dotazu hned za tímto)
    let bytes = 0;
    let n = 0;
    for (; n < this.queue.length; n++) {
      const sz = JSON.stringify(this.queue[n]).length;
      if (n > 0 && bytes + sz > MAX_BATCH_BYTES) break;
      bytes += sz;
    }
    const batch = this.queue.splice(0, n);
    const body: Record<string, unknown> = { c: this.cursor, v: this.via };
    if (batch.length) body.s = batch;
    if (this.metaDirty || this.meta) body.tr = this.meta;
    const sentMeta = this.metaDirty;
    this.metaDirty = false;
    let more = false;
    try {
      const res = await this.t.request(this.topic, this.key, body);
      const j = (await res.json().catch((bug0) => quiet(bug0, "php.j.2", null))) as { ok?: boolean; c?: string; m?: WireMsg[]; p?: Record<string, { m: Record<string, unknown> | null; v: string }>; more?: boolean } | null;
      if (!res.ok || !j?.ok || typeof j.c !== "string") throw new Error(`HTTP ${res.status}`);
      this.cursor = j.c;
      this.okAt = Date.now();
      this.failSince = 0;
      this.fails = 0;
      this.setState("limited");
      // presence dřív než zprávy: AutoTransport podle ní přepne souběh dřív, než odpoví na zprávu účastníka jen na PHP
      this.applyPresence(j.p ?? {});
      for (const m of j.m ?? []) if (m && typeof m === "object") for (const cb of this.cbs) cb(m);
      more = !!j.more;
    } catch (e) {
      // výpadek: dávka zpět na začátek fronty (nic se neztratí), další pokus s odstupem
      this.queue.unshift(...batch);
      if (sentMeta) this.metaDirty = true;
      this.fails++;
      if (!this.failSince) this.failSince = Date.now();
      this.setState(Date.now() - this.failSince > 15_000 ? "offline" : "connecting");
      this.t.log(`php ${this.topic}: ${(e as Error).message}`);
    } finally {
      this.inflight = false;
    }
    if (this.left) return;
    if (this.fails) this.schedule(Math.min(5000, 1000 * this.fails));
    else if (more || this.queue.length) this.schedule(more ? 0 : this.t.flushMs);
    else this.schedule(this.interval());
  }
  private applyPresence(p: Record<string, { m: Record<string, unknown> | null; v: string }>) {
    this.raw = p;
    const next: PresenceState = {};
    for (const [k, v] of Object.entries(p)) if (k !== this.key && v && v.m && typeof v.m === "object") next[k] = [{ ...v.m, phx_ref: `php:${k}` }];
    if (JSON.stringify(next) === JSON.stringify(this.presence)) return;
    this.presence = next;
    for (const cb of this.peerCbs) cb(next);
  }
  async leave(): Promise<void> {
    if (this.left) return;
    this.left = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.t.drop(this);
    // zbytek fronty + odchod (presence hned zmizí); nečeká se na odpověď
    const body: Record<string, unknown> = { c: this.cursor, v: this.via, bye: 1 };
    if (this.queue.length) body.s = this.queue.splice(0);
    try {
      await this.t.request(this.topic, this.key, body, JSON.stringify(body).length < 60_000);
    } catch (bug0) {
      noteBug(bug0, "php.leave");
      /* odchod bez sítě – presence zmizí sama po 12 s */
    }
    this.setState("offline");
  }
}

/* ───────────────────────── sloty (obálka pozvánky, průběžný snímek) ───────────────────────── */
/** úložiště slotů živé relace: šifrované bloby podle tématu; zápis jen se správným tokenem */
export interface LiveStore {
  get(topic: string): Promise<Uint8Array | null>;
  /** jako get, ale null jen když slot opravdu není; výpadek nebo odmítnutí úložiště vyhodí chybu */
  lookup?(topic: string): Promise<Uint8Array | null>;
  put(topic: string, data: Uint8Array, token: string, days: number, opts?: { keepalive?: boolean; /** jen přepsat platný slot a jeho platnost neprodloužit */ only?: boolean }): Promise<boolean>;
  del(topic: string, token: string): Promise<boolean>;
}

export class PhpStore implements LiveStore {
  readonly base: string;
  private readonly f: FetchFn;
  constructor(base: string, f?: FetchFn) {
    this.base = base.replace(/\/?$/, "/");
    this.f = f ?? defFetch;
  }
  async get(topic: string): Promise<Uint8Array | null> {
    try {
      const res = await this.f(`${this.base}?live=slot&t=${encodeURIComponent(topic)}`, { cache: "no-store" });
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    } catch (bug0) {
      noteBug(bug0, "php.get");
      return null;
    }
  }
  async lookup(topic: string): Promise<Uint8Array | null> {
    const res = await this.f(`${this.base}?live=slot&t=${encodeURIComponent(topic)}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`store ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  async put(topic: string, data: Uint8Array, token: string, days: number, opts: { keepalive?: boolean; only?: boolean } = {}): Promise<boolean> {
    try {
      const res = await this.f(`${this.base}?live=slot&t=${encodeURIComponent(topic)}&days=${Math.max(1, Math.min(10, Math.ceil(days)))}${opts.only ? "&only=1" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-Live-Token": token },
        body: data as BodyInit,
        cache: "no-store",
        ...(opts.keepalive && data.length < 60_000 ? { keepalive: true } : {}),
      });
      return res.ok;
    } catch (bug0) {
      noteBug(bug0, "php.put");
      return false;
    }
  }
  async del(topic: string, token: string): Promise<boolean> {
    try {
      const res = await this.f(`${this.base}?live=slot&t=${encodeURIComponent(topic)}&del=1`, { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Live-Token": token }, body: new Uint8Array(0) as BodyInit, cache: "no-store" });
      return res.ok;
    } catch (bug0) {
      noteBug(bug0, "php.del");
      return false;
    }
  }
}

/** sloty v paměti (testy): token se kontroluje jako na serveru, `down` = úložiště nedostupné */
export class MemoryStore implements LiveStore {
  slots = new Map<string, { data: Uint8Array; tok: string; exp: number }>();
  down = false;
  stats = { get: 0, put: 0, denied: 0 };
  async get(topic: string): Promise<Uint8Array | null> {
    this.stats.get++;
    if (this.down) return null;
    const s = this.slots.get(topic);
    return s && s.exp > Date.now() ? s.data.slice() : null;
  }
  async put(topic: string, data: Uint8Array, token: string, days: number, opts: { only?: boolean } = {}): Promise<boolean> {
    if (this.down) return false;
    const s = this.slots.get(topic);
    if (opts.only && !(s && s.exp > Date.now())) return false;
    if (s && s.tok !== token) {
      this.stats.denied++;
      return false;
    }
    this.stats.put++;
    this.slots.set(topic, { data: data.slice(), tok: token, exp: opts.only && s ? s.exp : Date.now() + days * 86_400_000 });
    return true;
  }
  async del(topic: string, token: string): Promise<boolean> {
    if (this.down) return false;
    const s = this.slots.get(topic);
    if (s && s.tok !== token) return false;
    this.slots.delete(topic);
    return true;
  }
}
