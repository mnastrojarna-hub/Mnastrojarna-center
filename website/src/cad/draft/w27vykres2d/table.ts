/** Tabulka ve výkresu (DD27-11): blok z čar a textů, buňky si nese v definici – jde znovu otevřít a upravit, v DXF / DWG je vidět všude. */
import { textWidth1, type KindCtx } from "../kinds";
import type { DraftBlock, DraftEntity, DraftModel, NewEntity, Vec2 } from "../model";

export type TableData = { rows: string[][]; h: number; /** první řádek je záhlaví */ head: boolean; /** druh tabulky programu (vlna 27): technické podmínky, kontrolní tabulka */ kind?: "conditions" | "inspection"; /** nadpis přes celou šířku */ caption?: string; /** nejvýš tolik výšek písma na šířku buňky, delší text se zalomí */ wrap?: number };
declare module "../model" {
  interface DraftBlock {
    /** zdroj tabulky (buňky) – program z něj tabulku překreslí po úpravě */
    table?: TableData;
  }
}
/** zápis tabulky textem: buňky „;“, řádky „|“, `\n` nebo nový řádek (i tabulátory z Excelu) */
export const parseTable = (s: string): string[][] => {
  const rows = s.replace(/\r/g, "").split(/\n|\\n|\\P|\|/).filter((r, i, a) => r.trim() || i < a.length - 1).map((r) => r.split(r.includes("\t") ? "\t" : ";").map((x) => x.trim()));
  const n = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(n - r.length).fill("")]);
};
export const tableText = (rows: string[][]) => rows.map((r) => r.map((c) => c.replace(/[;|"\n]/g, ",")).join(";")).join("|");

/**
 * Šířka textu buňky [násobek výšky písma]. Bez měření písma (CLI, engine) dává `textWidth1` průměr 0,62 na znak a záhlaví
 * „Naměřeno“ přesahovalo přes čáru – proto nejméně součet šířek po znacích písma Roboto.
 */
const cellW = (s: string, font: string): number => {
  let w = 0;
  for (const ch of s) w += /[il.,:;'|!()ıjtfr \-]/.test(ch) ? 0.48 : /[MWmw%Ø@—]/.test(ch) ? 1.2 : /[A-ZÀ-Ž]/.test(ch) ? 0.93 : 0.78;
  return Math.max(textWidth1(s, font), w);
};
/** zalomení textu buňky do šířky `w` [násobek výšky písma] po slovech */
function wrapCell(s: string, w: number, font: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of s.split(/\s+/).filter(Boolean)) {
    if (cur && cellW(`${cur} ${word}`, font) > w) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur || !out.length) out.push(cur);
  return out;
}
/** prvky tabulky: levý horní roh v počátku */
export function tableEntities(t: TableData, ctx: KindCtx): { ents: NewEntity[]; w: number; hgt: number } {
  const font = ctx.model.textStyles.find((x) => x.name === ctx.model.vars.textstyle)?.font ?? "Arial";
  const num = (s: string) => /^[-+±]?\d+([.,]\d+)?$/.test(s);
  const pad = t.h * 0.7;
  const rh = t.h * 2;
  const step = t.h * 1.5;
  const n = t.rows[0]?.length ?? 0;
  const cells = t.rows.map((r) => r.map((s) => (t.wrap ? wrapCell(s ?? "", t.wrap, font) : [s ?? ""])));
  const cw = Array.from({ length: n }, (_, i) => Math.max(t.h * 3, ...cells.map((r) => Math.max(0, ...(r[i] ?? [""]).map((x) => cellW(x, font))) * t.h + 2 * pad)));
  // nadpis širší než tabulka roztáhne poslední sloupec
  if (t.caption && n) cw[n - 1] += Math.max(0, cellW(t.caption, font) * t.h + 2 * pad - cw.reduce((a, w) => a + w, 0));
  const xs = cw.reduce((a, w) => [...a, a[a.length - 1] + w], [0]);
  const W = xs[n];
  const top = t.caption ? rh : 0;
  const ys = cells.reduce((a, r) => [...a, a[a.length - 1] + rh + (Math.max(1, ...r.map((c) => c.length)) - 1) * step], [top]);
  const H = ys[ys.length - 1];
  const ents: NewEntity[] = [];
  const line = (a: Vec2, b: Vec2, lw: number) => ents.push({ type: "line", a, b, layer: "0", lineweight: lw } as NewEntity);
  if (t.caption) {
    line([0, 0], [W, 0], 0.5);
    ents.push({ type: "text", p: [pad, -0.5 * rh], h: t.h, s: t.caption, layer: "0", halign: "left", valign: "middle" } as NewEntity);
  }
  ys.forEach((y, j) => line([0, -y], [W, -y], j === 0 || j === t.rows.length || (t.head && j === 1) ? 0.5 : 0.25));
  xs.forEach((x, i) => line([x, i === 0 || i === n ? 0 : -top], [x, -H], i === 0 || i === n ? 0.5 : 0.25));
  cells.forEach((r, j) =>
    r.forEach((ls, i) => {
      const hd = t.head && j === 0;
      const right = !hd && ls.length === 1 && num(ls[0]);
      const y0 = (ys[j] + ys[j + 1]) / 2 - ((ls.length - 1) * step) / 2;
      ls.forEach((s, q) => {
        if (s) ents.push({ type: "text", p: [hd ? (xs[i] + xs[i + 1]) / 2 : right ? xs[i + 1] - pad : xs[i] + pad, -(y0 + q * step)], h: t.h, s, layer: "0", halign: hd ? "center" : right ? "right" : "left", valign: "middle" } as NewEntity);
      });
    }),
  );
  return { ents, w: W, hgt: H };
}

/** blok tabulky (název TABULKA-1…, nebo stávající při úpravě) */
export function tableBlock(m: DraftModel, t: TableData, name?: string): DraftBlock {
  let nm = name;
  for (let i = 1; !nm; i++) if (!(m.blocks ?? []).some((b) => b.name.toLowerCase() === `tabulka-${i}`)) nm = `TABULKA-${i}`;
  const ents = tableEntities(t, { model: m }).ents.map((e, i) => ({ ...e, id: `t${i + 1}` }) as DraftEntity);
  return { name: nm, base: [0, 0], entities: ents, table: t };
}
/** buňky vložené tabulky podle id vložení */
export function tableOf(m: DraftModel, id: string): string[][] | null {
  const e = m.entities.find((x) => x.id === id);
  return e?.type === "insert" ? (m.blocks?.find((b) => b.name === e.block)?.table?.rows ?? null) : null;
}
