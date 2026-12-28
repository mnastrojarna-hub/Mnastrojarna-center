/**
 * KT28-09: GLB sestavy se stromem podsestav, názvy a barvami. Dřív byla celá sestava jedna šedá síť. Stejný díl je v souboru
 * jednou (sdílená síť), opakované kusy jsou jen uzly s polohou. Kořen převádí mm a Z nahoru na metry a Y nahoru (glTF).
 */
import type { NormalMesh } from "../formats/mesh-io";

export type GlbPart = { mesh: NormalMesh; /** barva dílu */ color?: string; /** úseky indexů s vlastní barvou plochy */ runs?: { start: number; count: number; color?: string }[] };
export type GlbNode = { name: string; matrix?: number[]; /** klíč do `parts` */ part?: string; children?: GlbNode[]; extras?: Record<string, string> };

const DEFAULT = "#b9c2cc";
/** barva #rrggbb (sRGB) → lineární složky glTF */
const linear = (hex: string): number[] =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return +(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(5);
  });

/** úseky trojúhelníků podle barvy ploch: `groups` = trojice začátek, počet, index plochy; stejná barva se spojí */
export function colorRuns(triangles: Uint32Array, groups: ArrayLike<number>, faces: Record<number, string>): { indices: Uint32Array; runs: { start: number; count: number; color?: string }[] } {
  const by = new Map<string, [number, number][]>();
  for (let i = 0; i + 2 < groups.length; i += 3) {
    const c = faces[groups[i + 2]] ?? "";
    by.set(c, [...(by.get(c) ?? []), [groups[i], groups[i + 1]]]);
  }
  const indices = new Uint32Array(triangles.length);
  const runs: { start: number; count: number; color?: string }[] = [];
  let at = 0;
  for (const [color, list] of by) {
    const start = at;
    for (const [s, n] of list) {
      indices.set(triangles.subarray(s, s + n), at);
      at += n;
    }
    runs.push({ start, count: at - start, ...(color ? { color } : {}) });
  }
  return { indices: indices.subarray(0, at), runs };
}

export function writeGLBTree(root: GlbNode, parts: Map<string, GlbPart>): Uint8Array {
  const nodes: object[] = [];
  const meshes: object[] = [];
  const materials: object[] = [];
  const accessors: object[] = [];
  const bufferViews: object[] = [];
  const chunks: ArrayBufferView[] = [];
  let len = 0;
  const view = (a: Float32Array | Uint32Array, target: number) => {
    bufferViews.push({ buffer: 0, byteOffset: len, byteLength: a.byteLength, target });
    chunks.push(a);
    len += a.byteLength; // všechna pole mají prvky po 4 bajtech – zarovnání sedí
    return bufferViews.length - 1;
  };
  const acc = (o: object) => accessors.push(o) - 1;
  const mats = new Map<string, number>();
  const material = (color = DEFAULT) => {
    const c = /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : DEFAULT;
    if (!mats.has(c)) mats.set(c, materials.push({ name: c, pbrMetallicRoughness: { baseColorFactor: [...linear(c), 1], metallicFactor: 0.35, roughnessFactor: 0.5 } }) - 1);
    return mats.get(c)!;
  };
  const meshAt = new Map<string, number>();
  const meshOfPart = (key: string, name: string): number | undefined => {
    if (meshAt.has(key)) return meshAt.get(key);
    const p = parts.get(key);
    if (!p?.mesh.indices.length) return undefined;
    const { positions, normals, indices } = p.mesh;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i++) {
      const k = i % 3;
      if (positions[i] < min[k]) min[k] = positions[i];
      if (positions[i] > max[k]) max[k] = positions[i];
    }
    const count = positions.length / 3;
    const attributes = {
      POSITION: acc({ bufferView: view(positions, 34962), componentType: 5126, count, type: "VEC3", min, max }),
      ...(normals.length === positions.length ? { NORMAL: acc({ bufferView: view(normals, 34962), componentType: 5126, count, type: "VEC3" }) } : {}),
    };
    const iv = view(indices, 34963);
    const primitives = (p.runs ?? [{ start: 0, count: indices.length, color: undefined }]).filter((r) => r.count).map((r) => ({
      attributes,
      indices: acc({ bufferView: iv, byteOffset: r.start * 4, componentType: 5125, count: r.count, type: "SCALAR" }),
      material: material(r.color ?? p.color),
    }));
    meshAt.set(key, meshes.push({ name, primitives }) - 1);
    return meshAt.get(key);
  };
  const add = (n: GlbNode): number => {
    const mesh = n.part === undefined ? undefined : meshOfPart(n.part, n.name);
    const i = nodes.push({}) - 1;
    const children = (n.children ?? []).map(add);
    nodes[i] = { name: n.name, ...(n.matrix ? { matrix: n.matrix } : {}), ...(mesh !== undefined ? { mesh } : {}), ...(children.length ? { children } : {}), ...(n.extras && Object.keys(n.extras).length ? { extras: n.extras } : {}) };
    return i;
  };
  // (x, y, z) mm → (x, z, −y) m
  const top = add({ ...root, matrix: [0.001, 0, 0, 0, 0, 0, -0.001, 0, 0, 0.001, 0, 0, 0, 0, 0, 1] });
  const json = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0", generator: "MNCAD" }, scene: 0, scenes: [{ nodes: [top] }], nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: len }] }));
  const jl = Math.ceil(json.length / 4) * 4;
  const out = new Uint8Array(20 + jl + 8 + len);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jl);
  out.set(json, 20);
  dv.setUint32(20 + jl, len, true);
  dv.setUint32(24 + jl, 0x004e4942, true);
  let o = 28 + jl;
  for (const c of chunks) {
    out.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), o);
    o += c.byteLength;
  }
  return out;
}
