/** Vlna 28, MO28-08 – barevný obrázek napětí (PNG): zvětšená deformace, stupnice s hodnotami. Kreslí bez prohlížeče. */
import { fitCamera, basisOf, softRender, VIEW_ANGLES, type SoftItem } from "../soft-render";
import { encodePng } from "../title-logo";
import type { MeshData } from "../types";
import type { StrengthOut } from "./job";

/** deset barev od modré (0) po červenou (největší) */
export const BANDS: [number, number, number][] = [[36, 68, 176], [30, 120, 214], [27, 170, 214], [30, 188, 160], [66, 186, 86], [146, 204, 52], [222, 214, 40], [248, 168, 32], [240, 104, 30], [214, 40, 36]];
export const bandOf = (v: number, max: number): number => (max > 1e-9 ? Math.max(0, Math.min(BANDS.length - 1, Math.floor((v / max) * BANDS.length))) : 0);

/** povrch sítě jako model do 3D okna (posunutí zvětšené `k`krát) a barvy vrcholů 0…1; stupnice začíná na `lo` */
export function strengthMesh(m: NonNullable<StrengthOut["map"]>, k = 0, lo = 0): { mesh: MeshData; colors: Float32Array; max: number } {
  let max = lo ? -Infinity : 0;
  for (const v of m.vm) max = Math.max(max, v);
  const nv = m.t.length;
  const vertices = new Float32Array(nv * 3);
  const normals = new Float32Array(nv * 3);
  const colors = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i += 3) {
    for (let q = 0; q < 3; q++) {
      const p = m.t[i + q];
      const c = BANDS[bandOf(m.vm[p] - lo, max - lo)];
      for (let j = 0; j < 3; j++) {
        vertices[3 * (i + q) + j] = m.x[3 * p + j] + k * m.u[3 * p + j];
        colors[3 * (i + q) + j] = c[j] / 255;
      }
    }
    const e = (a: number, j: number) => vertices[3 * (i + a) + j] - vertices[3 * i + j];
    const n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
    const l = Math.hypot(...n) || 1;
    for (let q = 0; q < 3; q++) for (let j = 0; j < 3; j++) normals[3 * (i + q) + j] = n[j] / l;
  }
  return { mesh: { vertices, normals, triangles: Uint32Array.from({ length: nv }, (_, i) => i), faceGroups: m.g, lines: new Float32Array(0), edgeGroups: new Int32Array(0) }, colors, max };
}
/** SI28-13: hodnota barevné mapy v bodě povrchu (nejbližší trojúhelník zobrazené sítě); null = bod na mapě neleží */
export function probeOf(m: NonNullable<StrengthOut["map"]>, shown: MeshData): (p: readonly number[]) => number | null {
  const v = shown.vertices;
  let size = 0;
  for (let i = 0; i < v.length; i++) size = Math.max(size, Math.abs(v[i] - v[i % 3]));
  return (p) => {
    let best = 0.02 * size;
    let out: number | null = null;
    for (let i = 0; i < m.t.length; i += 3) {
      const o = 3 * i;
      const [ax, ay, az] = [v[o], v[o + 1], v[o + 2]];
      const [ux, uy, uz] = [v[o + 3] - ax, v[o + 4] - ay, v[o + 5] - az];
      const [wx, wy, wz] = [v[o + 6] - ax, v[o + 7] - ay, v[o + 8] - az];
      const [qx, qy, qz] = [p[0] - ax, p[1] - ay, p[2] - az];
      const [uu, uw, ww, qu, qw] = [ux * ux + uy * uy + uz * uz, ux * wx + uy * wy + uz * wz, wx * wx + wy * wy + wz * wz, qx * ux + qy * uy + qz * uz, qx * wx + qy * wy + qz * wz];
      const det = uu * ww - uw * uw;
      if (!(det > 0)) continue;
      // souřadnice v trojúhelníku, mimo něj přitažené na okraj
      let s = Math.max(0, Math.min(1, (ww * qu - uw * qw) / det));
      let t = Math.max(0, Math.min(1, (uu * qw - uw * qu) / det));
      if (s + t > 1) [s, t] = [s / (s + t), t / (s + t)];
      const d = Math.hypot(qx - s * ux - t * wx, qy - s * uy - t * wy, qz - s * uz - t * wz);
      if (d < best) {
        best = d;
        out = m.vm[m.t[i]] * (1 - s - t) + m.vm[m.t[i + 1]] * s + m.vm[m.t[i + 2]] * t;
      }
    }
    return out;
  };
}
/** barvy stupnice jsou v sRGB jako legenda, barvy vrcholů bere three.js lineárně – bez převodu by mapa vybledla */
export const linearColors = (c: Float32Array): Float32Array => c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
/** zvětšení posunutí, při kterém je průhyb vidět (5 % velikosti dílu) */
export function showScale(m: NonNullable<StrengthOut["map"]>): number {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let top = 0;
  for (let i = 0; i < m.x.length; i += 3) {
    top = Math.max(top, Math.hypot(m.u[i], m.u[i + 1], m.u[i + 2]));
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], m.x[i + k]);
      hi[k] = Math.max(hi[k], m.x[i + k]);
    }
  }
  return top > 0 ? (0.05 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])) / top : 0;
}

