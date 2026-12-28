/**
 * Vlna 27 (RZ27-06) – rozvin pro dílnu: obrys z úseček a oblouků, otvory, šev s přídavkem, očíslované čáry stáčení a ohybů,
 * rozměry přístřihu a kontrola, jestli se vejde na tabuli. Bez OCCT.
 */
import { tr } from "../i18n";
import type { Vec2 } from "../types";
import { box2, curvePoints, d2, fitCurve, fitsSheet, flattenStrip, foldAngles, minRect, offsetLeft, poseStrip, polyArea, polyLen2, stripArea, v3, type Curve } from "./geom";
import { buildShape, type Built, type Piece } from "./shapes";
import { clean, fmt, isRound, type Clean } from "./spec";
import { noteBug } from "../w28hlaseni/quiet";

/** přesnost obrysu (nahrazení úsečkami a oblouky) [mm] */
export const OUTLINE_TOL = 0.01;

export type BendLine = { n: number; a: Vec2; b: Vec2; /** úhel natočení na čáře [°], + = okraje od pozorovatele */ angle: number; kind: "roll" | "bend"; /** vzdálenost od levého švu po dolní hraně */ at: number; len: number };
export type FlatPart = {
  piece: Piece;
  name: string;
  count: number;
  /** vystřihnout: uzavřený obrys včetně přídavků, otvory */
  cut: Curve;
  holes: Curve[];
  /** čára švu pod přídavkem (kam dosedne druhá hrana / kde se ohne zámek) */
  seams: Curve[];
  lines: BendLine[];
  /** obrys jako body (náhled) */
  poly: Vec2[];
  w: number;
  h: number;
  rect: { w: number; h: number; deg: number };
  /** plocha bez přídavků [mm²] */
  area: number;
  fits: boolean;
};
export type Development = {
  c: Clean;
  built: Built;
  parts: FlatPart[];
  exact: boolean;
  dev: number;
  notes: string[];
  warnings: string[];
  /** celková plocha plechu včetně přídavků [mm²] */
  area: number;
};

const clean2 = (p: Vec2[]) => p.filter((q, i) => !i || d2(q, p[i - 1]) > 1e-7);

/** čáry stáčení / ohybu podle celkového natočení: v rovině žádná, v ohybu po stejných úhlech */
export function bendLines(pc: Piece, perTurn: number): BendLine[] {
  const { strip, flat } = pc;
  if (strip.length < 3) return [];
  const f = foldAngles(strip);
  const aLen = [0];
  for (let i = 1; i < flat.length; i++) aLen.push(aLen[i - 1] + d2(flat[i - 1].a, flat[i].a));
  const total = aLen[aLen.length - 1] + polyLen2(flat.map((x) => x.b));
  const wide = (i: number) => i >= 0 && i + 1 < strip.length && v3.dist(strip[i].a, strip[i + 1].a) + v3.dist(strip[i].b, strip[i + 1].b) > 0.02 * total;
  const step = (2 * Math.PI) / perTurn;
  const out: Omit<BendLine, "n">[] = [];
  const push = (i: number, ang: number, kind: "roll" | "bend") => {
    const l = d2(flat[i].a, flat[i].b);
    if (l > 1e-6) out.push({ a: flat[i].a, b: flat[i].b, angle: (ang * 180) / Math.PI, kind, at: aLen[i], len: l });
  };
  const smooth = !strip.some((_, i) => wide(i));
  if (smooth) {
    // hladký plášť: dílky po obvodu od švu ke švu (0 … n) – u válce a kužele stejně široké
    const tot = f.reduce((s, x) => s + Math.abs(x), 0) + Math.abs(f[1] ?? 0);
    const m = pc.kind === "gore" ? Math.max(2, Math.round((perTurn * tot) / (2 * Math.PI))) : Math.max(1, Math.round(tot / step));
    let acc = 0;
    let j = 1;
    push(0, 0, "roll");
    for (let i = 1; i < strip.length - 1; i++) {
      acc += Math.abs(f[i]);
      if (j < m && acc >= (tot * j) / m - 1e-9) {
        push(i, tot / m, "roll");
        while (j < m && acc >= (tot * j) / m - 1e-9) j++;
      }
    }
    push(strip.length - 1, 0, "roll");
    return (pc.kind === "gore" ? out.slice(1, -1) : out).map((x, n) => ({ ...x, n: pc.kind === "gore" ? n + 1 : n }));
  }
  // přechod: ohyby jen v rozích / obloucích mezi rovnými plochami, stejný úhel na každé čáře úseku
  for (let i = 1; i < strip.length - 1; ) {
    let e = i;
    while (e < strip.length - 1 && !wide(e)) e++;
    const last = Math.min(e, strip.length - 2);
    let sum = 0;
    for (let k = i; k <= last; k++) sum += f[k];
    if (Math.abs(sum) > 1e-4) {
      const m = Math.max(1, Math.round(Math.abs(sum) / step));
      const one = Math.max(...f.slice(i, last + 1).map(Math.abs)) > Math.abs(sum) * 0.6;
      const cnt = one ? 1 : m;
      let acc = 0;
      let j = 0;
      for (let k = i; k <= last && j < cnt; k++) {
        acc += f[k];
        while (j < cnt && Math.abs(acc) >= (Math.abs(sum) * (j + 0.5)) / cnt - 1e-12) {
          push(k, sum / cnt, "bend");
          j++;
        }
      }
    }
    i = e + 1;
  }
  return out.map((x, n) => ({ ...x, n: n + 1 }));
}

