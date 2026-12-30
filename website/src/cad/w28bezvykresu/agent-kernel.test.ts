/** Agent a díl bez výkresu (BD28-14): cíl Ø u tolerance, značky z modelu na výkrese vně materiálu, zadání proti modelu. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import type { CadDoc } from "../types";
import { modelTols, tolFindings } from "../w25a21f/brief-tol";
import { badLead } from "../w27vykres/lead";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("agent bez výkresu – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = () => {
    const ws = new MemoryWorkspace();
    const host = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return async (s: string) => ({ txt: formatConsole(await runScript(ws, s, host)), doc: ws.present() as CadDoc });
  };
  const DIL = 'nový díl "Kus"\nkvádr 80 50 20\nválec 16 15 v 40 25 20\ndíra 10 skrz v 15 15 20\ndíra 10 skrz v 65 35 20\ndíra 16 skrz v 65 12 20';

  it("tolerance plocha Ø… : díry a čep rozliší velikost písmene uložení, neznámý průměr je chyba", async () => {
    const run = start();
    const a = await run(`${DIL}\ntolerance plocha Ø10 H7\ntolerance plocha Ø16 h6\ntolerance plocha Ø16 H8`);
    expect(a.txt).not.toMatch(/^\s*✗/mu);
    const t = modelTols(a.doc).map((x) => `${x.d} ${x.tol}`).sort();
    expect(t).toEqual(["10 H7", "10 H7", "16 H8", "16 h6"]);
    expect((await run("tolerance plocha Ø33 H7")).txt).toMatch(/✗.*33/u);
    // zadání se porovná s modelem, i když výkres není
    expect(tolFindings(["díry Ø10 H7"], a.doc, [])).toEqual([]);
    expect(tolFindings(["díry Ø10 G7"], a.doc, [])).toEqual([expect.objectContaining({ kind: "mismatch" })]);
  }, 60_000);

  it("drsnost a rovinnost spodku příruby stojí na výkrese venku: odkaz nevede šrafami ani přes vlastní text", async () => {
    const run = start();
    const { doc, txt } = await run('nový díl "Příruba"\nválec 160 20\nválec 80 30 v 0 0 20\ndíra 50 skrz v 0 0\ndíra 14 skrz polárně Ø125 0\npole kruhové 6\ntolerance plocha spodní Ra 0,8 rovinnost 0,02\ntolerance plocha Ø50 H7\nvýkres z modelu\nvýkres stav');
    expect(txt).not.toMatch(/^\s*✗|drawing\.overlap/mu);
    const s = doc.drawings![0];
    const marks = (s.annotations ?? []).filter((a) => a.type === "gdt" || (a.type === "roughness" && !!a.src));
    expect(marks.map((a) => a.type).sort()).toEqual(["gdt", "roughness"]);
    const res = await kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s));
    for (const a of marks) expect(badLead(res, a), a.type).toBe(false);
    // dvě značky téže plochy míří do různých bodů
    const [p, q] = marks.map((a) => ("leader" in a && a.leader) || (a as { at: [number, number] }).at);
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(1);
  }, 90_000);
});
