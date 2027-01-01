/**
 * Vlna 28, LT28-02 – tlakový ráz při zavření ventilu na konci potrubí: metoda charakteristik (Wylie, Streeter: Fluid Transients),
 * potrubí se stálým tlakem na vstupu, tření podle okamžité rychlosti.
 */
import { tr } from "../i18n";
import { PATM } from "../w28pneu/air";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { drag, modulus, waveSpeed, type Oil, type Tube } from "./oil";

export type SurgeIn = {
  tube: Tube;
  /** průtok před zavřením m³/s */
  q: number;
  /** přetlak u ventilu před zavřením Pa */
  p: number;
  /** doba zavření s, průřez klesá rovnoměrně */
  close: number;
  /** dovolený přetlak Pa */
  limit?: number;
  oil: Oil;
};
export type SurgeOut = {
  /** rychlost vlny m/s, rychlost oleje m/s, modul Pa */
  a: number;
  v: number;
  K: number;
  /** ráz při náhlém zavření podle Žukovského Pa */
  shock: number;
  /** největší a nejmenší přetlak v potrubí Pa */
  peak: number;
  dip: number;
  /** doba, za kterou se vlna vrátí s */
  echo: number;
  /** nejkratší zavření, které dovolený tlak ještě dodrží s; null = nedodrží ho ani pomalé */
  safe?: number | null;
  /** tlak u ventilu v čase */
  samples: { t: number; p: number }[];
  checks: Check[];
  notes: string[];
  doubts: string[];
};
/** jeden výpočet; N úseků potrubí, `waves` návratů vlny po zavření */
export function hammer(c: SurgeIn, N = 100, waves = 6): Pick<SurgeOut, "peak" | "dip" | "samples"> {
  const { tube, oil } = c;
  const A = (Math.PI * tube.d ** 2) / 4;
  const a = waveSpeed(oil, tube, c.p + PATM);
  const dt = tube.l / N / a;
  const B = (oil.rho * a) / A;
  const part: Tube = { ...tube, l: tube.l / N };
  const R = (q: number) => drag(oil, part, q);
  let P = Float64Array.from({ length: N + 1 }, (_, i) => c.p + (N - i) * R(c.q));
  let Q = new Float64Array(N + 1).fill(c.q);
  let [P1, Q1] = [new Float64Array(N + 1), new Float64Array(N + 1)];
  const inlet = P[0];
  let [peak, dip] = [Math.max(...P), Math.min(...P)];
  const samples = [{ t: 0, p: c.p }];
  const end = c.close + (waves * 2 * tube.l) / a;
  const steps = Math.ceil(end / dt);
  const every = Math.max(1, Math.floor(steps / 600));
  for (let k = 1; k <= steps; k++) {
    const t = k * dt;
    for (let i = 1; i < N; i++) {
      const plus = P[i - 1] + B * Q[i - 1] - R(Q[i - 1]);
      const minus = P[i + 1] - B * Q[i + 1] + R(Q[i + 1]);
      P1[i] = (plus + minus) / 2;
      Q1[i] = (plus - minus) / (2 * B);
    }
    P1[0] = inlet;
    Q1[0] = (inlet - (P[1] - B * Q[1] + R(Q[1]))) / B;
    const plus = P[N - 1] + B * Q[N - 1] - R(Q[N - 1]);
    // ventil: Q = τ·Q0·√(p/p0) do nádrže, průřez τ klesá rovnoměrně
    const open = c.close > 0 ? Math.max(0, 1 - t / c.close) : 0;
    const g = (open * c.q) ** 2 / c.p;
    Q1[N] = g ? (Math.sign(plus) * (-g * B + Math.sqrt(g * g * B * B + 4 * g * Math.abs(plus)))) / 2 : 0;
    P1[N] = plus - B * Q1[N];
    [P, P1] = [P1, P];
    [Q, Q1] = [Q1, Q];
    for (const p of P) {
      if (p > peak) peak = p;
      if (p < dip) dip = p;
    }
    if (k % every === 0 || k * dt >= end) samples.push({ t, p: P[N] });
  }
  return { peak, dip, samples };
}
export function solveSurge(c: SurgeIn): SurgeOut {
  const { tube, oil } = c;
  const A = (Math.PI * tube.d ** 2) / 4;
  const v = c.q / A;
  const a = waveSpeed(oil, tube, c.p + PATM);
  const shock = oil.rho * a * v;
  const echo = (2 * tube.l) / a;
  const r = hammer(c);
  const checks: Check[] = [];
  const notes: string[] = [];
  const doubts: string[] = [];
  const bar = (p: number) => `${n3(p / 1e5)} bar`;
  let safe: number | null | undefined;
  if (c.limit !== undefined) {
    const limit = c.limit;
    if (r.peak > limit) {
      const fits = (t: number) => hammer({ ...c, close: t }, 40, 2).peak <= limit;
      let [lo, hi] = [c.close, Math.max(echo, c.close)];
      let k = 0;
      while (!fits(hi) && k++ < 14) [lo, hi] = [hi, 2 * hi];
      if (k > 14) safe = null;
      else {
        for (let i = 0; i < 18; i++) {
          const mid = (lo + hi) / 2;
          if (fits(mid)) hi = mid;
          else lo = mid;
        }
        safe = hi;
      }
    }
    checks.push(r.peak <= limit
      ? { id: "loss", state: "ok", text: tr("tlak při zavření vystoupí na {0}, dovoleno je {1}", bar(r.peak), bar(limit)) }
      : { id: "loss", state: "bad", text: tr("tlak při zavření vystoupí na {0}, dovoleno je {1}", bar(r.peak), bar(limit)) + (safe ? `; ${tr("zavírejte aspoň {0} ms, nebo dejte k ventilu akumulátor", n3(safe * 1000))}` : `; ${tr("pomalejší zavření nestačí, zvětšete průměr potrubí")}`) });
  }
  if (r.dip < -0.9 * PATM) doubts.push(tr("odražená vlna stáhne tlak pod nulu a sloupec oleje se odtrhne; skutečný ráz po jeho návratu může být vyšší"));
  if (v > 10) doubts.push(tr("rychlost oleje nad 10 m/s"));
  notes.push(c.close <= echo ? tr("ventil zavře dřív, než se vlna vrátí ({0} ms) – ráz je plný podle Žukovského", n3(echo * 1000)) : tr("vlna se vrátí za {0} ms, ventil zavírá déle a ráz je menší než plný {1}", n3(echo * 1000), bar(shock)));
  notes.push(tube.hose ? tr("hadice: počítá se s růstem objemu 3 % na 200 bar, přesnou hodnotu má výrobce") : tube.wall ? tr("ocelová trubka se stěnou {0} mm", n3(tube.wall * 1000)) : tr("stěna trubky nezadaná, bere se tuhá – ráz vyjde spíš vyšší"));
  return { a, v, K: modulus(oil, c.p + PATM), shock, ...r, echo, ...(safe === undefined ? {} : { safe }), checks, notes, doubts };
}
export const surgeLimits = (): string => tr("Meze výpočtu: stálý tlak na začátku potrubí, průřez ventilu klesá rovnoměrně, olej se za ventilem vrací bez tlaku. Nestacionární přídavné tření se nepočítá, skutečné doznívání je rychlejší. Ověřeno proti Žukovskému a vzorci pro pomalé zavření.");
