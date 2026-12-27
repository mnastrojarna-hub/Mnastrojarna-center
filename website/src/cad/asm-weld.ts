/**
 * U12 (vlna 24, kolo 4, stopa ux2): značka svaru ISO 2553 v SESTAVĚ – mezi dvěma dotýkajícími se komponentami (svařenec ze
 * sestavy). Jedna cesta pro všechny vstupy: text `sestava svar …` (konzole, CLI mncad, HTTP, window.mncad, řádek skriptu) a dialog
 * aplikace „Značka svaru“ (klik na hranu spoje komponenty A a na komponentu B → stejná data jako prvek dílu Značka svaru
 * `weld.symbol` → text téhož příkazu). Výkres sestavy značku nakreslí šipkou ke spoji (kernel-ops → drawing-welds.ts).
 *
 *   sestava svar "A" "B" [hrana E7 | plocha F3 | vrchol V2] [koutový|I|V|Y|X|½V|½Y|K|U|2U|J|2J|lemový|děrový|bodový] [a5|z7|s10|Ø6]
 *                [délka 100] [rozteč 200] [počet 3] [úhel 60] [mezera 2] [otupení 1] [podložka] [kolem] [montážní]
 *                [druhá strana] [oboustranně] [metoda 135] [poznámka "…"] [název "…"]
 *   sestava svar N <volby>   (úprava značky č. N) · sestava svar N smazat · sestava svary (výpis)
 *   EN: assembly weld "A" "B" edge E7 fillet a5 length 100 all around field other side both sides process 135 note "…"
 *   DE: baugruppe naht "A" "B" kante E7 kehlnaht a5 länge 100 ringsum baustelle gegenseite beidseitig prozess 135 notiz "…"
 *
 * Čisté funkce (rozbor, výpis, skript) bez jádra; provedení s jádrem (dotyk, místo spoje) je v asm-weld-apply.ts.
 */
import { tr } from "./i18n";
import { SYMBOL_TYPES, symbolData, symbolText, type SymbolKind } from "./ext/weld-symbol";
import { apply3, rotMatrix, transformPoint } from "./assembly";
import type { WeldMark } from "./drawing-welds";
import type { AsmWeld, CadDoc } from "./types";
import { WELD_PROCESS_RE, weldAngleError, weldAngleOk, weldCountError, weldPrefixesOf, weldProcessError, weldSizeError } from "./asm-weld-check";

/** největší mezera mezi komponentami spoje [mm] – pravidla svaru jsou v asm-weld-check.ts (vlna 24, kolo 6) */
export { WELD_GAP_MAX } from "./asm-weld-check";

export type AsmWeldEnt = { label: string; index: number; ent: "edge" | "face" | "vertex"; leaf?: string };
export type AsmWeldCmd =
  | { k: "weld"; op: "new"; a: string; b: string; ent?: AsmWeldEnt; sym: Record<string, unknown>; name?: string }
  | { k: "weld"; op: "edit"; ref: number; sym: Record<string, unknown>; name?: string }
  | { k: "weld"; op: "del"; ref: number }
  | { k: "welds" };

type Tok = { t: string; q: boolean };
/** kurzor tokenů řádku sestavy (agent-asm.ts `Cur`) – jen to, co rozbor potřebuje */
export type WeldCursor = { i: number; readonly tk: Tok[]; readonly done: boolean; peek(k?: number): Tok | undefined; next(): Tok | undefined; word(k?: number): string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/−/g, "-");
const W = (...a: string[]) => new Set(a.map(fold));
const NUM = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/;
const num = (t: string) => parseFloat(t.replace(",", "."));

