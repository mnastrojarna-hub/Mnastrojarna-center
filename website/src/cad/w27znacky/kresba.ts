/**
 * Vlna 27 (VM27-06, VM27-07): kresba značek společná pro výkres z modelu i 2D výkres – čáry a texty v mm listu, y dolů.
 *  - rámeček teoretického rozměru (ISO 1101) a kontrolní rozměr v oválu
 *  - drsnost ISO 21920 / 1302: libovolně / s úběrem / bez úběru, způsob, směr stop, dokola
 *  - rámeček geometrické tolerance s Ø, Ⓜ Ⓛ Ⓔ Ⓕ Ⓟ a až třemi základnami („A|B|C“)
 *  - stav hrany ISO 13715
 */
import type { Vec2 } from "../types";

export type MLine = { pts: Vec2[]; fill?: true };
export type MText = { x: number; y: number; s: string; size: number; anchor?: "start" | "middle" | "end"; bold?: true; rotate?: number };
export type Marks = { lines: MLine[]; texts: MText[]; w: number };

const CW = 0.6;
const circle = (c: Vec2, r: number, n = 24, a0 = 0, a1 = 2 * Math.PI): Vec2[] => Array.from({ length: n + 1 }, (_, i) => [c[0] + r * Math.cos(a0 + ((a1 - a0) * i) / n), c[1] + r * Math.sin(a0 + ((a1 - a0) * i) / n)]);

/** úloha kóty: běžná, teoretický rozměr (v rámečku, bez tolerance), kontrolní rozměr (v oválu) */
export type DimRole = "basic" | "check";
/** rámeček / ovál kolem textu kóty (účaří v bodě x, y; otočení ve stupních po směru hodin) */
export function dimFrame(t: { x: number; y: number; size: number; anchor?: string; rotate?: number }, width: number, role: DimRole): Vec2[] {
  const x0 = (t.anchor === "middle" ? -width / 2 : t.anchor === "end" ? -width : 0) - 0.9;
  const x1 = x0 + width + 1.8;
  const y0 = -t.size * 0.95;
  const y1 = t.size * 0.24;
  const r = (y1 - y0) / 2;
  const m = (y0 + y1) / 2;
  const loc: Vec2[] = role === "basic" ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] : [[x0, y0], ...circle([x1, m], r, 10, -Math.PI / 2, Math.PI / 2), ...circle([x0, m], r, 10, Math.PI / 2, (3 * Math.PI) / 2)];
  const a = ((t.rotate ?? 0) * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return loc.map(([x, y]) => [t.x + x * c - y * s, t.y + x * s + y * c]);
}

export type RoughMat = "remove" | "none";
export const LAYS = ["=", "⊥", "X", "M", "C", "R", "P"] as const;
export type Lay = (typeof LAYS)[number];
export type RoughSym = { ra: string; /** s úběrem materiálu / bez úběru; bez hodnoty = libovolně */ mat?: RoughMat; lay?: Lay; proc?: string; /** všechny plochy kolem obrysu */ around?: boolean };
/** značka drsnosti s hrotem v bodě 0,0 (y dolů) */
export function roughMark(a: RoughSym): Marks {
  const lines: MLine[] = [{ pts: [[-2.9, -5], [0, 0], [5.8, -10]] }];
  const texts: MText[] = [{ x: 6.8, y: -5.8, s: a.ra, size: 3 }];
  const w = Math.max(12, (a.ra.length + 0.5) * 3 * CW, ((a.proc?.length ?? 0) + 0.5) * 3 * CW);
  lines.push({ pts: [[5.8, -10], [5.8 + w, -10]] });
  if (a.mat === "remove") lines.push({ pts: [[-2.9, -5], [2.9, -5]] });
  if (a.mat === "none") lines.push({ pts: circle([0, -3.25], 1.65) });
  if (a.proc) texts.push({ x: 6.8, y: -11, s: a.proc, size: 3 });
  if (a.around) lines.push({ pts: circle([5.8, -10], 1.2) });
  if (a.lay === "=") lines.push({ pts: [[3.6, -1.9], [6.2, -1.9]] }, { pts: [[3.6, -0.9], [6.2, -0.9]] });
  else if (a.lay === "⊥") lines.push({ pts: [[3.6, 0], [6.4, 0]] }, { pts: [[5, 0], [5, -2.8]] });
  else if (a.lay) texts.push({ x: 3.8, y: 0, s: a.lay, size: 3 });
  return { lines, texts, w: 5.8 + w + 2.9 };
}

