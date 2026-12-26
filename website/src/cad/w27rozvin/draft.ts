/**
 * Vlna 27 (RZ27-06) – rozvin jako 2D výkres: vrstvy OBRYS (stříhat), STACENI a OHYBY (čáry s čísly), SEV (čára pod přídavkem),
 * TEXT, KOTY. Z téhož modelu vzniká DXF, SVG, PDF 1:1 po listech i záložka 2D výkresu – zapisovače jsou stávající (cad/draft).
 */
import { tr } from "../i18n";
import type { Vec2 } from "../types";
import type { DraftEntity, DraftLayer, DraftModel, NewEntity } from "../draft/model";
import { newDraftModel } from "../draft/doc";
import "../draft/annot"; // druhy kót a textů pro tisk a zapisovače
import { plotModel, type PlotPage } from "../draft/layout/plot";
import { parseSheet } from "../draft/layout/sheets";
import { box2, curvePoints, type Curve } from "./geom";
import type { BendLine, Development } from "./develop";
import { fmt, shapeLabel } from "./spec";

export type PatternPart = { name: string; count: number; cut: Curve; holes: Curve[]; seams: Curve[]; lines: BendLine[]; info: string[] };
/** rozvin připravený k tisku a exportu (tvar z parametrů i rozvinutá plocha modelu) */
export type Pattern = { title: string; sub: string[]; parts: PatternPart[]; t: number };

export const LAYERS: [string, number, string, number][] = [
  ["OBRYS", 7, "Continuous", 0.35],
  ["STACENI", 5, "DASHED", 0.18],
  ["OHYBY", 1, "CENTER", 0.25],
  ["SEV", 3, "DASHED", 0.25],
  ["TEXT", 8, "Continuous", 0.18],
  ["KOTY", 8, "Continuous", 0.18],
];

export const accuracyText = (exact: boolean, dev: number, spin = false): string =>
  exact ? tr("Rozvin je přesný (plocha se stočí bez natažení)") : spin ? tr("Rozvin je přibližný: velikost přístřihu podle stejné plochy") : tr("Rozvin je přibližný: složený tvar se od zadaného liší nejvýš o {0} mm", fmt(dev, dev < 0.1 ? 3 : 2));

export function patternOf(dv: Development, name?: string): Pattern {
  const spin = dv.parts.some((p) => p.piece.kind === "disc");
  return {
    title: name || shapeLabel(dv.c.shape),
    t: dv.c.p.t,
    sub: [tr("plech {0} mm, K = {1}", fmt(dv.c.p.t), fmt(dv.c.p.k)), accuracyText(dv.exact, dv.dev, spin)],
    parts: dv.parts.map((p) => ({ name: p.name, count: p.count, cut: p.cut, holes: p.holes, seams: p.seams, lines: p.lines, info: [tr("přístřih {0} × {1} mm", fmt(p.w, 1), fmt(p.h, 1)), ...p.piece.info] })),
  };
}

const move = (c: Curve, d: Vec2): Curve => ({ pts: c.pts.map((p): Vec2 => [p[0] + d[0], p[1] + d[1]]), bulges: c.bulges });
const partBox = (p: PatternPart) => box2(curvePoints(p.cut, 0.05));

export type Placed = { part: PatternPart; at: Vec2; box: [Vec2, Vec2] };
export type PatternModel = { model: DraftModel; placed: Placed[]; size: number };

