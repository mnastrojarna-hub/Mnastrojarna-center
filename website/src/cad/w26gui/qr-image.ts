/**
 * QR kód z OBRÁZKU (vlna 26, M26-01 doplněk): člověk pošle agentovi místo odkazu fotku nebo snímek obrazovky s QR kódem,
 * nebo ho v aplikaci vloží do pole „Otevřít sdílený dokument“. Čistá funkce nad pixely (RGBA), stejná v prohlížeči i v Node:
 * převod na šedou → prahování (globální i místní) → tři vyhledávací vzory 1:1:3:1:1 → zarovnávací vzor → perspektiva →
 * matice modulů → formát, maska a Reed–Solomon S OPRAVOU chyb (fotka, JPEG, šikmý pohled). Bez závislostí.
 */
import { qrAlignPositions, qrDataCodewords, qrFormatBits, qrMaskBit, QR_BLOCKS, QR_ECC_PER_BLOCK, type QrEcc } from "../qr";

export type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
type P = { x: number; y: number };
type Finder = P & { m: number; n: number };
type Bin = { w: number; h: number; d: Uint8Array };

/* ───────────── GF(256), Reed–Solomon ───────────── */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const inv = (a: number) => EXP[255 - LOG[a]];

/** opraví blok (data + `el` opravných slov) na místě; false = víc chyb, než jde opravit */
export function rsCorrect(bl: number[], el: number): boolean {
  const syn: number[] = [];
  let bad = false;
  for (let s = 0; s < el; s++) {
    let a = 0;
    for (const c of bl) a = mul(a, EXP[s]) ^ c;
    syn.push(a);
    if (a) bad = true;
  }
  if (!bad) return true;
  // Berlekamp–Massey: polynom polohy chyb (nejnižší řád první)
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let n = 0; n < el; n++) {
    let d = syn[n];
    for (let i = 1; i <= L; i++) d ^= mul(C[i] ?? 0, syn[n - i]);
    if (!d) {
      m++;
      continue;
    }
    const T = C.slice();
    const k = mul(d, inv(b));
    for (let i = 0; i < B.length; i++) C[i + m] = (C[i + m] ?? 0) ^ mul(k, B[i]);
    for (let i = 0; i < C.length; i++) C[i] ??= 0;
    if (2 * L <= n) {
      L = n + 1 - L;
      B = T;
      b = d;
      m = 1;
    } else m++;
  }
  if (2 * L > el) return false;
  // Chien: kořeny; Forney: velikosti
  const pos: number[] = [];
  for (let i = 0; i < bl.length; i++) {
    const x = EXP[(255 - (i % 255)) % 255];
    let v = 0;
    for (let j = C.length - 1; j >= 0; j--) v = mul(v, x) ^ C[j];
    if (!v) pos.push(i);
  }
  if (pos.length !== L) return false;
  const om: number[] = new Array(el).fill(0);
  for (let i = 0; i < el; i++) for (let j = 0; j <= i && j < C.length; j++) om[i] ^= mul(C[j], syn[i - j]);
  for (const i of pos) {
    const xi = EXP[(255 - (i % 255)) % 255];
    let num = 0;
    for (let j = el - 1; j >= 0; j--) num = mul(num, xi) ^ om[j];
    let den = 0;
    for (let j = 1; j < C.length; j += 2) {
      let t = C[j];
      for (let k = 0; k < j - 1; k++) t = mul(t, xi);
      den ^= t;
    }
    if (!den) return false;
    bl[bl.length - 1 - i] ^= mul(EXP[i % 255], mul(num, inv(den)));
  }
  for (let s = 0; s < el; s++) {
    let a = 0;
    for (const c of bl) a = mul(a, EXP[s]) ^ c;
    if (a) return false;
  }
  return true;
}

/* ───────────── matice → text (s opravou chyb) ───────────── */
const ECCS: QrEcc[] = ["L", "M", "Q", "H"];
const ones = (v: number) => {
  let n = 0;
  for (; v; v &= v - 1) n++;
  return n;
};

