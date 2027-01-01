/** Vlna 28, LT28-02 – výsledek hydrauliky v čase: závěr, řádek pro stroj s jednotkami, předpoklady a meze. Stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { tr } from "../i18n";
import { PATM } from "../w28pneu/air";
import { ms, wayText } from "../w28pneu/cylinder";
import { stepText } from "../w28pneu/steps";
import { judge, litres, mm, states, stepRows, trust } from "../w28pneu/text";
import { bar, lpm, n3, watt } from "../w28potrubi/text";
import { accLimits, type AccIn, type AccOut } from "./accu";
import { ramLimits, type RamJob, type RamResult, type Run } from "./cylinder";
import { servoLimits, type ServoJob, type ServoResult } from "./servo";
import { heatOf, type HydRam, type Power } from "./sim";
import type { HydSequence, HydSteps } from "./steps";
import { surgeLimits, type SurgeIn, type SurgeOut } from "./surge";

const kj = (v: number): string => (Math.abs(v) >= 1000 ? `${n3(v / 1000)} kJ` : `${n3(v)} J`);
const body = (c: HydRam, s: Power): [string, string | undefined][] => [
  ["piston", num(c.D * 1000, 3, "mm")],
  ["rod", num(c.d * 1000, 3, "mm")],
  ["stroke", num(c.stroke * 1000, 3, "mm")],
  ["p", num(s.p / 1e5, 3, "bar")],
  ["pump", num(s.q * 60_000, 3, "l/min")],
];
const supplyText = (s: Power): string => `${s.comp ? tr("čerpadlo {0} s regulací na {1}", lpm(s.q), bar(s.p)) : tr("čerpadlo {0}, přepouštěcí ventil {1}", lpm(s.q), bar(s.p))}${s.acc ? `, ${tr("akumulátor {0}", litres(s.acc.V))}` : ""}`;

/* ───────── válec ───────── */
export function ramKv(r: RamResult, j: RamJob): string {
  const one = (q: Run): [string, string | undefined][] => [
    [`${q.way}.done`, q.done ? "yes" : "no"],
    [`${q.way}.time`, num(q.time, 4, "s")],
    [`${q.way}.time.min`, num(q.range?.[0], 4, "s")],
    [`${q.way}.time.max`, num(q.range?.[1], 4, "s")],
    [`${q.way}.x`, num(q.x * 1000, 3, "mm")],
    [`${q.way}.v.max`, num(q.vmax, 4, "m/s")],
    [`${q.way}.v.mean`, num(q.vmean, 4, "m/s")],
    [`${q.way}.v.impact`, num(q.impact, 4, "m/s")],
    [`${q.way}.energy`, num(q.hit, 3, "J")],
    [`${q.way}.p.peak`, num(q.peak / 1e5, 2, "bar")],
    [`${q.way}.p.supply.min`, num(q.low / 1e5, 2, "bar")],
    [`${q.way}.shaft`, num(q.energy.shaft, 1, "J")],
    [`${q.way}.heat`, num(heatOf(q.energy), 1, "J")],
  ];
  return kv([
    ...body(r.c, j.s),
    ...r.runs.flatMap(one),
    ["stop", num(r.runs[0].stop && r.runs[0].stop.at * 1000, 2, "mm")],
    ["cushion.out", num(r.c.cushion && r.c.cushion.out * 6e4 * Math.sqrt(1e7), 3, "l/min/100bar")],
    ["cushion.in", num(r.c.cushion && r.c.cushion.in * 6e4 * Math.sqrt(1e7), 3, "l/min/100bar")],
    ["shaft", num(r.energy.shaft, 1, "J")],
    ["work", num(r.energy.work, 1, "J")],
    ["heat", num(r.energy.heat, 1, "J")],
    ["shaft.mean", num(r.mean?.shaft, 1, "W")],
    ["heat.mean", num(r.mean?.heat, 1, "W")],
    ["f0", num(r.f0, 2, "Hz")],
    ["oil.balance", num(Math.max(...r.runs.map((q) => q.leakOil)), 9)],
    ["energy.balance", num(Math.max(...r.runs.map((q) => q.leakEnergy)), 6)],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
    ["checks", states(r.checks)],
  ]);
}
export function ramRows(r: RamResult): string[][] {
  const row = (l: string, f: (q: Run) => string | undefined): string[] => [l, ...r.runs.map((q) => f(q) ?? "–")];
  return [
    row(tr("Doba od povelu"), (q) => (q.time === undefined ? undefined : ms(q.time))),
    row(tr("Rozptyl doby"), (q) => q.range && `${n3(q.range[0])}–${ms(q.range[1])}`),
    row(tr("Největší rychlost"), (q) => `${n3(q.vmax)} m/s`),
    row(tr("Dopad na doraz"), (q) => (q.impact === undefined ? undefined : `${n3(q.impact)} m/s, ${n3(q.hit!)} J`)),
    row(tr("Největší tlak ve válci"), (q) => bar(q.peak)),
    row(tr("Nejnižší tlak čerpadla"), (q) => bar(Math.max(0, q.low))),
    row(tr("Příkon čerpadla za zdvih"), (q) => kj(q.energy.shaft)),
    row(tr("Z toho teplo"), (q) => kj(heatOf(q.energy))),
  ];
}
/** kam energie odešla: největší ztráty první */
export function lossText(r: RamResult): string {
  const all = ([["pump", tr("čerpadlo")], ["relief", tr("přepouštěcí ventil")], ["valve", tr("rozvaděč")], ["choke", tr("škrcení a tlumení")], ["line", tr("vedení")], ["leak", tr("netěsnost")], ["friction", tr("tření a doraz")]] as const)
    .map(([k, name]) => [name, r.runs.reduce((a, q) => a + q.energy[k], 0)] as const)
    .filter((x) => x[1] > 0.02 * r.energy.heat)
    .sort((a, b) => b[1] - a[1]);
  return tr("Teplo {0}: {1}", kj(r.energy.heat), all.map(([n, v]) => `${n} ${kj(v)}`).join(", "));
}
export const ramFacts = (r: RamResult): string[] => [
  lossText(r),
  ...(r.mean ? [tr("Střední příkon čerpadla {0}, do oleje jde {1} tepla – na tolik dimenzujte chladič", watt(r.mean.shaft), watt(r.mean.heat))] : []),
  tr("Vlastní frekvence válce na oleji uprostřed zdvihu {0} Hz", n3(r.f0)),
];
export function ramLines(r: RamResult, j: RamJob): string[] {
  const out = [judge(r.checks, r.doubts).text];
  out.push(tr("Hydraulický válec {0}/{1} mm, zdvih {2}, {3}", n3(r.c.D * 1000), n3(r.c.d * 1000), mm(r.c.stroke), supplyText(j.s)));
  const rows = ramRows(r);
  r.runs.forEach((q, i) => out.push(`  ${wayText(q.way)}: ${rows.filter((x) => x[i + 1] !== "–").map((x) => `${x[0].toLowerCase()} ${x[i + 1]}`).join("; ")}`));
  out.push(...ramFacts(r));
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(ramLimits());
  return out;
}

