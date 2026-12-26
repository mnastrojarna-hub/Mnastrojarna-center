/** TV27-01: táhla rozměrů – stojí na povrchu tělesa, posun o 1 mm změní rozměr o `gain`, náhled se kryje s tělesem i v otočené ose. */
import { describe, expect, it } from "vitest";
import type { Feature, Vec3 } from "../types";
import { getExt } from "../ext/index";
import { dragStep, frameOf, handlesOf, placeOf, previewOf } from "./handles";
import { PRISM, PRIM_EXTS } from "./solids";

const DOC = { features: [], variables: [] } as never;
const ext = (id: string, data = {}): Feature => ({ id: "p", name: "P", type: "ext", ext: id, data: { ...getExt(id)!.make!(DOC), ...data } }) as unknown as Feature;
const native: Feature[] = [
  { id: "b", name: "B", type: "box", mode: "add", size: [40, 30, 10], position: [5, 6, 7], centered: false },
  { id: "c", name: "C", type: "cylinder", mode: "add", radius: 10, height: 30, position: [1, 2, 3], axis: "X" },
  { id: "t", name: "T", type: "tube", mode: "add", outer: 30, inner: 20, height: 40, position: [0, 0, 0], axis: "Y" },
  { id: "k", name: "K", type: "cone", mode: "add", radius1: 15, radius2: 5, height: 20, position: [0, 0, 0], axis: "Z" },
  { id: "s", name: "S", type: "sphere", mode: "add", radius: 12, position: [0, 0, 9] },
] as unknown as Feature[];
const all = [...native, ...PRIM_EXTS.map((e) => ext(e, { at: [3, 4, 5], axis: { kind: "vector", v: [1, 1, 1] } }))];
/** nejdál, kam tvar sahá ve směru */
const reach = (f: Feature, dir: Vec3) => {
  const p = previewOf(f, placeOf(f))!.positions;
  let m = -Infinity;
  for (let i = 0; i < p.length; i += 3) m = Math.max(m, p[i] * dir[0] + p[i + 1] * dir[1] + p[i + 2] * dir[2]);
  return m;
};

describe("táhla v modelu", () => {
  it.each(all.map((f) => [f.type === "ext" ? (f as { ext: string }).ext : f.type, f] as const))("%s: každé táhlo má jednotkový směr, platnou změnu a náhled", (_n, f) => {
    const hs = handlesOf(f, placeOf(f));
    expect(hs.length).toBeGreaterThan(0);
    expect(new Set(hs.map((h) => h.id)).size).toBe(hs.length);
    for (const h of hs) {
      expect(Math.hypot(...h.dir)).toBeCloseTo(1, 9);
      const f2 = { ...f, ...h.set(h.value + h.gain) } as Feature;
      const h2 = handlesOf(f2, placeOf(f2)).find((x) => x.id === h.id)!;
      expect(h2.value).toBeCloseTo(h.value + h.gain, 9);
      // táhlo jede s kurzorem: 1 mm tahu = 1 mm posunu podél svého směru
      expect(h2.at.reduce((s, v, i) => s + (v - h.at[i]) * h.dir[i], 0)).toBeCloseTo(1, 6);
    }
  });
  it("tažení výšky a klíče posune povrch tělesa přesně o tah", () => {
    const f = ext(PRISM, { n: 6, size: 18, height: 7.5 });
    for (const id of ["size", "h"]) {
      const h = handlesOf(f, placeOf(f)).find((x) => x.id === id)!;
      const f2 = { ...f, ...h.set(h.value + 2 * h.gain) } as Feature;
      expect(reach(f2, h.dir) - reach(f, h.dir)).toBeCloseTo(2, 6);
    }
  });
  it("směr dolů se otočí kolem X stejně jako v jádře; bez polohy se táhla neukazují", () => {
    expect(frameOf({ at: [0, 0, 0], dir: [0, 0, -1] })([1, 2, 3]).map((v) => v + 0)).toEqual([1, -2, -3]);
    expect(handlesOf(ext(PRISM, { atRef: { kind: "vertex", index: 0 } }), placeOf(ext(PRISM, { atRef: { kind: "vertex", index: 0 } })))).toEqual([]);
  });
  it("krok tažení podle přiblížení", () => {
    expect([dragStep(3), dragStep(40), dragStep(0.4), dragStep(3, true)]).toEqual([1, 0.1, 10, 0.1]);
  });
});
