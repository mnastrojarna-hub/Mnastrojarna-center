/** Vlna 28, LT28-06 – posouzení běhu: sledované veličiny, ustálení, přejezd, meze, kmitání a důvěryhodnost výsledku. */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import type { Loop } from "./graph";
import { id, SysError, type Dim, type El, type Goal, type Near, type Sys } from "./model";
import { simulate, type Balance, type Sim } from "./sim";
import { say } from "./units";

export type Trace = { name: string; dim: Dim; end: number; min: number; max: number; tmin: number; tmax: number; start: number; pts: [number, number][] };
export type Aim = { goal: Goal; dim: Dim; band: number; /** od kdy zůstane v toleranci s */ time?: number; over: number; error: number; ok: boolean };
export type SysResult = {
  sys: Sys;
  traces: Trace[];
  aims: Aim[];
  checks: Check[];
  notes: string[];
  doubts: string[];
  loops: readonly Loop[];
  balance: Balance;
  error: number;
  states: number;
  steps: number;
};
/** co ukázat, když to zadání neřekne: cíle a meze, jinak pohyb těles a proud motorů */
export function pick(sys: Sys): string[] {
  const asked = [...sys.show, ...sys.goals.map((g) => g.s), ...sys.bounds.map((b) => b.s)];
  const main = sys.els.flatMap((e): string[] => {
    if (e.k === "hydro" || e.k === "pneu") return [`${e.name}.x`, `${e.name}.pa`];
    if (e.k === "mass" && !e.on) return [`${e.name}.${e.rot ? "v" : "x"}`];
    if (e.k === "motor") return [`${e.name}.v`, `${e.name}.i`];
    if (e.k === "circuit") return e.net.els.flatMap((q) => (q.k === "M" ? [`${e.name}.${q.name}.v`, `${e.name}.i.${q.name}`] : []));
    return [];
  });
  const control = sys.els.filter((e) => e.k === "pid" || e.k === "relay").map((e) => e.name);
  const rest = sys.els.filter((e) => !["const", "step", "mass", "gear", "spring", "damper", "stopper", "force", "motor", "circuit", "hydro", "pneu", "model"].includes(e.k)).map((e) => e.name);
  const auto = [...main, ...control, ...(main.length ? [] : rest)];
  const all = sys.show.length ? asked : [...asked, ...auto.slice(0, Math.max(2, 6 - asked.length))];
  return all.filter((r, i) => all.findIndex((q) => id(q) === id(r)) === i);
}
const near = (n: Near, change: number): number => (n.rel ? n.v * Math.abs(change) : n.v);

function aim(s: Sim, g: Goal): Aim {
  const k = s.slot(g.s);
  const at = s.rows.map((r) => r[k]);
  const change = g.to - at[0];
  const band = near(g.band, change || g.to);
  let i = at.length;
  while (i > 0 && Math.abs(at[i - 1] - g.to) <= band) i--;
  let time: number | undefined;
  if (!i) time = 0;
  else if (i < at.length) {
    // okamžik vstupu do pásma mezi dvěma řádky
    const edge = at[i - 1] > g.to ? g.to + band : g.to - band;
    const p = at[i] === at[i - 1] ? 0 : (edge - at[i - 1]) / (at[i] - at[i - 1]);
    time = s.ts[i - 1] + Math.min(1, Math.max(0, p)) * (s.ts[i] - s.ts[i - 1]);
  }
  const sign = Math.sign(change) || 1;
  const over = Math.max(0, sign > 0 ? s.max[k] - g.to : g.to - s.min[k]);
  const ok = time !== undefined && (g.by === undefined || time <= g.by) && (g.over === undefined || over <= near(g.over, change || g.to));
  return { goal: g, dim: s.b.dims[k], band, ...(time === undefined ? {} : { time }), over, error: at[at.length - 1] - g.to, ok };
}
const sec = (t: number): string => (t < 1 ? `${n3(1000 * t)} ms` : `${n3(t)} s`);

