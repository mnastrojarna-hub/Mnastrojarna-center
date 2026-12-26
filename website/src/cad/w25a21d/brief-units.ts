/**
 * Vlna 25 kolo 7 (A21, stopa a21d – nález N2 ověření kola 6): JEDNOTKY v zadání. Model MNCADu je v mm; zadání v cm / palcích
 * se před čtením údajů převede na mm, jinak „Deska 8 × 5 × 1 cm“ s modelem 8 × 5 × 1 mm prošla jako SHODA (falešné HOTOVO)
 * a správný model 80 × 50 × 10 byl NESHODA.
 *
 *  - jednotka za číslem platí pro celý ŘETĚZ čísel před ní: „8 × 5 × 1 cm“, „v 2; 2 cm“, „Ø0,8 cm“, „4 × 2 × 0,5 in“,
 *    „(1; 2) in“; počet kusů („4× Ø…“, „4 díry“), úhel (°), závit (M8) a tolerance (H7) se nepřevádějí;
 *  - věta „rozměry v cm“ / „vše v palcích“ / „all dimensions in inches“ / „Maße in cm“ převede všechna čísla zadání
 *    bez jednotky (kromě počtů, úhlů, závitů, norem a materiálu);
 *  - cm → × 10, dm → × 100, m / metr / meter → × 1000 (kolo 8, a21e), in / inch / palec / ″ / Zoll → × 25,4; mm zůstává;
 *  - kolo 8 (a21e): „in“ za číslem je palec, kromě předložky před anglickým / německým slovem („8 in the middle“,
 *    „4 in X direction“, „in der Mitte“) – „díra Ø0,25 in skrz“ = Ø6,35 (dřív se průměr díry nepřevedl);
 *  - kolo 8 (a21e): číslo BEZ jednotky v zadání, kde jiná čísla jednotku (cm, m, in) mají, je NEJASNÉ – vrátí se v `bare`;
 *    zadání se pak čte ve dvou výkladech (mm / jednotka zadání – brief-facts.ts) a předání je K POTVRZENÍ s otázkou (R23),
 *    nikdy tiše mm. `bareAs` = jednotka, kterou se čísla bez jednotky převedou (druhý výklad).
 * Čistá funkce bez jádra; vrací převedený text (s „mm“ místo jednotky) a seznam převodů pro protokol.
 */

import { MATERIAL_RES } from "../w25a21f/brief-material";
import { inIsNotInch } from "../w25a21k/brief-k";

const UNIT = String.raw`(cm|dm|metrech|metr[uyůe]?|meters?|metres?|metern?|m|in|inch(?:es)?|palc\w*|palec|″|"|zoll)`;
const isMetre = (u: string) => /^(?:m|metr\w*|meters?|metres?|metern?)$/i.test(u);
const factorOf = (u: string): number => {
  const x = u.toLowerCase();
  if (x === "cm") return 10;
  if (x === "dm") return 100;
  if (isMetre(x)) return 1000;
  return 25.4;
};
const labelOf = (u: string): string => {
  const x = u.toLowerCase();
  return x === "cm" ? "cm" : x === "dm" ? "dm" : isMetre(x) ? "m" : "in";
};
/** „in“ jako předložka: za ním anglické / německé slovo místa (ne jednotka) – „8 in the middle“, „4 in X direction“ */
const IN_PREP = /^\s+(?:the|a|an|each|every|both|all|its|this|that|these|those|one|two|three|four|[xyz](?:[- ]?(?:direction|richtung|axis|achse))?|line|rows?|pattern|circles?|directions?|der|die|das|dem|den|des|ein|eine|einem|einer|jeder|beiden|reihe|richtung|mitte|middle|cent(?:er|re)|kreis|positions?|place|total|width|height|length|depth|diameter|steps?|increments?)\b/i;
/** norma / materiál / drsnost / formát listu – čísla uvnitř nejsou rozměry (jako stripNorms v brief-facts.ts) */
const MASK = [...MATERIAL_RES, /\b(?:ISO|ČSN|CSN|DIN|EN|W\.?\s?Nr\.?)\s*\d[\d\s.-]*[\p{L}-]*/giu, /(?:materiál|material|werkstoff|ocel|steel|stahl)\b[^.;\n]*/giu, /\bRa\s*\d+(?:[.,]\d+)?/gu, /\b\d+\s*D\b/gu];
const GLOBAL = new RegExp(String.raw`(?:rozmer\w*|mir[ay]|kot[ay]|vse|vsechn\w*|udaj\w*|dimensions?|all|measurements?|masse|abmessungen|angaben|alle)\s+(?:jsou\s+|je\s+|are\s+|sind\s+)?(?:uveden\w*\s+|given\s+|angegeben\s+)?(?:v|ve|in)\s+${UNIT}(?![\p{L}])`, "u");
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** číslo; před ním smí být Ø, R (poloměr) nebo x („80x50“), jiné písmeno ne (M8, H7, A3) */
const NUM = /(?<![\d.,])(?<!(?![ØøR⌀xX])\p{L})(\d+(?:[.,]\d+)?)(?![\d])/gu;
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);

