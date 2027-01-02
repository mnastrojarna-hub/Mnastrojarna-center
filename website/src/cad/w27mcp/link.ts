/**
 * Odkaz „otevřít a přepočítat v MCADu“ (vlna 27, PL26-01). Vzdálený MCP server model nepočítá: skript asistenta zašifruje,
 * uloží do slotu na webu (public/cad/share/store.php) a vrátí krátký odkaz `/cad#m=<kód>`. MCAD v prohlížeči skript
 * vyzvedne, přepočítá vlastním jádrem a výsledek (jen text protokolu a počty) uloží šifrovaně do druhého slotu; nástroj
 * `stav` ho tam přečte.
 *
 *  – kód má 22 znaků base58 (≈ 128 bitů) z generátoru náhodných čísel: klíče z něj odvodí rychlé HKDF (na rozdíl od
 *    desetimístných kódů sdílení, které potřebují pomalé PBKDF2 – to by server za svůj časový limit nestihl);
 *  – úložiště vidí jen názvy slotů a šifrované bajty; kód je jen za `#`, prohlížeč ho serveru neposílá;
 *  – výsledek zapisuje prohlížeč držitele odkazu. Server ho nemůže ověřit, proto ho nikdy nevydává za HOTOVO
 *    (tools.ts – `verified` zůstává 0).
 *  – když úložiště neběží, skript se vejde do delšího odkazu `/cad#k=<data>`; výsledek se pak zpět nevrací.
 */
import { aesKey, b64u, concatBytes, fromUtf8, pack, randomB58, seal, unb64u, unseal, utf8 } from "../live/crypto";
import type { LiveStore } from "../live/php";
import { SHARE_CODE_CLASS } from "../share-code";
import { noteBug, quiet } from "../w28hlaseni/quiet";
import type { Verdict } from "../w28vazba/zaver-vypoctu";
import { checkWork, type WorkState } from "../w28vazba/prubeh";
import { checkLimit, type PlanLimit } from "../w28tarify/limit-check";

export const JOB_CODE_LEN = 22;
/** nejdelší skript, který server i prohlížeč přijmou [znaky / řádky] */
export const SCRIPT_MAX = 100_000;
export const SCRIPT_LINES_MAX = 1_000;
/** platnost skriptu a výsledku ve slotech [dny] (strop úložiště je 10) */
export const JOB_DAYS = 10;
/** nejdelší vložený odkaz (#k=…); delší adresy aplikace na telefonu ořezávají */
export const INLINE_MAX = 6_000;
export const SITE = "https://www.mnastrojarna.cz";

export type ScriptJob = { v: 1; script: string; title: string; lang: "cs" | "en" | "de"; at: number };
export type JobResult = {
  v: 1;
  state: "waiting" | "running" | "done" | "failed";
  at: number;
  /** ZV28-04: průběh, který stránka hlásí po dobu výpočtu; `beat` = kdy naposled */
  work?: WorkState;
  beat?: number;
  /** AU28-11, jen state=running: soubory a odkazy, které už hotové jsou */
  ready?: string[];
  /** jen state=done / failed */
  ok?: boolean;
  /** neprošel / prošel s otevřenými body / prošel (starší stránka ho neposílá) */
  verdict?: Verdict;
  /** otevřené body běhu jsou jen závěry výpočtů: návrh nevyhovuje / číslo je orientační */
  calc?: "bad" | "rough";
  counts?: { ok: number; warnings: number; errors: number };
  /** řádek J enginu v prohlížeči (stav zakázky) */
  j?: string;
  /** protokol MCAD/1 (zkrácený) */
  text?: string;
  documents?: { name: string; kind: string }[];
  files?: { name: string; bytes: number }[];
  version?: string;
  /** ZV28-08: PNG místa chyby (base64), jen když skript obsahoval `ukázat chybu` */
  shot?: string;
  /** hranice tarifu, na které běh narazil (AG28-07) */
  limits?: PlanLimit[];
};

const LABEL = "mncad-mcp-v1";
const CODE = new RegExp(`^${SHARE_CODE_CLASS}{${JOB_CODE_LEN}}$`);
export const isJobCode = (s: string): boolean => CODE.test(s);
export const newJobCode = (): string => randomB58(JOB_CODE_LEN);

export type JobKeys = { script: string; result: string; key: CryptoKey; scriptToken: string; resultToken: string };
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

