/**
 * Vlna 25 kolo 9 (stopa msg): pravdivost předávací zprávy a hlavičky J (cizí agent kola 8 T02–T05, ověření kola 8 P3).
 *
 *  1. **Odkaz.** Zpráva uvádí skutečný odkaz dokumentu – i u BLOKOVÁNO (sdílený odkaz a QR na listu existují, předání je
 *     jen neuvolní). Dřív „Odkaz: žádný“, protože brána QR a výstupy předání u BLOKOVÁNO neběží. Řádek říká, zda je odkaz
 *     ověřený jako příjemce, a proč se nepředává (BLOKOVÁNO / starší stav / sdílený dříve, v tomto předání neověřen).
 *  2. **Otevřené body.** Hlavička J `open=` a seznam „Otevřené body (N)“ ve zprávě jsou TENTÝŽ seznam: body předání
 *     a každé ✗ / ⚠ běhu, které předání neshrnuje (souhrnné kódy `handover.*` a body, jejichž text předání převzalo, se
 *     nepočítají dvakrát; trvalé BLOKOVÁNO je prvním bodem předání, ne bodem navíc).
 *  3. **Razítko.** Výchozí údaje razítka z Nastavení firmy (drsnost, hrany, nepředepsané), které zadání neuvádí, zpráva
 *     vypíše výslovně jako výchozí hodnoty firmy (rozhodnutí v poznámkách stopy: nejde o kótu potřebnou pro geometrii – R23
 *     se jich netýká, stav HOTOVO se nemění, ale zpráva o nich nemlčí).
 *  4. **Zástupná hodnota.** Rozměr modelu, který agent poctivě označil `kóta aN doplní zákazník` / `odhad`, je ve zprávě
 *     jednou – jako otázka; A21 ho už nevypíše znovu jako „doplněno agentem“.
 */
import { tr } from "../i18n";
import { linkOkAt } from "../w25verd17/link-ok";
import type { Entry } from "../engine/protocol-types";
import type { CadDoc } from "../types";
import { coveredByOpen } from "../w25msg2/open-dedup";

/* ───────────────────────── 1. odkaz ───────────────────────── */

/** proč odkaz zpráva nepředává: blocked = předání BLOKOVÁNO, stale = ukazuje starší stav, earlier = sdílený dříve, v tomto předání neověřen */
export type LinkHeld = "blocked" | "stale" | "earlier";
export type MsgLink = { url: string; verified: boolean; held?: LinkHeld };

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** odkaz ověřený jako příjemce v tomto běhu (`= … link url=… ok=1` po posledním ✗ / ⚠ odkazu) */
export function linkVerifiedIn(entries: readonly Entry[], url: string, kvUrl: (u: string) => string): boolean {
  const re = new RegExp(`\\burl=${escRe(kvUrl(url))}(\\s|$)`);
  let ok = -1;
  let bad = -1;
  entries.forEach((e, i) => {
    if (e.level === "measure" && e.code === "link" && /\bok=1\b/.test(e.text) && re.test(e.text) && linkOkAt(entries, i)) ok = i; // kolo 17 (verd, AG17-11)
    if (e.code === "share.link-broken" || e.code === "share.stale" || e.code === "share.link-unverified") bad = i;
  });
  return ok >= 0 && ok > bad;
}

/**
 * Odkaz pro zprávu, když předání žádný nepředalo (BLOKOVÁNO, předat bez `odkaz` a bez QR): poslední odkaz tohoto procesu
 * na tentýž dokument, jinak QR na listu (u BLOKOVÁNO brána QR neběží), jinak odkaz zakázky z dřívějšího procesu.
 */