export function decodeModules(m: boolean[][]): string | null {
  const n = m.length;
  const ver = (n - 17) / 4;
  if (!Number.isInteger(ver) || ver < 1 || ver > 40) return null;
  const rd = (pts: number[][]) => pts.reduce((a, [x, y], i) => a | ((m[y][x] ? 1 : 0) << i), 0);
  const p1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const p2 = Array.from({ length: 15 }, (_, i) => (i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]));
  const f1 = rd(p1), f2 = rd(p2);
  const cand: { ecc: QrEcc; mask: number; d: number }[] = [];
  for (const ecc of ECCS)
    for (let mask = 0; mask < 8; mask++) {
      const c = qrFormatBits(ecc, mask);
      cand.push({ ecc, mask, d: Math.min(ones(c ^ f1), ones(c ^ f2)) });
    }
  cand.sort((a, b) => a.d - b.d);
  if (cand[0].d > 3) return null;
  const fn = Array.from({ length: n }, () => new Uint8Array(n));
  const mark = (x0: number, y0: number, w: number, h: number) => {
    for (let y = Math.max(0, y0); y < Math.min(n, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(n, x0 + w); x++) fn[y][x] = 1;
  };
  mark(0, 0, 9, 9);
  mark(n - 8, 0, 8, 9);
  mark(0, n - 8, 9, 8);
  mark(6, 0, 1, n);
  mark(0, 6, n, 1);
  const al = qrAlignPositions(ver);
  const last = al.length - 1;
  al.forEach((ax, i) => al.forEach((ay, j) => !((i === 0 && (j === 0 || j === last)) || (i === last && j === 0)) && mark(ax - 2, ay - 2, 5, 5)));
  if (ver >= 7) {
    mark(n - 11, 0, 3, 6);
    mark(0, n - 11, 6, 3);
  }
  for (const { ecc, mask, d } of cand.slice(0, 3)) {
    if (d > 3) break;
    const t = readData(m, fn, ver, ecc, mask);
    if (t !== null) return t;
  }
  return null;
}

function readData(m: boolean[][], fn: Uint8Array[], ver: number, ecc: QrEcc, mask: number): string | null {
  const n = m.length;
  const bytes: number[] = [];
  let cur = 0, nb = 0;
  for (let col = n - 1, up = true; col > 0; col -= 2, up = !up) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) {
      const y = up ? n - 1 - k : k;
      for (const x of [col, col - 1])
        if (!fn[y][x]) {
          cur = (cur << 1) | (m[y][x] !== qrMaskBit(mask, x, y) ? 1 : 0);
          if (++nb === 8) {
            bytes.push(cur);
            cur = nb = 0;
          }
        }
    }
  }
  const e = ECCS.indexOf(ecc);
  const blocksN = QR_BLOCKS[e][ver], el = QR_ECC_PER_BLOCK[e][ver];
  const total = bytes.length, shortLen = Math.floor(total / blocksN), longN = total % blocksN;
  const blocks: number[][] = Array.from({ length: blocksN }, () => []);
  let k = 0;
  for (let i = 0; i <= shortLen - el; i++) for (let b = 0; b < blocksN; b++) if (i < shortLen - el + (b >= blocksN - longN ? 1 : 0)) blocks[b].push(bytes[k++]);
  for (let i = 0; i < el; i++) for (let b = 0; b < blocksN; b++) blocks[b].push(bytes[k++]);
  const data: number[] = [];
  for (const bl of blocks) {
    if (!rsCorrect(bl, el)) return null;
    data.push(...bl.slice(0, bl.length - el));
  }
  if (data.length !== qrDataCodewords(ver, ecc)) return null;
  return readSegments(data, ver);
}

const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
function readSegments(data: number[], ver: number): string | null {
  let p = 0;
  const end = data.length * 8;
  const take = (c: number) => {
    let v = 0;
    for (let i = 0; i < c; i++, p++) v = v * 2 + (p < end ? (data[p >> 3] >> (7 - (p & 7))) & 1 : 0);
    return v;
  };
  const band = ver <= 9 ? 0 : ver <= 26 ? 1 : 2;
  const out: number[] = [];
  const add = (s: string) => {
    for (const b of new TextEncoder().encode(s)) out.push(b);
  };
  while (p + 4 <= end) {
    const mode = take(4);
    if (mode === 0) break;
    if (mode === 4) for (let c = take(band ? 16 : 8); c > 0 && p < end; c--) out.push(take(8));
    else if (mode === 1) {
      let c = take([10, 12, 14][band]);
      for (; c >= 3; c -= 3) add(String(take(10)).padStart(3, "0"));
      if (c) add(String(take(c === 2 ? 7 : 4)).padStart(c, "0"));
    } else if (mode === 2) {
      let c = take([9, 11, 13][band]);
      for (; c >= 2; c -= 2) {
        const v = take(11);
        add(ALNUM[Math.floor(v / 45)] + ALNUM[v % 45]);
      }
      if (c) add(ALNUM[take(6)]);
    } else if (mode === 7) {
      const b = take(8);
      if (b & 128) take(b & 64 ? 16 : 8); // ECI: obsah je stejně UTF-8 / ASCII odkaz
    } else return null;
  }
  return out.length ? new TextDecoder().decode(new Uint8Array(out)) : null;
}