export type UnitConv = { unit: string; factor: number; from: string; to: string };
/** číslo bez jednotky v zadání s jednotkami (kolo 8, a21e) */
export type BareNum = { raw: string; at: number };

/** číslo na pozici `at` (délka `len`) je počet kusů / úhel / závit / tolerance – nepřevádí se */
function notLength(s: string, at: number, len: number): boolean {
  const before = s.slice(Math.max(0, at - 2), at);
  const after = s.slice(at + len, at + len + 24);
  if (/[MHhgGfFkKjJ]$/u.test(before) && !/[Ø⌀R]$/u.test(before)) return true; // M8, H7 (Ø a R jsou rozměr)
  if (/^\s*°/u.test(after)) return true;
  if (/^\s*[×x*]\s*(?=[Ø⌀]|M\d|\p{L})/u.test(after) && !/^\s*[×x*]\s*(?:cm|dm|in|mm)\b/u.test(after)) return true; // 4× Ø8, 2x M8
  if (/^\s*(?:diry|dira|der|otvor\w*|zub\w*|lopat\w*|draz\w*|rez\w*|kus\w*|ks|holes?|teeth|tooth|blades?|slots?|grooves?|pcs|bohrung\w*|zahn\w*|zahne|schaufel\w*|nut\w*|stuck|x\b(?!\s*\d)|times)\b/u.test(fold(after))) return true; // kolo 9 (a21f): „4 x 2 x 1/2 in“ – x mezi čísly je rozměr
  return false;
}

