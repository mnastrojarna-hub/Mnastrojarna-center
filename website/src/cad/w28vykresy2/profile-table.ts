/**
 * Vlna 28 (MO28-59, MO28-42): tabulka bodů obrysu rotačního dílu na listu – čísla bodů v řezu, písmena bodů opakovaného prvku
 * v detailu a řádky „bod, Ø, délka od základny“. Hodnoty jsou z modelu; kontrola kót je bere jako kóty (`tableDims`), takže
 * řádek, který by neodpovídal tělesu, zůstane chybějící kótou.
 */
import type { DetailView, DrawingOptions, DrawingResult, PlacedView } from "../drawing";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";
import { dimDigits } from "./computed-size";
import { profileRows, type Outline, type Row } from "./profile-points";

/** volba listu: místo tabulky (levý horní roh), řádků v bloku, písmena detailů opakovaných prvků */
export type ProfileTable = { at: Vec2; per: number; letters: string[] };
/** co je na listu: pohled, body v jeho souřadnicích, základna a osa */
export type ProfileOnSheet = { view: string; /** osa dílu leží v pohledu vodorovně */ flat: boolean; axis: number; base: Vec2; rows: { n: string; d: number; x: number; p: Vec2 }[] };

const COL = [11, 14, 14] as const;
export const BLOCK_W = COL[0] + COL[1] + COL[2];
export const ROW_H = 4;
const HEAD_H = 5;
const SIZE = 2.5;
export const tableSize = (rows: number, per: number): [number, number] => [Math.ceil(rows / per) * BLOCK_W, HEAD_H + ROW_H * (Math.min(rows, per) + 1)];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** body obrysu v pohledu, kde osa dílu leží v rovině listu; `null` = takový pohled to není */
export function onSheet(o: Outline, v: Pick<PlacedView, "key" | "cam">, letters: readonly string[]): ProfileOnSheet | null {
  if (!v.cam || Math.abs(dot(v.cam.d, o.ax.dir)) > 1e-4) return null;
  const up = cross(v.cam.d, v.cam.x);
  const P = (q: Vec3): Vec2 => [dot(q, v.cam!.x), -dot(q, up)];
  const c = P(o.ax.p);
  const u: Vec2 = [dot(o.ax.dir, v.cam.x), -dot(o.ax.dir, up)];
  const flat = Math.abs(u[0]) > 0.9999;
  if (!flat && Math.abs(u[1]) < 0.9999) return null;
  // základna = levé (stojící díl: dolní) čelo na listu
  const rows = profileRows(o, (i) => letters[i] ?? "?", (flat ? u[0] : -u[1]) < 0).map((r: Row) => {
    const p: Vec2 = [c[0] + u[0] * r.at.t, c[1] + u[1] * r.at.t];
    p[flat ? 1 : 0] -= r.at.r; // horní, u stojícího dílu levá polovina řezu
    return { n: r.n, d: r.d, x: r.x, p };
  });
  const first = rows.reduce((a, b) => (b.x < a.x ? b : a));
  return { view: v.key, flat, axis: c[flat ? 1 : 0], base: first.p, rows };
}

/** řádky tabulky jako kóty pro kontrolu úplnosti: průměr a délka od základny */
export function tableDims(t: ProfileOnSheet | undefined): DrawingAnnotation[] {
  if (!t) return [];
  const [across, along] = t.flat ? (["vertical", "horizontal"] as const) : (["horizontal", "vertical"] as const);
  const k = t.flat ? 1 : 0;
  return t.rows.flatMap((r, i): DrawingAnnotation[] => {
    const q: Vec2 = [...r.p];
    q[k] = 2 * t.axis - r.p[k];
    const common = { view: t.view, type: "dim", offset: 0, filled: true, by: "agent" };
    return [
      { ...common, id: `profil-d${i}`, kind: across, a: r.p, b: q, prefix: "Ø" } as unknown as DrawingAnnotation,
      ...(r.x > 1e-3 ? [{ ...common, id: `profil-x${i}`, kind: along, a: t.base, b: r.p } as unknown as DrawingAnnotation] : []),
    ];
  });
}

type Rect = { x: number; y: number; w: number; h: number };
type Busy = { free(q: Rect): boolean; addRect(q: Rect): void; addSeg(ax: number, ay: number, bx: number, by: number): void };
type Sheet = {
  polys: DrawingResult["polys"];
  texts: DrawingResult["texts"];
  busy: Busy;
  /** souřadnice pohledu → list */
  to: (q: Vec2) => Vec2;
  details: NonNullable<DrawingResult["details"]>;
  frame: Rect;
  num: (v: number, digits: number) => string;
};

