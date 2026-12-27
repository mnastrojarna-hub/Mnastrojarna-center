/**
 * Plechové díly – čistá 2D část (bez OCCT): parametry plechu, výpočet rozvinu (flat pattern) z historie prvků,
 * export rozvinu do DXF/SVG a tabulka ohybů. Používá ji jádro (prvek „Rozvinout“) i UI (akce exportu).
 *
 * Rozvin se počítá analyticky: základní plech = obrys skici, každý ohyb z hrany / lem přidá k obrysu obdélník
 * o délce BA + L (BA = π/180 · úhel · (R + K·t)), ohyb podle čáry jen přidá čáry ohybu. Panely (rovinné části plechu)
 * si pamatují svůj 3D rámec, aby šlo hranu vybranou v modelu najít a zobrazit ve 2D rozvinu.
 */
import { cadLocale, tr } from "../i18n";
import { cross, norm, planeBasis, toWorld } from "../defaults";
import { arcPoints, circleFrom3, findLoops, pointInPolygon, type Loop, type Seg } from "../sketch";
import type { CadDoc, Feature, SketchEntity, SketchPlane, Vec2, Vec3 } from "../types";
import { flatForms, formTableLines, formsDxf, formsSvg, type FlatForm, type FormCtx } from "./sheetmetal-flat-forms";

export type SheetParams = { t: number; r: number; k: number };
export const DEFAULT_SHEET: SheetParams = { t: 2, r: 2, k: 0.44 };

/** Bend allowance (délka neutrální vrstvy v ohybu) – ISO/DIN praxe s K-faktorem. */
export const bendAllowance = (angleDeg: number, r: number, t: number, k: number) => (Math.PI / 180) * Math.abs(angleDeg) * (r + k * t);

export type ExtF = Extract<Feature, { type: "ext" }>;
const isSheet = (f: Feature, ext: string): f is ExtF => f.type === "ext" && f.ext === ext;
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Parametry plechu platné pro prvek na indexu `index` (poslední Základní plech / Parametry plechu před ním). */
export function sheetParamsAt(doc: CadDoc, index: number): SheetParams {
  let p = { ...DEFAULT_SHEET };
  for (let i = 0; i < Math.min(index, doc.features.length); i++) {
    const f = doc.features[i];
    if (f.suppressed || f.type !== "ext") continue;
    if (f.ext === "sheet.base" || f.ext === "sheet.params") p = { t: num(f.data.t, p.t), r: num(f.data.r, p.r), k: num(f.data.k, p.k) };
  }
  return p;
}

/** Poloměr ohybu prvku (0 = výchozí z parametrů plechu). */
export const bendRadius = (data: Record<string, unknown>, p: SheetParams) => {
  const r = num(data.radius, 0);
  return r > 0 ? r : p.r;
};

/**
 * Číselné hodnoty ohybu z hrany / lemu, se kterými počítá stavba, když v datech chybí (starší dokumenty: kapka bez úhlu
 * uzavření, lem bez délky…). Formulář je ukáže stejně – jinak by pole ukázalo 0 a stavba počítala s jinou hodnotou.
 */
export function flangeDefaults(hem: boolean, p: SheetParams): Record<string, number> {
  return hem ? { length: 10, radius: 0, closeAngle: 30 } : { length: 20, angle: 90, radius: 0, reliefWidth: p.t, reliefDepth: 0 };
}
/** Hodnota číselného pole formuláře ohybu / lemu: uložená, jinak ta, se kterou počítá stavba (`flangeDefaults`), jinak 0. */
export function flangeNumber(ext: string, key: string, data: Record<string, unknown>, p: SheetParams): number {
  const v = data[key];
  return typeof v === "number" && Number.isFinite(v) ? v : (flangeDefaults(ext === "sheet.hem", p)[key] ?? 0);
}

/**
 * Ohyb z hrany / lem: úhel, vnitřní poloměr a délka rovné příruby (ramene). Jádro (sheetmetal.ts) i rozvin počítají stejně.
 * Lem: otevřený = 180° s poloměrem, uzavřený = 180° s malým poloměrem (0,1·t), kapka = 180° + úhel uzavření s poloměrem a
 * rameno, které se vrací šikmo k plechu a končí těsně nad ním (mezera max(0,01; 0,05·t) mm) – délka ramene se dopočítá.
 */
export function flangeGeometry(data: Record<string, unknown>, p: SheetParams, hem: boolean): { angle: number; R: number; length: number } {
  const dflt = flangeDefaults(hem, p);
  if (!hem) return { angle: num(data.angle, dflt.angle), R: bendRadius(data, p), length: num(data.length, dflt.length) };
  if (data.kind === "teardrop") {
    const R = bendRadius(data, p);
    const phi = num(data.closeAngle, dflt.closeAngle);
    if (!(phi >= 5 && phi <= 90)) throw new Error(tr("Úhel uzavření kapky musí být 5–90° (zadáno {0}°).", phi));
    const a = (phi * Math.PI) / 180;
    const gap = Math.max(0.01, 0.05 * p.t);
    // vnitřní plocha ramene klesá od konce oblouku (výška R + R·cos φ nad plechem) se sklonem φ → k mezerě nad plechem
    const length = Math.max(0, (R * (1 + Math.cos(a)) - gap) / Math.sin(a));
    return { angle: 180 + phi, R, length };
  }
  return { angle: 180, R: data.kind === "closed" ? Math.max(0.05, 0.1 * p.t) : bendRadius(data, p), length: num(data.length, dflt.length) };
}

/**
 * Úleva ohybu z dat prvku: šířka (výchozí t) a hloubka za začátek ohybu (0 = automaticky tloušťka plechu); null = bez úlevy.
 * Platí pro obě polohy materiálu (Ohyb vně i Materiál uvnitř); lem úlevu nemá.
 */
export function flangeRelief(d: Record<string, unknown>, t: number): { rw: number; rd: number } | null {
  if (!d.relief || d.relief === "none") return null;
  const rw = num(d.reliefWidth, t);
  const rd = num(d.reliefDepth, 0);
  if (!(rw > 0)) throw new Error(tr("Šířka úlevy musí být kladná."));
  if (rd < 0) throw new Error(tr("Hloubka úlevy nesmí být záporná (0 = tloušťka plechu)."));
  return { rw, rd: rd > 0 ? rd : t };
}

export function baseFeatureIndex(doc: CadDoc, before = doc.features.length): number {
  for (let i = 0; i < Math.min(before, doc.features.length); i++) if (!doc.features[i].suppressed && isSheet(doc.features[i], "sheet.base")) return i;
  return -1;
}

// ---------------- geometrie panelů ----------------

type Affine2 = { o: Vec2; x: Vec2; y: Vec2 };
type Frame3 = { O: Vec3; X: Vec3; Y: Vec3; N: Vec3 };
type Region = { a: Vec2; w: Vec2; min?: number; max?: number };
/** `outline` = obrys panelu v rozvinu (pro křížový zlom) */
type Panel = { id: string; frame: Frame3; toFlat: Affine2; regions: Region[]; outline?: Vec2[]; /** celá část rozvinu, ze které panel je (obrys základny, obdélník příruby) */ dom: Seg[]; /** poloroviny, které z ní panel vymezují (ohyby podle čáry) */ clips: Region[] };
export type FlatPanel = Panel;
/** Ohyb v prostoru i v rozvinu: střed `C`, osa `u`, směr ven `w`, k vnitřku ohybu `n`; `a` = bod rozvinu pro C, `u2` / `w2` směry v rozvinu. */
export type FlatZone = { C: Vec3; u: Vec3; w: Vec3; n: Vec3; R: number; angle: number; ba: number; from: number; to: number; a: Vec2; u2: Vec2; w2: Vec2; /** panely po obou stranách */ panels: string[] };
/** Co z plechu odebral prvek, který rozvin sám nezná (díra, vysunutí ubrat, pole…) – počítá jádro z těles (sheetmetal-flat-kernel.ts). Co rozvinout nejde, skončí chybou. */
export type FlatCutter = ((a: { index: number; f: Feature; baseIndex: number; panels: FlatPanel[]; zones: FlatZone[]; outer: Seg[]; holes: Seg[][]; t: number; k: number }) => Promise<{ outer: Seg[]; holes: Seg[][]; warnings: string[] }>) & {
  /** odečte smyčky z obrysu rozvinu (úlevy ohybu); null = nezbyl by jeden souvislý plech */
  subtract?: (outer: Seg[], holes: Seg[][], loops: Seg[][]) => { outer: Seg[]; holes: Seg[][] } | null;
  /** o kolik mm³ prvek `index` změnil objem plechu v modelu (kontrola, že rozvin odpovídá) */
  volumeStep?: (index: number, baseIndex: number) => Promise<number>;
};

