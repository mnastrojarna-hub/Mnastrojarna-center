/** Měření dílu bez výkresu se skutečným jádrem (BD28-10): znaky, meze, vyhodnocení, protokol. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readPdfPages } from "../drawing-readback";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { modelRev } from "../engine/result-key";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { charsOf, limitsText } from "./measure";
import { BAD_COLOR, measureColors, OK_COLOR } from "./measured";
import { viewColors } from "./paint";
import { parseMbdLine } from "./parse";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
/** smyšlená deska */
const PART = `nový díl "Upínací deska"
kvádr 120 80 25
díra 10 skrz v 15 15 25
díra 10 skrz v 105 65 25
díra závit M8 hloubka 16 v 60 12 25
tolerance plocha "Díra 1" H7 poloha Ø0,1 A
tolerance plocha "Díra 2" H7
tolerance plocha spodní základna A rovinnost 0,02 Ra 1,6
tolerance plocha levá základna B
tolerance plocha pravá +0,05/-0,02
tolerance obecná ISO 2768-mK Ra 3,2`;

it("rozbor příkazů ve třech jazycích", () => {
  const want = { kind: "mbd", op: "measure", act: "add", piece: 2, vals: [{ no: "3.1", v: 10.012 }, { no: "4", v: true }, { no: "5", v: null }] };
  for (const s of ["naměřeno 3.1 10,012 4 ok 5 smazat kus 2", "measured 3.1 10.012 mm 4 pass 5 delete piece 2", "gemessen 3.1 10,012 4 gut 5 löschen teil 2"]) expect(parseMbdLine(s), s).toEqual(want);
  for (const s of ["měřicí protokol", "měřící protokol seznam", "inspection report", "messprotokoll"]) expect(parseMbdLine(s), s).toEqual({ kind: "mbd", op: "measure", act: "list" });
  expect(parseMbdLine("messprotokoll farben aus")).toEqual({ kind: "mbd", op: "measure", act: "show", on: false });
  for (const s of ["naměřeno", "naměřeno 1", "naměřeno 1 deset", "naměřeno 1 10 1 11", "naměřeno 1 10 kus", "naměřeno 1 10 kus 0", "měřicí protokol xls"]) expect(() => parseMbdLine(s), s).toThrow();
  expect(parseMbdLine("měřit díry")).toBeNull();
});

describe("měření – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const ws = new MemoryWorkspace();
  const files = memoryFileSink();
  const host: EngineHost = { kernel, files, inputs: memoryFileSource({}), now: () => Date.now() };
  const run = async (s: string) => { const r = await runScript(ws, s, host); return { txt: formatConsole(r), doc: ws.present() as CadDoc }; };
  const chars = async (d: CadDoc) => charsOf(d, (await kernel.topology({ ...d, activeBody: undefined }))!.faces);
  const read = async (n: RegExp) => { const l = [...files.files.keys()].filter((x) => n.test(x)); return files.files.get(l[l.length - 1])!.data; };

  it("znaky, meze a vyhodnocení; změna tolerance hodnoty vyhodnotí znovu, změna tvaru je odloží", async () => {
    const a = await run(PART);
    expect(a.txt).not.toMatch(/^\s*✗/m);
    const rev = modelRev(a.doc);
    const c = await chars(a.doc);
    expect(c.map((x) => [x.no, x.what, limitsText(x)])).toEqual([
      // pozice 1 je základna B – sama se neměří
      ["2.1", "Ra 1,6", "max. 1,6"],
      ["2.2", "rovinnost 0,02", "max. 0,02"],
      ["3", "120 +0,05/-0,02 od základny B", "119,98 … 120,05"],
      ["4.1", "Ø10 H7", "10 … 10,015"],
      ["4.2", "poloha Ø0,1 A", "max. 0,1"],
      ["5", "závit M8-6H – kalibr", ""],
      ["6", "Ø10 H7", "10 … 10,015"],
    ]);
    // meze platí včetně krajních hodnot
    const b = await run("naměřeno 2.1 1,6 2.2 0,01 3 120,05 4.1 10,015 4.2 0,04 5 ok 6 10,016");
    expect(b.txt).toMatch(/NEVYHOVUJE – znaky 6/);
    expect(modelRev(b.doc)).toBe(rev); // měření není změna modelu
    const colors = measureColors(b.doc)!;
    const face = (no: string) => c.find((x) => x.no === no)!.faces[0];
    expect([face("4.1"), face("6")].map((f) => colors[f])).toEqual([OK_COLOR, BAD_COLOR]);
    expect(viewColors(b.doc)).toBeUndefined(); // do STEP barvy výsledku nejdou
    // volnější tolerance: táž hodnota vyhoví
    const d = await run('tolerance plocha "Díra 2" H8\nměřicí protokol');
    expect(d.txt).toMatch(/kus 1: VYHOVUJE/);
    expect(measureColors(d.doc)![face("6")]).toBe(OK_COLOR);
    // druhý kus nedoměřený
    const e = await run("naměřeno 4.1 10,002 kus 2\nměřicí protokol pdf\nměřicí protokol csv");
    expect(e.txt).toMatch(/kus 2: nezměřeno 6 z 7/);
    const text = (await readPdfPages(await read(/mereni\.pdf$/))).flatMap((p) => p.texts.map((t) => t.s)).join(" | ");
    for (const w of ["Měřicí protokol", "120 +0,05/-0,02 od základny B", "120,05", "prošel", "kus 2"]) expect(text).toContain(w);
    const csv = new TextDecoder().decode(await read(/mereni\.csv$/));
    expect(csv).toContain("4.1;Ø10 H7;10;10,015;mm;");
    // nesmysly
    const x = await run("naměřeno 5 8,1\nnaměřeno 4.1 ok\nnaměřeno 9 1\nnaměřeno 2.1 -1");
    expect(x.txt.match(/^✗/gm)).toHaveLength(4);
    expect((await run("naměřeno 4.1 1,0012 kus 3")).txt).toMatch(/zkontrolujte zápis/);
    // jiný tvar: hodnoty neplatí, protokol se z nich nevydá
    const f = await run('upravit "Kvádr 1" size.2=30\nměřicí protokol pdf');
    expect(measureColors(f.doc)).toBeNull();
    expect(f.txt).toMatch(/změřte ho znovu/);
    const g = await run("naměřeno 4.1 10,001");
    expect(Object.values(g.doc.mbd!.measured!.vals)).toEqual([[10.001]]);
    expect((await run("měřicí protokol smazat vše")).doc.mbd?.measured).toBeUndefined();
  }, 240_000);
});
