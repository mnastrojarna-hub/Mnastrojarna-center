/** Vlna 28, LT28-03 a PN28-05 – výsledek pneumatiky: závěr, řádek pro stroj s jednotkami, předpoklady a meze. Stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { bar, n3, verdictOf, type Verdict } from "../w28potrubi/text";
import { anr as toAnr } from "./sim";
import { DM3SBAR, PATM, toQn } from "./air";
import { cylLimits, ms, wayText, type CylJob, type CylResult, type Run } from "./cylinder";
import { designLimits, type DesignIn, type DesignOut } from "./design";
import { stepLimits, stepText, type Sequence, type Step, type StepJob, type StepResult } from "./steps";
import type { TankIn, TankResult } from "./tank";

/** litry při 20 °C a 1 bar */
export const litres = (v: number): string => `${n3(v * 1000)} l`;
const cs = (C: number): string => `${n3(C / DM3SBAR)} dm³/(s·bar)`;
export const mm = (v: number): string => `${n3(v * 1000)} mm`;
/** závěr; mimo ověřený rozsah se „vyhovuje“ říká jen s výhradou */
export const judge = (checks: readonly Check[], doubts: readonly string[] = []): Verdict =>
  verdictOf(doubts.length ? [...checks, { state: "warn", text: tr("mimo ověřený rozsah je výsledek jen orientační: {0}", doubts.join(", ")) }] : checks);
export const trust = (doubts: readonly string[]): [string, string][] => [["reliable", doubts.length ? "no" : "yes"], ["doubts", String(doubts.length)]];
export const states = (c: readonly Check[]): string => c.map((x) => `${x.id}:${x.state}`).join(",");

/* ───────── válec ───────── */
export function cylKv(r: CylResult, j: CylJob): string {
  const c = r.c;
  const one = (q: Run): [string, string | undefined][] => [
    [`${q.way}.done`, q.done ? "yes" : "no"],
    [`${q.way}.time`, num(q.time, 4, "s")],
    [`${q.way}.time.min`, num(q.range?.[0], 4, "s")],
    [`${q.way}.time.max`, num(q.range?.[1], 4, "s")],
    [`${q.way}.start`, num(q.start, 4, "s")],
    [`${q.way}.x`, num(q.x * 1000, 3, "mm")],
    [`${q.way}.v.max`, num(q.vmax, 4, "m/s")],
    [`${q.way}.v.mean`, num(q.vmean, 4, "m/s")],
    [`${q.way}.v.impact`, num(q.impact, 4, "m/s")],
    [`${q.way}.energy`, num(q.energy, 3, "J")],
    [`${q.way}.p.peak`, num(q.peak / 1e5, 3, "bar")],
    [`${q.way}.air`, num(toAnr(q.air) * 1000, 4, "l")],
  ];
  return kv([
    ["piston", num(c.D * 1000, 3, "mm")],
    ["rod", num(c.d * 1000, 3, "mm")],
    ["stroke", num(c.stroke * 1000, 3, "mm")],
    ["p", num(j.s.p / 1e5, 3, "bar")],
    ["valve.C", num(c.valve.C / DM3SBAR, 4, "dm3/s/bar")],
    ["valve.b", num(c.valve.b, 3)],
    ...r.runs.flatMap(one),
    ["stop", num(r.runs[0].stop && r.runs[0].stop.at * 1000, 2, "mm")],
    ["cushion.C.out", num(c.cushion && c.cushion.out / DM3SBAR, 4, "dm3/s/bar")],
    ["cushion.C.in", num(c.cushion && c.cushion.in / DM3SBAR, 4, "dm3/s/bar")],
    ["air", num(r.air * 1000, 4, "l")],
    ["air.flow", num(r.flow === undefined ? undefined : r.flow * 60_000, 3, "l/min")],
    ["mass.balance", num(Math.max(...r.runs.map((q) => q.leak)), 9)],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
    ["checks", states(r.checks)],
  ]);
}
/** řádky tabulky: veličina a hodnota pro každý zdvih */
export function cylRows(r: CylResult): string[][] {
  const row = (l: string, f: (q: Run) => string | undefined): string[] => [l, ...r.runs.map((q) => f(q) ?? "–")];
  return [
    row(tr("Doba od povelu"), (q) => (q.time === undefined ? undefined : ms(q.time))),
    row(tr("Rozptyl doby"), (q) => q.range && `${n3(q.range[0])}–${ms(q.range[1])}`),
    row(tr("Rozjezd za"), (q) => (q.start === undefined ? undefined : ms(q.start))),
    row(tr("Největší rychlost"), (q) => `${n3(q.vmax)} m/s`),
    row(tr("Dopad na doraz"), (q) => (q.impact === undefined ? undefined : `${n3(q.impact)} m/s, ${n3(q.energy!)} J`)),
    row(tr("Tlak v brzdicí komoře"), (q) => bar(q.peak)),
    row(tr("Vzduch ze zdroje"), (q) => litres(toAnr(q.air))),
  ];
}
export function cylLines(r: CylResult, j: CylJob): string[] {
  const c = r.c;
  const out = [judge(r.checks, r.doubts).text];
  out.push(tr("Pneumatický válec {0}/{1} mm, zdvih {2}, tlak {3}, rozvodič C {4} (Qn {5} l/min), b {6}", n3(c.D * 1000), n3(c.d * 1000), mm(c.stroke), bar(j.s.p), cs(c.valve.C), n3(toQn(c.valve) * 60_000), n3(c.valve.b)));
  const rows = cylRows(r);
  r.runs.forEach((q, i) => out.push(`  ${wayText(q.way)}: ${rows.filter((x) => x[i + 1] !== "–").map((x) => `${x[0].toLowerCase()} ${x[i + 1]}`).join("; ")}`));
  out.push(airText(r.air, r.runs.length > 1, r.flow));
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(cylLimits());
  return out;
}
export const airText = (air: number, both: boolean, flow?: number): string => (both ? tr("Spotřeba {0} vzduchu na dvojzdvih", litres(air)) : tr("Spotřeba {0} vzduchu na zdvih", litres(air))) + (flow === undefined ? "" : `, ${tr("{0} l/min", n3(flow * 60_000))}`) + ` (${tr("při 20 °C a 1 bar")})`;

