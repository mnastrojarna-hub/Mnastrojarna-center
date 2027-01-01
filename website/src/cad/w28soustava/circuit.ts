/**
 * Vlna 28, LT28-06 – elektrický obvod uvnitř soustavy. Stavy jsou napětí kondenzátorů a proudy cívek; v každém okamžiku se spočítá
 * odporový obvod, ve kterém je kondenzátor zdrojem napětí a cívka zdrojem proudu. Matici i řešení dodává `w28obvody` (LT28-04),
 * sem patří jen vazba: signál řídí zdroj nebo spínač, motor má indukované napětí podle skutečných otáček a dává moment proudem.
 */
import { tr } from "../i18n";
import { stateAt } from "../w28obvody/check";
import { inductance, layout, matrices, noPoint, OPEN, resistance, solver, stateOf } from "../w28obvody/mna";
import { CircuitError, sourceAt, type El as Part, type Net } from "../w28obvody/net";
import type { Board } from "./board";
import type { Mech } from "./mech";
import { SysError } from "./model";

type Motor = Extract<Part, { k: "M" }>;
export const motorsOf = (net: Net): Motor[] => net.els.filter((e): e is Motor => e.k === "M");
export const motorName = (el: string, e: Motor, only: boolean): string => (only ? el : `${el}.${e.name}`);

/** jména výstupů: proudy prvků, napětí uzlů, moment motoru */
export function nameCircuit(b: Board, name: string, net: Net, only: boolean): void {
  if (only) {
    b.output(name, "i", "A");
    b.output(name, "u", "V");
    return void b.output(name, "M", "Nm");
  }
  for (const n of layout(net).nodes) b.output(name, `u.${n}`, "V");
  for (const e of net.els) b.output(name, `i.${e.name}`, "A");
  for (const e of motorsOf(net)) b.output(name, `m.${e.name}`, "Nm");
}

