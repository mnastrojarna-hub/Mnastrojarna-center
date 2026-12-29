import { describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import type { CadDoc } from "../types";

const e = (id: string, p1: [number, number], p2: [number, number]) => ({ id, type: "line", a: p1, b: p2 });
const doc = (curves?: string[]) =>
  ({
    name: "D", unit: "mm", material: "ocel",
    features: [
      { id: "s", name: "Skica 1", type: "sketch", plane: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], name: "XY", offset: 0 }, entities: [e("e1", [0, 0], [10, 0]), e("e2", [10, 0], [0, 10]), e("e3", [0, 10], [0, 0])] },
      { id: "x", name: "Vysunutí 1", type: "extrude", sketchId: "s", distance: 5, symmetric: false, reverse: false, mode: "new", ...(curves ? { curves } : {}) },
      { id: "r", name: "Rotace 1", type: "revolve", sketchId: "s", angle: 360, axis: "y", mode: "new", ...(curves ? { curves } : {}) },
    ],
  }) as unknown as CadDoc;

describe("OP28: vybrané křivky v převodu na text", () => {
  it("křivky se zapíšou, celá skica zůstane krátkým příkazem", () => {
    const a = docToScript(doc(["e1", "e2", "e3"])).text;
    expect(a.match(/curves=\["e1","e2","e3"\]/g)?.length).toBe(2);
    expect(docToScript(doc()).text).not.toContain("curves");
  });
});
