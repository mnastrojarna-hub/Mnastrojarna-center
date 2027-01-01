/**
 * VE28-15 / RZ28-08: síť tělesa, které má rovinnou plochu se stovkami děr. Profil ukázal, že skoro celý čas sítě desky (300 děr 7 s,
 * 1 000 děr 26 s) stojí dvě velké plochy: jádro je trianguluje s druhou mocninou počtu bodů, a to dvakrát – jednou kvůli
 * trojúhelníkům, podruhé kvůli hranám. Stěny děr jsou přitom hotové hned.
 *
 * Velkou rovinnou plochu proto trianguluje tenhle soubor z bodů hran, které jádro spočítalo na sousedních plochách. Body okraje jsou
 * tytéž, takže přesnost i těsnost sítě zůstane; v rovině žádné vnitřní body potřeba nejsou. Když něco nesedí (obrys se neuzavře,
 * obsah trojúhelníků není obsah plochy), vrátí se `null` a síť udělá jádro jako dřív.
 */
import * as r from "replicad";
import { Earcut } from "three/src/extras/Earcut.js";
import { noteBug } from "../w28hlaseni/quiet";
import { ringJobs, ringMesh, type RingFace } from "./ring-mesh";

type V3 = [number, number, number];
/** hotová síť jedné plochy (body v tělese, trojúhelníky ven) */
export type FlatFace = { face: r.Face; index: number; vertices: Float32Array; triangles: Uint32Array; normal: V3 };

/** od kolika obrysů plochy se to vyplatí a kolik ploch těleso aspoň musí mít */
const MIN_WIRES = 24;
/** dovolený rozdíl obsahu trojúhelníků a obrysu */
const AREA = 1e-6;

/** trojúhelníky rovinné oblasti: `rings` = obrysy (první vnější), souřadnice za sebou; čísla bodů po obrysech. Bez úzkých střepů (Delaunay). */
export function fillRings(rings: readonly number[][]): number[] | null {
  const flat = rings.flat();
  const holes: number[] = [];
  let at = 0;
  let want = 0;
  rings.forEach((g, i) => {
    if (i) holes.push(at / 2);
    at += g.length;
    want += (i ? -1 : 1) * Math.abs(area2(g));
  });
  const T = Earcut.triangulate(flat, holes, 2);
  let got = 0;
  for (let i = 0; i < T.length; i += 3) {
    const s = cross2(flat, T[i], T[i + 1], T[i + 2]);
    got += Math.abs(s);
    if (s < 0) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]];
  }
  // n bodů a h děr dá vždy n + 2h − 2 trojúhelníků; méně = něco vypadlo
  if (T.length / 3 !== flat.length / 2 + 2 * holes.length - 2 || !(Math.abs(got - want) <= AREA * want)) return null;
  delaunay(flat, T);
  return T;
}

const area2 = (g: readonly number[]): number => {
  let s = 0;
  for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) s += (g[j] - g[0]) * (g[i + 1] - g[1]) - (g[i] - g[0]) * (g[j + 1] - g[1]);
  return s;
};
const cross2 = (p: readonly number[], a: number, b: number, c: number): number => (p[2 * b] - p[2 * a]) * (p[2 * c + 1] - p[2 * a + 1]) - (p[2 * b + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * a]);

