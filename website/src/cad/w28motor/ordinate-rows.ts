/**
 * MO28-29: dlouhý rotační díl s desítkami osazení a drážek (buben kompresoru, hřídel) – délkové kóty od čela by zabraly desítky
 * řad nad sebou a vynášecí čáry by překryly celý list. Od `MANY` délkových kót v jednom pohledu se proto píšou souřadnicově
 * (ISO 129-1): od společné základny „0“ jedna řada hodnot nad pohledem (vnější obrys) a jedna pod ním (vnitřní obrys).
 * Celkový rozměr a kóty s tolerancí nebo ruční polohou zůstávají běžnými kótami.
 */
import type { DrawingAnnotation, Vec2 } from "../types";
import { dimLabel, type DrawingResult, type PlacedView } from "../drawing";
import { uid } from "../types";
import { dimTolOf, isAuxDim } from "../dim-tol";

import { ORD_PITCH, spreadOrdinates } from "../drawing-ordinate";

type Dim = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal"; a: Vec2; b: Vec2; offset: number; jog?: number; ord?: boolean };
/** od kolika délkových kót v pohledu se přechází na souřadnicové */
export const MANY = 30;
/** vzdálenost řady hodnot od obrysu pohledu a celkové kóty za ní [mm listu] */
const ROW = 14;
const BEYOND = 20;
const near = (p: number, q: number) => Math.abs(p - q) < 2e-3;

const isRow = (a: DrawingAnnotation, view: string): a is Dim => a.type === "dim" && a.view === view && a.kind === "horizontal" && !(a as Dim).ord && !a.prefix;
/** kóta, kterou smí program přepsat */
const own = (a: Dim) => a.placed !== "user" && (!!a.auto || !!a.filled) && !a.text && !dimTolOf(a);

/** bod téhož místa dílu na druhé straně osy (řez rotačního dílu je souměrný), když tam hrana opravdu končí */
function mirrored(v: PlacedView, p: Vec2, axis: number): Vec2 {
  const q: Vec2 = [p[0], 2 * axis - p[1]];
  return (v.ents ?? []).some((e) => e.t !== "arc" && [e.a, e.b].some((r) => near(r[0], q[0]) && near(r[1], q[1]))) ? q : p;
}

