/** Vlna 28, LT28-03 – příkaz pneumatiky od zadání po závěr a graf; totéž volá konzole, CLI i okno. */
import type { Verdict } from "../w28potrubi/text";
import { cylChart, stepChart, tankChart } from "./chart";
import { solveCyl, type CylJob, type CylResult } from "./cylinder";
import { design, type DesignIn, type DesignOut } from "./design";
import type { PneuCmd } from "./parse";
import { solveSteps, type StepJob, type StepResult } from "./steps";
import { runTank, type TankIn, type TankResult } from "./tank";
import { cylKv, cylLines, designKv, designLines, judge, stepKv, stepLines, tankKv, tankLines } from "./text";

type Size = { width?: number; height?: number };
export type PneuDone = {
  kv: string;
  lines: string[];
  verdict: Verdict;
  chart?: (o?: Size) => string;
  cyl?: { r: CylResult; j: CylJob };
  tank?: { r: TankResult; q: TankIn };
  plan?: { r: DesignOut; q: DesignIn };
  steps?: { r: StepResult; j: StepJob };
};
export function runPneu(c: PneuCmd): PneuDone {
  if (c.k === "cylinder") {
    const r = solveCyl(c.job);
    return { kv: cylKv(r, c.job), lines: cylLines(r, c.job), verdict: judge(r.checks, r.doubts), chart: (o) => cylChart(r, o), cyl: { r, j: c.job } };
  }
  if (c.k === "tank") {
    const r = runTank(c.in);
    return { kv: tankKv(r, c.in), lines: tankLines(r, c.in, c.guess), verdict: judge(r.checks, r.doubts), chart: (o) => tankChart(r, o), tank: { r, q: c.in } };
  }
  if (c.k === "design") {
    const r = design(c.in);
    const run = r.run;
    return { kv: designKv(r, c.in), lines: designLines(r, c.in), verdict: judge(r.checks, run?.doubts), ...(run ? { chart: (o?: Size) => cylChart(run, o) } : {}), plan: { r, q: c.in } };
  }
  const r = solveSteps(c.job);
  return { kv: stepKv(r, c.job), lines: stepLines(r, c.job), verdict: judge(r.checks), chart: (o) => stepChart(r, c.job, o), steps: { r, j: c.job } };
}