/* ───────── servo ───────── */
export function servoKv(r: ServoResult, j: ServoJob): string {
  return kv([
    ...body(j.c, j.s),
    ["from", num(j.from * 1000, 3, "mm")],
    ["to", num(j.to * 1000, 3, "mm")],
    ["gain", num(j.gain, 3, "/s")],
    ["time", num(r.time, 4, "s")],
    ["time.min", num(r.range?.[0], 4, "s")],
    ["time.max", num(r.range?.[1], 4, "s")],
    ["band", num(r.band * 1000, 4, "mm")],
    ["overshoot", num(r.over * 1000, 4, "mm")],
    ["error", num(r.error * 1000, 4, "mm")],
    ["stable", r.sway ? "no" : "yes"],
    ["v.max", num(r.vmax, 4, "m/s")],
    ["p.peak", num(r.peak / 1e5, 2, "bar")],
    ["f0", num(r.f0, 2, "Hz")],
    ["gain.max", num(r.gainMax, 2, "/s")],
    ["shaft", num(r.energy.shaft, 1, "J")],
    ["heat", num(heatOf(r.energy), 1, "J")],
    ["oil.balance", num(r.leakOil, 9)],
    ["energy.balance", num(r.leakEnergy, 6)],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
    ["checks", states(r.checks)],
  ]);
}
export const servoRows = (r: ServoResult): string[][] => [
  [tr("Dojezd do tolerance"), r.time === undefined ? "–" : ms(r.time)],
  ...(r.range ? [[tr("Rozptyl doby"), `${n3(r.range[0])}–${ms(r.range[1])}`]] : []),
  [tr("Přejezd"), mm(r.over)],
  [tr("Odchylka na konci"), mm(Math.abs(r.error))],
  [tr("Největší rychlost"), `${n3(r.vmax)} m/s`],
  [tr("Největší tlak ve válci"), bar(r.peak)],
  [tr("Vlastní frekvence válce na oleji"), `${n3(r.f0)} Hz`],
  [tr("Obvyklá mez zesílení"), `${n3(r.gainMax)} 1/s`],
];
export function servoLines(r: ServoResult, j: ServoJob): string[] {
  const out = [judge(r.checks, r.doubts).text];
  out.push(tr("Servo válec {0}/{1} mm z {2} na {3}, zesílení {4} 1/s, {5}", n3(j.c.D * 1000), n3(j.c.d * 1000), mm(j.from), mm(j.to), n3(j.gain), supplyText(j.s)));
  for (const [a, b] of servoRows(r)) out.push(`  ${a}: ${b}`);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(servoLimits());
  return out;
}

