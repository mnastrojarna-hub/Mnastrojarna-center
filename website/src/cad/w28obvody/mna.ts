/**
 * Vlna 28, LT28-04 – modifikovaná metoda uzlových napětí. Neznámé jsou napětí uzlů, proud každého prvku a otáčky motorů;
 * rovnice C·x' + G·x = b(t) je společná pro stejnosměrný stav (x' = 0), střídavý stav (x' = jωx) i průběh v čase.
 */
import { tr } from "../i18n";
import { stateAt, type Mode } from "./check";
import { factorize, Singular, solveComplex, solveLu } from "./linalg";
import { admittance, slipFor, startAdmittance, terminal, type Cx, type Induction } from "./motor";
import { CircuitError, sourceAt, type El, type Net } from "./net";
import { perMetre } from "./wire";

/** rozepnutý spínač [Ω] – aby oddělená část obvodu neměla neurčené napětí */
export const OPEN = 1e9;
export type Layout = { n: number; nodes: string[]; at: Map<string, number>; cur: Map<string, number>; speed: Map<string, number>; label: (col: number) => string };

export function layout(net: Net): Layout {
  const nodes: string[] = [];
  const at = new Map<string, number>([[net.ground, -1]]);
  const see = (n: string) => at.has(n) || (at.set(n, nodes.length), nodes.push(n));
  for (const e of net.els) {
    see(e.a), see(e.b);
    if (e.k === "T" || e.k === "A") see(e.c);
    if (e.k === "T") see(e.d);
  }
  let n = nodes.length;
  const cur = new Map<string, number>();
  const speed = new Map<string, number>();
  const label: string[] = nodes.map((x) => tr("uzel {0}", x));
  for (const e of net.els) {
    if (e.k === "A") continue;
    cur.set(e.name, n++);
    label.push(e.name);
    if (e.k === "M") speed.set(e.name, n++), label.push(e.name);
  }
  return { n, nodes, at, cur, speed, label: (c) => label[c] ?? "?" };
}
/** nahrazuje vodič, pojistku a další dvojpóly s odporem jedním číslem */
export const resistance = (e: El): number =>
  e.k === "W" ? e.len * perMetre(e.S, e.mat, e.T) : e.k === "Z" ? (e.u * e.u * e.cos * e.cos) / e.p : e.k === "I" || e.k === "C" || e.k === "T" || e.k === "A" ? 0 : e.r;
/** indukčnost v sérii; spotřebič s účiníkem ji má jen při známém kmitočtu */
export const inductance = (e: El, f?: number): number => {
  if (e.k === "L" || e.k === "U" || e.k === "M") return e.l;
  if (e.k !== "Z" || e.cos >= 1 || !f) return 0;
  return ((e.u * e.u * e.cos) / e.p) * Math.sqrt(1 - e.cos ** 2) / (2 * Math.PI * f);
};

export type State = {
  /** sepnuto? */
  on: Map<string, boolean>;
  /** směr otáčení motoru: 0 = drží ho tření zátěže */
  dir: Map<string, -1 | 0 | 1>;
};
export const stateOf = (net: Net, t: number): State => ({
  on: new Map(net.els.filter((e) => e.k === "S").map((e) => [e.name, stateAt(e, t)])),
  dir: new Map(net.els.filter((e) => e.k === "M").map((e) => [e.name, 1])),
});