/** roste rozkmit signálu? poslední třetina proti prostřední */
function grows(s: Sim, k: number, T: number): "no" | "sway" | "grow" {
  const part = (a: number, b: number) => s.rows.flatMap((r, i) => (s.ts[i] >= a * T && s.ts[i] <= b * T ? [r[k]] : []));
  const wide = (v: number[]) => v.reduce((m, x) => Math.max(m, x), -Infinity) - v.reduce((m, x) => Math.min(m, x), Infinity);
  const [mid, tail] = [part(0.33, 0.67), part(0.67, 1)];
  let turns = 0;
  for (let i = 2; i < tail.length; i++) if ((tail[i] - tail[i - 1]) * (tail[i - 1] - tail[i - 2]) < 0) turns++;
  const size = Math.max(Math.abs(s.max[k]), Math.abs(s.min[k]));
  if (turns < 3 || !(wide(tail) > 0.02 * size)) return "no";
  return wide(tail) > 1.1 * wide(mid) ? "grow" : "sway";
}

export function solveSystem(sys: Sys, notes: readonly string[] = [], o: { ms?: number } = {}): SysResult {
  for (const e of sys.els) if (e.k === "mass" && e.from && !e.m) throw new SysError(e.name, tr("hmotnost z dílu se doplní až při spuštění příkazu"));
  const { sim, balance, error } = simulate(sys, { ...o, watch: pick(sys) });
  const T = sys.time;
  const traces = pick(sys).map((ref): Trace => {
    const k = sim.slot(ref);
    return { name: sim.b.names[k], dim: sim.b.dims[k], start: sim.rows[0][k], end: sim.b.val[k], min: sim.min[k], max: sim.max[k], tmin: sim.tmin[k], tmax: sim.tmax[k], pts: sim.ts.map((t, i) => [t, sim.rows[i][k]]) };
  });
  const checks: Check[] = [];
  const doubts: string[] = [];
  const more: string[] = [...notes];
  const aims = sys.goals.map((g) => aim(sim, g));
  for (const a of aims) {
    const { goal: g } = a;
    const size = Math.max(Math.abs(g.to), a.band);
    const what = tr("{0} na {1}", g.s, say(g.to, a.dim));
    const left = say(Math.abs(a.error), a.dim, size);
    if (a.time === undefined) checks.push({ id: "goal", state: "bad", text: tr("{0}: do {1} se neustálí v toleranci ±{2}, na konci je vedle o {3}", what, sec(T), say(a.band, a.dim), left) });
    else if (g.by !== undefined && a.time > g.by) checks.push({ id: "goal", state: "bad", text: tr("{0}: ustálí se za {1}, dovoleno je {2}", what, sec(a.time), sec(g.by)) });
    else if (!a.ok) checks.push({ id: "goal", state: "bad", text: tr("{0}: přejede o {1}, dovoleno je {2}", what, say(a.over, a.dim), say(near(g.over!, g.to - sim.rows[0][sim.slot(g.s)] || g.to), a.dim)) });
    else checks.push({ id: "goal", state: "ok", text: tr("{0}: ustálí se za {1} (±{2}), přejezd {3}", what, sec(a.time), say(a.band, a.dim), say(a.over, a.dim, size)) });
  }
  for (const b of sys.bounds) {
    const k = sim.slot(b.s);
    const dim = sim.b.dims[k];
    const slack = 1e-6 * Math.max(Math.abs(sim.max[k]), Math.abs(sim.min[k]));
    if (b.max !== undefined) checks.push({ id: "bound", state: sim.max[k] > b.max + slack ? "bad" : "ok", text: tr("{0} největší {1} v čase {2}, dovoleno {3}", b.s, say(sim.max[k], dim), sec(sim.tmax[k]), say(b.max, dim)) });
    if (b.min !== undefined) checks.push({ id: "bound", state: sim.min[k] < b.min - slack ? "bad" : "ok", text: tr("{0} nejmenší {1} v čase {2}, nejméně má být {3}", b.s, say(sim.min[k], dim), sec(sim.tmin[k]), say(b.min, dim)) });
  }
  // ── co snižuje důvěru
  // relé kmitá mezi svými mezemi záměrně
  const forced = sys.els.some((e) => e.k === "sine" || e.k === "relay" || e.k === "series" || e.k === "states");
  const free = !sys.els.some((e) => e.k === "pid" || e.k === "circuit" || e.k === "motor" || e.k === "hydro" || e.k === "pneu");
  for (const t of traces) {
    if (["Pa", "N", "Nm", "A", "V"].includes(t.dim)) continue;
    const g = grows(sim, sim.slot(t.name), T);
    if (g === "grow") checks.push({ id: "sway", state: "bad", text: tr("{0} kmitá a rozkmit roste – soustava je nestabilní, sniž zesílení nebo přidej tlumení", t.name) });
    else if (g === "sway" && !forced && !free) checks.push({ id: "sway", state: "warn", text: tr("{0} na konci pořád kmitá (rozkmit {1})", t.name, say(t.max - t.min, t.dim)) });
  }
  if (error > 0.01) doubts.push(tr("hrubý a přesný výpočet se liší o {0} % – výsledek je citlivý na okamžik přepnutí nebo nárazu", n3(100 * error)));
  if (balance.err > 0.005) doubts.push(tr("bilance energie nesedí o {0} %", n3(100 * balance.err)));
  doubts.push(...sim.b.alarms);
  for (const e of sys.els) {
    if (e.k === "gear" && e.lever) {
      const k = sim.slot(`${e.name}.x`);
      const big = e.rot ? Math.max(Math.abs(sim.max[k]), Math.abs(sim.min[k])) : Math.max(Math.abs(sim.max[k]), Math.abs(sim.min[k])) / Math.abs(e.r);
      if (big > 0.26) doubts.push(tr("{0}: páka se natočí o {1}°, přímý převod platí do 15°", e.name, n3((big * 180) / Math.PI)));
    }
    if (e.k === "hydro") {
      if (e.s.p > 350e5) doubts.push(tr("tlak nad 350 bar"));
      const low = Math.min(sim.min[sim.slot(`${e.name}.pa`)], e.c.spring ? 0 : sim.min[sim.slot(`${e.name}.pb`)]);
      if (low < -3e4) checks.push({ id: "suck", state: "warn", text: tr("{0}: v komoře vznikne podtlak {1} bar, olej se trhá", e.name, n3(-low / 1e5)) });
      if (e.s.acc) more.push(tr("{0}: plyn akumulátoru se počítá bez výměny tepla", e.name));
    }
    if (e.k === "pid" && e.D && !e.Ts) {
      // filtr rychlejší než nejmenší krok signálu nic neřekne, ale šum snímače by zesílil
      if (e.P && e.Tf < Math.abs(e.D / e.P) / 50) more.push(tr("{0}: velmi krátký filtr derivace zesílí šum skutečného snímače", e.name));
    }
    if ((e.k === "circuit" || e.k === "motor") && e.net.els.some((q) => q.k === "F")) more.push(tr("{0}: vypnutí jističe se v soustavě nepočítá, ověř ho příkazem obvod", e.name));
  }
  const loops = sim.loops.filter((l) => Math.abs(l.gain) > 1e-9);
  for (const l of loops) more.push(tr("algebraická smyčka {0} vyřešena v každém kroku, zesílení {1}", l.names.join(" → "), n3(l.gain)));
  if (sys.els.some((e) => e.k === "gear")) more.push(tr("převody se počítají bez vůle a bez ztrát; ztráty zadej třením"));
  return { sys, traces, aims, checks, notes: more, doubts: [...new Set(doubts)], loops, balance, error, states: sim.y.length, steps: sim.steps };
}
export const describe = (els: readonly El[]): string => {
  const n = (f: (e: El) => boolean) => els.filter(f).length;
  const mech = n((e) => ["mass", "gear", "spring", "damper", "stopper", "force"].includes(e.k));
  const cyl = n((e) => e.k === "hydro" || e.k === "pneu");
  const el = n((e) => e.k === "circuit" || e.k === "motor");
  const own = n((e) => e.k === "model");
  const rest = els.length - mech - cyl - el - own;
  return [rest && tr("řízení {0}", rest), mech && tr("mechanika {0}", mech), cyl && tr("válce {0}", cyl), el && tr("elektřina {0}", el), own && tr("vlastní modely {0}", own)].filter(Boolean).join(", ");
};
