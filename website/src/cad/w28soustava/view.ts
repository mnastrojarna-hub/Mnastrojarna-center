/** Vlna 28, LT28-06 – výsledek soustavy připravený k zobrazení v okně: jen texty, tabulky a obrázek, aby prošel z pracovního vlákna. */
import type { CadLang } from "../i18n";
import { watched } from "../w28hlaseni/quiet";
import type { PneuView } from "../w28pneu/view";
import { proofsOf } from "../w28protokol/proof";
import { runApart } from "../w28tunel/request";
import type { SystemCmd } from "./parse";
import { runSystem } from "./run";
import { sysFacts, sysHead, sysLimits, sysRows } from "./text";

export type SystemReq = { cmd: SystemCmd; lang: CadLang; width: number };
export function viewSystem(cmd: SystemCmd, width: number): PneuView {
  const d = runSystem(cmd, { ms: 30_000 });
  return { verdict: d.verdict, proof: proofsOf("system", d.kv), head: sysHead(), rows: sysRows(d.r), facts: sysFacts(d.r), notes: [...d.r.notes, sysLimits()], chart: d.chart({ width, height: 170 }), time: d.r.aims[0]?.time };
}
/** výpočet v pracovním vlákně, ať psaní do okna neváží na výpočtu */
export const askSystem = (q: SystemReq, signal: AbortSignal): Promise<PneuView> =>
  runApart(q, "system", () => watched(new Worker(new URL("./system.worker.ts", import.meta.url), { type: "module" }), "system"), async () => viewSystem(q.cmd, q.width), { signal });
