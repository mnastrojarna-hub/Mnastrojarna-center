import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { flattenLeaves } from "../asm-flatten";
import { solveAsm } from "../asm-agent";
import { makeAsmEnv } from "../engine/asm-env";
import { newAsmCaches, type Workspace } from "../engine/workspace";
import { askMateFace } from "./mate-faces";
import { asmWorldBox } from "../engine/asm-box";
import { fileShapes } from "../engine/file-ready";
import { sourceKey } from "../assembly";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { forgetShapes, noteShapes, packShapes, shapeOf } from "./file-shapes";
import { testKit } from "../w26vykres/testkit";
import { loadExampleFile } from "../w27ukazky/load";

afterEach(() => vi.unstubAllGlobals());

/** VE28-14: `stav` hned po otevření ukázky – díly se převezmou z jejího souboru, jádro je kvůli obálce nestaví */
it("příkaz po otevření ukázky díly nestaví", async () => {
  vi.stubGlobal("fetch", async (u: string) => new Response(readFileSync(`public${u}`)));
  const doc = await loadExampleFile("prevodovka");
  const need = [...new Map(flattenLeaves(doc).map((l) => [l.key, l.comp.source] as [string, ComponentSource]))].map(([key, source]) => ({ key, source }));
  const cache = new Map<string, BuildResult>();
  const { kernel } = await testKit();
  expect((await fileShapes(need, kernel, cache)).size).toBe(need.length);
  expect(need.every((p) => cache.get(p.key)!.metrics!.volume > 0)).toBe(true);
  const t0 = Date.now();
  const box = await asmWorldBox(kernel, doc, cache);
  expect(Date.now() - t0).toBeLessThan(5000); // stavba všech dílů trvá minuty
  expect(box!.approx).toBe(0);
  const size = [0, 1, 2].map((i) => box!.bbox[1][i] - box!.bbox[0][i]);
  expect(size.every((v) => v > 50 && v < 1000)).toBe(true);
  // vazby: geometrii jejich ploch nese ukázka, jádro na díly nesáhne
  const ws = { docKey: () => "a", findPart: () => null, asm: { ...newAsmCaches(), cache } } as unknown as Workspace;
  const t1 = Date.now();
  const s = await solveAsm(doc, makeAsmEnv(ws, kernel, {}));
  expect(Date.now() - t1).toBeLessThan(5000);
  expect(Object.values(s.status).every((v) => v === "ok")).toBe(true);
  expect(await askMateFace("jiný díl", 1, undefined, async () => null)).toBeNull();
}, 120_000);

/** VE28-14: totéž uložená sestava `.mcad` – odpověď jádra na plochu vazby jde do souboru a po otevření platí */
it("plochy vazeb se uloží s tvarem dílu a po otevření se jádra na ně neptá", async () => {
  const { kernel } = await testKit();
  const doc = { app: "mnastrojarna-cad", version: 2, material: "ocel", name: "Čep vazby", kind: "part", features: [{ id: "f1", type: "cylinder", name: "Válec 1", radius: 6.25, height: 33, at: [0, 0, 0], op: "new" }] } as unknown as CadDoc;
  const source: ComponentSource = { kind: "part", doc };
  const key = sourceKey(source);
  const [{ result }] = await kernel.asmParts([{ key, source }]);
  await packShapes([key], () => result); // uložení před vazbou: soubor bez ploch
  const face = await kernel.mateFace(key, 0);
  expect(face).toBeTruthy();
  const file = { shapes: await packShapes([key], () => result) };
  forgetShapes();
  noteShapes(file);
  expect((await shapeOf(key))!.result.mateFaces).toEqual({ 0: face });
  expect(await askMateFace(key, 0, undefined, async () => { throw new Error("dotaz na jádro"); })).toEqual(face);
}, 120_000);
