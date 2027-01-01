/** Vlna 28, LT28-09 – výsledek letu: závěr, řádek pro stroj s jednotkami, tabulky, předpoklady a meze. Stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { tr } from "../i18n";
import { trust } from "../w28pneu/text";
import { n3, verdictOf, type Verdict } from "../w28potrubi/text";
import type { Event } from "./job";
import { loadAt, RAD } from "./plane";
import { rigKv, rigRows } from "./rigreport";
import { modeText, shown, signalName, unitOf, type FlightResult } from "./result";

export const judgeFlight = (r: FlightResult): Verdict => verdictOf(r.doubts.length ? [...r.checks, { state: "warn", text: tr("mimo ověřený rozsah je výsledek jen orientační: {0}", r.doubts.join(", ")) }] : r.checks);
const sig = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6)));
const sec = (t: number): string => `${n3(t < 1e-3 ? 0 : t)} s`;

export function flightKv(r: FlightResult): string {
  const { job: j } = r.cmd;
  const t = r.trim;
  const deg = (v: number) => num(sig(v / RAD), 5, "deg");
  const q = loadAt(j.plane, j.want.burned ?? 0);
  const val = (key: string, v: number) => num(sig(v * unitOf(key).k), 6, unitOf(key).kv);
  return kv([
    ["case", j.phase ? (j.phase.k === "land" ? "landing" : "takeoff") : j.time ? "flight" : "trim"],
    ["plane", j.plane.name],
    ...(j.plane.from ?? []).map((s): [string, string] => [`src.${s.key}`, s.how]),
    ["mass", num(sig(q.m), 3, "kg")],
    ["fuel", num(sig(q.fuel), 3, "kg")],
    ["cog.x", num(sig(q.cog[0]), 4, "m")],
    ...(t
      ? ([
          ["h", num(sig(t.tell.h), 2, "m")], ["V", num(sig(t.V), 4, "m/s")], ["mach", num(sig(t.tell.M), 5)], ["cas", num(sig(t.tell.cas), 4, "m/s")],
          ["alpha", deg(t.alpha)], ["alpha.tol", r.spread ? deg(r.spread.alpha) : undefined], ["gamma", deg(t.gamma)], ["bank", deg(t.bank)], ["turn", num(sig(t.turn / RAD), 5, "deg/s")],
          ["elevator", deg(t.u.e)], ["elevator.tol", r.spread ? deg(r.spread.e) : undefined], ["aileron", deg(t.u.a)], ["rudder", deg(t.u.r)], ["throttle", num(sig(100 * t.u.thr), 3, "%")], ["throttle.tol", r.spread ? num(sig(100 * r.spread.thr), 2, "%") : undefined],
          ["CL", num(sig(t.CL), 5)], ["CD", num(sig(t.CD), 6)], ["nz", num(sig(t.tell.nz), 5, "g")], ["thrust", num(sig(t.tell.T / 1000), 4, "kN")], ["flow", num(sig(t.tell.flow), 5, "kg/s")],
        ] as [string, string | undefined][])
      : []),
    ...r.modes.flatMap((m, i): [string, string | undefined][] => [
      [`mode.${m.name}.re`, num(sig(m.l.re), 7, "/s")],
      [`mode.${m.name}.im`, m.period ? num(sig(m.l.im), 7, "/s") : undefined],
      [`mode.${m.name}.period`, num(m.period && sig(m.period), 4, "s")],
      [`mode.${m.name}.zeta`, num(m.zeta && sig(m.zeta), 5)],
      [`mode.${m.name}.${m.stable ? "half" : "double"}`, num(sig(m.half), 4, "s")],
      [`mode.${m.name}.period.tol`, r.spread?.modes[i].period === undefined ? undefined : num(100 * r.spread.modes[i].period!, 1, "%")],
      [`mode.${m.name}.rate.tol`, r.spread ? num(100 * r.spread.modes[i].half, 1, "%") : undefined],
    ]),
    ...(r.flight
      ? ([
          ["time", num(r.flight.end, 4, "s")],
          ...r.flight.events.flatMap((e): [string, string | undefined][] => [[`${e.what}.t`, num(e.t, 3, "s")], [`${e.what}.s`, num(e.s, 2, "m")], [`${e.what}.cas`, num(e.V, 3, "m/s")]]),
          ["touch.sink", num(r.sink, 3, "m/s")],
          ...r.traces.flatMap((x): [string, string | undefined][] => [[`${x.key}.start`, val(x.key, x.start)], [`${x.key}.end`, val(x.key, x.end)], [`${x.key}.min`, val(x.key, x.min)], [`${x.key}.max`, val(x.key, x.max)], [`${x.key}.tmax`, num(x.tmax, 3, "s")]]),
          ["energy.miss", num(r.flight.balance.err, 9)], ["num.error", num(r.flight.error, 7)],
        ] as [string, string | undefined][])
      : []),
    ...(r.rig ? rigKv(r.cmd.job.rig!, r.rig) : []),
    ...trust(r.doubts),
    ["verdict", judgeFlight(r).state],
    ["checks", r.checks.map((c) => `${c.id}:${c.state}`).join(",")],
    ["use", "study-only"],
  ]);
}
const pm = (v: number | undefined, u: string) => (v === undefined || !(v > 0) ? "" : ` ± ${n3(Number(v.toPrecision(1)))}${u}`);
/** tabulka vyváženého letu */
export function trimRows(r: FlightResult): string[][] {
  const t = r.trim;
  if (!t) return [];
  const d = (v: number) => `${n3(Math.abs(v) < 1e-9 ? 0 : v / RAD)}°`;
  const q = loadAt(r.cmd.job.plane, r.cmd.job.want.burned ?? 0);
  const s = r.spread;
  return [
    [tr("Výška, rychlost"), `${n3(t.tell.h)} m, ${n3(t.V)} m/s (Mach ${n3(t.tell.M)}, CAS ${n3(t.tell.cas)} m/s)`],
    [tr("Hmotnost, těžiště"), `${n3(q.m / 1000)} t, ${n3(q.cog[0])} m ${tr("od přídě")}`],
    [tr("Úhel náběhu křídla"), `${d(t.alpha)}${pm(s ? s.alpha / RAD : undefined, "°")}`],
    [tr("Výškovka"), `${d(t.u.e)}${pm(s ? s.e / RAD : undefined, "°")}`],
    ...(t.bank || t.turn ? [[tr("Zatáčka"), tr("náklon {0}, {1}°/s, poloměr {2} km", d(t.bank), n3(t.turn / RAD), n3(t.V * Math.cos(t.gamma) / Math.abs(t.turn) / 1000))], [tr("Křidélka, směrovka"), `${d(t.u.a)}, ${d(t.u.r)}`]] : []),
    ...(Math.abs(t.gamma) > 1e-9 ? [[tr("Sklon dráhy"), `${d(t.gamma)}, ${n3(t.tell.climb)} m/s`]] : []),
    [tr("Tah, plyn"), `${n3(t.tell.T / 1000)} kN, ${n3(100 * t.u.thr)} %${pm(s ? 100 * s.thr : undefined, " %")}`],
    [tr("Vztlak ku odporu"), `${n3(t.CL / t.CD)} (CL ${n3(t.CL)}, CD ${n3(t.CD)})`],
    ...(t.tell.flow > 0 ? [[tr("Spotřeba paliva"), `${n3(3600 * t.tell.flow)} kg/h`]] : []),
  ];
}
/** u letadla z draku: odkud je který údaj */
export const SOURCE_HEAD = (): string[] => [tr("Údaj"), tr("Odkud"), tr("Podrobnosti")];
export const sourceRows = (r: FlightResult): string[][] =>
  (r.cmd.job.plane.from ?? []).map((s) => [
    { mass: tr("Hmotnost"), inertia: tr("Těžiště a setrvačnost"), fuel: tr("Palivo"), wing: tr("Křídlo"), coef: tr("Součinitele"), drag: tr("Odpor klapek a podvozku"), controls: tr("Kormidla"), engine: tr("Motory"), legs: tr("Podvozek") }[s.key],
    { model: tr("z modelu"), calc: tr("vypočteno z modelu"), given: tr("zadáno"), estimate: tr("odhad") }[s.how],
    s.text,
  ]);
