/** Vlna 28 (RZ28-01, RZ28-02): úpravy vlastního razítka – stejné funkce volá editor v prohlížeči i textové příkazy. */
import { tr } from "../i18n";
import { layoutFromTemplate, type TitleTemplate } from "../title-block";
import { cellAt, cellName, colName, edgeParts, edgesOf, MAX_H, MAX_LINES, MAX_W, MIN_CELL, r2, spanC, spanR, sum, withEdges, type GridCell, type Side, type TitleLayout } from "./layout";

/** prázdné razítko: `cols` × `rows` stejných políček */
export function blankLayout(w = MAX_W, h = 38, cols = 4, rows = 3): TitleLayout {
  if (!(w >= MIN_CELL * cols && w <= MAX_W && h >= MIN_CELL * rows && h <= MAX_H && cols >= 1 && rows >= 1 && cols <= MAX_LINES && rows <= MAX_LINES)) fail(tr("razítko může mít nejvýš {0} × {1} mm a políčka aspoň {2} mm", MAX_W, MAX_H, MIN_CELL));
  const part = (total: number, n: number) => Array.from({ length: n }, (_, i) => r2(r2((total * (i + 1)) / n) - r2((total * i) / n)));
  return { cols: part(w, cols), rows: part(h, rows), cells: Array.from({ length: rows * cols }, (_, i) => ({ r: Math.floor(i / cols), c: i % cols })) };
}

/** vestavěná šablona jako výchozí bod úprav; hranice bližší než 3 mm se srovnají, ať v mřížce nejsou nitky */
export function startLayout(t: TitleTemplate): TitleLayout {
  let l = layoutFromTemplate(t);
  for (const axis of ["c", "r"] as const)
    for (let i = 0; i < (axis === "c" ? l.cols : l.rows).length; ) {
      const list = axis === "c" ? l.cols : l.rows;
      if (list[i] >= 3) i++;
      else {
        const [w, near] = [list[i], i > 0 ? i - 1 : 0];
        l = removeLine(l, axis, i);
        l = resizeLine(l, axis, near, (axis === "c" ? l.cols : l.rows)[near] + w);
      }
    }
  return l;
}

const fail = (s: string): never => {
  throw new Error(s);
};
const need = (l: TitleLayout, r: number, c: number): GridCell => cellAt(l, r, c) ?? fail(tr("políčko {0} v razítku není – razítko má sloupce A–{1} a řádky 1–{2}", cellName({ r, c }), colName(l.cols.length - 1), l.rows.length));

