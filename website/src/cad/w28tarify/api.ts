/** Účty a licence firem (vlna 28): hlavní vypínač, účet s heslem (Supabase Auth), připojení k firmě klíčem a funkce databáze. Bez knihovny, jen fetch. */
import { tr } from "../i18n";
import { AUTH_STASH_KEY } from "../share-code";
import { noteKernelFail } from "../w28hlaseni/kernel-fails";
import { noteBug, quiet } from "../w28hlaseni/quiet";
import { billingConfig, SESSION_KEY } from "./config";

export type BillingState = "free" | "trial" | "active" | "grace" | "unpaid" | "blocked";
/** nezaplacená výzva; částka v haléřích, dny RRRR-MM-DD */
export type PayRequest = { symbol: number; plan: string; months: number; total: number; due_on: string; overdue: boolean };
export type Plan = { code: string; name: string; members: number | null; compute_minutes: number | null; storage_mb: number | null; share_days: number | null; file_mb: number | null; own_sheet: boolean };
export type BillingMe = {
  enabled: boolean;
  state?: BillingState;
  firm?: string | null;
  ordered?: string | null;
  /** null u stavu active = bez konce */
  until?: string | null;
  paid_until?: string | null;
  blocked_reason?: string | null;
  plan?: Plan;
  compute_used?: number;
  /** kontakt pro platby: jen on dostane `to_pay` a `account` */
  payer?: boolean;
  pay_contact?: string | null;
  to_pay?: PayRequest[];
  account?: string | null;
};

type Kind = "network" | "missing" | "auth" | "often" | "login" | "unconfirmed" | "exists" | "weak" | "same" | "link" | "email" | "key" | "full" | "tries" | "off" | "db" | "server";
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
      return tr("Přihlášení teď není dostupné.");
    case "auth":
      return tr("Přihlášení skončilo. Přihlaste se znovu.");
    case "often":
      return tr("Příliš mnoho pokusů za sebou. Počkejte minutu a zkuste to znovu.");
    case "login":
      return tr("E-mail nebo heslo nesedí.");
    case "unconfirmed":
      return tr("Nejdřív potvrďte svůj e-mail: klepněte na odkaz ve zprávě, kterou jsme vám poslali.");
    case "exists":
      return tr("Účet s tímto e-mailem už existuje. Přihlaste se.");
    case "weak":
      return tr("Heslo je moc jednoduché. Zvolte delší, aspoň 10 znaků.");
    case "same":
      return tr("Nové heslo je stejné jako dosavadní.");
    case "link":
      return tr("Odkaz z e-mailu už neplatí. Nechte si poslat nový.");
    case "email":
      return tr("Tento e-mail server nepřijal. Zkontrolujte adresu.");
    case "key":
      return tr("Tento firemní klíč neplatí. Zkontrolujte ho, nebo si ve firmě řekněte o nový.");
    case "full":
      return tr("Všechna místa v licenci firmy jsou obsazená.");
    case "tries":
      return tr("Dnes už bylo moc pokusů. Zkuste to zítra.");
    case "db":
      return tr(e.message); // vlastní hlášky databáze jsou česky
    default:
      return tr("Server požadavek nezpracoval. Zkuste to znovu.");
  }
}
/** odpověď serveru, která přijít neměla: ohlásí se sama. Jen co se volalo, stav a kód – žádný e-mail ani klíč. */
function broken(what: string, status: number, code: unknown): BillingError {
  noteKernelFail(`js.w28tarify.${what.split("?")[0]}`, `billing server: HTTP ${status} ${typeof code === "string" ? code.replace(/[^\w-]/g, "").slice(0, 60) : ""}`.trim());
  return new BillingError("server");
}
/** vlastní odpovědi databáze (raise); ostatní kódy jsou závada */
const OURS = new Set(["22023", "42501"]);

type Session = { access: string; refresh: string; exp: number; email: string };
const read = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    return s && typeof s.access === "string" && typeof s.refresh === "string" ? s : null;
  } catch (e) {
    noteBug(e, "w28tarify.read");
    return null;
  }
};
const write = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) {
    noteBug(e, "w28tarify.write"); // bez úložiště přihlášení nevydrží
  }
};

