/**
 * Zdroj každé kóty a předání protokolem (vlna 25, kap. 4d plánu – R23 chybějící kóta, R24 ověřuje MNCAD; A21, A22).
 *
 * Každá kóta listu (kóta i popis díry) má ZDROJ:
 *   orig     = originál – položka soupisu předlohy (R12: vazba na položku, totéž místo, nebo táž hodnota a tvar),
 *   model    = změřená z modelu (asociativní kóta) – jen bez předlohy, kdy je model sám originálem,
 *   derived  = odvozeno výpočtem z jiných kót (`kóta aN odvozeno "z P3 − P5"`),
 *   user     = hodnotu zadal uživatel (`kóta aN zadal uživatel "kdo, kdy"`),
 *   estimate = odhad se zapsaným souhlasem (`kóta aN odhad "souhlas: uživatel, čas"`) – na výkresu „45?“, K POTVRZENÍ,
 *   customer = rozměr dodá zákazník (`kóta aN doplní zákazník`) – na výkresu „45?“, K POTVRZENÍ,
 *   change   = záměrná změna na pokyn (`kóta aN změna "50→45, důvod, kdo"`) – ZÁMĚRNÁ ZMĚNA.
 * Kóta bez zdroje (s předlohou není v soupisu; přepsaný text kóty R13) je NEZDŮVODNĚNÁ a výsledek nemůže být HOTOVO.
 *
 * Bez zapsaného souhlasu MNCAD odhad nepřijme (✗ `dim.estimate-consent`). Odhad ani chybějící kótu nejde schovat: list nese
 * otazník u hodnoty, legendu „? = rozměr nedodán, nutno potvrdit“ s tabulkou kót k potvrzení (patička nad razítkem),
 * STEP nese upozornění v hlavičce a výstup výkresu je K POTVRZENÍ, nikdy HOTOVO (otevřený bod R21).
 *
 * Předávací zpráva agenta (`předat "zpráva"`) nesmí žádat uživatele o kontrolu („zkontrolujte si to“) a nesmí tvrdit
 * hotovo / sedí / ověřeno, když protokol není zelený (R24) – `předat` ji odmítne.
 *
 * Čisté funkce bez jádra – výpočet listů (pohledy pro hodnoty kót) dělá obsluha `engine/ops/handover.ts`.
 */
import { askForCheck, type AskOpts } from "./handover-ask";
import { heldOf, heldStepNote } from "./w25verd17/held";
import { readerDirected } from "./w25r24c/handover-sentence";
import { tr } from "./i18n";
import { isConfirmOpen } from "./w25k17z/confirm-open"; // kolo 17a
import type { CadDoc, DrawingAnnotation } from "./types";
import { annRef } from "./w25e/ann-ids"; // vlna 25 kolo 5: stálá id kót
import { partOf } from "./w25a21e/dim-part"; // vlna 25 kolo 8: „?“ jen u části kóty

export type DimSrc = "orig" | "model" | "derived" | "user" | "estimate" | "customer" | "change";
/** zapsaný zdroj kóty (orig / model se nezapisují – plynou z předlohy a z modelu) */
export type DimSrcEntry = {
  src: Exclude<DimSrc, "orig" | "model">;
  /** souhlas uživatele (odhad), kdo / kdy (zadal uživatel), výpočet (odvozeno), důvod a kdo (změna) */
  note: string;
  /** změna: stará a nová hodnota */
  from?: number;
  to?: number;
  /** odhad: hodnota v okamžiku zápisu a nejistota [mm] (z měřítka předlohy; chybí = nejistota neurčena) */
  value?: number;
  unc?: number;
  /** text kóty v okamžiku zápisu („Ø120“) – do tabulky kót k potvrzení */
  label?: string;
  /** vlna 25 kolo 8 (a21e): „doplní zákazník“ jen část kóty – tolerance / tolerance polohy ⌖ (w25a21e/dim-part.ts) */
  part?: "tol" | "pos";
  at: string;
};
export type HandoverState = "hotovo" | "k-potvrzeni" | "blokovano";
export type HandoverCounts = { match: number; mismatch: number; missing: number; illegible: number; estimate: number; change: number; unjustified: number; /** vlna 25 kolo 4 (A21, w25gui/brief-check.ts): rozměry bez zdroje / doplněné agentem */ added?: number };
export type HandoverRecord = { at: string; state: HandoverState; counts: HandoverCounts; open: number; job?: string };
/** údaje v dokumentu (`CadDoc.dimSources`): zapsané zdroje kót (klíč `listId|kóta`) a poslední předání */
export type DimSourceDoc = { v: 1; entries: Record<string, DimSrcEntry>; handover?: HandoverRecord; /** kolo 17 (verd): body předání K POTVRZENÍ (A21) pro stav výstupu – w25verd17/held.ts */ held?: string[] };