export function setCell(l: TitleLayout, r: number, c: number, patch: Partial<Omit<GridCell, "r" | "c" | "rs" | "cs">>): TitleLayout {
  const x = need(l, r, c);
  const next: Record<string, unknown> = { ...x, ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  return { ...l, cells: l.cells.map((q) => (q === x ? (next as GridCell) : q)) };
}

export function setSide(l: TitleLayout, r: number, c: number, sides: readonly Side[], width: number): TitleLayout {
  if (!(width >= 0 && width <= 2)) fail(tr("tloušťka rámečku je 0 až 2 mm (0 = bez čáry)"));
  const x = need(l, r, c);
  const e = { ...(l.e ?? {}) };
  for (const s of sides) for (const k of edgesOf(x, s)) e[k] = r2(width);
  return withEdges(l, e);
}

/** hrany po vložení dílce před pozici `at`; `n` = dosavadní počet, `split` = dílec vznikl rozpůlením předchozího */
function edgesInserted(e: Record<string, number> | undefined, axis: "c" | "r", at: number, n: number, split = false): Record<string, number> {
  const out: Record<string, number> = {};
  const from = at > 0 ? at - 1 : 0; // čáry nad a pod novým dílcem převezme od souseda
  for (const [k, w] of Object.entries(e ?? {})) {
    const [d, a, b] = edgeParts(k);
    if ((d === "v") === (axis === "c")) out[`${d}${a > at || (a === at && at > 0 && (split || at === n)) ? a + 1 : a},${b}`] = w;
    else {
      out[`${d}${a},${b >= at ? b + 1 : b}`] = w;
      if (b === from) out[`${d}${a},${at}`] = w;
    }
  }
  return out;
}
/** hrany po odebrání dílce `at`: ze dvou jeho hranic zůstane obrysová, jinak ta za ním */
function edgesRemoved(e: Record<string, number> | undefined, axis: "c" | "r", at: number): Record<string, number> {
  const out: Record<string, number> = {};
  const keep = at === 0 ? 0 : at + 1;
  for (const [k, w] of Object.entries(e ?? {})) {
    const [d, a, b] = edgeParts(k);
    if ((d === "v") === (axis === "c")) {
      if ((a === at || a === at + 1) && a !== keep) continue;
      out[`${d}${a === keep ? at : a > at ? a - 1 : a},${b}`] = w;
    } else if (b !== at) out[`${d}${a},${b > at ? b - 1 : b}`] = w;
  }
  return out;
}

/** vloží sloupec / řádek před pozici `at` (0 = na začátek, délka = na konec); místo si vezme z rozměru, který tu je */
export function insertLine(l: TitleLayout, axis: "c" | "r", at: number, size?: number): TitleLayout {
  const list = axis === "c" ? l.cols : l.rows;
  if (list.length >= MAX_LINES) fail(tr("razítko může mít nejvýš {0} sloupců a {0} řádků", MAX_LINES));
  const p = Math.max(0, Math.min(list.length, at));
  const next = [...list];
  const max = axis === "c" ? MAX_W : MAX_H;
  const free = max - sum(list);
  const want = size ?? (axis === "c" ? 20 : 10);
  if (want < MIN_CELL) fail(tr("nejmenší políčko je {0} mm", MIN_CELL));
  if (want <= free + 1e-6) next.splice(p, 0, r2(want));
  else {
    // razítko je na mez široké / vysoké: nový dílec si vezme místo od nejbližšího většího souseda
    const near = p > 0 ? p - 1 : 0;
    const w = Math.min(want, r2(next[near] / 2));
    if (w < MIN_CELL) fail(tr("na další sloupec nebo řádek není místo – nejdřív zvětšete sousední"));
    next[near] = r2(next[near] - w);
    next.splice(p, 0, w);
  }
  const at0 = axis === "c" ? "c" : "r";
  const span = axis === "c" ? "cs" : "rs";
  const cells: GridCell[] = l.cells.map((x) => {
    const a = x[at0];
    const s = axis === "c" ? spanC(x) : spanR(x);
    if (a >= p) return { ...x, [at0]: a + 1 };
    if (a + s > p) return { ...x, [span]: s + 1 };
    return x;
  });
  const other = axis === "c" ? l.rows.length : l.cols.length;
  const out: TitleLayout = { ...l, ...(axis === "c" ? { cols: next } : { rows: next }), cells };
  for (let i = 0; i < other; i++) {
    const [r, c] = axis === "c" ? [i, p] : [p, i];
    if (!cellAt(out, r, c)) out.cells.push({ r, c });
  }
  return withEdges(out, edgesInserted(l.e, axis, p, list.length));
}

export function removeLine(l: TitleLayout, axis: "c" | "r", at: number): TitleLayout {
  const list = axis === "c" ? l.cols : l.rows;
  if (at < 0 || at >= list.length) fail(axis === "c" ? tr("sloupec {0} v razítku není", colName(Math.max(0, at))) : tr("řádek {0} v razítku není", at + 1));
  if (list.length === 1) fail(tr("poslední sloupec ani řádek nejde odebrat"));
  const at0 = axis === "c" ? "c" : "r";
  const span = axis === "c" ? "cs" : "rs";
  const cells: GridCell[] = [];
  for (const x of l.cells) {
    const a = x[at0];
    const s = axis === "c" ? spanC(x) : spanR(x);
    if (at >= a && at < a + s) {
      if (s === 1) continue;
      const y: GridCell = { ...x, [span]: s - 1 };
      if (s === 2) delete y[span];
      cells.push(y);
    } else cells.push(a > at ? { ...x, [at0]: a - 1 } : x);
  }
  const next = list.filter((_, i) => i !== at);
  return withEdges({ ...l, ...(axis === "c" ? { cols: next } : { rows: next }), cells }, edgesRemoved(l.e, axis, at));
}

/** šířka sloupce / výška řádku [mm]; `take` = vyrovná to soused (celkový rozměr razítka se nezmění) */
export function resizeLine(l: TitleLayout, axis: "c" | "r", at: number, size: number, take = false): TitleLayout {
  const next = [...(axis === "c" ? l.cols : l.rows)];
  if (at < 0 || at >= next.length) fail(axis === "c" ? tr("sloupec {0} v razítku není", colName(Math.max(0, at))) : tr("řádek {0} v razítku není", at + 1));
  let s = r2(size);
  if (take && at + 1 < next.length) {
    const both = next[at] + next[at + 1];
    s = r2(Math.max(MIN_CELL, Math.min(both - MIN_CELL, s)));
    next[at + 1] = r2(both - s);
  }
  if (!(s >= MIN_CELL)) fail(tr("nejmenší políčko je {0} mm", MIN_CELL));
  next[at] = s;
  const max = axis === "c" ? MAX_W : MAX_H;
  if (sum(next) > max + 0.01) fail(axis === "c" ? tr("razítko by bylo široké {0} mm, nejvýš může mít {1} mm – tolik je mezi okraji listu A4 na výšku", r2(sum(next)), max) : tr("razítko by bylo vysoké {0} mm, nejvýš může mít {1} mm", r2(sum(next)), max));
  return { ...l, ...(axis === "c" ? { cols: next } : { rows: next }) };
}

export type Area = { r0: number; c0: number; r1: number; c1: number };
export const areaOf = (a: { r: number; c: number }, b: { r: number; c: number }): Area => ({ r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) });
/** oblast rozšířená tak, aby žádné políčko neprotínala napůl */
export function wholeArea(l: TitleLayout, a: Area): Area {
  let out = a;
  for (let again = true; again; ) {
    again = false;
    for (const x of l.cells) {
      const [r1, c1] = [x.r + spanR(x) - 1, x.c + spanC(x) - 1];
      if (x.r > out.r1 || r1 < out.r0 || x.c > out.c1 || c1 < out.c0) continue;
      const n = { r0: Math.min(out.r0, x.r), c0: Math.min(out.c0, x.c), r1: Math.max(out.r1, r1), c1: Math.max(out.c1, c1) };
      if (n.r0 !== out.r0 || n.c0 !== out.c0 || n.r1 !== out.r1 || n.c1 !== out.c1) {
        out = n;
        again = true;
      }
    }
  }
  return out;
}

