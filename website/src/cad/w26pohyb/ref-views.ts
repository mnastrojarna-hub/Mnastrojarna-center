/**
 * Vlna 26, N21-01: měřítko jednotlivých pohledů předlohy bez entit kót (PDF). Řez a detail mívají vlastní měřítko („A (2:1)“,
 * „DETAIL B M 2:1“, „A-A (1:2)“); dřív se všechny pohledy stránky braly v měřítku listu, takže detail neodpovídal modelu
 * a jeho kóty se hlásily jako rozpor.
 */
import type { TextItem } from "../reference/geom";
import type { RefDim, RefSheet, RefView } from "../reference/types";
import { checkDimText } from "../draft/io/dimtext";

const SCALE = /(?:M\s*)?(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)/i;
/** popisek pohledu: „A-A“, „A (2:1)“, „ŘEZ A-A (1:2)“, „DETAIL B M 2:1“ */
export const VIEW_LABEL = /^([A-Z])\s*[-–—]\s*\1(?:\s*\(?\s*(?:M\s*)?\d+(?:[.,]\d+)?\s*:\s*\d+(?:[.,]\d+)?\s*\)?)?$|^(POHLED|ŘEZ|REZ|DETAIL|VIEW|SECTION|ANSICHT|SCHNITT|EINZELHEIT|PŮDORYS|NÁRYS|BOKORYS)(?![\p{L}])|^[A-Z]\s*\(\s*(?:M\s*)?\d+(?:[.,]\d+)?\s*:\s*\d+(?:[.,]\d+)?\s*\)$/iu;
const n = (s: string) => parseFloat(s.replace(",", "."));
const scaleIn = (s: string): number | undefined => {
  const m = SCALE.exec(s);
  return m && n(m[1]) > 0 && n(m[2]) > 0 ? n(m[1]) / n(m[2]) : undefined;
};
/** popisek bez měřítka, spojovník místo pomlčky („A–A (1:2)“ → „A-A“) */
export const labelName = (s: string) => s.replace(new RegExp(`\\(?\\s*${SCALE.source}\\s*\\)?`, "i"), "").replace(/[–—]/g, "-").replace(/\s+/g, "").trim();

const STD = [1, 2, 2.5, 3, 4, 5, 10, 15, 20, 25, 50, 100].flatMap((x) => [x, 1 / x]);
/** nejbližší běžné měřítko do 0,5 %, jinak undefined */
export const stdScale = (r: number) => STD.find((x) => Math.abs(r / x - 1) <= 0.005);

const recheck = (d: RefDim, k: number) => {
  if (d.raw === undefined || d.value === undefined || d.thread) return;
  const measured = Math.round((d.raw / k) * 1e6) / 1e6;
  const check = checkDimText({ text: d.dia && d.kind === "diameter" ? `Ø${d.value}` : d.text, value: d.value, decimals: d.decimals }, measured);
  if (d.uncertain && check === "mismatch") return;
  delete d.uncertain;
  d.measured = measured;
  d.check = check;
};

/**
 * Vlastní měřítko pohledů stránky: z popisku pohledu (nebo textu měřítka hned u něj), jinak ze shody kót pohledu (aspoň dvě
 * a většina) na běžném měřítku. Kóty takového pohledu se přepočítají. `labels` = popisky s polohou.
 */
export function ownViewScales(views: RefView[], dims: RefDim[], sheets: readonly RefSheet[], texts: readonly TextItem[], labels: { sheet: number; text: string; at: [number, number]; view?: string }[]): void {
  for (const v of views) {
    const s = sheets.find((x) => x.n === v.sheet);
    const u = s?.unitPerMm ?? 1;
    const base = s?.scaleValue;
    const lab = labels.find((l) => l.view === v.id);
    let own = lab ? scaleIn(lab.text) : undefined;
    if (own === undefined && lab) {
      // měřítko pod popiskem nebo vedle něj (ne razítko listu)
      const t = texts.find((x) => /^\(?\s*(?:M\s*)?\d+(?:[.,]\d+)?\s*:\s*\d+(?:[.,]\d+)?\s*\)?$/i.test(x.s.trim()) && Math.hypot(x.p[0] - lab.at[0], x.p[1] - lab.at[1]) <= 15 * u && x.p[0] - lab.at[0] > -10 * u);
      if (t) own = scaleIn(t.s);
    }
    const mine = dims.filter((d) => d.view === v.id && d.value && d.raw && !d.thread && d.kind !== "angular" && d.kind !== "angular3");
    if (own === undefined) {
      const rs = mine.map((d) => d.raw! / d.value! / u);
      const at = (k: number) => rs.filter((r) => Math.abs(r / k - 1) <= 0.01).length;
      if (base !== undefined && rs.length >= 2 && at(base) < rs.length / 2) {
        const best = [...new Set(rs.map((r) => stdScale(r)).filter((x): x is number => x !== undefined))].map((k) => ({ k, c: at(k) })).sort((a, b) => b.c - a.c)[0];
        if (best && best.c >= 2 && best.c > rs.length / 2) own = best.k;
      }
    }
    if (own === undefined || (base !== undefined && Math.abs(own / base - 1) < 1e-6)) continue;
    v.geomScale = Math.round(own * u * 1e6) / 1e6;
    v.scaleFrom = "view";
    for (const d of mine) recheck(d, own * u);
  }
}
