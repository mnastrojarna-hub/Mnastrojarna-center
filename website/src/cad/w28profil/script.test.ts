import { describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import type { CadDoc } from "../types";

const e = (id: string, p1: [number, number], p2: [number, number]) => ({ id, type: "line", a: p1, b: p2 });
const doc = (curves?: string[]) =>
  ({
    name: "D", unit: "mm", material: "ocel",
    features: [
      { id: "s", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [e("qa", [0, 0], [10, 0]), e("qb", [10, 0], [0, 10]), e("qc", [0, 10], [0, 0])] },
      { id: "x", name: "Vysunutí 1", type: "extrude", sketchId: "s", distance: 5, symmetric: false, reverse: false, mode: "new", ...(curves ? { curves } : {}) },
      { id: "r", name: "Rotace 1", type: "revolve", sketchId: "s", angle: 360, axis: "y", mode: "new", ...(curves ? { curves } : {}) },
    ],
  }) as unknown as CadDoc;

describe("OP28: vybrané křivky v převodu na text", () => {
  it("křivky se zapíšou krátkým příkazem s id, která skica po přečtení dostane; celá skica beze změny", () => {
    const a = docToScript(doc(["qa", "qc"])).text;
    expect(a).toMatch(/vysunout 5 .*křivky e1 e3/);
    expect(a).toMatch(/(rotovat .*křivky e1 e3|curves=\["e1","e3"\])/);
    expect(a).not.toContain('"qa"');
    expect(docToScript(doc()).text).not.toMatch(/curves|křivky/);
  });
});
