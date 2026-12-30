/**
 * RZ28-08: deska se stovkami různě rozmístěných děr. Popisy s odkazem ani souřadnicové kóty se k nim nevejdou, takže
 * `výkres auto` jde rovnou na tabulku děr a formáty, na kterých značky děr nemají místo, nepočítá.
 */
import { HOLE_MANY } from "../drawing-holetable";
import type { PartGeom } from "../drawing-dims-geom";
import type { DrawingResult } from "../drawing";
import type { Vec2 } from "../types";

/** díry ve směru jedné osy modelu; 0 = málo děr, nebo pravidelný rastr či roztečné kružnice (ty okótují rozteče) */
export function manyHoles(g: PartGeom | undefined): number {
  if (!g || g.cyls.length < HOLE_MANY) return 0;
  let best = 0;
  for (let k = 0; k < 3; k++) {
    const [i, j] = [(k + 1) % 3, (k + 2) % 3];
    const at = new Map<string, Vec2>();
    for (const c of g.cyls) if (!c.ext && (c.sweep ?? 7) > 6 && Math.abs(c.dir[k]) > 0.9999) at.set(`${c.p[i].toFixed(2)},${c.p[j].toFixed(2)}`, [c.p[i], c.p[j]]);
    if (at.size < Math.max(HOLE_MANY, best + 1)) continue;
    const all = [...at.values()];
    const n = (f: (p: Vec2) => number) => new Set(all.map((p) => f(p).toFixed(1))).size;
    const m: Vec2 = [(g.bbox[0][i] + g.bbox[1][i]) / 2, (g.bbox[0][j] + g.bbox[1][j]) / 2];
    if (n((p) => p[0]) + n((p) => p[1]) >= HOLE_MANY && 3 * n((p) => Math.hypot(p[0] - m[0], p[1] - m[1])) >= HOLE_MANY) best = at.size;
  }
  return best;
}

/** nejmenší plocha listu na jednu díru, aby se k ní vešla čitelná značka „B123“ s křížkem [mm²] */
const TAG_AREA = 100;
/** měřítko, ve kterém by se značky děr tabulky slévaly – formát se nezkouší */
export function tagsTooDense(res: DrawingResult, scale: number): boolean {
  const v = res.views.find((x) => x.key === res.holes?.[0]?.view);
  return !!v && !!res.holes && (v.w * v.h * scale * scale) / res.holes.length < TAG_AREA;
}
/** díry, které se do tabulky na listu nevešly */
export const rowsLost = (res: Pick<DrawingResult, "issues">): number => Number(res.issues?.find((x) => x.kind === "hole-table-rows")?.data?.hidden ?? 0);
