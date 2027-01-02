/**
 * Neočekávaná chyba stránky (HL28-03): výjimka mimo ošetřená místa, odmítnutý slib, pád vykreslení, ztráta 3D zobrazení
 * a karta, která zmizela bez zavření. Modul je bez DOM a bez závislosti na zbytku CADu, aby fungoval i tehdy, když se CAD nenačte.
 *
 * Obsah hlášení: druh, typ výjimky, místa v našem kódu (soubor:řádek:sloupec) a text jen u chyb samotného JavaScriptu, s
 * vynechaným obsahem uvozovek. Text ostatních výjimek může nést název dílu nebo souboru, proto se nepíše – když chybí i
 * místo v kódu, pošle se aspoň jeho otisk.
 */
import type { CadIssueReport } from "../issue-report";

export type PageErrorKind = "error" | "promise" | "render" | "webgl-lost" | "webgl-none" | "killed";
/** jen řetězce, dá se odložit do localStorage a nahlásit při dalším otevření */
export type PageError = { kind: PageErrorKind; version: string; name: string; text: string; at: string };

const CANCEL = /^(?:AbortError|CadCancelled|RunCancelled|DraftImportCancelled|MotionSuperseded)$/;
const NATIVE = /^(?:TypeError|ReferenceError|RangeError|SyntaxError|URIError|InternalError)$/;
/** hlášky prohlížeče, které nejsou závadou programu */
const BENIGN = /^ResizeObserver loop/;

/** kus programu se nestáhl: karta otevřená přes vydání nové verze, nebo výpadek připojení */
export const isMissingChunk = (e: unknown): boolean => {
  const o = (e ?? {}) as { name?: unknown; message?: unknown };
  return o.name === "ChunkLoadError" || /^(?:Loading (?:CSS )?chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)/i.test(String(o.message ?? ""));
};

/** místa v našem kódu: `chunk.js:1:2345` – bez domény, dotazu a cizích rozšíření */
export function ownFrames(stack: string, max = 6): string[] {
  const out: string[] = [];
  for (const m of stack.matchAll(/([a-z][a-z-]*):\/\/[^\s()]*?([\w.%[\]-]+\.(?:m?js|tsx?|wasm))(?:\?[^\s():]*)?:(\d+)(?::(\d+))?/gi)) {
    if (!/^(?:https?|blob)$/i.test(m[1])) continue;
    out.push(`${m[2]}:${m[3]}${m[4] ? `:${m[4]}` : ""}`);
    if (out.length >= max) break;
  }
  return out;
}
/** chyba bez souboru v zásobníku: aspoň odkud přišla (vložený skript stránky, vyhodnocený text, nativní volání, nic) */
function blindPlace(stack: string): string {
  const inline = /https?:\/\/[^\s():]+(?::\d+)?\/[^\s():]*:(\d+):(\d+)/i.exec(stack);
  if (inline) return `inline:${inline[1]}:${inline[2]}`;
  if (/<anonymous>|\beval\b/.test(stack)) return "anonymous";
  if (/\[native code\]|\(native\)/.test(stack)) return "native";
  return "no-stack";
}
/** otisk textu, který se nesmí poslat (může nést název dílu): stejná hláška = stejný otisk, dohledá se podle textů programu */
export function textPrint(msg: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < msg.length; i++) h = Math.imul(h ^ msg.charCodeAt(i), 0x01000193);
  return `msg#${(h >>> 0).toString(16).padStart(8, "0")}/${msg.length}`;
}
/** odmítnutí obyčejným objektem (typicky cizí doplněk prohlížeče): jen názvy jeho polí a číselný kód, hodnoty ne */
function shape(e: unknown, name: string): string {
  if (name !== "object" || !e || typeof e !== "object") return name;
  const o = e as Record<string, unknown>;
  // událost místo výjimky (skript, vlákno nebo obrázek se nenačetl): co se nenačetlo – jen druh prvku a jméno našeho souboru
  if ("isTrusted" in o && typeof o.type === "string") {
    const t = (o.target ?? {}) as { constructor?: { name?: unknown }; src?: unknown; href?: unknown };
    const file = /\/([\w.%[\]-]+\.(?:m?js|css|wasm))(?:\?.*)?$/i.exec(String(t.src || t.href || ""))?.[1] ?? "";
    return ["event", o.type.replace(/[^\w-]/g, ""), String(t.constructor?.name ?? "").replace(/[^\w]/g, ""), file].filter(Boolean).join(" ").slice(0, 90);
  }
  const keys = Object.keys(o).filter((k) => /^[a-z_]\w{0,19}$/i.test(k)).slice(0, 5).map((k) => (k === "code" && Number.isInteger(o[k]) ? `code:${String(o[k])}` : k));
  return `object ${keys.join(" ")}`.trim().slice(0, 60);
}
const foreign = (s: string) => /(?:chrome|moz|safari-web|safari|edge)-extension:\/\//i.test(s);