export const MODE_HEAD = (): string[] => [tr("Vlastní pohyb"), tr("Perioda"), tr("Poměrný útlum"), tr("Na polovinu / dvojnásobek")];
export const modeRows = (r: FlightResult): string[][] =>
  r.modes.map((m, i) => {
    const s = r.spread?.modes[i];
    return [modeText(m.name), m.period ? `${n3(m.period)} s${pm(s?.period === undefined ? undefined : 100 * s.period, " %")}` : "–", m.zeta === undefined ? "–" : n3(m.zeta), m.half > 1e5 ? tr("stálé") : m.stable ? tr("polovina za {0}", sec(m.half)) : tr("dvojnásobek za {0}", sec(m.half))];
  });
export const TRACE_HEAD = (): string[] => [tr("Veličina"), tr("Na začátku"), tr("Na konci"), tr("Nejmenší"), tr("Největší")];
export const traceRows = (r: FlightResult): string[][] => r.traces.map((x) => [signalName(x.key), shown(x.key, x.start), shown(x.key, x.end), shown(x.key, x.min), `${shown(x.key, x.max)} (${sec(x.tmax)})`]);
const eventName = (w: Event["what"]): string => ({ rotate: tr("zvednutí přídě"), liftoff: tr("odlepení"), screen: tr("výška 15 m"), touch: tr("dosednutí"), stop: tr("zastavení"), crash: tr("náraz do země"), dry: tr("palivo došlo") })[w];
export const eventRows = (r: FlightResult): string[][] => (r.flight?.events ?? []).map((e) => [eventName(e.what), sec(e.t), `${n3(e.s)} m`, `${n3(e.V)} m/s`]);
export function flightFacts(r: FlightResult): string[] {
  const out: string[] = [];
  if (r.flight) out.push(tr("Přesnost výpočtu: hrubý a přesný běh se liší o {0} %, energie nesedí o {1} %", n3(100 * r.flight.error), n3(100 * Math.max(r.flight.balance.err, 1e-9))));
  if (r.spread) out.push(r.cmd.job.plane.aero.unsure ? tr("Rozptyl ± je z nejistoty součinitelů, kterou dodal jejich výpočet") : tr("Rozptyl ± je odhad: sklony a kormidla ±5 až 15 %, tlumení ±25 %"));
  if (r.rig && r.cmd.job.rig!.drive === "ram") out.push(tr("Válce kormidel: olej je nestlačitelný a hmotnost kormidla se zanedbává; proti úplnému výpočtu hydrauliky se rychlost válce liší do 0,5 % a doba přestavení do 2 %"));
  return out;
}
export const flightLimits = (): string =>
  tr("Vývojová a výuková simulace, není podkladem k provozu ani schválení letadla. Letadlo je tuhé, součinitele jsou zadané; odtržení proudu, přízemní účinek a okolozvuková oblast se nepočítají. Ověřeno proti učebnicovým příkladům a veřejným zkušebním případům.");
export function flightLines(r: FlightResult): string[] {
  const table = (rows: string[][]) => rows.map((q) => `  ${q[0]}: ${q.slice(1).filter((c) => c !== "–").join("; ")}`);
  const traces = r.traces.map((x) => `  ${signalName(x.key)}: ${tr("na začátku {0}, na konci {1}, nejméně {2}, nejvíc {3}", shown(x.key, x.start), shown(x.key, x.end), shown(x.key, x.min), `${shown(x.key, x.max)} (${sec(x.tmax)})`)}`);
  return [
    judgeFlight(r).text,
    `${tr("Let")}: ${r.cmd.job.plane.name}`,
    ...table(trimRows(r)),
    ...table(modeRows(r)),
    ...table(eventRows(r)),
    ...(r.rig ? table(rigRows(r.cmd.job.rig!, r.rig)) : []),
    ...traces,
    ...(r.cmd.job.plane.from ? [tr("Odkud jsou údaje o letadle:"), ...sourceRows(r).map((q) => `  ${q[0]} – ${q[1]}: ${q[2]}`)] : []),
    ...flightFacts(r),
    ...r.notes.map((n) => `  ℹ ${n}`),
    flightLimits(),
  ];
}
