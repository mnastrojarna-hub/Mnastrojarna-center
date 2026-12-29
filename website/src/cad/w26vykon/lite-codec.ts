/**
 * Komprese polí odlehčeného dílu (vlna 26, B4): celočíselná mřížka → rozdíly → bajtové roviny → deflate.
 *
 * Ztráta je jen v kreslené síti a má pevnou mez: poloha nejvýš půl kroku mřížky (krok ≤ 2⁻¹¹ mm, chyba ≤ 0,00025 mm; u drobných
 * dílů jemnější podle velikosti), normála do 0,1°. Indexy, skupiny ploch a hran i změřené hodnoty jsou beze ztráty. Přesné
 * těleso se nemění – měření, vazby a export jdou vždy z něj.
 */
export type Enc = "raw" | "pos" | "oct" | "d1" | "d3";
export type NumArray = Float32Array | Float64Array | Uint32Array | Int32Array;
/** normály: počet dílků osmistěnu na poloosu (12 bitů); osy souřadnic vyjdou přesně */
const OCT = 2047;

const zig = (x: number) => (x << 1) ^ (x >> 31);
const zag = (x: number) => (x >>> 1) ^ -(x & 1);
const fround = Math.fround;

/** nejvyšší absolutní hodnota; NaN = pole obsahuje neplatné číslo */
function maxAbs(a: NumArray): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i]);
    if (!(v <= 3.4e38)) return NaN;
    if (v > m) m = v;
  }
  return m;
}

/** 32bitová čísla → čtyři bajtové roviny (malé rozdíly = dlouhé běhy nul) */
function planes(a: Int32Array): Uint8Array {
  const n = a.length;
  const o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = a[i];
    o[i] = v;
    o[n + i] = v >>> 8;
    o[2 * n + i] = v >>> 16;
    o[3 * n + i] = v >>> 24;
  }
  return o;
}
function unplanes(b: Uint8Array): Int32Array {
  const n = b.length >> 2;
  const o = new Int32Array(n);
  for (let i = 0; i < n; i++) o[i] = b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16) | (b[3 * n + i] << 24);
  return o;
}
/** rozdíly proti předchozímu bodu; složky za sebou (všechna x, všechna y, …) */
function delta(at: (i: number) => number, len: number, st: number): Int32Array {
  const m = len / st;
  const o = new Int32Array(len);
  for (let c = 0; c < st; c++) {
    let p = 0;
    for (let i = 0; i < m; i++) {
      const v = at(i * st + c) | 0;
      o[c * m + i] = zig((v - p) | 0);
      p = v;
    }
  }
  return o;
}
function undelta(d: Int32Array, st: number, put: (i: number, v: number) => void): void {
  const m = d.length / st;
  for (let c = 0; c < st; c++) {
    let p = 0;
    for (let i = 0; i < m; i++) {
      p = (p + zag(d[c * m + i])) | 0;
      put(i * st + c, p);
    }
  }
}

/** Zakóduje pole; `q` = krok mřížky polohy. Co nejde převést bez pravidel výše (neplatná čísla, nulové normály), zůstane `raw`. */
export function encodeArray(name: string, a: NumArray): { e: Enc; q?: number; b: Uint8Array } {
  const raw = { e: "raw" as const, b: new Uint8Array(a.buffer, a.byteOffset, a.byteLength).slice() };
  if (!a.length || a instanceof Float64Array) return raw;
  if (!(a instanceof Float32Array)) {
    const st = name.endsWith("Groups") && a.length % 3 === 0 ? 3 : 1;
    return { e: st === 3 ? "d3" : "d1", b: planes(delta((i) => a[i], a.length, st)) };
  }
  if (a.length % 3) return raw;
  const max = maxAbs(a);
  if (Number.isNaN(max)) return raw;
  if (name.endsWith("normals")) {
    const uv = new Int32Array((a.length / 3) * 2);
    for (let i = 0, k = 0; i < a.length; i += 3) {
      const s = Math.abs(a[i]) + Math.abs(a[i + 1]) + Math.abs(a[i + 2]);
      if (s < 0.5) return raw; // nulová normála směr nemá
      let x = a[i] / s;
      let y = a[i + 1] / s;
      if (a[i + 2] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      uv[k++] = Math.round(x * OCT);
      uv[k++] = Math.round(y * OCT);
    }
    return { e: "oct", b: planes(delta((i) => uv[i], uv.length, 2)) };
  }
  const q = 2 ** Math.max(Math.min(-11, Math.ceil(Math.log2(max || 1)) - 18), Math.ceil(Math.log2(max || 1)) - 30);
  return { e: "pos", q, b: planes(delta((i) => Math.round(a[i] / q), a.length, 3)) };
}

export const encodedBytes = (e: Enc, count: number, wide: number) => (e === "raw" ? count * wide : e === "oct" ? (count / 3) * 8 : count * 4);

export function decodeArray(e: Enc, q: number | undefined, b: Uint8Array, out: NumArray): void {
  if (e === "raw") return void new Uint8Array(out.buffer, out.byteOffset, out.byteLength).set(b);
  const d = unplanes(b);
  if (e === "pos") return undelta(d, 3, (i, v) => (out[i] = v * q!));
  if (e !== "oct") return undelta(d, e === "d3" ? 3 : 1, (i, v) => (out[i] = v));
  const uv = new Int32Array(d.length);
  undelta(d, 2, (i, v) => (uv[i] = v));
  for (let k = 0, i = 0; k < uv.length; k += 2, i += 3) {
    let x = uv[k] / OCT;
    let y = uv[k + 1] / OCT;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = Math.hypot(x, y, z) || 1;
    out[i] = fround(x / l);
    out[i + 1] = fround(y / l);
    out[i + 2] = fround(z / l);
  }
}

// ---------------- deflate ----------------

const through = async (b: Uint8Array, t: GenericTransformStream): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
/** `deflate-raw` umí Chrome 103+, Firefox 113+, Safari 16.4+ i Node; kde chybí, mezipaměť se nezapne (lite-idb.ts) */
export const canDeflate = typeof CompressionStream === "function";
export const deflate = (b: Uint8Array) => through(b, new CompressionStream("deflate-raw"));
/** Rozbalí; poškozená data vyhodí chybu. */
export const inflate = (b: Uint8Array) => through(b, new DecompressionStream("deflate-raw"));