/** stav řádku kóty v protokolu předání */
export type DimRowStatus = "ok" | "estimate" | "customer" | "change" | "unjustified" | "unmarked";
export type DimRow = { sheet: string; sheetName: string; ann: string; annId: string; key: string; label: string; value?: number; src: DimSrc | null; item?: string; status: DimRowStatus; note?: string; /** proč NEZDŮVODNĚNÁ: přepsaný text (R13) / předloha rozměr nemá */ why?: "override" | "no-orig" };

/** list s vypočtenými pohledy: id listu, název, poznámky (sloučené Chytré kóty) a hodnota / text kóty z geometrie */
export type SheetDims = { id: string; name: string; anns: readonly DrawingAnnotation[]; value: (a: DrawingAnnotation) => number | undefined; label: (a: DrawingAnnotation) => string; control?: boolean };

/* ───────────────────────── klíč a data dokumentu ───────────────────────── */

/** klíč kóty: list + význam vygenerované kóty (přežije přegenerování po změně modelu), jinak id poznámky */
export const dimKey = (sheetId: string, a: Pick<DrawingAnnotation, "id" | "auto">): string => `${sheetId}|${a.auto ?? a.id}`;
export const isDimAnn = (a: DrawingAnnotation): boolean => a.type === "dim" || a.type === "callout";
export const dimSourcesOf = (doc: Pick<CadDoc, "dimSources"> | null | undefined): DimSourceDoc => doc?.dimSources ?? { v: 1, entries: {} };

/** dokument se zapsaným / smazaným zdrojem kóty */
export function withDimSource(doc: CadDoc, key: string, e: DimSrcEntry | null): CadDoc {
  const cur = dimSourcesOf(doc);
  const entries = { ...cur.entries };
  if (e) entries[key] = e;
  else delete entries[key];
  return { ...doc, dimSources: { ...cur, entries } };
}

/**
 * kóta zdroje `key` je z listu prokazatelně pryč: vygenerovaná kóta smazaná (`smartOff`), nebo list se smazanými poznámkami
 * (zmrazená id – w25e/ann-ids.ts) ji už nemá. List bez takového dokladu (bez poznámek, starší soubor) ji počítá dál.
 */
function dimGone(s: { id: string; annotations?: DrawingAnnotation[]; options?: unknown }, key: string): boolean {
  const ann = key.slice(s.id.length + 1);
  const off = (s.options as { smartOff?: unknown } | undefined)?.smartOff;
  if (Array.isArray(off) && off.includes(ann)) return true;
  const list = s.annotations ?? [];
  return list.some((a) => typeof a.no === "number") && !list.some((a) => isDimAnn(a) && dimKey(s.id, a) === key);
}

/** kóty čekající na potvrzení (odhad / doplní zákazník) – do hlavičky J (`missing=`) a otevřených bodů R21 */
export function pendingDims(doc: Pick<CadDoc, "dimSources" | "drawings"> | null | undefined): [string, DimSrcEntry][] {
  // vlna 25 kolo 5 (T02): kóta smazaná z listu se nepočítá – „5?“ smazaná `výkres smazat` se dřív počítala dál (missing=2 místo 1)
  const sheets = new Map((doc?.drawings ?? []).map((s) => [s.id, s]));
  return Object.entries(dimSourcesOf(doc).entries).filter(([k, e]) => (e.src === "estimate" || e.src === "customer") && sheets.has(k.split("|")[0]) && !dimGone(sheets.get(k.split("|")[0])!, k));
}

/* ───────────────────────── otazník na výkresu ───────────────────────── */