/** výkres rozvinu: díly vedle sebe, popisy, kóty */
export function patternModel(pt: Pattern, o: { dims?: boolean; texts?: boolean; width?: number; /** větší políčko dílu (mřížka listů v přehledu) */ cells?: [Vec2, Vec2][] } = {}): PatternModel {
  const m = newDraftModel();
  m.layers = [...m.layers, ...LAYERS.map(([name, color, linetype, lineweight]): DraftLayer => ({ name, color, linetype, lineweight, on: true, frozen: false, locked: false, plot: true }))];
  const ents: DraftEntity[] = [];
  const add = (e: NewEntity) => ents.push({ ...e, id: `e${++m.seq}` } as DraftEntity);
  const real = pt.parts.map(partBox);
  const boxes = o.cells ?? real;
  const big = Math.max(...real.map(([a, b]) => Math.max(b[0] - a[0], b[1] - a[1])));
  const h = Math.min(14, Math.max(2.5, big / 75));
  m.vars = { ...m.vars, textsize: h, ltscale: Math.max(0.3, h / 6) } as DraftModel["vars"];
  const wrap = o.width ?? Math.max(2.2 * big, ...boxes.map(([a, b]) => b[0] - a[0]));
  const placed: Placed[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  pt.parts.forEach((part, i) => {
    const [lo, hi] = boxes[i];
    const w = hi[0] - lo[0];
    const hh = hi[1] - lo[1];
    const txt = o.texts === false ? [] : [`${part.name}${part.count > 1 ? ` – ${tr("{0} kusů", part.count)}` : ""}`, ...part.info];
    const tw = Math.max(0, ...txt.map((s) => s.length * h * 0.62));
    const cell = Math.max(w + (o.dims === false ? 0 : 7 * h), Math.min(tw, 1.5 * w + 30 * h));
    const need = hh + (txt.length * 1.7 + 6) * h;
    if (x > 0 && x + cell > wrap) {
      x = 0;
      y -= row + 4 * h;
      row = 0;
    }
    // y = horní okraj řady; popis je pod dílem
    const at: Vec2 = [x - lo[0], y - hh - lo[1]];
    const box: [Vec2, Vec2] = [[x, y - hh], [x + w, y]];
    placed.push({ part, at, box });
    const pl = (c: Curve, layer: string, closed: boolean) => {
      const q = move(c, at);
      const pts = closed ? q.pts.slice(0, -1) : q.pts;
      add({ type: "polyline", pts, bulges: [...q.bulges, ...(closed ? [] : [0])], closed, layer });
    };
    pl(part.cut, "OBRYS", true);
    for (const c of part.holes) pl(c, "OBRYS", true);
    for (const c of part.seams) pl(c, "SEV", false);
    // číslo čáry na tom konci, kde jsou čáry dál od sebe (u rohu se sbíhají), sousední čísla střídavě (poslední vždy, píše se proti předposlednímu)
    const gap = (k: number, s: "a" | "b") => Math.min(...[k - 1, k + 1].filter((j) => part.lines[j]).map((j) => Math.hypot(part.lines[j][s][0] - part.lines[k][s][0], part.lines[j][s][1] - part.lines[k][s][1])), 1e9);
    part.lines.forEach((l, li) => {
      const a: Vec2 = [l.a[0] + at[0], l.a[1] + at[1]];
      const b: Vec2 = [l.b[0] + at[0], l.b[1] + at[1]];
      add({ type: "line", a, b, layer: l.kind === "bend" ? "OHYBY" : "STACENI" });
      if (o.texts !== false) {
        const [ga, gb] = [gap(li, "a"), gap(li, "b")];
        const [from, to, g] = gb > 1.3 * ga ? [b, a, gb] : [a, b, ga];
        const th = Math.min(h, Math.max(1.5, l.len / 8));
        const u = Math.min(0.45 * l.len, ((g < 1.8 * th && li % 2) || (g < 4 * th && li > 0 && l.kind !== "bend" && li === part.lines.length - 1) ? 3.6 : 1.8) * th) / (l.len || 1);
        const q: Vec2 = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
        // číslo vedle čáry (k sousední čáře, u okraje dovnitř), ať ho čára nepřeškrtne
        const side = part.lines[li + 1] ?? part.lines[li - 1];
        if (side) {
          const m: Vec2 = [(side.a[0] + side.b[0] - l.a[0] - l.b[0]) / 2, (side.a[1] + side.b[1] - l.a[1] - l.b[1]) / 2];
          const e: Vec2 = [-(b[1] - a[1]) / (l.len || 1), (b[0] - a[0]) / (l.len || 1)];
          // poslední ohyb má vedle sebe rovnou plochu → číslo ven; poslední čára stáčení leží na okraji → dovnitř
          const s = (Math.sign(m[0] * e[0] + m[1] * e[1]) || 1) * (l.kind === "bend" && li > 0 && !part.lines[li + 1] ? -1 : 1);
          const w = Math.min(g / 2, th * (0.25 + 0.32 * String(l.n).length * Math.abs(e[0]) + 0.5 * Math.abs(e[1])));
          (q[0] += s * w * e[0]), (q[1] += s * w * e[1]);
        }
        add({ type: "text", p: q, h: th, s: String(l.n), halign: "center", valign: "middle", layer: "TEXT" });
      }
    });
    if (o.dims !== false) {
      const [p0, p1] = [real[i][0], real[i][1]].map((q): Vec2 => [q[0] + at[0], q[1] + at[1]]);
      const over = { dimtxt: h, dimasz: h, dimexo: h * 0.4, dimexe: h * 0.6, dimgap: h * 0.3, dimdec: 1 } as never;
      add({ type: "dimension", kind: "linear", p1: p0, p2: [p1[0], p0[1]], line: [(p0[0] + p1[0]) / 2, p0[1] - 3 * h], rot: 0, overrides: over, layer: "KOTY" } as NewEntity);
      add({ type: "dimension", kind: "linear", p1: [p1[0], p0[1]], p2: p1, line: [p1[0] + 3 * h, (p0[1] + p1[1]) / 2], rot: 90, overrides: over, layer: "KOTY" } as NewEntity);
    }
    txt.forEach((s, k) => add({ type: "text", p: [x, y - hh - (o.dims === false ? 2 : 6) * h - 1.7 * h * k], h: k ? h * 0.8 : h, s, layer: "TEXT" }));
    x += cell + 4 * h;
    row = Math.max(row, need);
  });
  if (o.texts !== false) [pt.title, ...pt.sub].reverse().forEach((s, k) => add({ type: "text", p: [0, 2.5 * h + 1.8 * h * k], h: k === pt.sub.length ? 1.3 * h : h * 0.9, s, layer: "TEXT" }));
  m.entities = ents;
  return { model: m, placed, size: h };
}

/** SVG v měřítku 1:1 (mm); `page` = zmenšit na tuto šířku papíru (náhled – čáry a písmo zůstanou čitelné) */
export async function patternSvg(pt: Pattern, o: { dims?: boolean; texts?: boolean; width?: number; page?: number } = {}): Promise<string> {
  const { model } = patternModel(pt, o);
  const { extents } = await import("../draft/status");
  const { pageToSvg } = await import("../draft/layout/raster");
  const e = extents(model, model.entities)!;
  const M = 10;
  if (o.page) {
    const m = 0.02 * Math.max(e.x1 - e.x0, e.y1 - e.y0);
    const [x0, y0, bw, bh] = [e.x0 - m, e.y0 - m, e.x1 - e.x0 + 2 * m, e.y1 - e.y0 + 2 * m];
    const k = o.page / Math.max(bw, bh);
    return pageToSvg(plotModel(model, { size: `${(bw * k).toFixed(2)}x${(bh * k).toFixed(2)}`, landscape: bw > bh, ratio: k, margin: 0, window: [[x0, y0], [x0 + bw, y0 + bh]] }), pt.title);
  }
  const [w, h] = [e.x1 - e.x0 + 2 * M, e.y1 - e.y0 + 2 * M].map((v) => Math.ceil(v));
  return pageToSvg(plotModel(model, { size: `${w}x${h}`, landscape: w > h, ratio: 1, margin: 0, window: [[e.x0 - M, e.y0 - M], [e.x0 - M + w, e.y0 - M + h]] }), pt.title);
}

export async function patternDxf(pt: Pattern): Promise<{ data: Uint8Array; warnings: string[] }> {
  const { draftToDxfFile } = await import("../draft/io/files");
  const r = draftToDxfFile(patternModel(pt).model, { version: "R12" });
  return { data: r.data, warnings: r.warnings };
}

export const TILE = { margin: 12, overlap: 10 };
export const MAX_PAGES = 150;

/** protíná okno obrys dílu (nebo leží celé v něm)? */
function hits(poly: Vec2[], x0: number, y0: number, x1: number, y1: number): boolean {
  for (let i = 0; i + 1 < poly.length; i++) {
    const [p, q] = [poly[i], poly[i + 1]];
    let [t0, t1] = [0, 1];
    const d = [q[0] - p[0], q[1] - p[1]];
    let ok = true;
    for (const [dd, a, b] of [[d[0], x0 - p[0], x1 - p[0]], [d[1], y0 - p[1], y1 - p[1]]]) {
      if (Math.abs(dd) < 1e-12) {
        if (a > 0 || b < 0) ok = false;
      } else {
        const [u, v] = dd > 0 ? [a / dd, b / dd] : [b / dd, a / dd];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
      }
    }
    if (ok && t0 <= t1) return true;
  }
  const c: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2];
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > c[1] !== poly[j][1] > c[1] && c[0] < ((poly[j][0] - poly[i][0]) * (c[1] - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) inside = !inside;
  return inside;
}

export type Tiling = { cols: number; rows: number; w: number; h: number; landscape: boolean; x0: number; y0: number; pages: { r: number; c: number }[] };
export function tiling(poly: Vec2[], size: string): Tiling {
  const s = parseSheet(size);
  if (!s) throw new Error(tr("Neznámý formát papíru „{0}“ – použijte A4, A3, A2, A1, A0 nebo rozměr 610x5000", size));
  const [lo, hi] = box2(poly);
  const one = (landscape: boolean): Tiling => {
    const [w, h] = (landscape ? [s.h, s.w] : [s.w, s.h]).map((v) => v - 2 * TILE.margin);
    const n = (len: number, p: number) => (len <= p - 2 ? 1 : Math.ceil((len + 2 - TILE.overlap) / (p - TILE.overlap)));
    if (Math.min(w, h) < 3 * TILE.overlap) throw new Error(tr("Papír {0} je na tisk rozvinu moc malý", size));
    const [cols, rows] = [n(hi[0] - lo[0], w), n(hi[1] - lo[1], h)];
    const span = (k: number, p: number) => k * (p - TILE.overlap) + TILE.overlap;
    const x0 = (lo[0] + hi[0] - span(cols, w)) / 2;
    const y0 = (lo[1] + hi[1] - span(rows, h)) / 2;
    const pages: Tiling["pages"] = [];
    for (let r = rows - 1; r >= 0; r--)
      for (let c = 0; c < cols; c++) {
        const [a, b] = [x0 + c * (w - TILE.overlap), y0 + r * (h - TILE.overlap)];
        if (hits(poly, a, b, a + w, b + h)) pages.push({ r, c });
      }
    return { cols, rows, w, h, landscape, x0, y0, pages };
  };
  const [p, l] = [one(false), one(true)];
  return l.pages.length < p.pages.length ? l : p;
}
/** označení listu: řada shora písmenem, sloupec číslem (A1, A2, B1…) */
const tileName = (t: Tiling, r: number, c: number) => `${t.rows - r > 26 ? `R${t.rows - r}-` : String.fromCharCode(64 + t.rows - r)}${c + 1}`;

/** stránky PDF: přehled (není v měřítku) a pak každý díl 1:1 po listech s přesahem, značkami a kontrolní úsečkou */
export function patternPages(pt: Pattern, size = "A4"): PlotPage[] {
  const tiles = pt.parts.map((p) => tiling(curvePoints(p.cut, 0.05), size));
  const total = tiles.reduce((s, t) => s + t.pages.length, 0);
  if (total > MAX_PAGES) throw new Error(tr("Rozvin 1:1 by na {0} zabral {1} listů – zvolte větší papír (A1, A0 nebo šířku role, třeba 610x5000).", size, total));
  const ps = parseSheet(size)!;
  const big: Pattern = { ...pt, sub: [...pt.sub, tr("PŘEHLED – není v měřítku. Další listy jsou 1:1: tiskněte „skutečná velikost“ a přeměřte úsečku 100 mm.")] };
  const cells = pt.parts.map((p, i): [Vec2, Vec2] => {
    const [lo, hi] = partBox(p);
    const t = tiles[i];
    if (t.pages.length < 2) return [lo, hi];
    return [[Math.min(lo[0], t.x0), Math.min(lo[1], t.y0)], [Math.max(hi[0], t.x0 + t.cols * (t.w - TILE.overlap) + TILE.overlap), Math.max(hi[1], t.y0 + t.rows * (t.h - TILE.overlap) + TILE.overlap)]];
  });
  const over = patternModel(big, { cells });
  // přehled: mřížka listů přes každý díl
  const extra: DraftEntity[] = [];
  let seq = over.model.seq;
  over.placed.forEach((pl, i) => {
    const t = tiles[i];
    if (t.pages.length < 2) return;
    for (const { r, c } of t.pages) {
      const x = t.x0 + c * (t.w - TILE.overlap) + pl.at[0];
      const y = t.y0 + r * (t.h - TILE.overlap) + pl.at[1];
      extra.push({ type: "polyline", id: `e${++seq}`, layer: "KOTY", closed: true, pts: [[x, y], [x + t.w, y], [x + t.w, y + t.h], [x, y + t.h]] });
      extra.push({ type: "text", id: `e${++seq}`, layer: "TEXT", p: [x + t.w / 2, y + t.h / 2], h: Math.min(t.w, t.h) / 7, s: tileName(t, r, c), halign: "center", valign: "middle" });
    }
  });
  const ovSize = ps.w >= 200 && ps.h <= 1200 ? size : "A3";
  const pages: PlotPage[] = [plotModel({ ...over.model, entities: [...over.model.entities, ...extra] }, { size: ovSize, landscape: true, ratio: "fit", margin: 12 })];
  const black: [number, number, number] = [0, 0, 0];
  pt.parts.forEach((part, i) => {
    const t = tiles[i];
    const { model, placed } = patternModel({ ...pt, sub: [], parts: [{ ...part, info: [] }] }, { dims: false });
    const at = placed[0].at;
    // popis dílu dovnitř dílu na tisku 1:1 nepatří – je v patičce; značky pro slepení ve středu přesahu
    const keep = model.entities.filter((e) => e.type !== "text" || /^\d+$/.test(e.s));
    let id = model.seq;
    const mk = (a: Vec2, b: Vec2, dash: boolean): DraftEntity => ({ type: "line", id: `e${++id}`, layer: "KOTY", a, b, ...(dash ? { linetype: "DASHED", ltscale: 0.4 } : {}) });
    const gx = (c: number) => t.x0 + at[0] + c * (t.w - TILE.overlap) + TILE.overlap / 2;
    const gy = (r: number) => t.y0 + at[1] + r * (t.h - TILE.overlap) + TILE.overlap / 2;
    const [X0, X1] = [t.x0 + at[0], t.x0 + at[0] + t.cols * (t.w - TILE.overlap) + TILE.overlap];
    const [Y0, Y1] = [t.y0 + at[1], t.y0 + at[1] + t.rows * (t.h - TILE.overlap) + TILE.overlap];
    if (t.pages.length > 1) {
      for (let c = 1; c < t.cols; c++) keep.push(mk([gx(c), Y0], [gx(c), Y1], true));
      for (let r = 1; r < t.rows; r++) keep.push(mk([X0, gy(r)], [X1, gy(r)], true));
      for (let c = 0; c <= t.cols; c++)
        for (let r = 0; r <= t.rows; r++) {
          const [x, y] = [gx(c), gy(r)];
          keep.push({ type: "circle", id: `e${++id}`, layer: "KOTY", c: [x, y], r: 2.5 }, mk([x - 4, y], [x + 4, y], false), mk([x, y - 4], [x, y + 4], false));
        }
    }
    for (const { r, c } of t.pages) {
      const [x, y] = [X0 + c * (t.w - TILE.overlap), Y0 + r * (t.h - TILE.overlap)];
      const pg = plotModel({ ...model, entities: keep }, { size, landscape: t.landscape, ratio: 1, margin: TILE.margin, window: [[x, y], [x + t.w, y + t.h]] });
      const M = TILE.margin;
      const bar = Math.min(100, Math.floor((pg.w - 2 * M) / 10) * 10);
      const L = (x1: number, y1: number, x2: number, y2: number) => pg.items.push({ k: "stroke", cmds: [{ k: "M", p: [x1, y1] }, { k: "L", p: [x2, y2] }], color: black, lw: 0.25, cap: "butt" });
      const T = (x1: number, y1: number, hh: number, s: string, bold = false) => pg.items.push({ k: "text", p: [x1, y1], x: [1, 0], y: [0, 1], h: hh, s, color: black, font: "Roboto", bold });
      L(M, 7, M + bar, 7);
      for (let k = 0; k <= bar; k += 10) L(M + k, 7, M + k, k % 50 ? 8.2 : 9.2);
      T(M + bar + 2, 7, 2, tr("{0} mm – přeměřte", bar));
      const name = t.pages.length > 1 ? ` · ${tr("list {0} z {1}", tileName(t, r, c), t.pages.length)}` : "";
      T(M, pg.h - 8, 2.6, `${pt.title} · ${part.name}${part.count > 1 ? ` (${part.count}×)` : ""} · 1:1${name}`, true);
      pages.push(pg);
    }
  });
  return pages;
}

export async function patternPdf(pt: Pattern, size = "A4"): Promise<{ data: Uint8Array; pages: number }> {
  const { pagesToPdf } = await import("../draft/layout/pdf");
  const pages = patternPages(pt, size);
  return { data: await pagesToPdf(pages, { title: pt.title }), pages: pages.length };
}

export type PatternFormat = "dxf" | "svg" | "pdf";
export async function patternFile(pt: Pattern, format: PatternFormat, base: string, size = "A4"): Promise<{ name: string; mime: string; data: Uint8Array; note: string; warnings: string[] }> {
  const name = `${base}_rozvin.${format}`;
  if (format === "dxf") {
    const r = await patternDxf(pt);
    return { name, mime: "application/dxf", data: r.data, warnings: r.warnings, note: tr("vrstvy OBRYS (stříhat), STACENI, OHYBY, SEV, TEXT, KOTY") };
  }
  if (format === "svg") return { name, mime: "image/svg+xml", data: new TextEncoder().encode(await patternSvg(pt)), warnings: [], note: tr("měřítko 1:1 v mm") };
  const r = await patternPdf(pt, size);
  return { name, mime: "application/pdf", data: r.data, warnings: [], note: tr("{0} listů {1}: přehled a rozvin 1:1", r.pages, size) };
}