export type FlatBend = { n: number; feature: string; a: Vec2; b: Vec2; a2: Vec2; b2: Vec2; angle: number; radius: number; ba: number; dir: "up" | "down" };
export type FlatLayout = {
  outer: Seg[];
  holes: Seg[][];
  bends: FlatBend[];
  t: number;
  warnings: string[];
  basePlane: SketchPlane;
  baseDirection: "normal" | "reverse" | "symmetric";
  bbox: [Vec2, Vec2];
  /** tvářecí nástroje a křížové zlomy (vrstva FORM – nerozvíjejí se) */
  forms: FlatForm[];
};
export type EdgeGeom = { a: Vec3; b: Vec3 };
/** Kdo umí určit hranu (featureIndex = index prvku ohybu, edgeIndex = index hrany v tělese před prvkem). */
export type EdgeResolver = (featureIndex: number, edgeIndex: number) => Promise<EdgeGeom | null> | EdgeGeom | null;
/** Rovina plochy tělesa před prvkem (počátek na ploše, vnější normála) – pro tvářecí nástroje a křížový zlom. */
export type FaceGeom = { origin: Vec3; normal: Vec3 };
export type FaceResolver = (featureIndex: number, faceIndex: number) => Promise<FaceGeom | null> | FaceGeom | null;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const d2 = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const flatOf = (m: Affine2, p: Vec2): Vec2 => [m.o[0] + m.x[0] * p[0] + m.y[0] * p[1], m.o[1] + m.x[1] * p[0] + m.y[1] * p[1]];
const flatVec = (m: Affine2, v: Vec2): Vec2 => [m.x[0] * v[0] + m.y[0] * v[1], m.x[1] * v[0] + m.y[1] * v[1]];
/** inverzní převod směru z rozvinu do lokálních souřadnic panelu */
function localVec(m: Affine2, v: Vec2): Vec2 {
  const det = m.x[0] * m.y[1] - m.x[1] * m.y[0] || 1;
  return [(v[0] * m.y[1] - v[1] * m.y[0]) / det, (m.x[0] * v[1] - m.x[1] * v[0]) / det];
}
const det2 = (m: Affine2) => m.x[0] * m.y[1] - m.x[1] * m.y[0];
const local3 = (fr: Frame3, p: Vec3): Vec3 => {
  const d = sub(p, fr.O);
  return [dot(d, fr.X), dot(d, fr.Y), dot(d, fr.N)];
};
const world3 = (fr: Frame3, p: Vec2): Vec3 => add(fr.O, add(mul(fr.X, p[0]), mul(fr.Y, p[1])));
const unit2 = (v: Vec2): Vec2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};
/** Rodriguesova rotace vektoru kolem osy `u` o úhel (°) */
function rotVec(v: Vec3, u: Vec3, deg: number): Vec3 {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const uxv = cross(u, v);
  const k = dot(u, v) * (1 - c);
  return [v[0] * c + uxv[0] * s + u[0] * k, v[1] * c + uxv[1] * s + u[1] * k, v[2] * c + uxv[2] * s + u[2] * k];
}

