/**
 * Odlehčený formát dílu sestavy „MNL1“ (vlna 26, A1/A2; podklad i pro výpočetní server, CAD-PLAN-VLNA-26 kap. 2.4).
 *
 * Jeden díl = jeden samostatný blok bajtů: síť, úrovně detailu, vrcholy a změřené hodnoty (`BuildResult` bez tělesa OCCT).
 * Zásady, aby ho mohl vyrobit kdokoli (prohlížeč, CLI, server) a web načítat po částech:
 *  • verze formátu v hlavičce – neznámou verzi čtenář odmítne (díl se spočítá znovu), nic nehádá;
 *  • blok nese otisk dílu (`part`), kvalitu a verzi jádra – nezávisí na pořadí dílů ani na sestavě, ve které je;
 *  • pole jsou uložena od nejhrubší úrovně k nejjemnější: hlavička + začátek bloku stačí na první obraz (`need`), zbytek
 *    lze dotáhnout později (HTTP Range); `unpackPart` nad začátkem bloku vrátí jen úrovně, které už dorazily celé;
 *  • všechna čísla little-endian, pole zarovnaná na 8 bajtů → čtou se bez kopírování.
 *
 * Rozložení: "MNL1" | u32 délka hlavičky | hlavička JSON (UTF-8, mezery do násobku 8) | data polí.
 */
import type { BuildResult, MeshData } from "../types";

export const LITE_VERSION = 1;
const MAGIC = 0x314c4e4d; // "MNL1"

type Kind = "f32" | "f64" | "u32" | "i32";
/** pole v bloku: název, typ, posun od začátku dat a počet prvků */
export type LiteArray = { n: string; k: Kind; o: number; c: number };
export type LiteHeader = {
  v: number;
  /** otisk obsahu dílu (SHA-256 zdroje) */
  part: string;
  quality: string;
  /** verze jádra a programu, které síť vyrobily */
  kernel: string;
  /** úrovně od nejhrubší: počet trojúhelníků a kolik bajtů bloku stačí k jejímu zobrazení */
  levels: { id: "lod" | "full"; triangles: number; need: number }[];
  arrays: LiteArray[];
  /** `BuildResult` bez polí (stav, míry, obálka) */
  meta: unknown;
};

const CTOR = { f32: Float32Array, f64: Float64Array, u32: Uint32Array, i32: Int32Array } as const;
type Arr = Float32Array | Float64Array | Uint32Array | Int32Array;
const kindOf = (a: Arr): Kind => (a instanceof Float32Array ? "f32" : a instanceof Float64Array ? "f64" : a instanceof Uint32Array ? "u32" : "i32");
const MESH = ["vertices", "normals", "triangles", "faceGroups", "lines", "edgeGroups"] as const;
const LOD = ["vertices", "normals", "triangles"] as const;
const pad8 = (n: number) => (n + 7) & ~7;

export type LiteId = Pick<LiteHeader, "part" | "quality" | "kernel">;

/** Zabalí výsledek stavby dílu do bloku MNL1. */
export function packPart(r: BuildResult, id: LiteId): Uint8Array {
  const { mesh, vertices, ...rest } = r;
  const list: { n: string; a: Arr }[] = [];
  if (mesh?.lod) for (const k of LOD) list.push({ n: `lod.${k}`, a: mesh.lod[k] });
  const coarse = list.length;
  if (mesh) for (const k of MESH) list.push({ n: `mesh.${k}`, a: mesh[k] });
  if (vertices) list.push({ n: "vertices", a: vertices as unknown as Arr });
  let off = 0;
  const arrays: LiteArray[] = [];
  let lodEnd = 0;
  for (const [i, { n, a }] of list.entries()) {
    arrays.push({ n, k: kindOf(a), o: off, c: a.length });
    off = pad8(off + a.byteLength);
    if (i === coarse - 1) lodEnd = off;
  }
  const levels: LiteHeader["levels"] = [];
  if (mesh?.lod) levels.push({ id: "lod", triangles: mesh.lod.triangles.length / 3, need: lodEnd });
  if (mesh) levels.push({ id: "full", triangles: mesh.triangles.length / 3, need: off });
  const head: LiteHeader = { v: LITE_VERSION, ...id, levels, arrays, meta: rest };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const hlen = pad8(json.length + 8) - 8;
  const out = new Uint8Array(8 + hlen + off);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, hlen, true);
  out.fill(0x20, 8, 8 + hlen);
  out.set(json, 8);
  for (const [i, { a }] of list.entries()) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 8 + hlen + arrays[i].o);
  return out;
}

/** Hlavička bloku; null = není MNL1, jiná verze nebo ještě nedorazila celá. */
export function liteHeader(b: Uint8Array): { head: LiteHeader; data: number } | null {
  if (b.length < 8) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) return null;
  const hlen = dv.getUint32(4, true);
  if (8 + hlen > b.length) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hlen))) as LiteHeader;
    return head.v === LITE_VERSION && Array.isArray(head.arrays) ? { head, data: 8 + hlen } : null;
  } catch {
    return null;
  }
}

/**
 * Rozbalí blok. Nad začátkem bloku (dosud nedorazil celý) vrátí nejjemnější úroveň, která je úplná: `level: "lod"` = díl jde
 * nakreslit hrubě, bez hran a výběru ploch. null = nečitelný blok, jiná verze nebo zatím ani hrubá úroveň.
 */
export function unpackPart(b: Uint8Array): { result: BuildResult; head: LiteHeader; level: "lod" | "full" } | null {
  const h = liteHeader(b);
  if (!h) return null;
  const { head, data } = h;
  // pohledy na data potřebují zarovnaný začátek; blok vyříznutý z většího souboru se případně zkopíruje
  const src = (b.byteOffset + data) % 8 === 0 ? b : b.slice();
  const got = new Map<string, Arr>();
  for (const a of head.arrays) {
    const C = CTOR[a.k];
    if (!C || data + a.o + a.c * C.BYTES_PER_ELEMENT > src.length) continue;
    got.set(a.n, new C(src.buffer as ArrayBuffer, src.byteOffset + data + a.o, a.c));
  }
  const all = head.arrays.every((a) => got.has(a.n));
  const meta = head.meta as Omit<BuildResult, "mesh" | "vertices">;
  const pick = <K extends string>(p: string, keys: readonly K[]) => (keys.every((k) => got.has(`${p}.${k}`)) ? (Object.fromEntries(keys.map((k) => [k, got.get(`${p}.${k}`)])) as Record<K, Arr>) : null);
  const lod = pick("lod", LOD) as MeshData["lod"] | null;
  if (all) {
    const mesh = pick("mesh", MESH) as MeshData | null;
    if (mesh && lod) mesh.lod = lod;
    const vertices = got.get("vertices");
    return { result: { ...meta, mesh, ...(vertices ? { vertices: vertices as unknown as BuildResult["vertices"] } : {}) } as BuildResult, head, level: "full" };
  }
  if (!lod) return null;
  const mesh: MeshData = { ...lod, faceGroups: new Int32Array([0, lod.triangles.length, 0]), lines: new Float32Array(0), edgeGroups: new Int32Array(0) };
  return { result: { ...meta, mesh } as BuildResult, head, level: "lod" };
}