/* ───────── nádoba ───────── */
export function tankKv(r: TankResult, q: TankIn): string {
  return kv([
    ["volume", num(q.V * 1000, 4, "l")],
    ["way", q.fill ? "fill" : "empty"],
    ["p", num(q.p / 1e5, 3, "bar")],
    ["p.to", num((r.to - PATM) / 1e5, 3, "bar")],
    ["C", num(q.o.C / DM3SBAR, 4, "dm3/s/bar")],
    ["b", num(q.o.b, 3)],
    ["time", num(r.time, 4, "s")],
    ["time.min", num(r.range[0], 4, "s")],
    ["time.max", num(r.range[1], 4, "s")],
    ["flow.max", num(toAnr(r.flow) * 60_000, 2, "l/min")],
    ["air", num(r.air * 1000, 3, "l")],
    ["T.end", num(r.t2 - 273.15, 1, "C")],
    ["mass.balance", num(r.leak, 9)],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
  ]);
}
export const tankRows = (r: TankResult): string[][] => [
  [tr("Čas"), ms(r.time!)],
  [tr("Rozptyl doby"), `${n3(r.range[0])}–${ms(r.range[1])}`],
  [tr("Největší průtok"), tr("{0} l/min", n3(toAnr(r.flow) * 60_000))],
  [tr("Vzduch"), litres(r.air)],
  [tr("Teplota vzduchu na konci"), `${Math.round(r.t2 - 273.15)} °C`],
];
export const tankLimits = (): string => tr("Meze výpočtu: ideální plyn, průtok podle ISO 6358, stěna má 20 °C. Rozptyl zahrnuje výměnu tepla se stěnou a vodivost ±10 %. Ověřeno proti vzorcům a zveřejněnému měření dvou nádob.");
export function tankNotes(q: TankIn, guess?: boolean): string[] {
  return [
    ...(q.to === undefined ? [tr("cílový tlak nezadaný, počítá se do 95 % rozdílu tlaku ({0})", bar(q.fill ? (q.from ?? 0) + 0.95 * (q.p - (q.from ?? 0)) : 0.05 * q.p))] : []),
    ...(guess ? [tr("výtokový součinitel trysky nezadaný, počítá se 0,8 (ostrá hrana 0,6–0,85, zaoblená až 0,97)")] : []),
  ];
}
export function tankLines(r: TankResult, q: TankIn, guess?: boolean): string[] {
  const out = [judge(r.checks, r.doubts).text];
  out.push((q.fill ? tr("Plnění nádoby {0} na {1} ze zdroje {2}", litres(q.V), bar(r.to - PATM), bar(q.p)) : tr("Vyprázdnění nádoby {0} z {1} na {2}", litres(q.V), bar(q.p), bar(r.to - PATM))) + `, ${tr("průchod C {0}, b {1}", cs(q.o.C), n3(q.o.b))}`);
  for (const [a, b] of tankRows(r)) out.push(`  ${a}: ${b}`);
  for (const n of tankNotes(q, guess)) out.push(`  ℹ ${n}`);
  out.push(tankLimits());
  return out;
}

