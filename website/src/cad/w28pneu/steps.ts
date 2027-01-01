/** Vlna 28, LT28-03 – více válců za sebou (A+ B+ B- A-): společný zdroj, každý krok začne, až skončí předchozí. Krokový diagram. */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { PATM } from "./air";
import { frictionNote } from "./cylinder";
import type { Plant } from "./plant";
import { anr, build, checkSpec, type CylSpec, type Supply } from "./sim";
import { IN, OUT, type Spool } from "./spool";
import { solveTime, steady } from "./solve";

/** jeden krok: pohyby, které začnou najednou, a prodleva po jejich dokončení s */
export type Step = { moves: { id: string; out: boolean }[]; wait?: number };
export type StepJob = { cyls: { id: string; c: CylSpec }[]; s: Supply; steps: Step[]; /** dovolená doba cyklu */ limit?: number };
export type StepRow = { from: number; to?: number };
/** průběh sledu, stejný pro vzduch i olej */
export type Sequence = {
  done: boolean;
  time: number;
  rows: StepRow[];
  /** poloha každého válce 0–1 v čase */
  lines: { id: string; pts: [number, number][] }[];
  /** přetlak zdroje Pa v čase a nejnižší */
  supply: [number, number][];
  low: number;
  checks: Check[];
  notes: string[];
  steps: number;
};
export type StepResult = Sequence & { air: number; leak: number };
export const stepText = (s: Step): string => s.moves.map((m) => `${m.id}${m.out ? "+" : "-"}`).join("&");

export type Actor = { id: string; slide: number; spool: Spool; stroke: number };
/** sled je proveditelný: válce existují a střídají polohy; začíná se zasunutými */
export function checkSteps(ids: readonly string[], steps: readonly Step[], head: string): void {
  const at = new Map<string, boolean>();
  for (const s of steps) for (const m of s.moves) {
    if (!ids.includes(m.id)) throw new Error(`${head}: ${tr("krok {0} – válec {1} není zadaný", stepText(s), m.id)}`);
    if ((at.get(m.id) ?? false) === m.out) throw new Error(`${head}: ${tr("krok {0} – válec {1} už v té poloze je", stepText(s), m.id)}`);
    at.set(m.id, m.out);
  }
}
/**
 * sled kroků v soustavě `net`: další krok začne po dojezdu předchozího a prodlevě. `pressure` = přetlak zdroje, `quiet` = nic neproudí
 * (krok se už nedokončí), `look` po každém přijatém kroku výpočtu.
 */
