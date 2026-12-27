/** Volba papíru a měřítka pro PDF (DD27-06): normalizované měřítko, které se na list vejde, a rozpoznání nakresleného rámečku. */
import type { DraftModel, Vec2 } from "../model";
import { SHEET_NAMES, SHEET_SIZES } from "../layout/sheets";
import { unitMm } from "../layout/util";
import { extents } from "../status";
import { boxOf } from "../geom";

/** měřítka podle ČSN EN ISO 5455 (papír : skutečnost) */
export const ISO_SCALES = [50, 20, 10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 1 / 200, 1 / 500, 1 / 1000];
export const scaleLabel = (k: number) => (k >= 1 ? `${+k.toFixed(4)}:1` : `1:${+(1 / k).toFixed(4)}`).replace(".", ",");
const MARGIN = 10;

export type SheetPick = { size: string; landscape: boolean; ratio: number; /** ve výkresu je nakreslený rámeček listu */ frame: boolean };

/** rozměr tištěné oblasti ve skutečných mm */
export function plotSize(m: DraftModel, window?: [Vec2, Vec2]): [number, number] | null {
  const b = window ? boxOf(window) : extents(m, m.entities);
  if (!b) return null;
  const u = unitMm(m);
  return [Math.max(1e-9, (b.x1 - b.x0) * u), Math.max(1e-9, (b.y1 - b.y0) * u)];
}
const paper = (size: string, landscape: boolean): [number, number] => {
  const [a, b] = SHEET_SIZES[size] ?? SHEET_SIZES.A3;
  return landscape ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
};
/** největší normalizované měřítko, ve kterém se oblast vejde na papír (i s okrajem); null = ani v 1:1000 */
export function bestScale(sz: [number, number], size: string, landscape: boolean): number {
  const [w, h] = paper(size, landscape);
  const k = Math.min((w - 2 * MARGIN) / sz[0], (h - 2 * MARGIN) / sz[1]);
  return ISO_SCALES.find((s) => s <= k * (1 + 1e-6)) ?? k;
}
/** nakreslený rámeček: rozsah výkresu = formát listu v normalizovaném měřítku */
export function frameOf(sz: [number, number]): SheetPick | null {
  for (const ratio of [1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 2, 5, 10])
    for (const size of SHEET_NAMES)
      for (const landscape of [true, false]) {
        const [w, h] = paper(size, landscape);
        if (Math.abs(sz[0] * ratio - w) <= 0.004 * w && Math.abs(sz[1] * ratio - h) <= 0.004 * h) return { size, landscape, ratio, frame: true };
      }
  return null;
}
/** výchozí list: rámeček výkresu, jinak A4 nebo A3 v měřítku 1:1, jinak A3 v nejbližším normalizovaném měřítku */
export function pickSheet(m: DraftModel, opts: { size?: string; landscape?: boolean; window?: [Vec2, Vec2] } = {}): SheetPick {
  const sz = plotSize(m, opts.window) ?? [100, 100];
  const fr = opts.window || opts.size || opts.landscape !== undefined ? null : frameOf(sz);
  if (fr) return fr;
  const side = (size: string): SheetPick => {
    const land = opts.landscape ?? (bestScale(sz, size, true) === bestScale(sz, size, false) ? sz[0] >= sz[1] : bestScale(sz, size, true) > bestScale(sz, size, false));
    const k = bestScale(sz, size, land);
    // co se vejde ve skutečné velikosti, tiskne se 1:1 (jde přeměřit pravítkem); zvětšují se jen drobné díly
    return { size, landscape: land, ratio: k >= 1 && k < 5 ? 1 : k, frame: false };
  };
  if (opts.size) return side(opts.size);
  const a4 = side("A4");
  return a4.ratio >= 1 ? a4 : side("A3");
}
