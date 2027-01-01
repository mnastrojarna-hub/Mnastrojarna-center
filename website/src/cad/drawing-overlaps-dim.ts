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
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  let t0 = 0;
  let t1 = 1;
  // čtyři meze po řadě bez pomocných polí (volá se milionkrát na list)
  for (let k = 0; k < 4; k++) {
    const pp = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dy : dy;
    const qq = k === 0 ? p[0] - r[0] : k === 1 ? r[2] - p[0] : k === 2 ? p[1] - r[1] : r[3] - p[1];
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

/** čáry a šipky kót listu; zkouška umístění se na tytéž ptá pro každý text zvlášť – sestaví se jednou (MO28-105) */
export type DimLines = { segA: Vec2[]; segB: Vec2[]; segU: string[]; arrows: { pts: Vec2[]; u: string; box: [number, number, number, number] }[] };
export function dimLines(polys: readonly Poly[]): DimLines {
  // úsečky ve třech polích místo objektů: list se kontroluje stokrát a čar jsou tisíce (MO28-105)
  const segA: Vec2[] = [];
  const segB: Vec2[] = [];
  const segU: string[] = [];
  const arrows: DimLines["arrows"] = [];
  for (const p of polys) {
    if (p.layer !== "dim" || p.img || p.sym || !isDimUnit(p.u)) continue;
    if (p.fill) {
      const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const q of p.pts) {
        b[0] = Math.min(b[0], q[0]);
        b[1] = Math.min(b[1], q[1]);
        b[2] = Math.max(b[2], q[0]);
        b[3] = Math.max(b[3], q[1]);
      }
      arrows.push({ pts: p.pts, u: p.u, box: b });
    }
    else for (let i = 0; i + 1 < p.pts.length; i++) (segA.push(p.pts[i]), segB.push(p.pts[i + 1]), segU.push(p.u));
  }
  return { segA, segB, segU, arrows };
}

/** texty kót přeťaté čarou / šipkou jiné kóty (každý text nejvýš jednou) */
export function dimTextCrossings(res: { polys: readonly Poly[]; texts: readonly DText[] }, lines: DimLines = dimLines(res.polys)): DimTextHit[] {
  const { segA, segB, segU, arrows } = lines;
  if (!segA.length && !arrows.length) return [];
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
    // přesné síto (MO28-26): čára mimo kruh opsaný tělu písma ho protnout nemůže – bez převodu souřadnic a zakládání polí
    const Q = Math.hypot(Math.max(Math.abs(core[0]), Math.abs(core[2])), 0.7 * t.size) + 1e-6;
    const [qx0, qy0, qx1, qy1] = [t.x - Q, t.y - Q, t.x + Q, t.y + Q];
    let by: string | undefined;
    let arrow = false;
    for (let k = 0; k < segA.length; k++) {
      const a = segA[k];
      const b = segB[k];
      if ((a[0] < qx0 && b[0] < qx0) || (a[0] > qx1 && b[0] > qx1) || (a[1] < qy0 && b[1] < qy0) || (a[1] > qy1 && b[1] > qy1)) continue;
      if (segU[k] === t.u || (!near(a) && !near(b) && Math.hypot(b[0] - a[0], b[1] - a[1]) < 100)) continue;
      if (segHitsRect(loc(a), loc(b), core)) {
        by = segU[k];
        break;
      }
    }
    if (!by)
      for (const a of arrows) {
        if (a.u === t.u || a.box[0] > qx1 || a.box[2] < qx0 || a.box[1] > qy1 || a.box[3] < qy0 || !a.pts.some(near)) continue;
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
