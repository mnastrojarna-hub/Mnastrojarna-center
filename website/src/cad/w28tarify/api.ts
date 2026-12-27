/** Spojení s tarify (vlna 28): přihlášení e-mailem s kódem (Supabase Auth) a funkce databáze. Bez knihovny, jen fetch. */
import { tr } from "../i18n";
import { billingConfig, SESSION_KEY } from "./config";

export type BillingState = "free" | "trial" | "active" | "grace" | "unpaid" | "blocked";
/** nezaplacená výzva; částka v haléřích, dny RRRR-MM-DD */
export type PayRequest = { symbol: number; plan: string; months: number; total: number; due_on: string; overdue: boolean };
export type Plan = { code: string; name: string; members: number | null; compute_minutes: number | null; storage_mb: number | null; share_days: number | null; file_mb: number | null; own_sheet: boolean };
export type BillingMe = {
  enabled: boolean;
  /** správce tarifů (majitel), ne správce firmy */
  admin?: boolean;
  state?: BillingState;
  firm?: string | null;
  firm_admin?: boolean;
  ordered?: string | null;
  until?: string | null;
  paid_until?: string | null;
  blocked_reason?: string | null;
  plan?: Plan;
  compute_used?: number;
  to_pay?: PayRequest[];
  account?: string | null;
};
export type Member = { email: string; role: "admin" | "member"; joined: boolean };
export type Firm = {
  id: string; name: string; ico: string | null; email: string; plan: string; state: BillingState; paid_until: string | null; trial_until: string | null;
  blocked_reason: string | null; members: number; overdue: number; to_pay: PayRequest[];
};
export type Payment = { ref: string; received_on: string; amount: number; symbol: number | null; problem: "symbol" | "castka" | "zaplaceno" | "zruseno" };
export type Overview = { enabled: boolean; account: string | null; plans: (Plan & { month_price: number | null })[]; firms: Firm[]; unmatched: Payment[] };

type Kind = "network" | "missing" | "auth" | "often" | "code" | "email" | "db" | "server";
export class BillingError extends Error {
  constructor(readonly kind: Kind, readonly sql = "", message: string = kind) {
    super(message);
  }
}
export function billingText(e: unknown): string {
  if (!(e instanceof BillingError)) return tr("Server požadavek nezpracoval. Zkuste to znovu.");
  switch (e.kind) {
    case "network":
      return tr("Server neodpovídá. Zkontrolujte připojení a zkuste to znovu.");
    case "missing":
      return tr("Tarify na serveru ještě nejsou připravené.");
    case "auth":
      return tr("Přihlášení skončilo. Přihlaste se znovu.");
    case "often":
      return tr("Příliš mnoho pokusů za sebou. Počkejte minutu a zkuste to znovu.");
    case "code":
      return tr("Kód nesedí nebo už neplatí. Zkontrolujte ho, nebo si nechte poslat nový.");
    case "email":
      return tr("Na tento e-mail se kód nepodařilo poslat. Zkontrolujte adresu.");
    case "db": {
      if (e.sql === "23505" && /^duplicate/.test(e.message)) return tr("Firma s tímto IČO nebo člověk s tímto e-mailem už v evidenci je.");
      if (e.sql === "23514") return tr("Zkontrolujte vyplněné údaje: název, e-mail a IČO (8 číslic).");
      // vlastní hlášky databáze jsou česky; počet lidí je jediné číslo, které se v nich mění
      const n = e.sql === "53400" ? /\d+/.exec(e.message)?.[0] : undefined;
      return n ? tr("Tarif dovoluje nejvýš {0} lidí", n) : tr(e.message);
    }
    default:
      return tr("Server požadavek nezpracoval. Zkuste to znovu.");
  }
}
/** vlastní odpovědi databáze (raise) a porušené meze údajů; ostatní kódy jsou závada */
const OURS = new Set(["22023", "42501", "53400", "23505", "23514"]);

type Session = { access: string; refresh: string; exp: number; email: string };
const read = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    return s && typeof s.access === "string" && typeof s.refresh === "string" ? s : null;
  } catch {
    return null;
  }
};
const write = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* bez úložiště přihlášení nevydrží */
  }
};

