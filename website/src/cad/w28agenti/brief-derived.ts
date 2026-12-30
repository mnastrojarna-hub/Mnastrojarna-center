/**
 * Údaje, které plynou jen ze zadání, ale dřív se hlásily jako „doplněno agentem“ (vlna 28, AG28-02). Čisté funkce:
 *
 *  - rovné části plechu: „úhelník 60 × 40, tloušťka 2, vnitřní poloměr ohybu 2“ udává vnější rozměry; prvky plechu se
 *    zadávají délkou rovné části = rameno − (tloušťka + poloměr) → 56 a 36,
 *  - dno kapsy: „deska tloušťky 12, kapsa hloubky 5“ → dno ve výšce 7,
 *  - polohy osazení a celková délka hřídele z úseků,
 *  - vnitřní průměr trubky a pouzdra: „Ø50/Ø40“, „vnitřní Ø25“ → otvor v ose.
 */
import { briefFacts, briefTokens, fold } from "../w25a21/brief-facts";
import { briefNormalize } from "../w25a21d/brief-normalize";

const N = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s: string) => Number(s.replace(",", "."));
const THICK = new RegExp(String.raw`(?:tloustk\w*|tl\.|thick(?:ness)?|dicke|blechdicke)\s*(?:plechu\s+|je\s+|=\s*|of\s+|von\s+)?${N}|${N}\s*mm\s+(?:thick|dick|tlust\w*)|(?<![\p{L}\d])t\s*=\s*${N}`, "u");
const BEND = /ohyb|bend|bieg/u;
const RADIUS = new RegExp(String.raw`(?:(?:polomer\w*|(?:biege|bend\s+|bending\s+)?radius\w*|radien)(?:\s+(?:ohyb\w*|of\s+bend|bend))?|(?<![\p{L}\d])r)\s*(?:je\s+|=\s*|of\s+|von\s+)?${N}`, "u");

/** tloušťka a vnitřní poloměr ohybu ze zadání plechu; null = zadání není plech s ohybem nebo údaj chybí */
export function bendOf(briefs: readonly string[]): { t: number; r: number } | null {
  const text = briefs.map((b) => fold(briefNormalize(b).text)).join("\n");
  if (!BEND.test(text)) return null;
  const t = THICK.exec(text);
  const r = RADIUS.exec(text);
  return t && r ? { t: num(t[1] ?? t[2] ?? t[3]), r: num(r[1]) } : null;
}

/** délky, které ze zadání plynou: rovné části plechu a výška dna kapsy */
export function briefDerived(briefs: readonly string[]): number[] {
  const f = briefFacts(briefs);
  const out: number[] = [];
  const b = bendOf(briefs);
  if (b) {
    const back = b.t + b.r;
    for (const L of new Set(f.toks.filter((x) => x.role === "len" && x.v > back).map((x) => x.v))) out.push(L - back, L - 2 * back);
  }
  const heights = f.tuples.filter((t) => t.vals.length === 3 && t.vals.every((v) => !v.dia)).map((t) => t.vals[2].v);
  for (const p of f.pockets ?? []) if (p.depth !== undefined) for (const h of heights) out.push(h - p.depth);
  out.push(...stepPositions(briefs));
  return out.filter((v) => v > 0).map((v) => Math.round(v * 1e6) / 1e6);
}

/** vnitřní průměry trubky / pouzdra (text složený bez diakritiky) */
export function briefBores(ft: string): number[] {
  const out: number[] = [];
  const t = ft.replace(/ø/g, "Ø");
  for (const m of t.matchAll(new RegExp(String.raw`[Ø⌀]\s*${N}\s*/\s*[Ø⌀]\s*${N}`, "gu"))) out.push(Math.min(num(m[1]), num(m[2])));
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:vnitrni\w*|inner|inside|innen|innere\w*)\s*(?:prumer\w*\s*|diameter\s*|durchmesser\s*)?[Ø⌀]\s*${N}`, "gu"))) out.push(num(m[1]));
  return out;
}

/** úseky hřídele „Ø30 × 30, Ø45 × 80, Ø30 × 30“ po zadáních – i se shodnými úseky (briefFacts shodné slévá) */
const stacks = (briefs: readonly string[]): number[][] =>
  briefs.map((b) => briefTokens(briefNormalize(b).text).tuples.filter((t) => t.vals.length === 2 && t.vals[0].dia && !t.vals[1].dia).map((t) => t.vals[1].v)).filter((s) => s.length > 1);
/** celková délka hřídele z úseků */
export const stackLengths = (briefs: readonly string[]): number[] => stacks(briefs).map((s) => s.reduce((a, v) => a + v, 0));
/** polohy osazení od levého i pravého čela */
const stepPositions = (briefs: readonly string[]): number[] => stacks(briefs).flatMap((s) => s.flatMap((_, i) => [s.slice(0, i + 1), s.slice(i)].map((x) => x.reduce((a, v) => a + v, 0))));
