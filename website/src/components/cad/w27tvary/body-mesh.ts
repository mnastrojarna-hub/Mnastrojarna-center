/** TV27-04, 05: těleso ze sítě modelu – skrytí v zobrazení, průhledný náhled, obálka, těleso pod kurzorem. */
import type { BodyInfo, MeshData, Vec3 } from "@/cad/types";
import type { Ghost } from "../viewport";

/** síť bez skrytých těles; čísla ploch a hran zůstávají */
export function withoutBodies(mesh: MeshData, bodies: BodyInfo[] | undefined, hidden: ReadonlySet<string>): MeshData {
  const off = (bodies ?? []).filter((b) => hidden.has(b.name));
  if (!off.length) return mesh;
  const cut = <T extends Uint32Array | Float32Array>(src: T, groups: Int32Array, from: "faceStart" | "edgeStart", n: "faceCount" | "edgeCount", w: number): [T, Int32Array] => {
    const parts: T[] = [];
    const g: number[] = [];
    let at = 0;
    let total = 0;
    for (let i = 0; i < groups.length; i += 3) {
      const [s, c, k] = [groups[i], groups[i + 1], groups[i + 2]];
      if (off.some((b) => k >= b[from] && k < b[from] + b[n])) continue;
      const p = src.subarray(s * w, (s + c) * w) as T;
      parts.push(p);
      g.push(at, c, k);
      at += c;
      total += p.length;
    }
    const out = new (src.constructor as new (n: number) => T)(total);
    let o = 0;
    for (const p of parts) {
      out.set(p as never, o);
      o += p.length;
    }
    return [out, new Int32Array(g)];
  };
  const [triangles, faceGroups] = cut(mesh.triangles, mesh.faceGroups, "faceStart", "faceCount", 1);
  const [lines, edgeGroups] = cut(mesh.lines, mesh.edgeGroups, "edgeStart", "edgeCount", 3);
  return { ...mesh, triangles, faceGroups, lines, edgeGroups, lod: undefined };
}

/** trojúhelníky jednoho tělesa */
export function bodyTriangles(mesh: MeshData, b: BodyInfo): Uint32Array {
  const out: number[] = [];
  for (let i = 0; i < mesh.faceGroups.length; i += 3) {
    const k = mesh.faceGroups[i + 2];
    if (k < b.faceStart || k >= b.faceStart + b.faceCount) continue;
    for (let t = mesh.faceGroups[i]; t < mesh.faceGroups[i] + mesh.faceGroups[i + 1]; t++) out.push(mesh.triangles[t]);
  }
  return new Uint32Array(out);
}

/** průhledné těleso; `m` = matice 4×4 po sloupcích (posun, otočení) */
export function bodyGhost(key: string, mesh: MeshData, b: BodyInfo, color: string, o: { opacity?: number; xray?: boolean; m?: ArrayLike<number> } = {}): Ghost {
  let v = mesh.vertices;
  if (o.m) {
    const m = o.m;
    v = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) v[i + k] = m[k] * mesh.vertices[i] + m[k + 4] * mesh.vertices[i + 1] + m[k + 8] * mesh.vertices[i + 2] + m[k + 12];
  }
  return { key, vertices: v, triangles: bodyTriangles(mesh, b), color, opacity: o.opacity ?? 0.35, xray: !!o.xray };
}

export function bodyBox(mesh: MeshData, b: BodyInfo): [Vec3, Vec3] | null {
  const t = bodyTriangles(mesh, b);
  if (!t.length) return null;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const i of t)
    for (let k = 0; k < 3; k++) {
      const v = mesh.vertices[i * 3 + k];
      if (v < lo[k]) lo[k] = v;
      if (v > hi[k]) hi[k] = v;
    }
  return [lo, hi];
}

/** těleso, kterému patří plocha / hrana / vybraná položka */
export function bodyOfPick(bodies: BodyInfo[] | undefined, it: { kind: string; index?: number } | null): string | null {
  if (!bodies?.length || !it) return null;
  if (it.kind === "face") return bodies.find((b) => it.index! >= b.faceStart && it.index! < b.faceStart + b.faceCount)?.name ?? null;
  if (it.kind === "edge") return bodies.find((b) => it.index! >= b.edgeStart && it.index! < b.edgeStart + b.edgeCount)?.name ?? null;
  return bodies.length === 1 || it.kind === "body" ? (bodies.find((b) => b.active) ?? bodies[0]).name : null;
}
