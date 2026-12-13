/**
 * Vlna 25 kolo 10 (stopa msg2, cizí agent T05 bod 10): `mncad overit` (= `zakázka ověřit "výstup" "deník"`) vypisoval
 * `value "Nový díl"` – název prázdné záložky relace – místo názvu ověřeného dílu. Neutrální „Lista Q“ 60 × 20 × 5.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatRun, runReport } from "../engine/run-protocol";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("mncad overit: výpis nese název ověřeného dílu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const ws = new MemoryWorkspace();
  const host = () => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() }) as EngineHost & { files: ReturnType<typeof memoryFileSink> };
  const hA = host();
  await runScript(ws, ['zakázka začít model "Lista Q"', 'nový díl "Lista Q"', "kvádr 60 20 5", "díra 5 skrz v 10 10", "export step"].join("\n"), hA);
  const hB = host();
  await runScript(ws, "uložit", hB);
  const file = (h: ReturnType<typeof host>, ext: string) => [...h.files.files.values()].find((f) => f.file.name.endsWith(ext))!.data;
  const inputs = { "lista.step": file(hA, ".step"), "Lista Q.mncad": file(hB, ".mncad") };

  it("STEP: = … value \"Lista Q\" verdict=native (ne „Nový díl“)", async () => {
    const r = await runReport(new MemoryWorkspace(), 'zakázka ověřit "lista.step" "Lista Q.mncad"', { kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
    const out = formatRun(r, { protocol: "full" });
    const line = out.split("\n").find((l) => /verdict=/.test(l)) ?? "";
    expect(line, out).toMatch(/^= L1 value "Lista Q" verdict=native\b/);
    expect(line).not.toMatch(/Nový díl/);
  });
});