const KIND: [SymbolKind, Set<string>][] = [
  ["fillet", W("koutový", "koutovy", "kout", "fillet", "kehlnaht", "kehl")],
  ["square", W("lemový", "lemovy", "lem", "square", "edge-flange", "bördelnaht", "bordelnaht")],
  ["plug", W("děrový", "derovy", "žlábkový", "zlabkovy", "plug", "slot", "lochnaht", "schlitznaht")],
  ["spot", W("bodový", "bodovy", "spot", "punkt", "punktnaht")],
  ["I", W("i")],
  ["V", W("v")],
  ["Y", W("y")],
  ["X", W("x", "2v")],
  ["halfV", W("½v", "1/2v", "hv")],
  ["HY", W("½y", "1/2y", "hy")],
  ["K", W("k")],
  ["U", W("u")],
  ["UU", W("2u", "uu")],
  ["J", W("j")],
  ["JJ", W("2j", "jj")],
];
const ENT: [AsmWeldEnt["ent"], Set<string>][] = [
  ["edge", W("hrana", "hranu", "hrany", "edge", "kante")],
  ["face", W("plocha", "plochu", "face", "fläche", "flaeche")],
  ["vertex", W("vrchol", "vertex", "ecke", "eckpunkt")],
];
const O = {
  size: W("velikost", "size", "größe", "groesse"),
  length: W("délka", "delka", "length", "länge", "laenge"),
  pitch: W("rozteč", "roztec", "pitch", "teilung"),
  count: W("počet", "pocet", "count", "anzahl"),
  angle: W("úhel", "uhel", "angle", "winkel"),
  gap: W("mezera", "gap", "spalt"),
  rootFace: W("otupení", "otupeni", "rootface", "steg"),
  backing: W("podložka", "podlozka", "backing", "badsicherung"),
  allAround: W("kolem", "dokola", "allaround", "around", "ringsum", "umlaufend"),
  field: W("montážní", "montazni", "field", "site", "baustelle"),
  other: W("druhá", "druha", "other", "gegenseite", "andere"),
  side: W("strana", "straně", "strane", "side", "seite"),
  both: W("oboustranně", "oboustranne", "oboustranný", "oboustranny", "both", "beidseitig"),
  sides: W("stran", "sides", "seiten"),
  process: W("metoda", "process", "prozess", "verfahren"),
  note: W("poznámka", "poznamka", "note", "notiz"),
  name: W("název", "nazev", "name", "bezeichnung"),
  del: W("smazat", "odstranit", "odebrat", "delete", "remove", "löschen", "loeschen", "entfernen"),
  all: W("all", "alle"),
};

export const WELD_USAGE = () =>
  tr('sestava svar "A" "B" [hrana E7|plocha F3|vrchol V2] [koutový|I|V|Y|X|½V|½Y|K|U|2U|J|2J|lemový|děrový|bodový] [a5|z7|s10|Ø6] [délka N] [rozteč N] [počet N] [úhel N] [mezera N] [otupení N] [podložka] [kolem] [montážní] [druhá strana] [oboustranně] [metoda 135] [poznámka "…"] [název "…"] · sestava svar N <volby> · sestava svar N smazat · sestava svary');

/** číslo (nezáporné) za slovem volby */
function numArg(c: WeldCursor, what: string): number {
  const t = c.next();
  if (!t || t.q || !NUM.test(t.t)) throw new Error(tr("svar: {0} – čekám číslo{1}", what, t ? tr(", ne „{0}“", t.t) : ""));
  const v = num(t.t);
  if (!(v >= 0)) throw new Error(tr("svar: {0} nesmí být záporné ({1})", what, t.t));
  return v;
}
function strArg(c: WeldCursor, what: string): string {
  const t = c.next();
  if (!t || !t.t.trim()) throw new Error(tr("svar: {0} – chybí hodnota", what));
  return t.t.trim();
}
/** entita komponenty A: E7 / F3 / V2 (i s @Díl v podsestavě) */
function entOf(t: Tok | undefined): AsmWeldEnt | null {
  if (!t || t.q) return null;
  const m = /^([fev])(\d+)(?:@(.+))?$/i.exec(t.t.trim());
  if (!m) return null;
  const n = Number(m[2]);
  if (n < 1) throw new Error(tr("svar: číslování entit začíná 1 (E1, F1, V1), ne „{0}“", t.t));
  const ent = m[1].toLowerCase() === "e" ? "edge" : m[1].toLowerCase() === "f" ? "face" : "vertex";
  return { label: t.t.trim(), index: n - 1, ent, ...(m[3] ? { leaf: m[3] } : {}) };
}
/** velikost s písmenem: a5 / z7 / s10 / Ø6 */
function sizeOf(t: Tok | undefined): { size: number; prefix: string } | null {
  if (!t || t.q) return null;
  const m = /^([azs]|[øØ⌀])(\d+(?:[.,]\d+)?)$/i.exec(t.t.trim());
  if (!m) return null;
  const p = m[1].toLowerCase();
  return { size: num(m[2]), prefix: p === "a" || p === "z" || p === "s" ? p : "Ø" };
}

