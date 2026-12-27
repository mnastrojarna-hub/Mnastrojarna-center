/**
 * Pohledová kostka (OK27-03) – čistá geometrie bez Reactu a three.js.
 *
 * Oblast kostky = směr od středu modelu ke kameře se složkami −1 / 0 / 1: 6 stran, 12 hran, 8 rohů.
 * `right`, `up`, `dir` = osy kamery ve světě (doprava, nahoru, ke kameře).
 */
export type V3 = readonly [number, number, number];
export type CubeSide = "front" | "back" | "right" | "left" | "top" | "bottom";

export const SIDES: { v: CubeSide; n: V3; u: V3 }[] = [
  { v: "front", n: [0, -1, 0], u: [0, 0, 1] },
  { v: "back", n: [0, 1, 0], u: [0, 0, 1] },
  { v: "right", n: [1, 0, 0], u: [0, 0, 1] },
  { v: "left", n: [-1, 0, 0], u: [0, 0, 1] },
  { v: "top", n: [0, 0, 1], u: [0, 1, 0] },
  { v: "bottom", n: [0, 0, -1], u: [0, -1, 0] },
];

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const neg = (a: V3): V3 => [-a[0] || 0, -a[1] || 0, -a[2] || 0];
export const dirKey = (d: V3) => d.map((x) => Math.round(x) || 0).join(",");

/** devět oblastí strany (3 × 3): prostředek = strana, okraje = hrany, kouty = rohy; pořadí po řádcích shora */
export function cellsOf(n: V3, u: V3): V3[] {
  const r = cross(u, n);
  const out: V3[] = [];
  for (const j of [1, 0, -1]) for (const i of [-1, 0, 1]) out.push([n[0] + i * r[0] + j * u[0] || 0, n[1] + i * r[1] + j * u[1] || 0, n[2] + i * r[2] + j * u[2] || 0]);
  return out;
}

/** strana, na kterou oblast míří; hrana a roh = null */
export const sideOf = (d: V3): CubeSide | null => SIDES.find((s) => dirKey(s.n) === dirKey(d))?.v ?? null;
export const sidesIn = (d: V3): CubeSide[] => SIDES.filter((s) => dot(s.n, d) > 0.5).map((s) => s.v);

/** osa světa nejbližší k vektoru; null = vektor není (téměř) rovnoběžný s osou */
export function snapAxis(v: V3, tol = 0.999): V3 | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
  if (Math.abs(v[k]) < tol) return null;
  return [0, 1, 2].map((i) => (i === k ? Math.sign(v[k]) : 0)) as unknown as V3;
}

/** čelný pohled: osy kamery sedí na osách světa → sousední strany podle polohy na obrazovce; jinak null */
export function faceOn(right: V3, up: V3, dir: V3): { side: CubeSide; right: V3; up: V3; dir: V3 } | null {
  const [r, u, d] = [snapAxis(right), snapAxis(up), snapAxis(dir)];
  const side = d && sideOf(d);
  return r && u && d && side ? { side, right: r, up: u, dir: d } : null;
}

/** nový směr „nahoru“ po pootočení obrazu o 90° (po směru hodin = dosavadní levá strana jde nahoru) */
export const rolledUp = (right: V3, clockwise: boolean): V3 => (clockwise ? neg(right) : right);

/**
 * Popisek strany je na obrazovce vždy co nejvíc svisle: o kolik čtvrtotáček ho na straně otočit. `ux`, `uy` = směr „nahoru“
 * strany na obrazovce (y nahoru). `keep` = dosavadní natočení – mění se až s rezervou, ať popisek kolem 45° nebliká.
 */
export function labelTurns(ux: number, uy: number, keep = 0): number {
  if (Math.hypot(ux, uy) < 1e-3) return keep;
  const tilt = (Math.atan2(ux, uy) * 180) / Math.PI; // sklon „nahoru“ po směru hodin
  const off = (t: number) => Math.abs(((((tilt + t * 90 + 180) % 360) + 360) % 360) - 180);
  const best = [0, 1, 2, 3].reduce((m, t) => (off(t) < off(m) - 1e-6 ? t : m), 0);
  return off(best) < off(keep) - 6 ? best : keep;
}
