import { expect, it } from "vitest";
import type { AsmView } from "../viewport";
import { sameViews } from "./same-views";

const mesh = (n: number) => ({ vertices: new Float32Array(n * 3), normals: new Float32Array(n * 3), triangles: new Uint32Array(n), faceGroups: new Int32Array(3), lines: new Float32Array(6), edgeGroups: new Int32Array(3) });
const view = (o: Partial<AsmView> = {}): AsmView => ({ id: "a", topId: "a", key: "k", mesh: mesh(3), matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1], color: "#fff", selected: false, clash: false, solid: true, ...o }) as AsmView;

it("znovu poslaná stejná síť obraz nemění; poloha, barva, výběr, kolize, jiná síť i počet ano", () => {
  const a = [view()];
  expect(sameViews(a, [view()])).toBe(true);
  for (const o of [{ matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 6, 0, 0, 1] }, { color: "#000" }, { selected: true }, { clash: true }, { mesh: mesh(6) }, { key: "x" }, { solid: false }, { vertices: new Float32Array(3) }] as Partial<AsmView>[]) expect(sameViews(a, [view(o)]), JSON.stringify(Object.keys(o))).toBe(false);
  expect(sameViews(a, [])).toBe(false);
});
