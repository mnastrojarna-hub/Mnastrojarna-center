/**
 * Vlna 26, AU26-11 – operace jádra `dfm`: fakta o tělese pro kontrolu vyrobitelnosti (běží ve workeru / vlákně CLI).
 *
 * Nic tu nesrovnává s mezemi. Přesné rozměry jsou z B-repu (`partGeom`, `measureCylinders`), síť slouží jen k hledání dvojic
 * protilehlých ploch a k přístupnosti (paprsky); tloušťku mezi rovinami a válci pak dopočítá přesná geometrie.
 */
import * as r from "replicad";
import { buildDoc } from "../build";
import { partGeom, type GCyl, type PartGeom } from "../drawing-dims-geom";
import { measureCylinders } from "../measure";
import type { CadDoc, MeshData, Vec3 } from "../types";
import { cast, escapes, inside, rayMesh, triNormal, type RayMesh } from "./dfm-rays";
import type { DfmEdge, DfmFacts, DfmSight, DfmThin } from "./dfm-types";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;

/** nad tolik ploch se hrany, tloušťky a přístupnost nepočítají (vypíše se jako neurčené) */
export const DFM_MAX_FACES = 3000;
/** tlustší stěny se nezapisují */
const THIN_MAX = 30;

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const V = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];

type Sample = { p: Vec3; n: Vec3 };

/** body na ploše rozložené podle obsahu trojúhelníků (nejvýš `max`), s normálou ven */
function samplesOf(m: RayMesh, mesh: MeshData, tris: [number, number], max: number): Sample[] {
  const I = m.ix.indices;
  const P = m.ix.positions;
  const [from, to] = tris;
  const area: number[] = [];
  let sum = 0;
  for (let t = from; t < to; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => [P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]] as Vec3);
    const s = len(cross(sub(b, a), sub(c, a))) / 2;
    area.push(s);
    sum += s;
  }
  if (!(sum > 0)) return [];
  const out: Sample[] = [];
  const n = Math.min(max, Math.max(6, to - from));
  let acc = 0;
  let k = 0;
  for (let t = from; t < to; t++) {
    acc += area[t - from];
    while (k < n && (k + 0.5) / n <= acc / sum) {
      // rovnoměrně rozložené barycentrické souřadnice (řada R2)
      let u = (0.5 + k * 0.7548776662) % 1;
      let v = (0.5 + k * 0.5698402909) % 1;
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const w = 1 - u - v;
      const idx = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
      const at = (A: ArrayLike<number>) => [0, 1, 2].map((q) => A[idx[0] * 3 + q] * w + A[idx[1] * 3 + q] * u + A[idx[2] * 3 + q] * v) as Vec3;
      const tn = triNormal(m, t);
      const vn = unit(at(mesh.normals));
      out.push({ p: at(P), n: dot(vn, tn) > 0.5 ? vn : tn });
      k++;
    }
  }
  return out;
}

/** různé směry (bez orientace) – nejvýš `max` */
function axesOf(g: PartGeom, max = 24): Vec3[] {
  const out: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const put = (d: Vec3) => {
    if (out.length < max && !out.some((q) => Math.abs(dot(q, d)) > 0.9995)) out.push(unit(d));
  };
  for (const c of [...g.cyls, ...g.cones, ...g.tori]) put(c.dir);
  for (const p of [...g.planes].sort((a, b) => b.area - a.area)) put(p.n);
  return out;
}
const DIAG: Vec3[] = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 1) DIAG.push(unit([x, y, z]));

