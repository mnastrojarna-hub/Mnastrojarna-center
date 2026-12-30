/** Tolerance strojově čitelně ve STEP AP242 (BD28-06): zápis, zpětné čtení, ohlášení chybějícího a soubor bez údajů beze změny. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifyExport } from "../engine/files";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { readStepPaint } from "../w27barvy/step-paint";
import { readStepLegend } from "./legend-step";
import { planKeys, pmiPlan } from "./pmi-plan";
import { readPmi } from "./pmi-read";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
/** kam uložit vzorky pro nezávislou čtečku (jinak se nic neukládá) */
const KEEP = process.env.PMI_OUT;
/** smyšlený přípravek: deska, čep, dvě díry, závit */
const PART = `nový díl "Přípravek"
kvádr 80 50 20
válec 16 15 v 40 25 20
díra 10 skrz v 15 15 20
díra 10 skrz v 65 35 20
díra M8 skrz v 15 38 20`;
const FACTS = `tolerance plocha spodní základna A dosedací Ra 1,6 rovinnost 0,02
tolerance plocha levá základna B kolmost 0,03 A
tolerance plocha přední základna C
tolerance plocha "Díra 1" H7 Ra 0,8 poloha Ø0,1 A B C
tolerance plocha "Díra 2" H7 poloha Ø0,1Ⓜ A B C
tolerance plocha "Díra 3" M8-6G
tolerance plocha pravá ±0,05 rovnoběžnost 0,04 B
tolerance obecná ISO 2768-mK Ra 3,2`;