/** sloučí oblast do jednoho políčka; obsah drží první vyplněné */
export function mergeCells(l: TitleLayout, area: Area): TitleLayout {
  const a = wholeArea(l, area);
  need(l, a.r0, a.c0);
  need(l, a.r1, a.c1);
  const inside = l.cells.filter((x) => x.r >= a.r0 && x.r <= a.r1 && x.c >= a.c0 && x.c <= a.c1);
  if (inside.length < 2) return l;
  const src = inside.find((x) => x.r === a.r0 && x.c === a.c0 && x.k) ?? inside.find((x) => x.k) ?? inside[0];
  const one: GridCell = { ...src, r: a.r0, c: a.c0 };
  delete one.rs;
  delete one.cs;
  if (a.r1 > a.r0) one.rs = a.r1 - a.r0 + 1;
  if (a.c1 > a.c0) one.cs = a.c1 - a.c0 + 1;
  const e = { ...(l.e ?? {}) };
  for (const k of Object.keys(e)) {
    const [d, i, j] = edgeParts(k);
    if (d === "v" ? i > a.c0 && i <= a.c1 && j >= a.r0 && j <= a.r1 : i > a.r0 && i <= a.r1 && j >= a.c0 && j <= a.c1) delete e[k];
  }
  const at = Math.min(...inside.map((x) => l.cells.indexOf(x)));
  const cells = l.cells.filter((x) => !inside.includes(x));
  cells.splice(at, 0, one);
  return withEdges({ ...l, cells }, e);
}

/** rozdělí sloučené políčko zpět na dílce; jednoduché políčko rozpůlí (`axis`: c = vedle sebe, r = nad sebe) */
export function splitCell(l: TitleLayout, r: number, c: number, axis: "c" | "r" = "c"): TitleLayout {
  const x = need(l, r, c);
  if (spanR(x) > 1 || spanC(x) > 1) {
    const { rs: _rs, cs: _cs, ...one } = x;
    const at = l.cells.indexOf(x);
    const parts: GridCell[] = [];
    for (let i = 0; i < spanR(x); i++) for (let j = 0; j < spanC(x); j++) parts.push(i || j ? { r: x.r + i, c: x.c + j } : one);
    return { ...l, cells: [...l.cells.slice(0, at), ...parts, ...l.cells.slice(at + 1)] };
  }
  const list = axis === "c" ? l.cols : l.rows;
  const i = axis === "c" ? x.c : x.r;
  const half = r2(list[i] / 2);
  if (half < MIN_CELL) fail(tr("políčko {0} je na rozdělení moc malé", cellName(x)));
  // nová hranice mřížky projde jen tímto políčkem, ostatní políčka téhož sloupce / řádku zůstanou celá
  const next = [...list];
  next.splice(i, 1, r2(list[i] - half), half);
  const at0 = axis === "c" ? "c" : "r";
  const span = axis === "c" ? "cs" : "rs";
  const cells = l.cells.flatMap((q): GridCell[] => {
    const a = q[at0];
    const s = axis === "c" ? spanC(q) : spanR(q);
    if (q === x) return [q, axis === "c" ? { r: x.r, c: x.c + 1 } : { r: x.r + 1, c: x.c }];
    if (a > i) return [{ ...q, [at0]: a + 1 }];
    if (a + s > i) return [{ ...q, [span]: s + 1 }];
    return [q];
  });
  return withEdges({ ...l, ...(axis === "c" ? { cols: next } : { rows: next }), cells }, edgesInserted(l.e, axis, i + 1, list.length, true));
}

