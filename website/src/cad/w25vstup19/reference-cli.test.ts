/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-18: PDF předloha v CLI.
 * Dřív po správné diagnóze ✗ host.app-only přišla druhá chyba „připojte soubor (… CLI --files) a zopakujte“ – rozpor
 * (připojení souboru funkci prohlížeče nezpřístupní). Teď: host.app-only má přednost a nabídne přechod do prohlížeče se
 * stejnou zakázkou; chybějící soubor a nepodporovaný formát mají každý vlastní hlášku.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { emptyDoc, type BuildResult, type CadDoc } from "../types";

beforeAll(() => setLang("cs"));

const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: d.features.length ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult;
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
  asmParts: async (parts: { key: string }[]) => parts.map((p) => ({ key: p.key, result: result(emptyDoc()) })),
  stepSplit: async () => null,
} as unknown as KernelApi;

const PDF = new TextEncoder().encode("%PDF-1.4\n%synteticky\n");
const run = (text: string, files: Record<string, Uint8Array>, pdfjs = false): Promise<RunReport> => {
  const host: EngineHost = {
    kernel,
    files: memoryFileSink(),
    inputs: memoryFileSource(files),
    now: () => Date.now(),
    ...(pdfjs ? { pdfjs: async () => { throw new Error("syntetický PDF nejde přečíst"); } } : {}),
  };
  return runScript(new MemoryWorkspace(), text, host, {});
};
const lines = (r: RunReport) => r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => `${e.code ?? "-"} ${e.text ?? ""}`);

describe("N19-18 vymodelovat podle PDF bez pdf.js hostitele", () => {
  it("host.app-only má přednost: žádná druhá chyba s radou --files, nabídka prohlížeče se stejnou zakázkou", async () => {
    const r = await run('vymodelovat podle "deska.pdf"', { "deska.pdf": PDF });
    const l = lines(r);
    expect(l.filter((x) => x.startsWith("host.app-only")), l.join("\n")).toHaveLength(1);
    // „připojte soubor … CLI --files a zopakujte“ (rada pro chybějící soubor) tu nepatří; připojení v prohlížeči ano
    expect(l.join("\n")).not.toMatch(/--files|připojte soubor/);
    expect(l.filter((x) => x.startsWith("op.failed")), l.join("\n")).toHaveLength(0);
    const all = r.entries.map((e) => e.text ?? "").join("\n");
    expect(all).toMatch(/v prohlížeči/);
    expect(all).toMatch(/\.mncad/);
  });
  it("chybějící soubor: jen file.missing s dostupnými vstupy, ne app-only", async () => {
    const r = await run('vymodelovat podle "chybi.pdf"', { "jiny.dxf": new Uint8Array([48]) });
    const l = lines(r);
    expect(l.join("\n")).not.toMatch(/host\.app-only/);
    expect(l.filter((x) => x.startsWith("file.missing")), l.join("\n")).toHaveLength(1);
    expect(l.join("\n")).toMatch(/jiny\.dxf/);
  });
  it("nepodporovaný formát: srozumitelná hláška s podporovanými formáty, ne „připojte soubor“", async () => {
    const r = await run('vymodelovat podle "model.step"', { "model.step": new TextEncoder().encode("ISO-10303-21;") });
    const l = lines(r);
    expect(l.filter((x) => x.startsWith("reference.unsupported")), l.join("\n")).toHaveLength(1);
    expect(l.join("\n")).toMatch(/DWG.*DXF.*PDF/);
    expect(l.join("\n")).not.toMatch(/připojte soubor|--files/);
  });
  it("předloha \"x.pdf\" bez pdf.js: jediný řádek host.app-only s nabídkou prohlížeče", async () => {
    const r = await run('předloha "deska.pdf"', { "deska.pdf": PDF });
    const l = lines(r);
    expect(l, l.join("\n")).toHaveLength(1);
    expect(l[0]).toMatch(/^host\.app-only .*prohlížeč/);
  });
});
