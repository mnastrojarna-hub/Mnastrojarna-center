/**
 * Vlna 27 (VM27-03): stínovaný ISO pohled – síť tělesa vykreslená do obrázku (paměť hloubek), hrany se kreslí vektorově přes něj.
 * Obrázek jde do SVG, PDF, PNG a tisku; DXF a DWG nesou jen hrany (jako u ostatních CADů).
 */
import type { IsoCam } from "./view-geom";
import type { Vec3 } from "../types";

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  dv.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
  return out;
}
/** zlib s pevným Huffmanovým kódem a opakováním z předchozího bodu nebo řádku – síť má velké stejně šedé plochy */
export function zlibRuns(d: Uint8Array, row: number): Uint8Array {
  const out: number[] = [0x78, 0x01];
  let acc = 0;
  let n = 0;
  const bits = (v: number, c: number) => {
    acc |= v << n;
    n += c;
    while (n >= 8) {
      out.push(acc & 255);
      acc >>>= 8;
      n -= 8;
    }
  };
  const code = (v: number, c: number) => {
    let r = 0;
    for (let i = 0; i < c; i++) r |= ((v >> i) & 1) << (c - 1 - i);
    bits(r, c);
  };
  const sym = (s: number) => (s < 144 ? code(48 + s, 8) : s < 256 ? code(400 + s - 144, 9) : s < 280 ? code(s - 256, 7) : code(192 + s - 280, 8));
  const pair = (v: number, base0: number, groups: number) => {
    // kód a doplňkové bity délky (3…257) nebo vzdálenosti (1…)
    let base = base0;
    let i = 0;
    for (let e = 0; ; e++) {
      const cnt = e === 0 ? 2 * groups : groups;
      for (let k = 0; k < cnt; k++, i++) {
        if (v < base + (1 << e)) return { i, extra: v - base, e };
        base += 1 << e;
      }
    }
  };
  bits(1, 1);
  bits(1, 2);
  for (let i = 0; i < d.length; ) {
    let L = 0;
    let D = 0;
    for (const q of [1, row]) {
      if (i < q) continue;
      let l = 0;
      while (l < 257 && i + l < d.length && d[i + l] === d[i + l - q]) l++;
      if (l > L) [L, D] = [l, q];
    }
    if (L < 3) {
      sym(d[i++]);
      continue;
    }
    const a = pair(L, 3, 4);
    sym(257 + a.i);
    bits(a.extra, a.e);
    const b = pair(D, 1, 2);
    code(b.i, 5);
    bits(b.extra, b.e);
    i += L;
  }
  sym(256);
  if (n) bits(0, 8 - n);
  let s1 = 1;
  let s2 = 0;
  for (const v of d) {
    s1 = (s1 + v) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  out.push(s2 >> 8, s2 & 255, s1 >> 8, s1 & 255);
  return Uint8Array.from(out);
}
const b64 = (u: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

type Mesh = { vertices: ArrayLike<number>; triangles: ArrayLike<number> };
type ViewBox = { x0: number; y0: number; w: number; h: number };
/** paměť hloubek a jas sítě v kameře */
function raster(mesh: Mesh, cam: IsoCam, box: ViewBox, px: number) {
  const k = px / Math.max(box.w, box.h, 1e-9);
  const W = Math.max(2, Math.round(box.w * k));
  const H = Math.max(2, Math.round(box.h * k));
  const up = cross(cam.d, cam.x);
  const L = ((l: Vec3) => l.map((v) => v / Math.hypot(...l)) as Vec3)([cam.d[0] + 0.55 * up[0] - 0.35 * cam.x[0], cam.d[1] + 0.55 * up[1] - 0.35 * cam.x[1], cam.d[2] + 0.55 * up[2] - 0.35 * cam.x[2]]);
  const z = new Float32Array(W * H).fill(-Infinity);
  const g = new Uint8Array(W * H).fill(255);
  const V = (i: number): Vec3 => [mesh.vertices[3 * i], mesh.vertices[3 * i + 1], mesh.vertices[3 * i + 2]];
  const P = (p: Vec3): Vec3 => [(dot(p, cam.x) - box.x0) * k, (-dot(p, up) - box.y0) * k, dot(p, cam.d)];
  for (let t = 0; t + 2 < mesh.triangles.length; t += 3) {
    const [a, b, c] = [V(mesh.triangles[t]), V(mesh.triangles[t + 1]), V(mesh.triangles[t + 2])];
    const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const nl = Math.hypot(...n);
    if (nl < 1e-12) continue;
    const s = dot(n, cam.d) < 0 ? -1 : 1;
    const shade = Math.round(150 + 95 * Math.max(0, (s * dot(n, L)) / nl));
    const [A, B, C] = [P(a), P(b), P(c)];
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const [X, Y] = [x + 0.5, y + 0.5];
        const u = ((X - A[0]) * (C[1] - A[1]) - (Y - A[1]) * (C[0] - A[0])) / area;
        const v = ((B[0] - A[0]) * (Y - A[1]) - (B[1] - A[1]) * (X - A[0])) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const d = A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]);
        const i = y * W + x;
        if (d > z[i]) {
          z[i] = d;
          g[i] = shade;
        }
      }
  }
  return { z, g, W, H, P, k };
}

/**
 * Viditelné úseky prostorových úseček: části, které v kameře nezakrývá žádná plocha sítě (osy rozložené sestavy nevedou přes
 * díly). Úseky kratší než `min` (mm modelu) se vynechají.
 */
export function visibleRuns(mesh: Mesh, cam: IsoCam, box: ViewBox, lines: readonly [Vec3, Vec3][], min = 0, px = 900): [Vec3, Vec3][] {
  const { z, W, H, P, k } = raster(mesh, cam, box, px);
  const eps = 2.5 / k;
  return lines.flatMap(([a, b]): [Vec3, Vec3][] => {
    const [A, B] = [P(a), P(b)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1])));
    const seen = (t: number) => {
      const [x, y] = [Math.floor(A[0] + (B[0] - A[0]) * t), Math.floor(A[1] + (B[1] - A[1]) * t)];
      return x < 0 || y < 0 || x >= W || y >= H || z[y * W + x] <= A[2] + (B[2] - A[2]) * t + eps;
    };
    const at = (t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const out: [Vec3, Vec3][] = [];
    let from = -1;
    for (let i = 0; i <= n + 1; i++) {
      const on = i <= n && seen(i / n);
      if (on && from < 0) from = i;
      if (!on && from >= 0) {
        if (((i - 1 - from) / n) * L > min) out.push([at(from / n), at((i - 1) / n)]);
        from = -1;
      }
    }
    return out;
  });
}

/**
 * Stínovaný obrázek (PNG v data URL) sítě v kameře `cam`, výřez `box` v souřadnicích obrazu (y dolů). Pozadí je bílé.
 * `px` = delší strana v bodech.
 */
export function shadedPng(mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }, cam: IsoCam, box: { x0: number; y0: number; w: number; h: number }, px = 900): string {
  const { g, W, H } = raster(mesh, cam, box, px);
  const raw = new Uint8Array((W + 1) * H);
  for (let y = 0; y < H; y++) raw.set(g.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  const hd = new Uint8Array(13);
  const dv = new DataView(hd.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  hd.set([8, 0, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", hd), chunk("IDAT", zlibRuns(raw, W + 1)), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return `data:image/png;base64,${b64(out)}`;
}