/** Volby značky (typ, velikost, délka…) do `sym`; vrací i entitu a název. Neznámé slovo = chyba s nabídkou (nic se tiše nevynechá). */
function parseOpts(c: WeldCursor, allowEnt: boolean): { sym: Record<string, unknown>; ent?: AsmWeldEnt; name?: string } {
  const sym: Record<string, unknown> = {};
  let ent: AsmWeldEnt | undefined;
  let name: string | undefined;
  const setKind = (k: SymbolKind) => {
    if (sym.kind && sym.kind !== k) throw new Error(tr("svar: dva typy svaru ({0} a {1}) – zadejte jeden", kindLabel(sym.kind as SymbolKind), kindLabel(k)));
    sym.kind = k;
  };
  while (!c.done) {
    const t = c.peek()!;
    const w = c.word();
    const entWord = ENT.find(([, s]) => s.has(w));
    if (entWord && allowEnt) {
      c.i++;
      const e = entOf(c.next());
      if (!e) throw new Error(tr("svar: za „{0}“ čekám číslo entity komponenty A (E7, F3, V2)", t.t));
      if (e.ent !== entWord[0]) throw new Error(tr("svar: „{0} {1}“ – číslo nesouhlasí s druhem entity (hrana E…, plocha F…, vrchol V…)", t.t, e.label));
      ent = e;
      continue;
    }
    const e0 = allowEnt ? entOf(t) : null;
    if (e0) {
      c.i++;
      ent = e0;
      continue;
    }
    const sz = sizeOf(t);
    if (sz) {
      c.i++;
      // velikost 0 = žádný svar (vlna 24, kolo 6 – R4O2-4: jako `svar koutový a0` v dílu ✗, ne tiché zahození)
      if (!(sz.size > 0)) throw new Error(weldSizeError(t.t));
      sym.size = sz.size;
      sym.prefix = sz.prefix;
      continue;
    }
    const kind = KIND.find(([, s]) => s.has(w));
    if (kind && !t.q) {
      c.i++;
      setKind(kind[0]);
      continue;
    }
    if (t.q) throw new Error(tr("svar: nečekaný text „{0}“ – poznámka \"…\" nebo název \"…\"", t.t));
    c.i++;
    if (O.size.has(w)) {
      sym.size = numArg(c, tr("velikost"));
      if (!((sym.size as number) > 0)) throw new Error(weldSizeError(sym.size as number));
    } else if (O.length.has(w)) sym.length = numArg(c, tr("délka"));
    else if (O.pitch.has(w)) sym.pitch = numArg(c, tr("rozteč"));
    else if (O.count.has(w)) {
      const n = numArg(c, tr("počet"));
      if (!Number.isInteger(n) || n < 1) throw new Error(weldCountError(n));
      sym.count = n;
    } else if (O.angle.has(w)) {
      sym.angle = numArg(c, tr("úhel"));
    }
    else if (O.gap.has(w)) sym.gap = numArg(c, tr("mezera"));
    else if (O.rootFace.has(w)) sym.rootFace = numArg(c, tr("otupení"));
    else if (O.backing.has(w)) sym.backing = true;
    else if (O.allAround.has(w) || (w === "all" && fold(c.peek()?.t ?? "") === "around")) {
      if (w === "all") c.i++;
      sym.allAround = true;
    } else if (O.field.has(w)) sym.field = true;
    else if (O.other.has(w)) {
      if (O.side.has(c.word())) c.i++;
      sym.otherSide = true;
    } else if (O.both.has(w)) {
      if (O.sides.has(c.word())) c.i++;
      sym.both = true;
    } else if (O.process.has(w)) {
      // metoda = číslo ISO 4063 – stejné pravidlo a text jako `svar … metoda 135` v dílu (R4O2-4)
      sym.process = strArg(c, tr("metoda"));
      if (!WELD_PROCESS_RE.test(sym.process as string)) throw new Error(weldProcessError());
    }
    else if (O.note.has(w)) sym.note = strArg(c, tr("poznámka"));
    else if (O.name.has(w)) name = strArg(c, tr("název"));
    else throw new Error(tr("svar: neznámá volba „{0}“ – {1}", t.t, WELD_USAGE()));
  }
  // úhel úpravy – jedna mez s jádrem a `svar` v dílu (VER6-SVAR-UHEL): typ z příkazu (i za úhlem); bez typu obecná mez hned,
  // typ uložené značky ověří applyAsmWeld (checkAngle)
  if (sym.angle !== undefined && !weldAngleOk(sym.angle, sym.kind, true)) throw new Error(weldAngleError(sym.angle as number, sym.kind, true));
  return { sym, ...(ent ? { ent } : {}), ...(name ? { name } : {}) };
}