export const QMARK = "?";
/** kóta nese otazník za hodnotou (přípona kóty, popis díry: první řádek) */
export function hasQMark(a: DrawingAnnotation): boolean {
  if (a.type === "dim") return (a.suffix ?? "").includes(QMARK);
  if (a.type === "callout") return (a.lines[0] ?? "").includes(QMARK);
  return false;
}
/**
 * Poznámka s otazníkem / bez něj. Kóta: „?“ na konec uživatelské části přípony (před „)“ pomocné kóty a „ (=90)“ roztečí –
 * Chytré kóty ji při přegenerování zachovají, `splitSuffix`); popis díry: za první číslo s Ø („6× Ø10? skrz“).
 */
/** text kóty / popisu s otazníkem u rozměru: „6× Ø10 skrz“ → „6× Ø10? skrz“, „20“ → „20?“ (číslo za Ø, jinak první číslo, které není počet „n×“) */
export function qLabel(text: string): string {
  const t = text.replace(/\?/g, "");
  const m = /^(.*?Ø\s*\d+(?:[.,]\d+)?)(.*)$/.exec(t) ?? /^((?:\d+\s*[×x]\s*)?\D*?\d+(?:[.,]\d+)?)(?!\s*[×x\d])(.*)$/.exec(t);
  return m ? `${m[1]}${QMARK}${m[2]}` : `${t}${QMARK}`;
}

export function markQ(a: DrawingAnnotation, on: boolean, split: (a: { prefix?: string; suffix?: string }) => { head: string; user: string; tail: string }): DrawingAnnotation {
  if (a.type === "dim") {
    const s = split(a);
    const user = s.user.replace(/\?/g, "");
    const suffix = `${s.head}${user}${on ? QMARK : ""}${s.tail}`;
    const { suffix: _old, ...rest } = a;
    void _old;
    return (suffix ? { ...rest, suffix } : rest) as DrawingAnnotation;
  }
  if (a.type === "callout") {
    const l0 = (a.lines[0] ?? "").replace(/\?/g, "");
    return { ...a, lines: [on ? qLabel(l0) : l0, ...a.lines.slice(1)] };
  }
  return a;
}

/** kolo 11 (msg3, Z8): celá kóta od zákazníka = NEZNÁMÁ („↧5?“ → „↧?“) – zástupnou hodnotu modelu by zákazník četl jako návrh */
export const askedText = (e: Pick<DimSrcEntry, "src" | "label" | "part">): string =>
  e.src === "customer" && !e.part ? qLabel(e.label ?? "").replace(/\d+(?:[.,]\d+)?(?=\?)/, "") : e.part ? (e.label ?? "?") : qLabel(e.label ?? "");

/** legenda a tabulka kót k potvrzení zákazníkem (patička nad razítkem listu) – prázdné = list nemá odhad ani chybějící kótu */
export function dimLegendLines(doc: Pick<CadDoc, "dimSources" | "drawings">, sheetId: string): string[] {
  const rows = pendingDims(doc).filter(([k]) => k.split("|")[0] === sheetId);
  if (!rows.length) return [];
  const list = rows.map(([, e]) => `${e.part ? (e.label ?? "") : askedText(e)} ${e.src === "estimate" ? (e.unc !== undefined ? tr("odhad ±{0}", fmt(e.unc)) : tr("odhad")) : tr("dodá zákazník")}`);
  return [tr("? = rozměr nedodán, nutno potvrdit · Kóty k potvrzení zákazníkem ({0}): {1}", rows.length, list.join(" · "))];
}

/** text upozornění do hlavičky STEP (ASCII) – null = žádná kóta k potvrzení */
export function stepNotice(doc: Pick<CadDoc, "dimSources" | "drawings">): string | null {
  const n = pendingDims(doc).length;
  const h = doc.dimSources?.held?.length ?? 0; // kolo 17 (verd, AG17-01): body předání K POTVRZENÍ
  if (!n && !h) return null;
  return `MNCAD R23 TO BE CONFIRMED: ${[...(n ? [`${n} dimension(s) marked ? (estimate or supplied by customer)`] : []), ...(h ? [heldStepNote(h)] : [])].join("; ")}`;
}

