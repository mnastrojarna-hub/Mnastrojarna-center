/** MG27-08 nabídka odkazu po předání, MG27-06 rada při ručním 2D kreslení vedle modelu */
import { describe, expect, it } from "vitest";
import type { RunReport } from "./engine/protocol-types";
import type { KernelApi } from "./engine/kernel";
import { ReportBuilder } from "./engine/protocol";
import { runSummaries } from "./engine/run-summary";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { handoverMessage, type HandoverMsgData } from "./w25h/handover-message";
import { runHints } from "./w27motogo-hints";
import { realKernel, runReal } from "./w26drobnosti/real-run";

const data = (o: Partial<HandoverMsgData> = {}): HandoverMsgData =>
  ({ mncadHandover: 1, state: "hotovo", doc: "Deska", counts: { match: 1, mismatch: 0, missing: 0, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "native", open: [], questions: [], link: null, ...o }) as HandoverMsgData;
const rep = (d: HandoverMsgData) => ({ docs: [], entries: [{ level: "measure", data: d }] }) as unknown as RunReport;
const files = [{ name: "Deska.step", format: "step", bytes: 9 }] as never;

describe("rady po běhu", () => {
  it("předání bez odkazu: zpráva nabídne prohlížeč, agent dostane příkaz; s odkazem ani u BLOKOVÁNO nic", () => {
    expect(handoverMessage(data(), files)).toMatch(/otevřít v prohlížeči na počítači nebo telefonu/);
    expect(runHints(rep(data()), "").join()).toMatch(/předat odkaz/);
    const link = { url: "https://x/s/abc", verified: true };
    expect(handoverMessage(data({ link }), files)).not.toMatch(/Chcete model/);
    expect(runHints(rep(data({ link })), "")).toEqual([]);
    expect(handoverMessage(data({ state: "blokovano" }), files)).not.toMatch(/Chcete model/);
    expect(runHints(rep(data({ state: "blokovano" })), "")).toEqual([]);
  });

  it("ruční 2D výkres vedle modelu: rada s názvem modelu; bez modelu nebo u pár čar nic", async () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `2d čára 0,${i * 5} 100,${i * 5}`).join("\n");
    const run = async (s: string) => {
      const ws = new MemoryWorkspace();
      const r = await runReal(s, {}, ws);
      expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
      return runHints({ ...r, docs: (await runSummaries(ws, (await realKernel()) as unknown as KernelApi, new ReportBuilder({ lang: "cs", lines: 1, strict: false }))).docs }, s).join("\n");
    };
    expect(await run(`nový díl "Deska"\nkvádr 100 50 5\n2d nový "List"\n${lines(12)}`)).toMatch(/nemá vazbu na model „Deska“.*výkres auto/);
    expect(await run(`2d nový "List"\n${lines(12)}`)).toBe("");
    expect(await run(`nový díl "Deska"\nkvádr 100 50 5\n2d nový "List"\n${lines(3)}`)).toBe("");
  }, 120_000);

  it("výkres auto sestavy: střed leží v mezeře mezi rámy → list bez prázdného řezu a bez ✗, kóty z modelu", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Trám"\nkvádr 300 40 40\nnová sestava "Rám"\nvložit "Trám" ukotvit\nnová sestava "Hala"\nvložit "Rám" ukotvit\nvložit "Rám" v 0 500 0\nvýkres auto', {}, ws);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    expect(ws.present().drawings![0].options.section ?? null).toBeNull();
    // střed prochází dílem → řez zůstává
    const w2 = new MemoryWorkspace();
    await runReal('nový díl "Trám"\nkvádr 300 40 40\nnová sestava "Rám"\nvložit "Trám" ukotvit\nvložit "Trám" v 0 0 40\nvýkres auto', {}, w2);
    expect(w2.present().drawings![0].options.section).toBeTruthy();
  }, 120_000);
});
