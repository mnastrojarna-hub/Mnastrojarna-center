/**
 * Vlna 28, SI28-08 – osový kompresor po stupních na středním průměru: rychlostní trojúhelníky, pootočení proudu podle Cartera, ztráty profilu
 * podle Lieblena (ekvivalentní difuze), stěn a druhotného proudění podle Howella, spáry podle Vavry, součinitel práce podle Howella.
 * Odtržení hlídá Lieblenův difuzní součinitel, ekvivalentní difuze a de Hallerův poměr.
 */
import { tr } from "../i18n";
import { machOf, RAD, TurboError, type Gas } from "./gas";

/** úhly lopatky od osy stroje, rad */
export type Vanes = { n: number; c: number; in: number; out: number };
export type AxStage = { rotor: Vanes; stator: Vanes };
/** průměry patky a špičky m na vstupu a výstupu */
export type AxIn = { gas: Gas; T0: number; p0: number; m: number; om: number; pre: number; from: [number, number]; to: [number, number]; stages: AxStage[]; gap: number; /** úhly lopatek jsou už úhly proudu */ flow?: boolean; /** součinitel práce napevno */ work?: number };
/** rychlosti v jednom řezu: obvodová U, osová ca, absolutní a relativní obvodová složka */
export type Tri = { U: number; ca: number; cu: number; wu: number };
export type RowOut = { i: number; dev: number; beta1: number; beta2: number; haller: number; df: number; deq: number; mach: number; loss: number; sigma: number };
export type AxStageOut = { in: Tri; out: Tri; alpha1: number; alpha2: number; alpha3: number; rotor: RowOut; stator: RowOut; dT: number; pr: number; eta: number; react: number; phi: number; psi: number; h: number; r: number; T0: number; p0: number };
export type AxOut = { stages: AxStageOut[]; pr: number; eta: number; poly: number; P: number; T0: number; p0: number; /** největší Machovo číslo v mřížích */ mach: number };

export const rms = (a: number, b: number): number => Math.sqrt((a * a + b * b) / 8);
export const ring = (a: number, b: number): number => (Math.PI * (b * b - a * a)) / 4;
const deg = (x: number) => x / RAD;