/** STEP s upozorněním R23 v FILE_DESCRIPTION (jako revize modelu – engine/files.ts stampStepRev); bez kót k potvrzení beze změny */
export function stampStepR23(bytes: Uint8Array, doc: Pick<CadDoc, "dimSources" | "drawings">): Uint8Array {
  const note = stepNotice(doc);
  if (!note) return bytes;
  let head = "";
  const n = Math.min(bytes.length, 8192);
  for (let i = 0; i < n; i++) head += String.fromCharCode(bytes[i]);
  const m = /FILE_DESCRIPTION\s*\(\s*\(((?:'(?:[^']|'')*'\s*,?\s*)*)\)/.exec(head);
  if (!m || /MNCAD R23/.test(m[1])) return bytes;
  const ins = (m[1].trim() ? "," : "") + `'${note}'`;
  const at = m.index + m[0].length - 1;
  const out = new Uint8Array(bytes.length + ins.length);
  out.set(bytes.subarray(0, at), 0);
  for (let i = 0; i < ins.length; i++) out[at + i] = ins.charCodeAt(i);
  out.set(bytes.subarray(at), at + ins.length);
  return out;
}

/** otevřené body výstupu výkresu (R21) z R23: kóty k potvrzení a kóty, které otazník ztratily */
export function dimSourceOpenPoints(doc: CadDoc): string[] {
  const rows = pendingDims(doc);
  if (!rows.length) return heldOf(doc); // kolo 17 (verd, AG17-01): body předání K POTVRZENÍ (w25verd17/held.ts)
  const out = [tr("K POTVRZENÍ (R23): {0} kót s „?“ (odhad / dodá zákazník) – výkres není HOTOVO, dokud je zákazník nepotvrdí: {1}", rows.length, rows.map(([, e]) => askedText(e)).join(", "))];
  for (const s of doc.drawings ?? []) {
    const lost = rows.filter(([k]) => k.startsWith(`${s.id}|`)).filter(([k]) => {
      const a = s.annotations.find((x) => dimKey(s.id, x) === k);
      return a && !hasQMark(a);
    });
    if (lost.length) out.push(tr("R23: kóta k potvrzení bez otazníku na listu „{0}“: {1} – kóta aN odhad / doplní zákazník ji označí znovu", s.name, lost.map(([, e]) => e.label ?? "?").join(", ")));
  }
  out.push(...heldOf(doc));
  return out;
}

/* ───────────────────────── zdroj kóty ───────────────────────── */

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");
const EPS = 0.005 + 1e-9;

type InvItem = NonNullable<CadDoc["refList"]>["items"][number];
const shapeOf = (a: DrawingAnnotation): string => (a.type === "callout" ? "dia" : a.type === "dim" ? (a.kind === "diameter" ? "dia" : a.kind === "radius" ? "radius" : a.kind === "angle" ? "angle" : "len") : "");
/** prefix „Ø“ u délkové kóty rotačního dílu = průměr */
const shapeOfDim = (a: DrawingAnnotation): string => (a.type === "dim" && a.kind !== "diameter" && a.kind !== "radius" && a.kind !== "angle" && /Ø/.test(a.prefix ?? "") ? "dia" : shapeOf(a));

/** položka soupisu předlohy, ze které kóta pochází: vazba kontrolního výkresu, totéž místo, nebo táž hodnota a tvar */
export function origItem(doc: CadDoc, a: DrawingAnnotation, value: number | undefined, onPlace?: (a: DrawingAnnotation, it: InvItem) => boolean): InvItem | null {
  const items = doc.refList?.items ?? [];
  const bound = items.find((it) => it.bind === a.id);
  if (bound) return bound;
  if (onPlace) {
    const placed = items.find((it) => it.kind === "dim" && onPlace(a, it));
    if (placed) return placed;
  }
  if (value === undefined) return null;
  const sh = shapeOfDim(a);
  return items.find((it) => it.kind === "dim" && it.num !== undefined && Math.abs(it.num - value) <= EPS * Math.max(1, Math.abs(value)) && (it.shape ?? "len") === sh && it.read !== "illegible") ?? null;
}

/** dokument má předlohu (soubor, soupis, podklad) – pak jen předloha nebo zapsaný zdroj kótu zdůvodní */
export const hasOriginal = (doc: CadDoc): boolean => !!doc.reference || !!doc.refList?.items?.length;

/** přepsaný text kóty (R13) – číslo napsané rukou, ne změřené */
const overridden = (a: DrawingAnnotation): boolean => a.type === "dim" && a.text !== undefined && a.text.trim() !== "" && !/^<>$/.test(a.text.trim());

/** řádky zdrojů kót listů (pořadí aN jako `výkres stav`) */
export function dimRows(doc: CadDoc, sheets: readonly SheetDims[], onPlace?: (a: DrawingAnnotation, it: InvItem) => boolean): DimRow[] {
  const entries = dimSourcesOf(doc).entries;
  const orig = hasOriginal(doc);
  const out: DimRow[] = [];
  for (const s of sheets) {
    s.anns.forEach((a, i) => {
      if (!isDimAnn(a)) return;
      const key = dimKey(s.id, a);
      const value = s.value(a);
      const label = s.label(a);
      const base = { sheet: s.id, sheetName: s.name, ann: annRef(s.anns, i), annId: a.id, key, label, ...(value !== undefined ? { value } : {}) };
      const e = entries[key];
      if (e) {
        const st: DimRowStatus = e.src === "estimate" || e.src === "customer" ? (hasQMark(a) ? e.src : "unmarked") : e.src === "change" ? "change" : "ok";
        out.push({ ...base, src: e.src, status: st, note: e.note });
        return;
      }
      if (overridden(a)) {
        out.push({ ...base, src: null, status: "unjustified", why: "override", note: tr("přepsaný text kóty (R13) – hodnota není z modelu") });
        return;
      }
      const it = orig ? origItem(doc, a, value, onPlace) : null;
      if (it) out.push({ ...base, src: "orig", status: "ok", item: it.id });
      else if (orig) out.push({ ...base, src: null, status: "unjustified", why: "no-orig", note: tr("předloha tento rozměr nemá – zeptej se uživatele (R23): kóta {0} odhad \"souhlas: …\" | doplní zákazník | zadal uživatel \"…\" | odvozeno \"…\"", base.ann) });
      else out.push({ ...base, src: "model", status: "ok" });
    });
  }
  return out;
}

export const SRC_NAME = (s: DimSrc | null): string =>
  s === "orig" ? tr("originál") : s === "model" ? tr("model") : s === "derived" ? tr("odvozeno") : s === "user" ? tr("zadal uživatel") : s === "estimate" ? tr("odhad") : s === "customer" ? tr("doplní zákazník") : s === "change" ? tr("záměrná změna") : tr("NEZDŮVODNĚNÁ");

/** řádek výpisu zdroje kóty */
export function dimRowLine(r: DimRow, multi: boolean): string {
  // stav slovem na konci, ne značkou na začátku řádku (✓ / ✗ na začátku by konzole četla jako samostatný záznam)
  const st = r.status === "unmarked" ? tr(" – na výkresu chybí „?“") : "";
  const word = r.status === "ok" ? "" : r.status === "change" ? tr(" · ZMĚNA") : r.status === "estimate" ? tr(" · K POTVRZENÍ (odhad)") : r.status === "customer" ? tr(" · K POTVRZENÍ (zákazník)") : tr(" · NEZDŮVODNĚNÁ");
  return `  ${multi ? `${r.sheetName}: ` : ""}${r.ann} ${r.label} – ${SRC_NAME(r.src)}${r.item ? ` ${r.item}` : ""}${r.note ? ` (${r.note})` : ""}${st}${word}`;
}

/* ───────────────────────── příkaz `kóta aN …` ───────────────────────── */

export type DimSrcCmd =
  | { op: "set"; ann: string; src: DimSrcEntry["src"]; note: string; from?: number; to?: number; /** kolo 8 (a21e): jen část kóty */ part?: "tol" | "pos" }
  | { op: "clear"; ann: string }
  | { op: "show"; ann?: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const HEAD = new Set(["kota", "dim", "dimension", "mass", "masz", "maß"].map(fold));
const HEADS = new Set(["koty", "dims", "dimensions", "masse", "maße"].map(fold));
const SOURCES = new Set(["zdroj", "zdroje", "source", "sources", "quelle", "quellen"].map(fold));
const W: Record<DimSrcEntry["src"] | "clear", string[]> = {
  estimate: ["odhad", "estimate", "schätzung", "schaetzung"],
  customer: ["doplní", "doplni", "customer", "kunde"],
  derived: ["odvozeno", "derived", "abgeleitet"],
  user: ["zadal", "entered", "user", "eingegeben", "nutzer"],
  change: ["změna", "zmena", "change", "änderung", "aenderung"],
  clear: ["zrušit", "zrusit", "clear", "aufheben", "löschen", "loeschen"],
};
const kindOf = (w: string) => (Object.keys(W) as (keyof typeof W)[]).find((k) => W[k].some((x) => fold(x) === fold(w)));
const USAGE = 'kóta aN odhad "souhlas: kdo, kdy" | kóta aN doplní zákazník [poloha|tolerance] | kóta aN odvozeno "výpočet" | kóta aN zadal uživatel "kdo, kdy" | kóta aN změna "50→45, důvod, kdo" | kóta aN zrušit | kóta aN zdroj | kóty zdroje';

/** slova a text v uvozovkách */
function words(line: string): { w: string[]; q: string | null } {
  const m = /"([^"]*)"|„([^“”]*)[“”]/.exec(line);
  const q = m ? (m[1] ?? m[2] ?? "") : null;
  const rest = m ? line.slice(0, m.index) + " " + line.slice(m.index + m[0].length) : line;
  return { w: rest.trim().split(/\s+/).filter(Boolean), q };
}

/** souhlas uživatele: „souhlas: kdo, kdy“ (EN consent:, DE zustimmung:) s neprázdným kdo */
export const consentOk = (q: string | null): boolean => !!q && /^\s*(souhlas|consent|zustimmung)\s*:\s*\S.{1,}/i.test(q);

/** `kóta aN …` / `kóty zdroje` → příkaz; null = jiný řádek (kóta ve skice: `kóta E1 50` ap. sem nepatří) */
export function parseDimSourceLine(line: string): DimSrcCmd | null {
  const { w, q } = words(line);
  if (!w.length) return null;
  const h = fold(w[0]);
  if (HEADS.has(h) && w.length === 2 && SOURCES.has(fold(w[1]))) return { op: "show" };
  if (!HEAD.has(h) || !/^a\d+$/i.test(w[1] ?? "")) return null;
  const ann = w[1].toLowerCase();
  if (w.length < 3) throw new Error(tr("{0}: chybí zdroj – {1}", line.trim(), USAGE));
  if (SOURCES.has(fold(w[2])) && w.length === 3) return { op: "show", ann };
  const k = kindOf(w[2]);
  if (!k) throw new Error(tr("{0}: neznámý zdroj „{1}“ – {2}", line.trim(), w[2], USAGE));
  const extra = w.slice(3).map(fold);
  if (k === "clear") return extra.length ? bad(line) : { op: "clear", ann };
  if (k === "customer") {
    // vlna 25 kolo 8 (a21e): `kóta aN doplní zákazník poloha|tolerance` – „?“ jen u části (w25a21e/dim-part.ts)
    const who = ["zákazník", "zakaznik", "customer", "kunde"].map(fold);
    const tail = extra.length && who.includes(extra[0]) ? extra.slice(1) : extra;
    const part = tail.length ? partOf(tail) : null;
    if (part === undefined || (fold(w[2]) === "doplni" && !(extra.length && who.includes(extra[0])))) return bad(line);
    return { op: "set", ann, src: "customer", note: q ?? "", ...(part ? { part } : {}) };
  }
  if (k === "user") {
    if (!(extra.length <= 1 && (!extra.length || ["uživatel", "uzivatel", "user", "nutzer", "benutzer"].map(fold).includes(extra[0])))) return bad(line);
    if (!q?.trim()) throw new Error(tr("{0}: chybí kdo a kdy hodnotu zadal (v uvozovkách) – {1}", line.trim(), USAGE));
    return { op: "set", ann, src: "user", note: q.trim() };
  }
  if (extra.length) return bad(line);
  if (k === "estimate") return { op: "set", ann, src: "estimate", note: (q ?? "").trim() };
  if (k === "derived") {
    if (!q?.trim()) throw new Error(tr("{0}: chybí výpočet (v uvozovkách, např. \"z P3 − P5\") – {1}", line.trim(), USAGE));
    return { op: "set", ann, src: "derived", note: q.trim() };
  }
  // změna "50→45, důvod, kdo"
  // vlna 25 kolo 4 (T05): hodnoty i se značkou a uložením, jak stojí na výkresu – „Ø40→Ø42 H7, důvod, kdo“, „R5 → R6, …“;
  // uložení / tolerance za novou hodnotou zůstane v poznámce změny (nic se tiše nezahodí)
  const m = q ? /^\s*(?:[Øø⌀R]\s*)?(-?\d+(?:[.,]\d+)?)(?:\s+[^\s,→>-][^,→]*?)?\s*(?:→|->)\s*(?:[Øø⌀R]\s*)?(-?\d+(?:[.,]\d+)?)([^,]*),\s*(.+)$/.exec(q) : null;
  if (!m || !/\S/.test(m[4])) throw new Error(tr("{0}: záměrná změna potřebuje \"stará→nová, důvod, kdo\" (např. \"Ø40→Ø42 H7, zákazník zvětšil díru, uživatel\") – {1}", line.trim(), USAGE));
  // vlna 25 kolo 7 (qr, cizí T05): poznámka = zápis uživatele DOSLOVA („Ø40→Ø42 H7, pokyn zákazníka“) – dřív „pokyn
  // zákazníka [H7]“: změna Ø40→Ø42 z textu zmizela a uložení dostalo umělé závorky
  return { op: "set", ann, src: "change", note: q!.trim().replace(/\s+/g, " "), from: Number(m[1].replace(",", ".")), to: Number(m[2].replace(",", ".")) };
}
function bad(line: string): never {
  throw new Error(tr("{0}: nevyužitá slova – {1}", line.trim(), USAGE));
}

/* ───────────────────────── R24: předávací zpráva ───────────────────────── */

/** žádost o kontrolu, kterou umí MNCAD (zakázáno vždy) */
const ASK_CHECK = [
  /zkontroluj/, /prekontroluj/, /over(te)? si/, /prosim over/, /zkontrolovat (si|to)/, /podivej(te)? se na to/,
  /please (double[- ])?check/, /check it/, /(please )?verify (it|this|that)/, /double[- ]check/, /have a look/, /take a look/,
  /bitte (uber)?prufen/, /prufen sie/, /uberprufen sie/, /kontrollieren sie/, /bitte kontrollieren/, /schauen sie/,
];
/** tvrzení, které smí jen zelený protokol */
const CLAIM = [/\bhotov/, /\bsedi\b/, /\bovereno\b/, /\bovereny\b/, /\bvse sedi/, /\bbez chyb/, /\bdone\b/, /\bcomplete\b/, /\bverified\b/, /\bmatches\b/, /\bfertig\b/, /\bgepruft\b/, /\bpasst\b/, /100\s*%/];
const foldMsg = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ü/g, "u").replace(/ß/g, "ss");

