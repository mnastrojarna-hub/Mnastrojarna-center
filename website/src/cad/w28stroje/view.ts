/** Vlna 28, SI28-08 – výsledek stroje připravený k zobrazení v okně: jen texty, tabulky a obrázky, aby prošel z pracovního vlákna. */
import type { CadLang } from "../i18n";
import { watched } from "../w28hlaseni/quiet";
import type { PneuView } from "../w28pneu/view";
import { proofsOf } from "../w28protokol/proof";
import { runApart } from "../w28tunel/request";
import { fillBlades, type Part } from "./measure";
import { parseTurboLine } from "./parse";
import { pile } from "./picture";
import type { Report } from "./report";
import { runTurbo } from "./run";

export type TurboReq = { /** do vlákna jde řádek, ne rozebrané zadání: plyn v něm nese funkci a ta se poslat nedá */ line: string; lang: CadLang; width: number; /** otevřený díl, ze kterého se změří lopatky */ part?: Part };
export type TurboView = PneuView & { picture?: string; tables: Report["tables"]; hand: Report["hand"] };
export function viewTurbo(q: TurboReq): TurboView {
  const told = parseTurboLine(q.line)!;
  const { cmd, notes } = q.part ? fillBlades(told, q.part) : { cmd: told, notes: [] };
  const r = runTurbo(cmd);
  const picture = r.picture?.({ width: q.width });
  return { verdict: r.verdict, proof: proofsOf("turbo", r.kv), head: [], rows: r.rows, facts: r.facts, notes: [...notes, ...r.notes], tables: r.tables, hand: r.hand, ...(picture ? { picture } : {}), ...(r.chart ? { chart: r.chart({ width: q.width, height: 200 }) } : {}) };
}
/** obrázek a grafy do jednoho souboru */
export const bothSvg = (r: Report): string | null => {
  const a = [r.picture?.(), r.chart?.()].filter((x): x is string => !!x);
  return a.length ? pile(a) : null;
};
/** výpočet v pracovním vlákně, ať psaní do okna neváží na výpočtu */
export const askTurbo = (q: TurboReq, signal: AbortSignal): Promise<TurboView> =>
  runApart(q, "turbo", () => watched(new Worker(new URL("./turbo.worker.ts", import.meta.url), { type: "module" }), "turbo"), async () => viewTurbo(q), { signal });
