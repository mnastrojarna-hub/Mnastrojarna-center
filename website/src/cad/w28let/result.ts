/** Vlna 28, LT28-09 – z běhu letu výsledek: vyvážený let, kmity, průběhy, události, kontroly a pochybnosti o platnosti. */
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";
import { isa } from "./atmos";
import { C, envOf, fly, P, trimmed, type Event, type Flight } from "./job";
import { linearize, modesOf, type Mode } from "./modes";
import type { Bound, FlightCmd } from "./parse";
import { FlightError, RAD } from "./plane";
import { spreadOf, type Spread } from "./spread";
import type { Trim } from "./trim";
import { rigReport, type RigReport } from "./rigreport";
import { RIG_KEYS, signal } from "./words";

export type Check = { id: string; state: "ok" | "bad" | "warn"; text: string };
export type Trace = { key: string; start: number; end: number; min: number; max: number; tmin: number; tmax: number };
export type FlightResult = {
  cmd: FlightCmd;
  trim: Trim | null;
  modes: Mode[];
  spread: Spread | null;
  flight: Flight | null;
  traces: Trace[];
  checks: Check[];
  doubts: string[];
  notes: string[];
  /** největší svislá rychlost při dosednutí m/s */
  sink?: number;
  /** řízení, hydraulika a autopilot (LT28-10) */
  rig?: RigReport;
};
/** název signálu v soustavě: kormidla a plyn jsou samostatné prvky */
export const slotName = (key: string): string => ({ e: "e", a: "a", rud: "r", f: "f", s: "s", thr: "thr", brk: "brk", ec: "e_l", ac: "a_l", rc: "r_l" })[key] ?? `${RIG_KEYS.has(key) ? C : P}.${key}`;

export function trimValue(t: Trim, key: string): number {
  const { tell: q, u, y } = t;
  const n = /^N(\d+)$/.exec(key);
  if (n) return y[12 + Number(n[1])] ?? 0;
  const v: Record<string, number> = {
    h: q.h, agl: q.h, V: q.V, cas: q.cas, mach: q.M, gs: q.gs, vz: q.climb, alpha: q.alpha, beta: q.beta, phi: q.phi, theta: q.th, psi: q.psi, gamma: t.gamma, track: Math.atan2(q.ve, q.vn),
    p: y[10], q: y[11], r: y[12], nz: q.nz, nx: q.nx, ny: q.ny, CL: t.CL, CD: t.CD, thrust: q.T, fuel: q.fuel, flow: q.flow, mass: q.m, e: u.e, a: u.a, rud: u.r, f: u.f, s: u.s, thr: u.thr, brk: u.brk,
  };
  return v[key] ?? 0;
}
function traceOf(f: Flight, key: string): Trace {
  const i = f.sim.slot(slotName(key));
  const { rows, ts } = f.sim;
  let [lo, hi] = [0, 0];
  rows.forEach((r, k) => {
    if (r[i] < rows[lo][i]) lo = k;
    if (r[i] > rows[hi][i]) hi = k;
  });
  return { key, start: rows[0][i], end: rows[rows.length - 1][i], min: rows[lo][i], max: rows[hi][i], tmin: ts[lo], tmax: ts[hi] };
}
/** co se má ukázat, když si uživatel nic nevybral: podle toho, čím se hýbe */
function defaults(c: FlightCmd): string[] {
  const { job: j } = c;
  const side = !!j.want.bank || j.moves.some((m) => m.ch === "a" || m.ch === "r") || j.fail.length > 0 || j.wind.gusts.some((g) => g.dir === "side");
  if (j.phase) return ["h", "cas", "theta", "nz", "leg"];
  const r = j.rig;
  if (r) {
    const own = r.drive === "hand" ? ["Fe"] : r.circuits.some((q) => q.fail !== undefined) ? [...r.circuits.map((_, i) => `p${"ABC"[i]}`), "Me"] : ["Me"];
    return r.pilot || side ? ["h", "V", "phi", "psi", "e", ...own] : ["h", "theta", "nz", "e", ...own];
  }
  return side ? ["h", "V", "phi", "psi", "beta", "nz"] : ["h", "V", "alpha", "theta", "nz"];
}
export const modeText = (n: Mode["name"]): string =>
  ({ short: tr("krátkoperiodický kmit"), phugoid: tr("fugoid (pomalá houpačka)"), height: tr("návrat do výšky"), dutch: tr("holandský krok"), roll: tr("klonění"), spiral: tr("spirála"), long: tr("podélný pohyb"), lateral: tr("stranový pohyb"), mixed: tr("smíšený pohyb") })[n];
