/** Kolo 11 (msg3, Z5): odmítnutí opakovaného skriptu na `--open` dokumentu (háček v cli/job.ts engineRun). */
import { parseAgentText } from "../agent";
import type { CadDoc } from "../types";
import type { ReportBuilder } from "../engine/protocol";
import { scriptRepeat } from "./repeat-script";

/** true = skript už v některém otevřeném dokumentu proběhl → ✗ job.script-repeated, běh se neprovede */
export function refuseRepeat(preloaded: readonly { doc: CadDoc }[], text: string, rb: ReportBuilder): boolean {
  const prog = parseAgentText(text);
  const src = text.split(/\r?\n/);
  for (const p of preloaded) {
    const hit = scriptRepeat(p.doc, src, prog.ops);
    if (!hit) continue;
    rb.code("job.script-repeated", { args: [hit.at.slice(0, 19).replace("T", " "), hit.lines], doc: p.doc.name });
    return true;
  }
  return false;
}
