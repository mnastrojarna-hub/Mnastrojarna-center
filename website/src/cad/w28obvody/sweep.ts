/** Vlna 28, LT28-05 – frekvenční charakteristika kolem pracovního bodu: přenos výstup/vstup, fáze a mezní kmitočty (−3 dB). */
import { tr } from "../i18n";
import { solveComplex } from "./linalg";
import { linearized, matrices, stateOf, type Layout } from "./mna";
import { CircuitError, isAc, type Net } from "./net";

export type Bode = {
  src: string; out: string;
  f: number[]; /** zesílení V/V (proudový vstup V/A) a fáze [°] bez skoků */ mag: number[]; ph: number[];
  /** největší zesílení a kde je */
  top: { f: number; mag: number; ph: number };
  /** pokles o 3 dB pod největší zesílení, v rozsahu výpočtu */
  low?: number; high?: number;
  /** kmitočet, kde zesílení projde jedničkou shora */
  unity?: number;
};
const PER_DECADE = 50;

export function bode(net: Net, q: Layout, bias: Float64Array, f0: number | undefined): Bode {
  const s = net.sweep!;
  const srcs = net.els.filter((e) => e.k === "U" || e.k === "I");
  const ac = srcs.filter(isAc);
  const src = s.src ? srcs.find((e) => e.name === s.src) : ac.length === 1 || !srcs[1] ? (ac[0] ?? srcs[0]) : undefined;
  if (!src) throw new CircuitError(tr("frekvence"), s.src ? tr("zdroj {0} v obvodu není", s.src) : tr("není jasné, který zdroj je vstup"), tr("napiš třeba: frekvence 10 Hz 100 kHz vstup {0}", srcs[0]?.name ?? "U1"));
  const out = s.out ?? q.nodes[q.nodes.length - 1];
  const at = q.at.get(out);
  if (at === undefined || at < 0) throw new CircuitError(tr("frekvence"), tr("výstupní uzel {0} v obvodu není, nebo je to nula", out), tr("napiš třeba: frekvence 10 Hz 100 kHz výstup {0}", q.nodes[q.nodes.length - 1]));
  const { G, C } = matrices(net, q, stateOf(net, Infinity), f0);
  const J = linearized(net, q, G, bias);
  const b = new Float64Array(q.n);
  b[q.cur.get(src.name)!] = src.k === "I" ? -1 : 1;
  const zero = new Float64Array(q.n);
  const gain = (f: number): [number, number] => {
    const w = 2 * Math.PI * f;
    const x = solveComplex(J, C.map((v) => v * w), b, zero, q.n);
    return [Math.hypot(x.re[at], x.im[at]), (Math.atan2(x.im[at], x.re[at]) * 180) / Math.PI];
  };
  const N = Math.max(2, Math.min(600, Math.ceil(PER_DECADE * Math.log10(s.to / s.from)) + 1));
  const f = Array.from({ length: N }, (_, k) => s.from * (s.to / s.from) ** (k / (N - 1)));
  const all = f.map(gain);
  const mag = all.map((x) => x[0]);
  const ph = all.map((x) => x[1]);
  for (let k = 1; k < N; k++) ph[k] += 360 * Math.round((ph[k - 1] - ph[k]) / 360);
  const k = mag.indexOf(Math.max(...mag));
  /** přesný kmitočet, kde zesílení projde hodnotou v mezi dvěma body */
  const find = (a: number, c: number, v: number): number => {
    let [lo, hi] = [Math.log(a), Math.log(c)];
    const up = gain(a)[0] > v;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (gain(Math.exp(m))[0] > v === up) lo = m;
      else hi = m;
    }
    return Math.exp((lo + hi) / 2);
  };
  const cut = mag[k] / Math.SQRT2;
  let i = k;
  while (i > 0 && mag[i - 1] > cut) i--;
  let j = k;
  while (j < N - 1 && mag[j + 1] > cut) j++;
  const u = mag.findIndex((m, n) => n > 0 && m < 1 && mag[n - 1] >= 1);
  return { src: src.name, out, f, mag, ph, top: { f: f[k], mag: mag[k], ph: ph[k] }, ...(i > 0 ? { low: find(f[i - 1], f[i], cut) } : {}), ...(j < N - 1 ? { high: find(f[j], f[j + 1], cut) } : {}), ...(u > 0 ? { unity: find(f[u - 1], f[u], 1) } : {}) };
}
export const db = (m: number) => 20 * Math.log10(Math.max(m, 1e-300));