/** matice G a C (po řádcích) pro daný stav spínačů a motorů */
export function matrices(net: Net, q: Layout, st: State, f?: number): { G: Float64Array; C: Float64Array } {
  const { n } = q;
  const G = new Float64Array(n * n);
  const C = new Float64Array(n * n);
  const add = (M: Float64Array, r: number, c: number, v: number) => void (r >= 0 && c >= 0 && (M[r * n + c] += v));
  for (const e of net.els) {
    if (e.k === "A") continue;
    const [a, b, i] = [q.at.get(e.a)!, q.at.get(e.b)!, q.cur.get(e.name)!];
    // proud i teče prvkem z a do b
    add(G, a, i, 1);
    add(G, b, i, -1);
    if (e.k === "I") {
      add(G, i, i, 1);
      continue;
    }
    if (e.k === "C") {
      add(G, i, i, 1);
      add(C, i, a, -e.c);
      add(C, i, b, e.c);
      continue;
    }
    add(G, i, a, 1);
    add(G, i, b, -1);
    if (e.k === "T") {
      const [c, d] = [q.at.get(e.c)!, q.at.get(e.d)!];
      add(G, i, c, -e.n);
      add(G, i, d, e.n);
      add(G, c, i, -e.n);
      add(G, d, i, e.n);
      continue;
    }
    add(G, i, i, -(e.k === "S" && !st.on.get(e.name) ? OPEN : resistance(e)));
    add(C, i, i, -inductance(e, f));
    if (e.k === "M") {
      const w = q.speed.get(e.name)!;
      const dir = st.dir.get(e.name)!;
      add(G, i, w, -e.km);
      if (!dir) add(G, w, w, 1);
      else {
        add(C, w, w, e.J);
        add(G, w, w, e.b0);
        add(G, w, i, -e.km);
      }
    }
  }
  return { G, C };
}
/** pravá strana v čase t; `seg` = čas uvnitř úseku mezi skoky (sourceAt) */
export function rhs(net: Net, q: Layout, st: State, t: number, seg = t): Float64Array {
  const b = new Float64Array(q.n);
  for (const e of net.els) {
    // zdroj proudu žene proud ven z prvního uzlu (jako kladný pól), prvkem tedy teče z b do a
    if (e.k === "U" || e.k === "I") b[q.cur.get(e.name)!] = (e.k === "I" ? -1 : 1) * sourceAt(e.src, t, seg);
    else if (e.k === "M") b[q.speed.get(e.name)!] = -st.dir.get(e.name)! * e.load;
  }
  return b;
}
export const noAnswer = (q: Layout, col: number): CircuitError =>
  new CircuitError(q.label(col), tr("obvod tu nemá jednoznačné řešení (rezonance beze ztrát, nebo protichůdné zdroje)"), tr("přidej do této větve odpor"));

/** soustava A·x + f(x) = b: bez nelineárních prvků jedno řešení, jinak Newtonova metoda s tlumením */
export function solver(net: Net, q: Layout, A: Float64Array): (b: Float64Array, x0: Float64Array) => Float64Array {
  const non = net.nonlinear?.((name) => q.at.get(name) ?? -1) ?? [];
  const guard = <T,>(f: () => T): T => {
    try {
      return f();
    } catch (e) {
      throw e instanceof Singular ? noAnswer(q, e.col) : e;
    }
  };
  if (!non.length) {
    const lu = guard(() => factorize(A, q.n));
    return (b) => solveLu(lu, b);
  }
  return (b, x0) => {
    let x = Float64Array.from(x0);
    for (let k = 0; k < 200; k++) {
      const J = Float64Array.from(A);
      const r = Float64Array.from(b);
      for (let i = 0; i < q.n; i++) for (let j = 0; j < q.n; j++) r[i] -= A[i * q.n + j] * x[j];
      for (const s of non) s(x, (i, f) => i >= 0 && (r[i] -= f), (i, j, g) => i >= 0 && j >= 0 && (J[i * q.n + j] += g));
      const d = guard(() => solveLu(factorize(J, q.n), r));
      let big = 0;
      for (let i = 0; i < q.n; i++) big = Math.max(big, Math.abs(d[i]) / (1e-9 + 1e-9 * Math.abs(x[i])));
      x = x.map((v, i) => v + d[i]);
      if (big < 1) return x;
    }
    throw new CircuitError(tr("elektrický obvod"), tr("výpočet nelineárních prvků se neustálil"), "");
  };
}

/** stejnosměrný ustálený stav; motor, který zátěž neutáhne, stojí */
export function solveDc(net: Net, q: Layout, t = Infinity): { x: Float64Array; st: State } {
  const st = stateOf(net, t);
  const motors = net.els.filter((e) => e.k === "M");
  const run = () => solver(net, q, matrices(net, q, st).G)(rhs(net, q, st, Number.isFinite(t) ? t : 1e300), new Float64Array(q.n));
  if (motors.length) {
    // směr bez zátěže, pak kontrola, že se motor se zátěží opravdu točí
    const free = { ...net, els: net.els.map((e) => (e.k === "M" ? { ...e, load: 0 } : e)) };
    const x = solver(free, q, matrices(free, q, st).G)(rhs(free, q, st, 1e300), new Float64Array(q.n));
    for (const m of motors) st.dir.set(m.name, x[q.speed.get(m.name)!] < 0 ? -1 : 1);
  }
  let x = run();
  for (let k = 0; k < 2 * motors.length + 2; k++) {
    const bad = motors.find((m) => st.dir.get(m.name) && x[q.speed.get(m.name)!] * st.dir.get(m.name)! < -1e-12);
    if (!bad) break;
    st.dir.set(bad.name, 0);
    x = run();
  }
  return { x, st };
}

