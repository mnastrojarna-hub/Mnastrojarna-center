/**
 * Vlna 28 (MO28-59, MO28-42): `výkres auto` zkusí list, na kterém obrys rotačního dílu nese tabulka bodů. Hledá nejmenší list
 * a největší normalizované měřítko, na které se vedle pohledů vejde tabulka i detaily opakovaných prvků.
 */
import { nextDetailLabel, STANDARD_SCALES, withAnnotations, type DetailView, type DrawingOptions, type PlacedView, type SheetName } from "../drawing";
import { uid, type DrawingAnnotation, type Vec2 } from "../types";
import type { Eval } from "../w26vykres/auto";
import { freeSpot, occupancy } from "../w26vykres/free";
import { makeManualDim, viewToAgent } from "../drawing-marks";
import { noteBug } from "../w28hlaseni/quiet";
import type { Outline } from "./profile-points";
import { diaOf, mainDims, onSheet, patternDetails, tableSize, type ProfileTable } from "./profile-table";

type Fit = { o: Partial<DrawingOptions>; scale: number; lost: boolean };
type In = {
  o: Outline;
  /** pohled s obrysem */
  key: string;
  /** dosavadní nejlepší list */
  was: Eval;
  letter: string;
  sheets: SheetName[];
  fit: (n: SheetName) => Promise<Fit>;
  calc: (x: Partial<DrawingOptions>, anns: DrawingAnnotation[], fill: boolean) => Promise<Eval>;
  own: DrawingAnnotation[];
};

/** kolik řádků má blok tabulky – od nízké a široké po vysokou a úzkou */
const PER = [18, 24, 32, 42, 54, 70];

export async function profileSheet(x: In): Promise<Eval | null> {
  const times = x.o.patterns.map((p) => p.runs.length);
  const last = x.sheets.indexOf(x.was.res.sheet.name as SheetName);
  const fits: { n: SheetName; fit: Fit }[] = [];
  for (const n of x.sheets.slice(0, (last < 0 ? x.sheets.length : last) + 1)) {
    const fit = await x.fit(n);
    if (!fit.lost) fits.push({ n, fit });
  }
  let best: Eval | null = null;
  const scales = STANDARD_SCALES.filter((s) => s <= x.was.res.scaleValue + 1e-9 && s >= x.was.res.scaleValue / 2.6).sort((a, b) => b - a);
  // čitelnost před formátem: dosavadní měřítko na nejmenším listu, menší měřítko až když se nevejde; A0 jen když nestačí A1
  for (const large of [false, true])
    for (const scale of scales)
      for (const { n, fit } of fits) {
        if ((n === "A0") !== large || scale > fit.scale + 1e-9) continue;
        const e = await sheetAt(x, { ...fit.o, scale }, times);
        if (!e) continue;
        if (!best || cost(e) < cost(best)) best = e;
        if (!cost(e)) return e;
      }
  return best;
}

const cost = (e: Eval) => (e.lost ? 1000 : 0) + e.missing * 20 + e.overlaps * 5 + e.skipped * 5;

/** celková délka a největší průměr v řezu – když je Chytré kóty neumístily */
function overall(e: Eval, v: PlacedView, anns: DrawingAnnotation[]): DrawingAnnotation[] {
  const out = [...anns];
  const [x1, y1] = [v.x0 + v.w, v.y0 + v.h];
  const mid = (a: number, b: number) => (a + b) / 2;
  /** bod obrysu na kraji pohledu (konec vynášecí čáry leží na hraně) */
  const pts = (v.ents ?? []).flatMap((q) => (q.t === "line" && !q.hidden ? [q.a, q.b] : []));
  const edge = (k: 0 | 1, at: number, near: number): Vec2 => pts.filter((q) => Math.abs(q[k] - at) < 1e-3).sort((a, b) => Math.abs(a[1 - k] - near) - Math.abs(b[1 - k] - near))[0] ?? (k ? [mid(v.x0, x1), at] : [at, mid(v.y0, y1)]);
  for (const kind of ["horizontal", "vertical"] as const) {
    const k = kind === "horizontal" ? 0 : 1;
    if (out.some((a) => a.type === "dim" && a.view === v.key && a.kind === kind && Math.abs(Math.abs(a.a[k] - a.b[k]) - (k ? v.h : v.w)) < 2e-3)) continue;
    if (k && out.some((a) => Math.abs((a.type === "dim" && a.kind === "diameter" ? 2 * a.r : (diaOf(a) ?? 0)) - v.h) < 2e-3)) continue; // Ø je v čelním pohledu
    const [a, b] = k ? [edge(1, v.y0, x1), edge(1, y1, x1)] : [edge(0, v.x0, v.y0), edge(0, x1, v.y0)];
    // délka nad nadpisem řezu, průměr vpravo od pohledu
    const off = k ? (x1 - a[0]) * v.s + 14 : -((a[1] - v.y0) * v.s + 18);
    try {
      out.push({ ...makeManualDim(e.res, e.o, { kind, view: v.key as "front", p1: viewToAgent(a), p2: viewToAgent(b) }, off).ann, ...(k ? { prefix: "Ø" } : {}), filled: true, by: "agent" } as DrawingAnnotation);
    } catch (bug0) {
      noteBug(bug0, "profile-auto.overall");
      /* bez hrany na kraji pohledu – rozměr nese tabulka bodů */
    }
  }
  return out;
}

