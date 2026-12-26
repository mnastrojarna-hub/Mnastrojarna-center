/** Vlna 27 (A6): geometrie vazeb pro řešič – sestava se rozloží jednou na výpočet a čísla se proti dřívějšku nezmění. */
import { describe, expect, it } from "vitest";
import { flattenLeaves, invPlacementMatrix, makeSubassembly, matrixToPlacement, moreRowsThan, mul4 } from "./asm-flatten";
import { apply3, emptyAssembly, mul3, partComponent, rotMatrix, transformPoint, type Mat3 } from "./assembly";
import type { Leaf } from "./asm-flatten";
import { entKey, leafGeoProvider, refGeo } from "./mate-geo";
import { solveStatic } from "./mates-static";
import type { PartFace } from "./mates";
import { emptyDoc, type CadDoc, type Mate, type Vec3 } from "./types";
import { balloonItemsOf } from "./w26vykres/asm-items";

const cube = (name: string): CadDoc => ({ ...emptyDoc(name), features: [{ id: "b", name: "Kvádr", type: "box", size: [10, 10, 10], position: [0, 0, 0], centered: true, mode: "new" }] });
/** řada `n` kostek; každá dosedá na předchozí a je s ní souosá */
function chain(n: number) {
  const d = emptyAssembly("A");
  const c = (d.components = Array.from({ length: n }, (_, i) => partComponent(cube(`K${i % 7}`), { position: [(i * 37) % 900, (i * 11) % 400, i * 5], rotation: [i % 90, (i * 3) % 80, i % 360] }, { fixed: i === 0 })));
  d.mates = [];
  for (let i = 1; i < n; i++)
    d.mates.push({ id: `m${i}`, type: "mate", a: { compId: c[i].id, face: 1 }, b: { compId: c[i - 1].id, face: 0 } }, { id: `c${i}`, type: "concentric", a: { compId: c[i].id, face: 3 }, b: { compId: c[i - 1].id, face: 3 } });
  const F: PartFace[] = [
    { kind: "plane", origin: [0, 0, 5], normal: [0, 0, 1] },
    { kind: "plane", origin: [0, 0, -5], normal: [0, 0, -1] },
    { kind: "plane", origin: [5, 0, 0], normal: [1, 0, 0] },
    { kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, 1], radius: 2 },
  ];
  const cache = new Map<string, PartFace>();
  for (const l of flattenLeaves(d)) F.forEach((f, i) => cache.set(entKey(l.key, { face: i }), f));
  return { d, cache };
}

describe("geometrie vazeb pro řešič", () => {
  it("120 dílů s 238 vazbami: sestava se rozloží jednou, ne při každém dotazu řešiče", () => {
    const { d, cache } = chain(120);
    let n = 0;
    const r = solveStatic(d, leafGeoProvider(d, () => (n++, flattenLeaves(d)), cache), null, { equilibrium: true });
    expect(n).toBe(1);
    expect(Object.values(r.status).every((s) => s === "ok")).toBe(true);
    expect(r.components[5].placement.position.map((v) => Math.round(v))).toEqual([0, 0, 50]);
  });
  it("stejná geometrie jako přímý výpočet, i pro díl v podsestavě; ztracená a neznámá reference nic", () => {
    const { d, cache } = chain(6);
    const s = makeSubassembly(d, [d.components![2].id, d.components![3].id]);
    const leaves = flattenLeaves(s);
    const geo = leafGeoProvider(s, () => leaves, cache);
    for (const l of leaves)
      for (const face of [0, 3]) {
        const top = s.components!.find((c) => c.id === l.topId)!;
        const want = refGeo(cache.get(entKey(l.key, { face })), matrixToPlacement(mul4(invPlacementMatrix(top.placement), l.matrix)));
        expect(geo({ compId: l.topId, ...(l.id !== l.topId ? { leaf: l.id } : {}), face })).toEqual(want);
      }
    const id = s.components![0].id;
    expect(geo({ compId: id, face: -1 })).toBeNull();
    expect(geo({ compId: id, face: 0, lost: {} } as unknown as Mate["a"])).toBeNull();
    expect(geo({ compId: "neni", face: 0 })).toBeNull();
  });
});

describe("součiny matic a obálky pozic: rozepsaný výpočet dá tatáž čísla", () => {
  const rnd = (() => ((r) => () => ((r = (r * 48271) % 2147483647) / 2147483647 - 0.5) * 40)(11))();
  it("3×3 a 4×4", () => {
    for (let t = 0; t < 200; t++) {
      const [a, b] = [0, 1].map(() => Array.from({ length: 16 }, () => (t % 5 ? rnd() : Math.round(rnd() / 20))));
      const m3 = new Array(9).fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m3[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
      expect(mul3(a.slice(0, 9) as Mat3, b.slice(0, 9) as Mat3)).toEqual(m3);
      const m4 = new Array(16).fill(0);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m4[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
      expect(mul4(a, b)).toEqual(m4);
    }
  });
  it("obálka výskytu = obálka osmi rohů", () => {
    const { d } = chain(9);
    const leaves: Leaf[] = flattenLeaves(d);
    const box: [Vec3, Vec3] = [[-5, -4, -3], [5, 4, 3]];
    const items = balloonItemsOf(d, leaves.map((l, i) => ({ pos: i + 1, name: "x", ids: [l.id] })), leaves, () => box);
    items.forEach((it, i) => {
      const pl = matrixToPlacement(leaves[i].matrix);
      const pts = [box[0][0], box[1][0]].flatMap((x) => [box[0][1], box[1][1]].flatMap((y) => [box[0][2], box[1][2]].map((z) => transformPoint(pl, [x, y, z]))));
      expect(it.bbox).toEqual([[0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])))]);
    });
    expect(apply3(rotMatrix([0, 0, 90]), [1, 0, 0])[1]).toBeCloseTo(1, 12);
  });
});

it("velikost stromu se počítá i s vnořenými řádky", () => {
  const { d } = chain(9);
  const s = makeSubassembly(d, d.components!.slice(3, 7).map((c) => c.id)); // 5 komponent + podsestava se 4 = 10 řádků
  expect(moreRowsThan(s.components!, 9)).toBe(true);
  expect(moreRowsThan(s.components!, 10)).toBe(false);
});
