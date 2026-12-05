/**
 * Vlna 24, kolo 3 – integrace, souhra (1) a (2) se skutečným jádrem (cesta textem = CLI / HTTP / konzole):
 * (1) neúplně okótovaný list agenta (R8) ani list bez obecných tolerancí v hlavičce (R9) agent nevyexportuje;
 * (2) po `výkres dokótovat` a s výchozí hlavičkou (ISO 2768-mK, Ra 3,2, ISO 13715) export projde a R19 to potvrdí
 *     zpětným čtením souboru (ℹ drawing.output-verified).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const PART = ['nový díl "Příruba S"', "kvádr 120 80 20", "díra 10 skrz v 20 20", "díra 30 skrz v 60 40", "výkres A3", "kótovat nic"];

describe("souhra R8 / R9 / R19 – brána exportu listu agenta (integrace vlny 24, kolo 3)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const pdfs = (h: ReturnType<typeof hostOf>) => [...h.files.files.values()].filter((x) => x.file.format === "pdf");

  it("(1) neokótovaný list a list bez obecných tolerancí: export odmítnut, soubor nevznikne", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PART, "výkres nepředepsané ne", "výkres export pdf", "výkres dokótovat", "výkres export pdf"].join("\n"), host);
    const err = r.entries.filter((e) => e.level === "error");
    const at = (line: number) => err.filter((e) => e.line === line).map((e) => e.code);
    expect(at(8), JSON.stringify(err)).toContain("drawing.dims-incomplete");
    expect(at(10), JSON.stringify(err)).toContain("drawing.title-tolerances-missing");
    expect(at(10)).not.toContain("drawing.dims-incomplete"); // dokótováno
    expect(pdfs(host), [...host.files.files.keys()].join(", ")).toEqual([]);
  }, 240_000);

  it("(2) výkres dokótovat + výchozí hlavička: export projde, R19 ověří soubor zpětným čtením", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PART, "výkres dokótovat", "výkres export pdf"].join("\n"), host);
    const err = r.entries.filter((e) => e.level === "error");
    expect(err, JSON.stringify(err)).toEqual([]);
    expect(pdfs(host).length, [...host.files.files.keys()].join(", ")).toBe(1);
    const codes = r.entries.filter((e) => e.line === 8).map((e) => e.code);
    expect(codes, JSON.stringify(r.entries.filter((e) => e.line === 8))).toContain("drawing.output-verified");
    expect(codes).not.toContain("drawing.output-mismatch");
  }, 240_000);
});
