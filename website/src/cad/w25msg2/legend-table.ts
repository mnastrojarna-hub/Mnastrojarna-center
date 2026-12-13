/**
 * Vlna 25 kolo 10 (stopa msg2, cizí agent T04-3): tabulka „Kóty k potvrzení zákazníkem“ (R23), kterou na list vkládá sám
 * MNCAD, stála v patičce razítka. Dlouhý seznam se do patičky nevešel a na A0 přetekl přes rám (⚠ drawing.overlap text × rám)
 * – a agent ji neměl čím posunout. Teď je to samostatná tabulka s rámečkem:
 *
 *  - umístí se automaticky na volné místo (nad razítko a tabulky nad ním, vlevo od razítka, levý / pravý horní roh) mimo
 *    pohledy, tabulky, QR a centrovací značky rámu; řádky se zalomí na šířku tabulky (žádný text přes rám);
 *  - má id `r23` – posun: `výkres upravit r23 posun="dx dy"` (mm listu, y nahoru), uloží se do voleb listu;
 *  - posun mimo rám / přes jiný prvek se neprovede tiše: tabulka zůstane, kde je posunutá, a kontrola listu ohlásí překryv.
 */
import { tr } from "../i18n";
import { textWidth, wrapText } from "../title-block";
import { fitLegend } from "../w25drw/legend-fit"; // vlna 25 kolo 11 (drw): místo bez vytlačení kót

export type LRect = { x: number; y: number; w: number; h: number };
type PolyLike = { pts: [number, number][]; layer: "frame" | "title" | string; width?: number };
type TextLike = { x: number; y: number; s: string; size: number; bold?: boolean; layer?: "dim" | "text" };

/** id tabulky pro `výkres upravit` */
export const LEGEND_ID = "r23";
export const isLegendId = (s: string) => /^(r23|tabulka[-\s]?r23|k-potvrzeni)$/i.test(s.trim());

const SIZE = 2.5;
const PITCH = 3.6;
const PAD = 1.5;

/** řádky tabulky z textu legendy („? = … · Kóty k potvrzení zákazníkem (N): a · b“): nadpis, legenda, položky */
export function legendRows(lines: readonly string[]): { head: string; legend: string; items: string[] } {
  const s = lines.join(" · ");
  const i = s.indexOf(" · ");
  const legend = i > 0 ? s.slice(0, i) : "";
  const rest = i > 0 ? s.slice(i + 3) : s;
  const j = rest.indexOf("): ");
  if (j < 0) return { head: rest, legend, items: [] };
  return { head: rest.slice(0, j + 1), legend, items: rest.slice(j + 3).split(" · ").filter(Boolean) };
}

const hit = (a: LRect, b: LRect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * nakreslí tabulku a vrátí její obdélník; `title` = razítko, `frame` = vnitřek rámu, `busy` = obsazené obdélníky
 * (pohledy, tabulky, QR, centrovací značky), `shift` = ruční posun [dx, dy] (y nahoru) z voleb listu
 */
export function placeLegendTable(
  lines: readonly string[],
  o: { title: LRect; frame: LRect; busy: readonly LRect[]; shift?: readonly [number, number] | null; width?: number },
  polys: PolyLike[],
  texts: TextLike[],
): { rect: LRect; fits: boolean } {
  const { head, legend, items } = legendRows(lines);
  const full = Math.min(o.width ?? o.title.w, o.frame.w - 8);
  // vlna 25 kolo 11 (drw, Z1): šířka podle volného místa – plná, pak užší se zalomením (w25drw/legend-fit.ts)
  const layout = (w: number) => {
    const inner = w - 2 * PAD;
    const wrap = (s: string, bold = false): string[] => {
      if (textWidth(s, SIZE, bold) <= inner) return [s];
      for (let n = 2; n <= 12; n++) {
        const ls = wrapText(s, n, SIZE, bold);
        if (ls.every((l) => textWidth(l, SIZE, bold) <= inner)) return ls;
      }
      return wrapText(s, 12, SIZE, bold);
    };
    const headL = wrap(head, true);
    const body = [...(legend ? wrap(legend) : []), ...items.flatMap((x) => wrap(`• ${x}`))];
    return { headL, body, h: PAD + headL.length * PITCH + 1 + body.length * PITCH + PAD };
  };
  const { title: t, frame: f } = o;
  // nad razítkem a nad tabulkami ve sloupci razítka (nejnižší volné místo), vlevo od razítka nad spodním rámem, horní rohy
  const colTops = [t.y, ...o.busy.filter((b) => b.x < t.x + t.w && b.x + b.w > t.x && b.y < t.y).map((b) => b.y)].sort((a, b) => b - a);
  const cands = (w: number, h: number): LRect[] => [
    ...colTops.map((y) => ({ x: t.x + t.w - w, y: y - 2 - h, w, h })),
    { x: t.x - 3 - w, y: t.y + t.h - h, w, h },
    { x: f.x + 4, y: f.y + 4, w, h },
    { x: f.x + f.w - 4 - w, y: f.y + 4, w, h },
    { x: f.x + 4, y: f.y + f.h - 4 - h, w, h },
  ];
  const memo = new Map<number, ReturnType<typeof layout>>();
  const lay = (w: number) => memo.get(w) ?? (memo.set(w, layout(w)), memo.get(w)!);
  const inFrame = (r: LRect) => r.x >= f.x + 1e-6 && r.y >= f.y + 1e-6 && r.x + r.w <= f.x + f.w - 1e-6 && r.y + r.h <= f.y + f.h - 1e-6;
  const free = (r: LRect) => inFrame(r) && !hit(r, t) && !o.busy.some((b) => hit(r, b));
  const fit = fitLegend({ title: t, frame: f, busy: o.busy, full }, (w) => lay(w).h, cands);
  let r = fit.rect;
  let fits = fit.free;
  const w = r.w;
  const { headL, body, h } = lay(w);
  if (o.shift && (o.shift[0] || o.shift[1])) {
    r = { ...r, x: r.x + o.shift[0], y: r.y - o.shift[1] };
    fits = free(r);
  }
  polys.push(
    { layer: "frame", width: 0.5, pts: [[r.x, r.y], [r.x + w, r.y], [r.x + w, r.y + h], [r.x, r.y + h], [r.x, r.y]] },
    { layer: "title", pts: [[r.x, r.y + PAD + headL.length * PITCH + 0.5], [r.x + w, r.y + PAD + headL.length * PITCH + 0.5]] },
  );
  let y = r.y + PAD;
  for (const l of headL) texts.push({ x: r.x + PAD, y: (y += PITCH) - 0.9, s: l, size: SIZE, bold: true, layer: "text" });
  y += 1;
  for (const l of body) texts.push({ x: r.x + PAD, y: (y += PITCH) - 0.9, s: l, size: SIZE, layer: "text" });
  return { rect: r, fits };
}

/** text pro `výkres stav` / výpis: kde tabulka je (mm od levého dolního rohu listu, jako výkres stav) a jak ji posunout */
export function legendInfo(r: LRect, sheetH: number): string {
  return tr("Tabulka „Kóty k potvrzení zákazníkem“ (id {0}): x {1}…{2}, y {3}…{4} mm (od levého dolního rohu listu) – posun: výkres upravit {0} posun=\"dx dy\"", LEGEND_ID, Math.round(r.x), Math.round(r.x + r.w), Math.round(sheetH - r.y - r.h), Math.round(sheetH - r.y));
}
