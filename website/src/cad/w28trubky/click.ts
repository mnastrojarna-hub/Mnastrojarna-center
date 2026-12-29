/**
 * TR28-01 – klik ve 3D okně → bod v rovině. Okno umí jen „bod prostoru → místo na obrazovce“; obráceně se počítá z průmětu
 * čtyř bodů roviny (projektivní zobrazení roviny na obrazovku, přesné pro rovnoběžný i perspektivní pohled).
 */
import type { Vec2, Vec3 } from "../types";
import { at3, frameAt, segFrames, type Frame, type TubePath } from "./path";
import { sample, type Section } from "./section";

export type PlaneName = "XY" | "XZ" | "YZ";
/** osy roviny jako indexy souřadnic */
export const AXES: Record<PlaneName, [number, number, number]> = { XY: [0, 1, 2], XZ: [0, 2, 1], YZ: [1, 2, 0] };
export type Project = (p: Vec3) => { x: number; y: number } | null;

const on = (pl: PlaneName, o: Vec3, a: number, b: number): Vec3 => {
  const [i, j] = AXES[pl];
  const p: Vec3 = [...o];
  p[i] += a;
  p[j] += b;
  return p;
};
type M = number[];
/** průmět čtverce [0,1]² na čtyřúhelník (Heckbert) */
function quad(q: Vec2[]): M | null {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
const inv = (m: M): M => {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
};
/**
 * Převod z obrazovky do roviny `pl` procházející bodem `o`. `flat` = pohled jde skoro po rovině (klik by byl nepřesný),
 * null = okolí bodu není vidět.
 */
export function planeMap(project: Project, pl: PlaneName, o: Vec3, size: number): { at: (x: number, y: number) => Vec3; ppm: number; flat: boolean } | null {
  for (let s = size * 4; s > size / 500; s /= 1.6) {
    const c = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => project(on(pl, o, a, b)));
    if (c.some((x) => !x)) continue;
    const q = c.map((x): Vec2 => [x!.x, x!.y]);
    const area = Math.abs(q.reduce((t, p, i) => t + p[0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * p[1], 0)) / 2;
    const side = Math.max(...q.map((p, i) => Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1])));
    const m = quad(q);
    if (!m || side < 1e-6) return { at: () => [...o], ppm: 0, flat: true };
    const k = inv(m);
    return {
      ppm: side / (2 * s),
      flat: area < 0.17 * side * side,
      at: (x, y) => {
        const w = k[6] * x + k[7] * y + k[8];
        return on(pl, o, (2 * ((k[0] * x + k[1] * y + k[2]) / w) - 1) * s, (2 * ((k[3] * x + k[4] * y + k[5]) / w) - 1) * s);
      },
    };
  }
  return null;
}
/** rovina, na kterou se kamera dívá nejvíc kolmo */
export function bestPlane(project: Project, o: Vec3, size: number): PlaneName {
  const score = (pl: PlaneName) => {
    for (let s = size; s > size / 500; s /= 1.6) {
      const c = [[0, 0], [s, 0], [0, s]].map(([a, b]) => project(on(pl, o, a, b)));
      if (c.some((x) => !x)) continue;
      return Math.abs((c[1]!.x - c[0]!.x) * (c[2]!.y - c[0]!.y) - (c[2]!.x - c[0]!.x) * (c[1]!.y - c[0]!.y)) / (s * s);
    }
    return 0;
  };
  // při shodě svislé roviny: trubky nejčastěji stoupají
  return (["XZ", "YZ", "XY"] as PlaneName[]).reduce((a, b) => (score(b) > score(a) * 1.05 ? b : a));
}
/** zaokrouhlí souřadnice v rovině na krok */
export function snapIn(p: Vec3, pl: PlaneName, step: number): Vec3 {
  const q: Vec3 = [...p];
  for (const i of AXES[pl].slice(0, 2)) q[i] = Math.round(Math.round(q[i] / step) * step * 1e6) / 1e6;
  return q;
}

/** hrubá síť trubky pro průhledný náhled při posunu bodu */
export function tubeMesh(path: TubePath, sec: Section, roll: number): { positions: number[]; indices: number[] } {
  const ring = sample(sec.outer, 6).slice(0, -1).map((q) => q.p);
  const frames: Frame[] = [];
  const fr = segFrames(path, roll);
  let l = 0;
  path.segs.forEach((s, i) => {
    const n = s.kind === "line" ? 1 : Math.max(2, Math.ceil(s.angle / 0.2));
    for (let k = 0; k < n; k++) frames.push(k ? frameAt(path, l + (s.len * k) / n, roll) : fr[i]);
    l += s.len;
  });
  frames.push(fr[fr.length - 1]);
  const positions = frames.flatMap((f) => ring.flatMap((p) => at3(f, p[0], p[1])));
  const m = ring.length;
  const indices: number[] = [];
  for (let i = 0; i + 1 < frames.length; i++) for (let j = 0; j < m; j++) {
    const [a, b] = [i * m + j, i * m + ((j + 1) % m)];
    indices.push(a, b, b + m, a, b + m, a + m);
  }
  const e = (frames.length - 1) * m;
  for (let j = 1; j + 1 < m; j++) indices.push(0, j + 1, j, e, e + j, e + j + 1);
  return { positions, indices };
}