const deg = (v: number): string => n3(Math.abs(v) < 1e-5 ? 0 : v / RAD);
const sec = (v: number): string => `${n3(v)} s`;

export function solveFlight(c: FlightCmd, o: { ms?: number } = {}): FlightResult {
  if (c.craft) throw new FlightError(tr("letadlo z draku ještě není načtené"), tr("otevři sestavu draku, nebo ji postav příkazem: drak ukázka"));
  const { job: j } = c;
  const checks: Check[] = [];
  const doubts: string[] = [];
  const notes = [...c.notes];
  const trim = j.phase ? null : trimmed(j);
  const modes = trim && c.modes ? modesOf(linearize(trim), trim.V) : [];
  const spread = trim && modes.length ? spreadOf(j.plane, envOf(j, j.want.h, 0), j.want, trim, modes) : null;
  const flight = j.time > 0 || j.phase ? fly(j, o) : null;
  if (c.record && !flight) notes.push(tr("záznam letu vzniká jen z běhu v čase – dopiš třeba: čas 60 s"));
  const picked = c.show.length ? c.show : defaults(c);
  const wanted = [...new Set([...picked, ...c.bounds.map((b) => b.key)])];
  for (const k of wanted) {
    const m = /^(N|fan|core)(\d+)$/.exec(k);
    if (!m) continue;
    const e = j.plane.engines[Number(m[2]) - 1];
    if (!e) throw new FlightError(tr("motor {0} letadlo nemá", m[2]));
    if (m[1] !== "N" && !e.cycle) throw new FlightError(tr("otáčky motoru {0} nejsou známé, je zadaný jen tahem", m[2]), tr("napiš motor z oběhu: motor stroj [průtok … obtok … dmychadlo … stlačení … teplota …]"));
  }
  const at = (k: string): Trace => (flight ? traceOf(flight, k) : ((v) => ({ key: k, start: v, end: v, min: v, max: v, tmin: 0, tmax: 0 }))(trimValue(trim!, k)));
  const traces = flight ? wanted.map(at) : [];
  const event = (w: Event["what"]) => flight?.events.find((e) => e.what === w);
  let sink: number | undefined;

  // ── vyvážení a stabilita
  if (trim) checks.push({ id: "trim", state: "ok", text: tr("letadlo je vyvážené: náběh {0}°, výškovka {1}°, plyn {2} %", n3(trim.alpha / RAD), n3(trim.u.e / RAD), n3(100 * trim.u.thr)) });
  for (const m of modes) {
    if (m.stable || (m.name === "height" && m.half > 30)) continue;
    const slow = (m.name === "spiral" && m.half > 20) || (m.name === "phugoid" && m.half > 55) || m.half > 300;
    checks.push({ id: `mode.${m.name}`, state: slow ? "warn" : "bad", text: slow ? tr("{0} pomalu narůstá, dvojnásobek za {1} – pilot ji stačí rovnat", modeText(m.name), sec(m.half)) : tr("letadlo není stabilní: {0} narůstá, dvojnásobek za {1}", modeText(m.name), sec(m.half)) });
  }
  if (modes.length && modes.every((m) => m.stable)) checks.push({ id: "modes", state: "ok", text: tr("všechny vlastní pohyby se tlumí") });
  // ── běh v čase
  if (flight) {
    const crash = event("crash");
    if (crash) checks.push({ id: "crash", state: "bad", text: tr("letadlo narazilo do země v čase {0}", sec(crash.t)) });
    else if (!j.phase && flight.end < j.time - 1e-9) checks.push({ id: "crash", state: "bad", text: tr("letadlo se dotklo země v čase {0}", sec(flight.end)) });
    const dry = event("dry");
    if (dry) checks.push({ id: "fuel", state: "warn", text: tr("palivo došlo v čase {0}, motory zhasly", sec(dry.t)) });
    const nz = at("nz");
    if (nz.max > 2.5 || nz.min < -1) checks.push({ id: "load", state: "warn", text: tr("násobek {0} g je mimo obvyklých −1 až 2,5 g dopravních letadel, pevnost draku se tu nepočítá", n3(nz.max > 2.5 ? nz.max : nz.min)) });
    // bez pilota a autopilota se letadlo po poruše nebo zásahu překlápí dál
    const [phi, theta] = [at("phi"), at("theta")];
    const away = Math.max(Math.abs(phi.end - phi.start), Math.abs(theta.end - theta.start));
    if (!crash && !j.rig?.pilot && (Math.abs(phi.min) > 60 * RAD || phi.max > 60 * RAD || away > 30 * RAD)) checks.push({ id: "attitude", state: "warn", text: tr("bez zásahu pilota letadlo nezůstalo v klidu: na konci náklon {0}°, podélný sklon {1}°", deg(phi.end), deg(theta.end)) });
    if (j.phase?.k === "takeoff") {
      const [up, screen] = [event("liftoff"), event("screen")];
      if (!up) checks.push({ id: "takeoff", state: "bad", text: tr("letadlo se do {0} neodlepilo", sec(flight.end)) });
      else if (!screen) checks.push({ id: "takeoff", state: "bad", text: tr("letadlo se odlepilo, ale do {0} nevystoupalo do 15 m", sec(flight.end)) });
      else checks.push({ id: "takeoff", state: "ok", text: tr("vzlet: odlepení po {0} m, výška 15 m po {1} m", n3(up.s), n3(screen.s)) });
      if (screen && c.runway !== undefined && screen.s > c.runway) checks.push({ id: "runway", state: "bad", text: tr("dráha {0} m nestačí, je potřeba {1} m", n3(c.runway), n3(screen.s)) });
    }
    if (j.phase?.k === "land" && !crash) {
      const [touch, stop] = [event("touch"), event("stop")];
      if (!touch) checks.push({ id: "landing", state: "bad", text: tr("letadlo do {0} nedosedlo", sec(flight.end)) });
      else {
        const { rows, ts } = flight.sim;
        const i = flight.sim.slot(`${P}.vz`);
        const k = Math.max(0, ts.findIndex((t) => t >= touch.t) - 1);
        sink = -rows[k][i];
        const state = sink > 3.05 ? "bad" : sink > 1.83 ? "warn" : "ok";
        checks.push({ id: "touch", state, text: state === "ok" ? tr("dosednutí klesáním {0} m/s", n3(sink)) : tr("tvrdé dosednutí klesáním {0} m/s, obvyklá mez je 3,05 m/s", n3(sink)) });
        if (!stop) checks.push({ id: "landing", state: "bad", text: tr("letadlo do {0} nezastavilo", sec(flight.end)) });
        else checks.push({ id: "landing", state: "ok", text: tr("přistání: z 15 m do zastavení {0} m", n3(stop.s)) });
        if (stop && c.runway !== undefined && stop.s > c.runway) checks.push({ id: "runway", state: "bad", text: tr("dráha {0} m nestačí, je potřeba {1} m", n3(c.runway), n3(stop.s)) });
      }
    }
    const max = Math.max(0, ...j.plane.gear.map((l) => l.stroke));
    if (max && at("leg").max > max) checks.push({ id: "gear", state: "bad", text: tr("noha podvozku došla na doraz: stlačení {0} mm, zdvih {1} mm", n3(1000 * at("leg").max), n3(1000 * max)) });
  }
  const rig = flight && j.rig ? rigReport(j, j.rig, flight, trim) : undefined;
  if (rig) checks.push(...rig.checks);
  for (const b of c.bounds) checks.push(boundCheck(b, at(b.key)));
  // ── platnost
  const { sets, defl, korn, clean } = j.plane.aero;
  const top = sets[sets.length - 1];
  if (flight) {
    const { rows, sim } = { rows: flight.sim.rows, sim: flight.sim };
    const [io, iq, im, ib, iM, iAgl] = ["over", "qS", "mass", "beta", "mach", "agl"].map((k) => sim.slot(`${P}.${k}`));
    const heavy = (r: Float64Array) => r[iq] > 0.25 * r[im] * 9.81 && (!j.phase || r[iAgl] > 0);
    const over = Math.max(0, ...rows.filter(heavy).map((r) => Math.abs(r[io])));
    if (over > 1e-3) doubts.push(tr("úhel náběhu byl o {0}° za mezí součinitelů (odtržení proudu)", n3(over / RAD)));
    const beta = Math.max(0, ...rows.filter(heavy).map((r) => Math.abs(r[ib])));
    if (beta > j.plane.aero.beta) doubts.push(tr("vybočení {0}° je za mezí součinitelů {1}°", n3(beta / RAD), n3(j.plane.aero.beta / RAD)));
    if (korn) {
      const inz = sim.slot(`${P}.nz`);
      const past = rows.filter(heavy).filter((r) => r[iM] > korn[0] - korn[1] * Math.abs((r[inz] * r[im] * 9.80665) / r[iq]));
      if (past.length) fastWing(Math.max(...past.map((r) => r[iM])));
    }
    if (defl) bent(Math.max(...["e", "a", "r", "f", "s"].map((k) => sim.slot(k)).flatMap((i) => [sim.max[i], -sim.min[i]])));
    if (clean) drag(sim.max[sim.slot("f")] > 0.5 * RAD, sim.max[sim.slot("gear")] > 0.5);
    fast(Math.max(...rows.map((r) => r[iM])));
    if (flight.error > 0.01) doubts.push(tr("hrubý a přesný výpočet se liší o {0} %", n3(100 * flight.error)));
    if (flight.balance.err > 1e-3) doubts.push(tr("energie nesedí o {0} %", n3(100 * flight.balance.err)));
  } else {
    if (trim!.tell.over > 1e-3) doubts.push(tr("úhel náběhu byl o {0}° za mezí součinitelů (odtržení proudu)", n3(trim!.tell.over / RAD)));
    if (korn && trim!.tell.M > korn[0] - korn[1] * Math.abs(trim!.CL)) fastWing(trim!.tell.M);
    if (defl) bent(Math.max(...[trim!.u.e, trim!.u.a, trim!.u.r, trim!.u.f, trim!.u.s].map(Math.abs)));
    if (clean) drag(trim!.u.f > 0.5 * RAD, trim!.u.gear > 0.5);
    fast(trim!.tell.M);
  }
  function fastWing(M: number): void {
    doubts.push(tr("Mach {0} je nad odhadem kritického: na křídle začíná nadzvuková oblast a vlnový odpor, které součinitele nemají", n3(M)));
  }
  function bent(v: number): void {
    if (v > defl! + 1e-6) doubts.push(tr("výchylka {0}° je nad {1}°, kde se proud na kormidle odtrhává a účinek je menší", n3(v / RAD), n3(defl! / RAD)));
  }
  function drag(flap: boolean, gear: boolean): void {
    if (flap && !sets.some((s) => s.c.CDdf)) doubts.push(tr("odpor vysunutých klapek v součinitelích není, doplň ho: součinitele CDdf 0.08"));
    if (gear && !sets.some((s) => s.c.CDg)) doubts.push(tr("odpor vysunutého podvozku v součinitelích není, doplň ho: součinitele CDg 0.018"));
  }
  function fast(M: number): void {
    if (M > 0.85) doubts.push(tr("Mach {0} je v okolozvukové oblasti, kde se součinitele prudce mění", n3(M)));
    else if (M > Math.max(0.3, top.M) + 0.05) doubts.push(tr("Mach {0} je za poslední sadou součinitelů (Mach {1})", n3(M), n3(top.M)));
  }
  if (j.want.h > 32_000) doubts.push(tr("nad 32 km tabulka atmosféry není ověřená"));
  return { cmd: c, trim: trim ?? flight?.start ?? null, modes, spread, flight, traces, checks, doubts, notes, ...(sink === undefined ? {} : { sink }), ...(rig ? { rig } : {}) };
}
export const unitOf = (key: string): { k: number; u: string; kv: string } => signal(key) ?? { k: 1, u: "", kv: "" };
export const shown = (key: string, v: number): string => {
  const q = unitOf(key);
  return `${n3(Math.abs(v * q.k) < 5e-4 ? 0 : v * q.k)}${q.u.startsWith("°") ? q.u : q.u && ` ${q.u}`}`;
};
function boundCheck(b: Bound, t: Trace): Check {
  const name = signalName(b.key);
  if (b.max !== undefined && t.max > b.max) return { id: `bound.${b.key}`, state: "bad", text: tr("{0}: {1}, nejvýš smí být {2}", name, shown(b.key, t.max), shown(b.key, b.max)) };
  if (b.min !== undefined && t.min < b.min) return { id: `bound.${b.key}`, state: "bad", text: tr("{0}: {1}, nejméně smí být {2}", name, shown(b.key, t.min), shown(b.key, b.min)) };
  return { id: `bound.${b.key}`, state: "ok", text: tr("{0}: v mezích", name) };
}
export function signalName(key: string): string {
  const n = /^N(\d+)$/.exec(key);
  if (n) return tr("tah motoru {0}", n[1]);
  const c = /^(fan|core)(\d+)$/.exec(key);
  if (c) return c[1] === "fan" ? tr("otáčky dmychadla motoru {0}", c[2]) : tr("otáčky jádra motoru {0}", c[2]);
  if (/^p[ABC]$/.test(key)) return tr("tlak v okruhu {0}", key[1]);
  return ({
    Me: tr("závěsový moment výškovky"), Ma: tr("závěsový moment křidélek"), Mr: tr("závěsový moment směrovky"), Fe: tr("síla na kniplu"), Fa: tr("síla na volantu"), Fr: tr("síla na pedálech"),
    ec: tr("povel výškovky"), ac: tr("povel křidélek"), rc: tr("povel směrovky"),
    h: tr("výška letu"), agl: tr("výška nad zemí"), V: tr("rychlost vůči vzduchu"), cas: tr("údaj rychloměru (CAS)"), mach: tr("Machovo číslo"), gs: tr("rychlost nad zemí"), vz: tr("svislá rychlost"),
    alpha: tr("úhel náběhu"), beta: tr("vybočení"), phi: tr("náklon"), theta: tr("podélný sklon"), psi: tr("kurz"), gamma: tr("sklon dráhy"), track: tr("směr dráhy"),
    p: tr("rychlost klonění"), q: tr("rychlost klopení"), r: tr("rychlost zatáčení"), nx: tr("násobek vpřed"), ny: tr("násobek do strany"), nz: tr("násobek svisle"), CL: tr("součinitel vztlaku"), CD: tr("součinitel odporu"),
    thrust: tr("tah motorů"), fuel: tr("palivo"), flow: tr("spotřeba paliva"), mass: tr("hmotnost"), leg: tr("stlačení podvozku"), north: tr("ujeto na sever"), east: tr("ujeto na východ"), lat: tr("zeměpisná šířka"), lon: tr("zeměpisná délka"),
    e: tr("výškovka"), a: tr("křidélka"), rud: tr("směrovka"), f: tr("klapky"), s: tr("rušiče"), thr: tr("plyn"), brk: tr("brzdy"),
  } as Record<string, string>)[key] ?? key;
}
export const soundAt = (h: number, dT: number): number => isa(h, dT).a;