/** zakázané fráze ve zprávě: žádost o kontrolu (vždy) a tvrzení bez zeleného protokolu */
export function forbiddenPhrases(msg: string, green: boolean, opts?: AskOpts): { ask: string[]; claim: string[] } {
  const f = foldMsg(msg);
  const hit = (res: RegExp[]) => res.flatMap((re) => {
    const m = re.exec(f);
    return m ? [m[0].trim()] : [];
  });
  const uniq = (xs: string[]) => xs.filter((x, i) => !xs.some((y, j) => j !== i && y.includes(x) && (y !== x || j < i)));
  // R24 kolo 3: žádost o kontrolu rozborem slov (handover-ask.ts – kořeny kontrol-/ověř-/check/review/prüf…), fráze jako pojistka
  // R24 kolo 5 (r24c): povolené jen typy vět (výsledek, soubory, otázka na kótu ?, zdvořilost) – věta pro čtenáře = žádost
  const base = uniq([...askForCheck(msg, opts), ...hit(ASK_CHECK)]);
  const extra = readerDirected(msg, opts).filter((t) => !base.some((b) => foldMsg(t).includes(b)));
  return { ask: [...base, ...extra], claim: green ? [] : uniq(hit(CLAIM)) };
}

/* ───────────────────────── stav předání ───────────────────────── */