async function post(path: string, body: unknown, bearer?: string, method = "POST"): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const c = billingConfig();
  if (!c) throw new BillingError("missing");
  try {
    const r = await fetch(c.url + path, {
      method,
      headers: { apikey: c.key, Authorization: `Bearer ${bearer ?? c.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await r.text();
    let data: Record<string, unknown> | null = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      if (r.status < 300) throw broken(path, r.status, "not-json"); // jinak chybová stránka serveru; rozhodne stav odpovědi
    }
    return { status: r.status, data };
  } catch (e) {
    throw e instanceof BillingError ? e : new BillingError("network");
  }
}

function keep(d: Record<string, unknown> | null, email: string): string {
  const [access, refresh] = [d?.access_token, d?.refresh_token];
  if (typeof access !== "string" || typeof refresh !== "string") throw broken("session", 200, "no-token");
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
  throw OURS.has(code) ? new BillingError("db", code, String(r.data?.message ?? "")) : broken(fn, r.status, code);
}

/* ───────── stav pro stránku ───────── */
/** `on` = hlavní vypínač; vypnuto = nikde se nic neukazuje a nikam nic dalšího neposílá */
export type BillingSnap = { on: boolean; email: string | null; me: BillingMe | null; error: BillingError | null };
const EMPTY: BillingSnap = { on: false, email: null, me: null, error: null };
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
  emit({ ...EMPTY, on: snap.on });
}

/** Načte, co smí přihlášený. Chyba se nikde nehlásí; ukáže ji jen otevřená karta účtu. */
export async function loadMe(): Promise<void> {
  const email = read()?.email ?? null;
  try {
    const me = await rpc<BillingMe>("cad_billing_me");
    if (!me.enabled) return setOn(false); // vypnuto mezi dvěma dotazy na vypínač
    emit({ on: snap.on, email: read()?.email ?? null, me, error: null });
  } catch (e) {
    const error = e instanceof BillingError ? e : new BillingError("server");
    emit({ on: snap.on, email: read()?.email ?? null, me: email && error.kind === "network" ? snap.me : null, error });
  }
}

function setOn(on: boolean) {
  if (on === snap.on) return;
  // přihlášení v prohlížeči zůstává i při vypnutí, po zapnutí se pokračuje
  emit({ ...EMPTY, on, email: on ? (read()?.email ?? null) : null });
  if (on && snap.email) void loadMe();
}
/** Jak často se otevřená a viditelná stránka ptá na vypínač: změna v CRM se má projevit do minuty. */
const ASK = 45_000;
/** Bez odpovědi platí poslední stav jen tak dlouho, dokud nemůže být starší než minuta; potom vypnuto. */
const TRUST = 60_000;
/** Dokud v projektu není migrace (404), není co zapínat. */
const ASK_MISSING = 600_000;
export function startBilling(): () => void {
  if (!billingConfig()) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  let next = 0;
  let live = true;
  const ask = async () => {
    clearTimeout(timer);
    if (!live || document.hidden) return; // po návratu na stránku se zeptá visibilitychange
    let wait = ASK;
    try {
      const r = await post("/rest/v1/rpc/cad_billing_on", {});
      if (r.status === 404) wait = ASK_MISSING;
      if (r.status < 300 || r.status === 404) {
        last = Date.now();
        setOn((r.data as unknown) === true);
      } else throw broken("cad_billing_on", r.status, (r.data as { code?: unknown } | null)?.code);
    } catch (e) {
      noteBug(e, "w28tarify.ask");
      if (Date.now() - last >= TRUST - 10_000) setOn(false);
      else wait = 10_000;
    }
    next = Date.now() + wait;
    if (live) timer = setTimeout(() => void ask(), wait);
  };
  const back = () => void (!document.hidden && Date.now() >= next && ask());
  document.addEventListener("visibilitychange", back);
  void ask();
  return () => {
    live = false;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", back);
  };
}

/* ───────── účet ───────── */
const AUTH: Record<string, Kind> = {
  invalid_credentials: "login", email_not_confirmed: "unconfirmed", user_already_exists: "exists", email_exists: "exists", weak_password: "weak", same_password: "same",
  email_address_invalid: "email", email_address_not_authorized: "email", validation_failed: "email", bad_jwt: "link", session_not_found: "link", session_expired: "link",
};
async function auth(path: string, body: unknown, bearer?: string, method?: string): Promise<Record<string, unknown> | null> {
  const r = await post(`/auth/v1/${path}`, body, bearer, method);
  if (r.status >= 300) {
    const known = r.status === 429 ? "often" : AUTH[String(r.data?.error_code)];
    throw known ? new BillingError(known) : broken(path, r.status, r.data?.error_code);
  }
  return r.data;
}
const clean = (email: string) => email.trim().toLowerCase();
const back = () => `redirect_to=${encodeURIComponent(`${location.origin}${location.pathname}?ucet=1`)}`;

const JOIN: Kind[] = ["key", "full", "tries", "off"];
/** připojí přihlášený účet k firmě; kdo už v nějaké je, přejde do nové */
export async function join(key: string): Promise<void> {
  const r = await rpc<{ ok: boolean; reason?: Kind }>("cad_billing_join", { p_key: key });
  if (!r.ok) throw new BillingError(r.reason && JOIN.includes(r.reason) ? r.reason : "server");
  await loadMe();
}
/** firemní klíč z registrace, který se nepovedlo použít; formulář klíče ho převezme i s důvodem */
export let badKey: { key: string; error: unknown } | null = null;

export async function signIn(email: string, password: string): Promise<void> {
  keep(await auth("token?grant_type=password", { email: clean(email), password }), clean(email));
  await loadMe();
}
/** Založí účet. false = server chce nejdřív potvrdit e-mail odkazem. */
export async function signUp(email: string, password: string, key: string): Promise<boolean> {
  const d = await auth(`signup?${back()}`, { email: clean(email), password });
  if (!d?.access_token) return false;
  keep(d, clean(email));
  badKey = null;
  if (key.trim()) await join(key).catch((error) => (badKey = { key, error }));
  if (snap.email === null) await loadMe();
  return true;
}
export const forgot = async (email: string): Promise<void> => void (await auth(`recover?${back()}`, { email: clean(email) }));
/** Změna hesla: ověří dosavadní a odhlásí účet na ostatních zařízeních. */
export async function changePassword(old: string, password: string): Promise<void> {
  const email = read()?.email ?? "";
  const t = keep(await auth("token?grant_type=password", { email, password: old }), email);
  await auth("user", { password }, t, "PUT");
  await auth("logout?scope=others", {}, t).catch((e) => quiet(e, "w28tarify.others", null));
}

/**
 * Odkaz z e-mailu (skript stránky ho odložil z adresy). Nikdy sám nepřihlašuje: cizí odkaz by tak člověka nepozorovaně
 * přihlásil k cizímu účtu. Obnova hesla vrací klíč jen k nastavení nového hesla.
 */
export type MailLink = { kind: "reset"; token: string } | { kind: "confirmed" | "expired" };
/** odkaz platí, dokud ho formulář nepoužije; React může formulář před zobrazením vytvořit víckrát */
let link: MailLink | null = null;
export const dropMailLink = (): void => void (link = null);
export function takeMailLink(): MailLink | null {
  try {
    const h = sessionStorage.getItem(AUTH_STASH_KEY);
    if (!h) return link;
    sessionStorage.removeItem(AUTH_STASH_KEY);
    const p = new URLSearchParams(h.slice(1));
    const token = p.get("access_token");
    link = !token ? { kind: "expired" } : p.get("type") === "recovery" ? { kind: "reset", token } : { kind: "confirmed" };
    return link;
  } catch (e) {
    noteBug(e, "w28tarify.mailLink");
    return null;
  }
}
export async function resetPassword(token: string, password: string): Promise<void> {
  await auth("user", { password }, token, "PUT");
  await auth("logout?scope=global", {}, token).catch((e) => quiet(e, "w28tarify.global", null));
}
export async function deleteAccount(password: string): Promise<void> {
  const email = read()?.email ?? "";
  keep(await auth("token?grant_type=password", { email, password }), email); // zruší jen ten, kdo zná heslo
  await rpc("cad_billing_delete_me");
  signedOut();
}
/** `everywhere` = i na ostatních počítačích a telefonech */
export async function signOut(everywhere = false): Promise<void> {
  const s = read();
  if (everywhere && s) await auth("logout?scope=global", {}, (await token()) ?? undefined);
  signedOut();
  if (everywhere) return;
  // odhlášení platí i bez spojení; server jen zneplatní obnovovací klíč
  if (s) await post("/auth/v1/logout?scope=local", {}, s.access).catch((e) => quiet(e, "w28tarify.signOut", null));
}