/** pootočení za mříží: Carter, kruhová střednice */
export const carter = (turn: number, out: number, pitch: number): number => (0.23 + (0.1 * deg(Math.abs(out))) / 50) * turn * Math.sqrt(pitch);
/** celková ztráta mříže vztažená ke vstupnímu dynamickému tlaku */
export function cascade(w1: number, w2: number, b1: number, b2: number, sigma: number, h: number, s: number, gap: number, inc: number): { loss: number; df: number; deq: number } {
  const dt = Math.cos(b1) * (Math.tan(b1) - Math.tan(b2));
  const df = 1 - w2 / w1 + dt / (2 * sigma);
  const deq = (w1 / w2) * (1.12 + 0.0117 * Math.min(25, Math.abs(deg(inc))) ** 1.43 + (0.61 * Math.cos(b1) * dt) / sigma);
  const theta = 0.004 / (1 - 1.17 * Math.log(Math.min(2.2, Math.max(1, deq))));
  const bm = Math.atan((Math.tan(b1) + Math.tan(b2)) / 2);
  const cl = Math.abs((2 / sigma) * (Math.tan(b1) - Math.tan(b2)) * Math.cos(bm));
  const profile = ((2 * theta * sigma) / Math.cos(b2)) * (Math.cos(b1) / Math.cos(b2)) ** 2;
  const cd = (0.02 * s) / h + 0.018 * cl * cl + 0.29 * (gap / h) * cl ** 1.5;
  return { loss: profile + (cd * sigma * Math.cos(b1) ** 2) / Math.cos(bm) ** 3, df, deq };
}
/** osová rychlost z průtoku při známém stavu a obvodové složce úměrné ca: cu = a − b·ca; podzvuková větev */
function axialSpeed(g: Gas, m: number, A: number, T0: number, p0: number, a: number, b: number, where: string): number {
  const flow = (ca: number) => {
    const T = T0 - (ca * ca + (a - b * ca) ** 2) / (2 * g.cp);
    return T <= 0 ? 0 : ((p0 / (g.R * T0)) * (T / T0) ** (1 / (g.k - 1))) * ca * A;
  };
  let [lo, top] = [0, 0];
  const c0 = Math.sqrt(g.k * g.R * T0);
  for (let i = 1; i <= 200; i++) if (flow((i * c0) / 200) > flow((top * c0) / 200)) top = i;
    else break;
  let hi = (top * c0) / 200;
  if (flow(hi) < m) throw new TurboError(tr("{0}: průřezem projde nejvýš {1} kg/s, zadáno je {2} kg/s", where, flow(hi).toPrecision(3), m.toPrecision(3)), tr("zvětši průřez nebo zmenši průtok"));
  for (let i = 0; i < 60; i++) {
    const c = (lo + hi) / 2;
    if (flow(c) < m) lo = c;
    else hi = c;
  }
  return (lo + hi) / 2;
}
export function axial(q: AxIn): AxOut {
  const g = q.gas;
  const N = q.stages.length;
  if (!N) throw new TurboError(tr("kompresor nemá žádný stupeň"), tr("přidej třeba: stupeň rotor 31 tětiva 40 úhly 55/35 stator 37 tětiva 40 úhly 40/10"));
  const at = (k: number): [number, number] => [0, 1].map((i) => q.from[i] + ((q.to[i] - q.from[i]) * k) / (2 * N)) as [number, number];
  for (const d of [q.from, q.to]) if (!(d[0] > 0 && d[1] > d[0])) throw new TurboError(tr("průměr špičky musí být větší než průměr patky"));
  let [T0, p0, alpha] = [q.T0, q.p0, q.pre];
  let mach = 0;
  let work = 0;
  const out: AxStageOut[] = [];
  for (let s = 0; s < N; s++) {
    const st = q.stages[s];
    const name = tr("stupeň {0}", s + 1);
    const [d1, d2, d3] = [at(2 * s), at(2 * s + 1), at(2 * s + 2)];
    const [r1, r2] = [rms(...d1), rms(...d2)];
    const [U1, U2] = [q.om * r1, q.om * r2];
    const M1 = machOf(g, q.m / (ring(...d1) * Math.cos(alpha)), T0, p0);
    if (M1 === null) throw new TurboError(tr("{0}: vstupní průřez je ucpaný, průtok {1} kg/s neprojde", name, q.m.toPrecision(3)), tr("zvětši průřez nebo zmenši průtok"));
    const T1 = T0 / (1 + ((g.k - 1) / 2) * M1 * M1);
    const c1 = M1 * Math.sqrt(g.k * g.R * T1);
    const [ca1, cu1] = [c1 * Math.cos(alpha), c1 * Math.sin(alpha)];
    const b1 = Math.atan((U1 - cu1) / ca1);
    const w1 = ca1 / Math.cos(b1);
    const h1 = (d1[1] - d1[0]) / 2;
    const sig = (st.rotor.n * st.rotor.c) / (2 * Math.PI * r1);
    const lam = q.work ?? 0.85 + 0.15 * Math.exp(-s / 2.73);
    const dev = q.flow ? 0 : carter(st.rotor.in - st.rotor.out, st.rotor.out, 1 / sig);
    const b2 = st.rotor.out + dev;
    const Mw = w1 / Math.sqrt(g.k * g.R * T1);
    const T0r = T1 + (w1 * w1) / (2 * g.cp);
    const head = 1 - (T1 / T0r) ** (g.k / (g.k - 1));
    let ca2 = ca1;
    let [T02, p02] = [T0, p0];
    let L = cascade(w1, w1, b1, b2, sig, h1, (2 * Math.PI * r1) / st.rotor.n, q.gap, b1 - st.rotor.in);
    for (let i = 0; i < 40; i++) {
      const dh = lam * (U2 * (U2 - ca2 * Math.tan(b2)) - U1 * cu1);
      if (dh <= 0) throw new TurboError(tr("{0}: lopatky proudu práci nepředávají, odebírají ji", name), tr("zvětši otáčky, zmenši průtok nebo uprav úhly lopatek"));
      T02 = T0 + dh / g.cp;
      L = cascade(w1, ca2 / Math.cos(b2), b1, b2, sig, h1, (2 * Math.PI * r1) / st.rotor.n, q.gap, b1 - st.rotor.in);
      p02 = p0 * (T02 / T0) ** (g.k / (g.k - 1)) * Math.max(0.05, 1 - L.loss * head);
      const next = axialSpeed(g, q.m, ring(...d2), T02, p02, U2, Math.tan(b2), name);
      const done = Math.abs(next - ca2) < 1e-6 * ca2;
      ca2 += 0.7 * (next - ca2);
      if (done) break;
    }
    const cu2 = U2 - ca2 * Math.tan(b2);
    const a2 = Math.atan(cu2 / ca2);
    const c2 = Math.hypot(ca2, cu2);
    const T2 = T02 - (c2 * c2) / (2 * g.cp);
    const Mc = c2 / Math.sqrt(g.k * g.R * T2);
    const sgs = (st.stator.n * st.stator.c) / (2 * Math.PI * r2);
    const a3 = st.stator.out + (q.flow ? 0 : carter(st.stator.in - st.stator.out, st.stator.out, 1 / sgs));
    const head2 = 1 - (T2 / T02) ** (g.k / (g.k - 1));
    let p03 = p02;
    let c3 = c2;
    let S = L;
    for (let i = 0; i < 12; i++) {
      const M3 = machOf(g, q.m / (ring(...d3) * Math.cos(a3)), T02, p03);
      if (M3 === null) throw new TurboError(tr("{0}: výstupní průřez je ucpaný, průtok {1} kg/s neprojde", name, q.m.toPrecision(3)), tr("zvětši průřez nebo zmenši průtok"));
      c3 = M3 * Math.sqrt((g.k * g.R * T02) / (1 + ((g.k - 1) / 2) * M3 * M3));
      S = cascade(c2, c3, a2, a3, sgs, (d2[1] - d2[0]) / 2, (2 * Math.PI * r2) / st.stator.n, 0, a2 - st.stator.in);
      p03 = p02 * Math.max(0.05, 1 - S.loss * head2);
    }
    const T3 = T02 - (c3 * c3) / (2 * g.cp);
    const dT = T02 - T0;
    const pr = p03 / p0;
    const w2 = ca2 / Math.cos(b2);
    out.push({
      in: { U: U1, ca: ca1, cu: cu1, wu: U1 - cu1 }, out: { U: U2, ca: ca2, cu: cu2, wu: U2 - cu2 }, alpha1: alpha, alpha2: a2, alpha3: a3,
      rotor: { i: b1 - st.rotor.in, dev, beta1: b1, beta2: b2, haller: w2 / w1, df: L.df, deq: L.deq, mach: Mw, loss: L.loss, sigma: sig },
      stator: { i: a2 - st.stator.in, dev: a3 - st.stator.out, beta1: a2, beta2: a3, haller: c3 / c2, df: S.df, deq: S.deq, mach: Mc, loss: S.loss, sigma: sgs },
      dT, pr, eta: (T0 * (pr ** ((g.k - 1) / g.k) - 1)) / dT, react: (T2 - T1) / (T3 - T1), phi: ca1 / U1, psi: (g.cp * dT) / (U2 * U2), h: h1, r: r1, T0: T02, p0: p03,
    });
    mach = Math.max(mach, Mw, Mc);
    work += g.cp * dT;
    [T0, p0, alpha] = [T02, p03, a3];
  }
  const pr = p0 / q.p0;
  const e = (g.k - 1) / g.k;
  return { stages: out, pr, eta: (q.T0 * (pr ** e - 1)) / (T0 - q.T0), poly: (e * Math.log(pr)) / Math.log(T0 / q.T0), P: q.m * work, T0, p0, mach };
}