export type HandoverInput = {
  rows: readonly DimRow[];
  /** protokol 1 : 1 předlohy (R12): potřeba, platný, důvod, počty */
  ref: { need: boolean; ok: boolean; why: string; counts?: Partial<Record<"match" | "mismatch" | "missing" | "illegible", number>> };
  /** otevřené body výstupu výkresu (R21) a nálezy běhu (✗ / ⚠ kódy) */
  open: readonly string[];
  errors: number;
  solid: "valid" | "invalid" | "unchecked" | "none";
  /** listy, jejichž vazba na model je odpojená (list ze starší revize) */
  detached: readonly string[];
  /** vlna 25 kolo 4 (A21): rozměry bez zdroje / doplněné agentem – K POTVRZENÍ (w25gui/brief-check.ts) */
  added?: number;
};

/** stav a počty protokolu předání (R24): HOTOVO jen bez otevřených bodů, ODHAD / CHYBÍ = K POTVRZENÍ, jinak BLOKOVÁNO */
export function handoverState(i: HandoverInput): { state: HandoverState; counts: HandoverCounts } {
  const n = (st: DimRowStatus) => i.rows.filter((r) => r.status === st).length;
  const rc = i.ref.counts ?? {};
  const counts: HandoverCounts = {
    match: i.ref.need ? (rc.match ?? 0) : i.rows.filter((r) => r.status === "ok").length,
    mismatch: i.ref.need ? (rc.mismatch ?? 0) : 0,
    missing: (i.ref.need ? (rc.missing ?? 0) : 0) + n("customer"),
    illegible: i.ref.need ? (rc.illegible ?? 0) : 0,
    estimate: n("estimate"),
    change: n("change"),
    unjustified: n("unjustified") + n("unmarked"),
    ...(i.added ? { added: i.added } : {}),
  };
  const otherOpen = i.open.filter((x) => !isConfirmOpen(x)).length; // kolo 17a (w25k17z/confirm-open.ts): i EN „TO CONFIRM (A21)“
  const blocked = i.errors > 0 || i.solid === "invalid" || i.solid === "unchecked" || counts.unjustified > 0 || counts.mismatch > 0 || (rc.missing ?? 0) > 0 || (i.ref.need && !i.ref.ok) || i.detached.length > 0 || otherOpen > 0;
  // vlna 26 (V26-05): jakýkoli otevřený bod (i návrh drsnosti „Ra 1,6?“) = nikdy HOTOVO
  const state: HandoverState = blocked ? "blokovano" : counts.estimate + counts.missing + (counts.added ?? 0) > 0 || i.open.length > 0 ? "k-potvrzeni" : "hotovo";
  return { state, counts };
}

export const stateName = (s: HandoverState): string => (s === "hotovo" ? tr("HOTOVO") : s === "k-potvrzeni" ? tr("K POTVRZENÍ") : tr("BLOKOVÁNO"));

/**
 * Nápověda opravy přes strom operací (kap. 4c.5): prvek, jehož číselný parametr je roven skutečné hodnotě (nebo polovině
 * u Ø) – `upravit "Válec 1" radius=70`. Null = parametr nenalezen (pak obecná rada).
 */
export function featureFix(doc: Pick<CadDoc, "features">, actual: number, wanted: number, dia: boolean): string | null {
  const cands: [number, number][] = dia ? [[actual / 2, wanted / 2], [actual, wanted]] : [[actual, wanted]];
  for (const f of doc.features ?? []) {
    for (const [k, v] of Object.entries(f as unknown as Record<string, unknown>)) {
      if (typeof v !== "number" || ["id"].includes(k)) continue;
      for (const [a, w] of cands) if (Math.abs(v - a) <= 1e-6 * Math.max(1, Math.abs(a))) return `upravit "${f.name}" ${k}=${fmt(w).replace(",", ".")}`;
    }
  }
  return null;
}
