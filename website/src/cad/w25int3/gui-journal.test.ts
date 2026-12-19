/**
 * Vlna 25, kolo 3 – integrace (A15 myší × A10): akce GUI uvnitř zakázky se zapíše do deníku jako přírůstek skriptu
 * (cad/job-gui.ts), takže práce myší po přehrání dá NATIVNÍ; úprava starší historie nebo cizí základ NATIVNÍ nedostane.
 * Akce GUI se tu simulují tak, jak je dělá aplikace: nový stav dokumentu (prvek z dialogu) a `commit` (cad-app.tsx).
 * Syntetická geometrie, neutrální názvy.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatShort } from "../engine/protocol";
import { clearProofs } from "../provenance";
import { guiJournal, withGuiJournal } from "../job-gui";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe("deník zakázky z akcí GUI (A15 myší → NATIVNÍ)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  beforeEach(() => clearProofs());

  /** prvky, které by vytvořil dialog: stejný díl postavený bokem textem, vezmou se nové prvky na konci */
  async function dialogFeatures(base: string, add: string) {
    const ws = new MemoryWorkspace();
    await runScript(ws, `nový díl Deska\n${base}`, hostOf(), {});
    const n0 = ws.present().features.length;
    const r = await runScript(ws, add, hostOf(), {});
    const out = clone(ws.present().features.slice(n0));
    expect(out.length, formatShort(r, { budget: Infinity })).toBeGreaterThan(0);
    return out;
  }
  const gui = (ws: MemoryWorkspace, fn: (d: CadDoc) => CadDoc, t = 1_000) => {
    const prev = ws.present();
    ws.commit(withGuiJournal(prev, fn(clone(prev)), () => Date.now() + t));
  };
  const verdict = async (ws: MemoryWorkspace, h: EngineHost) => formatShort(await runScript(ws, "zakázka ověřit", h, {}), { budget: Infinity });

  const BASE = "kvádr 40 30 10";

  it("díra a pole přidané v GUI → deník přírůstku → zakázka ověřit = native; předat HOTOVO", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    // vlna 25 kolo 4 (A21): zadání uživatele v deníku – rozměry díry a pole z GUI se s ním porovnají
    await runScript(ws, `zakázka začít model "Zkouška"\nzadání "Deska 40 × 30 × 10, díra Ø6 skrz v 10; 15, 3× po 10 ve směru X"\nnový díl Deska\n${BASE}`, h, {});
    const n0 = ws.present().job!.journal.length;
    // dialog Díra a pak dialog Pole (pole odkazuje na díru jejím id – proto oba prvky z téhož dílu)
    const [hole, pat] = await dialogFeatures(BASE, "díra 6 skrz v 10 15\npole 3 rozteč 10 směr X");
    gui(ws, (d) => ({ ...d, features: [...d.features, hole] }), 1_000);
    gui(ws, (d) => ({ ...d, features: [...d.features, pat] }), 2_000);
    const j = ws.present().job!.journal;
    expect(j.length).toBeGreaterThan(n0);
    expect(j.slice(n0).map((e) => e.cmd).join("\n")).toMatch(/díra|prvek/);
    expect(await verdict(ws, h)).toMatch(/verdict=native/);
    const r = formatShort(await runScript(ws, "předat", h, {}), { budget: Infinity });
    expect(r).toMatch(/state=hotovo .*origin=native/);
  }, 240_000);

  it("úprava prvku, který právě přidalo GUI (formulář po OK), nahradí jen konec deníku z GUI → pořád native", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    // vlna 25 kolo 4 (A21): zadání uživatele v deníku – rozměry díry a pole z GUI se s ním porovnají
    await runScript(ws, `zakázka začít model "Zkouška"\nzadání "Deska 40 × 30 × 10, díra Ø6 skrz v 10; 15, 3× po 10 ve směru X"\nnový díl Deska\n${BASE}`, h, {});
    const n0 = ws.present().job!.journal.length;
    const [h6] = await dialogFeatures(BASE, "díra 6 skrz v 10 15");
    const [h8] = await dialogFeatures(BASE, "díra 8 skrz v 10 15");
    gui(ws, (d) => ({ ...d, features: [...d.features, h6] }), 1_000);
    // formulář: tentýž prvek (stejné id) s jiným průměrem
    gui(ws, (d) => ({ ...d, features: [...d.features.slice(0, -1), { ...h8, id: h6.id, name: h6.name } as typeof h8] }), 2_000);
    const tail = ws.present().job!.journal.slice(n0);
    expect(tail.every((e) => e.gui)).toBe(true);
    expect(tail.map((e) => e.cmd).join("\n")).not.toMatch(/díra 6 /);
    expect(await verdict(ws, h)).toMatch(/verdict=native/);
    // průběžná úprava bez kroku historie (pole formuláře – `live`) a pak další akce GUI: konec deníku se přepíše celý
    const [h10] = await dialogFeatures(BASE, "díra 10 skrz v 10 15");
    const [h5] = await dialogFeatures(BASE, "díra 5 skrz v 30 15");
    const cur = clone(ws.present());
    const liveDoc = { ...cur, features: [...cur.features.slice(0, -1), { ...h10, id: h6.id, name: h6.name } as typeof h10] };
    ws.commit(liveDoc); // bez deníku (jako `live`)
    gui(ws, (d) => ({ ...d, features: [...d.features, h5] }), 3_000);
    const t2 = ws.present().job!.journal.slice(n0).map((e) => e.cmd).join("\n");
    expect(t2).toMatch(/díra 10 /);
    expect(t2).toMatch(/díra 5 /);
    expect(t2).not.toMatch(/díra 8 /);
    clearProofs();
    expect(await verdict(ws, h)).toMatch(/verdict=native/);
  }, 240_000);

  it("úprava starší historie v GUI se do deníku nezapíše (reason=edit) → NATIVNÍ nedostane", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    await runScript(ws, `zakázka začít model "Zkouška"\nnový díl Deska\n${BASE}\ndíra 6 skrz v 10 15`, h, {});
    const prev = ws.present();
    const next = clone(prev);
    const box = next.features.find((f) => f.type === "box") as unknown as { size: number[] } | undefined;
    expect(box).toBeTruthy();
    box!.size = [50, 30, 10];
    expect(guiJournal(prev, next, "t").reason).toBe("edit");
    ws.commit(withGuiJournal(prev, next));
    expect(ws.present().job!.journal.length).toBe(prev.job!.journal.length);
    expect(await verdict(ws, h)).not.toMatch(/verdict=native/);
  }, 240_000);

  it("cizí základ (prvky mimo deník) se akcí GUI nevypere: přírůstek zapíše jen nový prvek → NATIVNÍ ne", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    await runScript(ws, `zakázka začít model "Zkouška"\nnový díl Deska\n${BASE}`, h, {});
    // podvržený stav: do dokumentu se mimo deník dostane prvek (jako by ho zapsal cizí nástroj)
    const [forged] = await dialogFeatures(BASE, "válec 5 20 v 20 15 10");
    const d = clone(ws.present());
    d.features = [...d.features, forged];
    ws.commit(d); // bez withGuiJournal = mimo deník
    const [hole] = await dialogFeatures(`${BASE}\nválec 5 20 v 20 15 10`, "díra 6 skrz v 10 15");
    gui(ws, (x) => ({ ...x, features: [...x.features, hole] }));
    expect(await verdict(ws, h)).not.toMatch(/verdict=native/);
  }, 240_000);

  it("bez zakázky, textový běh a změna mimo prvky: deník se nemění", async () => {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    await runScript(ws, `nový díl Deska\n${BASE}`, h, {});
    const p = ws.present();
    expect(withGuiJournal(p, { ...p, features: [...p.features] })).toEqual({ ...p, features: [...p.features] });
    await runScript(ws, `zakázka začít model "Zkouška"`, h, {});
    const q = ws.present();
    expect(guiJournal(q, { ...q, name: q.name }, "t")).toEqual({ job: null, rows: [], reason: null });
  }, 240_000);
});
