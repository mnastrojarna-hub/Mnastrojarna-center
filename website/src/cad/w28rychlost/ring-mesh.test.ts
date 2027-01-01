/** VE28-13: síť zaoblení po obvodu děr a čepů – uzavřená, v mezi odchylky, na stejných plochách a hranách jako síť z jádra. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { bodyMesh, type KernelMesh } from "./flat-mesh";
import { ringJobs } from "./ring-mesh";

const TOL = 0.18;
function survey(m: KernelMesh) {
  const id = new Map<string, number>();
  const key = (i: number) => [0, 1, 2].map((d) => Math.round(m.vertices[3 * i + d] * 1e3)).join();
  const node = Array.from({ length: m.vertices.length / 3 }, (_, i) => id.get(key(i)) ?? (id.set(key(i), id.size), id.size - 1));
  let [volume, against] = [0, 0];
  const open = new Set<string>();
  for (let t = 0; t < m.triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => Array.from(m.vertices.subarray(3 * m.triangles[t + k], 3 * m.triangles[t + k] + 3)));
    const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
    if (n.reduce((s, x, i) => s + x * m.normals[3 * m.triangles[t] + i], 0) < 0) against++;
    for (let k = 0; k < 3; k++) {
      const [p, q] = [node[m.triangles[t + k]], node[m.triangles[t + ((k + 1) % 3)]]];
      if (p !== q && !open.delete(`${q} ${p}`)) open.add(`${p} ${q}`);
    }
  }
  return { volume, against, open: open.size };
}
/** deska s `n` dírami a čepy; hrany děr zaoblené nahoře i dole, natočená v prostoru */
function plate(n: number, tilt: boolean): r.AnyShape {
  let s: r.Shape3D = r.makeBaseBox(20 * n, 40, 12) as r.Shape3D;
  for (let i = 0; i < n; i++) {
    const x = -10 * n + 10 + 20 * i;
    s = s.cut(r.makeCylinder(3 + (i % 3), 20, [x, 10, -2], [0, 0, 1])) as r.Shape3D;
    s = s.fuse(r.makeCylinder(4, 8, [x, -10, 10], [0, 0, 1])) as r.Shape3D;
  }
  s = s.fillet(1, (e) => e.ofCurveType("CIRCLE")) as r.Shape3D;
  return tilt ? s.rotate(33, [0, 0, 0], [1, 2, 0.5]) : s;
}

describe("síť zaoblení po obvodu", () => {
  beforeAll(async () => void (await realKernel()), 120_000);

  for (const [n, tilt] of [[4, false], [4, true], [26, false]] as const)
    it(`${n} děr a čepů${tilt ? ", natočené těleso" : ""}: uzavřená síť, stejné plochy a hrany, meze dodržené`, () => {
      const body = plate(n, tilt);
      const mine = bodyMesh(body, TOL, 0.2, true);
      const jobs = ringJobs(body.faces, new Set());
      expect(jobs.length).toBeGreaterThanOrEqual(3 * n);
      const kernel = bodyMesh(body, TOL, 0.2);
      expect(mine.triangles.length).toBeLessThan(kernel.triangles.length * 0.6);
      const [a, b] = [survey(mine), survey(kernel)];
      expect([a.open, a.against]).toEqual([b.open, 0]);
      expect(a.open).toBe(0);
      const exact = r.measureVolume(body as r.Shape3D);
      expect(Math.abs(a.volume - exact)).toBeLessThan(Math.abs(b.volume - exact) * 1.5 + 1e-3 * exact);
      const hashes = (g: Int32Array) => Array.from({ length: g.length / 3 }, (_, i) => g[3 * i + 2]);
      expect(hashes(mine.faceGroups)).toEqual(hashes(kernel.faceGroups));
      expect(hashes(mine.edgeGroups).sort()).toEqual(hashes(kernel.edgeGroups).sort());
      // vrcholy i středy trojúhelníků zaoblení leží na ploše v mezi odchylky, normály jsou normály plochy
      const faces = body.faces;
      const at = new Map(hashes(mine.faceGroups).map((h, i) => [h, i]));
      for (const j of jobs.slice(0, 8)) {
        const f = faces[j.index];
        const [from, count] = mine.faceGroups.subarray(3 * at.get(f.hashCode)!);
        expect(count).toBeGreaterThan(30);
        for (let t = from; t < from + count; t += 21) {
          const tri = [0, 1, 2].map((k) => mine.triangles[t - (t % 3) + k]);
          const p = tri.map((i) => Array.from(mine.vertices.subarray(3 * i, 3 * i + 3)));
          const mid = [0, 1, 2].map((d) => (p[0][d] + p[1][d] + p[2][d]) / 3) as [number, number, number];
          expect(r.measureDistanceBetween(r.makeVertex(mid), f)).toBeLessThan(TOL);
          expect(r.measureDistanceBetween(r.makeVertex(p[0] as [number, number, number]), f)).toBeLessThan(2e-3);
          const nv = f.normalAt(p[0] as [number, number, number]).toTuple();
          expect(nv.reduce((s, x, d) => s + x * mine.normals[3 * tri[0] + d], 0)).toBeGreaterThan(0.999);
        }
      }
    }, 120_000);
});
