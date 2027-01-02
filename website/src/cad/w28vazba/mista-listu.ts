/**
 * ZV28-07: kde na výkrese se co překrývá – list, pohled a poloha v milimetrech od levého horního rohu listu. Stejná místa jdou
 * do věty hlášky, do dat pro agenty i do obrázku listu s kroužky.
 */
import type { DrawingResult } from "../drawing";
import type { OverlapHit, OverlapKind } from "../drawing-overlaps";
import { tr } from "../i18n";

export type SheetPlace = {
  sheet: string;
  sheetId?: string;
  kind: OverlapKind;
  what: string;
  /** pohled, ve kterém (nebo nejblíž u kterého) místo leží */
  view?: string;
  /** střed a obdélník místa [mm od levého horního rohu listu] */
  x: number;
  y: number;
  box: [number, number, number, number];
};

const r1 = (v: number) => Math.round(v * 10) / 10 + 0;
const VIEW: Record<string, string> = { front: "přední", top: "horní", left: "levý", right: "pravý", back: "zadní", bottom: "spodní", iso: "iso" };
export const viewWord = (k: string): string => (VIEW[k] ? tr(VIEW[k]) : k.startsWith("sec") ? tr("řez {0}", k.slice(4) || k) : k);

/** pohled, do jehož rámečku střed padne; jinak nejbližší do 40 mm (kóty stojí vně obrysu) */
function viewAt(views: DrawingResult["views"] | undefined, x: number, y: number): string | undefined {
  let best: { k: string; d: number } | null = null;
  for (const v of views ?? []) {
    const [l, t] = [v.px, v.py];
    const d = Math.hypot(Math.max(l - x, 0, x - l - v.w * v.s), Math.max(t - y, 0, y - t - v.h * v.s));
    if (!best || d < best.d) best = { k: v.key, d };
  }
  return best && best.d <= 40 ? best.k : undefined;
}

export function sheetPlaces(hits: readonly OverlapHit[], res: Partial<Pick<DrawingResult, "views">>, sheet: { id?: string; name: string }): SheetPlace[] {
  return hits.map((h) => {
    const [x, y] = [r1((h.at[0] + h.at[2]) / 2), r1((h.at[1] + h.at[3]) / 2)];
    const view = viewAt(res.views, x, y);
    return { sheet: sheet.name, ...(sheet.id ? { sheetId: sheet.id } : {}), kind: h.kind, what: h.what, ...(view ? { view } : {}), x, y, box: h.at.map(r1) as SheetPlace["box"] };
  });
}

/** dovětek věty: „místa na listu (mm zleva; shora): 1) pohled přední [120; 84,5] …“ */
export function sheetPlacesText(p: readonly SheetPlace[], max = 4): string {
  if (!p.length) return "";
  const n = (v: number) => String(v).replace(".", ",");
  const list = p.slice(0, max).map((q, i) => `${i + 1}) ${q.view ? `${tr("pohled {0}", viewWord(q.view))} ` : ""}[${n(q.x)}; ${n(q.y)}] ${q.what}`).join(" · ");
  return tr("místa na listu „{0}“ (mm zleva; shora): {1}", p[0].sheet, list) + (p.length > max ? tr(" · a další {0}", p.length - max) : "") + tr(" – obrázek s kroužky: ukázat chybu");
}
