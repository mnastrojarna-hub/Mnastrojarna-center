/** Vlna 28, LT28-03 – výsledek pneumatiky připravený k zobrazení v okně: jen texty, tabulky a obrázek, aby prošel z pracovního vlákna. */
import { tr, type CadLang } from "../i18n";
import { runApart } from "../w28tunel/request";
import { watched } from "../w28hlaseni/quiet";
import { proofsOf, type Proof } from "../w28protokol/proof";
import type { Verdict } from "../w28potrubi/text";
import { cylLimits, ms, wayText } from "./cylinder";
import { designLimits } from "./design";
import type { PneuCmd } from "./parse";
import { runPneu } from "./run";
import { stepLimits } from "./steps";
import { airText, cylRows, designRows, stepRows, tankLimits, tankNotes, tankRows } from "./text";

export type PneuView = { verdict: Verdict; /** protokol ověřeného výsledku (LT28-01) */ proof: Proof[]; head: string[]; rows: string[][]; facts: string[]; notes: string[]; chart?: string; /** další tabulky pod hlavní */ more?: { title: string; head: string[]; rows: string[][] }[]; /** hlavní čas s – doba prvního zdvihu, plnění nebo cyklu */ time?: number };
export type PneuReq = { cmd: PneuCmd; lang: CadLang; width: number };

export function viewPneu(cmd: PneuCmd, width: number): PneuView {
  const d = runPneu(cmd);
  const base = { verdict: d.verdict, proof: proofsOf("pneu", d.kv), chart: d.chart?.({ width, height: cmd.k === "tank" ? 230 : 170 }) };
  if (d.cyl) {
    const r = d.cyl.r;
    return { ...base, head: [tr("Výsledek"), ...r.runs.map((q) => (q.way === "out" ? tr("Vysouvání") : tr("Zasouvání")))], rows: cylRows(r), facts: [airText(r.air, r.runs.length > 1, r.flow)], notes: [...r.notes, cylLimits()], time: r.runs[0].time };
  }
  if (d.tank) return { ...base, head: [], rows: tankRows(d.tank.r), facts: [], notes: [...tankNotes(d.tank.q), tankLimits()], time: d.tank.r.time };
  if (d.plan) {
    const { r, q } = d.plan;
    const time = r.run?.runs.map((x) => `${wayText(x.way)} ${ms(x.time ?? NaN)}${x.range ? ` (${ms(x.range[0])} – ${ms(x.range[1])})` : ""}`);
    return { ...base, head: [], rows: designRows(r, q), facts: [...(time ? [tr("Ověřeno výpočtem v čase: {0}", time.join(", "))] : []), ...(r.air === undefined ? [] : [airText(r.air, true, r.run?.flow)])], notes: [...r.notes, designLimits()], time: r.run?.runs[0].time };
  }
  const { r, j } = d.steps!;
  return { ...base, head: [tr("Krok"), tr("Začátek"), tr("Konec"), tr("Trvá")], rows: stepRows(r, j), facts: r.done ? [tr("Cyklus trvá {0}", ms(r.time))] : [], notes: [...r.notes, stepLimits()], time: r.done ? r.time : undefined };
}
/** výpočet v pracovním vlákně, ať psaní do okna neváží na výpočtu */
export const askPneu = (q: PneuReq, signal: AbortSignal): Promise<PneuView> =>
  runApart(q, "pneu", () => watched(new Worker(new URL("./pneu.worker.ts", import.meta.url), { type: "module" }), "pneu"), async () => viewPneu(q.cmd, q.width), { signal });
