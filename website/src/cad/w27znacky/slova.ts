/**
 * Vlna 27 (VM27-07): slova značek výkresu (cs, en, de) → údaje. Stejný zápis berou příkazy `výkres značka …`, `výkres upravit …`
 * i pole v oknech.
 */
import { isBraze, type SymbolData, type SymbolKind } from "../ext/weld-symbol";
import { tr } from "../i18n";
import type { Lay, RoughSym } from "./kresba";
import { EDGE_RE } from "./kresba";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const num = (s: string) => Number(s.replace("−", "-").replace(",", "."));

const LAY: Record<string, Lay> = { "=": "=", "⊥": "⊥", "|": "⊥", x: "X", m: "M", c: "C", r: "R", p: "P", rovnobezne: "=", parallel: "=", kolmo: "⊥", perpendicular: "⊥", senkrecht: "⊥", krizem: "X", crossed: "X", gekreuzt: "X", vsesmerne: "M", soustredne: "C", concentric: "C", konzentrisch: "C", paprskovite: "R", radial: "R", bez: "P" };
export const layOf = (s: string): Lay | undefined => LAY[fold(s)];
export function matOf(s: string): RoughSym["mat"] | null | undefined {
  const f = fold(s).replace(/[\s_-]/g, "");
  if (["ano", "yes", "ja", "suberem", "remove", "mitabtrag", "nutny"].includes(f)) return "remove";
  if (["ne", "no", "nein", "bezuberu", "none", "ohneabtrag"].includes(f)) return "none";
  if (["libovolne", "any", "beliebig", "auto"].includes(f)) return null;
  return undefined;
}

/** „Ra 1,6 s úběrem způsob "broušeno" směr ⊥ dokola“ → údaje drsnosti */
export function roughWordsOf(words: { s: string; key?: string }[]): RoughSym {
  const ra: string[] = [];
  const o: Omit<RoughSym, "ra"> = {};
  for (let i = 0; i < words.length; i++) {
    const w = fold(words[i].s);
    const nx = fold(words[i + 1]?.s ?? "");
    if ((["s", "with", "mit"].includes(w) && /^(uberem|removal|abtrag)/.test(nx)) || (["bez", "without", "ohne"].includes(w) && /^(uberu|removal|abtrag)/.test(nx))) {
      o.mat = ["bez", "without", "ohne"].includes(w) ? "none" : "remove";
      i++;
    } else if (["smer", "lay", "rillenrichtung"].includes(w)) {
      const l = layOf(words[++i]?.s ?? "");
      if (!l) throw new Error(tr("drsnost: směr stop je =, ⊥, X, M, C, R nebo P"));
      o.lay = l;
    } else if (["zpusob", "process", "verfahren"].includes(w) && words[i + 1]) o.proc = words[++i].s;
    else if (["dokola", "around", "umlaufend"].includes(w)) o.around = true;
    else ra.push(words[i].s);
  }
  let s = ra.join(" ").trim();
  if (/^\d/.test(s)) s = `Ra ${s}`;
  return { ra: s, ...o };
}

const KIND: Record<string, SymbolKind> = {
  koutovy: "fillet", fillet: "fillet", kehlnaht: "fillet", i: "I", v: "V", y: "Y", x: "X", "½v": "halfV", "1/2v": "halfV", hv: "halfV", "½y": "HY", hy: "HY", k: "K", u: "U", "2u": "UU", j: "J", "2j": "JJ",
  derovy: "plug", plug: "plug", lochnaht: "plug", bodovy: "spot", spot: "spot", punktnaht: "spot",
  pajeny: "surface", brazed: "surface", soldered: "surface", gelotet: "surface", geloetet: "surface", plosny: "surface", surface: "surface", flachennaht: "surface", flaechennaht: "surface", lepeny: "surface", glued: "surface", geklebt: "surface",
  sikmy: "inclined", inclined: "inclined", scarf: "inclined", schrag: "inclined", schraeg: "inclined", schragnaht: "inclined",
};
/** „koutový a5 délka 50 počet 3 rozteč 100 kolem montážní metoda 135“ → značka svaru ISO 2553 */
export function weldOfWords(words: { s: string }[]): SymbolData {
  const d: SymbolData = { kind: "fillet", size: 0, length: 0, pitch: 0, allAround: false, field: false, otherSide: false, note: "" };
  const val = (i: number, what: string): number => {
    const n = num(words[i]?.s ?? "");
    if (!(n > 0)) throw new Error(tr("svar: {0} potřebuje kladné číslo", what));
    return n;
  };
  for (let i = 0; i < words.length; i++) {
    const s = words[i].s;
    const w = fold(s);
    const m = /^([azsØ⌀])(\d+(?:[.,]\d+)?)$/i.exec(s);
    // „pájený šikmý“ i „šikmý pájený“: druh spoje rozhodne slovo šikmý
    if (KIND[w]) d.kind = KIND[w] === "surface" && d.kind === "inclined" ? "inclined" : KIND[w];
    else if (["pajka", "filler", "solder", "lot"].includes(w) && words[i + 1]) {
      d.filler = words[++i].s;
      if (/^[A-Z][a-z]?$/.test(d.filler) && /^\d{2,3}$/.test(words[i + 1]?.s ?? "")) d.filler += ` ${words[++i].s}`; // Ag 156
    }
    else if (m) {
      d.size = num(m[2]);
      d.prefix = m[1].replace("⌀", "Ø").replace(/[AZS]/, (c) => c.toLowerCase());
    } else if (["delka", "length", "lange", "laenge"].includes(w)) d.length = val(++i, tr("délka"));
    else if (["pocet", "count", "anzahl"].includes(w)) d.count = Math.round(val(++i, tr("počet")));
    else if (["roztec", "pitch", "abstand", "teilung"].includes(w)) d.pitch = val(++i, tr("rozteč"));
    else if (["uhel", "angle", "winkel"].includes(w)) d.angle = val(++i, tr("úhel"));
    else if (["mezera", "gap", "spalt"].includes(w)) d.gap = val(++i, tr("mezera"));
    else if (["metoda", "process", "verfahren"].includes(w) && words[i + 1]) d.process = words[++i].s;
    else if (["kolem", "dokola", "around", "umlaufend"].includes(w)) d.allAround = true;
    else if (["montazni", "field", "site", "montage"].includes(w)) d.field = true;
    else if (["oboustranne", "oboustranny", "both", "beidseitig"].includes(w)) d.both = true;
    else if (w === "druha" && ["strana", "side"].includes(fold(words[i + 1]?.s ?? ""))) {
      d.otherSide = true;
      i++;
    } else if (["other", "andere"].includes(w)) {
      d.otherSide = true;
      i++;
    } else throw new Error(tr("svar: neznámé „{0}“ – např. koutový a5 délka 50 počet 3 rozteč 100 kolem montážní metoda 135", s));
  }
  if (!(d.size > 0) && !isBraze(d.kind)) throw new Error(tr("svar: zadejte velikost, např. a5, z7, s8"));
  return d;
}

/** hodnota stavu hrany nebo chyba */
export function edgeOf(s0: string): string {
  const s = s0.trim().replace(/-/g, "−");
  if (!s || !EDGE_RE.test(s)) throw new Error(tr("stav hrany: hodnota se znaménkem, např. −0,3 (úběr), +0,2 (otřep), ±0,05 (ostrá)"));
  return s;
}
