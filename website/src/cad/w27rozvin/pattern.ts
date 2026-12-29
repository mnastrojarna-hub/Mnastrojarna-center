/** Rozvin jako popis tvaru (bez 2D výkresu a tisku – ty jsou v draft.ts a stránka je stahuje až na použití, VE28-11). */
import { tr } from "../i18n";
import type { BendLine, Development } from "./develop";
import type { Curve } from "./geom";
import { fmt, shapeLabel } from "./spec";

export type PatternPart = { name: string; count: number; cut: Curve; holes: Curve[]; seams: Curve[]; lines: BendLine[]; info: string[] };
/** rozvin připravený k tisku a exportu (tvar z parametrů i rozvinutá plocha modelu) */
export type Pattern = { title: string; sub: string[]; parts: PatternPart[]; t: number };

export const accuracyText = (exact: boolean, dev: number, spin = false): string =>
  exact ? tr("Rozvin je přesný (plocha se stočí bez natažení)") : spin ? tr("Rozvin je přibližný: velikost přístřihu podle stejné plochy") : tr("Rozvin je přibližný: složený tvar se od zadaného liší nejvýš o {0} mm", fmt(dev, dev < 0.1 ? 3 : 2));

export function patternOf(dv: Development, name?: string): Pattern {
  const spin = dv.parts.some((p) => p.piece.kind === "disc");
  return {
    title: name || shapeLabel(dv.c.shape),
    t: dv.c.p.t,
    sub: [tr("plech {0} mm, K = {1}", fmt(dv.c.p.t), fmt(dv.c.p.k)), accuracyText(dv.exact, dv.dev, spin)],
    parts: dv.parts.map((p) => ({ name: p.name, count: p.count, cut: p.cut, holes: p.holes, seams: p.seams, lines: p.lines, info: [tr("přístřih {0} × {1} mm", fmt(p.w, 1), fmt(p.h, 1)), ...p.piece.info] })),
  };
}
