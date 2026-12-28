/** Revizní obláček (ISO 7200 / ISO 11442): řada obloučků kolem změněného místa listu, u rohu trojúhelník s písmenem revize. */
import type { DrawingAnnotation, Vec2 } from "../types";

export type CloudAnn = Extract<DrawingAnnotation, { type: "cloud" }>;
/** délka jednoho obloučku [mm listu] */
const STEP = 6;

/** uzavřená čára obláčku kolem obdélníku dvou rohů [mm listu, y dolů] */
export function cloudLine(p: Vec2, q: Vec2): Vec2[] {
  const [x0, x1] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])];
  const [y0, y1] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  const c: Vec2[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const out: Vec2[] = [c[0]];
  c.forEach((a, i) => {
    const b = c[(i + 1) % 4];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) return;
    const n = Math.max(1, Math.round(L / STEP));
    const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const s = L / n;
    for (let k = 0; k < n; k++)
      for (let j = 1; j <= 8; j++) {
        // oblouček se vyklene ven (vně obdélníku = vlevo od směru obcházení v souřadnicích y dolů)
        const t = (Math.PI * j) / 8;
        const along = k * s + (s / 2) * (1 - Math.cos(t));
        const h = s * 0.32 * Math.sin(t);
        out.push([a[0] + u[0] * along + u[1] * h, a[1] + u[1] * along - u[0] * h]);
      }
  });
  return out;
}
/** kde stojí trojúhelník revize: u pravého horního rohu */
export const cloudMark = (p: Vec2, q: Vec2): Vec2 => [Math.max(p[0], q[0]) + 5, Math.min(p[1], q[1]) - 1];