/* ───────────── obraz → matice ───────────── */
function grayOf(px: Pixels, max: number): { w: number; h: number; g: Uint8Array } {
  const k = Math.max(1, Math.max(px.width, px.height) / max);
  const w = Math.max(1, Math.floor(px.width / k)), h = Math.max(1, Math.floor(px.height / k));
  const g = new Uint8Array(w * h);
  const at = (i: number) => {
    const a = px.data[i + 3] / 255;
    return (px.data[i] * 0.299 + px.data[i + 1] * 0.587 + px.data[i + 2] * 0.114) * a + 255 * (1 - a);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // průměr zdrojových bodů (zmenšení velké fotky nezruší tenké moduly)
      const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.floor((x + 1) * k)), y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.floor((y + 1) * k));
      let s = 0, c = 0;
      for (let yy = y0; yy < y1 && yy < px.height; yy++) for (let xx = x0; xx < x1 && xx < px.width; xx++, c++) s += at((yy * px.width + xx) * 4);
      g[y * w + x] = c ? s / c : 255;
    }
  return { w, h, g };
}
function otsu(g: Uint8Array): number {
  const hist = new Float64Array(256);
  for (const v of g) hist[v]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = -1, t = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    const wF = g.length - wB;
    if (!wB) continue;
    if (!wF) break;
    sB += i * hist[i];
    const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (v > best) {
      best = v;
      t = i;
    }
  }
  return t;
}
/** prahování: `win` = 0 globální (Otsu), jinak průměr okna (nerovnoměrné světlo na fotce) */
function binarize(im: { w: number; h: number; g: Uint8Array }, win: number): Bin {
  const { w, h, g } = im;
  const d = new Uint8Array(w * h);
  if (!win) {
    const t = otsu(g);
    for (let i = 0; i < d.length; i++) d[i] = g[i] <= t ? 1 : 0;
    return { w, h, d };
  }
  const S = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let r = 0;
    for (let x = 0; x < w; x++) {
      r += g[y * w + x];
      S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r;
    }
  }
  const q = Math.max(4, Math.round(win / 2));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - q), x1 = Math.min(w, x + q + 1), y0 = Math.max(0, y - q), y1 = Math.min(h, y + q + 1);
      const mean = (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      d[y * w + x] = g[y * w + x] < mean - 6 ? 1 : 0;
    }
  return { w, h, d };
}

