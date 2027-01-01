/**
 * Vlna 28, LT28-11 – řízený let: letadlo z LT28-09/10, které poslouchá povely pilota. Běží po pevných taktech 50 ms a povel platí vždy
 * od začátku taktu, takže živé řízení i stejné povely zapsané v příkazu jdou touž cestou a dají týž výsledek na poslední číslici.
 */
import { cadLocale, tr } from "../i18n";
import { SysError, type El } from "../w28soustava/model";
import { Sim } from "../w28soustava/sim";
import { CALM } from "../w28let/atmos";
import { NEUTRAL, type Env, type Inputs } from "../w28let/body";
import { C, controls, envOf, P, parked, pullUp, type Event, type Job } from "../w28let/job";
import { emptyLog, rowMaker, type FlightLog } from "../w28let/log";
import { autopilot } from "../w28let/pilot";
import { flightModel } from "../w28let/plant";
import { checkPlane, FlightError, loadAt, RAD, type Plane } from "../w28let/plane";
import { checkRig } from "../w28let/rig";
import { trim, type Trim } from "../w28let/trim";
import { basisOf, Hold, type Basis, type Goal, type Sense } from "./hold";

/** takt řízení s, záznam jde v každém druhém */
export const DT = 0.05;
export const EVERY = 2;
/** nejdelší let s */
export const LONGEST = 1800;
const TOL = 1e-5;

export type Lever = "stick" | "wheel" | "pedals" | "trim" | "throttle" | "flaps" | "spoilers" | "brake" | "gear";
/**
 * Povel v čase (takt): řídidla −1 až 1 (přitažení, vpravo), vyvážení −1 až 1 (na ocas kladné), plyn, brzdy a podvozek 0 až 1, klapky a
 * rušiče v radiánech. `ap` zapne autopilota nebo mu změní cíl, `off` ho vypne.
 */
export type Act = { n: number } & ({ k: Lever; v: number } | { k: "ap"; h?: number; psi?: number; V?: number } | { k: "off" });
export type Levers = Record<Lever, number>;
const PORT = { e: "k_e", a: "k_a", r: "k_r", f: "k_f", s: "k_s", thr: "k_thr", brk: "k_brk", gear: "k_gear" } as const;
/** sloupce záznamu navíc: řídidla a autopilot (1 = výška a kurz, 2 = rychlost) */
export const LEVER_COLS: readonly (readonly [string, string])[] = [["kstick", ""], ["kwheel", ""], ["kpedals", ""], ["ktrim", ""], ["ap", ""], ["aph", "m"], ["appsi", "rad"], ["apV", "m/s"]];

/** povely v krocích, které jde beze ztráty zapsat do příkazu */
export function exact(a: Act): Act {
  const r = (v: number, m: number) => Math.round(v * m) / m + 0;
  if (a.k === "off") return { n: a.n, k: "off" };
  if (a.k === "ap") return { n: a.n, k: "ap", ...(a.h === undefined ? {} : { h: r(a.h, 1) }), ...(a.psi === undefined ? {} : { psi: r(a.psi / RAD, 1) * RAD }), ...(a.V === undefined ? {} : { V: r(a.V, 10) }) };
  const side = a.k === "stick" || a.k === "wheel" || a.k === "pedals" || a.k === "trim";
  const v = a.k === "flaps" || a.k === "spoilers" ? r(Math.max(0, a.v) / RAD, 10) * RAD : a.k === "gear" ? (a.v > 0.5 ? 1 : 0) : r(Math.min(1, Math.max(side ? -1 : 0, a.v)), a.k === "trim" ? 1000 : 100);
  return { n: a.n, k: a.k, v };
}

/** vyvážení po tisícinách zdvihu */
const fine = (v: number): number => Math.max(-1, Math.min(1, Math.round(v * 1000) / 1000)) + 0;

/** pořadí povelů ve stejném taktu: řídidla, vypnutí, zapnutí autopilota */
export const ORDER: readonly Act["k"][] = ["stick", "wheel", "pedals", "trim", "throttle", "flaps", "spoilers", "brake", "gear", "off", "ap"];
export const arrange = (acts: readonly Act[]): Act[] => acts.map(exact).sort((a, b) => a.n - b.n || ORDER.indexOf(a.k) - ORDER.indexOf(b.k));