/* ───────── akumulátor ───────── */
export function accKv(r: AccOut, q: AccIn): string {
  return kv([
    ["volume", num(q.V * 1000, 4, "l")],
    ["p0", num(q.p0 / 1e5, 3, "bar")],
    ["p.from", num(q.from / 1e5, 3, "bar")],
    ["p.to", num(q.to / 1e5, 3, "bar")],
    ["n", num(r.n, 2)],
    ["oil", num(r.volume * 1000, 4, "l")],
    ["oil.adiabatic", num(r.range[0] * 1000, 4, "l")],
    ["oil.isothermal", num(r.range[1] * 1000, 4, "l")],
    ["time", num(r.time, 4, "s")],
    ["time.min", num(r.span?.[0], 4, "s")],
    ["time.max", num(r.span?.[1], 4, "s")],
    ["flow.max", num(r.flow === undefined ? undefined : r.flow * 60_000, 2, "l/min")],
    ["size.min", num(r.size === undefined ? undefined : r.size * 1000, 3, "l")],
    ["T.end", num(r.t2, 1, "C")],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
    ["checks", states(r.checks)],
  ]);
}
export const accRows = (r: AccOut): string[][] => [
  [tr("Vydaný olej"), litres(r.volume)],
  [tr("Rychle až pomalu"), `${n3(r.range[0] * 1000)}–${litres(r.range[1])}`],
  ...(r.time === undefined ? [] : [[tr("Čas"), ms(r.time)], [tr("Rozptyl doby"), `${n3(r.span![0])}–${ms(r.span![1])}`], [tr("Největší průtok"), lpm(r.flow!)]]),
  ...(r.size === undefined ? [] : [[tr("Nejmenší akumulátor pro zadaný objem"), litres(r.size)]]),
  [tr("Teplota dusíku na konci"), `${Math.round(r.t2)} °C`],
];
export function accLines(r: AccOut, q: AccIn): string[] {
  const out = [judge(r.checks, r.doubts).text];
  out.push(tr("Akumulátor {0}, plnicí tlak {1}, z {2} na {3}", litres(q.V), bar(q.p0), bar(q.from), bar(q.to)));
  for (const [a, b] of accRows(r)) out.push(`  ${a}: ${b}`);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(accLimits());
  return out;
}

