/**
 * Vlna 28 (RZ28-01): vlastní razítko firmy – mřížka políček v mm. Čistý model bez Reactu a bez jádra; úpravy jsou v
 * edit.ts (stejné volá editor i textové příkazy). Vykreslení má jediné místo, cad/title-block.ts `drawTitleBlock`.
 *
 * Políčko leží na řádku `r` a sloupci `c` (od 0) a smí zabrat víc řádků a sloupců. Rámečky patří hranám mřížky, ne políčkům
 * (dvě sousední políčka mají jednu společnou čáru): `v3,1` = svislá hrana před sloupcem 3 v řádku 1, `h2,0` = vodorovná
 * hrana nad řádkem 2 ve sloupci 0; hodnota je tloušťka v mm, 0 = bez čáry, chybí = obvyklá (obrys 0,7, uvnitř 0,25).
 */
import type { TitleLogo } from "../title-block";

export type TitleFont = "condensed" | "slab" | "mono";
export type TitleAlign = "center" | "right";
export type GridCell = {
  r: number;
  c: number;
  rs?: number;
  cs?: number;
  /** co políčko ukazuje: údaj razítka, `brand` (logo a firma), `projection`, `text`, `image`, `own` (vlastní údaj); chybí = prázdné */
  k?: string;
  /** volný text (`k = "text"`), nebo název vlastního údaje (`k = "own"`) */
  text?: string;
  /** popisek; chybí = obvyklý podle údaje, "" = bez popisku */
  label?: string;
  labelSize?: number;
  /** velikost písma hodnoty [mm] */
  size?: number;
  bold?: boolean;
  align?: TitleAlign;
  font?: TitleFont;
  /** barva písma a výplň políčka „#rrggbb“ */
  color?: string;
  bg?: string;
  img?: TitleLogo;
};
export type TitleLayout = { cols: number[]; rows: number[]; cells: GridCell[]; /** tloušťky hran */ e?: Record<string, number> };

/** ISO 7200: razítko je široké nejvýš 180 mm, tolik je mezi okraji A4 na výšku – stejné pak sedí na všech formátech */
export const MAX_W = 180;
export const MAX_H = 120;
/** nejužší dílec mřížky; vestavěná nástrojářská šablona má po převodu úzké dílce (kompaktní 0,5 mm) */
export const MIN_CELL = 0.5;
export const MAX_LINES = 40;
export const OUTER = 0.7;
export const INNER = 0.25;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const sum = (a: readonly number[]) => a.reduce((s, x) => s + x, 0);
export const spanR = (x: GridCell) => x.rs ?? 1;
export const spanC = (x: GridCell) => x.cs ?? 1;
export const layoutW = (l: TitleLayout) => r2(sum(l.cols));
export const layoutH = (l: TitleLayout) => r2(sum(l.rows));

/** adresa políčka jako v tabulkovém procesoru: B3 = druhý sloupec, třetí řádek */
export const colName = (c: number): string => (c < 26 ? String.fromCharCode(65 + c) : `A${String.fromCharCode(39 + c)}`);
export const cellName = (x: Pick<GridCell, "r" | "c">) => `${colName(x.c)}${x.r + 1}`;
export function parseCell(s: string): { r: number; c: number } | null {
  const m = /^(A?[A-Z])(\d{1,2})$/i.exec(s.trim());
  if (!m) return null;
  const w = m[1].toUpperCase();
  return { c: w.length === 1 ? w.charCodeAt(0) - 65 : 26 + w.charCodeAt(1) - 65, r: Number(m[2]) - 1 };
}

/** políčko, které leží na dané pozici mřížky */
export const cellAt = (l: TitleLayout, r: number, c: number): GridCell | undefined => l.cells.find((x) => r >= x.r && r < x.r + spanR(x) && c >= x.c && c < x.c + spanC(x));
export const boxOf = (l: TitleLayout, x: GridCell) => {
  const X = sum(l.cols.slice(0, x.c));
  const Y = sum(l.rows.slice(0, x.r));
  return { x: X, y: Y, w: sum(l.cols.slice(x.c, x.c + spanC(x))), h: sum(l.rows.slice(x.r, x.r + spanR(x))) };
};

/** hrany kolem políčka po jednotlivých dílcích mřížky */
export type Side = "l" | "t" | "r" | "b";
export const SIDES: Side[] = ["l", "t", "r", "b"];
export function edgesOf(x: GridCell, side: Side): string[] {
  const n = side === "l" || side === "r" ? spanR(x) : spanC(x);
  return Array.from({ length: n }, (_, i) => (side === "l" ? `v${x.c},${x.r + i}` : side === "r" ? `v${x.c + spanC(x)},${x.r + i}` : side === "t" ? `h${x.r},${x.c + i}` : `h${x.r + spanR(x)},${x.c + i}`));
}
export const edgeParts = (k: string): ["v" | "h", number, number] => {
  const [a, b] = k.slice(1).split(",").map(Number);
  return [k[0] as "v", a, b];
};
export function edgeWidth(l: TitleLayout, k: string): number {
  const w = l.e?.[k];
  if (w !== undefined) return w;
  const [d, a] = edgeParts(k);
  return a === 0 || a === (d === "v" ? l.cols.length : l.rows.length) ? OUTER : INNER;
}
/** tloušťka celé strany políčka; null = dílce se liší */
export function sideWidth(l: TitleLayout, x: GridCell, side: Side): number | null {
  const w = edgesOf(x, side).map((k) => edgeWidth(l, k));
  return w.every((q) => q === w[0]) ? w[0] : null;
}

