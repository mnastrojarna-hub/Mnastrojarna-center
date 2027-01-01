/** Vlna 28, LT28-02 – výsledek hydrauliky připravený k zobrazení v okně: jen texty, tabulky a obrázek, aby prošel z pracovního vlákna. */
import { tr, type CadLang } from "../i18n";
import { watched } from "../w28hlaseni/quiet";
import { stepRows } from "../w28pneu/text";
import { proofsOf } from "../w28protokol/proof";
import type { PneuView } from "../w28pneu/view";
import { runApart } from "../w28tunel/request";
import { accLimits } from "./accu";
import { ramLimits } from "./cylinder";
import type { HydroCmd } from "./parse";
import { runHydro } from "./run";
import { servoLimits } from "./servo";
import { surgeLimits } from "./surge";
import { accRows, hydStepFacts, hydStepLimits, ramFacts, ramRows, servoRows, surgeRows } from "./text";

export type HydroReq = { cmd: HydroCmd; lang: CadLang; width: number };

export function viewHydro(cmd: HydroCmd, width: number): PneuView {
  const d = runHydro(cmd);
  const base = { verdict: d.verdict, proof: proofsOf("hydro", d.kv), chart: d.chart?.({ width, height: cmd.k === "acc" || cmd.k === "surge" ? 230 : 170 }), head: [] as string[], facts: [] as string[] };
  if (d.ram) {
    const r = d.ram.r;
    return { ...base, head: [tr("Výsledek"), ...r.runs.map((q) => (q.way === "out" ? tr("Vysouvání") : tr("Zasouvání")))], rows: ramRows(r), facts: ramFacts(r), notes: [...r.notes, ramLimits()], time: r.runs[0].time };
  }
  if (d.servo) return { ...base, rows: servoRows(d.servo.r), notes: [...d.servo.r.notes, servoLimits()], time: d.servo.r.time };
  if (d.acc) return { ...base, rows: accRows(d.acc.r), notes: [...d.acc.r.notes, accLimits()], time: d.acc.r.time };
  if (d.surge) return { ...base, rows: surgeRows(d.surge.r), notes: [...d.surge.r.notes, surgeLimits()], time: d.surge.r.echo };
  const { r, j } = d.steps!;
  return { ...base, head: [tr("Krok"), tr("Začátek"), tr("Konec"), tr("Trvá")], rows: stepRows(r, j), facts: hydStepFacts(r, j), notes: [...r.notes, hydStepLimits()], time: r.done ? r.time : undefined };
}
/** výpočet v pracovním vlákně, ať psaní do okna neváží na výpočtu */
export const askHydro = (q: HydroReq, signal: AbortSignal): Promise<PneuView> =>
  runApart(q, "hydro", () => watched(new Worker(new URL("./hydro.worker.ts", import.meta.url), { type: "module" }), "hydro"), async () => viewHydro(q.cmd, q.width), { signal });
