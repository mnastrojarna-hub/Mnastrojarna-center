/**
 * Malý vlastní kodér QR kódu (ISO/IEC 18004) bez závislostí – pro dialog Sdílet (rozhodnutí majitele, plán kap. 11.7).
 * Jen bajtový režim (UTF-8), úroveň opravy chyb M (výchozí), verze 1–40, automatická volba masky podle penalizace.
 * Výstup: matice modulů (true = tmavý), SVG a kreslení na plátno (PNG v prohlížeči přes canvas.toBlob).
 */

export type QrEcc = "L" | "M" | "Q" | "H";

/** pořadí v tabulkách L, M, Q, H; formátové bity: L=01, M=00, Q=11, H=10 */
const ECC_IDX: Record<QrEcc, number> = { L: 0, M: 1, Q: 2, H: 3 };
const ECC_FORMAT: Record<QrEcc, number> = { L: 1, M: 0, Q: 3, H: 2 };

// prettier-ignore
export const QR_ECC_PER_BLOCK: readonly (readonly number[])[] = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
// prettier-ignore
export const QR_BLOCKS: readonly (readonly number[])[] = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

export type QrCode = { version: number; size: number; ecc: QrEcc; mask: number; modules: boolean[][] };

/** počet modulů pro data a opravné kódy (bez funkčních vzorů) */
export function qrRawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

/** počet datových kódových slov (bez opravných) */
export function qrDataCodewords(ver: number, ecc: QrEcc): number {
  const e = ECC_IDX[ecc];
  return Math.floor(qrRawModules(ver) / 8) - QR_ECC_PER_BLOCK[e][ver] * QR_BLOCKS[e][ver];
}

export function qrAlignPositions(ver: number): number[] {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const size = ver * 4 + 17;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

/** násobení v GF(256) s polynomem 0x11D */
export function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

export function rsDivisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = gfMul(r[j], root);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return r;
}

export function rsRemainder(data: readonly number[], div: readonly number[]): number[] {
  const r = new Array<number>(div.length).fill(0);
  for (const b of data) {
    const f = b ^ (r.shift() as number);
    r.push(0);
    for (let i = 0; i < div.length; i++) r[i] ^= gfMul(div[i], f);
  }
  return r;
}

