/**
 * Vlna 25 kolo 7, N1 – QR kód v PDF musí jít NASKENOVAT, ne jen „dekódovat z obálek výplní“.
 * PDF listu se vykreslí na rastr (poppler pdftoppm, nezávislé na kódu MNCADu) a každý modul QR se zkontroluje
 * ve čtyřech čtvrtinových bodech: tmavý modul musí být tmavý celý, světlý celý světlý. Dřív PDF kreslilo moduly
 * jako trojúhelníky (pdf.ts bralo jen první tři body polygonu) – polovina každého modulu byla bílá a skener kód nepřečetl.
 * Bez pdftoppm se rastrová část přeskočí; kontrola tvaru modulů (matrixFromFills) běží vždy. Neutrální díl.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readDxfPage, readPdfPages } from "../drawing-readback";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { forgetQrTarget, rememberQrTarget } from "../share-file-verify";
import { decodeQrMatrix, matrixFromFills } from "../w25a15b/qr-decode";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const URL1 = "https://example.com/cad/s/#k=int7RASTER0123456789";
const DPI = 600;

function hasPdftoppm(): boolean {
  try {
    execFileSync("pdftoppm", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Binární PGM (P5) → šířka, výška, pixely 0–255. */
function readPgm(buf: Buffer): { w: number; h: number; px: Buffer } {
  const head: string[] = [];
  let i = 0;
  while (head.length < 4) {
    while (/\s/.test(String.fromCharCode(buf[i]))) i++;
    if (buf[i] === 0x23) {
      while (buf[i] !== 0x0a) i++;
      continue;
    }
    let t = "";
    while (!/\s/.test(String.fromCharCode(buf[i]))) t += String.fromCharCode(buf[i++]);
    head.push(t);
  }
  i++;
  expect(head[0]).toBe("P5");
  return { w: Number(head[1]), h: Number(head[2]), px: buf.subarray(i) };
}

describe("QR v PDF – vykreslený rastr = matice kódu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();

  it("moduly QR v PDF jsou vyplněné obdélníky a rastr odpovídá matici v každém čtvrtinovém bodě", async () => {
    forgetQrTarget();
    rememberQrTarget({ url: URL1, name: "Deska R", kind: "doc" });
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Deska R"', "kvádr 60 40 10", "výkres A3 na šířku pohledy přední,horní", "výkres qr", "výkres export pdf", "výkres export dxf"].join("\n"), host);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    const qrLine = /QR ([\d,]+) × \1 mm na listu v x ([\d,]+)…[\d,]+, y [\d,]+…([\d,]+)/.exec(
      r.entries.filter((e) => e.line === 4).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n"),
    );
    expect(qrLine).toBeTruthy();
    const num = (s: string) => Number(s.replace(",", "."));
    const size = num(qrLine![1]);
    const box = { x: num(qrLine![2]) - 1, y: 297 - num(qrLine![3]) - 1, w: size + 2, h: size + 2 };
    const pdf = [...host.files.files.values()].find((f) => f.file.name.endsWith(".pdf"))!;
    const page = (await readPdfPages(pdf.data))[0];
    const fills = page.fills;
    // tvar modulů (obálka nestačí) + dekódování
    const mat = matrixFromFills(fills, box);
    expect(decodeQrMatrix(mat).text).toBe(URL1);
    // DXF: moduly jako SOLID se 4 rohy (dřív trojúhelníky) – tvar i dekódování
    const dxf = [...host.files.files.values()].find((f) => f.file.name.endsWith(".dxf"))!;
    expect(dxf).toBeTruthy();
    const dxfPage = readDxfPage(new TextDecoder().decode(dxf.data), { w: page.w, h: page.h });
    expect(decodeQrMatrix(matrixFromFills(dxfPage.fills, box)).text).toBe(URL1);
    // mřížka modulů z výplní
    const rects = fills
      .map((f) => ({ x0: Math.min(...f.map((p) => p[0])), x1: Math.max(...f.map((p) => p[0])), y0: Math.min(...f.map((p) => p[1])), y1: Math.max(...f.map((p) => p[1])) }))
      .filter((q) => q.x0 >= box.x - 0.01 && q.x1 <= box.x + box.w + 0.01 && q.y0 >= box.y - 0.01 && q.y1 <= box.y + box.h + 0.01 && q.y1 - q.y0 > 0.05);
    const m = Math.min(...rects.map((q) => q.y1 - q.y0));
    const x0 = Math.min(...rects.map((q) => q.x0));
    const y0 = Math.min(...rects.map((q) => q.y0));

    if (!hasPdftoppm()) return; // rastr jen tam, kde je poppler
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-qr-raster-"));
    try {
      fs.writeFileSync(path.join(dir, "l.pdf"), pdf.data);
      execFileSync("pdftoppm", ["-r", String(DPI), "-gray", "-f", "1", "-l", "1", path.join(dir, "l.pdf"), path.join(dir, "p")]);
      const pgm = fs.readdirSync(dir).find((f) => f.endsWith(".pgm"))!;
      const img = readPgm(fs.readFileSync(path.join(dir, pgm)));
      const k = img.w / page.w; // px na mm (rastr = celý list)
      const at = (xmm: number, ymm: number) => img.px[Math.round(ymm * k) * img.w + Math.round(xmm * k)];
      const wrong: string[] = [];
      for (let row = 0; row < mat.length; row++)
        for (let col = 0; col < mat.length; col++)
          for (const [fx, fy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
            const v = at(x0 + (col + fx) * m, y0 + (row + fy) * m);
            if (mat[row][col] ? v > 96 : v < 160) wrong.push(`${row},${col}@${fx},${fy}=${v}`);
          }
      expect(wrong.slice(0, 10), `${wrong.length} vzorků nesedí`).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}, 600_000);

