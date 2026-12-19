/**
 * Nezávislý dekodér QR kódu pro testy (vlna 25 a15b) – čte matici modulů, ne kodér: formát, maska, Reed–Solomon (syndromy
 * přes tabulky log/exp, jiná cesta výpočtu než kodér cad/qr.ts), bajtový režim. Převzato z w24r3/u-qr.test.ts bez vitest.
 * Matice z vyplněných plošek listu (PDF / SVG zpětně přečtené cad/drawing-readback.ts): `matrixFromFills`.
 */
import { qrAlignPositions, qrDataCodewords, QR_BLOCKS, QR_ECC_PER_BLOCK, type QrEcc } from "../qr";
import type { Vec2 } from "../types";

const must = (ok: boolean, what: string) => {
  if (!ok) throw new Error(`QR: ${what}`);
};

/** GF(256) přes tabulky log/exp (kodér násobí bitově – jiná cesta výpočtu) */
const EXP: number[] = [];
const LOG: number[] = new Array(256).fill(0);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

const FORMAT_ECC: Record<number, QrEcc> = { 1: "L", 0: "M", 3: "Q", 2: "H" };
const ECC_I: Record<QrEcc, number> = { L: 0, M: 1, Q: 2, H: 3 };

export function decodeQrMatrix(m: boolean[][]): { text: string; ecc: QrEcc; mask: number; version: number } {
  const n = m.length;
  const ver = (n - 17) / 4;
  must(Number.isInteger(ver) === true, "Number.isInteger(ver)");
  // vyhledávací vzory: 7×7 rámeček, 3×3 jádro
  for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    for (let k = 0; k < 7; k++) {
      must(m[oy][ox + k] === true, "m[oy][ox + k]");
      must(m[oy + 6][ox + k] === true, "m[oy + 6][ox + k]");
      must(m[oy + 3][ox + 3] === true, "m[oy + 3][ox + 3]");
    }
  }
  // formát: čteme obě kopie, hledáme nejbližší platný kód
  const rd = (pts: [number, number][]) => pts.reduce((a, [x, y], i) => a | ((m[y][x] ? 1 : 0) << i), 0);
  const p1: [number, number][] = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const p2: [number, number][] = [];
  for (let i = 0; i < 8; i++) p2.push([n - 1 - i, 8]);
  for (let i = 8; i < 15; i++) p2.push([8, n - 15 + i]);
  const f1 = rd(p1), f2 = rd(p2);
  must(f1 === f2, "f1");
  const fdata = (f1 ^ 0x5412) >>> 10;
  const ecc = FORMAT_ECC[fdata >>> 3];
  const mask = fdata & 7;
  // funkční moduly
  const fn = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const mark = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < n && y < n) fn[y][x] = true;
  };
  mark(0, 0, 9, 9);
  mark(n - 8, 0, 8, 9);
  mark(0, n - 8, 9, 8);
  mark(6, 0, 1, n);
  mark(0, 6, n, 1);
  const al = qrAlignPositions(ver);
  const last = al.length - 1;
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; // překryv s vyhledávacími vzory
    mark(ax - 2, ay - 2, 5, 5);
  }));
  if (ver >= 7) {
    mark(n - 11, 0, 3, 6);
    mark(0, n - 11, 6, 3);
    let v = 0;
    for (let i = 0; i < 18; i++) v |= (m[Math.floor(i / 3)][n - 11 + (i % 3)] ? 1 : 0) << i;
    must(v >>> 12 === ver, "v >>> 12");
  }
  const maskF = [
    (x: number, y: number) => (x + y) % 2 === 0,
    (_x: number, y: number) => y % 2 === 0,
    (x: number, _y: number) => x % 3 === 0,
    (x: number, y: number) => (x + y) % 3 === 0,
    (x: number, y: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
    (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][mask];
  // čtení cik-cak od pravého dolního rohu po dvojsloupcích
  const bits: number[] = [];
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) {
      const y = upward ? n - 1 - k : k;
      for (const x of [col, col - 1]) if (!fn[y][x]) bits.push((m[y][x] !== maskF(x, y) ? 1 : 0));
    }
    upward = !upward;
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  // rozložení do bloků
  const e = ECC_I[ecc];
  const nb = QR_BLOCKS[e][ver], el = QR_ECC_PER_BLOCK[e][ver];
  const total = bytes.length;
  const longCount = total % nb;
  const shortLen = Math.floor(total / nb);
  const blocks: number[][] = Array.from({ length: nb }, () => []);
  let k = 0;
  const dataLen = (b: number) => shortLen - el + (b >= nb - longCount ? 1 : 0);
  for (let i = 0; i < shortLen - el + 1; i++) for (let b = 0; b < nb; b++) if (i < dataLen(b)) blocks[b].push(bytes[k++]);
  for (let i = 0; i < el; i++) for (let b = 0; b < nb; b++) blocks[b].push(bytes[k++]);
  const data: number[] = [];
  for (const bl of blocks) {
    // syndromy: polynom kódového slova má kořeny α^0 … α^(el−1)
    for (let s = 0; s < el; s++) {
      let acc = 0;
      for (const c of bl) acc = mul(acc, EXP[s]) ^ c;
      must(acc === 0, "acc");
    }
    data.push(...bl.slice(0, bl.length - el));
  }
  must(data.length === qrDataCodewords(ver, ecc), "data.length");
  // bajtový režim
  const db: number[] = [];
  for (const d of data) for (let i = 7; i >= 0; i--) db.push((d >>> i) & 1);
  const take = (c: number) => {
    let v = 0;
    for (let i = 0; i < c; i++) v = v * 2 + (db.shift() as number);
    return v;
  };
  must(take(4) === 0b0100, "take(4)");
  const len = take(ver <= 9 ? 8 : 16);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = take(8);
  return { text: new TextDecoder().decode(out), ecc, mask, version: ver };
}