export type AcMotor = { m: Induction; s: number; stall: boolean; reverse: boolean; U1: number; U2: number; I: [Cx, Cx, Cx]; /** skluz se s napětím na svorkách neustálil */ rough?: boolean };
/** střídavý ustálený stav: fázory efektivních hodnot; `start` = motory stojí a berou záběrný proud */
export function solveAc(net: Net, q: Layout, f: number, ind: Map<string, Induction>, start?: (e: Extract<El, { k: "A" }>) => number): { re: Float64Array; im: Float64Array; motors: Map<string, AcMotor> } {
  const w = 2 * Math.PI * f;
  const { G, C } = matrices(net, q, stateOf(net, Infinity), f);
  const n = q.n;
  const [br, bi] = [new Float64Array(n), new Float64Array(n)];
  for (const e of net.els)
    if ((e.k === "U" || e.k === "I") && e.src.k === "sin") {
      const i = q.cur.get(e.name)!;
      const rms = e.k === "I" ? -e.src.rms : e.src.rms;
      br[i] = rms * Math.cos((e.src.ph * Math.PI) / 180);
      bi[i] = rms * Math.sin((e.src.ph * Math.PI) / 180);
    }
  const motors = net.els.filter((e) => e.k === "A");
  const slip = new Map(motors.map((e) => [e.name, ind.get(e.name)!.sn]));
  const state = new Map<string, AcMotor>();
  for (let it = 0; ; it++) {
    const [gr, gi] = [Float64Array.from(G), C.map((v) => v * w)];
    const Y = new Map<string, [Cx, Cx, Cx]>();
    for (const e of motors) {
      const m = ind.get(e.name)!;
      const s = slip.get(e.name)!;
      const y1 = start ? startAdmittance(e, start(e)) : admittance(m, s);
      const y = terminal(y1, start ? y1 : admittance(m, 2 - s));
      // opačný sled fází: role složek se prohodí
      const rev = state.get(e.name)?.reverse;
      const use: [Cx, Cx, Cx] = rev ? [y[0], y[2], y[1]] : y;
      Y.set(e.name, use);
      const p = [e.a, e.b, e.c].map((x) => q.at.get(x)!);
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) {
          const [g, b] = use[(k - j + 3) % 3];
          if (p[j] >= 0 && p[k] >= 0) (gr[p[j] * n + p[k]] += g), (gi[p[j] * n + p[k]] += b);
        }
    }
    let x: { re: Float64Array; im: Float64Array };
    try {
      x = solveComplex(gr, gi, br, bi, n);
    } catch (e) {
      throw e instanceof Singular ? noAnswer(q, e.col) : e;
    }
    let change = 0;
    for (const e of motors) {
      const m = ind.get(e.name)!;
      const V = [e.a, e.b, e.c].map((nn): Cx => (q.at.get(nn)! < 0 ? [0, 0] : [x.re[q.at.get(nn)!], x.im[q.at.get(nn)!]]));
      const seq = (sg: number): number => {
        const s = (sg * Math.sqrt(3)) / 2;
        return Math.hypot(V[0][0] - 0.5 * (V[1][0] + V[2][0]) - s * (V[1][1] - V[2][1]), V[0][1] - 0.5 * (V[1][1] + V[2][1]) + s * (V[1][0] - V[2][0])) / 3;
      };
      const [p, z] = [seq(1), seq(-1)];
      const reverse = z > p * (1 + 1e-9);
      const [U1, U2] = reverse ? [z, p] : [p, z];
      const y = Y.get(e.name)!;
      const I = [0, 1, 2].map((j): Cx => [0, 1, 2].reduce<Cx>((a, k) => {
        const [g, b] = y[(k - j + 3) % 3];
        return [a[0] + g * V[k][0] - b * V[k][1], a[1] + g * V[k][1] + b * V[k][0]];
      }, [0, 0])) as [Cx, Cx, Cx];
      const load = "nm" in e.load ? e.load.nm : (m.Mn * e.load.pct) / 100;
      const next = slipFor(m, U1, U2, load);
      const s = next ?? 1;
      if (!start) change = Math.max(change, Math.abs(s - slip.get(e.name)!), reverse !== (state.get(e.name)?.reverse ?? false) ? 1 : 0);
      state.set(e.name, { m, s: slip.get(e.name)!, stall: next === null, reverse, U1, U2, I });
      slip.set(e.name, s);
    }
    if (change < 1e-12) return { ...x, motors: state };
    if (it > 200) return { ...x, motors: new Map([...state].map(([k, v]) => [k, { ...v, rough: true }])) };
  }
}
export type { Mode };
