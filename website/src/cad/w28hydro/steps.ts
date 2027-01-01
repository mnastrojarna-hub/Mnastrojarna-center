/** Vlna 28, LT28-02 – více hydraulických válců za sebou na společném čerpadle; sled a krokový diagram sdílí s pneumatikou. */
import { tr } from "../i18n";
import { steady } from "../w28pneu/solve";
import { checkSteps, runSteps, type Sequence, type Step } from "../w28pneu/steps";
import { PATM } from "../w28pneu/air";
import { guessNotes, rubNote, type Guess } from "./cylinder";
import type { Oil } from "./oil";
import { build, checkSpec, type HydRam, type Power } from "./sim";

export type HydSteps = { cyls: { id: string; c: HydRam }[]; s: Power; oil: Oil; steps: Step[]; limit?: number; guess?: Guess };
export type HydSequence = Sequence & { /** příkon na hřídeli J, chyba bilance oleje */ shaft: number; leakOil: number };
export const solveHydSteps = (j: HydSteps): HydSequence => steady(1e-4, (tol, maxSteps) => once(j, tol, maxSteps));
function once(j: HydSteps, tol: number, maxSteps: number): HydSequence {
  checkSteps(j.cyls.map((c) => c.id), j.steps, tr("hydraulika"));
  j.cyls.forEach((c) => checkSpec(c.c));
  const { net, src, cyl } = build(j.cyls.map((c) => ({ spec: c.c, side: "in" })), j.s, j.oil);
  const oil0 = net.oilSum(Float64Array.from(net.y0));
  const size = net.nodes.reduce((a, n) => a + n.vol, 0);
  let leakOil = 0;
  let last: { t: number; p: number[] } | null = null;
  const { y, ...r } = runSteps(net, j.cyls.map((c, i) => ({ id: c.id, slide: cyl[i].slide, spool: cyl[i].spool, stroke: c.c.stroke })), j, {
    tol, maxSteps, hmax: 0.2,
    pressure: () => net.nodes[src].p - PATM,
    quiet: (t) => {
      const p = net.nodes.map((n) => n.p);
      const calm = !!last && t > last.t && p.every((x, i) => Math.abs(x - last!.p[i]) < 1e-3 * j.s.p * (t - last!.t));
      if (!last || t > last.t) last = { t, p };
      return calm;
    },
    look: (_t, q) => void (leakOil = Math.max(leakOil, Math.abs(net.oilSum(q) - oil0) / size)),
  });
  if (j.cyls.some((c) => c.c.friction === undefined)) r.notes.unshift(rubNote());
  r.notes.push(...guessNotes(j.guess));
  if (j.s.acc && r.low < j.s.acc.p0) r.checks.push({ id: "speed", state: "warn", text: tr("akumulátor se při cyklu vyprázdní – zvětšete ho nebo přidejte průtok čerpadla") });
  return { ...r, shaft: net.spent("shaft", y), leakOil };
}