/** VER6-SVAR-UHEL: úhel značky po sloučení s uloženou značkou (typ může mít jen uložená značka) – ✗ s týmž textem jako zápis */
export function checkAsmWeldAngle(sym: Record<string, unknown>): void {
  const kind = sym.kind ?? "fillet";
  if (sym.angle !== undefined && !weldAngleOk(sym.angle, kind, true)) throw new Error(weldAngleError(sym.angle as number, kind, true));
}

const kindLabel = (k: SymbolKind) => SYMBOL_TYPES.find((t) => t.v === k)?.l ?? k;

/** Rozbor `sestava svar …` (sub = "weld") a `sestava svary` (sub = "welds"); `c` stojí za podpříkazem. */
export function parseAsmWeld(c: WeldCursor, sub: "weld" | "welds"): AsmWeldCmd {
  if (sub === "welds") {
    if (!c.done) throw new Error(tr("sestava svary: nečekané „{0}“ – sestava svary vypíše značky svarů sestavy", c.peek()!.t));
    return { k: "welds" };
  }
  if (c.done) throw new Error(tr("svar: chybí komponenty – {0}", WELD_USAGE()));
  // sestava svar smazat N
  if (O.del.has(c.word()) && /^\d+$/.test(c.peek(1)?.t ?? "")) {
    c.i++;
    const ref = Number(c.next()!.t);
    if (!c.done) throw new Error(tr("svar: nečekané „{0}“ za číslem značky", c.peek()!.t));
    return { k: "weld", op: "del", ref };
  }
  const first = c.peek()!;
  // číslo bez # = značka svaru (úprava / smazání); komponenta pořadím má #k
  if (!first.q && /^\d+$/.test(first.t)) {
    c.i++;
    const ref = Number(first.t);
    if (ref < 1) throw new Error(tr("svar: značky se číslují od 1"));
    if (O.del.has(c.word())) {
      c.i++;
      if (!c.done) throw new Error(tr("svar: nečekané „{0}“ za smazat", c.peek()!.t));
      return { k: "weld", op: "del", ref };
    }
    const o = parseOpts(c, false);
    if (!Object.keys(o.sym).length && !o.name) throw new Error(tr("svar {0}: co změnit? – typ, velikost, délka, kolem, montážní… nebo smazat", ref));
    return { k: "weld", op: "edit", ref, sym: o.sym, ...(o.name ? { name: o.name } : {}) };
  }
  const a = c.next()!.t.trim();
  const tb = c.next();
  if (!tb || !tb.t.trim() || (!tb.q && (sizeOf(tb) || entOf(tb) || KIND.some(([, s]) => s.has(fold(tb.t)))))) throw new Error(tr("svar: chybí druhá komponenta spoje – sestava svar \"A\" \"B\" …"));
  const b = tb.t.trim();
  const o = parseOpts(c, true);
  return { k: "weld", op: "new", a, b, ...(o.ent ? { ent: o.ent } : {}), sym: o.sym, ...(o.name ? { name: o.name } : {}) };
}

/** výchozí data značky – jako nový prvek dílu Značka svaru (koutový a4) */
export const WELD_DEFAULT = (): Record<string, unknown> => ({ kind: "fillet", size: 4, length: 0, pitch: 0, allAround: false, field: false, otherSide: false, both: false, process: "", note: "" });

/** písmena velikosti, která k typu patří (a / z koutový, Ø / c děrový a bodový, s tupé a lemový) – asm-weld-check.ts */
const prefixesOf = weldPrefixesOf;

