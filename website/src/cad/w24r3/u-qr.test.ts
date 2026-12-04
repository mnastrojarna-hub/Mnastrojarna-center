import { describe, expect, it } from "vitest";
import { encodeQr, qrAlignPositions, qrDataCodewords, qrFormatBits, qrSvg, qrVersionBits, QR_BLOCKS, QR_ECC_PER_BLOCK, QrTooLong, type QrEcc } from "../qr";

// ---- nezávislý dekodér pro test (čte matici ze SVG, ne z kodéru) ----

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

/** matice modulů z SVG (cesta M x,y h1v1h-1z, tichá zóna 4) */
function svgMatrix(svg: string): boolean[][] {
  const dim = Number(/viewBox="0 0 (\d+) /.exec(svg)![1]);
  const n = dim - 8;
  const m = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (const mm of svg.matchAll(/M(\d+),(\d+)h1v1h-1z/g)) m[Number(mm[2]) - 4][Number(mm[1]) - 4] = true;
  return m;
}

const FORMAT_ECC: Record<number, QrEcc> = { 1: "L", 0: "M", 3: "Q", 2: "H" };
const ECC_I: Record<QrEcc, number> = { L: 0, M: 1, Q: 2, H: 3 };

function decode(m: boolean[][]): { text: string; ecc: QrEcc; mask: number; version: number } {
  const n = m.length;
  const ver = (n - 17) / 4;
  expect(Number.isInteger(ver)).toBe(true);
  // vyhledávací vzory: 7×7 rámeček, 3×3 jádro
  for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    for (let k = 0; k < 7; k++) {
      expect(m[oy][ox + k]).toBe(true);
      expect(m[oy + 6][ox + k]).toBe(true);
      expect(m[oy + 3][ox + 3]).toBe(true);
    }
  }
  // formát: čteme obě kopie, hledáme nejbližší platný kód
  const rd = (pts: [number, number][]) => pts.reduce((a, [x, y], i) => a | ((m[y][x] ? 1 : 0) << i), 0);
  const p1: [number, number][] = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const p2: [number, number][] = [];
  for (let i = 0; i < 8; i++) p2.push([n - 1 - i, 8]);
  for (let i = 8; i < 15; i++) p2.push([8, n - 15 + i]);
  const f1 = rd(p1), f2 = rd(p2);
  expect(f1).toBe(f2);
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
    expect(v >>> 12).toBe(ver);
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
      expect(acc).toBe(0);
    }
    data.push(...bl.slice(0, bl.length - el));
  }
  expect(data.length).toBe(qrDataCodewords(ver, ecc));
  // bajtový režim
  const db: number[] = [];
  for (const d of data) for (let i = 7; i >= 0; i--) db.push((d >>> i) & 1);
  const take = (c: number) => {
    let v = 0;
    for (let i = 0; i < c; i++) v = v * 2 + (db.shift() as number);
    return v;
  };
  expect(take(4)).toBe(0b0100);
  const len = take(ver <= 9 ? 8 : 16);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = take(8);
  return { text: new TextDecoder().decode(out), ecc, mask, version: ver };
}

describe("QR kód u sdíleného odkazu (QR-static)", () => {
  it("formátové a verzní bity odpovídají tabulkám normy", () => {
    // ISO/IEC 18004 příloha C: úroveň+maska → 15 bitů
    expect(qrFormatBits("M", 0)).toBe(0b101010000010010);
    expect(qrFormatBits("L", 0)).toBe(0b111011111000100);
    expect(qrFormatBits("Q", 0)).toBe(0b011010101011111);
    expect(qrFormatBits("H", 0)).toBe(0b001011010001001);
    // příloha D: verze 7 a 40
    expect(qrVersionBits(7)).toBe(0b000111110010010100);
    expect(qrVersionBits(40)).toBe(0b101000110001101001);
    // příloha E: polohy zarovnávacích vzorů
    expect(qrAlignPositions(2)).toEqual([6, 18]);
    expect(qrAlignPositions(7)).toEqual([6, 22, 38]);
    expect(qrAlignPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(qrAlignPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
    // kapacity bajtového režimu M (tabulka 7): v1 14 B, v10 213 B, v40 2331 B
    expect(qrDataCodewords(1, "M")).toBe(16);
    expect(qrDataCodewords(10, "M")).toBe(216);
    expect(qrDataCodewords(40, "M")).toBe(2334);
  });

  const cases = [
    "https://mnastrojarna.cz/s#Ab3dE-9xYz",
    "https://example.test/cad/s#q=" + "x".repeat(70),
    "Příliš žluťoučký kůň – sdílený výkres",
    "https://example.test/cad/#d=" + "AbCdEfGh0123456789-_".repeat(30),
    "https://example.test/cad/#d=" + "Zz09".repeat(500),
  ];
  for (const t of cases) {
    it(`zakóduje a dekóduje ${t.length} znaků (úroveň M, každá maska)`, () => {
      const q = encodeQr(t);
      expect(q.ecc).toBe("M");
      const back = decode(svgMatrix(qrSvg(q)));
      expect(back.text).toBe(t);
      expect(back.ecc).toBe("M");
      expect(back.version).toBe(q.version);
      // všechny masky čitelné (volba masky je jen optimalizace)
      for (let mk = 0; mk < 8; mk++) expect(decode(encodeQr(t, "M", mk).modules).text).toBe(t);
    });
  }

  it("nejmenší verze a úrovně L/Q/H", () => {
    expect(encodeQr("https://mnastrojarna.cz/s#Ab3dE-9xYz").version).toBe(3);
    for (const e of ["L", "Q", "H"] as const) expect(decode(encodeQr("ABC-123 sdílení", e).modules)).toMatchObject({ text: "ABC-123 sdílení", ecc: e });
  });

  it("příliš dlouhý odkaz se odmítne (nic se tiše neořízne)", () => {
    expect(() => encodeQr("x".repeat(2332))).toThrow(QrTooLong);
    expect(encodeQr("x".repeat(2331)).version).toBe(40);
  });
});
