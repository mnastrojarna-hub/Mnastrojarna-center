/**
 * Vlna 25 kolo 5 (stopa job, nález ver4 T03): nativní BLOKOVÁNO s důvodem – `předat blokováno "důvod"` (cs / en / de).
 * Předání proběhne s protokolem, stav je vždy BLOKOVÁNO, důvod je první otevřený bod, J verified=0; deník zakázky se tím
 * neotráví (pozdější `předat` dá stav podle protokolu). Syntetická geometrie, bez sítě.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { parseHandoverLine } from "../handover-parse";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const RUN1 = ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"].join("\n");
const value = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out)?.slice(1);

describe("předat blokováno \"důvod\"", async () => {
  it("rozbor cs / en / de, důvod povinný, výstupy smí", () => {
    expect(parseHandoverLine('předat blokováno "MKP mimo rozsah"')).toEqual({ op: "deliver", blocked: "MKP mimo rozsah" });
    expect(parseHandoverLine('deliver blocked "FEA out of scope"')).toEqual({ op: "deliver", blocked: "FEA out of scope" });
    expect(parseHandoverLine('übergeben blockiert "FEM nicht möglich"')).toEqual({ op: "deliver", blocked: "FEM nicht möglich" });
    expect(parseHandoverLine('předat pdf blokováno "chybí podklad"')).toEqual({ op: "deliver", blocked: "chybí podklad", out: { pdf: true } });
    expect(() => parseHandoverLine("předat blokováno")).toThrow(/chybí důvod/);
    expect(() => parseHandoverLine('předat blokováno ""')).toThrow(/chybí důvod/);
    // obyčejné předání beze změny
    expect(parseHandoverLine('předat "BLOKOVÁNO – zpráva"')).toEqual({ op: "deliver", msg: "BLOKOVÁNO – zpráva" });
    // ukázka z AGENT_COMMANDS (návod) je parsovatelná
    const row = AGENT_COMMANDS.find((c) => c.cmd.startsWith("předat blokováno"));
    expect(row?.en).toBe('deliver blocked "reason"');
    for (const t of [row!.cmd, row!.en, row!.de]) {
      const p = parseAgentText(t);
      expect(p.errors, t).toEqual([]);
      expect(p.ops[0]).toMatchObject({ k: "handover", cmd: { op: "deliver", blocked: expect.any(String) } });
    }
  });

  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("stav BLOKOVÁNO s důvodem, J verified=0; blokace trvá (vlna 25 kolo 6) – až předat odblokovat dá HOTOVO a NATIVNÍ", async () => {
    const ws = new MemoryWorkspace();
    const h = host();
    await runReport(ws, 'zakázka začít model "Deska"', h);
    const r1 = formatRun(await runReport(ws, RUN1, h), { protocol: "short" });
    expect(r1, r1).not.toMatch(/^✗ /m);
    const r2 = formatRun(await runReport(ws, 'předat blokováno "pevnostní výpočet MKP MNCAD neumí"', h), { protocol: "full" });
    expect(value(r2), r2).toEqual(["blokovano", "native"]);
    expect(r2).toMatch(/Otevřené body \(\d+\):\n {2}1\) BLOKOVÁNO agentem: pevnostní výpočet MKP MNCAD neumí/);
    expect(r2).toMatch(/^⚠ L1 handover\.blocked .*BLOKOVÁNO agentem: pevnostní výpočet/m);
    expect(r2).toMatch(/^J .*verified=0 /m);
    expect(r2).not.toMatch(/handover\.(false-claim|forbidden-phrase)/);
    // vlna 25 kolo 6 (w25replay/blocked-state.ts): pozdější předat zůstane BLOKOVÁNO, dokud ho agent nezmění
    const r3b = formatRun(await runReport(ws, "předat", h), { protocol: "short" });
    expect(value(r3b), r3b).toEqual(["blokovano", "native"]);
    expect(r3b).toMatch(/^J .*verified=0 /m);
    const r3 = formatRun(await runReport(ws, "předat odblokovat", h), { protocol: "short" });
    expect(value(r3), r3).toEqual(["hotovo", "native"]);
    expect(r3).toMatch(/^J .*verified=1 /m);
  }, 240_000);
});
