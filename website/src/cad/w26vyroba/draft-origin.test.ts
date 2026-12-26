/**
 * Vlna 26 (N19-20, hlášení z fronty): `mncad overit` tisku samostatného 2D výkresu vracelo origin.mismatch „přehraný model nemá
 * list výkresu“, ač výkres vznikl v zakázce jedním během. Kontroluje se tisk PDF i DXF, s rozvržením i bez, a že cizí soubor neprojde.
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
import { draftFromFile, dwgProperty } from "../draft/io/files";
import { crc32 } from "../formats/zip";
import { dxfOriginOf, pdfOriginOf, type Origin } from "../provenance";
import { fileOriginOf, ORIGIN_PROP, stampPng } from "./origin-file";

const ROOT = path.resolve(__dirname, "../../..");
const DRAW = ["2d obdélník 0,0 80,50", "2d kružnice 20,25 6", '2d text 5,60 5 0 "Bez rysek a otlaků"', "2d kóta-lineární 0,0 80,0 40,-15", "2d rozvržení nové Vyroba A3"];

/** 1 × 1 px */
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

describe("původ samostatného 2D výkresu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(ROOT, "public/fonts", name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? path.join(ROOT, "node_modules/replicad-opencascadejs/dist/replicad_single.wasm") : f) }));
  await kernel.init();
  const host = (inputs: Record<string, Uint8Array> = {}) => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() }) as EngineHost & { files: ReturnType<typeof memoryFileSink> };
  const make = async (lines: string[]) => {
    const h = host();
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), h);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    return Object.fromEntries([...h.files.files.values()].map((f) => [f.file.name, f.data]));
  };
  const pick = (f: Record<string, Uint8Array>, ext: string) => Object.keys(f).find((n) => n.endsWith(ext))!;
  const verify = async (f: Record<string, Uint8Array>, out: string, journal: string) => formatRun(await runReport(new MemoryWorkspace(), `zakázka ověřit "${out}" "${journal}"`, host(f)), { protocol: "full" });
  const JOB = ['zakázka začít "Kryt"', '2d nový "Kryt" mm', ...DRAW];

  it("tisk PDF i export DXF z jednoho běhu jsou nativní", async () => {
    const f = await make([...JOB, "2d tisk rozvržení Vyroba", "2d export dxf", "uložit"]);
    const [pdf, dxf, mn] = [pick(f, ".pdf"), pick(f, ".dxf"), pick(f, ".mncad")];
    expect(pdfOriginOf(f[pdf])?.kind).toBe("native");
    expect(dxfOriginOf(new TextDecoder().decode(f[dxf]))?.kind).toBe("native");
    for (const o of [pdf, dxf, mn]) {
      const t = await verify(f, o, mn);
      expect(t, o).toMatch(/verdict=native/);
      expect(t, o).not.toMatch(/✗|origin\.(mismatch|not-latest)/);
    }
  }, 200_000);

  it("tisk z modelu bez rozvržení a zakázka začatá až po založení výkresu", async () => {
    const f = await make(['2d nový "Kryt" mm', 'zakázka začít "Kryt"', ...DRAW.slice(0, 4), "2d tisk model A4", "uložit"]);
    const t = await verify(f, pick(f, ".pdf"), pick(f, ".mncad"));
    expect(t).not.toMatch(/origin\.mismatch/);
  }, 200_000);

  it("výkres změněný po tisku = není poslední revize, cizí tisk = nesoulad", async () => {
    const f = await make([...JOB, "2d tisk rozvržení Vyroba", "2d export dxf", "2d kružnice 60,25 9", "uložit"]);
    const mn = pick(f, ".mncad");
    for (const o of [pick(f, ".pdf"), pick(f, ".dxf")]) expect(await verify(f, o, mn), o).toMatch(/origin\.not-latest/);
    const g = await make(['zakázka začít "Jiný"', '2d nový "Jiný" mm', "2d obdélník 0,0 30,30", "2d rozvržení nové Vyroba A3", "2d tisk rozvržení Vyroba", "uložit"]);
    expect(await verify({ "cizi.pdf": g[pick(g, ".pdf")], [mn]: f[mn] }, "cizi.pdf", mn)).toMatch(/origin\.mismatch/);
  }, 200_000);

  it("PDF a DXF bez zakázky štítek nemají a dál se tisknou", async () => {
    const f = await make(['2d nový "Kryt" mm', ...DRAW, "2d tisk rozvržení Vyroba", "2d export dxf"]);
    expect(pdfOriginOf(f[pick(f, ".pdf")])?.kind ?? "undetermined").toBe("undetermined");
    expect(new TextDecoder("latin1").decode(f[pick(f, ".pdf")]).trimEnd()).toMatch(/startxref\n\d+\n%%EOF$/);
  }, 200_000);

  it("SVG, DWG a binární DXF nesou týž štítek, čtou se dál a ověří se proti deníku (vlna 27)", async () => {
    const f = await make([...JOB, "2d tisk svg rozvržení Vyroba", "2d export dwg", '2d export dxf binární název "bin"', '2d export dwg verze R2000 název "stary"', "uložit"]);
    const mn = pick(f, ".mncad");
    const [svg, bin] = [pick(f, ".svg"), "bin.dxf"];
    const dwg = Object.keys(f).find((n) => n.endsWith(".dwg") && n !== "stary.dwg")!;
    expect(fileOriginOf("svg", f[svg])?.kind).toBe("native");
    expect(fileOriginOf("dxf", f[bin])?.kind).toBe("native");
    expect(dwgProperty(f[dwg], ORIGIN_PROP)).toMatch(/origin=native/);
    expect(dwgProperty(f["stary.dwg"], ORIGIN_PROP)).toBeNull(); // R2000 vlastnosti výkresu nemá
    for (const n of [dwg, bin]) expect(draftFromFile(n, f[n]).model.entities.length, n).toBeGreaterThanOrEqual(4);
    for (const n of [svg, dwg, bin]) {
      const t = await verify(f, n, mn);
      expect(t, n).toMatch(/verdict=native/);
      expect(t, n).not.toMatch(/✗|origin\.(mismatch|not-latest)/);
    }
    // PNG vzniká jen v prohlížeči: štítek týž, poslední revizi pozná podle revize ve štítku
    const png = { ...f, "obr.png": stampPng(PNG, fileOriginOf("svg", f[svg]) as unknown as Origin) };
    expect(await verify(png, "obr.png", mn)).not.toMatch(/✗|origin\.(mismatch|not-latest)/);
    const later = await make([...JOB, "2d tisk svg rozvržení Vyroba", "2d export dwg", "2d kružnice 60,25 9", "uložit"]);
    const lmn = pick(later, ".mncad");
    const old = { ...later, "obr.png": stampPng(PNG, fileOriginOf("svg", later[pick(later, ".svg")]) as unknown as Origin) };
    for (const n of [pick(later, ".svg"), pick(later, ".dwg"), "obr.png"]) expect(await verify(old, n, lmn), n).toMatch(/origin\.not-latest/);
    // upravená kresba SVG neprojde
    const txt = new TextDecoder().decode(f[svg]);
    const bad = new TextEncoder().encode(txt.replace(/<path[^>]*\/>/, ""));
    expect(bad.length).toBeLessThan(f[svg].length);
    expect(await verify({ ...f, "zmena.svg": bad }, "zmena.svg", mn)).toMatch(/origin\.mismatch/);
  }, 240_000);

  it("PNG: štítek je platný blok tEXt hned za hlavičkou a podruhé se nezapíše", () => {
    const png = PNG;
    const o = { kind: "native", imports: [], job: "z1", journal: "0123abcd", lines: 3, rev: "r·1", geo: null, dims: null, reasons: [] } as Origin;
    const s = stampPng(png, o);
    expect(fileOriginOf("png", s)).toMatchObject({ kind: "native", job: "z1", lines: 3 });
    expect(fileOriginOf("png", png)).toBeNull();
    expect(stampPng(s, o)).toBe(s);
    const dv = new DataView(s.buffer);
    const n = dv.getUint32(33);
    expect(dv.getUint32(33 + 8 + n)).toBe(crc32(s.subarray(37, 41 + n)));
    expect([...s.subarray(33 + 12 + n)]).toEqual([...png.subarray(33)]);
  });
});
