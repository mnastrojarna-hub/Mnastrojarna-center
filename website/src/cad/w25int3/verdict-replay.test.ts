/**
 * Vlna 25, kolo 3 – integrace (A15 textem i myší × A10): řádek deníku s ✗ jen z verdiktu kontroly (např. `kótovat nic` →
 * ✗ drawing.dims-incomplete v přísném režimu) se provedl a změnil list. Přehrání ho dřív vynechalo → jiné kóty → práce
 * nikdy NATIVNÍ. Teď se přehraje (`verdictOnly`) a verdikt ✗ při přehrání sám nesoulad nezpůsobí; skutečně selhaný příkaz
 * (kód chyby) se dál nepřehrává. Syntetická geometrie.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatShort } from "../engine/protocol";
import { clearProofs, replayScript, verdictCode, verdictOnly } from "../provenance";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("přehrání řádků s ✗ jen z verdiktu kontroly", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = () => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  beforeEach(() => clearProofs());

  it("verdictOnly / verdictCode: jen kódy, které jsou v registru varováním nebo poznámkou", () => {
    expect(verdictOnly({ codes: ["drawing.dims-incomplete"] })).toBe(true);
    expect(verdictOnly({ codes: ["drawing.dims-incomplete", "drawing.warning"] })).toBe(true);
    expect(verdictOnly({ codes: ["drawing.dims-incomplete", "feature.failed"] })).toBe(false);
    expect(verdictOnly({ codes: ["parse.error"] })).toBe(false);
    expect(verdictOnly({ codes: [] })).toBe(false);
    expect(verdictOnly({})).toBe(false);
    expect(verdictOnly({ codes: ["neznamy.kod"] })).toBe(false);
    expect(verdictCode("drawing.dims-incomplete")).toBe(true);
    expect(verdictCode("feature.failed")).toBe(false);
    expect(verdictCode(undefined)).toBe(false);
    const s = replayScript([
      { line: 1, at: "a", cmd: "kótovat nic", result: "error", codes: ["drawing.dims-incomplete"] },
      { line: 2, at: "a", cmd: "díra 6 skrz v 999 999", result: "error", codes: ["feature.failed"] },
      { line: 3, at: "a", cmd: "kvádr 1 1 1", result: "stop", codes: ["drawing.dims-incomplete"] },
    ]);
    // vlna 25 kolo 6 (w25replay): ✗ feature.failed = prvek se do stromu zapsal, jen se nepostavil – přehrání ho musí zopakovat
    expect(s.runs.flatMap((r) => r.lines)).toEqual(["kótovat nic", "díra 6 skrz v 999 999"]);
  });

  it("list bez kót (✗ verdikt) a pak výkres dokótovat v dalším běhu → zakázka ověřit = native", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    const out: string[] = [];
    for (const s of ['zakázka začít model "Deska"\nnový díl "Deska"\nkvádr 80 50 10\ndíra 8 skrz v 20 20', "výkres A3\nkótovat nic\nvýkres", "výkres dokótovat", "zakázka ověřit"])
      out.push(formatShort(await runScript(ws, s, h, {}), { budget: Infinity }));
    const j = ws.present().job!.journal;
    // „kótovat nic“ má v deníku ✗ jen z verdiktu kontroly kót
    expect(j.find((e) => e.cmd === "kótovat nic")).toMatchObject({ result: "error", codes: expect.arrayContaining(["drawing.dims-incomplete"]) });
    expect(out[3]).toMatch(/verdict=native/);
  }, 240_000);
});
