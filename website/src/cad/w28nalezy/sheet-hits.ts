/**
 * Vlna 28 (MT28-13): výkres „HOTOVO pro výrobu“ měl kótu 277 položenou přesně na horní čáře razítka a text „2× R12,007“ nalepený
 * na čáru jiné kóty. Kontrola listu znala jen pohled × tabulka a čáru, která jde skrz písmo.
 *
 *  - `dimsOnTables`   – čára, šipka, odkaz nebo text kóty či popisu na razítku, kusovníku nebo jiné tabulce listu,
 *  - `textsOnLines`   – text kóty či popisu, kterého se čára cizí kóty nebo popisu dotýká shora či zdola (mezera pod 0,3 mm).
 */
import type { DrawingResult, DText, Poly } from "../drawing";
import { textBox } from "../drawing-symbols";
import type { Vec2 } from "../types";

type Box = [number, number, number, number];
/** blíž než toto k tabulce už čára kóty splývá s jejím rámečkem [mm listu] */
export const TABLE_GAP = 0.5;
/** nejmenší mezera mezi písmem a cizí čárou s ním rovnoběžnou [mm listu] */
export const LINE_GAP = 0.3;
/** kratší souběh čáry s textem se nepočítá [mm listu] */
const ALONG = 1;

const isUnit = (u: string | undefined): u is string => !!u && /^(gen:)?(dim|callout):/.test(u);

/** úsečka zasahuje do obdélníku */
function inBox(p: Vec2, q: Vec2, r: Box): boolean {
  let [t0, t1] = [0, 1];
  for (const i of [0, 1] as const) {
    const d = q[i] - p[i];
    if (Math.abs(d) < 1e-12) {
      if (p[i] <= r[i] || p[i] >= r[i + 2]) return false;
      continue;
    }
    const [a, b] = [(r[i] - p[i]) / d, (r[i + 2] - p[i]) / d];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 >= t1) return false;
  }
  return true;
}

/** tabulky listu zvětšené o mezeru, kterou má kóta od rámečku mít */
export const tableZones = (tables: DrawingResult["tables"]): { kind: string; box: Box }[] =>
  (tables ?? []).map((t) => ({ kind: t.kind, box: [t.x - TABLE_GAP, t.y - TABLE_GAP, t.x + t.w + TABLE_GAP, t.y + t.h + TABLE_GAP] }));
export const segInZone = (p: Vec2, q: Vec2, zones: readonly { box: Box }[]): boolean => zones.some((z) => inBox(p, q, z.box));

export type TableHit = { /** jednotka kóty / popisu */ u: string; table: string; at: Box };
/** kóty a popisy, které zasahují do tabulky (každá kóta nejvýš jednou na tabulku) */
export function dimsOnTables(res: Pick<DrawingResult, "polys" | "texts" | "tables">): TableHit[] {
  const zones = tableZones(res.tables);
  if (!zones.length) return [];
  const out = new Map<string, TableHit>();
  const add = (u: string, table: string, at: Box) => {
    const k = `${u}|${table}`;
    if (!out.has(k)) out.set(k, { u, table, at });
  };
  for (const p of res.polys) {
    if (p.img || !isUnit(p.u)) continue;
    for (const z of zones)
      for (let i = 1; i < p.pts.length; i++) {
        const [a, b] = [p.pts[i - 1], p.pts[i]];
        if (!inBox(a, b, z.box)) continue;
        add(p.u, z.kind, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
        break;
      }
  }
  for (const t of res.texts) {
    if (!isUnit(t.u) || !t.s.trim()) continue;
    const b = textBox(t);
    for (const z of zones) if (b.x0 + 0.25 < z.box[2] && b.x1 - 0.25 > z.box[0] && b.y0 + 0.25 < z.box[3] && b.y1 - 0.25 > z.box[1]) add(t.u, z.kind, [b.x0, b.y0, b.x1, b.y1]);
  }
  return [...out.values()];
}

export type NearLine = { text: DText; by: string; at: Box };
/** texty kót a popisů, podél nichž těsně vede čára jiné kóty nebo popisu */
export function textsOnLines(res: { polys: readonly Poly[]; texts: readonly DText[] }): NearLine[] {
  const segs: { a: Vec2; b: Vec2; u: string }[] = [];
  for (const p of res.polys) {
    if (p.fill || p.img || p.sym || p.layer !== "dim" || !isUnit(p.u)) continue;
    for (let i = 1; i < p.pts.length; i++) segs.push({ a: p.pts[i - 1], b: p.pts[i], u: p.u });
  }
  if (!segs.length) return [];
  const out: NearLine[] = [];
  for (const t of res.texts) {
    if (!isUnit(t.u) || !t.s.trim()) continue;
    const f = textBox({ ...t, rotate: 0 });
    // písmo od účaří po výšku verzálek v souřadnicích textu (y dolů, účaří 0), nahoře i dole mezera
    const [x0, x1] = [f.x0 - t.x, f.x1 - t.x];
    const [y0, y1] = [-0.72 * t.size - LINE_GAP, LINE_GAP];
    const r = ((t.rotate ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.cos(r), Math.sin(r)];
    const R = Math.max(Math.abs(x0), Math.abs(x1)) + t.size + 1;
    const hit = segs.find(({ a, b, u }) => {
      if (u === t.u || Math.min(a[0], b[0]) > t.x + R || Math.max(a[0], b[0]) < t.x - R || Math.min(a[1], b[1]) > t.y + R || Math.max(a[1], b[1]) < t.y - R) return false;
      const [ax, ay, bx, by] = [(a[0] - t.x) * c + (a[1] - t.y) * s, -(a[0] - t.x) * s + (a[1] - t.y) * c, (b[0] - t.x) * c + (b[1] - t.y) * s, -(b[0] - t.x) * s + (b[1] - t.y) * c];
      if (Math.abs(by - ay) > 0.05 * Math.abs(bx - ax)) return false; // jen čára podél textu
      const y = (ay + by) / 2;
      return y > y0 && y < y1 && Math.min(x1, Math.max(ax, bx)) - Math.max(x0, Math.min(ax, bx)) > ALONG;
    });
    if (hit) {
      const b = textBox(t);
      out.push({ text: t, by: hit.u, at: [b.x0, b.y0, b.x1, b.y1] });
    }
  }
  return out;
}