export const withEdges = (l: TitleLayout, e: Record<string, number>): TitleLayout => {
  const { e: _old, ...rest } = l;
  return Object.keys(e).length ? { ...rest, e } : rest;
};

// ---------------------------------------------------------------- kontrola vstupu

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v: unknown, max = 200): string | undefined => (typeof v === "string" && v.length <= max ? v : undefined);

/** rozvržení z cizího zdroje (soubor, dokument): jen známá pole v platných mezích; null = není to razítko */
export function cleanLayout(v: unknown): TitleLayout | null {
  const o = v as Partial<TitleLayout> | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.cols) || !Array.isArray(o.rows) || !Array.isArray(o.cells)) return null;
  const [cols, rows] = [o.cols, o.rows];
  if (!cols.length || !rows.length || cols.length > MAX_LINES || rows.length > MAX_LINES) return null;
  if (![...cols, ...rows].every((x) => num(x, MIN_CELL - 0.01, MAX_W)) || sum(cols) > MAX_W + 0.05 || sum(rows) > MAX_H + 0.05) return null;
  const used = new Set<string>();
  const cells: GridCell[] = [];
  for (const q of o.cells as unknown[]) {
    const x = q as GridCell;
    if (!x || typeof x !== "object" || !num(x.r, 0, rows.length - 1) || !num(x.c, 0, cols.length - 1)) return null;
    const [rs, cs] = [x.rs ?? 1, x.cs ?? 1];
    if (![x.r, x.c, rs, cs].every(Number.isInteger) || rs < 1 || cs < 1 || x.r + rs > rows.length || x.c + cs > cols.length) return null;
    for (let i = 0; i < rs; i++)
      for (let j = 0; j < cs; j++) {
        const k = `${x.r + i},${x.c + j}`;
        if (used.has(k)) return null; // políčka se nesmějí překrývat
        used.add(k);
      }
    const c: GridCell = { r: x.r, c: x.c, ...(rs > 1 ? { rs } : {}), ...(cs > 1 ? { cs } : {}) };
    if (str(x.k, 30)) c.k = x.k;
    if (str(x.text, 500)) c.text = x.text;
    if (str(x.label) !== undefined) c.label = x.label;
    if (num(x.size, 1, 30)) c.size = x.size;
    if (num(x.labelSize, 1, 10)) c.labelSize = x.labelSize;
    if (x.bold === true) c.bold = true;
    if (x.align === "center" || x.align === "right") c.align = x.align;
    if (x.font === "condensed" || x.font === "slab" || x.font === "mono") c.font = x.font;
    if (typeof x.color === "string" && HEX.test(x.color)) c.color = x.color.toLowerCase();
    if (typeof x.bg === "string" && HEX.test(x.bg)) c.bg = x.bg.toLowerCase();
    const g = x.img;
    if (g && typeof g === "object" && typeof g.src === "string" && /^data:image\/(png|jpe?g);base64,/i.test(g.src) && num(g.w, 1, 20000) && num(g.h, 1, 20000)) c.img = { src: g.src, w: g.w, h: g.h, ...(str(g.name) ? { name: g.name } : {}), ...(typeof g.svg === "string" && /^data:image\/svg\+xml;base64,/i.test(g.svg) ? { svg: g.svg } : {}), ...(goodTrace(g.trace) ? { trace: g.trace } : {}) };
    cells.push(c);
  }
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < cols.length; c++) if (!used.has(`${r},${c}`)) cells.push({ r, c });
  const e: Record<string, number> = {};
  if (o.e && typeof o.e === "object") for (const [k, w] of Object.entries(o.e)) if (/^[vh]\d{1,2},\d{1,2}$/.test(k) && num(w, 0, 2)) e[k] = w;
  return withEdges({ cols: cols.map(r2), rows: rows.map(r2), cells }, e);
}
const goodTrace = (t: TitleLogo["trace"]): boolean => !!t && typeof t === "object" && num(t.cols, 1, 1000) && num(t.rows, 1, 1000) && typeof t.color === "string" && HEX.test(t.color) && Array.isArray(t.rects) && t.rects.length <= 40000 && t.rects.every((x) => num(x, 0, 1000));

const seen = new WeakMap<object, TitleLayout | null>();
/** rozvržení uložené v údajích listu (výsledek kontroly si pamatuje) */
export function layoutOf(meta: { layout?: unknown } | undefined): TitleLayout | null {
  const v = meta?.layout;
  if (!v || typeof v !== "object") return null;
  if (!seen.has(v)) seen.set(v, cleanLayout(v));
  return seen.get(v)!;
}

/** povinné údaje razítka podle ISO 7200 (vlastník, číslo, název, datum, kdo kreslil a schválil, list) */
const REQUIRED = ["brand", "number", "name", "date", "author", "approvedBy", "sheet"] as const;
/** bez těchto dílna výkres nepřečte */
const USEFUL = ["scale", "projection", "material", "revision"] as const;
/** údaje, které razítko nikde neukazuje; nic se nezakazuje, jen se to řekne */
export function missingData(l: TitleLayout): string[] {
  const has = new Set(l.cells.map((x) => x.k));
  if (has.has("company") || has.has("image") || has.has("text")) has.add("brand"); // vlastníka smí nést i obrázek nebo vlastní text
  return [...REQUIRED, ...USEFUL].filter((k) => !has.has(k));
}

/** názvy vlastních údajů razítka (vyplňují se u každého výkresu zvlášť) */
export const ownNames = (l: TitleLayout | null): string[] => [...new Set((l?.cells ?? []).filter((x) => x.k === "own" && x.text?.trim()).map((x) => x.text!.trim()))];