const RATIO = [1, 1, 3, 1, 1];
const isFinder = (r: number[]) => {
  const t = r[0] + r[1] + r[2] + r[3] + r[4];
  if (t < 7) return 0;
  const m = t / 7;
  for (let i = 0; i < 5; i++) if (Math.abs(r[i] - RATIO[i] * m) > RATIO[i] * m * (i === 2 ? 0.4 : 0.6)) return 0;
  return m;
};
/** běhy ze středu do obou stran ve směru (dx, dy): vrátí střed a modul, nebo null */
function cross(b: Bin, x: number, y: number, dx: number, dy: number, maxLen: number): { c: number; m: number } | null {
  const at = (k: number) => {
    const xx = x + dx * k, yy = y + dy * k;
    return xx < 0 || yy < 0 || xx >= b.w || yy >= b.h ? -1 : b.d[yy * b.w + xx];
  };
  if (at(0) !== 1) return null;
  const r = [0, 0, 0, 0, 0];
  let k = 0;
  while (at(k) === 1 && r[2] < maxLen) r[2]++, k++;
  while (at(k) === 0 && r[3] < maxLen) r[3]++, k++;
  while (at(k) === 1 && r[4] < maxLen) r[4]++, k++;
  const fwd = k - r[4] - r[3];
  k = -1;
  let back = 0;
  while (at(k) === 1 && r[2] < maxLen) r[2]++, back++, k--;
  while (at(k) === 0 && r[1] < maxLen) r[1]++, k--;
  while (at(k) === 1 && r[0] < maxLen) r[0]++, k--;
  const m = isFinder(r);
  return m ? { c: (fwd - back) / 2 - 0.5 + 0.0, m } : null;
}
function finders(b: Bin): Finder[] {
  const list: Finder[] = [];
  const step = Math.max(1, Math.floor(b.h / 500));
  for (let y = 0; y < b.h; y += step) {
    const r = [0, 0, 0, 0, 0];
    let prev = 0;
    const test = (xEnd: number) => {
      const m = isFinder(r);
      if (!m) return;
      const cx = Math.round(xEnd - r[4] - r[3] - r[2] / 2);
      const v = cross(b, cx, y, 0, 1, m * 8);
      if (!v) return;
      const cy = Math.round(y + v.c);
      const h = cross(b, cx, cy, 1, 0, m * 8);
      if (!h || h.m > v.m * 2 || v.m > h.m * 2) return;
      const fx = cx + h.c + 0.5, fy = y + v.c + 0.5, fm = (h.m + v.m) / 2;
      const hit = list.find((f) => Math.hypot(f.x - fx, f.y - fy) < Math.max(2, fm * 2.5) && Math.abs(f.m - fm) < f.m * 0.7);
      if (hit) {
        hit.x = (hit.x * hit.n + fx) / (hit.n + 1);
        hit.y = (hit.y * hit.n + fy) / (hit.n + 1);
        hit.m = (hit.m * hit.n + fm) / (hit.n + 1);
        hit.n++;
      } else list.push({ x: fx, y: fy, m: fm, n: 1 });
    };
    for (let x = 0; x < b.w; x++) {
      const v = b.d[y * b.w + x];
      if (v === prev) r[4]++;
      else {
        if (prev) test(x);
        r.shift();
        r.push(1);
        prev = v;
      }
    }
    if (prev) test(b.w);
  }
  return list.sort((a, c) => c.n - a.n).slice(0, 12);
}

/** projektivní zobrazení čtyř bodů modulů na čtyři body obrazu */
function homography(src: P[], dst: P[]): ((x: number, y: number) => P) | null {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i], { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++)
      if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
      }
  }
  const h = A.map((r, i) => r[8] / r[i]);
  return (x, y) => {
    const w = h[6] * x + h[7] * y + 1;
    return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
  };
}

const dark = (b: Bin, x: number, y: number) => {
  const xx = Math.floor(x), yy = Math.floor(y);
  return xx >= 0 && yy >= 0 && xx < b.w && yy < b.h && b.d[yy * b.w + xx] === 1;
};
/** zarovnávací vzor (1:1:1, tmavý střed) poblíž očekávané polohy: nejlepší shoda 5×5 modulů */
function findAlign(b: Bin, map: (x: number, y: number) => P, mx: number, my: number, m: number): P | null {
  const c = map(mx, my);
  const ux = map(mx + 1, my), uy = map(mx, my + 1);
  const ex = { x: ux.x - c.x, y: ux.y - c.y }, ey = { x: uy.x - c.x, y: uy.y - c.y };
  const R = Math.max(4, Math.round(m * 6));
  const st = Math.max(1, Math.floor(m / 4));
  let best = -1;
  const hits: P[] = [];
  for (let oy = -R; oy <= R; oy += st)
    for (let ox = -R; ox <= R; ox += st) {
      let s = 0;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (dark(b, c.x + ox + ex.x * i + ey.x * j, c.y + oy + ex.y * i + ey.y * j) === (Math.max(Math.abs(i), Math.abs(j)) !== 1)) s++;
      if (s > best) {
        best = s;
        hits.length = 0;
      }
      if (s === best) hits.push({ x: c.x + ox, y: c.y + oy });
    }
  if (best < 23) return null;
  // střed souvislé skupiny nejbližší očekávané poloze
  hits.sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y));
  const near = hits.filter((p) => Math.hypot(p.x - hits[0].x, p.y - hits[0].y) < m * 1.5);
  return { x: near.reduce((s, p) => s + p.x, 0) / near.length, y: near.reduce((s, p) => s + p.y, 0) / near.length };
}

function sample(b: Bin, map: (x: number, y: number) => P, n: number): boolean[][] {
  const o = [-0.2, 0, 0.2];
  return Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      let s = 0;
      for (const j of o)
        for (const i of o) {
          const p = map(x + 0.5 + i, y + 0.5 + j);
          if (dark(b, p.x, p.y)) s++;
        }
      return s >= 5;
    }),
  );
}

