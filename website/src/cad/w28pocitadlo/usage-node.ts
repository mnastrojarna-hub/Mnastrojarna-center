/** Počítadlo používání z příkazové řádky a MCP (PO28-03): nejvýš jednou za den z jednoho počítače a po třech marných pokusech dost. */
import fs from "node:fs";
import path from "node:path";
import { nodeReportTarget } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import { CAD_ISSUE_ENDPOINT } from "../issue-report";
import { defaultLedgerFile } from "../w27hlaseni31/day-ledger";
import { quiet } from "../w28hlaseni/quiet";
import { drewSomething, sendUsage, usageDay, type UsageVia } from "./usage";

type Mark = { den: string; ok: string[]; marne: number };

/** `url` jen pro zkoušky; vývojová kopie, testy a místní náhrada hlášení nepočítají */
export async function countAgentRun(report: Pick<RunReport, "counts" | "docs" | "files">, via: UsageVia, o: { env: Record<string, string | undefined>; version: string; url?: string; file?: string }): Promise<void> {
  if (!drewSomething(report)) return;
  if (!o.url && nodeReportTarget(o.env, { version: o.version, defaultUrl: CAD_ISSUE_ENDPOINT }).url !== CAD_ISSUE_ENDPOINT) return;
  try {
    const file = o.file ?? path.join(path.dirname(defaultLedgerFile(o.env)), "pouziti.json");
    const day = usageDay();
    let mark: Mark = { den: day, ok: [], marne: 0 };
    if (fs.existsSync(file)) {
      const j = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Mark> | null;
      if (j?.den === day && Array.isArray(j.ok)) mark = { den: day, ok: j.ok, marne: Number(j.marne) || 0 };
    }
    if (mark.ok.includes(via) || mark.marne >= 3) return;
    const ok = await sendUsage("agent", via, o.url).catch((e) => quiet(e, "usage-node.send", false)); // bez internetu se agent započítat nedá
    if (ok) mark.ok.push(via);
    else mark.marne++;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(mark), { mode: 0o600 });
  } catch (e) {
    quiet(e, "usage-node.count", undefined);
  }
}
