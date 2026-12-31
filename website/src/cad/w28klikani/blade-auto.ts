/**
 * MO28-114: vynesený průřez listem na hotovém listu z „Výkres auto“. Pohledy i kóty zůstanou, kde jsou: průřez na pevném místě
 * vypne vyvážení listu, posun ho nahradí. Když se průřez v měřítku listu nevejde, zmenší se (měřítko je u jeho názvu); čára
 * řezu se posune vedle textu kóty.
 */
import { STANDARD_SCALES, withAnnotations, type DrawingOptions, type DrawingResult } from "../drawing";
import type { CutSectionOpt } from "../drawing-views";
import { freeSpot, occupancy } from "../w26vykres/free";
import type { DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { slideCut } from "./blade-cut";

type Sheet = { res: DrawingResult; anns: DrawingAnnotation[]; sheet: DrawingDoc; lost?: unknown };

/** list s průřezem, který není horší než bez něj; null = průřez se nevešel */
export async function placeBladeCut<E extends Sheet>(was: E, cut: CutSectionOpt, put: (x: Partial<DrawingOptions>) => Promise<E | null>, bad: (e: E) => number): Promise<E | null> {
  const s = was.res.scaleValue;
  const o = was.sheet.options as Partial<DrawingOptions>;
  const first = await put({ cuts: [{ ...cut, at: [25, 25] }] });
  const x = first?.res.extraViews?.find((q) => q.form === "removed");
  if (!first || !x) return null;
  const occ = occupancy(withAnnotations(was.res, was.anns), 2);
  const off = (r: DrawingResult): Vec2 => {
    const [p, q] = [was.res, r].map((d) => d.views.find((v) => v.key === cut.parent));
    return p && q ? [p.px - q.px, p.py - q.py] : [0, 0];
  };
  const { w: W, h: H } = was.res.sheet;
  let tries = 0;
  for (const k of [s, ...STANDARD_SCALES.filter((v) => v < s - 1e-9 && v > s / 3).sort((a, b) => b - a)]) {
    const [w, h] = [(x.w * k) / s, (x.h * k) / s];
    const own = k < s ? { viewOpts: { ...o.viewOpts, [`cut:${cut.label}`]: { scale: k } } } : {};
    const seen = new Set<string>();
    for (const to of [[W / 2, H / 2], [0, H], [W, 0], [0, 0]] as Vec2[]) {
      const spot = freeSpot(occ, w + 16, h + 24, to);
      if (!spot || seen.has(spot.join())) continue;
      seen.add(spot.join());
      const goal: Vec2 = [spot[0] + 8, spot[1] + 14];
      for (const d of [0, 15, -15, 30, -30]) {
        if (++tries > 16) return null;
        let shift: Vec2 = o.viewShift ?? [0, 0];
        let at: Vec2 = [goal[0] + w / 2, goal[1] + h / 2];
        const opts = () => ({ ...own, cuts: [{ ...slideCut(cut, d / s), at }], viewShift: shift });
        const miss = (r: DrawingResult): Vec2 => {
          const c = r.extraViews?.find((q) => q.form === "removed");
          return c ? [goal[0] - c.x, goal[1] - c.y] : [99, 99];
        };
        let e = await put(opts());
        // posun skupiny pohledů veze i průřez – obojí se srovná podle skutečné polohy na listu
        for (let i = 0; i < 3 && e && (Math.hypot(...off(e.res)) > 0.01 || Math.hypot(...miss(e.res)) > 0.5); i++) {
          const [q, m] = [off(e.res), miss(e.res)];
          shift = [shift[0] + q[0], shift[1] + q[1]];
          at = [at[0] + m[0] - q[0], at[1] + m[1] - q[1]];
          e = await put(opts());
        }
        if (!e || Math.hypot(...off(e.res)) > 0.01) break;
        // pohledy zůstaly, kde byly → kóty hotového listu platí a nerozmisťují se znovu
        e = await put({ ...opts(), smartGen: (e.sheet.options as Partial<DrawingOptions>).smartGen });
        if (e && !e.lost && bad(e) <= bad(was) && Math.abs(e.res.scaleValue - s) < 1e-9) return e;
        if (e && Math.hypot(...miss(e.res)) > 0.5) break; // na zadané místo to nejde – posun čáry nepomůže
      }
    }
  }
  return null;
}