/** Smyčky skici → segmenty (kružnice jako dva oblouky). */
export function loopSegs(l: Loop): Seg[] {
  if (l.kind === "segs") return l.segs.map((s) => ({ ...s }));
  const { cx, cy, r } = l;
  return [
    { kind: "arc", a: [cx + r, cy], m: [cx, cy + r], b: [cx - r, cy] },
    { kind: "arc", a: [cx - r, cy], m: [cx, cy - r], b: [cx + r, cy] },
  ];
}
export function segsPolygon(segs: Seg[]): Vec2[] {
  const pts: Vec2[] = [];
  for (const s of segs) {
    if (s.kind === "line") pts.push(s.a);
    else pts.push(...arcPoints(s.a, s.m, s.b, 12).slice(0, -1));
  }
  return pts;
}
export function polygonArea(p: Vec2[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
const mapSeg = (s: Seg, f: (p: Vec2) => Vec2): Seg => (s.kind === "line" ? { kind: "line", a: f(s.a), b: f(s.b) } : { kind: "arc", a: f(s.a), m: f(s.m), b: f(s.b) });

/** Skica → vnější obrys + díry (největší smyčka = obrys). */
export function sketchLoops(entities: SketchEntity[]): { outer: Seg[]; holes: Seg[][] } {
  const { loops } = findLoops(entities.filter((e) => !e.construction));
  if (!loops.length) throw new Error(tr("Skica plechu neobsahuje uzavřený profil."));
  const ranked = loops.map((l) => ({ l, area: Math.abs(polygonArea(segsPolygon(loopSegs(l)))) })).sort((a, b) => b.area - a.area);
  return { outer: loopSegs(ranked[0].l), holes: ranked.slice(1).map((x) => loopSegs(x.l)) };
}

function lineEntity(entities: SketchEntity[]): [Vec2, Vec2] {
  for (const e of entities) {
    if (e.type === "line") return [e.a, e.b];
    if (e.type === "polyline" && e.points.length >= 2) return [e.points[0], e.points[1]];
  }
  throw new Error(tr("Skica ohybu musí obsahovat úsečku (čáru ohybu)."));
}

// ---------------- výpočet rozvinu ----------------

type Ctx = { doc: CadDoc; outer: Seg[]; holes: Seg[][]; bends: FlatBend[]; panels: Panel[]; zones: FlatZone[]; warnings: string[]; t: number; tol: number; forms: FlatForm[] };

function findPanel(ctx: Ctx, pts: Vec3[], within = false, tolN = ctx.tol): { panel: Panel; onTop: boolean } | null {
  for (let i = ctx.panels.length - 1; i >= 0; i--) {
    const p = ctx.panels[i];
    const ls = pts.map((q) => local3(p.frame, q));
    const top = ls.every((l) => Math.abs(l[2]) < tolN);
    const bottom = ls.every((l) => Math.abs(l[2] + ctx.t) < tolN);
    const inside = within && ls.every((l) => l[2] <= tolN && l[2] >= -ctx.t - tolN);
    if (!top && !bottom && !inside) continue;
    const ok = ls.every((l) => {
      const fp = flatOf(p.toFlat, [l[0], l[1]]);
      return p.regions.every((rg) => {
        const v = rg.w[0] * (fp[0] - rg.a[0]) + rg.w[1] * (fp[1] - rg.a[1]);
        return (rg.min == null || v >= rg.min - ctx.tol) && (rg.max == null || v <= rg.max + ctx.tol);
      });
    });
    if (ok) return { panel: p, onTop: top };
  }
  return null;
}

/**
 * Výřez přes okraj (rohová úleva na vrcholu, zářez): obrys z úseček minus konvexní tvar C (mnohoúhelník z úseček, nebo
 * kružnice). Kde obrys vstoupí do C, pokračuje po hranici C proti směru obrysu až k místu, kde z C vystoupí. Vrací nový
 * obrys, nebo null (obrys má oblouky, C není konvexní, C obrys neprotíná) – pak se výřez kreslí jako samostatná křivka.
 */
export function notchOuter(outer: Seg[], hole: Seg[]): Seg[] | null {
  if (outer.some((s) => s.kind !== "line") || outer.length < 3) return null;
  const P = outer.map((s) => s.a);
  const ccwP = polygonArea(P) > 0;
  let C: { kind: "poly"; v: Vec2[] } | { kind: "circle"; c: Vec2; r: number };
  if (hole.every((s) => s.kind === "line")) {
    let v = dropCollinear(hole.map((s) => s.a));
    if (v.length < 3) return null;
    if (polygonArea(v) < 0) v = v.slice().reverse();
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = v[(i + 1) % v.length], c = v[(i + 2) % v.length];
      if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-9) return null;
    }
    C = { kind: "poly", v };
  } else {
    const s0 = hole[0];
    const circ = s0.kind === "arc" ? circleFrom3(s0.a, s0.m, s0.b) : null;
    if (!circ || hole.some((s) => s.kind !== "arc" || Math.abs(d2(s.a, circ.c) - circ.r) > 1e-6 || Math.abs(d2(s.b, circ.c) - circ.r) > 1e-6)) return null;
    C = { kind: "circle", c: circ.c, r: circ.r };
  }
  const eps = 1e-9;
  /** úsek a→b uvnitř C jako interval parametru [t0, t1] (nebo null) */
  const inside = (a: Vec2, b: Vec2): [number, number] | null => {
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    if (C.kind === "circle") {
      const f: Vec2 = [a[0] - C.c[0], a[1] - C.c[1]];
      const A = d[0] * d[0] + d[1] * d[1], B = 2 * (f[0] * d[0] + f[1] * d[1]), Cc = f[0] * f[0] + f[1] * f[1] - C.r * C.r;
      const disc = B * B - 4 * A * Cc;
      if (disc <= 0 || A < eps) return null;
      const t0 = Math.max(0, (-B - Math.sqrt(disc)) / (2 * A)), t1 = Math.min(1, (-B + Math.sqrt(disc)) / (2 * A));
      return t1 - t0 > 1e-7 ? [t0, t1] : null;
    }
    let t0 = 0, t1 = 1;
    const v = C.v;
    for (let i = 0; i < v.length; i++) {
      const p = v[i], q = v[(i + 1) % v.length];
      const n: Vec2 = [q[1] - p[1], p[0] - q[0]]; // vnější normála (C proti směru hodinek)
      const num = n[0] * (a[0] - p[0]) + n[1] * (a[1] - p[1]);
      const den = n[0] * d[0] + n[1] * d[1];
      if (Math.abs(den) < eps) {
        if (num > 0) return null;
        continue;
      }
      const t = -num / den;
      if (den < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
    return t1 - t0 > 1e-7 ? [t0, t1] : null;
  };
  const at = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // obrys rozdělený na úseky vně C; vstupy/výstupy z C se spojí po hranici C
  type Ev = { p: Vec2; enter: boolean };
  const pieces: (Vec2 | Ev)[] = [];
  let crossings = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const iv = inside(a, b);
    pieces.push(a);
    if (!iv) continue;
    if (iv[0] > 1e-7) (pieces.push({ p: at(a, b, iv[0]), enter: true }), crossings++);
    if (iv[1] < 1 - 1e-7) (pieces.push({ p: at(a, b, iv[1]), enter: false }), crossings++);
  }
  if (!crossings) return null;
  // začátek na výstupu z C, aby úseky šly vně – vrcholy uvnitř C se vypustí
  const start = pieces.findIndex((x) => !Array.isArray(x) && !(x as Ev).enter);
  if (start < 0) return null;
  const seq = [...pieces.slice(start), ...pieces.slice(0, start)];
  const pathOnC = (e: Vec2, x: Vec2): Seg[] => {
    // po hranici C proti směru obrysu (obrys CCW → C po směru hodinek)
    const cw = ccwP;
    if (C.kind === "circle") {
      const ang = (p: Vec2) => Math.atan2(p[1] - C.c[1], p[0] - C.c[0]);
      const ae = ang(e);
      let sweep = ang(x) - ae;
      if (cw) { while (sweep >= 0) sweep -= 2 * Math.PI; } else { while (sweep <= 0) sweep += 2 * Math.PI; }
      const am = ae + sweep / 2;
      return [{ kind: "arc", a: e, m: [C.c[0] + C.r * Math.cos(am), C.c[1] + C.r * Math.sin(am)], b: x }];
    }
    const v = cw ? C.v.slice().reverse() : C.v;
    const edgeOf = (p: Vec2) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < v.length; i++) {
        const a = v[i], b = v[(i + 1) % v.length];
        const L = d2(a, b);
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
        const dd = d2(p, at(a, b, t));
        if (dd < bd) (bd = dd, best = i + t * 0.999999);
      }
      return best;
    };
    const pe = edgeOf(e);
    let px = edgeOf(x);
    if (px <= pe) px += v.length;
    const pts: Vec2[] = [e];
    for (let k = Math.floor(pe) + 1; k <= px; k++) pts.push(v[k % v.length]);
    pts.push(x);
    const out: Seg[] = [];
    for (let i = 0; i + 1 < pts.length; i++) if (d2(pts[i], pts[i + 1]) > 1e-9) out.push({ kind: "line", a: pts[i], b: pts[i + 1] });
    return out;
  };
  const res: Seg[] = [];
  let cur: Vec2 | null = null;
  let inC = false;
  let entry: Vec2 | null = null;
  for (const x of [...seq, seq[0]]) {
    if (Array.isArray(x)) {
      if (inC) continue;
      if (cur && d2(cur, x) > 1e-9) res.push({ kind: "line", a: cur, b: x });
      cur = x;
      continue;
    }
    const ev = x as Ev;
    if (ev.enter) {
      if (cur && d2(cur, ev.p) > 1e-9) res.push({ kind: "line", a: cur, b: ev.p });
      entry = ev.p;
      inC = true;
    } else {
      if (entry) res.push(...pathOnC(entry, ev.p));
      cur = ev.p;
      inC = false;
      entry = null;
    }
  }
  return res.length >= 3 ? res : null;
}

/** Výřez / úleva do rozvinu: celý uvnitř obrysu → díra; přes okraj → zářez v obrysu; jinak samostatná křivka s varováním. */
function addCut(ctx: Ctx, hole: Seg[], name: string) {
  const poly = segsPolygon(ctx.outer);
  if (segsPolygon(hole).every((q) => pointInPolygon(q, poly))) {
    ctx.holes.push(hole);
    return;
  }
  const notched = notchOuter(ctx.outer, hole);
  if (notched) {
    ctx.outer = notched;
    // QA3-B34: obrys panelů (křížový zlom) musí znát zářez – dřív zůstal původní obdélník a rozvin kreslil úhlopříčky
    // do odebraného rohu, zatímco 3D zlom vede paprsky ke všem vrcholům skutečného obrysu
    for (const pn of ctx.panels) {
      if (!pn.outline || pn.outline.length < 3) continue;
      const segs: Seg[] = pn.outline.map((a, i) => ({ kind: "line", a, b: pn.outline![(i + 1) % pn.outline!.length] }));
      const cut = notchOuter(segs, hole);
      if (cut) pn.outline = dropCollinear(segsPolygon(cut));
    }
    return;
  }
  ctx.warnings.push(tr("{0}: výřez zasahuje mimo obrys – v rozvinu je zobrazen jako samostatná křivka.", name));
  ctx.holes.push(hole);
}

const polySegs = (p: Vec2[]): Seg[] => p.map((a, i) => ({ kind: "line", a, b: p[(i + 1) % p.length] }));

