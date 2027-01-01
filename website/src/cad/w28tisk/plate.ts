/** Vlna 28, 3T28-01 – díl na podložce: otočení kolem svislice, ve kterém se vejde, a rozložení kusů do řad. */
import type { Vec3 } from "../types";
import type { Setup } from "./tech";

type P2 = [number, number];
/** obálka půdorysu (stačí obrys, otočení pak nestojí nic) */
export function hull(p: ArrayLike<number>): P2[] {
  // z velké sítě jen krajní body v 720 směrech – obrys bez nich by stejně o setinu nezměnil
  let pts: P2[] = [];
  const n = p.length / 3;
  if (n > 3000) {
    const pick = new Set<number>();
    for (let k = 0; k < 720; k++) {
      const [c, s] = [Math.cos((k * Math.PI) / 360), Math.sin((k * Math.PI) / 360)];
      let [best, at] = [-Infinity, 0];
      for (let i = 0; i < n; i++) {
        const v = p[3 * i] * c + p[3 * i + 1] * s;
        if (v > best) [best, at] = [v, i];
      }
      pick.add(at);
    }
    pts = [...pick].map((i) => [p[3 * i], p[3 * i + 1]]);
  } else for (let i = 0; i < n; i++) pts.push([p[3 * i], p[3 * i + 1]]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q: P2[]) => {
    const h: P2[] = [];
    for (const v of q) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], v) <= 1e-9) h.pop();
      h.push(v);
    }
    h.pop();
    return h;
  };
  return [...half(pts), ...half([...pts].reverse())];
}
/** obdélník kolem obrysu otočeného o `deg` */
export function rect(h: readonly P2[], deg: number): { w: number; d: number; x: number; y: number } {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of h) {
    const [u, v] = [x * c - y * s, x * s + y * c];
    [x0, x1, y0, y1] = [Math.min(x0, u), Math.max(x1, u), Math.min(y0, v), Math.max(y1, v)];
  }
  return { w: x1 - x0, d: y1 - y0, x: x0, y: y0 };
}
export type Fit = { ok: boolean; /** natočení kolem svislice ° */ deg: number; w: number; d: number; /** kolik mm chybí na šířku, hloubku a výšku */ over: Vec3 };
const E = 1e-6;
/** nejdřív bez otočení, pak o 90°, pak nejmenší otočení po půl stupni */
export function fit(h: readonly P2[], height: number, s: Setup): Fit {
  const [bw, bd] = [s.bed[0] - 2 * s.edge, s.bed[1] - 2 * s.edge];
  const tall = Math.max(0, height - s.bed[2]);
  let best: Fit | null = null;
  const look = (deg: number): boolean => {
    const r = rect(h, deg);
    const over: Vec3 = [Math.max(0, r.w - bw), Math.max(0, r.d - bd), tall];
    const inside = over[0] <= E && over[1] <= E;
    if (!best || Math.max(over[0], over[1]) < Math.max(best.over[0], best.over[1]) - E) best = { ok: inside && tall <= E, deg, w: r.w, d: r.d, over };
    return inside;
  };
  if (!look(0) && !look(90)) for (let k = 1; k < 180; k++) if (look(k / 2) || look(90 + k / 2)) break;
  return best!;
}
export type Spot = { x: number; y: number };
export type Plate = { /** kolik se jich vejde */ room: number; cols: number; rows: number; deg: number; w: number; d: number; spots: Spot[] };
/** pravidelné řady s mezerou; zkusí i díl otočený o 90° a vezme, kde je kusů víc */
export function plate(h: readonly P2[], f: Fit, s: Setup, want: number | "max"): Plate {
  const [bw, bd] = [s.bed[0] - 2 * s.edge, s.bed[1] - 2 * s.edge];
  const lay = (deg: number) => {
    const r = rect(h, deg);
    const cols = Math.max(0, Math.floor((bw + s.gap + E) / (r.w + s.gap)));
    const rows = Math.max(0, Math.floor((bd + s.gap + E) / (r.d + s.gap)));
    return { deg, w: r.w, d: r.d, cols, rows, room: cols * rows };
  };
  const a = lay(f.deg);
  const b = lay(f.deg + 90);
  const need = want === "max" ? Infinity : want;
  const c = b.room > a.room && a.room < need ? b : a;
  const room = f.ok ? c.room : 0;
  const n = Math.min(room, need);
  const cols = Math.min(c.cols, Math.ceil(Math.sqrt((n * (c.d + s.gap)) / (c.w + s.gap))) || 1);
  const use = n ? Math.max(cols, Math.ceil(n / c.rows)) : 0;
  const rows = n ? Math.ceil(n / use) : 0;
  const [w, d] = [use * (c.w + s.gap) - s.gap, rows * (c.d + s.gap) - s.gap];
  const spots = Array.from({ length: n }, (_, i) => ({ x: (s.bed[0] - w) / 2 + (i % use) * (c.w + s.gap), y: (s.bed[1] - d) / 2 + Math.floor(i / use) * (c.d + s.gap) }));
  return { room, cols: use, rows, deg: c.deg, w: c.w, d: c.d, spots };
}
