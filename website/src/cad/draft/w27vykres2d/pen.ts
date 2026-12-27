/** Pera tabulky stylů tisku (CTB) – typy a barva na papíře; soubor čte ctb.ts. */
import type { DraftModel } from "../model";

export type RGB = [number, number, number];
export type CtbPen = { c?: RGB; gray?: boolean; lw?: number; screen?: number };
export type CtbTable = { name: string; pens: Record<number, CtbPen> };
declare module "../model" {
  interface DraftModel {
    /** tabulka stylů tisku podle barev */
    ctb?: CtbTable;
  }
}

/** barva na papíře podle pera: vlastní barva, šedá, zesvětlení */
export function penColor(p: CtbPen | undefined, c: RGB): RGB {
  if (!p) return c;
  let r: RGB = p.c ?? c;
  if (p.gray) {
    const g = Math.round(0.299 * r[0] + 0.587 * r[1] + 0.114 * r[2]);
    r = [g, g, g];
  }
  if (p.screen !== undefined) r = r.map((x) => Math.round(255 - ((255 - x) * p.screen!) / 100)) as RGB;
  return r;
}

/** tabulka rozvržení je ta, kterou má výkres načtenou */
export const isCtb = (m: DraftModel, table?: string) => !!m.ctb && !!table && table.split(/[\\/]/).pop()!.toLowerCase() === m.ctb.name.toLowerCase();