/** přesná plocha smyčky: mnohoúhelník z konců úseků + kruhové úseče oblouků */
function loopArea(l: Seg[]): number {
  let a = polygonArea(l.map((s) => s.a));
  for (const s of l) {
    const c = s.kind === "arc" ? circleFrom3(s.a, s.m, s.b) : null;
    if (!c || s.kind !== "arc") continue;
    const ang = (p: Vec2) => Math.atan2(p[1] - c.c[1], p[0] - c.c[0]);
    const ccw = (s.m[0] - s.a[0]) * (s.b[1] - s.a[1]) - (s.m[1] - s.a[1]) * (s.b[0] - s.a[0]) > 0;
    const sw = ((((ccw ? 1 : -1) * (ang(s.b) - ang(s.a))) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    a += ((ccw ? 1 : -1) * c.r * c.r * (sw - Math.sin(sw))) / 2;
  }
  return Math.abs(a);
}

/** Obrys, ve kterém rovné úseky zůstanou rozdělené v zadaných bodech (odečtení v jádře je spojí). */
function splitAt(outer: Seg[], pts: Vec2[]): Seg[] {
  return outer.flatMap((s) => {
    if (s.kind !== "line") return [s];
    const L = d2(s.a, s.b);
    const u = unit2([s.b[0] - s.a[0], s.b[1] - s.a[1]]);
    const at = pts
      .map((p) => ({ p, x: (p[0] - s.a[0]) * u[0] + (p[1] - s.a[1]) * u[1], y: (p[0] - s.a[0]) * u[1] - (p[1] - s.a[1]) * u[0] }))
      .filter((q) => Math.abs(q.y) < 1e-5 && q.x > 1e-4 && q.x < L - 1e-4)
      .sort((a, b) => a.x - b.x);
    const res: Seg[] = [];
    let a = s.a;
    for (const q of at) {
      if (d2(a, q.p) < 1e-4) continue;
      res.push({ kind: "line", a, b: q.p });
      a = q.p;
    }
    return [...res, { kind: "line", a, b: s.b }];
  });
}

/** Zářezy úlevy ohybu v rozvinu: na obou koncích začátku ohybu A–B dovnitř plechu (proti `w`), oválná s půlkruhem navíc. */
function reliefLoops(A: Vec2, B: Vec2, w: Vec2, { rw, rd }: { rw: number; rd: number }, round: boolean): Seg[][] {
  const L = d2(A, B);
  const u = unit2([B[0] - A[0], B[1] - A[1]]);
  const at = (s: number, d: number): Vec2 => [A[0] + u[0] * s - w[0] * d, A[1] + u[1] * s - w[1] * d];
  return [0, L - rw].map((s) => {
    const [a, b, c, d] = [at(s, 0), at(s + rw, 0), at(s + rw, rd), at(s, rd)];
    return [
      { kind: "line", a, b },
      { kind: "line", a: b, b: c },
      round ? { kind: "arc", a: c, m: at(s + rw / 2, rd + rw / 2), b: d } : { kind: "line", a: c, b: d },
      { kind: "line", a: d, b: a },
    ];
  });
}

/** Najde v obrysu rovný segment s danými koncovými body (v libovolném pořadí). */
function findSegment(outer: Seg[], a: Vec2, b: Vec2, tol: number): { index: number; reversed: boolean } | null {
  for (let i = 0; i < outer.length; i++) {
    const s = outer[i];
    if (s.kind !== "line") continue;
    if (d2(s.a, a) < tol && d2(s.b, b) < tol) return { index: i, reversed: false };
    if (d2(s.a, b) < tol && d2(s.b, a) < tol) return { index: i, reversed: true };
  }
  return null;
}

function outwardOf(outer: Seg[], a: Vec2, b: Vec2): Vec2 {
  const d = unit2([b[0] - a[0], b[1] - a[1]]);
  const perp: Vec2 = [-d[1], d[0]];
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const poly = segsPolygon(outer);
  const probe: Vec2 = [mid[0] + perp[0] * 0.05, mid[1] + perp[1] * 0.05];
  return pointInPolygon(probe, poly) ? [-perp[0], -perp[1]] : perp;
}

/** Mnohoúhelník bez bodů ležících na přímce (obrys panelu pro křížový zlom). */
export function dropCollinear(p: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i - 1 + p.length) % p.length];
    const b = p[i];
    const c = p[(i + 1) % p.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) > 1e-9 * Math.max(1, d2(a, b) * d2(b, c)) && d2(a, b) > 1e-9) out.push(b);
  }
  return out;
}
/** Ořez mnohoúhelníku polorovinou: ponechá body s side·(w·(p − a) − k) ≥ 0. */
function clipHalf(poly: Vec2[], a: Vec2, w: Vec2, k: number, side: 1 | -1): Vec2[] {
  const f = (p: Vec2) => side * (w[0] * (p[0] - a[0]) + w[1] * (p[1] - a[1]) - k);
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const fp = f(p);
    const fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) {
      const s = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]);
    }
  }
  return dropCollinear(out);
}

/**
 * Rozvin plechu z historie prvků (do indexu `upTo` výlučně). `resolve` dodá hranu (koncové body ve světě)
 * pro ohyb z hrany / lem – v jádře ze stavby tělesa, v UI z uložené geometrie.
 */
/** Prvky bez vlivu na těleso (skica, pomocné roviny, osy, body) */
const NO_SHAPE: ReadonlySet<string> = new Set(["sketch", "datum", "datumAxis", "datumPoint", "csys"]);
/** Prvky, které jen kontrolují / analyzují těleso a jeho tvar nemění. */
const ANALYTIC_EXT = new Set(["adv.check", "adv.wallThickness", "surf.analysis"]);

/** Bod odkazu bez jádra: souřadnice „xyz“, nebo geometrie uložená při výběru (vrchol / střed hrany či plochy). */
function refPoint(ref: unknown): Vec3 | null {
  if (!ref || typeof ref !== "object") return null;
  const r = ref as { kind?: string; p?: unknown; sig?: { c?: unknown } };
  const v = r.kind === "xyz" ? r.p : r.kind === "vertex" ? r.sig?.c : null;
  return Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((x) => typeof x === "number" && Number.isFinite(x)) ? [v[0], v[1], v[2]] : null;
}

