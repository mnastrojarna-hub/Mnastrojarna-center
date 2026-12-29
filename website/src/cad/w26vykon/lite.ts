/**
 * Odlehčený formát dílu sestavy „MNL“, verze 2 (vlna 26, A1/A2/B4; podklad i pro výpočetní server, CAD-PLAN-VLNA-26 kap. 2.4).
 *
 * Jeden díl = jeden samostatný blok bajtů: síť, úrovně detailu, vrcholy a změřené hodnoty (`BuildResult` bez tělesa OCCT).
 * Zásady, aby ho mohl vyrobit kdokoli (prohlížeč, CLI, server) a web načítat po částech:
 *  • verze formátu v začátku bloku – neznámou verzi čtenář odmítne (díl se spočítá znovu), nic nehádá;
 *  • blok nese otisk dílu (`part`), kvalitu a verzi jádra – nezávisí na pořadí dílů ani na sestavě, ve které je;
 *  • každá úroveň detailu je samostatně zabalená (lite-codec.ts), od nejhrubší: hlavička + začátek bloku stačí na první obraz
 *    (`need`), zbytek lze dotáhnout později (HTTP Range); `unpackPart` nad začátkem bloku vrátí jen úrovně, které už dorazily.
 *
 * Rozložení (little-endian): "MNL2" | u32 délka hlavičky | zabalená hlavička JSON | zabalené úrovně (deflate-raw).
 */
import type { BuildResult, MeshData } from "../types";
import { decodeArray, deflate, encodeArray, encodedBytes, inflate, type Enc, type NumArray } from "./lite-codec";
import { noteBug } from "../w28hlaseni/quiet";

export const LITE_VERSION = 2;
const MAGIC = 0x324c4e4d; // "MNL2"

type Kind = "f32" | "f64" | "u32" | "i32";
/** pole v bloku: název, typ, počet prvků, úroveň (index do `levels`), kódování a krok mřížky */
export type LiteArray = { n: string; k: Kind; c: number; l: number; e: Enc; q?: number };
export type LiteHeader = {
  v: number;
  /** otisk obsahu dílu (SHA-256 zdroje) */
  part: string;
  quality: string;
  /** verze jádra a programu, které síť vyrobily */
  kernel: string;
  /** úrovně od nejhrubší: počet trojúhelníků, kolik bajtů za hlavičkou stačí k jejímu zobrazení */
  levels: { id: "lod" | "full"; triangles: number; need: number }[];
  arrays: LiteArray[];
  /** `BuildResult` bez polí (stav, míry, obálka) */
  meta: unknown;
};

const CTOR = { f32: Float32Array, f64: Float64Array, u32: Uint32Array, i32: Int32Array } as const;
const kindOf = (a: NumArray): Kind => (a instanceof Float32Array ? "f32" : a instanceof Float64Array ? "f64" : a instanceof Uint32Array ? "u32" : "i32");
const MESH = ["vertices", "normals", "triangles", "faceGroups", "lines", "edgeGroups"] as const;
const LOD = ["vertices", "normals", "triangles"] as const;
const pad8 = (n: number) => (n + 7) & ~7;

export type LiteId = Pick<LiteHeader, "part" | "quality" | "kernel">;

function join(list: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(list.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of list) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}

/** Zabalí výsledek stavby dílu do bloku MNL2. */
export async function packPart(r: BuildResult, id: LiteId): Promise<Uint8Array> {
  const { mesh, vertices, exact: _e, ...rest } = r; // přesné těleso jde do souboru zvlášť (w28rychlost/file-shapes.ts)
  void _e;
  const groups: { id: "lod" | "full"; triangles: number; list: { n: string; a: NumArray }[] }[] = [];
  if (mesh?.lod) groups.push({ id: "lod", triangles: mesh.lod.triangles.length / 3, list: LOD.map((k) => ({ n: `lod.${k}`, a: mesh.lod![k] })) });
  const full: { n: string; a: NumArray }[] = mesh ? MESH.map((k) => ({ n: `mesh.${k}`, a: mesh[k] })) : [];
  if (vertices) full.push({ n: "vertices", a: vertices as unknown as NumArray });
  groups.push({ id: "full", triangles: mesh ? mesh.triangles.length / 3 : 0, list: full });
  const arrays: LiteArray[] = [];
  const levels: LiteHeader["levels"] = [];
  const blocks: Uint8Array[] = [];
  let need = 0;
  for (const [l, g] of groups.entries()) {
    const enc = g.list.map(({ n, a }) => {
      const { e, q, b } = encodeArray(n, a);
      arrays.push({ n, k: kindOf(a), c: a.length, l, e, ...(q ? { q } : {}) });
      return b;
    });
    const b = await deflate(join(enc));
    blocks.push(b);
    levels.push({ id: g.id, triangles: g.triangles, need: (need += b.length) });
  }
  const head: LiteHeader = { v: LITE_VERSION, ...id, levels, arrays, meta: rest };
  const hb = await deflate(new TextEncoder().encode(JSON.stringify(head)));
  const top = new Uint8Array(8);
  const dv = new DataView(top.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, hb.length, true);
  return join([top, hb, ...blocks]);
}