/** z výjimky udělá zápis; null = zrušení uživatelem, cizí rozšíření nebo neškodná hláška prohlížeče */
export function pageError(kind: PageErrorKind, e: unknown, version: string, where = ""): PageError | null {
  const o = (e && typeof e === "object" ? e : {}) as { name?: unknown; message?: unknown; stack?: unknown };
  const name = String(o.name ?? (e === null || e === undefined ? "none" : typeof e)).replace(/[^\w.-]/g, "").slice(0, 60) || "Error";
  const msg = String(o.message ?? (typeof e === "string" ? e : ""));
  if (CANCEL.test(name) || CANCEL.test(String((e as { constructor?: { name?: unknown } } | null)?.constructor?.name ?? "")) || BENIGN.test(msg)) return null;
  const stack = `${String(o.stack ?? "")}\n${where}`;
  const at = ownFrames(stack);
  if (!at.length && foreign(stack)) return null;
  const text = NATIVE.test(name) ? msg.replace(/(["'„“”‚‘’`]).*?["'“”‘’`]/g, "…").replace(/https?:\S+|blob:\S+/g, "url").slice(0, 200) : "";
  // bez místa v kódu by z hlášení nešlo nic poznat: pošle se otisk textu a původ zásobníku, text sám ne
  if (!at.length) return { kind, version, name: shape(e, name), text: text || (msg ? textPrint(msg) : "no-message"), at: blindPlace(stack) };
  return { kind, version, name, text, at: at.join(" < ") };
}

const EXPECTED: Record<PageErrorKind, string> = {
  error: "no unhandled exception in the page",
  promise: "no unhandled promise rejection in the page",
  render: "the application stays on screen",
  "webgl-lost": "the 3D view keeps its WebGL context",
  "webgl-none": "the 3D view starts with WebGL",
  killed: "the tab stays alive until the user closes it",
};

export function pageIssue(p: PageError): { fp: string; report: CadIssueReport } {
  const code = `page.${p.kind}`;
  return {
    fp: `${code}|${p.version}|${p.name}|${p.at || p.text}`,
    report: {
      kind: p.kind === "render" || p.kind === "killed" ? "blocker" : p.kind.startsWith("webgl") ? "friction" : "bug",
      source: "browser",
      version: p.version,
      operation: `page ${p.kind} · path=gui`,
      expected: EXPECTED[p.kind],
      actual: [code, p.name, p.text, p.at && `at ${p.at}`].filter(Boolean).join(" · "),
      code,
    },
  };
}

/** kontrola uloženého zápisu (localStorage může přepsat kdokoli) */
export function sanePageErrors(raw: unknown, max = 20): PageError[] {
  if (!Array.isArray(raw)) return [];
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && Object.hasOwn(EXPECTED, String((x as { kind?: unknown }).kind)))
    .slice(0, max)
    .map((x) => ({ kind: x.kind as PageErrorKind, version: s(x.version, 60) || "?", name: s(x.name, 60) || "Error", text: s(x.text, 200), at: s(x.at, 600) }));
}

// ── karta, která zmizela bez zavření ─────────────────────────────────────────────────────────────────────────────────
export type Beat = { t: number; v: string; visible: boolean };
export const BEAT_MS = 10_000;
/** starší než tohle už pád nedokazuje nic použitelného */
const BEAT_KEEP = 7 * 24 * 3600_000;

/**
 * Tep každé karty; běžné zavření ho smaže. Zbylý tep karty, která byla vidět, = pád karty, nedostatek paměti nebo vypnutý
 * počítač. Schovaná karta se nepočítá: tu telefon ukončuje běžně.
 */
export function deadBeats(beats: Record<string, Beat>, now: number): { dead: Beat[]; keep: Record<string, Beat> } {
  const dead: Beat[] = [];
  const keep: Record<string, Beat> = {};
  for (const [id, b] of Object.entries(beats)) {
    if (!b || typeof b.t !== "number" || typeof b.v !== "string" || now - b.t > BEAT_KEEP) continue;
    // viditelná karta tepe po 10 s; dvě minuty ticha pokryjí i dlouhý výpočet v hlavním vlákně
    if (now - b.t < 120_000 && now >= b.t) keep[id] = b;
    else if (b.visible) dead.push(b);
  }
  return { dead, keep };
}
