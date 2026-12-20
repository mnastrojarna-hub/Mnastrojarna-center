/**
 * Kolo 18 (fronta): tlačná pružina s požadovaným zdvihem, který nedá (vzpěr sK < zdvih, pracovní délka pod Ln) – hláška
 * nově nabídne konkrétní L0 a n (stejné stoupání a drát), se kterými požadovaný zdvih projde, místo obecné rady.
 *
 * Hledá se nejbližší kombinace: L0 po 0,5 mm (kratší pružina je stabilnější proti vzpěru, pro nedostatek délky delší),
 * n nejvýš se stejným stoupáním, po 0,5 závitu dolů; podmínky: L0 − (Ln + Sa) ≥ zdvih a (vzpěr nehrozí nebo sK ≥ zdvih).
 */
import { tr } from "../i18n";
import { fmt } from "../springs/types";

export type SpringHintCtx = {
  d: number;
  D: number;
  L0: number;
  n: number;
  dead: number;
  /** délka na doraz pro celkový počet závitů */
  ln: (nt: number) => number;
  /** kritický zdvih vzpěru pro volnou délku (NaN = vzpěr nehrozí) */
  sk: (L0: number) => number;
};

const f1 = (v: number) => fmt(v, 1);
const sa = (c: SpringHintCtx, n: number) => (0.0015 * (c.D * c.D) / c.d + 0.1 * c.d) * n;

/** návrh L0 / n pro zdvih `s` [mm]; null = žádná kombinace se stejným drátem a průměrem */
export function springForStroke(c: SpringHintCtx, s: number, buckling: boolean): { L0: number; n: number } | null {
  if (!(s > 0) || !(c.n > 0) || !(c.L0 > 0)) return null;
  const pitch = (c.L0 - c.dead * c.d) / c.n; // délka na činný závit ve volném stavu
  const ok = (L0: number) => {
    // nejvíc závitů (nejmenší napětí), které zdvih ještě dovolí – od stejného stoupání dolů po 0,5 závitu
    const nMax = Math.floor(((L0 - c.dead * c.d) / pitch) * 2) / 2;
    const k = c.sk(L0);
    if (Number.isFinite(k) && k < s - 1e-9) return null;
    for (let n = nMax; n >= 2; n -= 0.5) if (L0 - c.ln(n + c.dead) - sa(c, n) >= s - 1e-9) return { L0, n };
    return null;
  };
  // vzpěr: nejdřív kratší (stabilnější), pak delší; nedostatek délky: nejdřív delší
  const order: number[] = [];
  for (let i = 1; i <= 800; i++) order.push(...(buckling ? [c.L0 - i * 0.5, c.L0 + i * 0.5] : [c.L0 + i * 0.5, c.L0 - i * 0.5]));
  for (const L0 of order) {
    if (L0 <= c.d * (c.dead + 2)) continue;
    const r = ok(Math.round(L0 * 10) / 10);
    if (r) return r;
  }
  return null;
}

/** doplněk hlášky: „ – pro zdvih 45 mm např. L0 96 mm, n 15,5 (stejný drát a průměr)“ */
export function strokeHint(c: SpringHintCtx, s: number, buckling: boolean): string {
  const r = springForStroke(c, s, buckling);
  if (!r) return tr(" – zdvih {0} mm se stejným drátem a průměrem nedá: větší průměr vinutí, silnější drát nebo vedení", f1(s));
  return tr(" – pro zdvih {0} mm např. L0 {1} mm, n {2} (stejný drát a průměr; pružina … L0 {1} n {2})", f1(s), f1(r.L0), f1(r.n));
}