export type OrdinateRows = { anns: DrawingAnnotation[]; /** klíče Chytrých kót, které souřadnice nahradily */ off: string[] };
/** délkové kóty přeplněného pohledu souřadnicově; null = není co převádět; `dia` = kam průměry (nad pohled, po stranách, beze změny) */
export function ordinateRows(res: Pick<DrawingResult, "views">, anns: readonly DrawingAnnotation[], dia: "top" | "side" | "keep" = "top"): OrdinateRows | null {
  let out: DrawingAnnotation[] = [...anns];
  const off: string[] = [];
  for (const v of res.views) {
    if (v.brk || !(v.s > 0)) continue;
    const rows = out.filter((a): a is Dim => isRow(a, v.key));
    if (rows.filter(own).length < MANY || out.some((a) => a.type === "dim" && a.view === v.key && (a as Dim).ord)) continue;
    // základna = levé čelo, od kterého kóty vedou
    const x0 = Math.min(...rows.flatMap((a) => [a.a[0], a.b[0]]));
    const x1 = Math.max(...rows.flatMap((a) => [a.a[0], a.b[0]]));
    const mine = rows.filter((a) => own(a) && !(near(Math.min(a.a[0], a.b[0]), x0) && near(Math.max(a.a[0], a.b[0]), x1)));
    if (mine.length < MANY) continue;
    const axis = v.y0 + v.h / 2;
    const pts: Vec2[] = [];
    for (const p of [...rows.flatMap((a) => [a.a, a.b])].sort((p, q) => Math.abs(q[1] - axis) - Math.abs(p[1] - axis))) if (!pts.some((q) => near(q[0], p[0]))) pts.push(p);
    const base = pts.find((p) => near(p[0], x0))!;
    // celkový rozměr zůstává běžnou kótou – jeho konec se v řadě neopakuje
    const whole = rows.some((a) => !mine.includes(a) && near(Math.max(a.a[0], a.b[0]), x1) && near(Math.min(a.a[0], a.b[0]), x0));
    const rest = pts.filter((p) => p !== base && !(whole && near(p[0], x1)));
    // na řadu se vejde jen tolik hodnot, kolik jich unese délka pohledu (s malým přesahem)
    const cap = Math.floor((v.w * v.s + 120) / ORD_PITCH);
    // příliš malé měřítko: hodnoty by se rozjely daleko za díl a odkazy by nešly sledovat – takový list je přeplněný, ne hotový
    if (rest.length * ORD_PITCH > 1.6 * v.w * v.s) continue;
    // vnější body nahoru, vnitřní dolů; přetečení na druhou stranu
    // nahoře stojí průměry, délky tedy dolů; teprve co se dolů nevejde, jde nahoru
    const nTop = Math.max(0, rest.length - cap);
    const made: Dim[] = [];
    for (const [side, list] of [["t", rest.slice(0, nTop)], ["b", rest.slice(nTop)]] as const) {
      if (!list.length) continue;
      const all = [base, ...list].map((p) => {
        const q = mirrored(v, p, axis);
        const up = p[1] < q[1] ? p : q;
        const dn = up === p ? q : p;
        return side === "t" ? up : dn;
      });
      const jogs = spreadOrdinates(all.map((p) => v.px + (p[0] - v.x0) * v.s));
      const rowY = side === "t" ? v.py - ROW : v.py + v.h * v.s + ROW;
      const O = all[0];
      all.forEach((p, i) => {
        const jog = Math.round(jogs[i] * 100) / 100;
        made.push({ id: uid(), view: v.key, type: "dim", kind: "horizontal", a: O, b: p, offset: Math.round((rowY - (v.py + (O[1] - v.y0) * v.s)) * 100) / 100, ord: true, filled: true, ...(Math.abs(jog) >= 0.05 ? { jog } : {}) } as unknown as Dim);
      });
    }
    const drop = new Set(mine.map((a) => a.id));
    for (const a of mine) if (a.auto) off.push(a.auto);
    // celkový rozměr a ponechané kóty až za řadu hodnot
    let k = 0;
    out = out.filter((a) => !drop.has(a.id)).map((a) => {
      if (!isRow(a, v.key) || !own(a)) return a;
      const y = v.py + v.h * v.s + ROW + BEYOND + 7 * k++;
      return { ...a, offset: Math.round((y - (v.py + (a.a[1] - v.y0) * v.s)) * 100) / 100, jog: undefined };
    });
    out.push(...made);
    if (dia !== "keep") out = diameterRows(v, out, off, dia === "top" && !nTop);
  }
  return out.length === anns.length && !off.length && out.every((a, i) => a === anns[i]) ? null : { anns: out, off };
}

/** hodnota kóty Ø podélného řezu: svislá kóta s Ø souměrná k ose, nebo jednořádkový popis „Ø…“ */
function diaOf(a: DrawingAnnotation, axis: number): number | null {
  if (a.placed === "user" || (!a.auto && !a.filled)) return null;
  if (a.type === "dim" && a.kind === "vertical" && a.prefix === "Ø" && !a.text && !a.suffix && !dimTolOf(a) && Math.abs((a.a[1] + a.b[1]) / 2 - axis) < 2e-3) return Math.abs(a.a[1] - a.b[1]);
  if (a.type === "callout" && a.lines.length === 1 && !a.tol && /^Ø\d+(?:[.,]\d+)?$/.test(a.lines[0])) return Number(a.lines[0].slice(1).replace(",", "."));
  return null;
}

/**
 * Průměry přeplněného řezu: vnější válce popisem s odkazem v jedné řadě nad pohledem (v pořadí podél osy, odkazy se nekříží),
 * ostatní vnořenými řadami po stranách – menší průměr blíž k dílu (ISO 129-1).
 */