/** přesná tloušťka mezi dvěma plochami známého tvaru; null = nejde určit, platí délka paprsku */
export function exactGap(g: PartGeom, a: number, b: number): number | null {
  const pl = (i: number) => g.planes.find((p) => p.face === i);
  const cy = (i: number) => g.cyls.find((p) => p.face === i);
  const [pa, pb, ca, cb] = [pl(a), pl(b), cy(a), cy(b)];
  if (pa && pb) return Math.abs(dot(pa.n, pb.n)) > 0.99999 ? Math.abs(dot(sub(pa.c, pb.c), pa.n)) : null;
  const c = ca ?? cb;
  const p = pa ?? pb;
  if (c && p && Math.abs(dot(c.dir, p.n)) < 1e-5) return c.ext ? null : Math.abs(dot(sub(c.p, p.c), p.n)) - c.r;
  if (ca && cb && Math.abs(dot(ca.dir, cb.dir)) > 0.99999) {
    const w = sub(cb.p, ca.p);
    const d = len(sub(w, [ca.dir[0] * dot(w, ca.dir), ca.dir[1] * dot(w, ca.dir), ca.dir[2] * dot(w, ca.dir)]));
    if (!ca.ext && !cb.ext) return d - ca.r - cb.r;
    if (ca.ext && cb.ext) return null;
    const [i, o] = ca.ext ? [cb, ca] : [ca, cb];
    return o.r - i.r - d;
  }
  return null;
}

/** plochy vnitřních plášťů těles (uzavřená dutina) */
function cavityFaces(shape: Shape): number[] {
  const out: number[] = [];
  try {
    const index = new Map(shape.faces.map((f, i) => [f.hashCode, i]));
    for (const s of r.iterTopo(shape.wrapped, "solid")) {
      const shells = [...r.iterTopo(s, "shell")].map((sh) => r.cast(sh) as unknown as Shape);
      if (shells.length < 2) continue;
      const diag = (x: Shape) => {
        const [a, b] = x.boundingBox.bounds as [Vec3, Vec3];
        return len(sub(b, a));
      };
      const outer = shells.reduce((a, b) => (diag(b) > diag(a) ? b : a));
      for (const sh of shells) if (sh !== outer) for (const f of sh.faces) out.push(index.get(f.hashCode) ?? -1);
    }
  } catch (bug0) {
    noteBug(bug0, "dfm-kernel.cavityFaces");
    /* pláště nejdou vypsat – dutinu najde přístupnost */
  }
  return [...new Set(out)].filter((i) => i >= 0);
}

