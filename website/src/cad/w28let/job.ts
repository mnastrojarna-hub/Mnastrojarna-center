/**
 * Vlna 28, LT28-09 – běh letu v čase: z vyváženého letu, rozjezdu po dráze nebo přiblížení složí soustavu (LT28-06) a krokuje ji do
 * konce, do zastavení nebo do nárazu do země. Řízení je v jednotlivých signálech, takže ho LT28-10 jen vymění za serva a autopilota.
 */
import { tr } from "../i18n";
import type { El } from "../w28soustava/model";
import { Sim, type Balance } from "../w28soustava/sim";
import { CALM, type Earth, type Wind } from "./atmos";
import { AT, Body, NEUTRAL, quat, type Env, type Inputs } from "./body";
import { gains } from "./hold";
import { checkPlane, FlightError, loadAt, RAD, type Ctrl, type Plane } from "./plane";
import { autopilot } from "./pilot";
import { flightModel, OUT, engineKey } from "./plant";
import { AXES, checkRig, rigModel, type Axis, type Rig } from "./rig";
import { solveDense, trim, type Trim, type Want } from "./trim";

export type Channel = "e" | "a" | "r" | "f" | "s" | "thr" | "brk" | "gear";
/** průběh povelu: body čas s → hodnota; `rel` = přičítá se k vyvážené poloze. Stejný čas dvakrát = skok */
export type Move = { ch: Channel; pts: readonly (readonly [number, number])[]; rel: boolean };
export type Job = {
  plane: Plane;
  want: Want;
  wind: Wind;
  dT: number;
  earth?: Earth;
  /** nadmořská výška dráhy nebo terénu m */
  ground: number;
  /** 0 = jen vyvážený let a vlastní kmity */
  time: number;
  moves: readonly Move[];
  fail: readonly { engine: number; t: number }[];
  /** vzlet: rychlost zvednutí přídě (CAS) a podélný sklon ve stoupání; přistání od výšky nad prahem */
  phase?: { k: "takeoff"; vr?: number; pitch: number } | { k: "land"; from: number };
  /** řízení: táhla nebo signál, pohon kormidel a autopilot (LT28-10); bez něj jednoduché servo */
  rig?: Rig;
};
export type Event = { t: number; what: "rotate" | "liftoff" | "screen" | "touch" | "stop" | "crash" | "dry"; V: number; s: number };
export type Flight = {
  sim: Sim;
  /** názvy signálů letadla mají předponu `L.` */
  events: Event[];
  balance: Balance;
  error: number;
  end: number;
  start: Trim | null;
};
export const P = "L";
/** prvek s kormidly a hydraulikou */
export const C = "C";
/** výška nad dráhou, ve které končí délka vzletu a začíná délka přistání (50 stop) */
export const SCREEN = 50 * 0.3048;

export const envOf = (j: Job, h0: number, V: number): Env => ({
  wind: j.wind, dT: j.dT, ground: j.ground, h0, Vgust: V, ...(j.earth ? { earth: j.earth } : {}),
  fail: j.plane.engines.map((_, i) => j.fail.find((f) => f.engine === i)?.t),
});

/** letadlo stojící na podvozku: stlačení nohou a podélný sklon, při kterém je v klidu */
export function parked(p: Plane, env: Env, psi: number, u: Inputs, burned = 0): Float64Array {
  if (p.gear.length < 3) throw new FlightError(tr("letadlo nemá podvozek, na kterém by stálo"), tr("přidej nohy, třeba: noha v 29.3 5 -5.9 m zdvih 0.5 m brzda souměrně"));
  const b = new Body(p, { ...env, wind: CALM, earth: undefined });
  const y = new Float64Array(b.n);
  y[AT.n + p.engines.length] = burned;
  const q = loadAt(p, burned);
  const low = Math.min(...p.gear.map((l) => l.at[2]));
  const g0 = env.h0;
  const x = [q.cog[2] - low - 0.5 * Math.min(...p.gear.map((l) => l.stroke)), 0];
  const f = (v: number[]) => {
    y[2] = g0 - (env.ground + v[0]);
    y.set(quat(0, v[1], psi), AT.q);
    b.run(0, y, { ...u, gear: 1, thr: 0, brk: 1 });
    return [b.acc[2] / 9.81, b.wd[1]];
  };
  for (let k = 0; k < 50; k++) {
    const r = f(x);
    if (Math.hypot(...r) < 1e-11) break;
    const J = [[0, 0], [0, 0]];
    [1e-6, 1e-7].forEach((h, j) => {
      const s = f(x.map((v, i) => (i === j ? v + h : v)));
      for (let i = 0; i < 2; i++) J[i][j] = (s[i] - r[i]) / h;
    });
    const d = r.map((v) => -v);
    if (!solveDense(J, d)) break;
    const s = Math.min(1, 0.2 / Math.abs(d[0] || 1e-9), 0.05 / Math.abs(d[1] || 1e-9));
    x[0] += s * d[0];
    x[1] += s * d[1];
  }
  if (Math.hypot(...f(x)) > 1e-7 || Math.abs(x[1]) > 0.3) throw new FlightError(tr("letadlo na podvozku nestojí v rovnováze"), tr("těžiště musí ležet mezi příďovou a hlavní nohou"));
  for (let i = 0; i < p.engines.length; i++) y[AT.n + i] = p.engines[i].idle;
  return y;
}

