/**
 * Vlna 28, LT28-04 – čas vypnutí jističe a pojistky jako pásmo (nejdřív, nejpozději).
 * Jistič: bimetal = ohřívané těleso s jednou časovou konstantou, usazené na všeobecně známé meze 1,13 / 1,45 / 2,55 × In; zkratová
 * spoušť okamžitě od 3–5 (B), 5–10 (C), 10–20 (D) × In. Spoušť táhne okamžitý proud, proto stejnosměrný proud potřebuje √2krát víc.
 * Pojistka gG: zjednodušené pásmo v logaritmických souřadnicích; přesný čas má jen křivka výrobce, výsledek je proto orientační.
 */
import type { FuseType } from "./net";

export type Band = { fast: number; slow: number };
export const MAGNETIC: Record<"B" | "C" | "D", [number, number]> = { B: [3, 5], C: [5, 10], D: [10, 20] };
/** nejdelší čas zkratové spouště; nejkratší je řád poloviny periody */
export const INSTANT = { fast: 0.005, slow: 0.1 };
export const HOLD = { breaker: [1.13, 1.45], fuse: [1.25, 1.6] } as const;
const heat = (r: number, r0: number) => Math.log((r * r) / (r * r - r0 * r0));
/** časové konstanty bimetalu: v 2,55 × In vypne nejdřív za 1 s, nejpozději za 60 s (nad 32 A za 120 s) */
export const TAU_FAST = 1 / heat(2.55, HOLD.breaker[0]);
export const tauSlow = (In: number): number => (In > 32 ? 120 : 60) / heat(2.55, HOLD.breaker[1]);

const FAST: [number, number][] = [[1.25, 3600], [2, 10], [5, 0.1]];
const SLOW: [number, number][] = [[1.6, 3600], [5.8, 5], [14.5, 0.1]];
function onCurve(c: [number, number][], r: number): number {
  if (r <= c[0][0]) return Infinity;
  const last = c[c.length - 1];
  // za poslední hodnotou se drátek přetaví bez odvodu tepla: I²t je stálé
  if (r >= last[0]) return last[1] * (last[0] / r) ** 2;
  const k = c.findIndex((p) => p[0] > r);
  const [[r0, t0], [r1, t1]] = [c[k - 1], c[k]];
  return t0 * (r / r0) ** (Math.log(t1 / t0) / Math.log(r1 / r0));
}
/** pásmo času vypnutí při stálém efektivním proudu I [A] */
export function tripBand(type: FuseType, In: number, I: number, dc = false): Band {
  const r = I / In;
  if (type === "gG") return { fast: onCurve(FAST, r), slow: onCurve(SLOW, r) };
  const [lo, hi] = MAGNETIC[type].map((x) => x * (dc ? Math.SQRT2 : 1));
  const th = (r0: number, tau: number) => (r > r0 ? tau * heat(r, r0) : Infinity);
  const fast = th(HOLD.breaker[0], TAU_FAST);
  const slow = th(HOLD.breaker[1], tauSlow(In));
  return { fast: r >= lo ? Math.min(INSTANT.fast, fast) : fast, slow: r >= hi ? Math.min(INSTANT.slow, slow) : slow };
}

/** sledování jističe nebo pojistky v průběhu: po každém kroku vrátí, zda už mohl (fast) a zda už musel (slow) vypnout */
export class TripWatch {
  /** poměrné ohřátí bimetalu (1 = ustálené při In), pojistka: proud vyhlazený na 10 ms a spotřebovaný díl času */
  private th = [0, 0];
  private q = 0;
  private used = [0, 0];
  private mag = -1;
  fast = Infinity;
  slow = Infinity;
  constructor(
    readonly type: FuseType,
    readonly In: number,
  ) {}
  step(t: number, h: number, i0: number, i1: number): void {
    const sq = (i0 * i0 + i0 * i1 + i1 * i1) / 3 / this.In ** 2;
    if (this.type === "gG") {
      const e = Math.exp(-h / 0.01);
      this.q = sq + (this.q - sq) * e;
      const b = tripBand("gG", 1, Math.sqrt(this.q));
      this.used[0] += h / b.fast;
      this.used[1] += h / b.slow;
      if (this.used[0] >= 1) this.fast = Math.min(this.fast, t);
      if (this.used[1] >= 1) this.slow = Math.min(this.slow, t);
      return;
    }
    [TAU_FAST, tauSlow(this.In)].forEach((tau, k) => (this.th[k] = sq + (this.th[k] - sq) * Math.exp(-h / tau)));
    if (this.th[0] >= HOLD.breaker[0] ** 2) this.fast = Math.min(this.fast, t);
    if (this.th[1] >= HOLD.breaker[1] ** 2) this.slow = Math.min(this.slow, t);
    const peak = Math.max(Math.abs(i0), Math.abs(i1)) / this.In / Math.SQRT2;
    const [lo, hi] = MAGNETIC[this.type];
    if (peak >= lo) this.fast = Math.min(this.fast, t + INSTANT.fast);
    if (peak >= hi && this.mag < 0) {
      this.mag = t;
      this.slow = Math.min(this.slow, t + INSTANT.slow);
    }
  }
}
