/** VE28-15 / RZ28-08: síť desky se stovkami děr – vlastní triangulace velkých rovin se shoduje s jádrem. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { cutAll } from "../fastbool";
import { realKernel } from "../w26drobnosti/real-run";
import { bodyMesh, crowdedMesh, crowdedPlanes, fillRings, type KernelMesh } from "./flat-mesh";

const ring = (x: number, y: number, R: number, n: number) => Array.from({ length: n }, (_, i) => [x + R * Math.cos((2 * Math.PI * i) / n), y + R * Math.sin((2 * Math.PI * i) / n)]).flat();
const area = (g: number[]) => Math.abs(g.reduce((s, _x, i) => (i % 2 ? s : s + g[i] * g[(i + 3) % g.length] - g[(i + 2) % g.length] * g[i + 1]), 0)) / 2;

/** objem uzavřené sítě, trojúhelníky proti normále a hrany bez protějšku */
function survey(m: KernelMesh) {
  const id = new Map<string, number>();
  const node = Array.from({ length: m.vertices.length / 3 }, (_, i) => {
    const k = [0, 1, 2].map((d) => Math.round(m.vertices[3 * i + d] * 1e4)).join();
    if (!id.has(k)) id.set(k, id.size);
    return id.get(k)!;
  });
  let [volume, against] = [0, 0];
  const open = new Map<string, number>();
  for (let t = 0; t < m.triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => Array.from(m.vertices.subarray(3 * m.triangles[t + k], 3 * m.triangles[t + k] + 3)));
    const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
    if (n.reduce((s, x, i) => s + x * m.normals[3 * m.triangles[t] + i], 0) < 0) against++;
    for (let k = 0; k < 3; k++) {
      const [p, q] = [node[m.triangles[t + k]], node[m.triangles[t + ((k + 1) % 3)]]];
      if (open.has(`${q} ${p}`)) open.delete(`${q} ${p}`);
      else open.set(`${p} ${q}`, 1);
    }
  }
  return { volume, against, open: open.size };
}

describe("triangulace roviny s dírami", () => {
  it("obsah sedí, trojúhelníky jsou kladné a bez zbytečně ostrých úhlů", () => {
    const rings = [[0, 0, 100, 0, 100, 60, 0, 60], ...Array.from({ length: 24 }, (_, i) => ring(10 + 15 * (i % 6), 8 + 14 * Math.floor(i / 6), 1 + (i % 4), 12))];
    const T = fillRings(rings)!;
    const p = rings.flat();
    let sum = 0;
    for (let i = 0; i < T.length; i += 3) {
      const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((k) => [p[2 * k], p[2 * k + 1]]);
      const s = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      expect(s).toBeGreaterThan(0);
      sum += s;
    }
    expect(T.length / 3).toBe(p.length / 2 + 2 * 24 - 2);
    expect(sum).toBeCloseTo(area(rings[0]) - rings.slice(1).reduce((q, g) => q + area(g), 0), 8);
    // opsaná kružnice žádného trojúhelníku s vnitřní hranou neobsahuje bod souseda
    const side = new Map<string, number>();
    for (let i = 0; i < T.length; i++) side.set(`${T[i]} ${T[i % 3 === 2 ? i - 2 : i + 1]}`, T[i % 3 === 0 ? i + 2 : i - 1]);
    const at = (k: number) => [p[2 * k], p[2 * k + 1]];
    const angle = (k: number, a: number, b: number) => {
      const [c, u, v] = [at(k), at(a), at(b)];
      return Math.acos(((u[0] - c[0]) * (v[0] - c[0]) + (u[1] - c[1]) * (v[1] - c[1])) / Math.hypot(u[0] - c[0], u[1] - c[1]) / Math.hypot(v[0] - c[0], v[1] - c[1]));
    };
    let bad = 0;
    for (const [k, c] of side) {
      const [a, b] = k.split(" ").map(Number);
      const d = side.get(`${b} ${a}`);
      if (d !== undefined && angle(c, a, b) + angle(d, a, b) > Math.PI + 1e-6) bad++;
    }
    expect(bad).toBe(0);
  });

  it("obrys, který se sám kříží, se nevyplní – síť udělá jádro", () => {
    expect(fillRings([[0, 0, 10, 10, 10, 0, 0, 10]])).toBeNull();
  });
});

describe("síť desky s dírami", () => {
  let plate: r.Shape3D;
  const build = () => {
    const tools = Array.from({ length: 60 }, (_, i) => r.makeCylinder([1.6, 2.5, 5][i % 3], 40, [20 + 20 * (i % 10), 20 + 20 * Math.floor(i / 10) + (i % 3), -5]) as r.Shape3D);
    // vybrání s obloukem, ať má velká plocha i složené obrysy z více hran
    const slot = r.drawRoundedRectangle(60, 20, 6).translate(110, 170).sketchOnPlane("XY", -5).extrude(40) as r.Shape3D;
    return cutAll(r.drawRoundedRectangle(220, 200, 12).translate(110, 100).sketchOnPlane("XY").extrude(25) as r.Shape3D, [...tools, slot] as never) as r.Shape3D;
  };
  beforeAll(async () => {
    await realKernel();
    plate = build();
  }, 120_000);

  it("tytéž body, počty i pořadí ploch a hran, týž objem a uzavřená síť", () => {
    expect(crowdedPlanes(plate.faces).length).toBe(2);
    const quick = crowdedMesh(plate, 0.1, 0.3)!;
    expect(quick).not.toBeNull();
    // jádro samo: stejná deska bez vlastní triangulace
    const same = build();
    const oc = r.getOC() as unknown as { ReplicadMeshExtractor: { extract(s: unknown, t: number, a: number, x: boolean): Record<string, () => number> & { delete(): void } } };
    const raw = oc.ReplicadMeshExtractor.extract(same.wrapped, 0.1, 0.3, false);
    expect([quick.triangles.length, quick.vertices.length, quick.faceGroups.length]).toEqual([raw.getTrianglesSize(), raw.getVerticesSize(), raw.getFaceGroupsSize()]);
    raw.delete();
    expect(quick.edgeGroups.length / 3).toBe(plate.edges.length);
    expect(Array.from({ length: plate.faces.length }, (_, i) => quick.faceGroups[3 * i + 2])).toEqual(plate.faces.map((f) => f.hashCode));
    const s = survey(quick);
    expect(s).toMatchObject({ against: 0, open: 0 });
    expect(Math.abs(s.volume / r.measureVolume(plate) - 1)).toBeLessThan(2e-4);
  });

  it("těleso bez velké děrované roviny jde jádrem", () => {
    const box = r.makeBaseBox(10, 10, 10) as r.Shape3D;
    expect(crowdedMesh(box, 0.1, 0.3)).toBeNull();
    expect(bodyMesh(box, 0.1, 0.3).triangles.length).toBe(36);
  });
});
