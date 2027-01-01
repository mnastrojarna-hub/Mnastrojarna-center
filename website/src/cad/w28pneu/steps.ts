/** Vlna 28, LT28-03 – více válců za sebou (A+ B+ B- A-): společný zdroj, každý krok začne, až skončí předchozí. Krokový diagram. */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { PATM } from "./air";
import { frictionNote } from "./cylinder";
import { anr, build, checkSpec, IN, OUT, type CylSpec, type Supply } from "./sim";
import { solveTime, steady } from "./solve";

/** jeden krok: pohyby, které začnou najednou, a prodleva po jejich dokončení s */
export type Step = { moves: { id: string; out: boolean }[]; wait?: number };
export type StepJob = { cyls: { id: string; c: CylSpec }[]; s: Supply; steps: Step[]; /** dovolená doba cyklu */ limit?: number };
export type StepRow = { from: number; to?: number };
export type StepResult = {
  done: boolean;
  time: number;
  rows: StepRow[];
  /** poloha každého válce 0–1 v čase */
  lines: { id: string; pts: [number, number][] }[];
  supply: [number, number][];
  /** nejnižší přetlak zdroje Pa */
  low: number;
  air: number;
  leak: number;
  checks: Check[];
  notes: string[];
  steps: number;
};
export const stepText = (s: Step): string => s.moves.map((m) => `${m.id}${m.out ? "+" : "-"}`).join("&");

export const solveSteps = (j: StepJob): StepResult => steady(1e-4, (tol, maxSteps) => stepsOnce(j, tol, maxSteps));
function stepsOnce(j: StepJob, tol: number, maxSteps: number): StepResult {
  const at = new Map<string, boolean>();
  for (const s of j.steps) for (const m of s.moves) {
    if (!j.cyls.some((c) => c.id === m.id)) throw new Error(tr("pneumatika: krok {0} – válec {1} není zadaný", stepText(s), m.id));
    if ((at.get(m.id) ?? false) === m.out) throw new Error(tr("pneumatika: krok {0} – válec {1} už v té poloze je", stepText(s), m.id));
    at.set(m.id, m.out);
  }
  j.cyls.forEach((c) => checkSpec(c.c));
  const { net, src, sup, cyl } = build(j.cyls.map((c) => ({ spec: c.c, side: "in" })), j.s, undefined, {});
  const by = new Map(j.cyls.map((c, i) => [c.id, cyl[i]]));
  const rows: StepRow[] = [];
  let k = -1;
  let resume = 0;
  let over = false;
  const slide = (id: string) => net.slides[by.get(id)!.slide];
  const arrived = (y: Float64Array) => j.steps[k].moves.every((m) => !slide(m.id).dir && slide(m.id).atEnd(y[slide(m.id).i]) === (m.out ? "out" : "in"));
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
  const pts = j.cyls.map((): [number, number][] => []);
  const supply: [number, number][] = [];
  const dy = new Float64Array(net.y0.length);
  const m0 = net.mass(net.y0);
  let leak = 0;
  const horizon = 60 * j.steps.length;
  const end = solveTime(net, net.y0, 0, horizon, {
    tol, maxSteps: maxSteps * j.steps.length, hmax: 0.3,
    step: (t, y) => {
      net.read(y);
      j.cyls.forEach((c, i) => pts[i].push([t, Math.min(1, Math.max(0, y[net.slides[cyl[i].slide].i] / c.c.stroke))]));
      supply.push([t, net.nodes[sup].p - PATM]);
      leak = Math.max(leak, Math.abs(net.mass(y) - m0) / m0);
      if (k < 0 || rows[k].to !== undefined || net.slides.some((s) => s.dir) || cyl.some((c) => c.spool.next(t) < Infinity)) return;
      return net.rate(t, y, dy) < 1e-3; // nic se nehýbe a nic neproudí: krok se nikdy nedokončí
    },
  });
  const checks: Check[] = [];
  const notes: string[] = [];
  if (!over) {
    const s = j.steps[k];
    const stuck = s.moves.filter((m) => slide(m.id).atEnd(end.y[slide(m.id).i]) !== (m.out ? "out" : "in"));
    checks.push({ id: "loss", state: "bad", text: tr("krok {0} ({1}) se nedokončí: válec {2} stojí na {3} mm", k + 1, stepText(s), stuck.map((m) => m.id).join(", "), stuck.map((m) => n3(Math.max(0, end.y[slide(m.id).i]) * 1000)).join(", ")) });
  } else if (j.limit !== undefined) {
    const t = [n3(end.t), n3(j.limit)] as const;
    checks.push(end.t > j.limit ? { id: "loss", state: "bad", text: tr("cyklus trvá {0} s, dovoleno je {1} s", ...t) } : { id: "loss", state: "ok", text: tr("cyklus trvá {0} s z dovolených {1} s", ...t) });
  }
  const low = supply.reduce((a, p) => Math.min(a, p[1]), Infinity);
  if (low < 0.8 * j.s.p) checks.push({ id: "speed", state: "warn", text: tr("tlak ve vzdušníku klesne na {0} bar – zvětšete vzdušník nebo přívod", n3(low / 1e5)) });
  for (const c of j.cyls) if (c.c.friction === undefined) { notes.push(frictionNote()); break; }
  if (over && [...at.values()].some((x) => x)) notes.push(tr("na konci cyklu zůstává vysunutý válec {0}", [...at].filter((x) => x[1]).map((x) => x[0]).join(", ")));
  const air = anr(-end.y[net.nodes[src].i] + (sup === src ? 0 : net.y0[net.nodes[sup].i] - end.y[net.nodes[sup].i]));
  return { done: over, time: end.t, rows, lines: j.cyls.map((c, i) => ({ id: c.id, pts: pts[i] })), supply, low, air, leak, checks, notes, steps: end.steps };
}
export const stepLimits = (): string => tr("Meze výpočtu: krok začíná povelem hned po dojezdu předchozího (koncový snímač bez zpoždění), prodlevu řízení zadejte slovem prodleva. Čas má stejnou nejistotu jako jednotlivý válec, zhruba ±15 %.");