/** jednoduché servo kormidla: časová konstanta s; hydrauliku přidá `rig` */
const SERVO = 0.05;
const ALL: readonly Channel[] = ["e", "a", "r", "f", "s", "thr", "brk", "gear"];
/** absolutní povely jednoho kanálu za sebou: pozdější nahradí dřívější, NaN = co platilo předtím */
function absolute(moves: readonly Move[], base: number): [number, number][] {
  let out: [number, number][] = [[0, base]];
  for (const m of [...moves].sort((a, b) => a.pts[0][0] - b.pts[0][0])) {
    const t0 = m.pts[0][0];
    out = out.filter((q) => q[0] < t0 || (q[0] === 0 && t0 === 0 && q === out[0] && Number.isNaN(m.pts[0][1])));
    const now = out.length ? out[out.length - 1][1] : base;
    out.push(...m.pts.map(([t, v]): [number, number] => [t, Number.isNaN(v) ? now : v]));
  }
  return out;
}
/** prvky řízení: základ + povely v čase, pak rozsah a rychlost přestavení */
export function controls(j: Job, base: Inputs, extra: Partial<Record<Channel, string>>, start?: { q: number; alpha: number; beta: number }): El[] {
  const els: El[] = [];
  const { rig } = j;
  for (const ch of ALL) {
    const mine = j.moves.filter((m) => m.ch === ch);
    const terms: { s: string | number; m: 1 }[] = [];
    const abs = mine.filter((m) => !m.rel);
    if (abs.length) els.push({ name: `${ch}_x`, k: "series", pts: absolute(abs, base[ch]), dim: "" }), terms.push({ s: `${ch}_x`, m: 1 });
    else if (base[ch]) terms.push({ s: base[ch], m: 1 });
    mine.filter((m) => m.rel).forEach((m, i) => {
      const name = `${ch}_${i}`;
      els.push({ name, k: "series", pts: (m.pts[0][0] > 0 ? [[0, 0], [m.pts[0][0], 0], ...m.pts] : [...m.pts]) as [number, number][], dim: "" });
      terms.push({ s: name, m: 1 });
    });
    if (extra[ch]) terms.push({ s: extra[ch]!, m: 1 });
    if (!terms.length) terms.push({ s: 0, m: 1 });
    const lim = ch.length === 1 ? j.plane.ctrls[ch as "e"] : ch === "thr" || ch === "brk" ? { min: 0, max: 1, rate: ch === "brk" ? 2 : Infinity } : undefined;
    const flat = terms.length === 1 && typeof terms[0].s === "number";
    if (rig && lim && AXES.includes(ch as Axis)) {
      els.push({ name: `${ch}_c`, k: "sum", in: terms }, { name: `${ch}_l`, k: "limit", in: `${ch}_c`, lo: lim.min, hi: lim.max }, { name: `${ch}_v`, k: "slew", in: `${ch}_l`, rate: lim.rate, T: 0.01 });
      if (rig.path.k === "cable") els.push({ name: `${ch}_p`, k: "play", in: `${ch}_v`, d: rig.path.play });
      // zpoždění přenosu jako Padého zlomek 2. řádu: do 1/T je fáze přesná na 0,1° a krok výpočtu neomezuje
      else {
        const T = rig.path.delay;
        els.push({ name: `${ch}_p`, k: "tf", in: `${ch}_v`, num: [(T * T) / 12, -T / 2, 1], den: [(T * T) / 12, T / 2, 1] });
      }
      els.push({ name: ch, k: "gain", in: `${C}.${ch}`, K: 1, off: 0 });
      continue;
    }
    if (!lim || flat) {
      els.push({ name: ch, k: "sum", in: terms });
      continue;
    }
    els.push({ name: `${ch}_c`, k: "sum", in: terms });
    els.push({ name: lim.rate < Infinity ? `${ch}_l` : ch, k: "limit", in: `${ch}_c`, lo: lim.min, hi: lim.max });
    if (lim.rate < Infinity) els.push({ name: ch, k: "slew", in: `${ch}_l`, rate: lim.rate, T: SERVO });
  }
  if (rig) {
    const c = j.plane.ctrls as Record<Axis, Ctrl>;
    els.push({ name: C, k: "model", in: [...AXES.map((x) => `${x}_p`), `${P}.qS`, `${P}.alpha`, `${P}.beta`], make: () => rigModel(rig, j.plane.aero.S, c, base, start ?? { q: 0, alpha: 0, beta: 0 }) });
  }
  return els;
}

