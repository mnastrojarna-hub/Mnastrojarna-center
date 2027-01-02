// VE28-02: list velké sestavy poslané po kouscích = list téže sestavy poslané celé (skutečné jádro), i po posunu součásti na místě.
import fs from "node:fs";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { defaultDrawingOptions } from "../drawing";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { setHostAssets } from "../host-assets";
import { makeKernelClient, type KernelTransport } from "../kernel-client";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { PARTS_FROM } from "./big-sheet";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
afterEach(() => void vi.unstubAllGlobals());

it("velká sestava po kouscích dá tentýž list jako celá", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const sent: string[] = [];
  const inner = inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) });
  const spy: KernelTransport = { ...inner, spawn: (on) => {
    const k = inner.spawn(on);
    return { ...k, post: (m) => (sent.push(m.op), k.post(m)) };
  } };
  const box = (name: string, w: number): CadDoc => ({ ...emptyDoc(name), features: [{ id: `f${w}`, type: "box", name: "Kvádr 1", size: [w, 4, 3], position: [0, 0, 0], centered: false, mode: "new" }] }) as unknown as CadDoc;
  const kinds = [box("Kostka A", 4), box("Kostka B", 5)];
  const components = Array.from({ length: PARTS_FROM }, (_, i) => ({ id: `k${i}`, name: kinds[i % 2].name, source: { kind: "part", doc: kinds[i % 2] }, placement: { position: [(i % 50) * 8, Math.floor(i / 50) * 8, 0], rotation: [0, 0, 0] } })) as AsmComponent[];
  const sheet = { id: "l1", name: "List 1", meta: { name: "Pole" }, options: { ...defaultDrawingOptions, views: { ...defaultDrawingOptions.views, front: true, top: true } }, annotations: [] };
  const doc = { ...emptyDoc("Pole"), kind: "assembly", components, drawings: [sheet] } as unknown as CadDoc;
  const draw = async (packed: boolean) => {
    const c = makeKernelClient(packed ? spy : inner);
    await c.init();
    const one = async () => {
      if (packed) vi.stubGlobal("document", {});
      const r = c.drawing(doc, sheetMeta(doc, doc.drawings![0], 0), sheetOptions(doc.drawings![0]));
      if (packed) await new Promise((f) => setTimeout(f, 300)).then(() => vi.unstubAllGlobals());
      const { polys, texts, views } = await r;
      return JSON.stringify({ polys, texts, views });
    };
    const a = await one();
    const was = components[1999].placement.position[0];
    components[1999].placement.position[0] = was + 40;
    const b = await one();
    components[1999].placement.position[0] = was;
    return [a, b];
  };
  const parts = await draw(true);
  expect(sent.filter((o) => o === "docPart")).toHaveLength(4);
  const whole = await draw(false);
  expect(parts[0] === whole[0]).toBe(true);
  expect(parts[1] === whole[1]).toBe(true);
  expect(parts[0] === parts[1]).toBe(false);
}, 300000);