function flatPart(c: Clean, pc: Piece): FlatPart {
  if (pc.kind === "disc") {
    const R = pc.disc!;
    const cut: Curve = { pts: [[-R, 0], [R, 0], [-R, 0]], bulges: [1, 1] };
    const poly = curvePoints(cut, 0.05);
    return { piece: pc, name: pc.name, count: pc.count, cut, holes: [], seams: [], lines: [], poly, w: 2 * R, h: 2 * R, rect: { w: 2 * R, h: 2 * R, deg: 0 }, area: Math.PI * R * R, fits: fitsSheet(poly, c.p.sheetW, c.p.sheetH) };
  }
  const f = pc.flat;
  // obrys proti směru hodin: dolní hrana doprava, pravý konec nahoru, horní zpět, levý dolů
  const side = {
    a: clean2(f.map((x) => x.a)),
    end: [f[f.length - 1].a, f[f.length - 1].b],
    b: clean2(f.map((x) => x.b).reverse()),
    start: [f[0].b, f[0].a],
  };
  const w = c.p.seamW;
  const kind = c.c.seam;
  // přeplátování: přídavek na jedné hraně; zámek: jednou šířka na jedné, dvakrát na druhé hraně
  const add = { a: 0, b: 0, start: 0, end: 0 };
  const pair: [keyof typeof add, keyof typeof add] = pc.kind === "gore" ? ["a", "b"] : ["end", "start"];
  if (kind !== "butt" && w > 0) {
    if (pc.sides[pair[0]] === "seam") add[pair[0]] = kind === "lap" ? w : 2 * w;
    if (pc.sides[pair[1]] === "seam") add[pair[1]] = kind === "lap" ? 0 : w;
  }
  const loop: Curve = { pts: [], bulges: [] };
  const seams: Curve[] = [];
  const put = (cv: Curve) => {
    if (!loop.pts.length) loop.pts.push(cv.pts[0]);
    else if (d2(loop.pts[loop.pts.length - 1], cv.pts[0]) > 1e-6) (loop.pts.push(cv.pts[0]), loop.bulges.push(0));
    cv.bulges.forEach((b, i) => (loop.pts.push(cv.pts[i + 1]), loop.bulges.push(b)));
  };
  for (const k of ["a", "end", "b", "start"] as const) {
    const p = side[k];
    if (p.length < 2 || polyLen2(p) < 1e-6) continue;
    const cv = fitCurve(p, OUTLINE_TOL);
    if (!add[k]) {
      put(cv);
      continue;
    }
    seams.push(cv);
    if (kind === "lock" && add[k] === 2 * w) seams.push(fitCurve(offsetLeft(p, -w), OUTLINE_TOL));
    put({ pts: [p[0]], bulges: [] });
    put(fitCurve(offsetLeft(p, -add[k]), OUTLINE_TOL));
    put({ pts: [p[p.length - 1]], bulges: [] });
  }
  if (d2(loop.pts[0], loop.pts[loop.pts.length - 1]) > 1e-6) (loop.pts.push(loop.pts[0]), loop.bulges.push(0));
  const poly = curvePoints(loop, 0.05);
  const [lo, hi] = box2(poly);
  const holes = pc.holes.map((h) => fitCurve(h.p2, OUTLINE_TOL));
  const own = polyArea([...side.a, ...side.b]);
  return {
    piece: pc,
    name: pc.name,
    count: pc.count,
    cut: loop,
    holes,
    seams,
    lines: bendLines(pc, c.p.lines),
    poly,
    w: hi[0] - lo[0],
    h: hi[1] - lo[1],
    rect: minRect(poly),
    area: Math.abs(own) - pc.holes.reduce((s, h) => s + Math.abs(polyArea(h.p2)), 0),
    fits: fitsSheet(poly, c.p.sheetW, c.p.sheetH),
  };
}