/**
 * Data značky po úpravě: `patch` přepíše `old`; změna typu bez nové velikosti zahodí písmeno velikosti (a ≠ s). Písmeno, které
 * k výslednému typu nepatří (s10 u koutového, a5 u V svaru), je chyba s nabídkou – typ se podle písmene tiše nemění.
 */
export function mergeSym(old: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out = { ...old, ...patch };
  if (patch.kind && patch.kind !== old.kind && !patch.prefix) delete out.prefix;
  const kind = symbolData(out).kind;
  if (typeof out.prefix === "string" && out.prefix && !prefixesOf(kind).includes(out.prefix)) {
    const hint = out.prefix === "s" ? tr("tupý svar zadejte typem (I, V, Y, X, ½V, ½Y, K, U, 2U, J, 2J)") : out.prefix === "Ø" ? tr("zadejte typ děrový nebo bodový") : tr("zadejte typ koutový");
    throw new Error(tr("svar: velikost {0}{1} nepatří k typu {2} ({3}) – {4}", String(out.prefix), String(out.size ?? ""), kindLabel(kind), prefixesOf(kind).map((x) => `${x}…`).join(" / "), hint));
  }
  return out;
}

const compLabel = (doc: CadDoc, id: string) => {
  const i = (doc.components ?? []).findIndex((c) => c.id === id);
  return i < 0 ? tr("(chybí)") : `#${i + 1} ${doc.components![i].name}`;
};

/** Řádek výpisu značky: „1 „Svar 1“ #1 Deska × #2 Žebro · Koutový a5 kolem · spoj E7“ */
export function asmWeldLine(doc: CadDoc, w: AsmWeld, i: number): string {
  return tr("{0} „{1}“ {2} × {3} · {4}{5}", i + 1, w.name ?? tr("Svar {0}", i + 1), compLabel(doc, w.a), compLabel(doc, w.b), symbolText(symbolData(w.sym)), w.ref ? tr(" · spoj {0}", w.ref) : w.at ? tr(" · spoj v místě dotyku") : tr(" · bez místa spoje (výkres: seznam Svary)"));
}

/** Výpis `sestava svary`. */
export function asmWeldLines(doc: CadDoc): string[] {
  const list = doc.asmWelds ?? [];
  if (!list.length) return [tr("= značky svarů sestavy: žádné – sestava svar \"A\" \"B\" [hrana E7] koutový a5")];
  return [tr("= značky svarů sestavy ({0}):", list.length), ...list.map((w, i) => `  ${asmWeldLine(doc, w, i)}`)];
}

/** text v uvozovkách pro řádek příkazu: "…", s uvozovkou uvnitř „…“; nejde-li zapsat (obojí, konec řádku) = null */
export const quoteText = (t: string): string | null => (/\n/.test(t) ? null : !t.includes('"') ? `"${t}"` : !/[„“]/.test(t) ? `„${t}“` : null);