export async function messageLinkFallback(a: {
  doc: CadDoc;
  state: string;
  entries: readonly Entry[];
  /** kolo 15 (drw6): úložiště běhu – ověření z dřívějšího běhu platí jen pro totéž úložiště */
  store?: string | null;
}): Promise<MsgLink | null> {
  const [{ lastShareLink }, { jobLinkOf, sheetQrUrls }, { linkKvUrl }, { shareStaleText }] = await Promise.all([import("../engine/share-out"), import("./job-link"), import("../engine/share-content"), import("../share-stale")]);
  const own = lastShareLink();
  const mine = own && !own.revoked && own.name === a.doc.name ? own : null;
  const job = jobLinkOf(a.doc);
  const url = mine?.url ?? (a.state === "blokovano" ? sheetQrUrls(a.doc)[0] : undefined) ?? (job && job.name === a.doc.name ? job.url : undefined);
  if (!url) return null;
  // vlna 25 kolo 12 (mcpx): i ověření z dřívějšího procesu zakázky, když se obsah od něj nezměnil
  const verified = linkVerifiedIn(a.entries, url, linkKvUrl) || (await (await import("../w25mcpx/link-verified-mark")).verifiedEarlier(a.doc, url, a.store));
  const stale = mine?.url === url && mine.snap ? !!shareStaleText(mine.snap, a.doc) : false;
  const earlier = !mine || mine.url !== url;
  const held: LinkHeld | undefined = a.state === "blokovano" ? "blocked" : stale ? "stale" : earlier && !verified ? "earlier" : undefined;
  return { url, verified, ...(held ? { held } : {}) };
}

/** řádek „Odkaz:“ předávací zprávy */
export function linkLine(l: MsgLink | null | undefined): string {
  if (!l?.url) return tr("Odkaz: žádný");
  if (l.held === "blocked")
    return l.verified
      ? tr("Odkaz: {0} – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn (stav BLOKOVÁNO)", l.url)
      : tr("Odkaz: {0} – neověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn (stav BLOKOVÁNO)", l.url);
  if (l.held === "stale") return tr("Odkaz: {0} – ukazuje starší stav dokumentu; k předání neuvolněn", l.url);
  if (l.held === "earlier") return tr("Odkaz: {0} – sdílený dříve v zakázce; v tomto předání neověřen jako příjemce", l.url);
  if (!l.verified) return tr("Odkaz: {0} – NEOVĚŘEN jako příjemce; k předání neuvolněn", l.url);
  return tr("Odkaz: {0}", l.url);
}

/* ───────────────────────── 2. otevřené body ───────────────────────── */

/** souhrnné kódy předání – jejich obsah je v bodech předání (open), ne bod navíc */
const SUMMARY = new Set(["handover.blocked", "handover.pending", "handover.unsourced", "handover.ready", "handover.qr-mismatch", "handover.brief-mismatch", "drawing.link-detached", "handover.agent-text" /* r24z: text agenta se do zprávy nepřenáší, shrnuje ho bod předání */, "kit.brief-changed" /* kolo 10 (a21g): změna zadání je v oddílu Změny zadání */]);

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * ✗ / ⚠ běhu navíc k bodům předání `open` (texty pro zprávu, v pořadí běhu). `resolved` = počet ⚠ share.stale, které
 * běh vyřešil novým ověřeným odkazem (w25jobfix/resolved-open.ts) – ty se nepočítají (nejstarší napřed).
 */
export function extraOpenItems(entries: readonly Entry[], open: readonly string[], resolved = 0): string[] {
  const texts = open.map(norm);
  let skipStale = resolved;
  const out: string[] = [];
  for (const e of entries) {
    if (e.level !== "error" && e.level !== "warn") continue;
    const code = e.code ?? (e.level === "error" ? "msg.error" : "msg.warn");
    if (SUMMARY.has(code)) continue;
    if (code === "share.stale" && skipStale > 0) {
      skipStale -= e.count ?? 1;
      continue;
    }
    const t = norm(e.text.replace(/^[✗⚠]\s*/, ""));
    // text, který předání převzalo do svých bodů (chyby brány výstupu, R19 …), se nepočítá podruhé
    if (t && texts.some((x) => x.includes(t) || (x.length > 24 && t.includes(x)))) continue;
    if (coveredByOpen(t, texts)) continue; // kolo 10 (msg2, T04-2): týž obsah s jiným uvozením (w25msg2/open-dedup.ts)
    const where = e.lines?.length ? e.lines.map((n) => `L${n}`).join(",") : e.line ? `L${e.line}` : "";
    out.push(`${e.level === "error" ? "✗" : "⚠"} ${where ? `${where} ` : ""}${code}${(e.count ?? 1) > 1 ? ` ×${e.count}` : ""}: ${t}`);
  }
  return out;
}

/** bod navíc za NESHODU protokolu předlohy 1 : 1, kterou body předání nezmiňují */
export function protocolMismatchItem(mismatch: number, open: readonly string[]): string | null {
  if (mismatch <= 0 || open.some((x) => /NESHODA|mismatch/i.test(x))) return null;
  return tr("NESHODA s předlohou: {0} (protokol předlohy 1 : 1)", mismatch);
}

