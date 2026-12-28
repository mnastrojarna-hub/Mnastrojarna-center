/**
 * ST28-06: měřítko poznámek platí i pro kótovací styl. Dřív volba „1:100“ změnila jen anotativní objekty a kóty běžného stylu
 * (DIMSCALE 1) vyšly na papíře 0,025 mm vysoké. Styl, kterému měřítko nastavil uživatel sám jinak, zůstává.
 */
import { tr } from "../i18n";
import { annoMultiplier, cannoscaleOf } from "../draft/annot/anno";
import { currentDimStyle, materializeDimStyles, modifyDimStyle, resolveDimStyle } from "../draft/annot/dimstyle";
import type { DraftModel } from "../draft/model";
import type { PlotPage } from "../draft/layout/plot";

const MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, km: 1e6, in: 25.4, ft: 304.8, yd: 914.4 };
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(a, b);

/** DIMSCALE pro měřítko 1:k: výška 2,5 je v mm papíru, výkres může být v metrech */
export const dimScaleFor = (m: DraftModel, k: number): number => +(k / (MM[m.vars.units] ?? 1)).toPrecision(9);

/** nastaví měřítko poznámek 1:k; `dim` = nové měřítko kótovacího stylu, null = styl zůstal */
export function withNotesScale(m0: DraftModel, k: number): { model: DraftModel; dim: number | null } {
  const m = materializeDimStyles(m0);
  const style = currentDimStyle(m);
  const st = resolveDimStyle(m, style);
  const want = dimScaleFor(m, k);
  const next: DraftModel = { ...m, vars: { ...m.vars, cannoscale: cannoscaleOf(k) } };
  const ours = near(st.dimscale, 1) || near(st.dimscale, dimScaleFor(m, annoMultiplier(m)));
  if (st.dimanno || !ours || near(st.dimscale, want)) return { model: next, dim: null };
  return { model: modifyDimStyle(next, style, { dimscale: want }), dim: want };
}

/** nejmenší výška písma, která se na papíře ještě přečte (ISO 3098 má nejmenší 1,8 mm) */
export const TEXT_MIN_MM = 1.5;
export const SMALL_TEXT_CODE = "draft.text-too-small";

/** texty na stránkách tisku pod čitelnou výškou: kolik jich je a jaký je nejmenší */
export function smallTextLine(pages: readonly PlotPage[]): string | null {
  let n = 0;
  let least = Infinity;
  let what = "";
  for (const p of pages)
    for (const it of p.items)
{
      if (it.k !== "text" || !it.s.trim()) continue;
      const h = it.h * Math.hypot(it.y[0], it.y[1]); // výška písma × měřítko svislé osy textu = mm papíru
      if (!(h > 0 && h < TEXT_MIN_MM)) continue;
      n++;
      if (h < least) [least, what] = [h, it.s.trim()];
    }
  if (!n) return null;
  return tr("⚠ {0} textů je na papíře nižších než {1} mm (nejmenší „{2}“ {3} mm) – nastavte měřítko poznámek podle tisku: kótovací-styl měřítko-poznámek 1:100; texty kreslete s výškou papír × měřítko (2,5 mm při 1:100 = 250)", n, String(TEXT_MIN_MM).replace(".", ","), what.slice(0, 24), String(+least.toPrecision(2)).replace(".", ","));
}
