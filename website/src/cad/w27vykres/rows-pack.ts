/**
 * Řady délkových kót po dokótování (ISO 129-1): kratší kóta blíž k obrysu, řady po stejném rozestupu, vyvážené na obě strany
 * pohledu, hodnota mimo cizí vynášecí čáry. Řada nikdy neskončí mimo tisknutelnou plochu ani přes jiný pohled – `layoutRows`
 * nejdřív využije místo kolem pohledů, pak pohledy rozestoupí (`rowPads`), pak zmenší měřítko a nakonec zvětší formát.
 *
 * Přesouvají se jen kóty, které rozmístil program (`placed: "pack"`, vygenerované a doplněné); kóta posunutá uživatelem zůstane.
 */
import { annotationGeometry, scaleLabel, STANDARD_SCALES, withAnnotations, type DrawingOptions, type DrawingResult, type PlacedView } from "../drawing";
import { textBox, type Box } from "../drawing-symbols";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { overlapsAll } from "../w26vykres/frame-gap";
import { dimTextSize } from "./dim-look";
import { quiet } from "../w28hlaseni/quiet";
import { rowHits } from "./neat";
import { rowScale } from "./rows-outside";
import { viewHull } from "./spread";

type Lin = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal" | "vertical"; a: Vec2; b: Vec2; offset: number; jog?: number };
type Side = "l" | "t" | "r" | "b";
type Pads = NonNullable<DrawingOptions["rowPads"]>;
const FIRST = 8;
const STEP = 7;
const r2 = (x: number) => Math.round(x * 100) / 100;
const isLin = (a: DrawingAnnotation): a is Lin => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && !a.ord && !a.text;
/** kóta, jejíž řadu určuje program */
export const packable = (a: DrawingAnnotation): boolean => isLin(a) && a.placed !== "user" && (!!a.auto || !!a.filled);

/** výška hodnoty nad kótovací čárou (vlevo od svislé) */
const band = () => 1.2 + dimTextSize();

type Item = {
  a: Lin;
  from: number;
  to: number;
  /** souřadnice napříč řadou, odkud vedou vynášecí čáry (konec `from`, konec `to`) */
  x: [number, number];
  /** délka hodnoty podél kótovací čáry a směr kladného `jog` */
  tw: number;
  jd: 1 | -1;
  /** hodnota se mezi šipky nevejde */
  out: boolean;
};
type Placed = { it: Item; d: number };
type Bx = [number, number, number, number];

function items(res: DrawingResult, v: PlacedView, list: readonly Lin[], h: boolean): Item[] {
  const S = (q: Vec2): Vec2 => [v.px + (q[0] - v.x0) * v.s, v.py + (q[1] - v.y0) * v.s];
  const u = h ? 0 : 1;
  return list.map((a) => {
    const [A, B] = [S(a.a), S(a.b)].sort((p, q) => p[u] - q[u]);
    const g = (jog?: number) => annotationGeometry(res, [{ ...a, jog } as DrawingAnnotation]).texts.map((t) => textBox(t)).map((b) => (h ? [b.x0, b.x1] : [b.y0, b.y1]));
    const g0 = g();
    const tw = g0.length ? Math.max(...g0.map((x) => x[1])) - Math.min(...g0.map((x) => x[0])) : 0;
    const g1 = g(1);
    const jd = g0.length && g1.length && g1[0][0] < g0[0][0] ? -1 : 1;
    return { a, from: A[u], to: B[u], x: [A[1 - u], B[1 - u]], tw, jd, out: B[u] - A[u] < tw + 2 } as Item;
  });
}

export type PackOpts = {
  /** místo od obrysu pohledu k překážce [mm]; bez něj se řady rozloží vyváženě a místo se vyhradí (`needs`) */
  caps?: boolean;
  /** kóty zůstanou na straně, kde jsou */
  stay?: boolean;
};
export type PackResult = { anns: DrawingAnnotation[]; /** místo, které řady potřebují od obrysu pohledu */ needs: Pads; moved: number };

