import { describe, expect, it } from "vitest";
import type { CadDoc } from "../types";
import { keySlotSizes } from "./slot-sizes";

const doc = (offset: number, extra: object = {}) =>
  ({ features: [
    { id: "c", type: "cylinder", radius: 15, height: 120, position: [0, 0, 0], axis: "X", mode: "add" },
    { id: "s", type: "sketch", plane: { kind: "base", name: "XY", offset }, entities: [{ id: "e", type: "slot", cx: 60, cy: 0, length: 32, width: 8, angle: 0 }] },
    { id: "x", type: "extrude", sketchId: "s", distance: 5, symmetric: false, reverse: false, mode: "cut", ...extra },
  ] }) as unknown as Pick<CadDoc, "features">;

describe("rozměry drážky pro pero z modelu", () => {
  it("celková délka a hloubka od povrchu", () => expect(keySlotSizes(doc(11))).toEqual([40, 4]));
  it("potlačený nebo přidaný tvar drážkou není", () => {
    expect(keySlotSizes(doc(11, { suppressed: true }))).toEqual([]);
    expect(keySlotSizes(doc(11, { mode: "add" }))).toEqual([]);
  });
});
