/** Stavba listů A4 pro dílnu (legenda BD28-09, měřicí protokol BD28-10): hlavička, text, čára, obrázek a pokračování na další straně. */
import type { DrawingResult } from "../drawing";
import { hexToRgb } from "../soft-render";
import { textWidth } from "../title-block";
import { encodePng } from "../title-logo";
import { tr } from "../i18n";

export type Page = Pick<DrawingResult, "sheet" | "polys" | "texts">;
export const W = 210;
export const H = 297;
export const M = 12;

export const png = async (w: number, h: number, rgba: Uint8Array) => {
  const b = await encodePng({ w, h, rgba });
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(s)}`;
};

/** text zkrácený na šířku (výpustka místo přetečení do dalšího sloupce) */
export function fit(s: string, size: number, w: number, bold = false): string {
  if (textWidth(s, size, bold) <= w) return s;
  let k = s.length;
  while (k > 1 && textWidth(`${s.slice(0, k)}…`, size, bold) > w) k--;
  return `${s.slice(0, k)}…`;
}

/** nový list s hlavičkou; `y` = volné místo na poslední straně, `foot` = místo pro razítko dole na první straně [mm] */
export function pageKit(name: string, kind: string, foot = 0) {
  const pages: Page[] = [];
  const k = { y: 0 };
  const cur = () => pages[pages.length - 1];
  const text = (s: string, x: number, yy: number, size = 3, o: { bold?: boolean; anchor?: "middle" | "end" } = {}) => cur().texts.push({ s, x, y: yy, size, ...o });
  const line = (a: [number, number], b: [number, number], width = 0.2) => cur().polys.push({ pts: [a, b], layer: "frame", width });
  const image = (src: string, x: number, yy: number, w: number, h: number) => cur().polys.push({ pts: [[x, yy], [x + w, yy], [x + w, yy + h], [x, yy + h], [x, yy]], layer: "frame", img: { x, y: yy, w, h, src } });
  const box = (x: number, yy: number, w: number, h: number, width = 0.15) => cur().polys.push({ pts: [[x, yy], [x + w, yy], [x + w, yy + h], [x, yy + h], [x, yy]], layer: "frame", width });
  const start = () => {
    pages.push({ sheet: { w: W, h: H } as Page["sheet"], polys: [], texts: [] });
    text(fit(name, 6, W - 2 * M - 70, true), M, 18, 6, { bold: true });
    text(kind, W - M, 15, 3.2, { anchor: "end" });
    text(tr("strana {0}", pages.length), W - M, 19.5, 2.8, { anchor: "end" });
    line([M, 22], [W - M, 22], 0.5);
    k.y = 28;
  };
  const need = (h: number) => {
    if (k.y + h > H - 20 - (pages.length === 1 ? foot : 0)) start();
  };
  const swatches = new Map<string, string>();
  const swatch = async (c: string) => {
    const k = c.toLowerCase();
    if (!swatches.has(k)) swatches.set(k, await png(1, 1, new Uint8Array([...hexToRgb(c), 255])));
    return swatches.get(k)!;
  };
  const head = (s: string) => {
    need(16);
    text(s, M, k.y + 3, 3.6, { bold: true });
    k.y += 6;
  };

  start();
  return Object.assign(k, { pages, cur, text, line, image, box, need, swatch, head });
}
