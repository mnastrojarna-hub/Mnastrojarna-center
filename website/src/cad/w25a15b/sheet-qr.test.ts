/**
 * Vlna 25 a15b – `výkres qr`: nativní QR kód odkazu na listu. Kód se čte zpět z exportovaného SVG i PDF (vlastní čtečky
 * cad/drawing-readback.ts) a dekóduje NEZÁVISLÝM dekodérem (qr-decode.ts) – výsledek musí být přesně odkaz. Neutrální díl.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDrawing, rawTokens } from "../agent-drawing";
import { qrMetaCmd } from "../drawing-qr";
import { readPdfPages, readSvgPage } from "../drawing-readback";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { forgetQrTarget, rememberQrTarget } from "../share-file-verify";
import { decodeQrMatrix, matrixFromFills } from "./qr-decode";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const URL1 = "https://example.com/cad/s/#k=a15bTEST0123456789";

describe("výkres qr – zápis a údaje listu", () => {
  const p = (s: string) => parseDrawing(s.split(/\s+/), s);
  it("cs / en / de, odkaz, smazat; nesmysl = chyba s návodem", () => {
    expect(p("qr")).toEqual({ k: "qr" });
    expect(p(`qr odkaz "${URL1}"`)).toEqual({ k: "qr", url: URL1 });
    expect(p(`qr link ${URL1}`)).toEqual({ k: "qr", url: URL1 });
    expect(p("qr smazat")).toEqual({ k: "qr", off: true });
    expect(p("qr entfernen")).toEqual({ k: "qr", off: true });
    expect(() => p("qr vlevo")).toThrow(/výkres qr odkaz/);
    expect(rawTokens("qr").length).toBe(1);
  });
  it("bez odkazu chyba; dlouhý odkaz chyba (nic tichého); poslední odkaz běhu se použije", () => {
    expect(() => qrMetaCmd({}, {}, null)).toThrow(/zatím žádný odkaz/);
    expect(() => qrMetaCmd({ url: `https://example.com/#${"x".repeat(3000)}` }, {}, null)).toThrow(/nevejde/);
    const r = qrMetaCmd({}, { name: "X" }, { url: URL1, kind: "doc" });
    expect(r.meta.qr).toEqual({ url: URL1, kind: "doc" });
    expect(qrMetaCmd({ off: true }, r.meta, null).meta.qr).toBeUndefined();
  });
});

describe("výkres qr – jádro, SVG a PDF přečtené zpět", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();

  it("QR na listu A3 = odkaz (dekódováno ze SVG i z PDF), export ověřen zpětným čtením", async () => {
    forgetQrTarget();
    rememberQrTarget({ url: URL1, name: "Deska Q", kind: "doc" });
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const script = ['nový díl "Deska Q"', "kvádr 60 40 10", "výkres A3 na šířku pohledy přední,horní", "výkres qr", "výkres stav", "výkres export svg", "výkres export pdf"];
    const r = await runScript(new MemoryWorkspace(), script.join("\n"), host);
    const at = (n: number) => r.entries.filter((e) => e.line === n);
    expect(at(4).some((e) => e.level === "error"), JSON.stringify(at(4))).toBe(false);
    expect(at(4).map((e) => e.text).join("\n")).toMatch(/QR kód odkazu na listu: verze \d+/);
    // vlna 25 kolo 4: souřadnice od levého DOLNÍHO rohu listu (jako výkres stav) – x od…do, y od…do; list A3 na šířku (výška 297)
    const qrLine = /QR ([\d,]+) × \1 mm na listu v x ([\d,]+)…[\d,]+, y [\d,]+…([\d,]+)/.exec(at(4).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n"));
    expect(qrLine).toBeTruthy();
    for (const n of [4, 5, 6, 7]) expect(at(n).filter((e) => e.level === "warn" || e.level === "error"), String(n)).toEqual([]);
    const files = [...host.files.files.values()];
    const svg = files.find((f) => f.file.name.endsWith(".svg"));
    const pdf = files.find((f) => f.file.name.endsWith(".pdf"));
    expect(svg && pdf).toBeTruthy();
    const size = Number(qrLine![1].replace(",", "."));
    const box = { x: Number(qrLine![2].replace(",", ".")) - 1, y: 297 - Number(qrLine![3].replace(",", ".")) - 1, w: size + 2, h: size + 2 };
    const fromSvg = decodeQrMatrix(matrixFromFills(readSvgPage(new TextDecoder().decode(svg!.data)).fills, box));
    expect(fromSvg.text).toBe(URL1);
    expect(fromSvg.ecc).toBe("M");
    const pages = await readPdfPages(pdf!.data);
    const fromPdf = decodeQrMatrix(matrixFromFills(pages[0].fills, box));
    expect(fromPdf.text).toBe(URL1);
    // R19: PDF přečtené zpět odpovídá listu i s QR (čáry / plošky sedí)
    expect(at(7).some((e) => e.code === "drawing.output-verified")).toBe(true);
    // smazat: QR z listu zmizí
    const files2 = memoryFileSink();
    const r2 = await runScript(new MemoryWorkspace(), [...script.slice(0, 4), "výkres qr smazat", "výkres export svg"].join("\n"), { ...host, files: files2 });
    expect(r2.entries.some((e) => e.line === 5 && e.level !== "error" && /odebrán/.test(e.text))).toBe(true);
    const svg2 = [...files2.files.values()].find((f) => f.file.name.endsWith(".svg"));
    expect(() => matrixFromFills(readSvgPage(new TextDecoder().decode(svg2!.data)).fills, box)).toThrow(/moduly QR/);
  });

  it("list s kótou k potvrzení (R23): popisek QR „K POTVRZENÍ“ (A21)", async () => {
    forgetQrTarget();
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Deska P"', "kvádr 60 40 10", "výkres A3 na šířku pohledy přední,horní", "kóta a1 doplní zákazník", `výkres qr odkaz "${URL1}"`, "výkres export svg"].join("\n"), host);
    expect(r.entries.filter((e) => e.line === 5 && e.level === "error")).toEqual([]);
    const svg = [...(host.files as ReturnType<typeof memoryFileSink>).files.values()].find((f) => f.file.name.endsWith(".svg"));
    const texts = readSvgPage(new TextDecoder().decode(svg!.data)).texts.map((t) => t.s);
    expect(texts.some((t) => /QR · K POTVRZENÍ/.test(t)), texts.filter((t) => /QR/.test(t)).join("|")).toBe(true);
  });
}, 600_000);