/** vzdálenost od obrysu pohledu k nejbližší překážce na dané straně */
function capOf(res: DrawingResult, v: PlacedView, side: Side, rows: readonly Bx[] = []): number {
  const [x0, y0, x1, y1] = [v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s];
  const F = res.frameRect ?? { x: 0, y: 0, w: res.sheet.w, h: res.sheet.h };
  let c = side === "l" ? x0 - F.x : side === "r" ? F.x + F.w - x1 : side === "t" ? y0 - F.y : F.y + F.h - y1;
  c -= 2;
  const boxes: Bx[] = [
    ...rows,
    ...res.views.filter((w) => w.key !== v.key && w.w > 0).map((w): Bx => {
      const H = viewHull(w);
      return [Math.min(...H.map((p) => p[0])), Math.min(...H.map((p) => p[1])), Math.max(...H.map((p) => p[0])), Math.max(...H.map((p) => p[1]))];
    }),
    ...(res.isoRect ? [[res.isoRect.x, res.isoRect.y, res.isoRect.x + res.isoRect.w, res.isoRect.y + res.isoRect.h] as Bx] : []),
    ...(res.details ?? []).map((d): Bx => [d.x, d.y, d.x + d.w, d.y + d.h]),
    ...(res.titleBlock ? [[res.titleBlock.x, res.titleBlock.y, res.titleBlock.x + res.titleBlock.w, res.titleBlock.y + res.titleBlock.h] as Bx] : []),
    ...(res.tables ?? []).map((t): Bx => [t.x, t.y, t.x + t.w, t.y + t.h]),
    ...res.texts.filter((t) => t.s.trim() && (t.bold || t.size >= 4)).map((t): Bx => {
      const b = textBox(t);
      return [b.x0, b.y0, b.x1, b.y1];
    }),
  ];
  for (const b of boxes) {
    if (side === "t" || side === "b") {
      if (b[2] <= x0 + 0.5 || b[0] >= x1 - 0.5) continue;
      if (side === "t" && b[3] <= y0 + 0.5) c = Math.min(c, y0 - b[3] - 3);
      if (side === "b" && b[1] >= y1 - 0.5) c = Math.min(c, b[1] - y1 - 3);
    } else {
      if (b[3] <= y0 + 0.5 || b[1] >= y1 - 0.5) continue;
      if (side === "l" && b[2] <= x0 + 0.5) c = Math.min(c, x0 - b[2] - 3);
      if (side === "r" && b[0] >= x1 - 0.5) c = Math.min(c, b[0] - x1 - 3);
    }
  }
  return Math.max(0, c);
}