type Ready = { els: El[]; trim: Trim | null; levers: Levers; base: Inputs; basis: Basis | null };
/** soustava pro řízený let: ve vzduchu vyvážená, na dráze stojící, nebo v ustáleném klesání na přiblížení */
function ready(j: Job): Ready {
  const { plane: p } = j;
  checkPlane(p);
  if (j.rig) checkRig(j.rig);
  const want = j.want;
  const flap = want.flap ?? 0;
  const zero: Levers = { stick: 0, wheel: 0, pedals: 0, trim: 0, throttle: 0, flaps: flap, spoilers: want.spoiler ?? 0, brake: 0, gear: want.gear ? 1 : 0 };
  let [env, t, ref, y, lev]: [Env, Trim | null, Trim | null, Float64Array | null, Levers] = [envOf(j, want.h, 0), null, null, null, zero];
  if (j.phase?.k === "takeoff") {
    env = envOf(j, j.ground, 0);
    y = parked(p, env, want.psi ?? 0, { ...NEUTRAL, f: flap }, want.burned ?? 0);
    lev = { ...zero, brake: 1, gear: 1 };
    try {
      const v = 1.25 * pullUp(p, env, flap, loadAt(p, want.burned ?? 0).m);
      ref = trim(p, { ...env, wind: CALM }, { h: j.ground + 5, speed: { kind: "cas", v }, thr: 1, flap, gear: true, burned: want.burned });
    } catch (e) {
      // bez vyváženého letu nejsou zesílení: letadlo letí, jen bez autopilota
      if (!(e instanceof FlightError)) throw e;
    }
  } else {
    const land = j.phase?.k === "land" ? j.phase : undefined;
    const wheels = land && p.gear.length ? loadAt(p, want.burned ?? 0).cog[2] - Math.min(...p.gear.map((l) => l.at[2])) : 0;
    const w = land ? { ...want, h: j.ground + land.from + wheels, gear: true, gamma: want.gamma ?? -3 * RAD } : want;
    env = envOf(j, w.h, 0);
    t = ref = trim(p, env, w);
    env = { ...env, Vgust: t.V };
    y = t.y;
    lev = { ...zero, throttle: t.u.thr, gear: w.gear ? 1 : 0 };
  }
  const base: Inputs = { ...NEUTRAL, e: t?.u.e ?? 0, a: t?.u.a ?? 0, r: t?.u.r ?? 0 };
  const damp = autopilot(ref ?? t!, P, undefined, !!j.rig?.damper && !!ref);
  const in0: Record<keyof typeof PORT, number> = { e: 0, a: 0, r: 0, f: lev.flaps, s: lev.spoilers, thr: lev.throttle, brk: lev.brake, gear: lev.gear };
  const els: El[] = [...damp.els, ...Object.entries(PORT).map(([k, name]): El => ({ name, k: "input", v: in0[k as "e"], dim: "" }))];
  // podvozek se přestaví za deset sekund
  els.push({ name: "k_g", k: "slew", in: PORT.gear, rate: 0.1, T: 0.2 });
  if (damp.extra.r) els.push({ name: "k_rr", k: "sum", in: [{ s: PORT.r, m: 1 }, { s: damp.extra.r, m: 1 }] });
  const air = t && { q: 0.5 * t.body.air.rho * t.V ** 2, alpha: t.alpha, beta: t.tell.beta };
  els.push(...controls({ ...j, moves: [] }, base, { ...PORT, gear: "k_g", ...(damp.extra.r ? { r: "k_rr" } : {}) }, air ?? undefined));
  const [e0, y0] = [env, y!];
  els.push({ name: P, k: "model", in: ["e", "a", "r", "f", "s", "thr", "brk", "gear"], make: () => flightModel(p, e0, y0) });
  return { els, trim: t, levers: lev, base, basis: ref && basisOf(ref) };
}

