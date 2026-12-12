/**
 * Vlna 25 kolo 7 (A21, stopa a21d – bod 4): vyřešení změny bez Ø („místo 40 bude 42“) proti údajům zadání PŘED změnou.
 *  - změna s Ø nebo s druhem ze slov věty (change-target.ts) zůstane, jak je,
 *  - bez druhu: druhy rozměru, ve kterých číslo je (průměr díry / rozměr tělesa – každý člen zvlášť / hloubka / poloha);
 *    jediný → změna jen pro něj, žádný → beze změny, víc → nejednoznačná: každý výklad je samostatná varianta údajů.
 * Verdikt (brief-model.ts) vybere výklad, kterému model odpovídá, a protože výklad zvolil agent, je to K POTVRZENÍ.
 */
import type { BriefChange } from "../w25a21/brief-change";
import type { BriefFacts } from "../w25a21/brief-facts";
import { tr } from "../i18n";

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const MAX_VARIANTS = 8;
type Opt = { patch: Partial<BriefChange>; label: string };

function optionsOf(c: BriefChange, raw: BriefFacts): Opt[] {
  const out: Opt[] = [];
  if (raw.holes.some((h) => !h.thread && (eq(h.d, c.from) || (h.pcr !== undefined && eq(2 * h.pcr, c.from)))) || raw.tuples.some((t) => t.vals.some((v) => v.dia && eq(v.v, c.from)))) out.push({ patch: { dia: true }, label: tr("průměr") });
  const idx = new Set<number>();
  for (const t of raw.tuples) t.vals.forEach((v, i) => { if (!v.dia && eq(v.v, c.from)) idx.add(i); });
  const names = [tr("1. rozměr tělesa"), tr("2. rozměr tělesa"), tr("3. rozměr tělesa")];
  if (idx.size === 1 || (idx.size === 0 && raw.totalHeight !== undefined && eq(raw.totalHeight, c.from))) out.push({ patch: { target: "len" }, label: tr("rozměr tělesa") });
  else for (const i of [...idx].sort()) out.push({ patch: { target: "len", vi: i }, label: names[i] ?? tr("rozměr tělesa") });
  if (raw.holes.some((h) => h.depth !== undefined && eq(h.depth, c.from))) out.push({ patch: { target: "depth" }, label: tr("hloubka díry") });
  if (raw.holes.some((h) => h.pos.some(([a, b]) => eq(a, c.from) || eq(b, c.from)) || (h.sym?.pitch ?? []).some((p) => eq(p, c.from)))) out.push({ patch: { target: "pos" }, label: tr("poloha díry") });
  return out;
}

export function resolveChanges(changes: readonly BriefChange[], raw: BriefFacts): { variants: BriefChange[][]; ambiguous: { from: number; to: number; options: string[] }[] } {
  let variants: BriefChange[][] = [[]];
  const ambiguous: { from: number; to: number; options: string[] }[] = [];
  for (const c of changes) {
    if (c.dia || c.target) {
      variants = variants.map((v) => [...v, c]);
      continue;
    }
    const opts = optionsOf(c, raw);
    if (opts.length <= 1) {
      const one = opts.length ? { ...c, ...opts[0].patch } : c;
      variants = variants.map((v) => [...v, one]);
      continue;
    }
    ambiguous.push({ from: c.from, to: c.to, options: opts.map((o) => o.label) });
    const next: BriefChange[][] = [];
    for (const v of variants) for (const o of opts) if (next.length < MAX_VARIANTS) next.push([...v, { ...c, ...o.patch }]);
    variants = next;
  }
  return { variants, ambiguous };
}
