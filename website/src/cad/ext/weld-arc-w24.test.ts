import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type Feature } from "../types";
import "./index";
import type { WeldInfo } from "./weld-calc";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** patka 20 × 120 × 60 s kruhovým sedlem R42,5 (osa X ve výšce 80) a trubka R42,5 v sedle; svar po oblouku sedla na boku patky */
describe("B03 koutový svar po oblouku (kruhové sedlo)", () => {
  for (const mode of ["add", "new"] as const)
    it(mode === "add" ? "sloučený díl" : "dvě tělesa", async () => {
      const feats: Feature[] = [
        { id: "b1", name: "Patka", type: "box", size: [20, 120, 60], position: [-10, -60, 0], centered: false, mode: "new" } as Feature,
        { id: "c0", name: "Sedlo", type: "cylinder", radius: 42.5, height: 40, position: [-20, 0, 80], axis: "X", mode: "cut" } as Feature,
        { id: "c1", name: "Trubka", type: "cylinder", radius: 42.5, height: 200, position: [-100, 0, 80], axis: "X", mode } as Feature,
      ];
      const base = { ...emptyDoc("Sedlo"), features: feats };
      const b0 = await buildDoc(base);
      const i = b0.body!.edges.findIndex((e) => e.geomType === "CIRCLE" && Math.abs(e.startPoint.x - 10) < 1e-6 && Math.abs(Math.hypot(e.startPoint.y, e.startPoint.z - 80) - 42.5) < 1e-4);
      expect(i).toBeGreaterThanOrEqual(0);
      const L = b0.body!.edges[i].length;
      const f = newExtFeature(base, "weld.bead", {});
      if (f.type === "ext") f.data = { ...f.data, edges: [i], a: 4, measure: "a" };
      const res = await buildDoc({ ...base, features: [...feats, f] });
      expect(res.status.map((s) => s.error ?? "ok")).toEqual(["ok", "ok", "ok", "ok"]);
      const w = (res.status.at(-1)?.data as { weld?: WeldInfo } | undefined)?.weld;
      // a4 → průřez a² = 16 mm²; housenka leží vně oblouku (větší poloměr), proto objem o pár % nad 16 · L
      expect(w!.volume / (16 * L)).toBeGreaterThan(0.95);
      expect(w!.volume / (16 * L)).toBeLessThan(1.1);
    }, 120_000);
});