export async function jobKeys(code: string): Promise<JobKeys> {
  if (!isJobCode(code)) throw new Error("bad code");
  const base = await crypto.subtle.importKey("raw", utf8(code) as BufferSource, "HKDF", false, ["deriveBits"]);
  const ex = async (label: string, bytes: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: utf8(LABEL) as BufferSource, info: utf8(label) as BufferSource }, base, bytes * 8));
  const [s, r, k, st, rt] = await Promise.all([ex("script", 24), ex("result", 24), ex("key", 32), ex("script token", 32), ex("result token", 32)]);
  return { script: `m-${b64u(s)}`, result: `v-${b64u(r)}`, key: await aesKey(k), scriptToken: hex(st), resultToken: hex(rt) };
}

export const jobLink = (code: string, site = SITE): string => `${site}/cad#m=${code}`;

const sealObj = async (k: JobKeys, v: unknown, aad: string) => seal(k.key, await pack(utf8(JSON.stringify(v))), `${LABEL} ${aad}`);
async function openObj<T>(k: JobKeys, b: Uint8Array | null, aad: string): Promise<T | null> {
  const p = b ? await unseal(k.key, b, `${LABEL} ${aad}`) : null;
  if (!p) return null;
  try {
    return JSON.parse(fromUtf8(await unpackMax(p))) as T;
  } catch (bug0) {
    noteBug(bug0, "link.openObj");
    return null;
  }
}

/** úložiště odkazů neodpovídá (výpadek, omezení) – neříká nic o platnosti kódu */
export class StoreDown extends Error {}
const TRIES = 3;
/** další pokus jen do této doby od začátku [ms] – odpověď serveru má vlastní časový limit */
const RETRY_MS = 6_000;
const pause = (i: number) => new Promise<void>((r) => setTimeout(r, 250 * 3 ** i));
/** obsah slotu; null = slot není nebo nejde rozšifrovat, výpadek úložiště ani po opakování = StoreDown (jednou se hlásil jako neznámý kód) */
async function readSlot<T>(store: LiveStore, k: JobKeys, topic: string, aad: string): Promise<T | null> {
  const t0 = Date.now();
  let bad: unknown = null;
  for (let i = 0; i < TRIES && (!i || Date.now() - t0 < RETRY_MS); i++) {
    if (i) await pause(i - 1);
    try {
      const b = store.lookup ? await store.lookup(topic) : await store.get(topic);
      return b ? await openObj<T>(k, b, aad) : null;
    } catch (e) {
      bad = e;
    }
  }
  noteBug(bad, "link.readSlot");
  throw new StoreDown("store down");
}

