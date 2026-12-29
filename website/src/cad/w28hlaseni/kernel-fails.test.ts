import { describe, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { finalizeReport, ReportBuilder } from "../engine/protocol";
import { parseCadIssue } from "../issue-report";
import { makeKernelClient, type KernelTransportEvents } from "../kernel-client";
import type { CadDoc } from "../types";

const doc = { app: "mnastrojarna-cad", version: 2, name: "x", material: "ocel", features: [] } as unknown as CadDoc;
/** jádro, které každou operaci odmítne */
const failing = (error: string) =>
  makeKernelClient({
    spawn: (on: KernelTransportEvents) => ({ post: (m) => queueMicrotask(() => on.message({ id: (m as { id: number }).id, ok: false, error } as never)), terminate: () => undefined }),
  });
const report = async (work: () => Promise<unknown>, shown?: string) => {
  const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
  await work();
  if (shown) rb.code("op.failed", { line: 1, args: [shown] });
  return rb.finish();
};
const INFO = { script: "stav", path: "cli", source: "cli", version: "0.1.0-t" } as const;
const kernelOf = (r: Awaited<ReturnType<typeof report>>) => candidatesFromRun(r, INFO).filter((c) => c.report.code === "kernel.swallowed");

describe("HL28-03: chyba jádra se nikdy neztratí", () => {
  it("zahozená chyba se nahlásí jednou, s počtem a bez názvů; příjem hlášení ho přijme; do JSON běhu se nepíše", async () => {
    const k = failing("Prvek „Tajný díl“ nejde postavit (R 5)");
    const r = await report(async () => {
      await k.build(doc).catch(() => null);
      await k.build(doc).catch(() => null);
      await k.topology(doc).catch(() => null);
    });
    const c = kernelOf(r);
    expect(c.map((x) => x.report.operation)).toEqual(["kernel build · path=cli", "kernel topology · path=cli"]);
    expect(c[0].report.actual).toContain("count=2");
    expect(JSON.stringify(c)).not.toContain("Tajný");
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: c[0].report })).not.toThrow();
    expect(finalizeReport(r)).not.toHaveProperty("kernelFails");
  });
  it("chyba ukázaná v protokolu se nehlásí podruhé; chyby z doby před během do něj nepatří", async () => {
    const k = failing("jádro selhalo");
    await k.build(doc).catch(() => null);
    expect(kernelOf(await report(async () => undefined))).toEqual([]);
    expect(kernelOf(await report(() => k.build(doc).catch(() => null), "jádro selhalo"))).toEqual([]);
  });
  it("zrušení uživatelem chyba není", async () => {
    const k = makeKernelClient({ cancellable: true, spawn: () => ({ post: () => undefined, terminate: () => undefined }) });
    const r = await report(async () => {
      const p = k.build(doc).catch(() => null);
      k.cancel();
      await p;
    });
    expect(kernelOf(r)).toEqual([]);
  });
});
