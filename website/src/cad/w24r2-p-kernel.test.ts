/**
 * Vlna 24, kolo 2, stopa p (forma, pružina v dílu) – regresní testy se skutečným jádrem.
 * - QA3-B119: výchozí rám formy je sestavitelný (žádná skutečná ani nevyhodnotitelná kolize, šrouby v závitu opěrné desky).
 * - QA3-B120: neplatná dutina = chyba generátoru, ne deska bez kapsy.
 * - QA3-U155: vodicí sloupek s límcem v hladké díře není „šroub bez závitu“, ale fyzický průnik.
 * - QA3-B121: pružina s operací „Nové těleso“ (pole body) zůstane samostatným tělesem i při průniku s dílem.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { defaultMoldBase, guidePillar, moldBase, moldBaseIssues, moldParamsOf } from "./assembly";
import { buildDoc } from "./build";
import { notScrewDoc } from "./clash-detail";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatConsole } from "./engine/protocol";
import { runScript } from "./engine/run";
import { KINDS } from "./springs";
import { emptyDoc, type CadDoc, type Feature } from "./types";
import "./ext/index";
import "./feat/index";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");

describe("QA3-B120 / U155 – bez jádra", () => {
  it("nekladná nebo příliš velká dutina = chyba v průvodci i v moldBase", () => {
    expect(moldBaseIssues(defaultMoldBase)).toEqual([]);
    for (const cv of [{ w: 0, l: 0, depth: 0 }, { w: -1, l: -1, depth: -1 }, { w: 140, l: 180, depth: 0 }]) {
      const p = { ...defaultMoldBase, cavity: cv };
      expect(moldBaseIssues(p).join(" ")).toMatch(/tři kladné rozměry/);
      expect(() => moldBase(p)).toThrow(/tři kladné rozměry/);
    }
    expect(moldBaseIssues({ ...defaultMoldBase, cavity: { w: 400, l: 100, depth: 10 } }).join(" ")).toMatch(/se nevejde do desky A/);
    expect(moldBaseIssues({ ...defaultMoldBase, cavity: null })).toEqual([]);
  });
  it("vodicí sloupek / pouzdro / vyhazovač nejsou šroub; šroub a import ano", () => {
    expect(notScrewDoc(guidePillar(24, 100))).toBe(true);
    expect(notScrewDoc({ ...emptyDoc("Vodicí pouzdro Ø24×56") })).toBe(true);
    expect(notScrewDoc({ ...emptyDoc("Díl"), props: { number: "ISO 8694 – Ø6×160" } } as CadDoc)).toBe(true);
    expect(notScrewDoc({ ...emptyDoc("Šroub M12×130") })).toBe(false);
    expect(notScrewDoc(null)).toBe(false);
  });
});

describe("QA3-B119 – výchozí rám formy přes engine (jádro v procesu)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("./kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("rám formy + kolize: 0 skutečných, 0 nevyhodnotitelných; šrouby v závitu opěrné desky", async () => {
    const res = await runScript(new MemoryWorkspace(), "rám formy\nkolize", host());
    const out = formatConsole(res);
    expect(res.counts.errors, out).toBe(0);
    expect(out).toMatch(/kolize: 4 – šroub v závitu 4, skutečné 0\n/);
    expect(out).not.toMatch(/nevyhodnotiteln|⚠/);
  }, 240_000);

  it("rám bez dutiny i menší rám bez kolizí", async () => {
    const res = await runScript(new MemoryWorkspace(), "rám formy 246 296 bez dutiny\nkolize", host());
    const out = formatConsole(res);
    expect(res.counts.errors, out).toBe(0);
    expect(out).toMatch(/kolize: 4 – šroub v závitu 4, skutečné 0\n/);
    expect(out).not.toMatch(/nevyhodnotiteln|⚠/);
  }, 240_000);
});

describe("QA3-B121 – pružina jako nové těleso", () => {
  beforeAll(async () => {
    const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => WASM, print: () => undefined, printErr: () => undefined });
    r.setOC(oc as never);
  }, 60_000);
  const spring = (mode: string, body?: string): Feature =>
    ({ id: "s", name: "Pružina", type: "ext", ext: "spring.compression", data: { ...KINDS.compression.defaults(), at: [10, 20, 30], axis: "-Z", mode }, ...(body ? { body } : {}) }) as unknown as Feature;
  const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [30, 30, 30], position: [-5, 5, -30], centered: false, mode: "new" } as unknown as Feature;

  it("Nové těleso (body) = dvě tělesa, kvádr beze změny; Přidat = jedno sloučené", async () => {
    const sep = await buildDoc({ ...emptyDoc("t"), features: [box, spring("new", "Těleso 2")] });
    expect(sep.status.every((s) => s.ok), JSON.stringify(sep.status)).toBe(true);
    expect(sep.bodies?.length).toBe(2);
    expect(sep.bodies!.find((b) => b.name === "Těleso 1")!.volume).toBeCloseTo(27000, 3);
    const add = await buildDoc({ ...emptyDoc("t"), features: [box, spring("add")] });
    expect(add.bodies?.length ?? 1).toBe(1);
    expect(sep.bodies!.find((b) => b.name === "Těleso 2")!.volume).toBeGreaterThan(add.metrics!.volume - 27000);
  }, 120_000);
});

describe("QA3-U156 – rám si pamatuje parametry generátoru", () => {
  it("moldParamsOf vrátí zadání rámu, cizí sestava null", () => {
    const p = { ...defaultMoldBase, width: 246, length: 296, cavity: { w: 100, l: 120, depth: 20 } };
    const doc = moldBase(p, "R");
    expect(moldParamsOf(doc)).toEqual(p);
    expect(moldParamsOf(JSON.parse(JSON.stringify(doc)))).toEqual(p); // přežije uložení
    expect(moldParamsOf({ ...emptyDoc("X") })).toBeNull();
  });
});