/* ───────── návrh ───────── */
const norm = (r: DesignOut): string => (r.norm === "iso6432" ? "ISO 6432" : "ISO 15552");
export function designKv(r: DesignOut, q: DesignIn): string {
  const doubts = r.run?.doubts ?? [];
  const t = r.run && Math.max(...r.run.runs.map((x) => x.time ?? Infinity));
  return kv([
    ["piston", num(r.D * 1000, 1, "mm")],
    ["rod", num(r.d * 1000, 1, "mm")],
    ["norm", norm(r).replace(" ", "")],
    ["stroke", num(q.stroke * 1000, 3, "mm")],
    ["force.out", num(r.force.out, 1, "N")],
    ["force.in", num(r.force.in, 1, "N")],
    ["use.out", num(100 * r.use.out, 1, "%")],
    ["use.in", num(100 * r.use.in, 1, "%")],
    ["buckling.limit", num(r.buckling.limit, 0, "N")],
    ["buckling.safety", num(r.buckling.safety, 2)],
    ["valve.C.min", num(r.cMin && r.cMin / DM3SBAR, 3, "dm3/s/bar")],
    ["valve.C", num(r.valve && r.valve.C / DM3SBAR, 3, "dm3/s/bar")],
    ["valve.Qn", num(r.valve && toQn(r.valve) * 60_000, 0, "l/min")],
    ["throttle.out.C", num(r.throttle && r.throttle.out / DM3SBAR, 3, "dm3/s/bar")],
    ["throttle.in.C", num(r.throttle && r.throttle.in / DM3SBAR, 3, "dm3/s/bar")],
    ["time", num(t, 4, "s")],
    ["v.impact", num(r.run && Math.max(...r.run.runs.map((x) => x.impact ?? 0)), 3, "m/s")],
    ["energy", num(r.run && Math.max(...r.run.runs.map((x) => x.energy ?? 0)), 3, "J")],
    ["cushion.length", r.cushion === undefined ? undefined : Number.isFinite(r.cushion) ? num(r.cushion * 1000, 1, "mm") : "none"],
    ["air", num(r.air && r.air * 1000, 3, "l")],
    ["air.flow", num(r.run?.flow && r.run.flow * 60_000, 2, "l/min")],
    ...trust(doubts),
    ["verdict", judge(r.checks, doubts).state],
    ["checks", states(r.checks)],
  ]);
}
export function designRows(r: DesignOut, q: DesignIn): string[][] {
  const pct = (v: number) => `${n3(100 * v)} %`;
  const rows: (string[] | false | undefined)[] = [
    [tr("Válec"), `${norm(r)}, ⌀${n3(r.D * 1000)}/${n3(r.d * 1000)}, ${tr("zdvih {0}", mm(q.stroke))}`],
    [tr("Síla vysouvání / zasouvání"), `${n3(r.force.out)} / ${n3(r.force.in)} N`],
    [tr("Využití vysouvání / zasouvání"), `${pct(r.use.out)} / ${pct(r.use.in)}`],
    [tr("Bezpečnost proti vzpěru"), n3(r.buckling.safety)],
    r.valve && [tr("Rozvodič 5/2"), `C ≥ ${cs(r.valve.C)} (Qn ${n3(toQn(r.valve) * 60_000)} l/min)`],
    r.throttle && [tr("Škrcení vysouvání / zasouvání"), `C ${n3(r.throttle.out / DM3SBAR)} / ${cs(r.throttle.in)}`],
    r.cushion !== undefined && [tr("Potřebné tlumení"), Number.isFinite(r.cushion) ? mm(r.cushion) : tr("vnější tlumič")],
    r.run && [tr("Dopad bez tlumení"), `${n3(Math.max(...r.run.runs.map((x) => x.impact ?? 0)))} m/s, ${n3(Math.max(...r.run.runs.map((x) => x.energy ?? 0)))} J`],
  ];
  return rows.filter((x): x is string[] => !!x);
}
export function designLines(r: DesignOut, q: DesignIn): string[] {
  const out = [judge(r.checks, r.run?.doubts).text];
  out.push(tr("Návrh pro sílu {0} N, zdvih {1}, tlak {2}", n3(q.f), mm(q.stroke), bar(q.p)) + (q.time === undefined ? "" : `, ${tr("čas {0}", ms(q.time))}`));
  for (const [a, b] of designRows(r, q)) out.push(`  ${a}: ${b}`);
  if (r.run) {
    const [lo, hi] = [Math.min(...r.run.runs.map((x) => x.range?.[0] ?? Infinity)), Math.max(...r.run.runs.map((x) => x.range?.[1] ?? 0))];
    out.push(tr("Bez doladění šroubem na stroji vyjde zdvih mezi {0} a {1}", ms(lo), ms(hi)));
    out.push(airText(r.air!, true, r.run.flow));
  }
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(designLimits());
  return out;
}