export async function flatLayout(doc: CadDoc, resolve: EdgeResolver, upTo = doc.features.length, resolveFace?: FaceResolver, resolvePoint?: (ref: unknown) => Vec3 | null, cutter?: FlatCutter): Promise<FlatLayout> {
  const bi = baseFeatureIndex(doc, upTo);
  if (bi < 0) throw new Error(tr("Nejdřív vytvořte Základní plech (karta Plech)."));
  const base = doc.features[bi] as ExtF;
  const sk = doc.features.find((f) => f.id === base.data.sketchId && f.type === "sketch") as Extract<Feature, { type: "sketch" }> | undefined;
  if (!sk) throw new Error(tr("Základní plech nemá přiřazenou skicu."));
  const params = sheetParamsAt(doc, bi + 1);
  const t = params.t;
  const { outer, holes } = sketchLoops(sk.entities);
  const dir = (base.data.direction as FlatLayout["baseDirection"]) ?? "normal";
  const pb = planeBasis(sk.plane);
  const topOffset = dir === "normal" ? t : dir === "symmetric" ? t / 2 : 0;
  const ctx: Ctx = {
    doc,
    outer,
    holes,
    bends: [],
    zones: [],
    warnings: [],
    t,
    tol: 0.03,
    panels: [{ id: base.id, frame: { O: add(pb.origin, mul(pb.n, topOffset)), X: pb.x, Y: pb.y, N: pb.n }, toFlat: { o: [0, 0], x: [1, 0], y: [0, 1] }, regions: [], outline: dropCollinear(segsPolygon(outer)), dom: outer.map((s) => ({ ...s })), clips: [] }],
    forms: [],
  };
  // tvářecí nástroje a křížový zlom (sheetmetal-flat-forms.ts): umístění na panelu → stopa ve vrstvě FORM
  const fctx: FormCtx = {
    t,
    doc,
    ...(resolvePoint ? { resolvePoint } : {}),
    findPanel: (pts, within) => {
      // plošky křížového zlomu leží až o několik desetin mm nad panelem – nenajde-li se panel přesně, zkusí se volněji
      const hit = findPanel(ctx, pts, within) ?? findPanel(ctx, pts, within, 2);
      if (!hit) return null;
      const pn = hit.panel;
      return { id: pn.id, N: pn.frame.N, flip: det2(pn.toFlat) < 0, outline: pn.outline, toFlat: (p: Vec3) => {
        const l = local3(pn.frame, p);
        return flatOf(pn.toFlat, [l[0], l[1]]);
      } };
    },
    basePlane: { origin: ctx.panels[0].frame.O, normal: ctx.panels[0].frame.N },
    resolveFace: resolveFace ?? (() => null),
    warn: (w) => ctx.warnings.push(w),
    push: (f) => ctx.forms.push(f),
  };

  let unfolded = false;
  /** prvek, který rozvin nezná: co z plechu odebral, dodá jádro; bez něj se výstup zastaví – nikdy se nevynechá */
  const cutBy = async (i: number, f: Feature) => {
    if (!cutter) throw new Error(tr("Rozvin zastaven – prvek „{0}“ v něm nejde správně zakreslit: {1}", f.name, tr("bez jádra nejde určit, co z plechu odebral.")));
    const flat: Panel = { ...ctx.panels[0], frame: { ...ctx.panels[0].frame }, dom: ctx.outer, clips: [], regions: [] };
    const res = await cutter({ index: i, f, baseIndex: bi, panels: unfolded ? [flat] : ctx.panels, zones: unfolded ? [] : ctx.zones, outer: ctx.outer, holes: ctx.holes, t, k: sheetParamsAt(doc, i).k });
    if (res.outer !== ctx.outer) {
      // zářez v okraji znají i obrysy panelů (křížový zlom)
      ctx.outer = res.outer;
      const poly = segsPolygon(res.outer);
      if (ctx.panels.length === 1 && res.outer.every((s) => s.kind === "line")) ctx.panels[0].outline = dropCollinear(poly);
    }
    ctx.holes = res.holes;
    ctx.warnings.push(...res.warnings);
  };

  for (let i = bi + 1; i < Math.min(upTo, doc.features.length); i++) {
    const f = doc.features[i];
    if (f.suppressed) continue;
    if (NO_SHAPE.has(f.type)) continue;
    // analytické prvky (kontrola geometrie, analýzy) tvar nemění – v rozvinu se tiše přeskočí (Q-U05)
    if (f.type === "ext" && ANALYTIC_EXT.has(f.ext)) continue;
    if (f.type !== "ext" || !f.ext.startsWith("sheet.")) {
      if (f.type === "ext" && f.ext.startsWith("weld.")) {
        ctx.warnings.push(tr("{0}: svar do rozvinu nepatří – dělá se po ohnutí.", f.name));
        continue;
      }
      if (f.type === "thread") {
        ctx.warnings.push(tr("{0}: závit se v rozvinu nekreslí – řeže se do vypáleného otvoru.", f.name));
        continue;
      }
      await cutBy(i, f);
      continue;
    }
    const p = sheetParamsAt(doc, i);
    const data = f.data ?? {};
    switch (f.ext) {
      case "sheet.params":
        break;
      case "sheet.unfold":
        unfolded = true; // další prvky pracují s rozvinutým tělesem
        break;
      case "sheet.flange":
      case "sheet.hem": {
        const edges = (data.edges as number[] | undefined) ?? [];
        if (!edges.length) throw new Error(tr("{0}: není vybrána hrana.", f.name));
        const { angle, R, length } = flangeGeometry(data, p, f.ext === "sheet.hem");
        const ba = bendAllowance(angle, R, t, p.k);
        // zářezy úlevy ohybu (W27-P1-2): stejné jako v jádře – na obou koncích hrany, za začátkem ohybu; bez nich by rozvin byl špatně
        const relief = f.ext === "sheet.flange" ? flangeRelief(data, t) : null;
        const noRelief = (why: string): never => {
          throw new Error(tr("Rozvin zastaven – prvek „{0}“ v něm nejde správně zakreslit: {1}", f.name, why));
        };
        let want = 0;
        // „materiál uvnitř“: ohyb začíná o R + t před hranou (jádro o to základní plech zkrátí) – rozvin je o totéž kratší
        const shift = data.position === "materialInside" ? R + t : 0;
        for (const ei of edges) {
          const eg = await resolve(i, ei);
          if (!eg) throw new Error(tr("{0}: hranu ohybu se nepodařilo určit – otevřete prvek a vyberte hranu znovu.", f.name));
          const hit = findPanel(ctx, [eg.a, eg.b]);
          if (!hit) throw new Error(tr("{0}: hrana neleží na rovné ploše plechu.", f.name));
          const { panel, onTop } = hit;
          const la = local3(panel.frame, eg.a);
          const lb = local3(panel.frame, eg.b);
          const fa = flatOf(panel.toFlat, [la[0], la[1]]);
          const fb = flatOf(panel.toFlat, [lb[0], lb[1]]);
          const seg = findSegment(ctx.outer, fa, fb, Math.max(ctx.tol * 2, 0.05));
          if (!seg) throw new Error(tr("{0}: ohyb lze založit jen na celé rovné hraně obrysu plechu (ne na oblouku ani části hrany).", f.name));
          const s = ctx.outer[seg.index] as Extract<Seg, { kind: "line" }>;
          // přesné body obrysu
          const A: Vec2 = seg.reversed ? s.b : s.a;
          const B: Vec2 = seg.reversed ? s.a : s.b;
          const w2 = outwardOf(ctx.outer, A, B);
          const Lw = ba + length - shift;
          if (Lw <= 0) throw new Error(tr("{0}: příruba s materiálem uvnitř je kratší než její ohyb – prodlužte ji.", f.name));
          const far = (q: Vec2): Vec2 => [q[0] + w2[0] * Lw, q[1] + w2[1] * Lw];
          const start2 = (q: Vec2): Vec2 => [q[0] - w2[0] * shift, q[1] - w2[1] * shift];
          const bend2 = (q: Vec2): Vec2 => [q[0] + w2[0] * (ba - shift), q[1] + w2[1] * (ba - shift)];
          const sa = s.a;
          const sb = s.b;
          const rect: Seg[] = [
            { kind: "line", a: sa, b: far(sa) },
            { kind: "line", a: far(sa), b: far(sb) },
            { kind: "line", a: far(sb), b: sb },
          ];
          ctx.outer.splice(seg.index, 1, ...rect);
          // směr ohybu z pohledu rozvinu (shora na základní plech)
          const flip = !!data.flip;
          const nSign = (onTop ? 1 : -1) * (flip ? -1 : 1) * (det2(panel.toFlat) < 0 ? -1 : 1);
          ctx.bends.push({ n: ctx.bends.length + 1, feature: f.id, a: start2(A), b: start2(B), a2: bend2(A), b2: bend2(B), angle, radius: R, ba, dir: nSign > 0 ? "up" : "down" });
          // nový panel (ohnutá část) – 3D rámec
          const nEff = mul(panel.frame.N, (onTop ? 1 : -1) * (flip ? -1 : 1));
          const wl = localVec(panel.toFlat, w2);
          const wW = norm(add(mul(panel.frame.X, wl[0]), mul(panel.frame.Y, wl[1])));
          const uW = norm(cross(wW, nEff));
          const s0 = dot(eg.a, uW) <= dot(eg.b, uW) ? eg.a : eg.b;
          const s0f = s0 === eg.a ? fa : fb;
          const otherF = s0 === eg.a ? fb : fa;
          const lz = local3(panel.frame, s0)[2];
          const s0top = sub(s0, mul(panel.frame.N, lz));
          const innerOrigin = sub(dot(nEff, panel.frame.N) > 0 ? s0top : sub(s0top, mul(panel.frame.N, t)), mul(wW, shift));
          const c = add(innerOrigin, mul(nEff, R));
          const ar = (angle * Math.PI) / 180;
          const dW: Vec3 = add(mul(wW, Math.cos(ar)), mul(nEff, Math.sin(ar)));
          const arcEnd = add(c, mul(sub(mul(wW, Math.sin(ar)), mul(nEff, Math.cos(ar))), R));
          const NF: Vec3 = sub(mul(nEff, Math.cos(ar)), mul(wW, Math.sin(ar)));
          const u2f = unit2([otherF[0] - s0f[0], otherF[1] - s0f[1]]);
          const L = d2(fa, fb);
          const o2: Vec2 = bend2(s0f);
          const outline: Vec2[] = [o2, [o2[0] + u2f[0] * L, o2[1] + u2f[1] * L], [o2[0] + u2f[0] * L + w2[0] * length, o2[1] + u2f[1] * L + w2[1] * length], [o2[0] + w2[0] * length, o2[1] + w2[1] * length]];
          ctx.zones.push({ C: c, u: uW, w: wW, n: nEff, R, angle, ba, from: 0, to: L, a: start2(s0f), u2: u2f, w2, panels: [panel.id, `${f.id}:${ei}`] });
          if (shift) panel.clips = [...panel.clips, { a: start2(A), w: w2, max: 0 }];
          ctx.panels.push({
            id: `${f.id}:${ei}`,
            frame: { O: arcEnd, X: uW, Y: dW, N: NF },
            toFlat: { o: o2, x: u2f, y: w2 },
            regions: [
              { a: o2, w: u2f, min: 0, max: L },
              { a: o2, w: w2, min: 0, max: length },
            ],
            outline,
            dom: outline.map((a, j) => ({ kind: "line", a, b: outline[(j + 1) % 4] })),
            clips: [],
          });
          if (relief) {
            if (!cutter?.subtract) return noRelief(tr("bez jádra nejde určit, co z plechu odebral."));
            const loops = reliefLoops(start2(A), start2(B), w2, relief, data.relief === "obround");
            const area = () => loopArea(ctx.outer) - ctx.holes.reduce((n, h) => n + loopArea(h), 0);
            const a0 = area();
            const res = cutter.subtract(ctx.outer, ctx.holes, loops);
            if (!res) return noRelief(tr("po jeho odebrání by rozvin nebyl jeden souvislý plech."));
            // hrany mezi přírubou a základnou zůstanou zvlášť – další ohyb se hledá na celé hraně
            ctx.outer = splitAt(res.outer, ctx.outer.map((q) => q.a));
            ctx.holes = res.holes;
            if (panel.outline) {
              const o = cutter.subtract(polySegs(panel.outline), [], loops);
              if (o) panel.outline = dropCollinear(segsPolygon(o.outer));
            }
            want -= (a0 - area()) * t;
          }
          want += L * ((((angle * Math.PI) / 180) * ((R + t) ** 2 - R * R)) / 2 + (length - shift) * t);
        }
        // pojistka: zářez v modelu může zasáhnout i sousední ohyb – pak by zářez v rozvinu neseděl
        if (relief && cutter?.volumeStep) {
          const got = await cutter.volumeStep(i, bi);
          if (Math.abs(got - want) > Math.max(0.05, 1e-3 * relief.rw * relief.rd * t)) noRelief(tr("úleva ohybu zasahuje v modelu i mimo rovnou plochu u ohybu (sousední ohyb nebo otvor). Zmenšete úlevu, nebo ji udělejte Rohovou úlevou."));
        }
        break;
      }
      case "sheet.bend": {
        const bsk = doc.features.find((x) => x.id === data.sketchId && x.type === "sketch") as Extract<Feature, { type: "sketch" }> | undefined;
        if (!bsk) throw new Error(tr("{0}: vyberte skicu s čárou ohybu.", f.name));
        const [q0, q1] = lineEntity(bsk.entities);
        const p0 = toWorld(bsk.plane, q0);
        const p1 = toWorld(bsk.plane, q1);
        const hit = findPanel(ctx, [p0, p1]);
        if (!hit) throw new Error(tr("{0}: čára ohybu musí ležet na ploše plechu (skica na ploše nebo rovině plechu).", f.name));
        const { panel, onTop } = hit;
        const l0 = local3(panel.frame, p0);
        const l1 = local3(panel.frame, p1);
        const A = flatOf(panel.toFlat, [l0[0], l0[1]]);
        const B = flatOf(panel.toFlat, [l1[0], l1[1]]);
        const dAB = unit2([B[0] - A[0], B[1] - A[1]]);
        const left: Vec2 = [-dAB[1], dAB[0]];
        const w2: Vec2 = data.side === "right" ? [-left[0], -left[1]] : left;
        const angle = num(data.angle, 90);
        const R = bendRadius(data, p);
        const ba = bendAllowance(angle, R, t, p.k);
        const down = data.direction === "down";
        const nSign = (onTop ? 1 : -1) * (down ? -1 : 1) * (det2(panel.toFlat) < 0 ? -1 : 1);
        ctx.bends.push({ n: ctx.bends.length + 1, feature: f.id, a: A, b: B, a2: [A[0] + w2[0] * ba, A[1] + w2[1] * ba], b2: [B[0] + w2[0] * ba, B[1] + w2[1] * ba], angle, radius: R, ba, dir: nSign > 0 ? "up" : "down" });
        // panely: pevná část (w ≤ 0) a pohyblivá (w ≥ BA) s otočeným rámcem
        const nEff = mul(panel.frame.N, (onTop ? 1 : -1) * (down ? -1 : 1));
        const wl = localVec(panel.toFlat, w2);
        const wW = norm(add(mul(panel.frame.X, wl[0]), mul(panel.frame.Y, wl[1])));
        const uW = norm(cross(wW, nEff));
        const lz = l0[2];
        const p0top = sub(p0, mul(panel.frame.N, lz));
        const innerOrigin = dot(nEff, panel.frame.N) > 0 ? p0top : sub(p0top, mul(panel.frame.N, t));
        const c = add(innerOrigin, mul(nEff, R));
        const rotP = (q: Vec3) => add(c, rotVec(sub(q, c), uW, angle));
        const O2 = rotP(sub(panel.frame.O, mul(wW, ba)));
        const moving: Panel = {
          id: `${f.id}:m`,
          frame: { O: O2, X: rotVec(panel.frame.X, uW, angle), Y: rotVec(panel.frame.Y, uW, angle), N: rotVec(panel.frame.N, uW, angle) },
          toFlat: panel.toFlat,
          regions: [...panel.regions, { a: A, w: w2, min: ba }],
          outline: panel.outline ? clipHalf(panel.outline, A, w2, ba, 1) : undefined,
          dom: panel.dom,
          clips: [...panel.clips, { a: A, w: w2, min: ba }],
        };
        {
          // rozsah plechu podél osy ohybu (skica čáry může být kratší než plech)
          const u2 = unit2(flatVec(panel.toFlat, [dot(uW, panel.frame.X), dot(uW, panel.frame.Y)]));
          const ss = segsPolygon(panel.dom).map((q) => (q[0] - A[0]) * u2[0] + (q[1] - A[1]) * u2[1]);
          ctx.zones.push({ C: c, u: uW, w: wW, n: nEff, R, angle, ba, from: Math.min(...ss) - 1, to: Math.max(...ss) + 1, a: A, u2, w2, panels: [panel.id, moving.id] });
        }
        panel.clips = [...panel.clips, { a: A, w: w2, max: 0 }];
        panel.regions = [...panel.regions, { a: A, w: w2, max: 0 }];
        if (panel.outline) panel.outline = clipHalf(panel.outline, A, w2, 0, -1);
        ctx.panels.push(moving);
        break;
      }
      case "sheet.cut": {
        // s jádrem se výřez bere z těles: vede skrz celý díl, takže může zasáhnout i přírubu nebo ohyb
        if (cutter) {
          await cutBy(i, f);
          break;
        }
        const csk = doc.features.find((x) => x.id === data.sketchId && x.type === "sketch") as Extract<Feature, { type: "sketch" }> | undefined;
        if (!csk) {
          throw new Error(tr("{0}: výřez nemá skicu – rozvin bez něj by byl špatně.", f.name));
        }
        const { loops } = findLoops(csk.entities.filter((e) => !e.construction));
        for (const l of loops) {
          const segs = loopSegs(l);
          const pts = segsPolygon(segs).slice(0, 3).map((q) => toWorld(csk.plane, q));
          // skica výřezu leží na ploše plechu, nebo uvnitř jeho tloušťky (střední rovina souměrného plechu)
          const hit = findPanel(ctx, pts) ?? findPanel(ctx, pts, true);
          if (!hit) {
            throw new Error(tr("{0}: výřez neleží na rovné ploše plechu – rozvin bez něj by byl špatně.", f.name));
          }
          const m = (q: Vec2): Vec2 => {
            const l3 = local3(hit.panel.frame, toWorld(csk.plane, q));
            return flatOf(hit.panel.toFlat, [l3[0], l3[1]]);
          };
          addCut(ctx, segs.map((s) => mapSeg(s, m)), f.name);
        }
        break;
      }
      case "sheet.relief": {
        // odkaz (vrchol, bod…) má přednost před souřadnicemi – stejně jako v jádře (extPoint)
        const pt = (refPoint(data.pointRef) ?? data.point) as Vec3 | undefined;
        if (!pt) break;
        const hit = findPanel(ctx, [pt], true);
        if (!hit) {
          ctx.warnings.push(tr("{0}: bod úlevy neleží na plechu – vynechán.", f.name));
          break;
        }
        const l3 = local3(hit.panel.frame, pt);
        const cpt = flatOf(hit.panel.toFlat, [l3[0], l3[1]]);
        const sz = num(data.size, 4);
        if (data.kind === "round") addCut(ctx, loopSegs({ kind: "circle", cx: cpt[0], cy: cpt[1], r: sz / 2, sourceIds: [] }), f.name);
        else {
          const h = sz / 2;
          const q = (dx: number, dy: number): Vec2 => [cpt[0] + dx, cpt[1] + dy];
          addCut(ctx, [
            { kind: "line", a: q(-h, -h), b: q(h, -h) },
            { kind: "line", a: q(h, -h), b: q(h, h) },
            { kind: "line", a: q(h, h), b: q(-h, h) },
            { kind: "line", a: q(-h, h), b: q(-h, -h) },
          ], f.name);
        }
        break;
      }
      case "sheet.rib":
        ctx.warnings.push(tr("{0}: prolis se v rozvinu nezobrazuje (tvářený prvek).", f.name));
        break;
      case "sheet.louvre":
      case "sheet.dimple":
      case "sheet.bead":
      case "sheet.lance":
      case "sheet.bridge":
      case "sheet.collar":
      case "sheet.cardguide":
      case "sheet.crossbreak":
        await flatForms(fctx, f, i, p);
        break;
      default:
        ctx.warnings.push(tr("{0}: neznámý plechový prvek – vynechán.", f.name));
    }
  }
  const all = [...segsPolygon(ctx.outer), ...ctx.holes.flatMap(segsPolygon), ...ctx.forms.flatMap((x) => x.segs.length ? segsPolygon(x.segs) : [])];
  const bbox: [Vec2, Vec2] = all.length ? [[Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))], [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))]] : [[0, 0], [0, 0]];
  return { outer: ctx.outer, holes: ctx.holes, bends: ctx.bends, t, warnings: ctx.warnings, basePlane: sk.plane, baseDirection: dir, bbox, forms: ctx.forms };
}

