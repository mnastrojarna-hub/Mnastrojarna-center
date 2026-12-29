/** Vlna 26 N20-04 (skutečné jádro): uložení deníku nesmí shodit ověření STEP. */
import { describe, expect, it } from "vitest";
import { agentState } from "../engine/agent-state";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { runScript } from "../engine/run";
import { newJob } from "../job-start";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { checkJournalText } from "./journal-readback";

const PART = ['zakázka začít díl "Válec"', 'nový díl "Válec"', "válec 40 20", "kontrola přesně", "export step", "kontrola přesně step"];
const run = async (lines: string[]) => {
  const ws = new MemoryWorkspace();
  const host = hostOf((await realKernel()) as unknown as KernelApi);
  const r0 = await runScript(ws, lines.join("\n"), host);
  // soubory běhu, jak je CLI vloží do reportu (řádky F)
  const r = { ...r0, files: [...(host.files as ReturnType<typeof memoryFileSink>).files.values()].map((x) => x.file) };
  return { r, j: agentState(r, ws.present()).header[0] };
};
describe("N20-04 deník jako doprovodný soubor", () => {
  it("válec Ø40×20: s uložením deníku i bez něj verified=1", async () => {
    const a = await run(PART);
    expect(a.r.counts.errors, texts(a.r).join("\n")).toBe(0);
    expect(a.j).toMatch(/verified=1 .*export=ok/);
    const b = await run([...PART, "zakázka deník"]);
    expect(b.j, texts(b.r).join("\n")).toMatch(/verified=1 .*export=ok/);
    expect(b.r.files.find((f) => f.format === "txt")?.check?.ok).toBe(true);
  }, 120000);
  it("poškozený deník ověření neprojde", () => {
    const job = newJob("part" as never, "x", Date.now());
    expect(checkJournalText(job, "něco jiného").ok).toBe(false);
  });
});