/** 15 bitů formátu (úroveň + maska) včetně BCH a masky 0x5412 */
export function qrFormatBits(ecc: QrEcc, mask: number): number {
  const data = (ECC_FORMAT[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** 18 bitů verze (od verze 7) */
export function qrVersionBits(ver: number): number {
  let rem = ver;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (ver << 12) | rem;
}

export function qrMaskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

const bit = (v: number, i: number) => ((v >>> i) & 1) !== 0;

export class QrTooLong extends Error {}

/** UTF-8 bajty textu (TextEncoder je v prohlížeči i v Node) */
const utf8 = (s: string) => Array.from(new TextEncoder().encode(s));

/** nejmenší verze, do které se text vejde, nebo null */
export function qrFitVersion(bytes: number, ecc: QrEcc = "M"): number | null {
  for (let v = 1; v <= 40; v++) {
    const cc = v <= 9 ? 8 : 16;
    if (4 + cc + bytes * 8 <= qrDataCodewords(v, ecc) * 8) return v;
  }
  return null;
}

/** Zakóduje text do QR (bajtový režim). Příliš dlouhý text → QrTooLong (volající ukáže hlášku, nic tiše neořízne). */
export function encodeQr(text: string, ecc: QrEcc = "M", forceMask?: number): QrCode {
  const data = utf8(text);
  const ver = qrFitVersion(data.length, ecc);
  if (ver === null) throw new QrTooLong(`text má ${data.length} B, QR (úroveň ${ecc}) pojme nejvýš ${qrDataCodewords(40, ecc) - 3} B`);
  const capBits = qrDataCodewords(ver, ecc) * 8;
  const bits: number[] = [];
  const push = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  push(0b0100, 4);
  push(data.length, ver <= 9 ? 8 : 16);
  for (const b of data) push(b, 8);
  push(0, Math.min(4, capBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  const cw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; cw.length < capBits / 8; pad ^= 0xec ^ 0x11) cw.push(pad);

  // bloky a opravné kódy, prokládání
  const e = ECC_IDX[ecc];
  const nBlocks = QR_BLOCKS[e][ver];
  const eccLen = QR_ECC_PER_BLOCK[e][ver];
  const raw = Math.floor(qrRawModules(ver) / 8);
  const nShort = nBlocks - (raw % nBlocks);
  const shortLen = Math.floor(raw / nBlocks);
  const div = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = cw.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ec = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ec));
  }
  const all: number[] = [];
  for (let i = 0; i < blocks[0].length; i++)
    for (let j = 0; j < blocks.length; j++) if (i !== shortLen - eccLen || j >= nShort) all.push(blocks[j][i]);

  // funkční vzory
  const size = ver * 4 + 17;
  const mod = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, d: boolean) => {
    mod[y][x] = d;
    fn[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
  }
  const al = qrAlignPositions(ver);
  for (let i = 0; i < al.length; i++)
    for (let j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  const drawFormat = (mask: number) => {
    const b = qrFormatBits(ecc, mask);
    for (let i = 0; i <= 5; i++) set(8, i, bit(b, i));
    set(8, 7, bit(b, 6));
    set(8, 8, bit(b, 7));
    set(7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(b, i));
    set(8, size - 8, true); // tmavý modul
  };
  drawFormat(0);
  if (ver >= 7) {
    const b = qrVersionBits(ver);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), c = Math.floor(i / 3);
      set(a, c, bit(b, i));
      set(c, a, bit(b, i));
    }
  }

  // data cik-cak
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? size - 1 - v : v;
        if (!fn[y][x] && i < all.length * 8) {
          mod[y][x] = bit(all[i >>> 3], 7 - (i & 7));
          i++;
        }
      }
  }

  const applyMask = (m: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && qrMaskBit(m, x, y)) mod[y][x] = !mod[y][x];
  };
  let best = forceMask ?? -1;
  if (best < 0) {
    let bestP = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = qrPenalty(mod);
      if (p < bestP) {
        bestP = p;
        best = m;
      }
      applyMask(m); // XOR zpět
    }
  }
  applyMask(best);
  drawFormat(best);
  return { version: ver, size, ecc, mask: best, modules: mod };
}

/** penalizace masky (pravidla N1–N4 normy) */
export function qrPenalty(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  const line = (get: (k: number) => boolean) => {
    let run = 1;
    for (let k = 1; k <= n; k++) {
      if (k < n && get(k) === get(k - 1)) run++;
      else {
        if (run >= 5) p += 3 + (run - 5);
        run = 1;
      }
    }
    // vzor 1:1:3:1:1 se 4 světlými moduly z jedné strany
    const pat = [true, false, true, true, true, false, true];
    for (let k = 0; k + 7 <= n; k++) {
      let ok = true;
      for (let t = 0; t < 7 && ok; t++) if (get(k + t) !== pat[t]) ok = false;
      if (!ok) continue;
      const lightBefore = [1, 2, 3, 4].every((t) => k - t < 0 || !get(k - t));
      const lightAfter = [0, 1, 2, 3].every((t) => k + 7 + t >= n || !get(k + 7 + t));
      if (lightBefore || lightAfter) p += 40;
    }
  };
  for (let y = 0; y < n; y++) line((k) => m[y][k]);
  for (let x = 0; x < n; x++) line((k) => m[k][x]);
  for (let y = 0; y + 1 < n; y++) for (let x = 0; x + 1 < n; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
  let dark = 0;
  for (const r of m) for (const v of r) if (v) dark++;
  const total = n * n;
  p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return p;
}

/** SVG s tichou zónou 4 moduly; jedna cesta (každý tmavý modul = čtvereček 1×1) */
export function qrSvg(q: QrCode, opts: { border?: number; px?: number } = {}): string {
  const b = opts.border ?? 4;
  const dim = q.size + b * 2;
  const px = opts.px ?? dim * 8;
  let d = "";
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y][x]) d += `M${x + b},${y + b}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${d}" fill="#000000"/></svg>`;
}

/** Nakreslí QR na plátno (scale px na modul, tichá zóna 4 moduly) */
export function qrDrawCanvas(q: QrCode, canvas: HTMLCanvasElement, scale: number, border = 4) {
  const dim = (q.size + border * 2) * scale;
  canvas.width = dim;
  canvas.height = dim;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, dim, dim);
  g.fillStyle = "#000000";
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y][x]) g.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
}