/** převede jednotky zadání na mm; beze změny, když zadání jiné jednotky nemá */
export function briefToMm(text: string, o: { /** kolo 8: druhý výklad – čísla bez jednotky v této jednotce */ bareAs?: string } = {}): { text: string; conv: UnitConv[]; bare: BareNum[]; units: string[] } {
  const conv: UnitConv[] = [];
  const masked = new Array<boolean>(text.length).fill(false);
  for (const re of MASK) for (const m of text.matchAll(re)) for (let i = m.index!; i < m.index! + m[0].length; i++) masked[i] = true;
  const edits: { a: number; b: number; s: string }[] = [];
  const done = new Set<number>();
  const units = new Set<string>();
  const convert = (a: number, len: number, f: number, u: string) => {
    if (done.has(a) || masked[a]) return;
    const raw = text.slice(a, a + len);
    const v = Number(raw.replace(",", ".")) * f;
    if (!Number.isFinite(v)) return;
    done.add(a);
    const to = fmt(v);
    edits.push({ a, b: a + len, s: to });
    conv.push({ unit: u, factor: f, from: raw, to });
  };
  // 1) jednotka za řetězem čísel
  for (const m of text.matchAll(new RegExp(String.raw`(\d)\s*\)?\s*${UNIT}(?![\p{L}\d])`, "giu"))) {
    const unitAt = m.index! + m[0].length - m[2].length;
    // „8 in the middle“ / „in der Mitte“ – předložka, ne palce (kolo 8: palec i před českým slovem „Ø0,25 in skrz“)
    if (/^in$/i.test(m[2]) && IN_PREP.test(text.slice(unitAt + 2))) continue;
    if (/^in$/i.test(m[2]) && inIsNotInch(text.slice(unitAt + 2))) continue; // kolo 14 (a21k): „… in 1.4301“, „in S355“, „in mm“
    // „M“ (velké) je závit / označení, ne metr
    if (m[2] === "M") continue;
    const f = factorOf(m[2]);
    const u = labelOf(m[2]);
    // řetěz: zpět přes čísla, ×, ;, čárky, mezery, závorky, Ø, R, pomlčky (rozsah) a spojky a / and / und
    let a = m.index! + 1;
    for (;;) {
      const pre = text.slice(0, a);
      const step = /(?:[\d.,;×x*()\s⌀Ø–-]|(?<![\p{L}])R|\s(?:a|and|und|az|bis|to)\s)$/u.exec(pre);
      if (!step || a === 0) break;
      a -= step[0].length;
    }
    const run = text.slice(a, unitAt);
    const lens = [...run.matchAll(NUM)].filter((n) => !notLength(text, a + n.index!, n[1].length));
    // „M8 in plate“ – za jednotkou není délka (jen závit / počet): jednotka se nepřepisuje
    if (!lens.length) continue;
    units.add(u);
    for (const n of lens) convert(a + n.index!, n[1].length, f, u);
    // uvnitř rozměrů „4″ × 2″“ jednotka zmizí (rozměry tělesa se čtou jako A × B), jinak „mm“
    edits.push({ a: unitAt, b: unitAt + m[2].length, s: /^\s*[×x*]\s*\d/u.test(text.slice(unitAt + m[2].length)) ? "" : "mm" });
  }
  // 2) „rozměry v cm“ – všechna čísla zadání bez jednotky
  const g = GLOBAL.exec(fold(text));
  if (g) {
    // jednotka ve větě „rozměry v cm“ → „mm“ (převod je pak idempotentní)
    const ua = g.index + g[0].length - g[1].length;
    edits.push({ a: ua, b: ua + g[1].length, s: "mm" });
    const f = factorOf(g[1]);
    const u = labelOf(g[1]);
    for (const n of text.matchAll(NUM)) {
      const at = n.index!;
      const after = text.slice(at + n[1].length);
      if (/^\s*mm\b/u.test(after)) continue;
      if (!notLength(text, at, n[1].length)) convert(at, n[1].length, f, u);
    }
  }
  // 3) kolo 8 (a21e): čísla bez jednotky v zadání s jednotkami – nejasná (mm, nebo jednotka zadání?)
  const bare: BareNum[] = [];
  if (!g && units.size) {
    const bf = o.bareAs ? factorOf(o.bareAs === "in" ? "in" : o.bareAs) : 0;
    for (const n of text.matchAll(NUM)) {
      const at = n.index!;
      if (done.has(at) || masked[at]) continue;
      const after = text.slice(at + n[1].length);
      if (/^\s*(?:mm\b|°)/u.test(after) || notLength(text, at, n[1].length)) continue;
      if (!(Number(n[1].replace(",", ".")) > 0)) continue;
      bare.push({ raw: n[1], at });
      if (bf) convert(at, n[1].length, bf, labelOf(o.bareAs!));
    }
  }
  if (!edits.length) return { text, conv, bare, units: [...units] };
  // úpravy odzadu (bez překryvů: jednotka a čísla se nepřekrývají)
  const uniq = [...new Map(edits.map((e) => [e.a, e])).values()].sort((p, q) => q.a - p.a);
  let out = text;
  for (const e of uniq) out = out.slice(0, e.a) + e.s + out.slice(e.b);
  return { text: out, conv, bare, units: [...units] };
}

/** krátký popis převodu pro protokol: „cm → mm (× 10): 8 → 80, 5 → 50 …“ */
export function convSummary(conv: readonly UnitConv[]): string {
  const by = new Map<string, UnitConv[]>();
  for (const c of conv) by.set(c.unit, [...(by.get(c.unit) ?? []), c]);
  return [...by.entries()].map(([u, cs]) => `${u} → mm (× ${String(cs[0].factor).replace(".", ",")}): ${cs.slice(0, 8).map((c) => `${c.from} → ${c.to.replace(".", ",")}`).join(", ")}${cs.length > 8 ? " …" : ""}`).join("; ");
}