/** řady kót všech pohledů znovu od obrysu; kóty uživatele a popisy jsou překážky */
export function packRows(res: DrawingResult, anns: readonly DrawingAnnotation[], o: PackOpts = {}, only?: ReadonlySet<string>): PackResult {
  const out = [...anns];
  const needs: Pads = {};
  /** místo, které už zabraly řady jiných pohledů */
  const taken: Bx[] = [];
  let moved = 0;
  const k = rowScale();
  for (const v of res.views) {
    if (!v.cam || v.brk?.length || (only && !only.has(v.key))) continue;
    const mine = out.filter((a): a is Lin => a.view === v.key && packable(a));
    if (!mine.length) continue;
    const others = out.filter((a) => a.type !== "centerline" && !(a.view === v.key && packable(a)) && !(isLin(a) && packable(a)));
    const og = annotationGeometry(res, others);
    const title = (s: string) => /[A-Z]–[A-Z]/.test(s);
    const words: Bx[] = [...og.texts, ...res.texts.filter((t) => t.s.trim() && !title(t.s))].map((t) => ((b: Box): Bx => [b.x0, b.y0, b.x1, b.y1])(textBox(t)));
    const lines: [Vec2, Vec2][] = og.polys.filter((p) => !p.fill && !p.img).flatMap((p) => p.pts.slice(1).map((q, i): [Vec2, Vec2] => [p.pts[i], q]));
    for (const h of [true, false]) {
      const list = items(res, v, mine.filter((a) => (a.kind === "horizontal") === h), h);
      if (!list.length) continue;
      const lo = h ? v.py : v.px;
      const hi = lo + (h ? v.h : v.w) * v.s;
      const sides = [-1, 1].map((sg) => {
        const name: Side = h ? (sg < 0 ? "t" : "b") : sg < 0 ? "l" : "r";
        return { sg, name, cap: o.caps ? capOf(res, v, name, taken) : Infinity, at: [] as Placed[] };
      });
      // pevné řady (kóty uživatele a souřadnicové) na straně
      const pos = (sg: number, d: number) => (sg < 0 ? lo - d : hi + d);
      const strip = (it: Item, sg: number, d: number, a: number, b: number): Bx => {
        const p = pos(sg, d);
        void it;
        return h ? [a, p - band(), b, p + 0.4] : [p - band(), a, p + 0.4, b];
      };
      const blocked = (bx: Bx) => words.some((w) => w[0] < bx[2] && bx[0] < w[2] && w[1] < bx[3] && bx[1] < w[3]) || lines.some(([p, q]) => Math.min(p[0], q[0]) < bx[2] && bx[0] < Math.max(p[0], q[0]) && Math.min(p[1], q[1]) < bx[3] && bx[1] < Math.max(p[1], q[1]) && crosses(p, q, bx));
      /** úsek řady s hodnotou */
      const reach = (it: Item): [number, number] => (it.out ? [it.from - 1, it.to + 1] : [it.from, it.to]);
      const place = (it: Item, s: (typeof sides)[number]): number => {
        const [f, t] = reach(it);
        let d = FIRST * k;
        for (const p of s.at) {
          const [pf, pt] = reach(p.it);
          // kóta s hodnotou za šipkou potřebuje místo i vedle sebe
          const air = Math.max(it.out ? it.tw + 4 : 0.5, p.it.out ? p.it.tw + 4 : 0.5);
          if (f < pt + (it.out || p.it.out ? air : -0.5) && pf < t + (it.out || p.it.out ? air : -0.5)) d = Math.max(d, p.d + STEP * k);
        }
        const mid = (it.from + it.to) / 2;
        for (let g = 0; g < 20; g++) {
          const w = it.out ? [it.from, it.to] : [mid - it.tw / 2, mid + it.tw / 2];
          if (!blocked(strip(it, s.sg, d, w[0], w[1])) || !words.length) break;
          d += STEP * k * 0.5;
        }
        return d;
      };
      list.sort((p, q) => p.to - p.from - (q.to - q.from) || p.from - q.from);
      for (const it of list) {
        const cost = (s: (typeof sides)[number]) => {
          const d = place(it, s);
          const travel = it.x.reduce((m, x) => Math.max(m, s.sg < 0 ? x - lo : hi - x), 0);
          const over = Math.max(0, d + (s.sg < 0 ? band() : 0.5) - s.cap);
          const cur = Math.sign(it.a.offset) === s.sg ? 0 : o.stay ? 1e4 : 3;
          return { d, c: d + 0.4 * travel + over * 100 + cur };
        };
        const c = sides.map(cost);
        const i = c[0].c < c[1].c ? 0 : 1;
        sides[i].at.push({ it, d: c[i].d });
      }
      for (const s of sides) {
        if (!s.at.length) continue;
        const far = Math.max(...s.at.map((p) => p.d));
        const [f0, t0] = [Math.min(...s.at.map((p) => reach(p.it)[0])), Math.max(...s.at.map((p) => reach(p.it)[1]))];
        const [e0, e1] = s.sg < 0 ? [lo - far - band(), lo - 0.6] : [hi + 0.6, hi + far + 0.5];
        taken.push(h ? [f0, e0, t0, e1] : [e0, f0, e1, t0]);
        needs[v.key] = { ...needs[v.key], [s.name]: r2(far + (s.sg < 0 ? band() : 0.5) + 2) };
        for (const p of s.at) {
          const it = p.it;
          // vynášecí čáry kót v dalších řadách procházejí touto řadou
          const pass = s.at.filter((q) => q !== p && q.d > p.d + 0.1).flatMap((q) => [q.it.from, q.it.to]);
          const same = s.at.filter((q) => q !== p && Math.abs(q.d - p.d) < STEP * k - 0.1).map((q) => reach(q.it));
          const mid = (it.from + it.to) / 2;
          const span = it.to - it.from;
          const bad = (c: number) => {
            const [f, t] = [c - it.tw / 2, c + it.tw / 2];
            const inside = !it.out && f > it.from && t < it.to;
            return pass.filter((x) => x > f - 0.4 && x < t + 0.4).length + (inside ? 0 : same.filter(([a, b]) => a < t + 1 && f < b + 1).length * 2) + (blocked(strip(it, s.sg, p.d, f, t)) ? 3 : 0);
          };
          const shifts: number[] = [];
          if (!it.out) {
            shifts.push(0);
            const room = (span - it.tw) / 2 - 4;
            for (let q = 1; q <= room; q++) shifts.push(q, -q);
          }
          if (it.out || span < 2.5 * it.tw + 12) {
            const j = span / 2 + (span > 8 ? 1 : 3.5) + it.tw / 2;
            shifts.push(j, -j);
          }
          let best = shifts[0];
          let bb = bad(mid + best);
          for (const q of shifts) {
            if (!bb) break;
            const n = bad(mid + q);
            if (n < bb) [best, bb] = [q, n];
          }
          const jog = r2(best * it.jd) || undefined;
          const u = h ? 1 : 0;
          const at = (q: Vec2) => (u ? v.py + (q[1] - v.y0) * v.s : v.px + (q[0] - v.x0) * v.s);
          const offset = r2(pos(s.sg, p.d) - at(it.a.a));
          const same0 = Math.abs(offset - it.a.offset) < 0.05 && (jog ?? 0) === (it.a.jog ?? 0);
          if (same0 && it.a.pack === v.s) continue;
          const i = out.findIndex((a) => a.id === it.a.id);
          const { jog: _j, ...rest } = it.a;
          void _j;
          out[i] = { ...rest, offset, ...(jog ? { jog } : {}), pack: v.s, ...(it.a.auto ? { placed: "pack" } : {}) } as DrawingAnnotation;
          if (!same0) moved++;
        }
      }
    }
  }
  return { anns: out, needs, moved };
}

