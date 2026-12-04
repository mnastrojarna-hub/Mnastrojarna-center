/**
 * Vlna 24 kolo 4 – souhra stop při integraci, druhá část (vr × vp × v × Chytré kóty), se skutečným jádrem cestou textu:
 *
 *  - Chytrá kóta stejných roztečí „2× 15 (=30)“ není ručně přepsaný text (R13 – závorka „(=celkem)“ se dřív odebrala
 *    s koncovou „)“ pomocné kóty a kóta vypadla z kontroly → ✗ a export odmítnut u každého dílu se vzorem děr);
 *  - kapsa se zaoblením R4 zespodu (tahák: `skica XY: …` → `vysunout 4 odebrat`) a vzor děr Ø6: `výkres dokótovat`
 *    doplní R4 i polohy (zapne skryté hrany, jen když pomohou) – dřív ⚠ R8 „nejde doplnit automaticky“;
 *  - kontrolní výkres předlohy (R12) není výrobní list: brána tabulek R22 (tabulka ozubení) se na něj nevztahuje;
 *  - konec délkové kóty Ø se přichytí k hraně jen tehdy, když pata NEMĚNÍ měřenou souřadnici (R15b × TG2-VYK-48).
 */
import fs from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { dimAffixes } from "../dim-tol";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import type { DrawingAnnotation } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/** prázdný bílý PNG („fotografie“ předlohy) bez knihoven */
function whitePng(w: number, h: number): Uint8Array {
  const table = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Uint8Array) => {
    let c = 0xffffffff;
    for (const x of b) c = table[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "latin1"), Buffer.from(data)]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 3 + 1) * h, 255);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]));
}

describe("souhra kola 4 (2. část) – R13 roztečí, dokótovat kapsy zespodu, kontrolní výkres", () => {
  it("R13: „2× 15 (=30)“ (počet × rozteč = celkem) není přepis; nesedící celkem a cizí číslice ano", () => {
    const dim = (prefix: string, suffix: string): DrawingAnnotation => ({ id: "x", view: "top", type: "dim", kind: "vertical", a: [70, -15], b: [70, -30], offset: 10, prefix, suffix }) as DrawingAnnotation;
    expect(dimAffixes(dim("2× ", " (=30)"), 15).stray).toEqual([]);
    expect(dimAffixes(dim("(2× ", " (=30))"), 15).stray).toEqual([]);
    expect(dimAffixes(dim("2× ", " (=31)"), 15).stray).not.toEqual([]);
    expect(dimAffixes(dim("", "0"), 15).stray).not.toEqual([]);
  });

  describe("se skutečným jádrem", async () => {
    setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
    const { inProcessTransport } = await import("../kernel-inprocess");
    const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
    await kernel.init();
    afterEach(() => clearDrawingMemo());
    const run = async (lines: string[], inputs: Record<string, Uint8Array> = {}) => {
      const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() };
      const r = await runScript(new MemoryWorkspace(), lines.join("\n"), host);
      const at = (line: number) => r.entries.filter((e) => e.line === line || (e as { lines?: number[] }).lines?.includes(line));
      return { r, host, txt: formatConsole(r), at };
    };
    const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

    it("kapsa R4 zespodu + vzor děr Ø6: dokótovat doplní R4 i polohy, R8 úplné, PDF zapsáno (ne HOTOVO nad neověřeným obrysem)", async () => {
      const lines = [
        'nový díl "Deska kapsa"',
        "kvádr 100 60 10",
        "skica XY: úsečka 10 15 50 15; úsečka 50 15 50 45; úsečka 50 45 10 45; úsečka 10 45 10 15",
        "zaoblit roh e1 e2 4",
        "zaoblit roh e2 e3 4",
        "zaoblit roh e3 e4 4",
        "zaoblit roh e4 e1 4",
        "skica dokončit",
        "vysunout 4 odebrat",
        "díra 6 skrz v 70 15",
        "pole 3 rozteč 15 směr Y",
        "výkres A3 měřítko 1:1 pohledy přední,horní",
        "výkres dokótovat",
        "výkres stav",
        "výkres export pdf",
      ];
      const { r, host, txt, at } = await run(lines);
      expect(txt).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
      expect(txt).toMatch(/4× R4/);
      expect(txt).not.toMatch(/nejde doplnit automaticky/);
      expect(txt).not.toMatch(/ručně přepsan[ýá] (text|hodnota) kóty/);
      expect(r.entries.filter((e) => e.code === "drawing.dims-incomplete"), txt).toEqual([]);
      expect(at(15).filter((e) => e.level === "error"), txt).toEqual([]);
      expect(pdfs(host.files).length, txt).toBe(1);
    }, 300_000);

    it("kontrolní výkres předlohy kola (R12) bez tabulky ozubení: export kontrolního listu neodmítne brána R22", async () => {
      const lines = [
        'nový díl "Kolo K"',
        "kolo čelní m 2 z 24 b 20 díra 20",
        'předloha "foto.png"',
        'předloha položka kóta "Ø52"',
        "výkres A3",
        "výkres dokótovat",
        "předloha kontrolní výkres",
        "výkres tabulka ozubení ne",
        "výkres stav",
        "výkres export pdf",
      ];
      const { r, txt, at } = await run(lines, { "foto.png": whitePng(200, 150) });
      expect(r.entries.filter((e) => e.code === "drawing.gear-table-missing" && e.level === "error"), txt).toEqual([]);
      for (const ln of [9, 10]) expect(at(ln).filter((e) => e.level === "error" && /dims-incomplete|arc-center|dim-chain|gear-table/.test(e.code ?? "")), txt).toEqual([]);
    }, 300_000);
  });
});
