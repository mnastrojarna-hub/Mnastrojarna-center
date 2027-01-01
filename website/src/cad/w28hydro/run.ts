/** Vlna 28, LT28-02 – příkaz hydrauliky v čase od zadání po závěr a graf; totéž volá konzole, CLI i okno. */
import { cadLocale, tr } from "../i18n";
import { motionChart, stepChart, thin } from "../w28pneu/chart";
import { judge } from "../w28pneu/text";
import { chartSvg } from "../w28potrubi/chart";
import type { Verdict } from "../w28potrubi/text";
import { solveAcc, type AccIn, type AccOut } from "./accu";
import { solveRam, type RamJob, type RamResult } from "./cylinder";
import type { HydroCmd } from "./parse";
import { solveServo, type ServoJob, type ServoResult } from "./servo";
import { solveHydSteps, type HydSequence, type HydSteps } from "./steps";
import { solveSurge, type SurgeIn, type SurgeOut } from "./surge";
import { accKv, accLines, gauge, hydStepKv, hydStepLines, ramKv, ramLines, servoKv, servoLines, surgeKv, surgeLines } from "./text";

type Size = { width?: number; height?: number };
export type HydroDone = {
  kv: string;
  lines: string[];
  verdict: Verdict;
  chart?: (o?: Size) => string;
  ram?: { r: RamResult; j: RamJob };
  servo?: { r: ServoResult; j: ServoJob };
  acc?: { r: AccOut; q: AccIn };
  surge?: { r: SurgeOut; c: SurgeIn };
  steps?: { r: HydSequence; j: HydSteps };
};
const BLUE = "#1d4ed8";
const sec = (v: number): string => `${v.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} s`;
function accChart(r: AccOut, q: AccIn, o: Size): string {
  return chartSvg({
    x: `${tr("čas")} [s]`, y: `${tr("přetlak")} [bar]`, zero: true, ...o, series: [{ color: BLUE, pts: thin(r.samples, (s) => s.t).map((s) => [s.t, gauge(s.p)]) }],
    ...(r.time === undefined ? {} : { mark: { x: r.time, y: q.to / 1e5, text: sec(r.time) } }),
  });
}
function surgeChart(r: SurgeOut, c: SurgeIn, o: Size): string {
  return chartSvg({
    x: `${tr("čas")} [ms]`, y: `${tr("tlak u ventilu")} [bar]`, zero: true, ...o, series: [{ color: BLUE, pts: r.samples.map((s) => [1000 * s.t, s.p / 1e5]) }],
    ...(c.limit === undefined ? {} : { line: { y: c.limit / 1e5, text: tr("dovoleno") } }),
  });
}
export function runHydro(c: HydroCmd): HydroDone {
  if (c.k === "cylinder") {
    const r = solveRam(c.job);
    return { kv: ramKv(r, c.job), lines: ramLines(r, c.job), verdict: judge(r.checks, r.doubts), chart: (o) => motionChart(r.runs, { ...o, supply: tr("čerpadlo") }), ram: { r, j: c.job } };
  }
  if (c.k === "servo") {
    const j = c.job;
    const r = solveServo(j);
    const way = j.to > j.from ? "out" : "in";
    // kreslí se do trojnásobku dojezdu, ať je vidět pohyb i klid
    const samples = r.time === undefined ? r.samples : r.samples.filter((s) => s.t <= 2.2 * r.time! + 0.05);
    const at = r.time === undefined ? j.to : samples.find((s) => s.t >= r.time!)!.x;
    return { kv: servoKv(r, j), lines: servoLines(r, j), verdict: judge(r.checks, r.doubts), chart: (o) => motionChart([{ way, done: r.time !== undefined, time: r.time, x: at, samples, to: j.to }], { ...o, supply: tr("čerpadlo") }), servo: { r, j } };
  }
  if (c.k === "acc") {
    const r = solveAcc(c.in);
    return { kv: accKv(r, c.in), lines: accLines(r, c.in), verdict: judge(r.checks, r.doubts), ...(r.samples.length ? { chart: (o?: Size) => accChart(r, c.in, o ?? {}) } : {}), acc: { r, q: c.in } };
  }
  if (c.k === "surge") {
    const r = solveSurge(c.in);
    return { kv: surgeKv(r, c.in), lines: surgeLines(r, c.in), verdict: judge(r.checks, r.doubts), chart: (o) => surgeChart(r, c.in, o ?? {}), surge: { r, c: c.in } };
  }
  const r = solveHydSteps(c.job);
  return { kv: hydStepKv(r, c.job), lines: hydStepLines(r, c.job), verdict: judge(r.checks), chart: (o) => stepChart(r, c.job, o), steps: { r, j: c.job } };
}