/** list s jiným měřítkem: řady, které rozmístilo dokótování, znovu od obrysu (strany zůstanou) */
export function repackScaled(views: readonly PlacedView[], anns: DrawingAnnotation[]): DrawingAnnotation[] {
  const old = new Set(anns.filter((a) => a.type === "dim" && a.pack !== undefined && packable(a) && views.some((v) => v.key === a.view && Math.abs(v.s - a.pack!) > 1e-9)).map((a) => a.view));
  if (!old.size) return anns;
  const res = { views, scaleValue: Math.max(...views.map((v) => v.s)), texts: [], polys: [], balloons: [], sheet: { name: "A3", w: 420, h: 297 } } as unknown as DrawingResult;
  return packRows(res, anns, { stay: true }, old).anns;
}

/** úsečka protíná obdélník */
function crosses(p: Vec2, q: Vec2, b: Bx): boolean {
  let [t0, t1] = [0, 1];
  for (const i of [0, 1] as const) {
    const d = q[i] - p[i];
    const [l, h] = [b[i], b[i + 2]];
    if (Math.abs(d) < 1e-9) {
      if (p[i] <= l || p[i] >= h) return false;
      continue;
    }
    const [a, c] = [(l - p[i]) / d, (h - p[i]) / d].sort((x, y) => x - y);
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 >= t1) return false;
  }
  return true;
}

/** některá řada kót leží mimo tisknutelnou plochu */
function outside(res: DrawingResult, anns: readonly DrawingAnnotation[]): boolean {
  const F = res.frameRect;
  if (!F) return false;
  const ids = new Set(anns.filter(packable).map((a) => `dim:${a.id}`));
  return withAnnotations(res, [...anns]).polys.some((p) => p.u && ids.has(p.u) && p.pts.some((q) => q[0] < F.x || q[1] < F.y || q[0] > F.x + F.w || q[1] > F.y + F.h));
}

export type LaidRows = { anns: DrawingAnnotation[]; opts: Partial<DrawingOptions>; res: DrawingResult; /** co se kvůli místu změnilo */ how: "rows" | "views" | "scale" | "sheet"; bad: number };
const FORMATS = ["A4", "A3", "A2", "A1", "A0"] as const;

/**
 * Řady kót `anns` na listu: výsledek s nejmenším zásahem, ve kterém nic neleží mimo rám ani přes jiný pohled. `null` = dosavadní
 * rozmístění je stejně dobré nebo lepší.
 */
