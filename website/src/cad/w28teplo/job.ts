/**
 * Vlna 28, SI28-03 – výpočet tepla v jádře: stavba dílu, dvě sítě po sobě, ustálený stav nebo průběh v čase a na přání
 * roztažení a tepelné napětí stejnou cestou jako pevnost.
 */
import { span, withWork } from "../w28pevnost/progress";
import { buildDoc } from "../build";
import type { CadDoc } from "../types";
import { mapOf, statOf, surfaceOf, type Spot, type StrengthOut } from "../w28pevnost/job";
import { MeshError, tetMesh, type Surface, type TetMesh, type V3 } from "../w28pevnost/mesh";
import { freeHold, solveStatic, SolveError, type Loads, type Mat, type Support } from "../w28pevnost/solve";
import { assemble, hasSink, steady, transient, type Bound, type HeatMat } from "./solve";

/** proč výpočet nevyšel; `sink` = teplo nemá kudy odejít, `heat` = soustava se neustálila */
export type HeatWhy = "face" | "size" | "coarse" | "empty" | "volume" | "sink" | "heat" | "loose";
export type HeatReq = {
  mat: HeatMat;
  bounds: Bound[];
  /** teplo v celém dílu W */
  source: number;
  /** čas s; chybí = ustálený stav */
  time?: number;
  /** počáteční teplota °C; k ní se počítá i roztažení */
  start: number;
  stress?: { mat: Mat; supports: Support[]; loads: Loads; free: boolean };
  size?: number;
};
export type Curve = { t: number[]; max: number[]; min: number[]; mean: number[] };
export type HeatOut = {
  why?: HeatWhy;
  runs: { h: number; nodes: number; cells: number; max: number; min: number; /** největší napětí, i mimo vetknutí, a odhad chyby */ vm?: number; clear?: number; error?: number }[];
  /** mm³, mm */
  volume: number;
  thick: number;
  max: Spot;
  min: Spot;
  mean: number;
  /** teplo do dílu z každé podmínky [W] a její plocha [mm²] – na konci zadaného času nebo v ustáleném stavu */
  flows: { w: number; area: number }[];
  /** teplo uložené v dílu od začátku [J] */
  stored?: number;
  curve?: Curve;
  /** ustálený stav pro srovnání s koncem času */
  later?: { max: number; min: number };
  /** napětí; `t` = čas, ke kterému patří (jen ohřev v čase) */
  stat?: NonNullable<StrengthOut["stat"]> & { t?: number };
  /** změna rozměrů X, Y, Z [mm] */
  grow?: V3;
  /** povrch: teplota (vm) a posunutí; napětí ve druhé mapě */
  map?: NonNullable<StrengthOut["map"]>;
  stress?: Float32Array;
  ms: number;
};
const FIRST = 11_000;
const FIRST_TIME = 4_000;
const LAST = 90_000;
const NONE: Spot = { v: 0, p: [0, 0, 0], face: -1 };

function spots(m: TetMesh, T: ArrayLike<number>): { max: Spot; min: Spot } {
  const face = new Int32Array(T.length).fill(-1);
  for (let i = 0; i < m.bf.length; i++) if (m.bf[i] >= 0) for (let k = 0; k < 6; k++) face[m.bt[6 * i + k]] = m.bf[i];
  let [a, b] = [0, 0];
  for (let i = 1; i < T.length; i++) {
    if (T[i] > T[a]) a = i;
    if (T[i] < T[b]) b = i;
  }
  const s = (i: number): Spot => ({ v: T[i], p: [m.x[3 * i], m.x[3 * i + 1], m.x[3 * i + 2]], face: face[i] });
  return { max: s(a), min: s(b) };
}

export function heatOf(s: Surface & { volume: number; area: number }, req: HeatReq, step?: (done: number, total: number) => void): HeatOut {
  // síť a řešení napětí hlásí podíl samy (w28pevnost/progress.ts); úsek jim nastaví výpočet níž
  const total = 100 * (req.size ? 1 : 2);
  return withWork(step && ((part) => step(Math.round(total * part), total)), () => heatRun(s, req, step));
}

