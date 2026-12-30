/** Balíček pro dílnu se skutečným jádrem (BD28-09): legenda říká totéž co model a jde zpátky přečíst. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readPdfPages } from "../drawing-readback";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { holeLines, leaflet } from "./leaflet";
import { parseMbdLine } from "./parse";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
/** smyšlená deska: průchozí díry, zahloubení, závity, drážka se zaoblenými konci (není díra) */
const PART = `nový díl "Upínací deska"
kvádr 120 80 25
díra 10 skrz v 15 15 25
díra 10 skrz v 105 65 25
díra 9 skrz v 105 15 25 zahloubení 15 9
díra závit M8 hloubka 16 v 60 12 25
díra závit M8 hloubka 16 v 60 68 25
tolerance plocha "Díra 1" H7
tolerance plocha "Díra 2" H7
tolerance plocha spodní základna A
tolerance obecná ISO 2768-mK Ra 3,2
barvy odmítnout vše`;

it("příkaz balíčku ve třech jazycích", () => {
  expect(parseMbdLine("bez výkresu balíček")).toEqual({ kind: "mbd", op: "check", step: true, pack: true });
  for (const s of ["bez výkresu balíček odkaz", "without drawing package link", "ohne zeichnung paket link"]) expect(parseMbdLine(s)).toEqual({ kind: "mbd", op: "check", step: true, pack: true, link: true });
  for (const s of ["bez výkresu balíček legenda", "without drawing package legend", "ohne zeichnung paket legende"]) expect(parseMbdLine(s)).toEqual({ kind: "mbd", op: "check", step: true, pack: true, leaf: true });
  expect(parseMbdLine("bez výkresu balíček legenda odkaz")).toEqual({ kind: "mbd", op: "check", step: true, pack: true, link: true, leaf: true });
  expect(() => parseMbdLine("bez výkresu balíček odkaz odkaz")).toThrow(/neznám/);
  expect(() => parseMbdLine("bez výkresu balíček poštou")).toThrow(/neznám/);
});

describe("balíček pro dílnu – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = () => {
    const ws = new MemoryWorkspace();
    const files = memoryFileSink();
    const host: EngineHost = { kernel, files, inputs: memoryFileSource({}), now: () => Date.now() };
    return { files, run: async (s: string) => { const r = await runScript(ws, s, host); return { txt: formatConsole(r), doc: ws.present() as CadDoc }; } };
  };

  it("bez vyžádání nevznikne žádný papír, legenda je v modelu", async () => {
    const s = start();
    const a = await s.run(`${PART}\nbez výkresu balíček`);
    expect([...s.files.files.keys()].filter((n) => /\.pdf$/.test(n))).toEqual([]);
    expect(a.txt).toContain("legenda barev (");
    const step = [...s.files.files].find(([n]) => /\.step$/.test(n))![1].data;
    const t = new TextDecoder("latin1").decode(step as Uint8Array);
    expect(t.match(/ANNOTATION_CURVE_OCCURRENCE\('MCAD legend'/g)!.length).toBeGreaterThanOrEqual(3); // text a vzorek každé barvy
    expect(t.match(/DRAUGHTING_MODEL\('MCAD legend'/g)).toHaveLength(1);
    // popisek není těleso: díl načtený zpět má stejný objem i počet ploch
    expect(a.txt).toMatch(/STEP.*(ověřen|načten|objem)|objem.*souhlasí/i);
  }, 240_000);

  it("STEP a legenda: díry, tolerance a barvy souhlasí s modelem", async () => {
    const s = start();
    const a = await s.run(`${PART}\nbez výkresu balíček legenda`);
    expect(a.txt).not.toMatch(/^\s*✗/m);
    const names = [...s.files.files.keys()];
    expect(names.filter((n) => /\.step$/.test(n))).toHaveLength(1);
    const pdf = names.find((n) => /legenda\.pdf$/.test(n))!;
    const text = (await readPdfPages(s.files.files.get(pdf)!.data)).flatMap((p) => p.texts.map((t) => t.s)).join(" | ");
    for (const w of ["Upínací deska", "ISO 2768-mK, Ra 3,2", "Ø10 H7", "M8-6H", "základna A", "skrz"]) expect(text).toContain(w);

    const topo = (await kernel.topology({ ...a.doc, activeBody: undefined }))!;
    const h = holeLines(a.doc, topo.faces);
    expect(h.map((x) => [x.n, x.what, x.depth])).toEqual([[2, "M8-6H (Ø6,8)", "16"], [2, "Ø10", "skrz"], [1, "Ø9, zahloubení Ø15 × 9", "skrz"]]);
    expect(h[2].at[0].map((v) => Math.round(v))).toEqual([105, 15, 25]);
    // spodní základna je vidět na druhém obrázku – žádná pozice nezůstane bez čísla
    const mesh = (await kernel.build(a.doc)).mesh!;
    const l = await leaflet(a.doc, topo.faces, mesh, "x.step");
    expect(l.unseen).toEqual([]);
    expect(l.pages).toHaveLength(1);
  }, 240_000);

  it("neúplné údaje balíček zastaví; hodně děr pokračuje na další straně", async () => {
    const s = start();
    const a = await s.run('nový díl "Bez údajů"\nkvádr 40 40 10\nbez výkresu balíček');
    expect(a.txt).toMatch(/✗/);
    expect([...s.files.files.keys()].filter((n) => /pdf|step/.test(n))).toEqual([]);

    const many = Array.from({ length: 60 }, (_, i) => `díra ${(3 + i * 0.1).toFixed(1)} skrz v ${10 + (i % 10) * 20} ${10 + Math.floor(i / 10) * 20} 10`);
    const b = await start().run(['nový díl "Síto"', "kvádr 200 130 10", ...many].join("\n"));
    const topo = (await kernel.topology({ ...b.doc, activeBody: undefined }))!;
    const l = await leaflet(b.doc, topo.faces, (await kernel.build(b.doc)).mesh!, "sito.step");
    expect(l.holes).toBe(60);
    expect(l.pages.length).toBeGreaterThan(1);
    for (const p of l.pages) for (const t of p.texts) expect(t.y).toBeLessThan(290);
  }, 240_000);
});