/* ───────── kroky ───────── */
export function stepKv(r: StepResult, j: StepJob): string {
  return kv([
    ["steps", r.rows.length],
    ["done", r.done ? "yes" : "no"],
    ["cycle", num(r.done ? r.time : undefined, 4, "s")],
    ["sequence", j.steps.map(stepText).join(",")],
    ["t.start", r.rows.map((x) => num(x.from, 4)).join(",") + "s"],
    ["t.end", r.rows.map((x) => num(x.to, 4) ?? "?").join(",") + "s"],
    ["p.low", num(r.low / 1e5, 3, "bar")],
    ["air", num(r.air * 1000, 4, "l")],
    ["mass.balance", num(r.leak, 9)],
    ["verdict", judge(r.checks).state],
  ]);
}
export const stepRows = (r: Sequence, j: { steps: readonly Step[] }): string[][] => r.rows.map((x, i) => [`${i + 1}. ${stepText(j.steps[i])}`, ms(x.from), x.to === undefined ? "–" : ms(x.to), x.to === undefined ? "–" : ms(x.to - x.from)]);
export function stepLines(r: StepResult, j: StepJob): string[] {
  const out = [judge(r.checks).text];
  if (r.done) out.push(tr("Cyklus {0} trvá {1}", j.steps.map(stepText).join(" "), ms(r.time)));
  for (const x of stepRows(r, j)) out.push(`  ${tr("krok {0}: začátek {1}, konec {2}, trvá {3}", ...(x as [string, string, string, string]))}`);
  out.push(tr("Spotřeba {0} vzduchu na cyklus (při 20 °C a 1 bar), nejnižší tlak zdroje {1}", litres(r.air), bar(r.low)));
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(stepLimits());
  return out;
}