export async function dfmOfDoc(doc: CadDoc, onProgress?: (done: number, total: number) => void): Promise<DfmFacts> {
  const t0 = Date.now();
  const res = await buildDoc(doc);
  const shape = res.body;
  const empty: DfmFacts = { geom: { bbox: [[0, 0, 0], [0, 0, 0]], cyls: [], cones: [], tori: [], planes: [], otherArea: 0, faces: 0 }, holes: [], edges: [], thin: [], sight: [], axial: [], at: [], cavity: [], solids: 0, why: "empty", ms: 0 };
  if (!shape) return { ...empty, ms: Date.now() - t0 };
  try {
    const geom = partGeom(shape);
    const solids = res.metrics?.solids ?? 0;
    if (!geom.faces || solids === 0) return { ...empty, geom, ms: Date.now() - t0 };
    const base = { geom, holes: [], edges: [], thin: [], sight: [], axial: [], at: [], cavity: [], solids };
    if (geom.faces > DFM_MAX_FACES) return { ...base, why: "faces", ms: Date.now() - t0 };
    const holes = measureCylinders(shape, true, { bottom: false });
    if (!res.mesh?.triangles.length) return { ...base, holes, why: "mesh", ms: Date.now() - t0 };
    const mesh = res.mesh;
    const rm = rayMesh(mesh);
    const n = geom.faces;
    const tris: ([number, number] | null)[] = Array(n).fill(null);
    for (let i = 0; i < mesh.faceGroups.length; i += 3) if (mesh.faceGroups[i + 2] >= 0) tris[mesh.faceGroups[i + 2]] = [mesh.faceGroups[i] / 3, (mesh.faceGroups[i] + mesh.faceGroups[i + 1]) / 3];
    const diag = len(sub(geom.bbox[1], geom.bbox[0]));
    const eps = Math.max(0.005, Math.min(0.05, diag * 2e-4));
    const per = n > 800 ? 8 : n > 300 ? 14 : 24;
    const samples = tris.map((t) => (t ? samplesOf(rm, mesh, t, per) : []));
    const at = samples.map((s) => s[Math.floor(s.length / 2)]?.p ?? null);

    /* tloušťky: paprsek z plochy do materiálu, protější plocha skoro rovnoběžná */
    const thin = new Map<string, DfmThin>();
    const inner = new Map(geom.cyls.filter((c) => !c.ext).map((c) => [c.face, c]));
    for (let f = 0; f < n; f++) {
      for (const s of samples[f]) {
        const h = cast(rm, add(s.p, s.n, -1e-3), [-s.n[0], -s.n[1], -s.n[2]], 1e-4);
        if (!h || h.face < 0 || h.face === f || h.t > THIN_MAX) continue;
        const c = dot(triNormal(rm, h.tri), s.n);
        if (c > -(inner.has(f) || inner.has(h.face) ? 0.9 : 0.985)) continue;
        const [a, b] = f < h.face ? [f, h.face] : [h.face, f];
        const ray = h.t + 1e-3;
        const ex = exactGap(geom, a, b);
        const t = ex !== null && ex > 0 && ex <= ray + 0.05 && ray <= ex * 1.35 + 0.3 ? ex : ray;
        const k = `${a}|${b}`;
        const old = thin.get(k);
        if (!old || t < old.t - 1e-9) thin.set(k, { a, b, t, at: add(s.p, s.n, -t / 2) });
      }
      if (f % 200 === 0) onProgress?.(f, n * 2);
    }

    /* přístupnost */
    const axes = axesOf(geom);
    const all: Vec3[] = [...axes.flatMap((d): Vec3[] => [d, [-d[0], -d[1], -d[2]]]), ...DIAG];
    const sight: (DfmSight | null)[] = [];
    for (let f = 0; f < n; f++) {
      const c = inner.get(f);
      const pts = samples[f].slice(0, 6);
      if (!pts.length) {
        sight.push(null);
        continue;
      }
      let state: DfmSight = 2;
      for (const s of pts) {
        // válec díry: ze středu otvoru podél osy (stěna hluboké díry je vidět jen velmi šikmo)
        const starts = [add(s.p, s.n, eps), ...(c ? [add(s.p, s.n, c.r), add(s.p, s.n, c.r * 0.3)] : [])];
        for (const o of starts) {
          if (all.some((d) => dot(d, s.n) > -1e-6 && escapes(rm, o, d))) state = 0;
          if (state === 0) break;
        }
        if (state === 0) break;
        if (state === 2)
          for (const d of [s.n, ...all.filter((q) => dot(q, s.n) > -1e-6)]) {
            const h = cast(rm, starts[0], d);
            if (h && h.t > 4 * eps && [0.25, 0.5, 0.75].some((k) => all.some((q) => escapes(rm, add(starts[0], d, h.t * k), q)))) {
              state = 1;
              break;
            }
          }
      }
      sight.push(state);
      if (f % 200 === 0) onProgress?.(n + f, n * 2);
    }

    /* rohové válce kapes dostupné jen podél osy */
    const axial = geom.cyls
      .filter((c) => !c.ext && (c.sweep ?? 0) < 0.9 * 2 * Math.PI && samples[c.face].length)
      .filter((c) => {
        const s = samples[c.face][Math.floor(samples[c.face].length / 2)];
        const o = add(s.p, s.n, eps);
        const side = unit(cross(c.dir, s.n));
        const fan = [-75, -50, -25, 0, 25, 50, 75].map((q) => add([s.n[0] * Math.cos((q * Math.PI) / 180), s.n[1] * Math.cos((q * Math.PI) / 180), s.n[2] * Math.cos((q * Math.PI) / 180)], side, Math.sin((q * Math.PI) / 180)));
        if (fan.some((d) => escapes(rm, o, d))) return false;
        return escapes(rm, o, c.dir) || escapes(rm, o, [-c.dir[0], -c.dir[1], -c.dir[2]]);
      })
      .map((c) => c.face);

    return { geom, holes, edges: edgesOf(shape, geom, rm, mesh, tris, eps, inner), thin: [...thin.values()], sight, axial, at, cavity: solids ? cavityFaces(shape) : [], solids, ms: Date.now() - t0 };
  } finally {
    shape.delete?.();
  }
}