describe("STEP AP242 s tolerancemi – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = () => {
    const ws = new MemoryWorkspace();
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc, file: [...host.files.files.values()].at(-1)?.data }; } };
  };
  const latin = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
  const keep = (name: string, b: Uint8Array) => KEEP && fs.writeFileSync(path.join(KEEP, name), b);
  const shaftFace = async (d: CadDoc) => (await kernel.topology(d))!.faces.find((f) => f.cyl && !f.cyl.inner)!.index + 1;

  it("všechny údaje jsou v souboru, navázané na správné plochy, s barvami a legendou; tvar zůstal", async () => {
    const { run } = start();
    const a = await run(`${PART}\n${FACTS}\nbarvy podle tolerancí`);
    expect(a.txt).not.toMatch(/^✗/m);
    const f = await shaftFace(a.doc);
    const b = await run(`tolerance plocha F${f} +0,01/-0,02 souosost Ø0,05 A válcovitost 0,01\nexport step`);
    expect(b.txt).not.toMatch(/^✗/m);
    expect(b.txt).toContain("STEP AP242");
    expect(b.txt).toMatch(/tolerance čitelné strojem: \d+, jako text: \d+/);
    expect(b.r.entries.some((e) => e.code === "out.pmi-missing")).toBe(false);
    const bytes = b.file!;
    keep("pripravek.step", bytes);
    const read = readPmi(bytes);
    const faces = (await kernel.topology(b.doc))!.faces;
    const want = planKeys(pmiPlan(b.doc, faces)).map((k) => k.key);
    expect([...read.keys].sort()).toEqual([...want].sort());
    const has = (re: RegExp) => expect(read.keys.some((k) => re.test(k)), `${re}\n${read.keys.join("\n")}`).toBe(true);
    has(/diameter 10 H7 hole$/);
    has(/diameter 16 -0\.02\.\.0\.01$/);
    has(/distance 80 from F\d+ -0\.05\.\.0\.05$/);
    has(/position Ø0\.1 A B C$/);
    has(/position Ø0\.1\(M\) A B C$/);
    has(/coaxiality Ø0\.05 A$/);
    has(/perpendicularity 0\.03 A$/);
    has(/Ra 0\.8$/);
    has(/text thread: M8-6G$/);
    has(/^part text general tolerance: ISO 2768-mK$/);
    expect(read.keys.filter((k) => /datum [ABC]$/.test(k)).length).toBe(3);
    // hlavička AP242, barvy a legenda zůstaly
    expect(latin(bytes)).toContain("FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'))");
    expect(latin(bytes)).not.toContain("AUTOMOTIVE_DESIGN");
    expect(readStepLegend(bytes).length).toBeGreaterThan(3);
    expect(Object.keys(readStepPaint(bytes)?.faces ?? {}).length).toBeGreaterThan(3);
    // tvar: jádro soubor načte jako platný díl téhož objemu
    const s = await kernel.exportStats(b.doc, bytes, "step", true);
    expect(s.file.validExact).toBe(true);
    expect(Math.abs(s.file.volume - s.model.volume)).toBeLessThan(1e-3);
    expect(s.pmi).toMatchObject({ missing: [], lost: [] });
  }, 240_000);

  it("chybějící údaj kontrola ohlásí", async () => {
    const { run } = start();
    const a = await run(`${PART}\n${FACTS}\nexport step`);
    const cut = new TextEncoder().encode(latin(a.file!).replace(/#\d+ = PERPENDICULARITY_TOLERANCE[^\n]*\n/, ""));
    const c = await verifyExport(kernel, a.doc, cut, "step");
    expect(c).toMatchObject({ ok: false, code: "out.pmi-missing", level: "warn" });
    expect(c.line).toContain("perpendicularity 0.03 A");
  }, 240_000);

  it("sestava řekne, že tolerance dílů nenese", async () => {
    const { run } = start();
    const a = await run(`${PART}\ntolerance plocha "Díra 1" H7`);
    const asm = { ...a.doc, name: "S", kind: "assembly", features: [], functional: undefined, components: [{ id: "c1", name: "P", source: { kind: "part", doc: a.doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }], mates: [] } as unknown as CadDoc;
    const bytes = new Uint8Array(await kernel.exportFile(asm, "step"));
    expect((await verifyExport(kernel, asm, bytes, "step")).line).toContain("tolerance dílů soubor sestavy nenese");
  }, 240_000);

  it("údaj bez základny a společná základna: nejisté jde jako text, jisté sémanticky", async () => {
    const { run } = start();
    const a = await run(`${PART}
tolerance plocha spodní základna A
tolerance plocha levá základna B
tolerance plocha "Díra 1" H8 poloha Ø0,2 A-B
tolerance plocha horní rovnoběžnost 0,1 D
tolerance plocha zadní +0,1/0
export step`);
    const k = readPmi(a.file!).keys;
    keep("smes.step", a.file!);
    expect(k.some((x) => /position Ø0\.2 A-B$/.test(x)), k.join("\n")).toBe(true);
    expect(k.some((x) => /text geometrical tolerance: parallelism 0,1 D$/.test(x))).toBe(true);
    expect(k.some((x) => /text tolerance: \+0,1\/0$/.test(x))).toBe(true);
    expect(a.r.entries.some((e) => e.code === "out.pmi-missing")).toBe(false);
  }, 240_000);

  it("díl bez údajů: tentýž soubor AP214; dvě tělesa: údaje na správném z nich", async () => {
    const { run } = start();
    const a = await run(`${PART}\nexport step`);
    expect(latin(a.file!)).toContain("AUTOMOTIVE_DESIGN");
    expect(a.txt).toContain("STEP AP214");
    const again = await kernel.exportFile({ ...a.doc, mbd: { dismissed: ["x"] } }, "step"); // odmítnuté návrhy nejsou údaj do souboru
    const data = (b: Uint8Array) => latin(b).slice(latin(b).indexOf("DATA;")).replace(/\s*ENDSEC[\s\S]*$/, "").replace(/(translator [\d.]+) \d+/g, "$1"); // pořadové číslo zápisu jádra
    expect(data(new Uint8Array(again))).toBe(data(a.file!));
    const { run: run2 } = start();
    const b = await run2(`nový díl "Dva"\nkvádr 20 20 10\nkvádr 20 20 10 nové těleso v 50 0 0\ndíra 6 skrz v 60 10 10`);
    const faces = (await kernel.topology(b.doc))!.faces;
    const hole = faces.find((f) => f.cyl)!;
    const c = await run2(`tolerance plocha F${hole.index + 1} H7\nexport step`);
    keep("dva.step", c.file!);
    expect(readPmi(c.file!).keys).toEqual([`F${hole.index + 1} diameter 6 H7 hole`]);
  }, 240_000);
});
