/** Paprsky nad sítí dílu (vlna 26, AU26-11) – průchod stromem obalových kvádrů z `mesh-distance.ts`. Čisté funkce. */
import { buildTriIndex, type TriIndex } from "../mesh-distance";
import type { MeshData, Vec3 } from "../types";

export type Hit = { t: number; tri: number; face: number };
export type RayMesh = { ix: TriIndex; face: Int32Array; stack: Int32Array };

export function rayMesh(m: Pick<MeshData, "vertices" | "triangles" | "faceGroups">): RayMesh {
  const face = new Int32Array(m.triangles.length / 3).fill(-1);
  const g = m.faceGroups;
  for (let i = 0; i < g.length; i += 3) for (let t = g[i] / 3; t < (g[i] + g[i + 1]) / 3; t++) face[t] = g[i + 2];
  const ix = buildTriIndex(m.vertices, m.triangles);
  return { ix, face, stack: new Int32Array(Math.max(64, ix.depth * 2 + 8)) };
}

/** nejbližší zásah paprsku o + t·d za `min` (null = paprsek z dílu uteče); `any` = stačí jakýkoli zásah */
export function cast(m: RayMesh, o: Vec3, d: Vec3, min = 1e-6, max = Infinity, any = false): Hit | null {
  const { ix, face, stack } = m;
  if (!ix.nodes) return null;
  const P = ix.positions;
  const I = ix.indices;
  const inv = [1 / d[0], 1 / d[1], 1 / d[2]];
  let best = max;
  let tri = -1;
  let sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const n = stack[--sp];
    let lo = min;
    let hi = best;
    let miss = false;
    for (let k = 0; k < 3; k++) {
      const b0 = ix.box[n * 6 + k];
      const b1 = ix.box[n * 6 + 3 + k];
      if (Math.abs(d[k]) < 1e-14) {
        if (o[k] < b0 - 1e-7 || o[k] > b1 + 1e-7) miss = true;
        continue;
      }
      const t0 = (b0 - 1e-7 - o[k]) * inv[k];
      const t1 = (b1 + 1e-7 - o[k]) * inv[k];
      lo = Math.max(lo, Math.min(t0, t1));
      hi = Math.min(hi, Math.max(t0, t1));
    }
    if (miss || lo > hi) continue;
    const s = ix.start[n];
    if (s < 0) {
      stack[sp++] = ix.right[n];
      stack[sp++] = n + 1;
      continue;
    }
    for (let i = s; i < s + ix.count[n]; i++) {
      const t = ix.order[i];
      const a = I[t * 3] * 3;
      const b = I[t * 3 + 1] * 3;
      const c = I[t * 3 + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const f = 1 / det;
      const tx = o[0] - P[a], ty = o[1] - P[a + 1], tz = o[2] - P[a + 2];
      const u = (tx * px + ty * py + tz * pz) * f;
      if (u < -1e-7 || u > 1 + 1e-7) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const w = (d[0] * qx + d[1] * qy + d[2] * qz) * f;
      if (w < -1e-7 || u + w > 1 + 1e-7) continue;
      const dist = (e2x * qx + e2y * qy + e2z * qz) * f;
      if (dist > min && dist < best) {
        best = dist;
        tri = t;
        if (any) return { t: best, tri, face: face[tri] };
      }
    }
  }
  return tri < 0 ? null : { t: best, tri, face: face[tri] };
}

export const escapes = (m: RayMesh, o: Vec3, d: Vec3): boolean => cast(m, o, d, 1e-6, Infinity, true) === null;

/** normála trojúhelníku sítě ven z tělesa */
export function triNormal(m: RayMesh, t: number): Vec3 {
  const P = m.ix.positions;
  const I = m.ix.indices;
  const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3];
  const u: Vec3 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
  const v: Vec3 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
  const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = (Math.hypot(...n) || 1) * m.ix.orient;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** leží bod v materiálu? (lichý počet průsečíků šikmého paprsku; dva paprsky, neshoda = třetí) */
export function inside(m: RayMesh, p: Vec3): boolean {
  const one = (d: Vec3): boolean => {
    let n = 0;
    let t = 1e-7;
    for (let i = 0; i < 4000; i++) {
      const h = cast(m, p, d, t);
      if (!h) break;
      n++;
      t = h.t + 1e-6;
    }
    return n % 2 === 1;
  };
  const a = one([0.5773, 0.6113, 0.5414]);
  const b = one([-0.3411, 0.7219, -0.6021]);
  return a === b ? a : one([0.1207, -0.3307, 0.9359]);
}
