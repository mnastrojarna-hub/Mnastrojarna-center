/**
 * Vlna 25, kolo 2, stopa fix – A03: tělo valid=0 + ⚠ nesmí dát hlavičku OK ani mimo přísný režim.
 * Neutrální geometrie: kvádr, jehož zápis STEP synteticky poškodí jednu hranu (w24r8/step-damage.ts); po otevření
 * souboru a přesné kontrole je konečné těleso dílu přesně neplatné (valid=0 vcheck=exact).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport, ReportBuilder, runStatus } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { reportInvalidSolid } from "../engine/solid-verdict";
import { CODE_ADVICE } from "../engine/code-advice";
import { realHost } from "../w22/real-host";
import { damagedStepKernel } from "../w24r8/step-damage";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string, inputs: Record<string, Uint8Array> = {}, damaged = false) => {
  const ws = new MemoryWorkspace();
  const base = host();
  const h = { ...base, kernel: damaged ? damagedStepKernel(base.kernel) : base.kernel, inputs: memoryFileSource(inputs) };
  const r = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r, out: (h.files as MemoryFiles).files };
};

describe("A03: neplatné konečné těleso = ✗ solid.invalid, hlavička FAIL", () => {
  it("unit: jen díl s valid=false, jen jednou na díl, ne když díl už ✗ má", () => {
    const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
    reportInvalidSolid({ ref: "a", name: "A", kind: "part", valid: false } as never, rb);
    reportInvalidSolid({ ref: "b", name: "B", kind: "part", valid: null } as never, rb);
    reportInvalidSolid({ ref: "c", name: "C", kind: "part", valid: true } as never, rb);
    reportInvalidSolid({ ref: "d", name: "D", kind: "assembly", valid: false } as never, rb);
    reportInvalidSolid({ ref: "a", name: "A", kind: "part", valid: false } as never, rb);
    expect(rb.entries.map((e) => [e.code, e.doc, e.level])).toEqual([["solid.invalid", "A", "error"]]);
    expect(CODE_ADVICE["solid.invalid"]).toBeTruthy();
  });

  it("otevřený přesně neplatný STEP + kontrola přesně mimo přísný režim: hlavička FAIL, err≥1, ✗ solid.invalid; platný kvádr OK", { timeout: 300_000 }, async () => {
    const probe = await run('nový díl "Kvádr V"\nkvádr 40 30 20\nexport step "kz" bez kontroly', {}, true);
    const file = [...probe.out.values()].find((f) => /\.step$/i.test(f.file.name));
    expect(file).toBeTruthy();
    const { r } = await run('otevřít "kz.step"\nkontrola přesně', { "kz.step": file!.data });
    const full = r.full ?? "";
    expect(full).toMatch(/valid=0 vcheck=exact/);
    expect(r.strict).toBe(false);
    expect(runStatus(r)).toBe("FAIL");
    expect(r.protocol.split("\n")[0]).toMatch(/^MNCAD\/1 FAIL .*err=[1-9]/);
    expect(full).toMatch(/✗ .*solid\.invalid/);
    expect(r.agent?.verdicts?.command ?? "fail").toBe("fail");
    const ok = await run('nový díl "Kvádr P"\nkvádr 40 30 20\nkontrola přesně');
    expect(ok.r.protocol.split("\n")[0]).toMatch(/^MNCAD\/1 OK /);
    expect(ok.r.full ?? "").not.toMatch(/solid\.invalid/);
  });
});
