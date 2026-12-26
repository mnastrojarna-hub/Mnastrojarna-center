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
import { dxfOriginOf, pdfOriginOf } from "../provenance";

const ROOT = path.resolve(__dirname, "../../..");
const DRAW = ["2d obdélník 0,0 80,50", "2d kružnice 20,25 6", '2d text 5,60 5 0 "Bez rysek a otlaků"', "2d kóta-lineární 0,0 80,0 40,-15", "2d rozvržení nové Vyroba A3"];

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
});