/** rozvin tvaru: díly, varování a pravdivé označení přesnosti; nesmyslný vstup = česká chyba */
export function develop(data: Record<string, unknown>): Development {
  const c = clean(data);
  const built = buildShape(c);
  const parts = built.pieces.map((p) => flatPart(c, p));
  for (const p of parts) if (![p.w, p.h, p.area, ...p.poly.flat()].every(Number.isFinite) || !(p.area > 0)) throw new Error(tr("Rozvin tohoto tvaru se nepodařilo spočítat – zkontrolujte rozměry."));
  const warnings: string[] = [];
  const bad = parts.filter((p) => !p.fits);
  if (bad.length) warnings.push(tr("Na tabuli {0} × {1} mm se nevejde: {2}. {3}", fmt(c.p.sheetW), fmt(c.p.sheetH), bad.map((p) => `${p.name} (${fmt(p.rect.w, 0)} × ${fmt(p.rect.h, 0)})`).join(", "), advice(c, parts)));
  return { c, built, parts, exact: built.exact, dev: built.dev, notes: built.notes, warnings, area: parts.reduce((s, p) => s + Math.abs(polyArea(p.poly)) * p.count, 0) };
}

/** návrh dělení, aby se díly vešly na tabuli */
function advice(c: Clean, parts: FlatPart[]): string {
  const spin = parts.some((p) => p.piece.kind === "disc");
  if (spin) return tr("Zvolte větší tabuli nebo svislé dílky.");
  if (parts[0].piece.kind === "gore") {
    const L = Math.max(...parts.map((p) => p.h));
    if (L <= Math.max(c.p.sheetW, c.p.sheetH)) {
      for (let n = (parts[0].count ?? 3) + 1; n <= 200; n++) if (tryFit({ ...rawOf(c), n })) return tr("Navrhuji {0} dílků.", n);
    }
    return tr("Dílek rozdělte po délce na {0} částí nebo zvolte vodorovné pásy.", Math.max(2, Math.ceil(L / Math.max(c.p.sheetW, c.p.sheetH))));
  }
  for (let k = c.p.parts + 1; k <= 24; k++) if (tryFit({ ...rawOf(c), parts: k })) return tr("Navrhuji rozdělit po obvodu na {0} kusů.", k);
  return isRound(c.shape) ? tr("Zvolte víc pásů nebo větší tabuli.") : tr("Ani dělení po obvodu nestačí – zvolte větší tabuli nebo tvar rozdělte na výšku.");
}
export const rawOf = (c: Clean): Record<string, unknown> => ({ shape: c.shape, ...c.p, ...c.c, points: c.points });
function tryFit(data: Record<string, unknown>): boolean {
  try {
    const c = clean(data);
    return buildShape(c).pieces.every((p) => flatPart(c, p).fits);
  } catch (bug0) {
    noteBug(bug0, "develop.tryFit");
    return false;
  }
}

export type Check = { /** největší chyba polohy po zpětném stočení rozvinu [mm] */ roll: number; /** největší rozdíl délek hran rozvin × prostor [mm] */ edges: number; /** poměrná chyba plochy */ area: number };
/** kontrola rozvinu: stočí ho zpět do prostoru a porovná s tvarem (délky hran a plocha zvlášť) */
export function verify(dv: Development): Check {
  const out: Check = { roll: 0, edges: 0, area: 0 };
  for (const p of dv.parts) {
    const { strip, flat, kind } = p.piece;
    if (kind === "disc") continue;
    // nezávislý rozvin po trojúhelnících se musí shodnout s rozvinem dílu (vzorec) ve vzdálenostech
    const tri = flattenStrip(strip);
    const len = (q: Vec2[]) => polyLen2(q);
    for (const s of ["a", "b"] as const) out.edges = Math.max(out.edges, Math.abs(len(flat.map((x) => x[s])) - len(tri.map((x) => x[s]))));
    const pose = poseStrip(strip, flat, 1);
    pose.forEach((r, i) => (out.roll = Math.max(out.roll, v3.dist(r.a, strip[i].a), v3.dist(r.b, strip[i].b))));
    const A = stripArea(strip);
    const F = Math.abs(polyArea([...flat.map((x) => x.a), ...flat.map((x) => x.b).reverse()]));
    out.area = Math.max(out.area, Math.abs(F - A) / A);
  }
  return out;
}