type Setup = { els: El[]; start: Trim | null; V: number; stop: (s: Sim, t: number) => boolean; time: number };
/** složí soustavu letu; volá se znovu pro hrubý i přesný běh, protože model má vlastní stav */
export function assemble(j: Job): Setup {
  const { plane: p } = j;
  checkPlane(p);
  if (j.rig) checkRig(j.rig);
  const airOf = (t: Trim) => ({ q: 0.5 * t.body.air.rho * t.V ** 2, alpha: t.alpha, beta: t.tell.beta });
  const model = (env: Env, y: ArrayLike<number>): El => ({ name: P, k: "model", in: ["e", "a", "r", "f", "s", "thr", "brk", "gear"], make: () => flightModel(p, env, y) });
  if (!j.phase) {
    const env0 = envOf(j, j.want.h, 0);
    const t = trim(p, env0, j.want);
    const env = { ...env0, Vgust: t.V };
    const auto = autopilot(t, P, j.rig?.pilot, !!j.rig?.damper);
    return { els: [...auto.els, ...controls(j, t.u, auto.extra, airOf(t)), model(env, t.y)], start: t, V: t.V, stop: () => false, time: j.time };
  }
  if (j.rig?.pilot || j.rig?.damper) throw new FlightError(tr("vzlet a přistání řídí program sám, autopilot a tlumič patří k letu ve výšce"));
  if (j.earth) throw new FlightError(tr("vzlet a přistání se počítají nad rovnou zemí"), tr("kulatou zemi vynech"));
  const on = { ...j.want, gear: true, psi: j.want.psi ?? 0 };
  const level: El[] = [];
  const add = (...e: El[]) => void level.push(...e);
  // vodorovná křídla a směr dráhy
  const lateral = (g: ReturnType<typeof gains>) => {
    add({ name: "x_a", k: "sum", in: [{ s: "x_a1", m: -1 }, { s: "x_a2", m: -1 }] }, { name: "x_a1", k: "gain", in: `${P}.phi`, K: g.roll.P, off: 0 }, { name: "x_a2", k: "gain", in: `${P}.p`, K: g.roll.D, off: 0 });
    add({ name: "x_r", k: "sum", in: [{ s: "x_r1", m: -1 }, { s: "x_r2", m: -1 }] }, { name: "x_rw", k: "gain", in: `${P}.psi`, K: 1, off: -on.psi }, { name: "x_rv", k: "func", in: "x_rw", f: "wrap" }, { name: "x_r1", k: "gain", in: "x_rv", K: g.yaw.P, off: 0 }, { name: "x_r2", k: "gain", in: `${P}.r`, K: g.yaw.D, off: 0 });
  };
  const e = p.ctrls.e ?? { min: -25 * RAD, max: 20 * RAD };
  if (j.phase.k === "takeoff") {
    const env = envOf(j, j.ground, 0);
    const flap = on.flap ?? 0;
    const y = parked(p, env, on.psi, { ...NEUTRAL, f: flap }, on.burned ?? 0);
    const q = loadAt(p, on.burned ?? 0);
    const V2 = pullUp(p, env, flap, q.m);
    const vr = j.phase.vr ?? V2 * 1.1;
    const fly = trim(p, { ...env, wind: CALM }, { h: j.ground + 5, speed: { kind: "cas", v: Math.max(vr * 1.1, V2 * 1.15) }, thr: 1, flap, gear: true, burned: on.burned });
    const g = gains(fly);
    lateral(g);
    add({ name: "x_vr", k: "gain", in: `${P}.cas`, K: 1 / vr, off: -1 }, { name: "x_go", k: "cmp", a: "x_vr", op: ">", b: 0 }, { name: "x_no", k: "const", v: 0, dim: "" }, { name: "x_on", k: "latch", set: "x_go", reset: "x_no" });
    add({ name: "x_up", k: "switch", c: "x_on", a: j.phase.pitch, b: 0 }, { name: "x_th", k: "slew", in: "x_up", rate: 3 * RAD, T: 0.2 });
    add({ name: "x_er", k: "sum", in: [{ s: "x_th", m: 1 }, { s: `${P}.theta`, m: -1 }] }, { name: "x_e1", k: "switch", c: "x_on", a: "x_er", b: 0 });
    // regulátor má kladný výstup nahoru, výškovka nahoru je záporná
    add({ name: "x_e2", k: "pid", in: "x_e1", P: Math.abs(g.pitch.P), I: Math.abs(g.pitch.I), D: 0, Tf: 0.05, lo: -e.max, hi: -e.min }, { name: "x_q", k: "gain", in: `${P}.q`, K: Math.abs(g.pitch.D), off: 0 }, { name: "x_qo", k: "switch", c: "x_on", a: "x_q", b: 0 });
    add({ name: "x_e", k: "sum", in: [{ s: "x_e2", m: -1 }, { s: "x_qo", m: 1 }] });
    // podvozek se zasune 15 m nad dráhou
    add({ name: "x_h", k: "gain", in: `${P}.agl`, K: 1, off: 0 }, { name: "x_hi", k: "cmp", a: "x_h", op: ">", b: 15 + y0agl(p, y, env) }, { name: "x_hl", k: "latch", set: "x_hi", reset: "x_no" }, { name: "x_g", k: "gain", in: "x_hl", K: -1, off: 0 });
    const base: Inputs = { ...NEUTRAL, f: flap, thr: j.moves.some((m) => m.ch === "thr") ? 0 : 1, gear: 1 };
    return { els: [...level, ...controls(j, base, { e: "x_e", a: "x_a", r: "x_r", gear: "x_g" }), model(env, y)], start: null, V: vr, stop: () => false, time: j.time || 90 };
  }
  // ── přistání: ustálené klesání, podrovnání podle výšky, dosednutí, rušiče a brzdy
  const from = j.phase.from;
  const gamma = on.gamma ?? -3 * RAD;
  const h0 = j.ground + from + 0;
  const wheels = loadAt(p, on.burned ?? 0).cog[2] - Math.min(...p.gear.map((l) => l.at[2]));
  const env0 = envOf(j, h0 + wheels, 0);
  const t = trim(p, env0, { ...on, h: h0 + wheels, gamma });
  const env = { ...env0, Vgust: t.V };
  const g = gains(t, { pitch: 2, roll: 1, yaw: 0.8 });
  lateral(g);
  const sink = -t.V * Math.sin(gamma);
  const flare = Math.max(2, Math.min(0.85 * from, sink * 3.6));
  // klesání úměrné výšce kol, na konci 0,5 m/s
  add({ name: "x_hw", k: "gain", in: `${P}.agl`, K: -(sink - 0.5) / flare, off: (wheels * (sink - 0.5)) / flare - 0.5 }, { name: "x_vc", k: "limit", in: "x_hw", lo: -sink, hi: -0.5 });
  add({ name: "x_ve", k: "sum", in: [{ s: "x_vc", m: 1 }, { s: `${P}.vz`, m: -1 }] });
  const kv = 0.9 / t.V;
  // dopředná vazba: o kolik se má sklon dráhy změnit, o tolik se hned zvedne příď
  add({ name: "x_tf", k: "gain", in: "x_vc", K: 1.1 / t.V, off: (1.1 * sink) / t.V }, { name: "x_tp", k: "sum", in: [{ s: "x_tr", m: 1 }, { s: "x_tf", m: 1 }] });
  add({ name: "x_tr", k: "pid", in: "x_ve", P: kv, I: kv * 0.2, D: 0, Tf: 0.1, lo: -6 * RAD, hi: 9 * RAD });
  add({ name: "x_leg", k: "cmp", a: `${P}.leg`, op: ">", b: 0.02 }, { name: "x_no", k: "const", v: 0, dim: "" }, { name: "x_td", k: "latch", set: "x_leg", reset: "x_no" });
  const th0 = t.tell.th;
  add({ name: "x_up", k: "switch", c: "x_td", a: -th0 * 1, b: "x_tp" }, { name: "x_ts", k: "slew", in: "x_up", rate: 2.5 * RAD, T: 0.2 });
  add({ name: "x_er", k: "sum", in: [{ s: "x_ts", m: 1 }, { s: `${P}.theta`, m: -1 }, { s: th0, m: 1 }] });
  add({ name: "x_e2", k: "pid", in: "x_er", P: Math.abs(g.pitch.P), I: Math.abs(g.pitch.I), D: 0, Tf: 0.05, lo: -0.5, hi: 0.5 }, { name: "x_q", k: "gain", in: `${P}.q`, K: Math.abs(g.pitch.D), off: 0 });
  add({ name: "x_e", k: "sum", in: [{ s: "x_e2", m: -1 }, { s: "x_q", m: 1 }] });
  add({ name: "x_fl", k: "cmp", a: "x_hw", op: ">", b: -sink * 0.9 }, { name: "x_fo", k: "latch", set: "x_fl", reset: "x_no" }, { name: "x_t", k: "gain", in: "x_fo", K: -1, off: 0 });
  add({ name: "x_b", k: "timer", in: "x_td", T: 1.5 }, { name: "x_sp", k: "gain", in: "x_td", K: p.ctrls.s?.max ?? 0, off: 0 });
  const stop = (s: Sim) => s.get(`${P}.V`) < 60 && s.get(`${P}.gs`) < 1;
  return { els: [...level, ...controls(j, t.u, { e: "x_e", a: "x_a", r: "x_r", thr: "x_t", ...(j.moves.some((m) => m.ch === "brk") ? {} : { brk: "x_b" }), s: "x_sp" }, airOf(t)), model(env, t.y)], start: t, V: t.V, stop, time: j.time || 120 };
}
const y0agl = (p: Plane, y: Float64Array, env: Env): number => env.h0 - y[2] - env.ground;
/** rychlost (CAS), při které letadlo na mezi úhlu náběhu unese svou hmotnost */
export function pullUp(p: Plane, env: Env, flap: number, m: number): number {
  const s = p.aero.sets[0];
  const CL = (s.c.CL0 ?? 0) + (s.c.CLa ?? 0) * s.alpha[1] + (s.c.CLdf ?? 0) * flap;
  if (!(CL > 0)) throw new FlightError(tr("letadlo nemá vztlak: zkontroluj CL0, CLa a rozsah úhlu náběhu"));
  return Math.sqrt((2 * m * 9.80665) / (1.225 * p.aero.S * CL));
}
/** nejmenší rychlost s rezervou 30 % – výchozí rychlost přiblížení */
export const approach = (p: Plane, flap: number, burned = 0): number => 1.3 * pullUp(p, { wind: CALM, dT: 0, ground: 0, h0: 0, Vgust: 0 }, flap, loadAt(p, burned).m);
export const trimmed = (j: Job): Trim => (checkPlane(j.plane), trim(j.plane, envOf(j, j.want.h, 0), j.want));