/** prochází úsečka obdélníkem? (ořez podle Lianga a Barskyho) */
function crosses(a: Vec2, b: Vec2, r: Rect): boolean {
  let [lo, hi] = [0, 1];
  for (const k of [0, 1] as const) {
    const [min, max] = k ? [r.y, r.y + r.h] : [r.x, r.x + r.w];
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-9) {
      if (a[k] <= min || a[k] >= max) return false;
      continue;
    }
    const [t0, t1] = [(min - a[k]) / d, (max - a[k]) / d];
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo < hi - 1e-9;
}

/**
 * Číslo nebo písmeno bodu: krátký odkaz a text na nejbližším volném místě kolem bodu. `placed` = značky, které už na listu
 * jsou – odkaz další značky přes ně nesmí vést (v těsném detailu by se písmeno přeškrtlo).
 */
function tag(s: Sheet, q: Vec2, text: string, size: number, far: number, placed: Rect[]): void {
  const w = text.length * size * 0.6;
  let best: { x: number; y: number; r: number } | null = null;
  search: for (let r = 1; r <= far; r += 1)
    for (let k = 0; k < 16; k++) {
      const a = (-90 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 22.5) * (Math.PI / 180);
      const c: Vec2 = [q[0] + Math.cos(a) * (r + w / 2), q[1] + Math.sin(a) * (r + size / 2)];
      const box = { x: c[0] - w / 2 - 0.4, y: c[1] - size / 2 - 0.5, w: w + 0.8, h: size + 1 };
      if (box.x < s.frame.x || box.y < s.frame.y || box.x + box.w > s.frame.x + s.frame.w || box.y + box.h > s.frame.y + s.frame.h || !s.busy.free(box)) continue;
      // vodorovný a svislý odkaz splyne s hranou obrysu
      if (r >= 2 && (k === 0 || k === 7 || k === 8 || k === 15 || placed.some((t) => crosses(q, c, t)))) continue;
      best = { x: c[0], y: c[1], r };
      break search;
    }
  if (!best) best = { x: q[0], y: q[1] - 1 - size / 2, r: 0 };
  s.texts.push({ x: best.x, y: best.y + size * 0.36, s: text, size, anchor: "middle", layer: "text" });
  const box = { x: best.x - w / 2 - 0.4, y: best.y - size / 2 - 0.5, w: w + 0.8, h: size + 1 };
  s.busy.addRect(box);
  placed.push(box);
  if (best.r < 2) return;
  // odkaz končí u rámečku textu
  const d: Vec2 = [best.x - q[0], best.y - q[1]];
  const k = Math.max(0, 1 - Math.min(Math.abs(d[0]) > 1e-6 ? (w / 2 + 0.5) / Math.abs(d[0]) : Infinity, Math.abs(d[1]) > 1e-6 ? (size / 2 + 0.6) / Math.abs(d[1]) : Infinity));
  const e: Vec2 = [q[0] + d[0] * k, q[1] + d[1] * k];
  s.polys.push({ layer: "thin", pts: [q, e] });
  s.busy.addSeg(q[0], q[1], e[0], e[1]);
}

/** nakreslí čísla bodů, písmena v detailech a tabulku; vrací obdélník tabulky */
export function drawProfileTable(t: ProfileOnSheet, o: ProfileTable, s: Sheet): Rect {
  const own = t.rows.filter((r) => /^\d+$/.test(r.n));
  const runs = new Map<string, Vec2[]>();
  for (const r of t.rows) {
    const m = /^([A-Z]+\d+)[a-z]$/.exec(r.n);
    if (m) (runs.get(m[1]) ?? runs.set(m[1], []).get(m[1])!).push(r.p);
  }
  const placed: Rect[] = [];
  // písmena bodů v detailu; druhý detail je na druhém výskytu, aby se kroužky v řezu nepřekrývaly
  for (const d of s.details) {
    const i = o.letters.indexOf(d.label);
    if (i < 0 || !d.src || !d.scale) continue;
    const [src, k] = [d.src, d.scale];
    const map = (q: Vec2): Vec2 => [d.x + (q[0] - src.cx + src.r) * k, d.y + (q[1] - src.cy + src.r) * k];
    for (const r of t.rows) if (r.n.slice(0, -1) === `${d.label}${i + 1}`) tag(s, map(r.p), r.n.slice(-1), 3.5, 14, placed);
  }
  for (const r of own) tag(s, s.to(r.p), r.n, SIZE, 16, placed);
  for (const [n, pts] of runs) {
    const q = pts.map(s.to);
    const k = q.reduce((a, b) => (b[1] < a[1] ? b : a));
    tag(s, [(Math.min(...q.map((p) => p[0])) + Math.max(...q.map((p) => p[0]))) / 2, k[1]], n, 3.5, 24, placed);
  }
  const [w, h] = tableSize(t.rows.length, o.per);
  const [x, y] = o.at;
  s.texts.push({ x, y: y + HEAD_H - 1.6, s: tr("Body obrysu – délka L od levého čela řezu"), size: 3, bold: true, anchor: "start", layer: "text" });
  const y0 = y + HEAD_H;
  for (let b = 0; b * o.per < t.rows.length; b++) {
    const part = t.rows.slice(b * o.per, (b + 1) * o.per);
    const bx = x + b * BLOCK_W;
    const y1 = y0 + ROW_H * (part.length + 1);
    s.polys.push({ layer: "title", pts: [[bx, y0], [bx + BLOCK_W, y0], [bx + BLOCK_W, y1], [bx, y1], [bx, y0]] });
    for (let i = 1; i <= part.length; i++) s.polys.push({ layer: "title", pts: [[bx, y0 + i * ROW_H], [bx + BLOCK_W, y0 + i * ROW_H]] });
    for (const c of [COL[0], COL[0] + COL[1]]) s.polys.push({ layer: "title", pts: [[bx + c, y0], [bx + c, y1]] });
    const cell = (c: 0 | 1 | 2, row: number, text: string, bold = false) => s.texts.push({ x: bx + [COL[0] / 2, COL[0] + COL[1] / 2, COL[0] + COL[1] + COL[2] / 2][c], y: y0 + (row + 1) * ROW_H - 0.85, s: text, size: SIZE, bold, anchor: "middle", layer: "text" });
    [tr("Bod"), "Ø", "L"].forEach((n, c) => cell(c as 0 | 1 | 2, 0, n, true));
    part.forEach((r, i) => {
      cell(0, i + 1, r.n, true);
      cell(1, i + 1, s.num(r.d, dimDigits(r.d)));
      cell(2, i + 1, s.num(r.x, dimDigits(r.x)));
    });
  }
  return { x, y, w, h };
}