/* ───────────────────────── 3. razítko ───────────────────────── */

export type MsgDefaults = { sheet?: string; items: { key: "tolerance" | "roughness" | "edges"; value: string }[] }[];

/** výchozí údaje razítka z Nastavení firmy, které nikdo nepotvrdil (list po listu) */
export async function titleDefaultsOf(doc: { drawings?: { name: string; meta: Record<string, unknown> }[] }): Promise<MsgDefaults> {
  const { PREF_KEYS, isUnconfirmedDefault } = await import("../w25g/title-defaults");
  const out: MsgDefaults = [];
  const many = (doc.drawings?.length ?? 0) > 1;
  for (const s of doc.drawings ?? []) {
    const m = s.meta ?? {};
    const items = PREF_KEYS.filter((k) => isUnconfirmedDefault(m, k)).map((k) => ({ key: k, value: String(m[k]).trim() }));
    if (items.length) out.push({ ...(many ? { sheet: s.name } : {}), items });
  }
  return out;
}

const LABEL = (k: string) => (k === "tolerance" ? tr("nepředepsané") : k === "roughness" ? tr("drsnost") : tr("hrany"));

/** řádky zprávy k výchozím údajům razítka */
export function defaultsLines(d: MsgDefaults | undefined): string[] {
  return (d ?? []).map((s) => (s.sheet ? `${tr("List „{0}“", s.sheet)}: ` : "") + tr("Razítko: {0} – výchozí hodnoty z Nastavení firmy (zadání je neuvádí)", s.items.map((x) => `${LABEL(x.key)} „${x.value}“`).join(" · ")));
}

/* ───────────────────────── 4. zástupná hodnota ───────────────────────── */

type Verdict = import("../w25gui/brief-check").BriefVerdict;
type Row = { src: string | null; value?: number; label?: string };

/** hodnota kóty s otázkou: kóta „?“ nemá hodnotu z geometrie, jen text („↧5?“, „Ø12,5?“) – poslední číslo textu */
export function askedValue(r: Row): number | null {
  if (typeof r.value === "number") return r.value;
  const m = /(\d+(?:[.,]\d+)?)\s*\?*\s*$/.exec(r.label ?? "");
  return m ? Number(m[1].replace(",", ".")) : null;
}

/**
 * Rozměr „doplněno agentem“, který je zároveň kótou s otázkou (doplní zákazník / odhad se souhlasem) – zdroj má, zpráva ho
 * uvede jednou (otázkou). Bod A21 se přepíše bez něj; když nic nezbude, bod odpadne. Stav předání se nemění (kóta s otázkou
 * sama drží K POTVRZENÍ).
 */
export function withoutQuestioned(v: Verdict, rows: readonly Row[]): Verdict {
  const asked = rows.filter((r) => r.src === "customer" || r.src === "estimate").map(askedValue).filter((x): x is number => x !== null);
  if (!asked.length || !v.added.length || v.discretion) return v;
  const hit = (x: Verdict["added"][number]) => (x.where === "model" || x.where === "drawing") && asked.some((a) => Math.abs(a - x.value) < 1e-6);
  const added = v.added.filter((x) => !hit(x));
  if (added.length === v.added.length) return v;
  const list = (xs: Verdict["added"]) => xs.slice(0, 12).map((x) => (x.where === "model" ? tr("{0} (model)", x.label) : x.label)).join(", ") + (xs.length > 12 ? tr(" a další {0}", xs.length - 12) : "");
  const A_SRC = "K POTVRZENÍ (A21): rozměr bez zdroje (není v předloze ani v zadání): {0} – zeptej se uživatele (R23) nebo oprav model podle předlohy";
  const A_ADD = "K POTVRZENÍ (A21): doplněno agentem (není v zadání): {0} – zeptej se uživatele (R23), nebo ho zapiš do zadání, když ho uživatel zadal";
  const prefixes = [tr(A_SRC), tr(A_ADD)].map((t) => t.split("{0}")[0]);
  const oldA21 = (t: string) => prefixes.some((p) => p && t.startsWith(p));
  const open = v.open.filter((t) => !oldA21(t));
  if (added.length) open.push(tr(v.source ? A_SRC : A_ADD, list(added)));
  return { ...v, added, pending: added.length, open };
}