/** jeden běh: krokuje po úsecích a hlídá zem, zastavení a události */
function once(j: Job, tol: number, ms: number | undefined, scale?: ArrayLike<number>): { sim: Sim; start: Trim | null; events: Event[]; end: number; V: number } {
  const s = assemble(j);
  const sim = new Sim({ els: s.els, time: s.time }, { tol, maxSteps: 2_000_000, ...(ms === undefined ? {} : { ms }), ...(scale ? { scale } : {}) });
  const events: Event[] = [];
  const dt = Math.min(1, s.time / 20);
  const wheels = j.plane.gear.length ? Math.min(...j.plane.gear.map((l) => l.at[2])) : 0;
  let end = s.time;
  for (let t = dt; ; t += dt) {
    const to = Math.min(s.time, t);
    sim.advance(to);
    const agl = sim.get(`${P}.agl`);
    const floor = j.plane.gear.length && sim.get("gear") > 0.5 ? Math.max(0.3, -(wheels - j.plane.mass.cog[2]) * 0.4) : 0;
    if (agl < floor) {
      end = to;
      break;
    }
    if (s.stop(sim, to)) {
      end = to;
      break;
    }
    if (to >= s.time) break;
  }
  // přesné okamžiky z průběhu
  const at = (k: string) => sim.slot(k);
  const [iAgl, iLeg, iCas, iN, iE, iF, iGs] = ["agl", "leg", "cas", "north", "east", "fuel", "gs"].map((k) => at(`${P}.${k}`));
  const iG = at("gear");
  const first = sim.rows[0];
  const where = (r: ArrayLike<number>) => Math.hypot(r[iN] - first[iN], r[iE] - first[iE]);
  const mark = (what: Event["what"], f: (r: ArrayLike<number>) => number, after = 0) => {
    for (let i = 1; i < sim.rows.length; i++) {
      if (sim.ts[i] < after) continue;
      const [a, b] = [f(sim.rows[i - 1]), f(sim.rows[i])];
      if (!(a < 0 && b >= 0)) continue;
      const w = a / (a - b);
      const mix = (g: (r: ArrayLike<number>) => number) => g(sim.rows[i - 1]) + w * (g(sim.rows[i]) - g(sim.rows[i - 1]));
      events.push({ t: sim.ts[i - 1] + w * (sim.ts[i] - sim.ts[i - 1]), what, V: mix((r) => r[iCas]), s: mix(where) });
      return events[events.length - 1].t;
    }
    return undefined;
  };
  if (j.phase?.k === "takeoff") {
    const on = at("x_on");
    mark("rotate", (r) => r[on] - 0.5);
    const g0 = first[iAgl];
    const lift = mark("liftoff", (r) => (r[iLeg] > 0 || r[iG] < 0.5 ? -1 : 1));
    if (lift !== undefined) mark("screen", (r) => r[iAgl] - g0 - SCREEN);
  }
  if (j.phase?.k === "land") {
    mark("touch", (r) => r[iLeg] - 1e-4);
    mark("stop", (r) => 1 - r[iGs]);
  }
  if (j.plane.tanks.length) mark("dry", (r) => 1e-6 - r[iF]);
  if (sim.get(`${P}.agl`) < (j.phase ? 1 : 0)) mark("crash", (r) => 0 - r[iAgl]);
  return { sim, start: s.start, events, end, V: s.V };
}
/** hrubý a přesný běh; rozdíl je odhad chyby */
export function fly(j: Job, o: { ms?: number } = {}): Flight {
  // hydraulika má drobné zlomy; i tak se běhy shodnou na miliontiny
  const k = j.rig ? 20 : 1;
  const rough = once(j, 1e-5 * k, o.ms);
  const fine = once(j, 1e-6 * k, o.ms, rough.sim.peak);
  const [a, b] = [rough.sim, fine.sim];
  let error = 0;
  for (const k of ["h", "V", "alpha", "theta", "phi", "psi", "nz"]) {
    const i = b.slot(`${P}.${k}`);
    const size = Math.max(b.max[i] - b.min[i], { h: 1, V: 0.5, nz: 0.05 }[k] ?? 0.2 * RAD);
    // kurz přechází přes ±180°, okraje se tam neporovnávají
    if (k === "psi" || k === "phi") {
      const d = b.b.val[i] - a.b.val[i];
      error = Math.max(error, Math.abs(d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) / size);
      continue;
    }
    for (const m of ["min", "max"] as const) error = Math.max(error, Math.abs(a[m][i] - b[m][i]) / size);
    if (rough.end === fine.end) error = Math.max(error, Math.abs(a.b.val[i] - b.b.val[i]) / size);
  }
  return { sim: b, events: fine.events, balance: b.balance(), error, end: fine.end, start: fine.start };
}
export const keys = (p: Plane): string[] => [...OUT.map((o) => o.key), ...p.engines.map((_, i) => engineKey(i))];
