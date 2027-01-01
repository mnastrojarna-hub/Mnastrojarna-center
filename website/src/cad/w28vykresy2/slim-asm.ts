/**
 * Vlna 28 (MO28-62): vysoká úzká sestava (převodovka s dvoumetrovou hřídelí) v 1:5 zaplní desetinu listu A0. Celek patří na
 * menší list v menším měřítku a místa, kde by se v něm čáry slily (ozubené převody), do detailu ve větším měřítku.
 */
import { nextDetailLabel, STANDARD_SCALES, withAnnotations, type DetailView, type DrawingOptions, type DrawingResult, type SheetName } from "../drawing";
import { uid, type DrawingAnnotation, type Vec2 } from "../types";
import { freeSpot, occupancy } from "../w26vykres/free";

/** pod tímhle podílem plochy listu zakrytého pohledy je velký list skoro prázdný */
const EMPTY = 0.2;
const SHEETS: SheetName[] = ["A3", "A2", "A1", "A0"];

type Views = Pick<DrawingResult, "views" | "sheet" | "scaleValue">;
const area = (r: Views) => r.views.filter((v) => v.key !== "iso").reduce((s, v) => s + v.w * v.s * v.h * v.s, 0);

/** menší listy a měřítka, na kterých se má skoro prázdný list A1/A0 zkusit (nejmenší list první); jinak nic */
export function smallerSheets(r: Views): { n: SheetName; scale: number }[] {
  const at = SHEETS.indexOf(r.sheet.name as SheetName);
  if (at < 3 || area(r) >= EMPTY * r.sheet.w * r.sheet.h) return [];
  const scale = STANDARD_SCALES.filter((s) => s < r.scaleValue - 1e-9).sort((a, b) => b - a)[0];
  // pohledy se na listu nesmějí ztratit ani zmenšit pod čtvrtinu
  return scale && scale >= r.scaleValue / 2.6 ? SHEETS.slice(0, at).map((n) => ({ n, scale })) : [];
}

/** strana čtverečku, ve kterém se měří hustota čar [mm listu]; hustota, od které se čáry slévají [mm čáry na mm²] */
const CELL = 3;
const DENSE = 1.1;
const PX = 0.25;

/** místa pohledu, kde se čáry slévají (souřadnice pohledu v mm modelu), největší první */
export function denseSpots(r: Pick<DrawingResult, "views" | "polys">, key: string): { c: Vec2; r: number }[] {
  const v = r.views.find((x) => x.key === key);
  if (!v) return [];
  const [nx, ny] = [Math.ceil((v.w * v.s) / CELL), Math.ceil((v.h * v.s) / CELL)];
  const len = new Float64Array(nx * ny);
  // čáry přesně přes sebe (pět stejných čerpadel za sebou) jsou na papíře jedna – počítá se obtisk po čtvrt milimetru
  const ink = new Set<number>();
  for (const p of r.polys) {
    if (p.layer !== "visible" && p.layer !== "thin" && p.layer !== "cut") continue;
    for (let i = 1; i < p.pts.length; i++) {
      const [a, b] = [p.pts[i - 1], p.pts[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(l / PX));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const [u, w] = [a[0] + (b[0] - a[0]) * t - v.px, a[1] + (b[1] - a[1]) * t - v.py];
        const [x, y] = [Math.floor(u / CELL), Math.floor(w / CELL)];
        const dot = Math.floor(w / PX) * 8192 + Math.floor(u / PX);
        if (x < 0 || y < 0 || x >= nx || y >= ny || ink.has(dot)) continue;
        ink.add(dot);
        len[y * nx + x] += PX;
      }
    }
  }
  const dense = len.map((q) => (q > DENSE * CELL * CELL ? 1 : 0));
  const out: { c: Vec2; r: number; n: number }[] = [];
  for (let s = 0; s < dense.length; s++) {
    if (dense[s] !== 1) continue;
    const todo = [s];
    dense[s] = 2;
    let [x0, y0, x1, y1, n] = [Infinity, Infinity, -1, -1, 0];
    while (todo.length) {
      const q = todo.pop()!;
      const [i, j] = [q % nx, Math.floor(q / nx)];
      [x0, y0, x1, y1, n] = [Math.min(x0, i), Math.min(y0, j), Math.max(x1, i), Math.max(y1, j), n + 1];
      // sousední převod do jednoho detailu: spojí se i přes dva volné čtverečky
      for (let b = Math.max(0, j - 3); b <= Math.min(ny - 1, j + 3); b++) for (let a = Math.max(0, i - 3); a <= Math.min(nx - 1, i + 3); a++) if (dense[b * nx + a] === 1) (dense[b * nx + a] = 2), todo.push(b * nx + a);
    }
    if (n < 4) continue;
    const k = CELL / v.s;
    out.push({ c: [v.x0 + ((x0 + x1 + 1) / 2) * k, v.y0 + ((y0 + y1 + 1) / 2) * k], r: (Math.hypot(x1 - x0 + 1, y1 - y0 + 1) / 2 + 1.4) * k, n });
  }
  return out.sort((a, b) => b.n - a.n).map(({ c, r }) => ({ c, r }));
}

