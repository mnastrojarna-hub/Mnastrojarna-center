/**
 * Vlna 24, kolo 3, stopa u – regresní testy se skutečným jádrem.
 * - GUI-B06: zrcadlení podle základní roviny s posunutím (pole „Posunutí roviny“) i přes PlaneDef „base“ dá stejný výsledek.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { basePlanePosition } from "../refs";
import { emptyDoc, type Feature } from "../types";
import "../ext/index";
import "../feat/index";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("stopa u – jádro", () => {
  beforeAll(async () => {
    const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => WASM, print: () => undefined, printErr: () => undefined });
    r.setOC(oc as never);
  }, 60_000);
  const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [5, 10, 10], position: [0, 0, 0], centered: false, mode: "add" } as Feature;

  it("GUI-B06: Posunutí roviny u základní roviny posune zrcadlo (YZ, XZ, XY) a odpovídá převedené rovině base (XZ: normála −Y)", async () => {
    for (const [plane, axis] of [["YZ", 0], ["XZ", 1], ["XY", 2]] as const) {
      const m = (extra: object) => ({ id: "m", name: "Zrcadlení", type: "mirror", plane, offset: 10, keepOriginal: false, ...extra }) as Feature;
      const a = await buildDoc({ ...emptyDoc("t"), features: [box, m({})] });
      const bb = a.metrics!.bbox;
      // kvádr 0…size na ose → zrcadlo v 10 → 20−size…20
      const size = (box as { size: number[] }).size[axis];
      expect(bb[0][axis]).toBeCloseTo(20 - size, 6);
      expect(bb[1][axis]).toBeCloseTo(20, 6);
      // starší rovina „base“ (odsazení po normále) převedená na polohu na ose dá týž výsledek
      const legacyOffset = plane === "XZ" ? -10 : 10;
      expect(basePlanePosition(plane, legacyOffset)).toBe(10);
      const b = await buildDoc({ ...emptyDoc("t"), features: [box, m({ planeDef: { kind: "base", name: plane, offset: legacyOffset } })] });
      expect(b.metrics!.bbox[0][axis]).toBeCloseTo(bb[0][axis], 6);
      expect(b.metrics!.bbox[1][axis]).toBeCloseTo(bb[1][axis], 6);
    }
  }, 60_000);
});