function diameterRows(v: PlacedView, anns: DrawingAnnotation[], off: string[], above: boolean): DrawingAnnotation[] {
  const axis = v.y0 + v.h / 2;
  const list = anns.flatMap((a) => {
    const d = a.view === v.key ? diaOf(a, axis) : null;
    return d ? [{ a, r: d / 2 }] : [];
  });
  if (list.length < 12) return anns;
  const segs = (v.ents ?? []).flatMap((e) => (e.t !== "arc" && !e.hidden && e.a[1] <= axis + 1e-6 && e.b[1] <= axis + 1e-6 ? [{ x0: Math.min(e.a[0], e.b[0]), x1: Math.max(e.a[0], e.b[0]), a: e.a, b: e.b }] : []));
  /** poloměr vnějšího obrysu v místě x */
  const outer = (x: number) => Math.max(0, ...segs.flatMap((s) => (s.x1 - s.x0 > 1e-6 && x >= s.x0 && x <= s.x1 ? [axis - (s.a[1] + ((s.b[1] - s.a[1]) * (x - s.a[0])) / (s.b[0] - s.a[0]))] : [])));
  const W = 15;
  const tops: { a: DrawingAnnotation; r: number; x: number }[] = [];
  const side: { a: DrawingAnnotation; r: number }[] = [];
  for (const it of list) {
    const on = segs.filter((s) => near(axis - s.a[1], it.r) && near(axis - s.b[1], it.r) && s.x1 - s.x0 > 1e-3).sort((p, q) => q.x1 - q.x0 - (p.x1 - p.x0));
    const best = on.map((s) => (s.x0 + s.x1) / 2).find((x) => Math.abs(outer(x) - it.r) < 5e-3);
    if (above && best !== undefined) tops.push({ ...it, x: best });
    else if (it.a.type === "dim") side.push(it);
  }
  const X = (x: number) => v.px + (x - v.x0) * v.s;
  const back = (q: Vec2): Vec2 => [v.x0 + (q[0] - v.px) / v.s, v.y0 + (q[1] - v.py) / v.s];
  const repl = new Map<string, DrawingAnnotation>();
  tops.sort((p, q) => p.x - q.x);
  const jogs = spreadOrdinates(tops.map((t) => X(t.x)), W);
  tops.forEach((t, i) => {
    if (t.a.auto) off.push(t.a.auto);
    const line = t.a.type === "callout" ? t.a.lines[0] : dimLabel({ kind: "vertical", prefix: "Ø" }, 2 * t.r);
    // hodnota začíná u kolena odkazu – koleno o kousek vlevo, aby text stál nad svým místem
    repl.set(t.a.id, { id: t.a.id, view: v.key, type: "callout", tip: [t.x, axis - t.r], at: back([X(t.x) + jogs[i] + 1, v.py - ROW]), lines: [line], filled: true } as unknown as DrawingAnnotation);
  });
  side.sort((p, q) => p.r - q.r);
  const n = { l: 0, r: 0 };
  const mid = v.x0 + v.w / 2;
  for (const it of side) {
    const a = it.a as Extract<DrawingAnnotation, { type: "dim" }> & { a: Vec2; b: Vec2; offset: number };
    let k: "l" | "r" = a.a[0] < mid ? "l" : "r";
    if (n[k] > n[k === "l" ? "r" : "l"] + 3) k = k === "l" ? "r" : "l";
    const x = k === "l" ? v.px - 9 - 7 * n.l++ : v.px + v.w * v.s + 9 + 7 * n.r++;
    repl.set(a.id, { ...a, offset: Math.round((x - X(a.a[0])) * 100) / 100, jog: undefined } as DrawingAnnotation);
  }
  return anns.map((a) => repl.get(a.id) ?? a);
}

/** vygenerované délkové kóty, jejichž rozměr od společné základny už nese souřadnicová řada (po přegenerování by se zdvojily) */
export function dropOrdinateDupes(gen: DrawingAnnotation[], user: readonly DrawingAnnotation[]): DrawingAnnotation[] {
  const ords = user.filter((a): a is Dim => a.type === "dim" && a.kind === "horizontal" && !!(a as Dim).ord);
  if (ords.length < 3) return gen;
  return gen.filter((g) => {
    // kóta v závorce uzavírá řetězec kót – vedle souřadnic jen překáží
    if (g.type === "dim" && g.kind === "horizontal" && isAuxDim(g) && ords.some((o) => o.view === g.view)) return false;
    if (!isRow(g, g.view) || dimTolOf(g)) return true;
    const [lo, hi] = [Math.min(g.a[0], g.b[0]), Math.max(g.a[0], g.b[0])];
    return !ords.some((o) => o.view === g.view && near(o.a[0], lo) && near(o.b[0], hi));
  });
}
