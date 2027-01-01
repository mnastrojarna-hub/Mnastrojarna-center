/** Vlna 28, LT28-09 – výsledek letu připravený k zobrazení v okně: jen texty, tabulky a obrázek, aby prošel z pracovního vlákna. */
import { tr, type CadLang } from "../i18n";
import { watched } from "../w28hlaseni/quiet";
import type { PneuView } from "../w28pneu/view";
import { proofsOf } from "../w28protokol/proof";
import { runApart } from "../w28tunel/request";
import { resolveFlight, type Drawn } from "./craft";
import type { FlightCmd } from "./parse";
import { rigRows } from "./rigreport";
import { runFlight } from "./run";
import { eventRows, flightFacts, flightLimits, MODE_HEAD, modeRows, SOURCE_HEAD, sourceRows, TRACE_HEAD, traceRows, trimRows } from "./text";

export type FlightReq = { cmd: FlightCmd; /** otevřený drak pro `let drak …` */ drawn?: Drawn; lang: CadLang; width: number };
export function viewFlight(q: FlightReq): PneuView {
  const { width } = q;
  const cmd = q.drawn ? resolveFlight(q.cmd, q.drawn) : q.cmd;
  const d = runFlight(cmd, { ms: 30_000 });
  const more: NonNullable<PneuView["more"]> = [];
  const add = (title: string, head: string[], rows: string[][]) => rows.length && more.push({ title, head, rows });
  add(tr("Vlastní pohyby letadla"), MODE_HEAD(), modeRows(d.r));
  const events = eventRows(d.r);
  const trims = trimRows(d.r);
  if (events.length && trims.length) add(tr("Události"), [], events);
  if (d.r.rig) add(tr("Řízení a hydraulika"), [], rigRows(cmd.job.rig!, d.r.rig));
  add(tr("Průběh v čase"), TRACE_HEAD(), traceRows(d.r));
  add(tr("Odkud jsou údaje"), SOURCE_HEAD(), sourceRows(d.r));
  return { verdict: d.verdict, proof: proofsOf("flight", d.kv), head: [], rows: trims.length ? trims : events, more, facts: flightFacts(d.r), notes: [...d.r.notes, flightLimits()], chart: d.chart({ width, height: 170 }) };
}
/** výpočet v pracovním vlákně, ať psaní do okna neváží na výpočtu */
export const askFlight = (q: FlightReq, signal: AbortSignal): Promise<PneuView> =>
  runApart(q, "flight", () => watched(new Worker(new URL("./flight.worker.ts", import.meta.url), { type: "module" }), "flight"), async () => viewFlight(q), { signal });