/** matice modulů z vyplněných obdélníků (souřadnice listu) uvnitř `box`; modul = nejmenší výška obdélníku */
export function matrixFromFills(fills: readonly Vec2[][], box: { x: number; y: number; w: number; h: number }): boolean[][] {
  const rects = fills
    .map((f) => ({ x0: Math.min(...f.map((p) => p[0])), x1: Math.max(...f.map((p) => p[0])), y0: Math.min(...f.map((p) => p[1])), y1: Math.max(...f.map((p) => p[1])), n: f.length }))
    .filter((r) => r.x0 >= box.x - 0.01 && r.x1 <= box.x + box.w + 0.01 && r.y0 >= box.y - 0.01 && r.y1 <= box.y + box.h + 0.01 && r.y1 - r.y0 > 0.05);
  must(rects.length > 20, "na listu nejsou moduly QR");
  // modul musí být skutečně vyplněný obdélník (plocha polygonu = plocha obálky); trojúhelník nebo jiný tvar
  // by se z obálek „dekódoval“, ale skener z vykreslené plochy ho nepřečte (vlna 25 kolo 7, N1)
  const inBox = fills.filter((f) => {
    const xs = f.map((p) => p[0]);
    const ys = f.map((p) => p[1]);
    return Math.min(...xs) >= box.x - 0.01 && Math.max(...xs) <= box.x + box.w + 0.01 && Math.min(...ys) >= box.y - 0.01 && Math.max(...ys) <= box.y + box.h + 0.01 && Math.max(...ys) - Math.min(...ys) > 0.05;
  });
  const bad = inBox.filter((f) => {
    let a = 0;
    for (let i = 0; i < f.length; i++) {
      const [x1, y1] = f[i];
      const [x2, y2] = f[(i + 1) % f.length];
      a += x1 * y2 - x2 * y1;
    }
    const bw = Math.max(...f.map((p) => p[0])) - Math.min(...f.map((p) => p[0]));
    const bh = Math.max(...f.map((p) => p[1])) - Math.min(...f.map((p) => p[1]));
    return Math.abs(a) / 2 < 0.9 * bw * bh;
  });
  must(bad.length === 0, `moduly QR nejsou vyplněné obdélníky (${bad.length} jiného tvaru) – kód nejde naskenovat`);
  const m = Math.min(...rects.map((r) => r.y1 - r.y0));
  const x0 = Math.min(...rects.map((r) => r.x0));
  const y0 = Math.min(...rects.map((r) => r.y0));
  const n = Math.round((Math.max(...rects.map((r) => r.x1)) - x0) / m);
  const mat = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (const r of rects) {
    const row = Math.round((r.y0 - y0) / m);
    for (let c = Math.round((r.x0 - x0) / m); c < Math.round((r.x1 - x0) / m); c++) if (row < n && c < n) mat[row][c] = true;
  }
  return mat;
}