export async function layoutRows(compute: (o: Partial<DrawingOptions>) => Promise<DrawingResult>, res: DrawingResult, opts: Partial<DrawingOptions>, anns0: readonly DrawingAnnotation[]): Promise<LaidRows | null> {
  const score = (r: DrawingResult, a: DrawingAnnotation[]) => rowHits(r, a).length * 3 + overlapsAll(withAnnotations(r, a));
  const now = score(res, [...anns0]);
  let best: LaidRows | null = null;
  const take = (x: LaidRows) => {
    if (!best || x.bad < best.bad) best = x;
    return x.bad === 0;
  };
  const whole = (r: DrawingResult | null): r is DrawingResult => !!r && !(r.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost") && res.views.every((v) => r.views.some((w) => w.key === v.key));
  const tryAt = async (r: DrawingResult, o: Partial<DrawingOptions>, how: LaidRows["how"]): Promise<boolean> => {
    const a = packRows(r, anns0, { caps: true });
    if (take({ anns: a.anns, opts: o, res: r, how, bad: score(r, a.anns) })) return true;
    // vyvážené řady a místo pro ně mezi pohledy
    for (const caps of [false, true]) {
      const b = caps ? a : packRows(r, anns0);
      const pads: Pads = {};
      for (const [key, p] of Object.entries(b.needs)) pads[key] = p;
      const o2 = { ...o, rowPads: pads };
      const q = await compute(o2).catch((e) => quiet(e, "rows-pack.compute", null));
      if (!whole(q) || Math.abs(q.scaleValue - r.scaleValue) > 1e-9 || q.sheet.name !== r.sheet.name) continue;
      for (const c of [false, true]) {
        const d = packRows(q, anns0, { caps: c });
        if (take({ anns: d.anns, opts: o2, res: q, how: how === "rows" ? "views" : how, bad: score(q, d.anns) })) return true;
      }
    }
    return false;
  };
  const done = async (): Promise<LaidRows | null> => {
    if (await tryAt(res, opts, "rows")) return best;
    const auto = !opts.scale || opts.scale === "auto";
    const hits = () => !best || rowHits(best.res, best.anns).length > 0;
    if (auto && hits()) {
      for (const s of STANDARD_SCALES.filter((x) => x < res.scaleValue - 1e-9).slice(0, 2)) {
        const o = { ...opts, scale: s, rowPads: undefined } as Partial<DrawingOptions>;
        const r = await compute(o).catch((e) => quiet(e, "rows-pack.compute", null));
        if (whole(r) && (await tryAt(r, o, "scale"))) return best;
        if (!hits()) return best;
      }
    }
    // zadaný formát i měřítko platí, dokud řady leží aspoň uvnitř rámu – o překryvu pak řekne kontrola listu s ověřenou radou
    const offPaper = () => !best || outside(best.res, best.anns);
    if (!auto && opts.sheet && opts.sheet !== "auto" && !offPaper()) return best;
    const i = FORMATS.indexOf(res.sheet.name as (typeof FORMATS)[number]);
    if (i >= 0 && hits())
      for (const n of FORMATS.slice(i + 1, i + 3)) {
        const o = { ...opts, sheet: n, scale: res.scaleValue, rowPads: undefined } as Partial<DrawingOptions>;
        const r = await compute(o).catch((e) => quiet(e, "rows-pack.compute", null));
        if (whole(r) && (await tryAt(r, o, "sheet"))) return best;
        if (!hits()) return best;
      }
    return best;
  };
  const w = await done();
  return w && (w.bad < now || (w.bad === now && (w.how === "rows" || w.how === "views"))) ? w : null;
}

/** co program kvůli řadám kót na listu změnil (protokol) */
export const laidText = (l: LaidRows): string =>
  l.how === "rows"
    ? tr("  řady kót rozmístěny po stejném rozestupu mimo obrys")
    : l.how === "views"
      ? tr("  řady kót rozmístěny po stejném rozestupu mimo obrys, pohledy se kvůli nim rozestoupily")
      : l.how === "scale"
        ? tr("ℹ kóty by se kolem pohledů nevešly – měřítko listu změněno na {0}", scaleLabel(l.res.scaleValue))
        : tr("ℹ kóty by se kolem pohledů nevešly – formát listu změněn na {0}", l.res.sheet.name);