/** Text volby značky pro skript / dialog (stejná slova jako rozbor, česky / anglicky / německy). */
export function asmWeldOptText(sym: Record<string, unknown>, lang: "cs" | "en" | "de" = "cs"): string {
  const s = symbolData(sym);
  const L = (cs: string, en: string, de: string) => (lang === "en" ? en : lang === "de" ? de : cs);
  const kindWord: Record<SymbolKind, string> = { fillet: L("koutový", "fillet", "kehlnaht"), square: L("lemový", "square", "bördelnaht"), plug: L("děrový", "plug", "lochnaht"), spot: L("bodový", "spot", "punktnaht"), surface: L("pájený", "brazed", "gelötet"), inclined: L("šikmý", "inclined", "schräg"), I: "I", V: "V", Y: "Y", X: "X", halfV: "½V", HY: "½Y", K: "K", U: "U", UU: "2U", J: "J", JJ: "2J" };
  const n = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", lang === "en" ? "." : ",");
  const pre = s.prefix ?? (s.kind === "fillet" ? "a" : s.kind === "plug" || s.kind === "spot" ? "Ø" : "s");
  const out = [kindWord[s.kind], `${pre}${n(s.size)}`];
  if (s.length > 0) out.push(`${L("délka", "length", "länge")} ${n(s.length)}`);
  if (s.pitch > 0) out.push(`${L("rozteč", "pitch", "teilung")} ${n(s.pitch)}`);
  if (s.count && s.count > 0) out.push(`${L("počet", "count", "anzahl")} ${s.count}`);
  if (s.angle) out.push(`${L("úhel", "angle", "winkel")} ${n(s.angle)}`);
  if (s.gap) out.push(`${L("mezera", "gap", "spalt")} ${n(s.gap)}`);
  if (s.rootFace) out.push(`${L("otupení", "rootface", "steg")} ${n(s.rootFace)}`);
  if (s.backing) out.push(L("podložka", "backing", "badsicherung"));
  if (s.allAround) out.push(L("kolem", "allaround", "ringsum"));
  if (s.field) out.push(L("montážní", "field", "baustelle"));
  if (s.otherSide) out.push(L("druhá strana", "other side", "gegenseite"));
  if (s.both) out.push(L("oboustranně", "both sides", "beidseitig"));
  if (s.process && /^[\w.,/-]+$/.test(s.process)) out.push(`${L("metoda", "process", "prozess")} ${s.process}`);
  const nq = s.note ? quoteText(s.note) : null;
  if (nq) out.push(`${L("poznámka", "note", "notiz")} ${nq}`);
  return out.join(" ");
}

/**
 * Řádky skriptu pro značky svarů sestavy (doc-script.ts): komponenty pořadím (#k ze skriptu), entita A, volby. Značka
 * s komponentou mimo skript nebo s textem, který nejde zapsat, se přeskočí (počet `skipped` → poznámka skriptu).
 */
export function asmWeldsScript(doc: CadDoc, idx: (id: string) => string | null, lang: "cs" | "en" | "de" = "cs"): { lines: string[]; skipped: number } {
  const lines: string[] = [];
  let skipped = 0;
  const head = lang === "en" ? "assembly weld" : lang === "de" ? "baugruppe naht" : "sestava svar";
  const nameW = lang === "en" ? "name" : lang === "de" ? "bezeichnung" : "název";
  const entW = (r: string) => (/^e/i.test(r) ? (lang === "en" ? "edge" : lang === "de" ? "kante" : "hrana") : /^f/i.test(r) ? (lang === "en" ? "face" : lang === "de" ? "fläche" : "plocha") : lang === "en" ? "vertex" : lang === "de" ? "ecke" : "vrchol");
  for (const w of doc.asmWelds ?? []) {
    const a = idx(w.a);
    const b = idx(w.b);
    const s = symbolData(w.sym);
    if (!a || !b || (w.name && !quoteText(w.name)) || (w.ref && /[\s"]/.test(w.ref)) || (s.note && !quoteText(s.note)) || (s.process && !/^[\w.,/-]+$/.test(s.process))) {
      skipped++;
      continue;
    }
    lines.push([head, a, b, w.ref ? `${entW(w.ref)} ${w.ref}` : "", asmWeldOptText(w.sym, lang), w.name ? `${nameW} ${quoteText(w.name)}` : ""].filter(Boolean).join(" "));
  }
  return { lines, skipped };
}

/**
 * Značky svarů sestavy pro výkres (kernel-ops → drawing-welds.ts `weldSymbolsOnSheet`): místo spoje ze souřadnic komponenty A do
 * světa sestavy. Značka bez místa spoje jde do seznamu svarů na listu; značka s chybějící komponentou se nekreslí.
 */
export function asmWeldMarks(doc: CadDoc): WeldMark[] {
  const comps = doc.components ?? [];
  const out: WeldMark[] = [];
  (doc.asmWelds ?? []).forEach((w, i) => {
    const A = comps.find((c) => c.id === w.a);
    if (!A || !comps.some((c) => c.id === w.b)) return;
    const R = rotMatrix(A.placement.rotation);
    const anchor = w.at ? { p: transformPoint(A.placement, w.at.p), dir: apply3(R, w.at.dir ?? [1, 0, 0]), out: apply3(R, w.at.out ?? [0, 0, 1]) } : null;
    out.push({ id: w.id, label: w.name ?? tr("Svar {0}", i + 1), sym: symbolData(w.sym), anchor });
  });
  return out;
}
