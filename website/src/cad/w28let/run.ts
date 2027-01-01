/** Vlna 28, LT28-09 – příkaz letu od zadání po závěr, obrázek a záznam; totéž volá konzole, CLI i okno. */
import type { Verdict } from "../w28potrubi/text";
import { logOf, type FlightLog } from "./log";
import type { FlightCmd } from "./parse";
import { flightChart, type Size } from "./picture";
import { solveFlight, type FlightResult } from "./result";
import { flightKv, flightLines, judgeFlight } from "./text";

export type FlightDone = { kv: string; lines: string[]; verdict: Verdict; r: FlightResult; chart: (o?: Size) => string; log: () => FlightLog | null };
export function runFlight(c: FlightCmd, o: { ms?: number } = {}): FlightDone {
  const r = solveFlight(c, o);
  return { kv: flightKv(r), lines: flightLines(r), verdict: judgeFlight(r), r, chart: (s) => flightChart(r, s), log: () => (r.flight ? logOf(r.flight, c.job.plane, c.job.rig) : null) };
}