async function sheetAt(x: In, opts: Partial<DrawingOptions>, times: number[]): Promise<Eval | null> {
  // písmena detailů: první volná po řezech (A–A → B, C …)
  const letters: string[] = [];
  for (let i = 0; i < times.length; i++) letters.push(nextDetailLabel({ ...opts, details: letters.map((label) => ({ label }) as DetailView) }));
  const e0 = await x.calc(opts, x.own, false);
  const v = e0.res.views.find((q) => q.key === x.key);
  const t = v && onSheet(x.o, v, letters);
  if (e0.lost || !v || !t) return null;
  const keep = overall(e0, v, mainDims(e0.anns, v, t));
  const gone = e0.anns.filter((a) => !keep.includes(a));
  const off = [...new Set([...((opts as { smartOff?: string[] }).smartOff ?? []), ...gone.flatMap((a) => (a.type !== "centerline" && a.auto ? [a.auto] : []))])];
  // místo pro čísla bodů kolem obrysu
  const pad = 9;
  const ring = { x: v.px - pad, y: v.py - pad, w: v.w * v.s + 2 * pad, h: v.h * v.s + 2 * pad };
  const full = withAnnotations(e0.res, keep);
  const taken: Vec2[][] = [];
  const cover = (r: { x: number; y: number; w: number; h: number }) => {
    for (let y = r.y; y <= r.y + r.h; y += 3) taken.push([[r.x, y], [r.x + r.w, y]]);
  };
  cover(ring);
  const spot = (w: number, h: number, to: Vec2) => freeSpot(occupancy({ ...full, polys: [...full.polys, ...taken.map((pts) => ({ layer: "thin" as const, pts }))] }, 2), w, h, to);
  const sheet = e0.res.sheet;
  const f = e0.res.frameRect ?? { x: 10, y: 10, w: sheet.w - 20, h: sheet.h - 20 };
  // tabulka k levému dolnímu rohu, detaily vedle ní zleva doprava
  let table: { at: Vec2; per: number } | null = null;
  for (const per of PER) {
    const [w, h] = tableSize(t.rows.length, per);
    const p = w < f.w && h < f.h ? spot(w + 6, h + 6, [f.x, f.y + f.h]) : null;
    if (p && (!table || p[0] + w < table.at[0] + tableSize(t.rows.length, table.per)[0])) table = { at: [p[0] + 3, p[1] + 3], per };
  }
  if (!table) return null;
  const [tw, th] = tableSize(t.rows.length, table.per);
  cover({ x: table.at[0], y: table.at[1], w: tw, h: th });
  const details: DetailView[] = [];
  let wall = 0;
  for (const d of patternDetails(t, letters, times, v.s, STANDARD_SCALES)) {
    const size = 2 * d.r * d.scale;
    if (wall) cover({ x: 0, y: 0, w: wall, h: sheet.h });
    const p = spot(size + 14, size + 20, [table.at[0] + tw + size / 2, f.y + f.h - size / 2]);
    if (!p) return null;
    details.push({ ...d, id: uid(), at: [p[0] + 7, p[1] + 13] });
    wall = p[0] + size / 2;
    cover({ x: p[0], y: p[1], w: size + 14, h: size + 20 });
  }
  if (details.length < letters.length) return null;
  const profileTable: ProfileTable = { ...table, letters };
  const all = { ...opts, details: [...(opts.details ?? []), ...details], profileTable };
  let e = await x.calc({ ...all, smartOff: off } as Partial<DrawingOptions>, keep, true);
  // Chytré kóty místo vypnutých nabídnou další kóty téhož obrysu – ty nese tabulka taky
  for (let i = 0; i < 3; i++) {
    const rest = mainDims(e.anns, v, t);
    const more = e.anns.filter((a) => !rest.includes(a));
    if (!more.length) break;
    const was = e.o.smartOff ?? [];
    const next = await x.calc({ ...all, smartOff: [...new Set([...was, ...more.flatMap((a) => (a.type !== "centerline" && a.auto ? [a.auto] : []))])] } as Partial<DrawingOptions>, rest, false);
    if (cost(next) > cost(e)) break;
    e = next;
  }
  // Chytré kóty přitom mohly vzít celkovou délku s sebou
  const whole = overall(e, v, e.anns);
  if (whole.length > e.anns.length) {
    const next = await x.calc(e.o, whole, false);
    if (cost(next) <= cost(e)) e = next;
  }
  return e;
}
