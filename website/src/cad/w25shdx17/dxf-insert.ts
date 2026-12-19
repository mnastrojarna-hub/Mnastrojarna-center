/**
 * Vlna 25 kolo 17 (shdx, S17-03): rozložení bloků INSERT při importu DXF do skici.
 *
 * Dřív `skica import` bloky zahodil jen jako „přeskočeno: INSERT ×3“ a vysunutí vzniklo „platné“ bez otvorů, které byly
 * v blocích – přitom 2D import tytéž bloky vykreslí. Teď se entity bloku převedou stejně jako entity výkresu a přenesou
 * transformací vložení (posun, měřítko X/Y, natočení, pole sloupců × řádků, zrcadlení OCS).
 *
 * Kružnice / oblouk se při nestejném měřítku X ≠ Y (elipsa) převede na uzavřenou / otevřenou lomenou čáru – tvar je
 * zachován, ne zahozen.
 */
import { arcGeom } from "../sketch";
import { uid, type SketchEntity, type Vec2 } from "../types";

/** afinní zobrazení x' = a·x + c·y + e, y' = b·x + d·y + f */
export type Affine = { a: number; b: number; c: number; d: number; e: number; f: number };

export const apply = (m: Affine, p: Vec2): Vec2 => [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];

/** složení: nejdřív `inner`, pak `outer` */
export const compose = (outer: Affine, inner: Affine): Affine => ({
  a: outer.a * inner.a + outer.c * inner.b,
  b: outer.b * inner.a + outer.d * inner.b,
  c: outer.a * inner.c + outer.c * inner.d,
  d: outer.b * inner.c + outer.d * inner.d,
  e: outer.a * inner.e + outer.c * inner.f + outer.e,
  f: outer.b * inner.e + outer.d * inner.f + outer.f,
});

/**
 * Zobrazení vložení bloku (vše v mm): bod bloku p → ins + R(rot)·diag(sx, sy)·(p − base) + R(rot)·(col·dx, row·dy);
 * `flipX` = extruze vložení (0,0,−1) – výsledek se zrcadlí kolem osy Y (jako u ostatních entit, formats/dxf.ts).
 */
export function insertAffine(o: { base: Vec2; ins: Vec2; sx: number; sy: number; rotDeg: number; offset?: Vec2; flipX?: boolean }): Affine {
  const t = (o.rotDeg * Math.PI) / 180;
  const cs = Math.cos(t);
  const sn = Math.sin(t);
  const [ox, oy] = o.offset ?? [0, 0];
  // R·S
  const a = cs * o.sx;
  const b = sn * o.sx;
  const c = -sn * o.sy;
  const d = cs * o.sy;
  // posun: ins − R·S·base + R·offset
  const e = o.ins[0] - (a * o.base[0] + c * o.base[1]) + (cs * ox - sn * oy);
  const f = o.ins[1] - (b * o.base[0] + d * o.base[1]) + (sn * ox + cs * oy);
  const m: Affine = { a, b, c, d, e, f };
  return o.flipX ? compose({ a: -1, b: 0, c: 0, d: 1, e: 0, f: 0 }, m) : m;
}

/** stejnolehlost (stejné měřítko ve všech směrech, případně se zrcadlením) → poloměr se jen násobí */
function similarity(m: Affine): number | null {
  const sx = Math.hypot(m.a, m.b);
  const sy = Math.hypot(m.c, m.d);
  const dot = m.a * m.c + m.b * m.d;
  if (sx < 1e-12 || Math.abs(sx - sy) > 1e-9 * Math.max(1, sx) || Math.abs(dot) > 1e-9 * Math.max(1, sx * sy)) return null;
  return sx;
}

const circlePts = (cx: number, cy: number, r: number, a0 = 0, sweep = Math.PI * 2, closed = true): Vec2[] => {
  const n = Math.max(12, Math.ceil((sweep / (Math.PI * 2)) * 72));
  const out: Vec2[] = [];
  for (let i = 0; i <= (closed ? n - 1 : n); i++) {
    const t = a0 + (sweep * i) / n;
    out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return out;
};

/** Entita skici (z DXF: line / circle / arc / polyline) přenesená afinním zobrazením. */
export function transformEntity(e: SketchEntity, m: Affine): SketchEntity {
  const k = similarity(m);
  const P = (p: Vec2) => apply(m, p);
  switch (e.type) {
    case "line":
      return { ...e, id: uid(), a: P(e.a), b: P(e.b) };
    case "polyline":
      return { ...e, id: uid(), points: e.points.map(P) };
    case "circle": {
      if (k !== null) {
        const [cx, cy] = P([e.cx, e.cy]);
        return { ...e, id: uid(), cx, cy, r: e.r * k };
      }
      return { id: uid(), type: "polyline", points: circlePts(e.cx, e.cy, e.r).map(P), closed: true };
    }
    case "arc": {
      if (k !== null) return { ...e, id: uid(), a: P(e.a), b: P(e.b), c: P(e.c) };
      const g = arcGeom(e.a, e.b, e.c);
      if (!g) return { id: uid(), type: "line", a: P(e.a), b: P(e.c) };
      return { id: uid(), type: "polyline", points: circlePts(g.c[0], g.c[1], g.r, g.a0, g.sweep, false).map(P), closed: false };
    }
    default:
      return { ...e, id: uid() };
  }
}