/** rozbalení se stropem: obsah slotu i odkazu může být cizí a malý balík by jinak zaplnil paměť serveru */
const UNPACK_MAX = 1_000_000;
async function unpackMax(b: Uint8Array): Promise<Uint8Array> {
  if (b[0] !== 1) return b.subarray(1);
  const rd = new Blob([b.subarray(1) as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  for (let n = 0; ; ) {
    const { done, value } = await rd.read();
    if (done) return concatBytes(...parts);
    n += value.length;
    if (n > UNPACK_MAX) {
      void rd.cancel().catch((bug0) => quiet(bug0, "link.unpackMax", undefined));
      throw new Error("too big");
    }
    parts.push(value);
  }
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
/** tvar skriptu z cizích rukou (odkaz může vyrobit kdokoli) – neplatný = null */
export function checkJob(v: unknown): ScriptJob | null {
  const o = v as Partial<ScriptJob> | null;
  if (!o || typeof o !== "object" || o.v !== 1 || typeof o.script !== "string" || !o.script.trim() || o.script.length > SCRIPT_MAX) return null;
  return { v: 1, script: o.script, title: str(o.title, 120), lang: o.lang === "en" || o.lang === "de" ? o.lang : "cs", at: Number(o.at) || 0 };
}
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
export function checkResult(v: unknown): JobResult | null {
  const o = v as Partial<JobResult> | null;
  if (!o || typeof o !== "object" || o.v !== 1 || !["waiting", "running", "done", "failed"].includes(String(o.state))) return null;
  const list = <T,>(x: unknown, f: (y: Record<string, unknown>) => T): T[] => (Array.isArray(x) ? x.slice(0, 50).filter((y) => y && typeof y === "object").map((y) => f(y as Record<string, unknown>)) : []);
  const work = o.state === "running" ? checkWork(o.work) : null;
  const limits = list(o.limits, checkLimit).filter((x): x is PlanLimit => !!x);
  return {
    v: 1,
    state: o.state!,
    at: n(o.at),
    ...(work ? { work, beat: n(o.beat) } : {}),
    ...(o.state === "running" && Array.isArray(o.ready) && o.ready.length ? { ready: o.ready.slice(0, 20).filter((x) => typeof x === "string").map((x) => str(x, 300).replace(/\s+/g, " ")) } : {}),
    ...(typeof o.ok === "boolean" ? { ok: o.ok } : {}),
    ...(o.verdict === "passed" || o.verdict === "open" || o.verdict === "failed" ? { verdict: o.verdict } : {}),
    ...(o.calc === "bad" || o.calc === "rough" ? { calc: o.calc } : {}),
    ...(o.counts && typeof o.counts === "object" ? { counts: { ok: n(o.counts.ok), warnings: n(o.counts.warnings), errors: n(o.counts.errors) } } : {}),
    ...(o.j ? { j: str(o.j, 300).replace(/\s+/g, " ") } : {}),
    ...(o.text ? { text: str(o.text, 12_000) } : {}),
    documents: list(o.documents, (d) => ({ name: str(d.name, 120), kind: str(d.kind, 20) })),
    files: list(o.files, (f) => ({ name: str(f.name, 160), bytes: n(f.bytes) })),
    ...(o.version ? { version: str(o.version, 60) } : {}),
    ...(limits.length ? { limits } : {}),
    ...(typeof o.shot === "string" && o.shot.length < 420_000 && /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(o.shot) ? { shot: o.shot } : {}),
  };
}

/** server: uloží skript a slot výsledku „čeká“; false = úložiště neběží nebo odmítlo */
export async function putJob(store: LiveStore, code: string, job: ScriptJob): Promise<boolean> {
  const k = await jobKeys(code);
  const [a, b] = await Promise.all([
    store.put(k.script, await sealObj(k, job, "script"), k.scriptToken, JOB_DAYS),
    store.put(k.result, await sealObj(k, { v: 1, state: "waiting", at: job.at } satisfies JobResult, "result"), k.resultToken, JOB_DAYS),
  ]);
  return a && b;
}
export async function getJob(store: LiveStore, code: string): Promise<ScriptJob | null> {
  const k = await jobKeys(code);
  return checkJob(await readSlot(store, k, k.script, "script"));
}
/** výsledek platí nejdéle do konce platnosti odkazu – zápis ji neprodlužuje */
export async function putResult(store: LiveStore, code: string, r: JobResult, tries = TRIES): Promise<boolean> {
  const k = await jobKeys(code);
  const data = await sealObj(k, r, "result");
  // bez doručeného výsledku by asistent čekal na `stav` marně
  for (let i = 0; i < tries; i++) {
    if (i) await pause(i - 1);
    if (await store.put(k.result, data, k.resultToken, JOB_DAYS, { only: true })) return true;
  }
  return false;
}
export async function getResult(store: LiveStore, code: string): Promise<JobResult | null> {
  const k = await jobKeys(code);
  return checkResult(await readSlot(store, k, k.result, "result"));
}

/* ───────── vložený odkaz (úložiště neběží) ───────── */
const sum = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource)).subarray(0, 6);
export async function inlineLink(job: ScriptJob, site = SITE): Promise<string | null> {
  const p = await pack(utf8(JSON.stringify(job)));
  const url = `${site}/cad#k=${b64u(concatBytes(await sum(p), p))}`;
  return url.length <= INLINE_MAX ? url : null;
}
export async function readInline(data: string): Promise<ScriptJob | null> {
  try {
    const b = unb64u(data);
    const p = b.subarray(6);
    if (p.length < 2 || p.length > 64_000 || b64u(await sum(p)) !== b64u(b.subarray(0, 6))) return null;
    return checkJob(JSON.parse(fromUtf8(await unpackMax(p))));
  } catch (bug0) {
    noteBug(bug0, "link.readInline");
    return null;
  }
}

export type ScriptLink = { code: string } | { data: string };
/** `#m=…` / `#k=…` z adresy, celého odkazu nebo samotného kódu */
export function parseScriptLink(text: string): ScriptLink | null {
  const t = text.trim();
  const m = new RegExp(`#m=(${SHARE_CODE_CLASS}{${JOB_CODE_LEN}})(?![0-9A-Za-z])`).exec(t);
  if (m) return { code: m[1] };
  const k = /#k=([A-Za-z0-9_-]{16,})/.exec(t);
  return k ? { data: k[1] } : null;
}
export const scriptHash = (l: ScriptLink): string => ("code" in l ? `#m=${l.code}` : `#k=${l.data}`);
export const loadScriptJob = (store: LiveStore, l: ScriptLink): Promise<ScriptJob | null> => ("code" in l ? getJob(store, l.code) : readInline(l.data));