/** písmena v kroužku: Ⓜ maximum materiálu, Ⓛ minimum, Ⓔ obalová plocha, Ⓕ volný stav, Ⓟ promítnuté pole, Ⓡ vzájemnost */
const RING: Record<string, string> = { "Ⓜ": "M", "Ⓛ": "L", "Ⓔ": "E", "Ⓕ": "F", "Ⓟ": "P", "Ⓡ": "R" };
/** „0,1(M)“ → „0,1Ⓜ“ */
export const ringText = (s: string): string => s.replace(/\(([MLEFPR])\)/gi, (_, c: string) => Object.keys(RING).find((k) => RING[k] === c.toUpperCase())!);
const H = 7;
const cellW = (s: string, min: number) => Math.max(min, [...s].reduce((n, c) => n + (RING[c] ? 4.6 : 3.5 * CW), 0) + 3);
/** základny rámečku: „A|B-C“ → buňky */
export const datumCells = (d: string | undefined): string[] => (d ? d.split("|").map((x) => x.trim()).filter(Boolean) : []);
type FrameRow = { symbol?: string; value: string; datum?: string };
export const gdtWidth = (value: string, datum?: string, rows: readonly FrameRow[] = []): number => {
  const all: FrameRow[] = [{ value, datum }, ...rows];
  return H + Math.max(...all.map((r) => cellW(r.value, 9))) + Math.max(...all.map((r) => datumCells(r.datum).reduce((n, d) => n + cellW(d, H), 0)));
};
/** výška rámečku tolerance [mm listu] */
export const gdtHeight = (rows?: readonly FrameRow[]): number => H * (1 + (rows?.length ?? 0));
/**
 * MO28: odkud vychází odkaz rámečku – střed bližšího konce; cíl nad / pod rámečkem = kolmo z jeho okraje, ať čára nevede přes
 * vlastní rámeček (dřív vždy z levého konce, i když cíl ležel vpravo). `at` = levý horní roh, y dolů [mm listu].
 */
export function gdtLeaderFrom(at: Vec2, tip: Vec2, w: number, h: number): Vec2 {
  if (tip[0] <= at[0]) return [at[0], at[1] + H / 2];
  if (tip[0] >= at[0] + w) return [at[0] + w, at[1] + H / 2];
  if (tip[1] > at[1] && tip[1] < at[1] + h) return [at[0], at[1] + H / 2];
  return [Math.min(at[0] + w - 1.5, Math.max(at[0] + 1.5, tip[0])), tip[1] <= at[1] ? at[1] : at[1] + h];
}
/** rámeček tolerance s levým horním rohem v 0,0; značku charakteristiky kreslí volající do středu první buňky (3,5; 3,5) */
/** rámeček tolerance; `rows` = další řádky, `syms` = středy polí charakteristiky (řádek bez vlastní značky sdílí pole s předchozím) */
export function gdtFrame(value: string, datum?: string, rows: readonly FrameRow[] = []): Marks & { syms: { row: number; y: number }[] } {
  const all: FrameRow[] = [{ value, datum }, ...rows];
  const syms: { row: number; y: number }[] = [];
  let y = 0;
  const lines: MLine[] = [];
  const texts: MText[] = [];
  let x = 0;
  const cell = (w: number, h = H) => lines.push({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] });
  const put = (s: string, w: number, bold?: true) => {
    cell(w);
    if (![...s].some((c) => RING[c])) texts.push({ x: x + w / 2, y: y + H / 2 + 1.25, s, size: 3.5, anchor: "middle", ...(bold ? { bold } : {}) });
    else {
      let at = x + 1.5;
      for (const part of s.split(/([ⓂⓁⒺⒻⓅⓇ])/)) {
        if (!part) continue;
        if (RING[part]) {
          lines.push({ pts: circle([at + 2.3, y + H / 2], 2) });
          texts.push({ x: at + 2.3, y: y + H / 2 + 0.95, s: RING[part], size: 2.6, anchor: "middle" });
          at += 4.6;
        } else {
          texts.push({ x: at, y: y + H / 2 + 1.25, s: part, size: 3.5, ...(bold ? { bold } : {}) });
          at += part.length * 3.5 * CW + (bold ? 0.5 : 0); // tučné písmeno základny je širší – kroužek Ⓜ se ho nesmí dotýkat
        }
      }
    }
    x += w;
  };
  const vw = Math.max(...all.map((r) => cellW(r.value, 9)));
  all.forEach((r, k) => {
    x = 0;
    y = k * H;
    if (!k || r.symbol) {
      let n = 1;
      while (all[k + n] && !all[k + n].symbol) n++;
      cell(H, n * H);
      syms.push({ row: k, y: y + (n * H) / 2 });
    }
    x = H;
    put(r.value, vw);
    for (const d of datumCells(r.datum)) put(d, cellW(d, H), true);
  });
  return { lines, texts, syms, w: gdtWidth(value, datum, rows) };
}

/** stav hrany ISO 13715: roh značky v 0,0; hodnota +0,3 = otřep / přechod, −0,3 = úběr, ±0,05 = ostrá */
export function edgeMark(value: string): Marks {
  const v = value.replace(/(^|\s)-(?=\d)/g, "$1−");
  return { lines: [{ pts: [[0, -7], [0, 0], [7, 0]] }], texts: [{ x: 1.2, y: -1.4, s: v, size: 3 }], w: Math.max(7, 1.2 + v.length * 3 * CW) };
}
/** hodnota stavu hrany: znaménko a číslo (případně dvě) */
export const EDGE_RE = /^(?:[+−-]?\d+(?:[.,]\d+)?|±\d+(?:[.,]\d+)?)(?:\s*\/?\s*[+−-]?\d+(?:[.,]\d+)?)?$/;