/** převrací společné hrany dvojic trojúhelníků, dokud v opsané kružnici leží cizí bod (Lawson) */
function delaunay(p: readonly number[], T: number[]): void {
  const n = p.length / 2;
  // proti straně i trojúhelníku leží strana N[i] souseda (−1 = okraj)
  const N = new Int32Array(T.length).fill(-1);
  const open = new Map<number, number>();
  const next = (i: number) => (i % 3 === 2 ? i - 2 : i + 1);
  for (let i = 0; i < T.length; i++) {
    const [a, b] = [T[i], T[next(i)]];
    const twin = open.get(b * n + a);
    if (twin === undefined) open.set(a * n + b, i);
    else {
      N[i] = twin;
      N[twin] = i;
    }
  }
  const todo: number[] = [];
  for (let i = 0; i < T.length; i++) if (N[i] > i) todo.push(i);
  const link = (i: number, j: number) => {
    N[i] = j;
    if (j >= 0) N[j] = i;
  };
  for (let left = 40 * T.length; todo.length && left > 0; left--) {
    const i = todo.pop()!;
    const j = N[i];
    if (j < 0) continue;
    const [i1, j1] = [next(i), next(j)];
    const [i2, j2] = [next(i1), next(j1)];
    const [a, b, c, d] = [T[i], T[i1], T[i2], T[j2]];
    // úhly proti společné straně dohromady přes 180° = převrátit
    const [ax, ay, bx, by] = [p[2 * a], p[2 * a + 1], p[2 * b], p[2 * b + 1]];
    const cosAt = (q: number) => (ax - p[2 * q]) * (bx - p[2 * q]) + (ay - p[2 * q + 1]) * (by - p[2 * q + 1]);
    const [sc, sd] = [cross2(p, a, b, c), cross2(p, b, a, d)];
    const [kc, kd] = [cosAt(c), cosAt(d)];
    if (!(sc * kd + sd * kc < -1e-12 * (Math.abs(sc * kd) + Math.abs(sd * kc)))) continue;
    if (!(cross2(p, c, d, b) > 0) || !(cross2(p, d, c, a) > 0)) continue; // čtyřúhelník není vypuklý
    // abc + bad → dbc… : i = (a, d, c), j = (d, b, c)
    const [bc, ca, ad, db] = [N[i1], N[i2], N[j1], N[j2]];
    [T[i], T[i1], T[i2]] = [a, d, c];
    [T[j], T[j1], T[j2]] = [d, b, c];
    link(i, ad);
    link(i1, j2);
    link(i2, ca);
    link(j, db);
    link(j1, bc);
    todo.push(i, i2, j, j1);
  }
}

