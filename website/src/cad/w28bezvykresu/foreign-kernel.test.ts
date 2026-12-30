/** Čtení cizích modelů se skutečným jádrem (BD28-07): STEP → otevřít → barvy a tolerance zpátky na plochách. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { readDocument } from "../engine/open-file";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { pmiPlan, planKeys } from "./pmi-plan";
import { factsOf } from "./spec";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
/** smyšlený přípravek */
const PART = `nový díl "Přípravek"
kvádr 80 50 20
válec 16 15 v 40 25 20
díra 10 skrz v 15 15 20
díra 10 skrz v 65 35 20`;
const FACTS = `tolerance plocha spodní základna A dosedací Ra 1,6 rovinnost 0,02
tolerance plocha levá základna B kolmost 0,03 A
tolerance plocha "Díra 1" H7 Ra 0,8 poloha Ø0,1 A B
tolerance plocha pravá ±0,05
tolerance obecná ISO 2768-mK Ra 3,2`;

describe("cizí STEP – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = (doc?: CadDoc) => {
    const ws = new MemoryWorkspace();
    if (doc) ws.commit(doc);
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc, file: [...host.files.files.values()].at(-1)?.data }; } };
  };
  const reopen = async (bytes: Uint8Array) => readDocument({ ...start().host, inputs: memoryFileSource({ "zakaznik.step": bytes }) }, "zakaznik.step");

  it("AP242: údaje přejdou na tytéž plochy, nic se neztratí mlčky; po další úpravě se odmítne", async () => {
    const a = await start().run(`${PART}\n${FACTS}\nexport step`);
    expect(a.txt).not.toMatch(/^✗/m);
    const o = await reopen(a.file!);
    expect(o.note).toMatch(/tolerance soubor převzít/);
    const s = start(o.doc);
    const b = await s.run("tolerance soubor převzít");
    expect(b.txt).not.toMatch(/^\s*✗/m);
    const keys = async (d: CadDoc) => planKeys(pmiPlan(d, (await kernel.topology(d))!.faces)).map((k) => k.key).sort();
    expect(await keys(b.doc), b.txt).toEqual(await keys(a.doc));
    expect(b.doc.mbd?.general).toEqual({ tol: "ISO 2768-mK", ra: "Ra 3,2" });
    const c = await s.run("díra 5 skrz v 40 8 20\ntolerance soubor převzít");
    expect(c.txt).toMatch(/plochy se přečíslovaly/);
  }, 240_000);

  it("barvy: význam jedné barvy dá údaje jen dírám, rovina se vypíše", async () => {
    const a0 = await start().run(PART);
    const faces = (await kernel.topology(a0.doc))!.faces;
    const holes = faces.filter((f) => f.cyl?.inner).map((f) => f.index);
    const top = faces.find((f) => f.planar)!.index;
    const painted: CadDoc = { ...a0.doc, faceColors: Object.fromEntries([...holes, top].map((i) => [i, "#d02020"])) };
    const a = await start(painted).run("export step");
    const o = await reopen(a.file!);
    expect(Object.keys(o.doc.faceColors ?? {}).length).toBe(holes.length + 1);
    expect(o.note).toMatch(/barvy soubor/);
    const s = start(o.doc);
    expect((await s.run("barvy soubor")).txt).toMatch(/díry Ø10 · roviny: 1 → význam neznám/);
    expect((await s.run("barvy soubor převzít")).txt).toMatch(/žádná barva nemá význam/);
    const b = await s.run("barvy soubor 1 H7\nbarvy soubor převzít");
    expect(b.txt).toMatch(/se k ploše nehodí/);
    const bf = (await kernel.topology(b.doc))!.faces;
    const { facts } = factsOf(b.doc, bf);
    expect([...facts].filter(([, f]) => f.tol[0]?.text === "H7").map(([i]) => i).sort((x, y) => x - y)).toEqual(bf.filter((f) => f.cyl?.inner).map((f) => f.index).sort((x, y) => x - y));
    expect((await s.run("tolerance soubor")).txt).toMatch(/nenese tolerance/);
  }, 240_000);
});