/** detaily opakovaných prvků (každý na jiném výskytu) – měřítko a poloměr; místo na listu hledá `výkres auto` */
export function patternDetails(t: ProfileOnSheet, letters: readonly string[], times: readonly number[], s: number, scales: readonly number[]): Omit<DetailView, "id" | "at">[] {
  return letters.flatMap((label, i) => {
    const pts = t.rows.filter((r) => r.n.slice(0, -1) === `${label}${i + 1}`).map((r) => r.p);
    if (!pts.length) return [];
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
    const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    const r = Math.round(((Math.hypot(x1 - x0, y1 - y0) / 2) * 1.25) * 100) / 100;
    const scale = [...scales].sort((a, b) => b - a).find((k) => 2 * r * k <= 100 && k >= 2 * s - 1e-9);
    return scale ? [{ label, view: t.view, cx: Math.round(((x0 + x1) / 2) * 100) / 100, cy: Math.round(((y0 + y1) / 2) * 100) / 100, r, scale, auto: true as const, times: times[i] }] : [];
  });
}

/** list je kótami obrysu přeplněný: kóty v hlavním pohledu, nebo dlouhá řada průměrů vedle sebe */
export function crowdedProfile(anns: readonly DrawingAnnotation[], view: string): boolean {
  const dims = anns.filter((a) => a.type === "dim" && a.view === view);
  return dims.length > 25 || dims.filter((a) => a.type === "dim" && a.kind === "vertical" && (a as { prefix?: string }).prefix?.includes("Ø")).length >= 12;
}

/** průměr z popisu „Ø574“, který založily Chytré kóty v čelním pohledu; jinak null */
export const diaOf = (a: DrawingAnnotation): number | null => (a.type === "callout" && a.auto?.startsWith("dia:") ? Number(a.auto.slice(4)) : null);

/** kóty, které po zavedení tabulky na listu zůstanou: celkové rozměry, tolerované, vlastní a kóty mimo obrys (díry) */
export function mainDims(anns: readonly DrawingAnnotation[], v: Pick<PlacedView, "key" | "w" | "h">, t: ProfileOnSheet): DrawingAnnotation[] {
  const near = (x: number, y: number) => Math.abs(x - y) < 2e-3;
  const most = Math.max(...t.rows.map((r) => r.d));
  return anns.filter((a) => {
    const dia = diaOf(a);
    if (dia !== null && !near(dia, most) && t.rows.some((r) => near(r.d, dia))) return false;
    if (a.type !== "dim" || !(a.auto || a.filled) || a.placed === "user" || a.tolerance || a.text) return true;
    if (a.kind === "angle") return a.view !== t.view;
    if (a.kind === "diameter") return near(most, 2 * a.r) || !t.rows.some((r) => near(r.d, 2 * a.r));
    if (a.view !== t.view) return true;
    if (a.kind !== "horizontal" && a.kind !== "vertical") return a.kind === "radius";
    const k = a.kind === "horizontal" ? 0 : 1;
    return near(Math.abs(a.a[k] - a.b[k]), k ? v.h : v.w);
  });
}

export type { DrawingOptions };