function edgesOf(shape: Shape, geom: PartGeom, rm: RayMesh, mesh: MeshData, tris: ([number, number] | null)[], eps: number, inner: Map<number, GCyl>): DfmEdge[] {
  const faces = shape.faces;
  const owner = new Map<number, number[]>();
  faces.forEach((f, i) => {
    for (const e of f.edges) owner.set(e.hashCode, [...(owner.get(e.hashCode) ?? []), i]);
  });
  const planes = new Set(geom.planes.map((p) => p.face));
  const cyls = new Set(geom.cyls.map((p) => p.face));
  const out: DfmEdge[] = [];
  shape.edges.forEach((e, i) => {
    const fs = [...new Set(owner.get(e.hashCode) ?? [])];
    if (fs.length !== 2 || fs.some((f) => !planes.has(f) && !cyls.has(f))) return;
    try {
      if (e.geomType !== "LINE") return;
      const a = V(e.startPoint);
      const b = V(e.endPoint);
      const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const L = len(sub(b, a));
      if (L < 0.02) return;
      const [n1, n2] = fs.map((f) => unit(V(faces[f].normalAt(mid))));
      const ed: DfmEdge = { i, faces: [fs[0], fs[1]], conv: 0, a, b, len: L };
      const s = len(cross(n1, n2));
      if (s < 0.09) {
        // hladký přechod válec → rovina: dosah rovné části (délka lemu za ohybem)
        const p = fs.find((f) => planes.has(f));
        if (p !== undefined && fs.some((f) => cyls.has(f)) && tris[p]) {
          const w = unit(cross(unit(sub(b, a)), p === fs[0] ? n1 : n2));
          let reach = 0;
          for (let t = tris[p]![0] * 3; t < tris[p]![1] * 3; t++) {
            const q = mesh.triangles[t] * 3;
            reach = Math.max(reach, Math.abs(dot(sub([mesh.vertices[q], mesh.vertices[q + 1], mesh.vertices[q + 2]], mid), w)));
          }
          ed.reach = reach;
          out.push(ed);
        }
        return;
      }
      ed.conv = inside(rm, add(add(mid, n1, eps), n2, -eps)) ? -1 : 1;
      if (ed.conv === -1) {
        const o = add(add(mid, n1, eps), n2, eps);
        const free = (n: Vec3, m: Vec3): boolean => {
          const h = cast(rm, o, n);
          if (!h) return true;
          // T nástroj: odjet podél jedné plochy a odtud ven kolmo na druhou (T drážka)
          const q = add(o, n, h.t / 2);
          return escapes(rm, q, m) || escapes(rm, q, [-m[0], -m[1], -m[2]]);
        };
        ed.open = free(n1, n2) || free(n2, n1);
        if (!ed.open) {
          const dir = unit(sub(b, a));
          const through = escapes(rm, o, dir) || escapes(rm, o, [-dir[0], -dir[1], -dir[2]]);
          ed.broach = through && [n1, n2].some((n) => {
            const h = cast(rm, o, n);
            const c = h ? inner.get(h.face) : undefined;
            return !!c && Math.abs(dot(c.dir, dir)) > 0.9999 && (c.sweep ?? 0) > Math.PI;
          });
        }
      }
      out.push(ed);
    } catch (bug0) {
      noteBug(bug0, "dfm-kernel.edgesOf");
      /* hrana bez geometrie */
    }
  });
  return out;
}
