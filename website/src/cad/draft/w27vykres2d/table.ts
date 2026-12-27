/** Tabulka ve výkresu (DD27-11): blok z čar a textů, buňky si nese v definici – jde znovu otevřít a upravit, v DXF / DWG je vidět všude. */
import { textWidth1, type KindCtx } from "../kinds";
import type { DraftBlock, DraftEntity, DraftModel, NewEntity, Vec2 } from "../model";

export type TableData = { rows: string[][]; h: number; /** první řádek je záhlaví */ head: boolean };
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

/** prvky tabulky: levý horní roh v počátku */
export function tableEntities(t: TableData, ctx: KindCtx): { ents: NewEntity[]; w: number; hgt: number } {
  const font = ctx.model.textStyles.find((x) => x.name === ctx.model.vars.textstyle)?.font ?? "Arial";
  const num = (s: string) => /^[-+±]?\d+([.,]\d+)?$/.test(s);
  const pad = t.h * 0.7;
  const rh = t.h * 2;
  const n = t.rows[0]?.length ?? 0;
  const cw = Array.from({ length: n }, (_, i) => Math.max(t.h * 3, ...t.rows.map((r) => textWidth1(r[i] ?? "", font) * t.h * 1.08 + 2 * pad)));
  const xs = cw.reduce((a, w) => [...a, a[a.length - 1] + w], [0]);
  const [W, H] = [xs[n], rh * t.rows.length];
  const ents: NewEntity[] = [];
  const line = (a: Vec2, b: Vec2, lw: number) => ents.push({ type: "line", a, b, layer: "0", lineweight: lw } as NewEntity);
  for (let j = 0; j <= t.rows.length; j++) line([0, -j * rh], [W, -j * rh], j === 0 || j === t.rows.length || (t.head && j === 1) ? 0.5 : 0.25);
  xs.forEach((x, i) => line([x, 0], [x, -H], i === 0 || i === n ? 0.5 : 0.25));
  t.rows.forEach((r, j) =>
    r.forEach((s, i) => {
      if (!s) return;
      const hd = t.head && j === 0;
      const right = !hd && num(s);
      ents.push({ type: "text", p: hd ? [(xs[i] + xs[i + 1]) / 2, -(j + 0.5) * rh] : [right ? xs[i + 1] - pad : xs[i] + pad, -(j + 0.5) * rh], h: t.h, s, layer: "0", halign: hd ? "center" : right ? "right" : "left", valign: "middle" } as NewEntity);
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