export function runSteps(net: Plant, cyls: readonly Actor[], j: { steps: readonly Step[]; limit?: number }, o: { tol: number; maxSteps: number; hmax: number; pressure: () => number; quiet: (t: number, y: Float64Array) => boolean; look?: (t: number, y: Float64Array) => void }): Sequence & { y: Float64Array } {
  const by = new Map(cyls.map((c) => [c.id, c]));
  const rows: StepRow[] = [];
  let k = -1;
  let resume = 0;
  let over = false;
  const slide = (id: string) => net.slides[by.get(id)!.slide];
  const there = (m: Step["moves"][number], y: Float64Array) => slide(m.id).atEnd(y[slide(m.id).i]) === (m.out ? "out" : "in");
  const arrived = (y: Float64Array) => j.steps[k].moves.every((m) => !slide(m.id).dir && there(m, y));
  net.watch({
    next: (t) => (resume > t ? resume : Infinity),
    guards: (t, y) => [over ? 1 : k >= 0 && rows[k].to === undefined ? (arrived(y) ? -1 : 1) : t >= resume ? -1 : 1],
    fire: (_i, t) => {
      if (k >= 0 && rows[k].to === undefined) {
        rows[k].to = t;
        if (k === j.steps.length - 1) return (over = true);
        resume = t + (j.steps[k].wait ?? 0);
        return;
      }
      k++;
      rows.push({ from: t });
      for (const m of j.steps[k].moves) by.get(m.id)!.spool.set(t, m.out ? OUT : IN);
    },
  });
  const pts = cyls.map((): [number, number][] => []);
  const supply: [number, number][] = [];
  const end = solveTime(net, net.y0, 0, 60 * j.steps.length, {
    tol: o.tol, maxSteps: o.maxSteps * j.steps.length, hmax: o.hmax,
    step: (t, y) => {
      net.read(y);
      cyls.forEach((c, i) => pts[i].push([t, Math.min(1, Math.max(0, y[net.slides[c.slide].i] / c.stroke))]));
      supply.push([t, o.pressure()]);
      o.look?.(t, y);
      if (k < 0 || rows[k].to !== undefined || net.slides.some((s) => s.dir) || cyls.some((c) => c.spool.next(t) < Infinity)) return;
      return o.quiet(t, y); // nic se nehýbe a nic neproudí: krok se nikdy nedokončí
    },
  });
  const checks: Check[] = [];
  const notes: string[] = [];
  if (!over) {
    const stuck = j.steps[k].moves.filter((m) => !there(m, end.y));
    checks.push({ id: "loss", state: "bad", text: tr("krok {0} ({1}) se nedokončí: válec {2} stojí na {3} mm", k + 1, stepText(j.steps[k]), stuck.map((m) => m.id).join(", "), stuck.map((m) => n3(Math.max(0, end.y[slide(m.id).i]) * 1000)).join(", ")) });
  } else {
    if (j.limit !== undefined) {
      const t = [n3(end.t), n3(j.limit)] as const;
      checks.push(end.t > j.limit ? { id: "loss", state: "bad", text: tr("cyklus trvá {0} s, dovoleno je {1} s", ...t) } : { id: "loss", state: "ok", text: tr("cyklus trvá {0} s z dovolených {1} s", ...t) });
    }
    const last = new Map(j.steps.flatMap((s) => s.moves).map((m) => [m.id, m.out]));
    const left = [...last].filter((x) => x[1]).map((x) => x[0]);
    if (left.length) notes.push(tr("na konci cyklu zůstává vysunutý válec {0}", left.join(", ")));
  }
  return { done: over, time: end.t, rows, lines: cyls.map((c, i) => ({ id: c.id, pts: pts[i] })), supply, low: supply.reduce((a, p) => Math.min(a, p[1]), Infinity), checks, notes, steps: end.steps, y: end.y };
}

export const solveSteps = (j: StepJob): StepResult => steady(1e-4, (tol, maxSteps) => stepsOnce(j, tol, maxSteps));
function stepsOnce(j: StepJob, tol: number, maxSteps: number): StepResult {
  checkSteps(j.cyls.map((c) => c.id), j.steps, tr("pneumatika"));
  j.cyls.forEach((c) => checkSpec(c.c));
  const { net, src, sup, cyl } = build(j.cyls.map((c) => ({ spec: c.c, side: "in" })), j.s, undefined, {});
  const dy = new Float64Array(net.y0.length);
  const m0 = net.mass(net.y0);
  let leak = 0;
  const { y, ...r } = runSteps(net, j.cyls.map((c, i) => ({ id: c.id, slide: cyl[i].slide, spool: cyl[i].spool, stroke: c.c.stroke })), j, {
    tol, maxSteps, hmax: 0.3,
    pressure: () => net.nodes[sup].p - PATM,
    quiet: (t, q) => net.rate(t, q, dy) < 1e-3,
    look: (_t, q) => void (leak = Math.max(leak, Math.abs(net.mass(q) - m0) / m0)),
  });
  if (r.low < 0.8 * j.s.p) r.checks.push({ id: "speed", state: "warn", text: tr("tlak ve vzdušníku klesne na {0} bar – zvětšete vzdušník nebo přívod", n3(r.low / 1e5)) });
  if (j.cyls.some((c) => c.c.friction === undefined)) r.notes.unshift(frictionNote());
  const air = anr(-y[net.nodes[src].i] + (sup === src ? 0 : net.y0[net.nodes[sup].i] - y[net.nodes[sup].i]));
  return { ...r, air, leak };
}
export const stepLimits = (): string => tr("Meze výpočtu: krok začíná povelem hned po dojezdu předchozího (koncový snímač bez zpoždění), prodlevu řízení zadejte slovem prodleva. Čas má stejnou nejistotu jako jednotlivý válec, zhruba ±15 %.");
