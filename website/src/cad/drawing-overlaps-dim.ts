/**
 * Text kóty přeťatý čarou nebo šipkou JINÉ kóty (vlna 24, kolo 6, R4O1-12): „16“ přes pomocnou čáru kóty 43 a šipku kóty 30
 * dřív prošlo jako „Překryvy na listu: 0“ – kontrola listu brala jen texty × texty a texty × hrany pohledů.
 *
 * Kóty se poznají podle jednotky obsahu listu `u` (R19, „dim:<id>“, Chytré kóty „gen:dim:…“): vlastní čáry a šipky kóty se k jejímu textu nepočítají
 * (kótovací čára pod textem je záměr). Počítá se jen průchod **tělem písma** (mezi účařím a výškou verzálek, bez krajů) –
 * čára těsně pod účařím nebo nad textem text nepřetíná. Výpočet v souřadnicích textu, takže platí i pro svislé texty.
 */
import { textBox, type DText, type Poly } from "./drawing";
import type { Vec2 } from "./types";

/** jednotka kóty: ruční kóta „dim:a12“, Chytrá kóta „gen:dim:front:t“ */
export const isDimUnit = (u: string | undefined): u is string => !!u && (u.startsWith("dim:") || u.startsWith("gen:dim:"));

export type DimTextHit = { /** text přeťaté kóty */ text: DText; /** jednotka kóty, jejíž čára / šipka text přetíná */ by: string; /** obdélník textu na listu */ at: [number, number, number, number]; arrow: boolean };

/** úsečka p–q zasahuje do obdélníku [x0, y0, x1, y1] (Liang–Barsky) */
function segHitsRect(p: Vec2, q: Vec2, r: [number, number, number, number]): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  for (const [pp, qq] of [
    [-dx, p[0] - r[0]],
    [dx, r[2] - p[0]],
    [-dy, p[1] - r[1]],
    [dy, r[3] - p[1]],
  ] as const) {
    if (Math.abs(pp) < 1e-12) {
      if (qq < 0) return false;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** bod uvnitř mnohoúhelníku (šipka) */
function inPoly(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** texty kót přeťaté čarou / šipkou jiné kóty (každý text nejvýš jednou) */
export function dimTextCrossings(res: { polys: readonly Poly[]; texts: readonly DText[] }): DimTextHit[] {
  const segs: { a: Vec2; b: Vec2; u: string }[] = [];
  const arrows: { pts: Vec2[]; u: string }[] = [];
  for (const p of res.polys) {
    if (p.layer !== "dim" || p.img || p.sym || !isDimUnit(p.u)) continue;
    if (p.fill) arrows.push({ pts: p.pts, u: p.u });
    else for (let i = 0; i + 1 < p.pts.length; i++) segs.push({ a: p.pts[i], b: p.pts[i + 1], u: p.u });
  }
  if (!segs.length && !arrows.length) return [];
  const out: DimTextHit[] = [];
  for (const t of res.texts) {
    if (!isDimUnit(t.u) || !t.s.trim()) continue;
    // šířka textu jako `textBox` (odhad podle počtu znaků)
    const b0 = textBox({ ...t, rotate: 0 });
    const w = b0[2] - b0[0];
    const x0 = b0[0] - t.x;
    // tělo písma v souřadnicích textu (y dolů, účaří y = 0): bez pásma u účaří / nad verzálkami a bez krajů textu – šířka je
    // odhad (0,6 výšky na znak; „1,5“ je ve skutečnosti užší), čára těsně u konce textu se nepočítá
    const inset = Math.max(0.3, 0.15 * w);
    // vlna 26: odhad je nepřesný jen na straně, kam text roste – u textu od začátku je levý kraj přesný (čára přes „R“ je překryv)
    const [li, ri] = [t.anchor === "middle" || t.anchor === "end" ? inset : 0.3, t.anchor === "end" ? 0.3 : inset];
    const core: [number, number, number, number] = [x0 + li, -0.7 * t.size, x0 + w - ri, -0.12 * t.size];
    if (core[2] <= core[0]) continue;
    const rad = ((t.rotate ?? 0) * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const loc = (p: Vec2): Vec2 => {
      const dx = p[0] - t.x;
      const dy = p[1] - t.y;
      return [dx * c + dy * s, -dx * s + dy * c];
    };
    // hrubé síto v souřadnicích listu
    const R = w + t.size;
    const near = (p: Vec2) => Math.abs(p[0] - t.x) < R + 50 && Math.abs(p[1] - t.y) < R + 50;
    let by: string | undefined;
    let arrow = false;
    for (const g of segs) {
      if (g.u === t.u || (!near(g.a) && !near(g.b) && Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]) < 100)) continue;
      if (segHitsRect(loc(g.a), loc(g.b), core)) {
        by = g.u;
        break;
      }
    }
    if (!by)
      for (const a of arrows) {
        if (a.u === t.u || !a.pts.some(near)) continue;
        const L = a.pts.map(loc);
        const corners: Vec2[] = [
          [core[0], core[1]],
          [core[2], core[1]],
          [core[2], core[3]],
          [core[0], core[3]],
        ];
        const hitA = L.some((p) => p[0] > core[0] && p[0] < core[2] && p[1] > core[1] && p[1] < core[3]) || L.some((p, i) => segHitsRect(p, L[(i + 1) % L.length], core)) || corners.some((q) => inPoly(q, L));
        if (hitA) {
          by = a.u;
          arrow = true;
          break;
        }
      }
    if (!by) continue;
    out.push({ text: t, by, at: textBox(t), arrow });
  }
  return out;
}