/* ───────── ráz ───────── */
export function surgeKv(r: SurgeOut, c: SurgeIn): string {
  return kv([
    ["d", num(c.tube.d * 1000, 3, "mm")],
    ["l", num(c.tube.l, 3, "m")],
    ["q", num(c.q * 60_000, 3, "l/min")],
    ["v", num(r.v, 4, "m/s")],
    ["a", num(r.a, 1, "m/s")],
    ["modulus", num(r.K / 1e6, 1, "MPa")],
    ["close", num(c.close * 1000, 3, "ms")],
    ["echo", num(r.echo * 1000, 3, "ms")],
    ["shock", num(r.shock / 1e5, 3, "bar")],
    ["p.max", num(r.peak / 1e5, 3, "bar")],
    ["p.min", num(r.dip / 1e5, 3, "bar")],
    ["close.safe", r.safe === null ? "none" : num(r.safe === undefined ? undefined : r.safe * 1000, 3, "ms")],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
  ]);
}
export const surgeRows = (r: SurgeOut): string[][] => [
  [tr("Největší tlak"), bar(r.peak)],
  [tr("Nejmenší tlak"), bar(r.dip)],
  [tr("Plný ráz podle Žukovského"), bar(r.shock)],
  [tr("Rychlost oleje"), `${n3(r.v)} m/s`],
  [tr("Rychlost tlakové vlny"), `${Math.round(r.a)} m/s`],
  [tr("Návrat vlny"), `${n3(r.echo * 1000)} ms`],
  ...(r.safe === undefined ? [] : [[tr("Nejkratší bezpečné zavření"), r.safe === null ? "–" : `${n3(r.safe * 1000)} ms`]]),
];
export function surgeLines(r: SurgeOut, c: SurgeIn): string[] {
  const out = [judge(r.checks, r.doubts).text];
  out.push(tr("Tlakový ráz v potrubí ⌀{0} mm délky {1} m, průtok {2}, tlak {3}", n3(c.tube.d * 1000), n3(c.tube.l), lpm(c.q), bar(c.p)) + (c.close ? `, ${tr("ventil zavře za {0} ms", n3(c.close * 1000))}` : `, ${tr("ventil zavře náhle")}`));
  for (const [a, b] of surgeRows(r)) out.push(`  ${a}: ${b}`);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(surgeLimits());
  return out;
}

/* ───────── kroky ───────── */
export function hydStepKv(r: HydSequence, j: HydSteps): string {
  return kv([
    ["steps", r.rows.length],
    ["done", r.done ? "yes" : "no"],
    ["p", num(j.s.p / 1e5, 2, "bar")],
    ["cycle", num(r.done ? r.time : undefined, 4, "s")],
    ["sequence", j.steps.map(stepText).join(",")],
    ["t.start", r.rows.map((x) => num(x.from, 4)).join(",") + "s"],
    ["t.end", r.rows.map((x) => num(x.to, 4) ?? "?").join(",") + "s"],
    ["p.low", num(r.low / 1e5, 3, "bar")],
    ["shaft", num(r.shaft, 1, "J")],
    ["oil.balance", num(r.leakOil, 9)],
    ["verdict", judge(r.checks).state],
  ]);
}
export const hydStepLimits = (): string => tr("Meze výpočtu: krok začíná povelem hned po dojezdu předchozího (koncový snímač bez zpoždění), prodlevu řízení zadejte slovem prodleva. Čas má zhruba stejnou nejistotu jako jednotlivý válec.");
export const hydStepFacts = (r: HydSequence, j: HydSteps): string[] => [
  ...(r.done ? [tr("Cyklus {0} trvá {1}", j.steps.map(stepText).join(" "), ms(r.time))] : []),
  tr("Čerpadlo vezme {0} na cyklus, nejnižší tlak rozvodu {1}", kj(r.shaft), bar(Math.max(0, r.low))),
];
export function hydStepLines(r: HydSequence, j: HydSteps): string[] {
  const out = [judge(r.checks).text];
  const [first, ...rest] = hydStepFacts(r, j);
  out.push(first);
  for (const x of stepRows(r, j)) out.push(`  ${tr("krok {0}: začátek {1}, konec {2}, trvá {3}", ...(x as [string, string, string, string]))}`);
  out.push(...rest);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(hydStepLimits());
  return out;
}
/** průběhy do grafu: přetlak v bar */
export const gauge = (p: number): number => (p - PATM) / 1e5;