function heatRun(s: Surface & { volume: number; area: number }, req: HeatReq, step?: (done: number, total: number) => void): HeatOut {
  const t0 = Date.now();
  const thick = (2 * s.volume) / s.area;
  const out: HeatOut = { runs: [], volume: s.volume, thick, max: NONE, min: NONE, mean: 0, flows: [], ms: 0 };
  const end = (why?: HeatWhy): HeatOut => ({ ...out, ...(why ? { why } : {}), ms: Date.now() - t0 });
  if (!req.time && !hasSink(req.bounds)) return end("sink");
  const total = 100 * (req.size ? 1 : 2);
  const first = req.size ?? Math.min(Math.cbrt((16 * s.volume) / (req.time || req.stress ? FIRST_TIME : FIRST)), 0.9 * thick);
  try {
    for (let k = 0; k < (req.size ? 1 : 2); k++) {
      const h = k ? out.runs[0].h / 1.4 : first;
      if ((16 * s.volume) / h ** 3 > (req.size ? 2 : 1) * LAST) {
        if (k) break;
        return end("size");
      }
      step?.(100 * k, total);
      // samotná síť zabere z úseku jen začátek, zbytek patří teplu
      if (!req.time) span((100 * k) / total, (100 * k + 90) / total);
      const m = tetMesh(s, h);
      if (Math.abs(m.volume / s.volume - 1) > 0.03) {
        if (k) break;
        return end("volume");
      }
      const sys = assemble(m, req.mat, req.bounds, req.source);
      const cap = sys.cap.reduce((a, c) => a + c, 0);
      const mean = (q: ArrayLike<number>) => sys.cap.reduce((a, c, i) => a + c * q[i], 0) / cap;
      let T: Float64Array;
      let rate: Float64Array | null = null;
      /** okamžik s největším rozdílem teplot v dílu */
      let steep: { d: number; t: number; T: Float64Array } | null = null;
      if (req.time) {
        const T0 = new Float64Array(sys.n).fill(req.start);
        const c: Curve = { t: [], max: [], min: [], mean: [] };
        const temps = req.bounds.flatMap((b) => (b.kind === "temp" || b.kind === "conv" ? [b.t] : []));
        const span = Math.max(1, ...temps.map((t) => Math.abs(t - req.start)));
        // teplo bez dané teploty: rozsah podle ohřátí dodanou energií
        const power = Math.abs(req.source) + req.bounds.reduce((a, b, i) => a + (b.kind === "flux" ? Math.abs(b.q) * sys.area[i] : b.kind === "power" ? Math.abs(b.p) : 0), 0);
        const tol = 0.002 * Math.max(span, Math.min(2000, (power * req.time) / cap));
        const q = transient(
          sys,
          T0,
          req.time,
          tol,
          ({ t, T: now }) => {
            let [hi, lo] = [-Infinity, Infinity];
            for (const v of now) {
              hi = Math.max(hi, v);
              lo = Math.min(lo, v);
            }
            c.t.push(t);
            c.max.push(hi);
            c.min.push(lo);
            c.mean.push(mean(now));
            if (req.stress && t > 0 && (!steep || hi - lo > steep.d)) steep = { d: hi - lo, t, T: now.slice() };
          },
          (p) => step?.(100 * k + 90 * p, total),
        );
        T = q.T;
        rate = q.rate;
        out.curve = c;
        out.stored = cap * (mean(T) - req.start);
        if (hasSink(req.bounds)) {
          const L = spots(m, steady(sys));
          out.later = { max: L.max.v, min: L.min.v };
        }
      } else T = steady(sys);
      const w = sys.flow(T, rate ? Float64Array.from(rate, (v, i) => v * sys.cap[i]) : undefined);
      Object.assign(out, spots(m, T), { mean: mean(T), flows: w.map((v, i) => ({ w: v, area: sys.area[i] })) });
      const run: HeatOut["runs"][number] = { h, nodes: sys.n, cells: m.el.length / 10, max: out.max.v, min: out.min.v };
      let u: ArrayLike<number> = new Float64Array(3 * sys.n);
      delete out.stat;
      delete out.stress;
      if (req.stress) {
        step?.(100 * k + 92, total);
        span((100 * k + 92) / total, (100 * k + 100) / total);
        const q = req.stress;
        const hold = q.free ? freeHold(m) : undefined;
        const at = (temps: Float64Array) => solveStatic(m, q.mat, q.supports, { ...q.loads, temp: temps.map((v) => v - req.start) }, hold);
        const last = at(T);
        let [r, t] = [last, req.time];
        const st = steep as { d: number; t: number; T: Float64Array } | null;
        if (st && req.time && st.t < 0.98 * req.time && st.d > 1.05 * (out.max.v - out.min.v)) {
          const other = at(st.T);
          if (other.vmMax.v > r.vmMax.v) [r, t] = [other, st.t];
        }
        out.stat = { ...statOf(m, { supports: q.supports, loads: null }, r), ...(req.time ? { t } : {}) };
        u = last.u;
        const lo = [Infinity, Infinity, Infinity];
        const [hi, l0, h0] = [lo.map((v) => -v), [...lo], lo.map((v) => -v)];
        for (let i = 0; i < 3 * sys.n; i++) {
          const j = i % 3;
          lo[j] = Math.min(lo[j], m.x[i] + u[i]);
          hi[j] = Math.max(hi[j], m.x[i] + u[i]);
          l0[j] = Math.min(l0[j], m.x[i]);
          h0[j] = Math.max(h0[j], m.x[i]);
        }
        out.grow = [0, 1, 2].map((j) => hi[j] - lo[j] - (h0[j] - l0[j])) as V3;
        out.stress = mapOf(m, r.vm, u).vm;
        Object.assign(run, { vm: r.vmMax.v, error: r.error, ...(out.stat.clear ? { clear: out.stat.clear.v } : {}) });
      }
      out.map = mapOf(m, T, u);
      out.runs.push(run);
    }
  } catch (e) {
    if (e instanceof SolveError || e instanceof MeshError) return end(e.message as HeatWhy);
    throw e;
  }
  return end();
}

export async function heatOfDoc(doc: CadDoc, req: HeatReq, step?: (done: number, total: number) => void): Promise<HeatOut> {
  const res = await buildDoc(doc);
  if (!res.body || !res.mesh?.triangles.length) return { why: "empty", runs: [], volume: 0, thick: 0, max: NONE, min: NONE, mean: 0, flows: [], ms: 0 };
  return heatOf(surfaceOf(res.mesh), req, step);
}