/** číslice 3 × 5 bodů */
const FONT: Record<string, string> = {
  "0": "75557", "1": "26227", "2": "71747", "3": "71717", "4": "55711", "5": "74717", "6": "74757", "7": "71122", "8": "75757", "9": "75717", ".": "00002", M: "57755", P: "75744", a: "03575", H: "55755", z: "07247", m: "05755", x: "05255", " ": "00000", "-": "00700", C: "74447", "°": "75700",
};

export async function strengthPicture(r: Pick<StrengthOut, "map">, o: { width?: number; height?: number; unit?: string; /** začátek stupnice (teplota) */ lo?: number } = {}): Promise<Uint8Array | null> {
  const m = r.map;
  if (!m) return null;
  const [W, H] = [o.width ?? 1200, o.height ?? 850];
  // posunutí zvětšené tak, aby bylo vidět (5 % velikosti dílu)
  const { mesh, colors, max } = strengthMesh(m, showScale(m), o.lo);
  const lo = o.lo ?? 0;
  const item: SoftItem = { vertices: mesh.vertices, triangles: mesh.triangles, vertexColors: colors, color: [180, 180, 180] };
  const left = 190;
  const pic = softRender({ width: W - left, height: H, items: [item], camera: fitCamera([item], basisOf(VIEW_ANGLES.iso), W - left, H), edges: false, background: [255, 255, 255] });
  const rgba = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) rgba.set(pic.data.subarray(4 * y * (W - left), 4 * (y + 1) * (W - left)), 4 * (y * W + left));
  const px = (x: number, y: number, c: readonly number[]) => rgba.set([c[0], c[1], c[2], 255], 4 * (y * W + x));
  const text = (s: string, x: number, y: number, z = 4) =>
    [...s].forEach((ch, q) => {
      const g = FONT[ch];
      if (!g) return;
      for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) if ((Number(g[row]) >> (2 - col)) & 1) for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) px(x + q * 4 * z + col * z + a, y + row * z + b, [40, 40, 44]);
    });
  const [bx, by, bh] = [24, 90, 60];
  BANDS.forEach((c, i) => {
    for (let y = 0; y < bh; y++) for (let x = 0; x < 36; x++) px(bx + x, by + (BANDS.length - 1 - i) * bh + y, c);
  });
  const d = o.lo !== undefined ? (max - lo >= 50 ? 0 : max - lo >= 5 ? 1 : 2) : max >= 100 ? 0 : max >= 10 ? 1 : max >= 1 ? 2 : 3;
  for (let i = 0; i <= BANDS.length; i += 2) text((lo + ((max - lo) * i) / BANDS.length).toFixed(d), bx + 46, by + (BANDS.length - i) * bh - 10);
  text(o.unit ?? "MPa", bx, 40, 6);
  return encodePng({ w: W, h: H, rgba: new Uint8Array(rgba.buffer) as never });
}