/** Hlavička bloku; null = není MNL2, jiná verze nebo ještě nedorazila celá. */
export async function liteHeader(b: Uint8Array): Promise<{ head: LiteHeader; data: number } | null> {
  if (b.length < 8) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) return null;
  const data = 8 + dv.getUint32(4, true);
  if (data > b.length) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(await inflate(b.subarray(8, data)))) as LiteHeader;
    return head.v === LITE_VERSION && Array.isArray(head.arrays) && Array.isArray(head.levels) ? { head, data } : null;
  } catch (bug0) {
    noteBug(bug0, "lite.liteHeader");
    return null;
  }
}

/**
 * Rozbalí blok. Nad začátkem bloku (dosud nedorazil celý) vrátí nejjemnější úroveň, která je úplná: `level: "lod"` = díl jde
 * nakreslit hrubě, bez hran a výběru ploch. null = nečitelný blok, jiná verze nebo zatím ani hrubá úroveň.
 * Všechna pole dílu leží v jednom bufferu (přenos z workeru bez kopírování). `upTo` = stačí úroveň nejvýš této jemnosti.
 */
export async function unpackPart(b: Uint8Array, upTo: "lod" | "full" = "full"): Promise<{ result: BuildResult; head: LiteHeader; level: "lod" | "full" } | null> {
  const h = await liteHeader(b);
  if (!h) return null;
  const { head, data } = h;
  const got = new Map<string, NumArray>();
  let ready = 0;
  try {
    const here = head.levels.filter((l) => data + l.need <= b.length);
    ready = upTo === "lod" && here[0]?.id === "lod" ? 1 : here.length;
    const list = head.arrays.filter((a) => a.l < ready);
    const buf = new ArrayBuffer(list.reduce((s, a) => s + pad8(a.c * CTOR[a.k].BYTES_PER_ELEMENT), 0));
    let o = 0;
    for (let l = 0; l < ready; l++) {
      const plain = await inflate(b.subarray(data + (l ? head.levels[l - 1].need : 0), data + head.levels[l].need));
      let p = 0;
      for (const a of list.filter((x) => x.l === l)) {
        const C = CTOR[a.k];
        const out = new C(buf, o, a.c);
        o += pad8(a.c * C.BYTES_PER_ELEMENT);
        const n = encodedBytes(a.e, a.c, C.BYTES_PER_ELEMENT);
        if (p + n > plain.length) return null;
        decodeArray(a.e, a.q, plain.subarray(p, (p += n)), out);
        got.set(a.n, out);
      }
    }
  } catch (bug0) {
    noteBug(bug0, "lite.unpackPart");
    return null; // poškozený blok
  }
  const all = ready === head.levels.length;
  const meta = head.meta as Omit<BuildResult, "mesh" | "vertices">;
  const pick = <K extends string>(p: string, keys: readonly K[]) => (keys.every((k) => got.has(`${p}.${k}`)) ? (Object.fromEntries(keys.map((k) => [k, got.get(`${p}.${k}`)])) as Record<K, NumArray>) : null);
  const lod = pick("lod", LOD) as MeshData["lod"] | null;
  const open = meta.metrics && (meta.metrics.solids === 0 || meta.metrics.free) ? { open: true } : {}; // volné plochy vidět i z rubu
  if (all) {
    const mesh = pick("mesh", MESH) as MeshData | null;
    if (mesh) Object.assign(mesh, open, lod ? { lod } : {});
    const vertices = got.get("vertices");
    return { result: { ...meta, mesh, ...(vertices ? { vertices: vertices as unknown as BuildResult["vertices"] } : {}) } as BuildResult, head, level: "full" };
  }
  if (!lod) return null;
  const mesh: MeshData = { ...lod, faceGroups: new Int32Array([0, lod.triangles.length, 0]), lines: new Float32Array(0), edgeGroups: new Int32Array(0), ...open };
  return { result: { ...meta, mesh } as BuildResult, head, level: "lod" };
}