export function addCircuit(b: Board, mech: Mech, name: string, net: Net, ctl: Readonly<Record<string, string>>, only: boolean): void {
  const bad = net.els.find((e) => !"UIRLCZSFWTM".includes(e.k));
  if (bad) throw new SysError(`${name} ${bad.name}`, tr("tento prvek obvodu systémová simulace neumí"), tr("použij stejnosměrný motor, nebo obvod spočítej příkazem obvod"));
  const { val } = b;
  const f = net.els.find((e) => (e.k === "U" || e.k === "I") && e.src.k === "sin") as Extract<Part, { k: "U" }> | undefined;
  const hz = f?.src.k === "sin" ? f.src.f : undefined;
  if (hz) b.hmax = Math.min(b.hmax, 1 / hz / 20);
  /** úsek mezi skoky: hodnoty skokových zdrojů se čtou v jeho středu */
  let seg = -1e-9;
  const edges = new Set<number>();
  const rects: number[] = [];
  const signal = new Map<string, () => number>();
  const needs: number[] = [];
  for (const [k, ref] of Object.entries(ctl)) {
    const q = b.arg(name, ref);
    const e = net.els.find((x) => x.name === k)!;
    if ((e.k === "U" || e.k === "I") && q.dim && q.dim !== (e.k === "U" ? "V" : "A")) throw new SysError(name, tr("{0} je v {1}, ne v {2}", ref, q.dim, e.k === "U" ? "V" : "A"), tr("na napětí signál převeď zesílením nebo regulátorem"));
    signal.set(k, q.get);
    if (e.k !== "S") needs.push(...q.needs);
  }
  for (const e of net.els) {
    if (e.k === "S" && !signal.has(e.name)) e.at.forEach((s) => edges.add(s.t));
    if ((e.k === "U" || e.k === "I") && !signal.has(e.name)) {
      if (e.src.k === "step") edges.add(e.src.t);
      if (e.src.k === "rect") rects.push(e.src.f, e.src.duty);
    }
  }
  for (const t of edges) b.clock({ name, at: t, move() { this.at = Infinity; }, out: () => void ((seg = t), (lu = null)) });
  for (let i = 0; i < rects.length; i += 2) {
    const [fr, duty] = [rects[i], rects[i + 1]];
    let k = 0;
    const at = () => ((k >> 1) + (k & 1 ? duty : 0)) / fr;
    b.clock({ name, at: 0, out: (t) => void (seg = t), move() { k++; this.at = at(); } });
    b.hmax = Math.min(b.hmax, 1 / fr / 4);
  }
  /** zlomek periody za hranou: dost na to, aby se na hraně vzala nová úroveň */
  const inside = () => seg + 1e-9 / Math.max(1, ...rects.filter((_, i) => !(i % 2)));

  // ── náhradní odporový obvod: cívka a zdroj s indukčností = zdroj proudu, kondenzátor = zdroj napětí
  type Live = { e: Part; i: number; state: number };
  const live: Live[] = [];
  const swap = net.els.map((e): Part => {
    const l = inductance(e, hz);
    const two = { name: e.name, a: e.a, b: e.b };
    if (e.k === "C") return { k: "U", ...two, src: { k: "dc", v: 0 }, r: 0, l: 0 };
    if (l > 0) return { k: "I", ...two, src: { k: "dc", v: 0 } };
    if (e.k === "M") return { k: "U", ...two, src: { k: "dc", v: 0 }, r: e.r, l: 0 };
    return e;
  });
  const flat: Net = { ...net, els: swap };
  const q = layout(flat);
  const st = stateOf(flat, 0);
  const row = (e: Part) => q.cur.get(e.name)!;
  const volt = (x: Float64Array, e: Part) => (q.at.get(e.a)! < 0 ? 0 : x[q.at.get(e.a)!]) - (q.at.get(e.b)! < 0 ? 0 : x[q.at.get(e.b)!]);
  for (const e of net.els) {
    const l = inductance(e, hz);
    if (e.k === "C") live.push({ e, i: row(e), state: b.state(e.v0, 1e-2) });
    else if (l > 0) live.push({ e, i: row(e), state: b.state(e.k === "L" ? e.i0 : 0, 1e-3) });
  }
  const motors = motorsOf(net).map((e) => {
    const body = mech.at(name, motorName(name, e, only));
    const m = b.find(name, only ? `${name}.M` : `${name}.m.${e.name}`);
    body.dof.pulls.push({ slot: m, r: body.r });
    return { e, body, m, i: row(e) };
  });
  const emf = (e: Part) => {
    const m = motors.find((z) => z.e === e);
    return m ? m.e.km * val[m.body.v] : 0;
  };
  const source = (e: Part, t: number): number => {
    if (e.k !== "U" && e.k !== "I") return 0;
    const s = signal.get(e.name);
    return s ? s() : sourceAt(e.src, t, inside());
  };
  let lu: ReturnType<typeof solver> | null = null;
  let x = new Float64Array(q.n);
  const solve = (t: number, y: Float64Array): void => {
    const r = new Float64Array(q.n);
    for (const e of net.els) if (e.k === "U") r[row(e)] = source(e, t);
    else if (e.k === "I") r[row(e)] = -source(e, t);
    else if (e.k === "M") r[row(e)] = emf(e);
    for (const s of live) r[s.i] = y[s.state];
    try {
      lu ??= solver(flat, q, matrices(flat, q, st, hz).G);
      const got = lu(r, x);
      if (!got) throw noPoint(flat);
      x = Float64Array.from(got.x);
    } catch (e) {
      if (!(e instanceof CircuitError)) throw e;
      throw new SysError(`${name}: ${e.where}`, tr("obvod tu nemá jednoznačné řešení"), tr("dvě cívky v sérii spoj do jedné, ke kondenzátoru na tvrdém zdroji přidej odpor, každý uzel spoj se zemí"));
    }
  };
  const nodes = only ? [] : q.nodes.map((n) => ({ at: q.at.get(n)!, slot: b.find(name, `${name}.u.${n}`) }));
  const currents = only ? [] : net.els.map((e) => ({ i: row(e), slot: b.find(name, `${name}.i.${e.name}`) }));
  const solo = only ? { i: b.find(name, `${name}.i`), u: b.find(name, `${name}.u`), e: motors[0] } : null;
  b.cell(name, needs, [...nodes, ...currents].map((n) => n.slot).concat(motors.map((m) => m.m), solo ? [solo.i, solo.u] : []), (t, y) => {
    solve(t, y);
    for (const n of nodes) val[n.slot] = x[n.at];
    for (const c of currents) val[c.slot] = x[c.i];
    for (const m of motors) val[m.m] = m.e.km * x[m.i];
    if (solo) (val[solo.i] = x[solo.e.i]), (val[solo.u] = volt(x, solo.e.e));
  });
  for (const e of net.els) if (e.k === "S") {
    const c = signal.get(e.name);
    const want = () => (c ? c() > 0.5 : stateAt(e, inside()));
    const set = () => (st.on.set(e.name, want()), (lu = null), undefined);
    b.warm.push(set);
    b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(want() === st.on.get(e.name) ? 1 : -1), fire: set });
  }
  const [given, heat] = [b.meter(tr("elektřina"), "in"), b.meter(tr("teplo v obvodu"), "loss")];
  b.rates.push((t, _y, dy) => {
    for (const s of live) {
      const u = volt(x, s.e);
      dy[s.state] = s.e.k === "C" ? x[s.i] / s.e.c : (u - resistance(s.e) * x[s.i] - (s.e.k === "U" ? source(s.e, t) : emf(s.e))) / inductance(s.e, hz);
    }
    let [p, h] = [0, 0];
    for (const e of net.els) {
      const i = x[row(e)];
      if (e.k === "U") p -= i * source(e, t);
      if (e.k === "I") p -= i * volt(x, e);
      h += (e.k === "S" && !st.on.get(e.name) ? OPEN : resistance(e)) * i * i;
    }
    dy[given] = p;
    dy[heat] = h;
  });
  for (const s of live) b.accounts.push({ name: tr("cívky a kondenzátory"), kind: "stored", at: (y) => 0.5 * (s.e.k === "C" ? s.e.c : inductance(s.e, hz)) * y[s.state] ** 2 });
}