/** detaily slitých míst na volné místo listu (nejvýš dva, písmena zleva doprava); přednost má řez – ukazuje převod uvnitř */
export function denseDetails(res: DrawingResult, o: DrawingOptions, anns: readonly DrawingAnnotation[]): DetailView[] {
  const keys = [...new Set([...(o.sectionIn ? [o.sectionIn as string] : []), "section", "front"])];
  const full = withAnnotations(res, [...anns]);
  for (const key of keys) {
    const v = res.views.find((x) => x.key === key);
    if (!v) continue;
    const list = denseSpots(res, key).filter((d) => 2 * d.r * v.s <= 66).slice(0, 2);
    if (!list.length) continue;
    list.sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]);
    const r2 = (x: number) => Math.round(x * 100) / 100;
    // první detail u svého místa; když pak pro další nezbude místo vpravo od něj (písmena jdou zleva doprava, MO28-65), k levému okraji
    const lay = (left: boolean): DetailView[] => {
      const out: DetailView[] = [];
      const taken: Vec2[][] = [];
      for (const d of list) {
        const at: Vec2 = [v.px + (d.c[0] - v.x0) * v.s, v.py + (d.c[1] - v.y0) * v.s];
        const last = out[out.length - 1];
        const wall = last ? last.at![0] + last.r * last.scale : 0;
        for (const scale of STANDARD_SCALES.filter((k) => k >= 2 * res.scaleValue - 1e-9 && 2 * d.r * k <= 185).sort((a, b) => b - a)) {
          const size = 2 * d.r * scale;
          const w = size + 16;
          const block = last ? [[[0, 0], [Math.max(0, wall - w / 2), 0]] as Vec2[]] : [];
          for (let y = 0; last && y <= res.sheet.h; y += 2) block.push([[0, y], [Math.max(0, wall - w / 2), y]]);
          const spot = freeSpot(occupancy({ ...full, polys: [...full.polys, ...[...taken, ...block].map((pts) => ({ layer: "thin" as const, pts }))] }, 2), w, size + 22, left && !last ? [0, at[1]] : at);
          if (!spot) continue;
          out.push({ id: uid(), label: nextDetailLabel({ ...o, details: [...(o.details ?? []), ...out] }), view: v.key, cx: r2(d.c[0]), cy: r2(d.c[1]), r: r2(d.r), scale, auto: true, show: true, at: [spot[0] + 8, spot[1] + 14] });
          for (let y = 0; y <= size + 22; y += 4) taken.push([[spot[0], spot[1] + y], [spot[0] + w, spot[1] + y]]);
          break;
        }
      }
      return out;
    };
    const near = lay(false);
    const far = near.length < list.length ? lay(true) : near;
    const out = far.length > near.length ? far : near;
    if (out.length) return out;
  }
  return [];
}