// ---------------- DXF / SVG / tabulka ----------------

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const fmtCs = (n: number) => (Math.round(n * 100) / 100).toLocaleString(cadLocale());

function arcParams(s: Extract<Seg, { kind: "arc" }>): { c: Vec2; r: number; start: number; end: number } | null {
  const circ = circleFrom3(s.a, s.m, s.b);
  if (!circ) return null;
  const ang = (p: Vec2) => (Math.atan2(p[1] - circ.c[1], p[0] - circ.c[0]) * 180) / Math.PI;
  const ccw = (s.m[0] - s.a[0]) * (s.b[1] - s.a[1]) - (s.m[1] - s.a[1]) * (s.b[0] - s.a[0]) > 0;
  return ccw ? { c: circ.c, r: circ.r, start: ang(s.a), end: ang(s.b) } : { c: circ.c, r: circ.r, start: ang(s.b), end: ang(s.a) };
}

/** DXF R12 rozvinu: OBRYS (obrys + díry), OHYBY (osy ohybů, čerchovaně), OHYBY_ZONA (hranice ohybu, čárkovaně), TEXT. */
/** Ne-ASCII znaky jako \U+XXXX (AutoCAD, LibreCAD, DraftSight) – texty vrstvy FORM. */
export const dxfUni = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);

