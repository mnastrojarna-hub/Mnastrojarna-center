/** BD28-15 se skutečným jádrem: ruční hodnota na listu proti změně v modelu – nic se nepřepíše bez rozhodnutí. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { annTolerance } from "../dim-complete";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { sheetsBehind } from "../w28bezvykresu/sheet-state";
import { cleanTol, direction } from "./sheet-tols";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const PART = `nový díl "Přípravek"
kvádr 80 50 20
válec 16 15 v 40 25 20
díra 10 skrz v 15 15 20
díra 12 skrz v 65 35 20
tolerance plocha "Díra 1" H7
tolerance plocha "Díra 2" H7 Ra 0,8
výkres auto`;

describe("model × list", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = () => {
    const ws = new MemoryWorkspace();
    const host = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc }; } };
  };
  const tols = (d: CadDoc) => d.drawings![0].annotations.map((a) => cleanTol(annTolerance(a))).filter(Boolean).sort();

  it("ruční hodnotu na listu změna modelu nepřepíše a řekne obě hodnoty; ostatní údaje převezme", async () => {
    const { run } = start();
    const a = await run(PART);
    expect(tols(a.doc)).toEqual(["H7", "H7"]);
    expect(Object.values(a.doc.drawings![0].basis!.tols!).sort()).toEqual(["H7", "H7", "Ra 0,8"]);
    const b = await run('výkres tolerance a6 H8\ntolerance plocha "Díra 1" H6\ntolerance plocha "Díra 2" H6\nvýkres aktualizovat tolerance');
    expect(b.txt).toMatch(/Díra 1 · Ø10: výkres H8, model H6/);
    expect(tols(b.doc)).toEqual(["H6", "H8"]);
    expect(sheetsBehind(b.doc)).toEqual([0]);
  }, 240_000);
  it("tolerance zrušená v modelu zmizí z kóty", async () => {
    const { run } = start();
    await run(PART);
    const b = await run('tolerance plocha zrušit "Díra 1"\nvýkres aktualizovat tolerance');
    expect(tols(b.doc)).toEqual(["H7"]);
    expect(sheetsBehind(b.doc)).toEqual([]);
  }, 240_000);
  it("směr změny podle společného základu", () => {
    expect(direction("H8", "H7", "H7")).toBe("sheet");
    expect(direction("H7", "H8", "H7")).toBe("model");
    expect(direction("H6", "H8", "H7")).toBe("ask");
    expect(direction("H6", "H8", undefined)).toBe("ask");
    expect(direction("H7", "", "H7")).toBe("ask");
    expect(direction("", "h6", undefined)).toBe("model");
    expect(cleanTol("H7 (+0,015/0)")).toBe("H7");
    expect(cleanTol("±0,02")).toBe("±0,02");
  });
});