/** Rovinné plochy tělesa, které má triangulovat `flatFaces`; prázdné = všechno udělá jádro. */
export function crowdedPlanes(faces: readonly r.Face[]): { face: r.Face; index: number }[] {
  if (faces.length < MIN_WIRES) return [];
  const oc = r.getOC() as unknown as { TopExp_Explorer: new (s: unknown, a: unknown, b: unknown) => { More(): boolean; Next(): void; delete(): void }; TopAbs_ShapeEnum: Record<string, unknown> };
  const out: { face: r.Face; index: number }[] = [];
  faces.forEach((face, index) => {
    const ex = new oc.TopExp_Explorer(face.wrapped, oc.TopAbs_ShapeEnum.TopAbs_WIRE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    let n = 0;
    try {
      for (; ex.More() && n < MIN_WIRES; ex.Next()) n++;
    } finally {
      ex.delete();
    }
    if (n >= MIN_WIRES && face.geomType === "PLANE") out.push({ face, index });
  });
  return out;
}

/** obrys z úseček jeho hran (`lines` = dvojice bodů, `parts` = [první bod, počet bodů] hrany); null = neuzavře se */
function ringOf(lines: Float32Array, parts: (readonly [number, number])[], tol: number): number[] | null {
  const point = (i: number): V3 => [lines[i], lines[i + 1], lines[i + 2]];
  const near = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= tol;
  const chains = parts.map(([from, n]) => {
    const c: V3[] = [point(3 * from)];
    for (let i = 3 * from; i < 3 * (from + n); i += 6) {
      if (!near(point(i), c[c.length - 1])) return null;
      c.push(point(i + 3));
    }
    return c;
  });
  if (!chains.length || chains.some((c) => !c)) return null;
  const rest = chains as V3[][];
  const ring = rest.shift()!;
  while (rest.length) {
    const end = ring[ring.length - 1];
    let k = rest.findIndex((c) => near(c[0], end));
    if (k < 0) {
      k = rest.findIndex((c) => near(c[c.length - 1], end));
      if (k < 0) return null;
      rest[k].reverse();
    }
    ring.push(...rest.splice(k, 1)[0].slice(1));
  }
  if (!near(ring[0], ring[ring.length - 1])) return null;
  ring.pop();
  return ring.length < 3 ? null : ring.flat();
}

/**
 * Síť ploch `planes` z hran `lines` / `edges` (otisk hrany → [první bod, počet bodů]). `null` = aspoň jedna plocha nevyšla.
 */
export function flatFaces(planes: readonly { face: r.Face; index: number }[], lines: Float32Array, edges: ReadonlyMap<number, readonly [number, number]>, tol = 1e-4): FlatFace[] | null {
  try {
    return planes.map(({ face, index }) => {
      const nv = face.normalAt();
      const normal = nv.toTuple() as V3;
      nv.delete();
      const k = [0, 1, 2].reduce((m, i) => (Math.abs(normal[i]) > Math.abs(normal[m]) ? i : m), 0);
      const [u, v] = normal[k] > 0 ? [(k + 1) % 3, (k + 2) % 3] : [(k + 2) % 3, (k + 1) % 3];
      const rings = face.wires.map((w) => {
        const parts = w.edges.map((e) => edges.get(e.hashCode));
        const ring = parts.every((x) => x !== undefined) ? ringOf(lines, parts as (readonly [number, number])[], tol) : null;
        if (!ring) throw new Error("ring");
        const flat: number[] = [];
        for (let i = 0; i < ring.length; i += 3) flat.push(ring[i + u], ring[i + v]);
        return { ring, flat, size: Math.abs(area2(flat)) };
      });
      rings.sort((a, b) => b.size - a.size);
      const T = fillRings(rings.map((x) => x.flat));
      if (!T) throw new Error("fill");
      return { face, index, normal, vertices: Float32Array.from(rings.flatMap((x) => x.ring)), triangles: Uint32Array.from(T) };
    });
  } catch (e) {
    noteBug(e, "flat-mesh.flatFaces");
    return null;
  }
}

/** síť tělesa z jádra: skupiny [začátek, počet, otisk plochy / hrany]; plochy v číslech pole `triangles`, hrany v bodech pole `lines` */
export type KernelMesh = { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; faceGroups: Int32Array; lines: Float32Array; edgeGroups: Int32Array };
type Raw = Record<string, () => number> & { delete(): void };
type Extract = { wasmMemory: { buffer: ArrayBuffer }; ReplicadMeshExtractor: { extract(s: unknown, t: number, a: number, x: boolean): Raw }; ReplicadEdgeMeshExtractor: { extract(s: unknown, t: number, a: number): Raw } };

/**
 * Paměť jádra se rovnou zkopíruje do typovaných polí. replicad (`shape.mesh()`) ji převádí na obyčejná pole čísel prvek po prvku
 * (u 240 tisíc trojúhelníků 1,5 s).
 */
function kernelMesh(shape: unknown, tolerance: number, angular: number): KernelMesh {
  const oc = r.getOC() as unknown as Extract;
  const raw = oc.ReplicadMeshExtractor.extract(shape, tolerance, angular, false);
  let faces: Omit<KernelMesh, "lines" | "edgeGroups">;
  try {
    const buf = oc.wasmMemory.buffer; // až po výpočtu – paměť jádra se při něm mohla zvětšit
    faces = {
      vertices: new Float32Array(buf, raw.getVerticesPtr() >>> 0, raw.getVerticesSize()).slice(),
      normals: new Float32Array(buf, raw.getNormalsPtr() >>> 0, raw.getNormalsSize()).slice(),
      triangles: new Uint32Array(buf, raw.getTrianglesPtr() >>> 0, raw.getTrianglesSize()).slice(),
      faceGroups: new Int32Array(buf, raw.getFaceGroupsPtr() >>> 0, raw.getFaceGroupsSize()).slice(),
    };
  } finally {
    raw.delete();
  }
  const er = oc.ReplicadEdgeMeshExtractor.extract(shape, tolerance, angular);
  try {
    const buf = oc.wasmMemory.buffer;
    return { ...faces, lines: new Float32Array(buf, er.getLinesPtr() >>> 0, er.getLinesSize()).slice(), edgeGroups: new Int32Array(buf, er.getEdgeGroupsPtr() >>> 0, er.getEdgeGroupsSize()).slice() };
  } finally {
    er.delete();
  }
}

/**
 * síť tělesa bez velkých děrovaných rovin, které doplní `flatFaces`; null = těleso takové plochy nemá, nebo to nevyšlo.
 * `round` = i zaoblení po obvodu děr a čepů doplní `ringMesh` (jen síť na obrazovku, výkres a kontroly mají síť jádra)
 */
export function crowdedMesh(body: r.AnyShape, tolerance: number, angular: number, round = false): KernelMesh | null {
  const faces = body.faces;
  const planes = crowdedPlanes(faces);
  const skip = new Set(planes.map((p) => p.index));
  const jobs = round ? ringJobs(faces, skip) : [];
  for (const j of jobs) skip.add(j.index);
  if (!skip.size) return null;
  if (skip.size === faces.length) return null;
  const hashes = faces.map((f) => f.hashCode);
  const rest = r.makeCompound(faces.filter((_, i) => !skip.has(i))); // předané plochy přitom smaže

  let m: KernelMesh;
  try {
    m = kernelMesh(rest.wrapped, tolerance, angular);
  } finally {
    rest.delete();
  }
  const at = (g: Int32Array) => new Map(Array.from({ length: g.length / 3 }, (_, i) => [g[3 * i + 2], [g[3 * i], g[3 * i + 1]] as const]));
  const [groups, edges] = [at(m.faceGroups), at(m.edgeGroups)];
  const rings: RingFace[] = [];
  if (jobs.length) {
    const more: number[] = [];
    const point = (i: number): V3 => [m.lines[3 * i], m.lines[3 * i + 1], m.lines[3 * i + 2]];
    const base = m.lines.length / 3;
    for (const j of jobs) {
      const f = ringMesh(
        j,
        (h) => {
          const e = edges.get(h);
          return !e || e[0] >= base ? null : Array.from({ length: e[1] / 2 }, (_, i) => point(e[0] + 2 * i));
        },
        (h, line) => {
          edges.set(h, [base + more.length / 3, 2 * (line.length - 1)]);
          for (let i = 1; i < line.length; i++) more.push(...line[i - 1], ...line[i]);
        },
        tolerance,
        angular,
      );
      if (!f) return null;
      rings.push(f);
    }
    const lines = new Float32Array(m.lines.length + more.length);
    lines.set(m.lines);
    lines.set(more, m.lines.length);
    m = { ...m, lines };
  }
  // hrana jen mezi dvěma vynechanými plochami body nemá
  const order = body.edges.map((e) => e.hashCode);
  if (order.some((h) => !edges.has(h)) || new Set(order).size !== edges.size) return null;
  const flats = flatFaces(planes, m.lines, edges);
  if (!flats) return null;
  const own = new Map<number, FlatFace | RingFace>([...flats, ...rings].map((f) => [f.index, f]));
  const size = (k: "vertices" | "triangles") => [...own.values()].reduce((s, f) => s + f[k].length, m[k].length);
  const vertices = new Float32Array(size("vertices"));
  const normals = new Float32Array(vertices.length);
  vertices.set(m.vertices);
  normals.set(m.normals);
  const triangles = new Uint32Array(size("triangles"));
  const faceGroups: number[] = [];
  let [v, t] = [m.vertices.length, 0];
  const seen = new Set<number>();
  for (let i = 0; i < faces.length; i++) {
    const hash = hashes[i];
    if (seen.has(hash)) continue;
    seen.add(hash);
    const f = own.get(i);
    const g = groups.get(hash);
    const from = t;
    if (f) {
      vertices.set(f.vertices, v);
      if ("normals" in f) normals.set(f.normals, v);
      else for (let k = 0; k < f.vertices.length; k += 3) normals.set(f.normal, v + k);
      for (const x of f.triangles) triangles[t++] = x + v / 3;
      v += f.vertices.length;
    } else if (g) {
      triangles.set(m.triangles.subarray(g[0], g[0] + g[1]), t);
      t += g[1];
    } else continue;
    faceGroups.push(from, t - from, hash);
  }
  if (t !== triangles.length) return null;
  const lines = new Float32Array(m.lines.length);
  const edgeGroups: number[] = [];
  let l = 0;
  for (const h of new Set(order)) {
    const [from, n] = edges.get(h)!;
    lines.set(m.lines.subarray(3 * from, 3 * (from + n)), 3 * l);
    edgeGroups.push(l, n, h);
    l += n;
  }
  return { vertices, normals, triangles, faceGroups: Int32Array.from(faceGroups), lines, edgeGroups: Int32Array.from(edgeGroups) };
}

/** Síť ploch a hran tělesa jako typovaná pole. */
export function bodyMesh(body: r.AnyShape, tolerance: number, angular: number, round = false): KernelMesh {
  return crowdedMesh(body, tolerance, angular, round) ?? kernelMesh(body.wrapped, tolerance, angular);
}