export function flatToDxf(l: FlatLayout, name = "Rozvin"): string {
  const o: string[] = [];
  const add = (...kv: (string | number)[]) => o.push(...kv.map(String));
  const f = (n: number) => (Math.round(n * 1e4) / 1e4).toString();
  add(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 4, 0, "ENDSEC");
  add(0, "SECTION", 2, "TABLES");
  add(0, "TABLE", 2, "LTYPE", 70, 3);
  add(0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0);
  add(0, "LTYPE", 2, "CENTER", 70, 0, 3, "Center ____ _ ____ _", 72, 65, 73, 4, 40, 50.8, 49, 31.75, 49, -6.35, 49, 6.35, 49, -6.35);
  add(0, "LTYPE", 2, "HIDDEN", 70, 0, 3, "Hidden __ __ __", 72, 65, 73, 2, 40, 9.525, 49, 6.35, 49, -3.175);
  add(0, "ENDTAB");
  add(0, "TABLE", 2, "LAYER", 70, 5);
  for (const [nm, col, lt] of [["OBRYS", 7, "CONTINUOUS"], ["OHYBY", 1, "CENTER"], ["OHYBY_ZONA", 8, "HIDDEN"], ["TEXT", 7, "CONTINUOUS"], ["FORM", 3, "CONTINUOUS"]] as const) add(0, "LAYER", 2, nm, 70, 0, 62, col, 6, lt);
  add(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const seg = (s: Seg, layer: string) => {
    if (s.kind === "line") add(0, "LINE", 8, layer, 10, f(s.a[0]), 20, f(s.a[1]), 30, 0, 11, f(s.b[0]), 21, f(s.b[1]), 31, 0);
    else {
      const ap = arcParams(s);
      if (!ap) return;
      add(0, "ARC", 8, layer, 10, f(ap.c[0]), 20, f(ap.c[1]), 30, 0, 40, f(ap.r), 50, f(ap.start), 51, f(ap.end));
    }
  };
  for (const s of l.outer) seg(s, "OBRYS");
  for (const h of l.holes) for (const s of h) seg(s, "OBRYS");
  const text = (x: number, y: number, h: number, s: string, layer = "TEXT") => add(0, "TEXT", 8, layer, 10, f(x), 20, f(y), 30, 0, 40, f(h), 1, s.replace(/°/g, "%%d"));
  for (const b of l.bends) {
    const m: Vec2 = [(b.a[0] + b.a2[0]) / 2, (b.a[1] + b.a2[1]) / 2];
    const m2: Vec2 = [(b.b[0] + b.b2[0]) / 2, (b.b[1] + b.b2[1]) / 2];
    add(0, "LINE", 8, "OHYBY", 10, f(m[0]), 20, f(m[1]), 30, 0, 11, f(m2[0]), 21, f(m2[1]), 31, 0);
    add(0, "LINE", 8, "OHYBY_ZONA", 10, f(b.a[0]), 20, f(b.a[1]), 30, 0, 11, f(b.b[0]), 21, f(b.b[1]), 31, 0);
    add(0, "LINE", 8, "OHYBY_ZONA", 10, f(b.a2[0]), 20, f(b.a2[1]), 30, 0, 11, f(b.b2[0]), 21, f(b.b2[1]), 31, 0);
    const mid: Vec2 = [(m[0] + m2[0]) / 2, (m[1] + m2[1]) / 2];
    text(mid[0] + 1, mid[1] + 1, Math.max(1.5, Math.min(3.5, l.t * 1.2)), tr("{0}: {1}° {2} R{3}", b.n, fmt(b.angle), b.dir === "up" ? "NAHORU" : "DOLU", fmt(b.radius)), "OHYBY");
  }
  // tvářecí nástroje a křížové zlomy: stopa, středové značky a popisy ve vrstvě FORM
  formsDxf(l.forms, seg, (x, y, hh, s) => add(0, "TEXT", 8, "FORM", 10, f(x), 20, f(y), 30, 0, 40, f(hh), 1, s), (a, b) => add(0, "LINE", 8, "FORM", 10, f(a[0]), 20, f(a[1]), 30, 0, 11, f(b[0]), 21, f(b[1]), 31, 0), l.t);
  // tabulka ohybů pod rozvinem
  const h = Math.max(2, Math.min(4, l.t * 1.5));
  let y = l.bbox[0][1] - 4 * h;
  const x = l.bbox[0][0];
  text(x, y, h, tr("{0} - rozvin, plech t={1} mm", name, fmt(l.t)));
  for (const b of l.bends) {
    y -= 1.6 * h;
    text(x, y, h, tr("Ohyb {0}: {1}° {2}, R{3}, BA {4} mm", b.n, fmt(b.angle), b.dir === "up" ? "nahoru" : "dolu", fmt(b.radius), fmt(b.ba)));
  }
  for (const line of formTableLines(l.forms)) {
    y -= 1.6 * h;
    add(0, "TEXT", 8, "FORM", 10, f(x), 20, f(y), 30, 0, 40, f(h), 1, dxfUni(line));
  }
  add(0, "ENDSEC", 0, "EOF");
  return o.join("\n") + "\n";
}

export function flatToSvg(l: FlatLayout, name = "Rozvin"): string {
  const [[x0, y0], [x1, y1]] = l.bbox;
  const M = 12;
  const W = x1 - x0 + 2 * M;
  const formLines = formTableLines(l.forms);
  const H = y1 - y0 + 2 * M + 8 * (l.bends.length + 1) + 6 * formLines.length;
  const X = (x: number) => (x - x0 + M).toFixed(3);
  const Y = (y: number) => (y1 - y + M).toFixed(3);
  const path = (segs: Seg[]) => {
    let d = "";
    segs.forEach((s, i) => {
      if (i === 0) d += `M${X(s.a[0])} ${Y(s.a[1])}`;
      if (s.kind === "line") d += ` L${X(s.b[0])} ${Y(s.b[1])}`;
      else {
        const ap = arcParams(s);
        if (!ap) return;
        const ccw = (s.m[0] - s.a[0]) * (s.b[1] - s.a[1]) - (s.m[1] - s.a[1]) * (s.b[0] - s.a[0]) > 0;
        const sweep = ((ap.end - ap.start + 360) % 360) > 180 ? 1 : 0;
        d += ` A${ap.r.toFixed(3)} ${ap.r.toFixed(3)} 0 ${sweep} ${ccw ? 0 : 1} ${X(s.b[0])} ${Y(s.b[1])}`;
      }
    });
    return d + " Z";
  };
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Roboto, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>`];
  parts.push(`<path d="${path(l.outer)}" fill="none" stroke="#111" stroke-width="0.5"/>`);
  for (const h of l.holes) parts.push(`<path d="${path(h)}" fill="none" stroke="#111" stroke-width="0.5"/>`);
  for (const b of l.bends) {
    const m: Vec2 = [(b.a[0] + b.a2[0]) / 2, (b.a[1] + b.a2[1]) / 2];
    const m2: Vec2 = [(b.b[0] + b.b2[0]) / 2, (b.b[1] + b.b2[1]) / 2];
    parts.push(`<line x1="${X(m[0])}" y1="${Y(m[1])}" x2="${X(m2[0])}" y2="${Y(m2[1])}" stroke="#E03930" stroke-width="0.35" stroke-dasharray="6 1.5 1 1.5"/>`);
    parts.push(`<line x1="${X(b.a[0])}" y1="${Y(b.a[1])}" x2="${X(b.b[0])}" y2="${Y(b.b[1])}" stroke="#777" stroke-width="0.2" stroke-dasharray="2 1"/>`);
    parts.push(`<line x1="${X(b.a2[0])}" y1="${Y(b.a2[1])}" x2="${X(b.b2[0])}" y2="${Y(b.b2[1])}" stroke="#777" stroke-width="0.2" stroke-dasharray="2 1"/>`);
    parts.push(`<text x="${X((m[0] + m2[0]) / 2)}" y="${Y((m[1] + m2[1]) / 2)}" font-size="3" fill="#E03930">${b.n}: ${fmtCs(b.angle)}° ${b.dir === "up" ? "▲" : "▼"} R${fmtCs(b.radius)}</text>`);
  }
  parts.push(...formsSvg(l.forms, (x) => +X(x), (y) => +Y(y), esc));
  let ty = y1 - y0 + 2 * M + 2;
  parts.push(`<text x="${M}" y="${ty}" font-size="4" font-weight="700">${esc(name)} – rozvin · t = ${fmtCs(l.t)} mm</text>`);
  for (const b of l.bends) {
    ty += 6;
    parts.push(`<text x="${M}" y="${ty}" font-size="3.2">${tr("Ohyb {0}: {1}° {2}, R{3}, BA {4} mm", b.n, fmtCs(b.angle), b.dir === "up" ? tr("nahoru") : tr("dolů"), fmtCs(b.radius), fmtCs(b.ba))}</text>`);
  }
  for (const line of formLines) {
    ty += 6;
    parts.push(`<text x="${M}" y="${ty}" font-size="3.2" fill="#15803d">${esc(line)}</text>`);
  }
  parts.push("</svg>");
  return parts.join("");
}

export function bendTable(l: FlatLayout): string {
  const [[x0, y0], [x1, y1]] = l.bbox;
  const lines = [tr("Rozvin: {0} × {1} mm · tloušťka {2} mm · {3} ohybů", fmtCs(x1 - x0), fmtCs(y1 - y0), fmtCs(l.t), l.bends.length), ""];
  if (!l.bends.length) lines.push(tr("Žádné ohyby – díl je rovný plech."));
  for (const b of l.bends) lines.push(tr("Ohyb {0}: úhel {1}°, {2}, vnitřní R {3} mm, délka osy {4} mm, BA {5} mm", b.n, fmtCs(b.angle), b.dir === "up" ? tr("nahoru") : tr("dolů"), fmtCs(b.radius), fmtCs(d2(b.a, b.b)), fmtCs(b.ba)));
  const fl = formTableLines(l.forms);
  if (fl.length) lines.push("", ...fl);
  if (l.warnings.length) lines.push("", ...l.warnings.map((w) => "⚠ " + w));
  return lines.join("\n");
}
