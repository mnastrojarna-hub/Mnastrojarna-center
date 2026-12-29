/** Vlna 26 AU26-09: `--formats csv --all-docs` u sady s díly – kusovník sestavy se zapíše, díly jen ℹ; bez sestavy zůstává ✗. */
import { describe, expect, it } from "vitest";
import { finishRun } from "../cli/job";
import type { MemoryFiles } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import { runInto } from "../engine/run";
import { hostOf, realKernel } from "../w26drobnosti/real-run";

const hooks = { opStart: () => undefined, opEnd: () => undefined, entry: () => undefined } as never;
async function go(lines: string[]) {
  const h = hostOf((await realKernel()) as unknown as KernelApi);
  const ws = new MemoryWorkspace();
  const rb = new ReportBuilder({ version: "t" } as never);
  await runInto(ws, lines.join("\n"), h, rb);
  await finishRun(ws, h, rb, { formats: ["csv"], allDocs: true, noOutputOnError: false, share: false }, hooks);
  return { files: [...(h.files as MemoryFiles).files.keys()], rb };
}

describe("AU26-09 CSV celé sady", () => {
  it("sestava s dílem: jeden kusovník, žádné ✗", async () => {
    const { files, rb } = await go(['nový díl "Deska"', "kvádr 60 20 10", 'nová sestava "Celek"', 'vložit "Deska"']);
    expect(files).toEqual(["Celek kusovník.csv"]);
    expect(rb.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(rb.entries.some((e) => e.level === "note" && /„Deska“ není sestava, kusovník nemá/.test(e.text))).toBe(true);
  }, 90_000);
  it("jen díl: CSV je dál ✗ (výslovně vyžádaný soubor nevznikl)", async () => {
    const { files, rb } = await go(['nový díl "Deska"', "kvádr 60 20 10"]);
    expect(files).toEqual([]);
    expect(rb.entries.some((e) => e.code === "out.unsupported")).toBe(true);
  }, 90_000);
});
