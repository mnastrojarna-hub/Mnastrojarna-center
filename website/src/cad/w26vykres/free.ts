/**
 * Vlna 26: skutečně volné místo na hotovém listu (pohledy, kóty, texty, tabulky) – rastr 2 mm. Umístění detailu a izometrie
 * proto nezakryje kóty (rozvržení jádra zná jen pohledy).
 */
import type { DrawingResult } from "../drawing";
import type { Vec2 } from "../types";

const S = 2;
export type Occ = { w: number; h: number; sum: Int32Array };
type R = { x: number; y: number; w: number; h: number };

/** obsazenost listu; `skip` = obdélníky, které se nepočítají (dosavadní místo obrázku, který se přesouvá) */
export function occupancy(d: Pick<DrawingResult, "polys" | "texts" | "tables" | "frameRect" | "sheet" | "views" | "details">, pad = 2, skip: readonly R[] = []): Occ {
  const w = Math.ceil(d.sheet.w / S);
  const h = Math.ceil(d.sheet.h / S);
  const g = new Uint8Array(w * h);
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let j = Math.max(0, Math.floor(y0 / S)); j <= Math.min(h - 1, Math.floor(y1 / S)); j++) for (let i = Math.max(0, Math.floor(x0 / S)); i <= Math.min(w - 1, Math.floor(x1 / S)); i++) g[j * w + i] = 1;
  };
  const skipped = (p: Vec2) => skip.some((r) => p[0] >= r.x - 1 && p[0] <= r.x + r.w + 1 && p[1] >= r.y - 1 && p[1] <= r.y + r.h + 1);
  for (const p of d.polys) {
    // rám a okraj listu řeší pruh níže; tabulka ozubení (vrstvy rámu a razítka) mezi `tables` není – počítají se její čáry
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1];
      const b = p.pts[i];
      if (skipped(a) && skipped(b)) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / S));
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n;
        const y = a[1] + ((b[1] - a[1]) * k) / n;
        fill(x - pad, y - pad, x + pad, y + pad);
      }
    }
  }
  for (const t of d.texts) {
    if (skipped([t.x, t.y])) continue;
    const l = t.s.length * t.size * 0.62;
    const x0 = t.anchor === "middle" ? -l / 2 : t.anchor === "end" ? -l : 0;
    const a = ((t.rotate ?? 0) * Math.PI) / 180;
    const q = [[x0, 0], [x0 + l, 0], [x0, -t.size], [x0 + l, -t.size]].map(([x, y]) => [t.x + x * Math.cos(a) + Math.abs(Math.sin(a)) * (y || 0), t.y + (Math.abs(Math.sin(a)) > 0.5 ? x * Math.sin(a) : y)]);
    fill(Math.min(...q.map((p) => p[0])) - pad, Math.min(...q.map((p) => p[1])) - pad, Math.max(...q.map((p) => p[0])) + pad, Math.max(...q.map((p) => p[1])) + pad);
  }
  for (const v of d.views) fill(v.px - pad, v.py - pad, v.px + v.w * v.s + pad, v.py + v.h * v.s + pad);
  // prázdný střed kruhu detailu není volné místo (MO28-62)
  for (const t of d.details ?? []) fill(t.x - pad, t.y - pad, t.x + t.w + pad, t.y + t.h + pad);
  for (const t of d.tables ?? []) fill(t.x - 4, t.y - (t.kind === "title" ? 10 : 4), t.x + t.w + 4, t.y + t.h + 4);
  const f = d.frameRect ?? { x: 10, y: 10, w: d.sheet.w - 20, h: d.sheet.h - 20 };
  fill(0, 0, f.x + 3, d.sheet.h);
  fill(0, 0, d.sheet.w, f.y + 3);
  fill(f.x + f.w - 3, 0, d.sheet.w, d.sheet.h);
  fill(0, f.y + f.h - 3, d.sheet.w, d.sheet.h);
  const sum = new Int32Array((w + 1) * (h + 1));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) sum[(j + 1) * (w + 1) + i + 1] = g[j * w + i] + sum[j * (w + 1) + i + 1] + sum[(j + 1) * (w + 1) + i] - sum[j * (w + 1) + i];
  return { w, h, sum };
}

const count = (o: Occ, i0: number, j0: number, i1: number, j1: number) => o.sum[j1 * (o.w + 1) + i1] - o.sum[j0 * (o.w + 1) + i1] - o.sum[j1 * (o.w + 1) + i0] + o.sum[j0 * (o.w + 1) + i0];

/** volný obdélník w × h (mm listu, levý horní roh) nejblíž bodu `to`; null = není */
export function freeSpot(o: Occ, w: number, h: number, to: Vec2): Vec2 | null {
  const nx = Math.ceil(w / S);
  const ny = Math.ceil(h / S);
  let best: Vec2 | null = null;
  let bd = Infinity;
  for (let j = 0; j + ny <= o.h; j++)
    for (let i = 0; i + nx <= o.w; i++) {
      const d = Math.hypot(i * S + w / 2 - to[0], j * S + h / 2 - to[1]);
      if (d >= bd || count(o, i, j, i + nx, j + ny)) continue;
      bd = d;
      best = [i * S, j * S];
    }
  return best;
}

/** podíl plochy rámu (bez razítka), kterou zabírají pohledy s kótami (obdélník kolem všeho nakresleného) */
export function fillRatio(d: Pick<DrawingResult, "polys" | "texts" | "tables" | "frameRect" | "sheet" | "views">): number {
  const f = d.frameRect ?? { x: 0, y: 0, w: d.sheet.w, h: d.sheet.h };
  const o = occupancy({ ...d, tables: [] }, 4);
  const inner = [Math.ceil((f.x + 3) / S) + 1, Math.ceil((f.y + 3) / S) + 1, Math.floor((f.x + f.w - 3) / S) - 1, Math.floor((f.y + f.h - 3) / S) - 1];
  // buňky 20 × 20 mm, ve kterých něco je
  const C = 10;
  let used = 0;
  let all = 0;
  const title = (d.tables ?? []).filter((t) => t.kind === "title");
  for (let j = inner[1]; j + C <= inner[3]; j += C)
    for (let i = inner[0]; i + C <= inner[2]; i += C) {
      if (title.some((t) => (i + C) * S > t.x && (j + C) * S > t.y && i * S < t.x + t.w && j * S < t.y + t.h)) continue;
      all++;
      if (count(o, i, j, i + C, j + C) > 4) used++;
    }
  return all ? used / all : 1;
}
