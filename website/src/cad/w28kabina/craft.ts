/** Vlna 28, LT28-12 – nakreslený drak v kabině: totéž letadlo jako `let drak …`, pro příkaz i živý let v okně. */
import type { Job } from "../w28let/job";
import { resolveFlight, type Drawn } from "../w28let/craft";
import type { FlightCmd } from "../w28let/parse";

export function craftJob(need: NonNullable<FlightCmd["craft"]>, drawn: Drawn): { job: Job; notes: string[] } {
  const f = resolveFlight({ craft: need } as FlightCmd, drawn);
  return { job: { ...f.job, time: 0 }, notes: f.notes };
}
