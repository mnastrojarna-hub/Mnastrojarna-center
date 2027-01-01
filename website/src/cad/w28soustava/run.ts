/** Vlna 28, LT28-06 – příkaz soustavy od zadání po závěr a obrázky; totéž volá konzole, CLI i okno. */
import { tr } from "../i18n";
import type { Verdict } from "../w28potrubi/text";
import { judge } from "../w28pneu/text";
import { SysError } from "./model";
import type { SystemCmd } from "./parse";
import { schemeSvg, sysChart, type Size } from "./picture";
import { solveSystem, type SysResult } from "./result";
import { sysKv, sysLines } from "./text";

export type SystemDone = { kv: string; lines: string[]; verdict: Verdict; r: SysResult; chart: (o?: Size) => string; scheme: () => string };
export function runSystem(c: SystemCmd, o: { ms?: number } = {}): SystemDone {
  let r: SysResult;
  try {
    r = solveSystem(c.sys, c.notes, o);
  } catch (e) {
    throw e instanceof SysError && !e.where.startsWith(tr("soustava")) ? new SysError(e.where ? `${tr("soustava")}: ${e.where}` : tr("soustava"), e.what, e.fix) : e;
  }
  return { kv: sysKv(r), lines: sysLines(r), verdict: judge(r.checks, r.doubts), r, chart: (s) => sysChart(r, s), scheme: () => schemeSvg(c.sys.els) };
}