export type End = { t: number; why: "crash" | "stuck" | "longest"; text: string };
export class Cockpit {
  readonly sim: Sim;
  readonly trim: Trim | null;
  readonly levers: Levers;
  readonly log: FlightLog;
  /** kolikátý takt; čas = n · DT */
  n = 0;
  end: End | null = null;
  hold: Hold | null = null;
  speed = false;
  goal: Goal = { h: 0, psi: 0, V: 0 };
  /** povely, které se provedly, a ty, které nešly */
  readonly acts: Act[] = [];
  readonly refused: { t: number; text: string }[] = [];
  private basis: Basis | null;
  private p: Plane;
  private row: (t: number, r: ArrayLike<number>) => number[];
  private at: Record<string, number>;
  private was: Record<string, number> = {};
  private air: boolean;
  private low: number;

  constructor(readonly job: Job, o: { tol?: number; ms?: number } = {}) {
    const r = ready(job);
    this.p = job.plane;
    this.trim = r.trim;
    this.levers = { ...r.levers };
    this.basis = r.basis;
    this.sim = new Sim({ els: r.els, time: LONGEST }, { tol: (o.tol ?? TOL) * (job.rig ? 20 : 1), maxSteps: 200_000, ...(o.ms === undefined ? {} : { ms: o.ms }) });
    this.row = rowMaker(this.sim, this.p, job.rig);
    this.at = Object.fromEntries(["h", "V", "vz", "phi", "theta", "psi", "p", "q", "qS", "alpha", "amax", "leg", "agl", "cas", "fuel", "north", "east"].map((k) => [k, this.sim.slot(`${P}.${k}`)]));
    this.at.gear = this.sim.slot("gear");
    this.log = emptyLog(this.p, job.rig);
    this.log.cols.push(...LEVER_COLS.map(([key, unit]) => ({ key, unit })));
    this.air = !job.phase || job.phase.k === "land";
    const g = this.p.gear;
    this.low = g.length ? Math.max(0.3, (this.p.mass.cog[2] - Math.min(...g.map((l) => l.at[2]))) * 0.4) : 0;
    this.note();
  }
  get t(): number {
    return Math.round(this.n * DT * 1000) / 1000;
  }
  get(k: string): number {
    return this.sim.b.val[this.at[k]];
  }
  private sense(): Sense {
    const s = {} as Sense;
    for (const k of ["h", "V", "vz", "phi", "theta", "psi", "p", "q", "qS"] as const) s[k] = this.get(k);
    return s;
  }
  private note(): void {
    const { levers: l, goal: g } = this;
    const ap = (this.hold ? 1 : 0) + (this.speed ? 2 : 0);
    this.log.rows.push([...this.row(this.t, this.sim.b.val), l.stick, l.wheel, l.pedals, l.trim, ap, ...(this.hold ? [g.h, g.psi] : [0, 0]), this.speed ? g.V : 0].map((v) => Number(v.toPrecision(8))));
  }
  /** kolik radiánů kormidla dá řídidlo: přitažení a vychýlení vpravo je záporná výchylka */
  private deflect(x: "e" | "a" | "r", v: number): number {
    const c = this.p.ctrls[x];
    return c ? (v > 0 ? v * c.min : -v * c.max) + 0 : 0;
  }
  /** povel od této chvíle */
  act(raw: Act): void {
    const a = { ...exact(raw), n: this.n } as Act;
    if (this.end) return;
    this.acts.push(a);
    if (a.k === "off") return this.release();
    if (a.k === "ap") return this.engage(a);
    const l = this.levers;
    // ruka na řídidle autopilota vypne
    if ((a.k === "stick" || a.k === "wheel") && Math.abs(a.v) > 0.02) this.release(true);
    if (a.k === "throttle") this.speed = false;
    l[a.k] = a.v;
  }
  private engage(a: Extract<Act, { k: "ap" }>): void {
    const no = (text: string) => void this.refused.push({ t: this.t, text });
    if (!this.basis) return no(tr("autopilot pro toto letadlo nemá zesílení, protože nejde vyvážit"));
    if (!this.air) return no(tr("autopilot se na zemi nezapne"));
    const s = this.sense();
    if (!this.hold) {
      this.hold = new Hold(this.basis, s);
      // co držel knipl, přejde do vyvážení
      this.levers.trim = fine(this.levers.trim + this.levers.stick);
      this.levers.stick = this.levers.wheel = 0;
      this.goal = { h: s.h, psi: s.psi, V: this.goal.V };
    }
    if (!this.speed) this.hold.takeSpeed(this.levers.throttle), (this.goal.V = s.V), (this.speed = true);
    this.goal = { h: a.h ?? this.goal.h, psi: a.psi ?? this.goal.psi, V: a.V ?? this.goal.V };
  }
  private release(keepSpeed = false): void {
    const { hold, levers: l } = this;
    if (!keepSpeed) this.speed = false;
    if (!hold) return;
    // výchylka autopilota přejde do vyvážení, letadlo necukne
    const c = this.p.ctrls.e;
    const now = this.deflect("e", l.trim) + hold.e;
    if (c) l.trim = fine(now < 0 ? now / c.min : -now / c.max);
    this.hold = null;
    this.speed = false;
  }
  /** jeden takt */
  step(): void {
    if (this.end) return;
    const { levers: l, sim } = this;
    if (this.hold) {
      // v přetažení autopilot předá řízení pilotovi
      if (this.get("alpha") > this.get("amax") || !this.air) {
        this.refused.push({ t: this.t, text: this.air ? tr("autopilot se vypnul: přetažení") : tr("autopilot se vypnul: letadlo je na zemi") });
        this.release();
      } else {
        this.hold.fly(this.sense(), this.goal, DT, this.speed);
        if (this.speed) l.throttle = this.hold.thr;
      }
    }
    const want: Record<string, number> = {
      [PORT.e]: this.deflect("e", l.trim) + this.deflect("e", l.stick) + (this.hold?.e ?? 0), [PORT.a]: this.deflect("a", l.wheel) + (this.hold?.a ?? 0), [PORT.r]: this.deflect("r", l.pedals),
      [PORT.f]: l.flaps, [PORT.s]: l.spoilers, [PORT.thr]: l.throttle, [PORT.brk]: l.brake, [PORT.gear]: l.gear,
    };
    const moved = Object.fromEntries(Object.entries(want).filter(([k, v]) => this.was[k] !== v));
    if (Object.keys(moved).length) sim.put(moved);
    this.was = want;
    const dry = this.get("fuel") > 0;
    try {
      sim.advance((this.n + 1) * DT);
    } catch (e) {
      if (!(e instanceof SysError)) throw e;
      this.end = { t: this.t, why: "stuck", text: e.message };
      return this.note();
    }
    this.n++;
    const ground = this.get("leg") > 0 && this.get("gear") > 0.5;
    if (ground === this.air) this.mark(ground ? "touch" : "liftoff"), (this.air = !ground);
    if (dry && !(this.get("fuel") > 0) && this.p.tanks.length) this.mark("dry");
    if (this.get("agl") < (this.get("gear") > 0.5 ? this.low : 0)) {
      this.mark("crash");
      this.end = { t: this.t, why: "crash", text: tr("letadlo narazilo do země v čase {0} s", this.t.toLocaleString(cadLocale())) };
    } else if (this.t >= LONGEST) this.end = { t: this.t, why: "longest", text: tr("let dosáhl nejdelší doby {0} min", String(LONGEST / 60)) };
    if (this.n % EVERY === 0 || this.end) this.note();
  }
  private mark(what: Event["what"]): void {
    const r = this.log.rows[0];
    const i = (k: string) => this.log.cols.findIndex((c) => c.key === k);
    this.log.events.push({ t: this.t, what, V: this.get("cas"), s: Math.hypot(this.get("north") - r[i("north")], this.get("east") - r[i("east")]) });
  }
}
export { C };
/** celý let podle seznamu povelů do času `time` */
export function replay(job: Job, acts: readonly Act[], time: number, o: { tol?: number; ms?: number } = {}): Cockpit {
  const c = new Cockpit(job, o);
  const todo = arrange(acts);
  const last = Math.round(Math.min(LONGEST, time) / DT);
  let i = 0;
  while (!c.end) {
    while (i < todo.length && todo[i].n <= c.n) c.act(todo[i++]);
    if (c.n >= last) break;
    c.step();
  }
  return c;
}