async function post(path: string, body: unknown, bearer?: string): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const c = billingConfig();
  if (!c) throw new BillingError("missing");
  try {
    const r = await fetch(c.url + path, {
      method: "POST",
      headers: { apikey: c.key, Authorization: `Bearer ${bearer ?? c.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await r.text();
    return { status: r.status, data: text ? JSON.parse(text) : null };
  } catch {
    throw new BillingError("network");
  }
}

function keep(d: Record<string, unknown> | null, email: string): string {
  const [access, refresh] = [d?.access_token, d?.refresh_token];
  if (typeof access !== "string" || typeof refresh !== "string") throw new BillingError("server");
  write({ access, refresh, exp: Date.now() + Number(d?.expires_in ?? 3600) * 1000, email: String((d?.user as { email?: string } | undefined)?.email ?? email) });
  return access;
}

/** platný přístupový klíč; `stale` = tento už server odmítl */
async function token(stale?: string): Promise<string | null> {
  const get = async () => {
    const s = read();
    if (!s) return null;
    if (s.access !== stale && s.exp - 60_000 > Date.now()) return s.access;
    const r = await post("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh });
    if (r.status < 300) return keep(r.data, s.email);
    if (r.status === 429 || r.status >= 500) throw new BillingError("network");
    signedOut();
    throw new BillingError("auth");
  };
  // obnovovací klíč je na jedno použití – dvě karty ho nesmějí použít najednou
  return typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(SESSION_KEY, get) : get();
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  let t = await token();
  let r = await post(`/rest/v1/rpc/${fn}`, args, t ?? undefined);
  if (r.status === 401 && t) {
    t = await token(t);
    r = await post(`/rest/v1/rpc/${fn}`, args, t ?? undefined);
    if (r.status === 401) {
      signedOut();
      throw new BillingError("auth");
    }
  }
  if (r.status < 300) return r.data as T;
  if (r.status === 404) throw new BillingError("missing");
  const code = String(r.data?.code ?? "");
  throw OURS.has(code) ? new BillingError("db", code, String(r.data?.message ?? "")) : new BillingError("server");
}

/* ───────── stav pro stránku ───────── */
export type BillingSnap = { email: string | null; me: BillingMe | null; error: BillingError | null };
const EMPTY: BillingSnap = { email: null, me: null, error: null };
let snap: BillingSnap = EMPTY;
const listeners = new Set<() => void>();
const emit = (s: BillingSnap) => {
  snap = s;
  for (const f of listeners) f();
};
export const billingSnap = (): BillingSnap => snap;
export const billingEmpty = (): BillingSnap => EMPTY;
export function onBilling(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function signedOut() {
  write(null);
  emit({ email: null, me: snap.me?.enabled ? { enabled: true, state: "free" } : null, error: null });
}

/** Načte, co smí přihlášený. Chyba se nikde nehlásí; ukáže ji jen otevřená karta Tarif. */
export async function loadMe(): Promise<void> {
  const email = read()?.email ?? null;
  try {
    const me = await rpc<BillingMe>("cad_billing_me");
    emit({ email: read()?.email ?? null, me, error: null });
  } catch (e) {
    const error = e instanceof BillingError ? e : new BillingError("server");
    emit({ email: read()?.email ?? null, me: email && error.kind === "network" ? snap.me : null, error });
  }
}
/** Po otevření aplikace: ptá se jen za přihlášeného. */
export const startBilling = (): void => void (billingConfig() && read() && loadMe());

export async function sendCode(email: string): Promise<void> {
  const r = await post("/auth/v1/otp", { email: email.trim().toLowerCase(), create_user: true });
  if (r.status >= 300) throw new BillingError(r.status === 429 ? "often" : r.status >= 500 ? "server" : "email");
}
export async function signIn(email: string, code: string): Promise<void> {
  const mail = email.trim().toLowerCase();
  const r = await post("/auth/v1/verify", { type: "email", email: mail, token: code.replace(/\s/g, "") });
  if (r.status >= 300) throw new BillingError(r.status === 429 ? "often" : r.status >= 500 ? "server" : "code");
  keep(r.data, mail);
  await loadMe();
}
export async function signOut(): Promise<void> {
  const s = read();
  signedOut();
  // odhlášení platí i bez spojení; server jen zneplatní obnovovací klíč
  if (s) await post("/auth/v1/logout?scope=local", {}, s.access).catch(() => undefined);
}