function tryTriple(b: Bin, tl: Finder, a: Finder, c: Finder): string | null {
  // orientace: tr, bl tak, aby šel kód po směru hodin (y dolů)
  const cr = (a.x - tl.x) * (c.y - tl.y) - (a.y - tl.y) * (c.x - tl.x);
  const [tr, bl] = cr > 0 ? [a, c] : [c, a];
  const d1 = Math.hypot(tr.x - tl.x, tr.y - tl.y), d2 = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const m = (tl.m + tr.m + bl.m) / 3;
  // modul měřený podél řádku / sloupce je u natočeného kódu delší o 1/cos → odhad verze zkusit v rozsahu
  const ang = Math.atan2(Math.abs(tr.y - tl.y), Math.abs(tr.x - tl.x));
  const k = Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang)));
  const est = ((d1 + d2) / 2 / (m * k) + 7 - 17) / 4;
  const vers = [Math.round(est), Math.round(est) + (est > Math.round(est) ? 1 : -1), Math.round(est) + (est > Math.round(est) ? -1 : 1), Math.round(est) + 2, Math.round(est) - 2].filter((v) => v >= 1 && v <= 40);
  for (const ver of vers) {
    const n = ver * 4 + 17;
    const br = { x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y };
    const src = [{ x: 3.5, y: 3.5 }, { x: n - 3.5, y: 3.5 }, { x: 3.5, y: n - 3.5 }];
    const aff = homography([...src, { x: n - 3.5, y: n - 3.5 }], [tl, tr, bl, br]);
    if (!aff) continue;
    const maps: ((x: number, y: number) => P)[] = [];
    if (ver >= 2) {
      const al = findAlign(b, aff, n - 6.5, n - 6.5, (d1 + d2) / 2 / (n - 7));
      const per = al && homography([...src, { x: n - 6.5, y: n - 6.5 }], [tl, tr, bl, al]);
      if (per) maps.push(per);
    }
    maps.push(aff);
    for (const f of maps) {
      const mat = sample(b, f, n);
      const t = decodeModules(mat) ?? decodeModules(mat.map((_, y) => mat.map((r) => r[y])));
      if (t !== null) return t;
    }
  }
  return null;
}

function decodeBin(b: Bin): string | null {
  const f = finders(b);
  const tri: { s: number; t: [Finder, Finder, Finder] }[] = [];
  for (let i = 0; i < f.length; i++)
    for (let j = 0; j < f.length; j++)
      for (let k = j + 1; k < f.length; k++) {
        if (i === j || i === k) continue;
        const [t, a, c] = [f[i], f[j], f[k]];
        const lo = Math.min(t.m, a.m, c.m), hi = Math.max(t.m, a.m, c.m);
        if (hi > lo * 1.9) continue;
        const ux = a.x - t.x, uy = a.y - t.y, vx = c.x - t.x, vy = c.y - t.y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (Math.min(lu, lv) < lo * 10) continue;
        const cos = Math.abs((ux * vx + uy * vy) / (lu * lv)), skew = Math.abs(lu - lv) / Math.max(lu, lv);
        if (cos > 0.5 || skew > 0.45) continue;
        tri.push({ s: cos + skew + (hi / lo - 1) * 0.5, t: [t, a, c] });
      }
  tri.sort((p, q) => p.s - q.s);
  for (const { t } of tri.slice(0, 24)) {
    const r = tryTriple(b, ...t);
    if (r !== null) return r;
  }
  return null;
}

/** text prvního QR kódu v obrázku, nebo null */
export function decodeQrImage(px: Pixels): string | null {
  for (const max of [1100, 1800, 600]) {
    if (max === 1800 && Math.max(px.width, px.height) <= 1100) continue;
    if (max === 600 && Math.max(px.width, px.height) <= 600) continue;
    const im = grayOf(px, max);
    for (const win of [0, Math.max(im.w, im.h) / 6, Math.max(im.w, im.h) / 14]) {
      const b = binarize(im, win);
      const r = decodeBin(b);
      if (r !== null) return r;
      if (!win) {
        // světlý kód na tmavém pozadí (tmavý režim)
        const inv = decodeBin({ ...b, d: b.d.map((v) => 1 - v) });
        if (inv !== null) return inv;
      }
    }
  }
  return null;
}
