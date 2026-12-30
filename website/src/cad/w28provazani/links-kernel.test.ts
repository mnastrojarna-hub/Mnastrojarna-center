/** BD28-15 až 18 se skutečným jádrem: nabídka se starou a novou hodnotou, výběr, rozpor, vydaná revize a soubory. */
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
import { outdated } from "./links";
import { lastPlan } from "./plan";
import { cleanTol } from "./sheet-tols";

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

/** výkres, který projde branou exportu: deska bez čepu, polohy funkčních děr s tolerancí */
const READY = `${PART.replace(/válec.*\n/, "")}
výkres tolerance a1 ±0,1
výkres tolerance a2 ±0,1
výkres tolerance 35 ±0,1
výkres tolerance 65 ±0,1`;

describe("aktualizovat výstupy", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = (files: Record<string, Uint8Array> = {}) => {
    const ws = new MemoryWorkspace();
    const host = { kernel, files: memoryFileSink({ replace: true }), inputs: memoryFileSource(files), now: () => Date.now() };
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc, rows: lastPlan()?.rows ?? [] }; } };
  };
  const onSheet = (d: CadDoc) => d.drawings![0].annotations.map((a) => cleanTol(annTolerance(a))).filter((t) => /^H/.test(t)).sort();
  const inModel = (d: CadDoc) => (d.functional ?? []).filter((m) => m.kind === "functional").map((m) => m.tol);
  const names = (h: { files: ReturnType<typeof memoryFileSink> }) => [...h.files.files.keys()];

  it("tolerance změněná na výkresu se nabídne do modelu; výpis nic nezmění, vše ji převezme i s druhou dírou beze změny", async () => {
    const { run } = start();
    await run(PART);
    const t = await run("výkres tolerance a6 H8");
    expect(t.r.entries.find((e) => e.code === "outputs.outdated")?.text).toContain("Díra 1 · Ø10: výkres List 1 má H8, model H7");
    const a = await run("aktualizovat výstupy");
    expect(a.txt).toMatch(/1\. ⚠ Díra 1 · Ø10 \(výkres List 1\): do modelu H7 → H8/);
    expect(inModel(a.doc)).toEqual(["H7", "H7"]);
    const b = await run("aktualizovat výstupy vše");
    expect(inModel(b.doc)).toEqual(["H8", "H7"]);
    expect(onSheet(b.doc)).toEqual(["H7", "H8"]);
    expect(outdated(b.doc)).toEqual([]);
    const c = await run("aktualizovat výstupy");
    expect(c.txt).toContain("odpovídají modelu");
  }, 240_000);

  it("rozpor: obě hodnoty, bez rozhodnutí zůstane; rozhodne člověk", async () => {
    const { run } = start();
    await run(PART);
    const a = await run('výkres tolerance a6 H8\ntolerance plocha "Díra 1" H6\naktualizovat výstupy vše');
    expect(a.txt).toMatch(/rozpor – model H6, výkres H8/);
    expect(onSheet(a.doc)).toEqual(["H7", "H8"]);
    expect(inModel(a.doc)).toContain("H6");
    const bad = await run("aktualizovat výstupy 1");
    expect(bad.txt).toMatch(/zvolte 1=model \(H6\) nebo 1=výkres \(H8\)/);
    const b = await run("aktualizovat výstupy 1=model");
    expect(onSheet(b.doc)).toEqual(["H6", "H7"]);
    expect(outdated(b.doc)).toEqual([]);
  }, 240_000);

  it("změna modelu: kóta stará → nová, STEP i PDF znovu pod stejným názvem, jen vybrané řádky", async () => {
    const { run, host } = start();
    await run(`${READY}\nexport step\nvýkres export pdf jako "muj vykres"`);
    const c = await run('upravit "Díra 2" diameter=14');
    expect(c.r.entries.find((e) => e.code === "outputs.outdated")?.text).toMatch(/výkres List 1 je starší než model, STEP „Pripravek.step“ je starší než model.* – aktualizovat výstupy/);
    const a = await run("aktualizovat výstupy");
    expect(a.txt).toMatch(/výkres List 1: přepočítat z nynějšího modelu – .*Ø12.*→.*Ø14/);
    const only = a.rows.findIndex((r) => r.rec?.format === "step") + 1;
    const s = await run(`aktualizovat výstupy ${only}`);
    expect(names(host).at(-1)).toBe("Pripravek.step");
    expect(outdated(s.doc).map((x) => x.kind)).toEqual(["sheet", "file"]);
    const b = await run("aktualizovat výstupy vše");
    expect(names(host).at(-1)).toBe("muj vykres.pdf");
    expect(outdated(b.doc)).toEqual([]);
  }, 240_000);

  it("vydaný výkres: vše ho nechá, výběr založí revizi B a soubor vedle", async () => {
    const { run, host } = start();
    await run(`${READY}\nvýkres vydat A\nvýkres export pdf`);
    const first = names(host).at(-1)!;
    const a = await run('tolerance plocha "Díra 1" H8\naktualizovat výstupy vše');
    expect(onSheet(a.doc)).toEqual(["H7", "H7"]);
    expect(a.doc.drawings![0].issued!.rev).toBe("A");
    const b = await run("aktualizovat výstupy 1 2");
    expect(b.doc.drawings![0].issued!.rev).toBe("B");
    expect(onSheet(b.doc)).toEqual(["H7", "H8"]);
    expect(names(host).at(-1)).toBe(first.replace(".pdf", "_revB.pdf"));
    expect(names(host)).toContain(first);
  }, 240_000);

  it("DXF ze skici a z rozvinu znají zdroj a vytvoří se znovu; rozvin plochy zadá člověk", async () => {
    const { run, host } = start();
    await run('nový díl "Plech"\nskica XY\nobdélník 60 40 roh 0 0\nvysunout 3\nskica export dxf jako "obrys"\nrozvin kužel d1=400 d2=200 h=300 t=1\nrozvin export dxf');
    const a = await run('upravit "Vysunutí 1" distance=5');
    const recs = a.doc.outputs!;
    expect(recs.map((r) => [r.what, r.src?.name, !!r.src?.cmd])).toEqual([["sketch", expect.stringMatching(/Skica/), true], ["sketch", expect.stringMatching(/Kužel/), true]]);
    const was = [...host.files.files.values()].map((f) => f.data);
    const b = await run("aktualizovat výstupy vše");
    expect(outdated(b.doc)).toEqual([]);
    expect(names(host).length).toBe(was.length);
    expect(b.txt).toMatch(/updated=2|Aktualizováno \(2\)/);
  }, 240_000);

  it("cizí DXF se jen porovná: po změně modelu nabídne rozdíl a soubor zůstane", async () => {
    const src = start();
    await src.run(`${READY}\nvýkres export dxf jako "zakaznik"`);
    const dxf = src.host.files.files.get("zakaznik.dxf")!.data;
    const { run, host } = start({ "zakaznik.dxf": dxf });
    await run(`${READY}\npředloha "zakaznik.dxf"\npředloha pohled 1.2 = přední\npředloha kontrola kót`);
    const a = await run('upravit "Kvádr 1" size=80;50;25');
    expect(a.r.entries.find((e) => e.code === "outputs.outdated")?.text).toContain("cizí DXF „zakaznik.dxf“: model se od posledního porovnání změnil");
    const b = await run("aktualizovat výstupy foreign");
    expect(b.txt).toMatch(/1 ✓, 0 ✗, 1 bez bodu v modelu/);
    expect(names(host)).toEqual([]);
    expect(outdated(b.doc).some((x) => x.kind === "foreign")).toBe(false);
  }, 240_000);

  it("rozvin trubky zná zdroj: po změně modelu vznikne DXF i PDF znovu", async () => {
    const { run } = start();
    await run('nový díl "Trubka"\ntrubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 200 0 300\ntrubka rozvin dxf\ntrubka rozvin pdf');
    const a = await run("kvádr 10 10 10 v 500 0 0");
    expect(a.doc.outputs!.map((r) => !!r.src?.cmd)).toEqual([true, true]);
    expect(outdated(a.doc).map((x) => x.kind)).toEqual(["file", "file"]);
    const b = await run("aktualizovat výstupy vše");
    expect(b.txt).not.toMatch(/neaktualizováno/);
    expect(outdated(b.doc)).toEqual([]);
  }, 240_000);
});
