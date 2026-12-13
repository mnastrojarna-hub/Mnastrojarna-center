/**
 * Hloubka slepé díry od roviny vstupu prvku díry (vlna 25, a21g bod 4b).
 *
 * Jádro měří slepou díru jako válcovou část: vstup = nejvyšší bod stěny díry. Když pozdější prvek čelo kolem díry odebere
 * (Hirthovo ozubení, drážky přes celé čelo), stěna díry začíná pod rovinou, od které se díra vrtala a od které ji zadání
 * kótuje – `měřit díry` dřív hlásil „hloubka 9,733“ u díry ↧10 v čele s drážkami hloubky 3. Konstruktér i výkres měří
 * hloubku od roviny vstupu (jmenovité čelo), proto ji MNCAD hlásí od roviny vstupu prvku díry a délku válcové části
 * uvádí vedle.
 *
 * Rovina vstupu = rovina kolmá na směr vrtání bodem polohy prvku díry. Použije se jen když:
 *  - prvek je obyčejná slepá díra (bez zahloubení – tam je vstup vrtání na dně zahloubení správně) téhož průměru vrtání,
 *    se směrem rovnoběžným s osou díry a bez pozdější transformace tělesa;
 *  - bod polohy leží na ose díry, nebo – u díry opakované polem – pole rovinu zachovává (kruhové pole kolem osy rovnoběžné
 *    se směrem vrtání se stejnou vzdáleností od osy pole, lineární pole kolmo na směr vrtání);
 *  - rovina leží nad začátkem válcové části (nejvýš o polovinu její délky) a těleso do roviny sahá (obálka) – díra
 *    zadaná „ve vzduchu“ nad dílem se tak nikdy neprodlouží.
 */
import { holeDrillD, holeKindOf, holeHeadOf } from "../hole-spec";
import type { MeasureCyl } from "../measure";
import type { CadDoc, Feature, Vec3 } from "../types";

type HoleF = Extract<Feature, { type: "hole" }>;
type PatternF = Extract<Feature, { type: "pattern" }>;

const AX: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** vzdálenost bodu od přímky (bod o, jednotkový směr d) */
const lineDist = (p: Vec3, o: Vec3, d: Vec3) => {
  const v = sub(p, o);
  const t = dot(v, d);
  return len([v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t]);
};
const parallel = (a: Vec3, b: Vec3) => Math.abs(dot(unit(a), unit(b))) > Math.cos((0.5 * Math.PI) / 180);

/** rovina vstupu prvku díry pro díru změřenou jádrem */
export type EntryPlane = { entry: Vec3; depth: number; cyl: number; shift: number; feature: string };

function featDir(f: HoleF): Vec3 | null {
  if (f.dirDef) return f.dirDef.kind === "vector" ? unit(f.dirDef.v) : f.dirDef.kind === "axis" ? AX[f.dirDef.axis] ?? null : null;
  return AX[f.axis] ?? AX.Z;
}

/** zachovávají všechna pole prvku rovinu vstupu díry v bodě `entry`? (null = prvek se neopakuje) */
function patternKeeps(doc: CadDoc, f: HoleF, drill: Vec3, p: Vec3, entry: Vec3): boolean | null {
  const pats = doc.features.filter((g): g is PatternF => !g.suppressed && g.type === "pattern" && (g.featureIds?.length ? g.featureIds : [g.featureId]).includes(f.id));
  if (!pats.length) return null;
  return pats.every((g) => {
    if (g.kind === "circular") {
      const ax = g.axisDef ? null : AX[g.axis];
      if (!ax || !parallel(ax, drill)) return false;
      return Math.abs(lineDist(p, g.center, ax) - lineDist(entry, g.center, ax)) < 0.05;
    }
    if (g.kind === "linear") {
      if (g.dirDef || g.dirDef2) return false;
      return Math.abs(dot(unit(g.direction), drill)) < 1e-6 && (!g.direction2 || !g.count2 || Math.abs(dot(unit(g.direction2), drill)) < 1e-6);
    }
    return false;
  });
}

/**
 * Rovina vstupu prvku díry pro slepou díru `c` (null = hloubka válcové části platí – vstup je na rovině prvku, prvek nelze
 * určit, nebo by rovina nebyla v materiálu). `top` = nejvzdálenější bod tělesa proti směru vrtání (z obálky).
 */
export function entryPlaneOf(doc: CadDoc, c: MeasureCyl, top: (dir: Vec3) => number): EntryPlane | null {
  if (c.through || c.depth === undefined || !c.entry || !c.drill) return null;
  const drill = unit(c.drill as Vec3);
  const entry = c.entry as Vec3;
  const feats = doc.features;
  for (const f of feats) {
    if (f.suppressed || f.type !== "hole" || !(f.depth > 0) || f.bothWays) continue;
    if (holeKindOf(f) !== "simple" && holeKindOf(f) !== "tapped") continue;
    if (holeHeadOf(f)) continue;
    if (Math.abs(holeDrillD(f) - c.diameter) > 0.01) continue;
    const dir = featDir(f);
    if (!dir || !parallel(dir, drill)) continue;
    const at = feats.indexOf(f);
    if (feats.some((g, i) => i > at && !g.suppressed && (g.type === "transform" || g.type === "mirror"))) continue;
    const pts: Vec3[] = f.points?.length ? (f.points.every((q) => q.kind === "xyz") ? f.points.map((q) => (q as { p: Vec3 }).p) : []) : [f.position];
    for (const p of pts) {
      const rep = patternKeeps(doc, f, drill, p, entry);
      if (rep === false) continue;
      if (rep === null && lineDist(p, entry, drill) > 0.05) continue;
      const shift = -dot(sub(p, entry), drill);
      if (shift < 0.001 || shift > c.depth / 2) continue;
      // těleso musí do roviny vstupu sahat (jinak by díra zadaná nad dílem „prodloužila“ změřenou hloubku)
      const plane = dot(p, drill);
      if (-plane > top(drill.map((v) => -v) as Vec3) + 1e-3) continue;
      const e: Vec3 = [entry[0] - drill[0] * shift, entry[1] - drill[1] * shift, entry[2] - drill[2] * shift];
      return { entry: e.map(r3) as Vec3, depth: r3(c.depth + shift), cyl: r3(c.depth), shift: r3(shift), feature: f.name };
    }
  }
  return null;
}

/** nejvzdálenější bod obálky ve směru `dir` */
export const bboxTop = (bbox: [Vec3, Vec3]) => (dir: Vec3): number => {
  let m = -Infinity;
  for (const x of [bbox[0][0], bbox[1][0]]) for (const y of [bbox[0][1], bbox[1][1]]) for (const z of [bbox[0][2], bbox[1][2]]) m = Math.max(m, dot([x, y, z], dir));
  return m;
};

/** doplní slepým dírám měření hloubku od roviny vstupu prvku (vstup, hloubka, hrot; délka válcové části v `cylDepth`) */
export function withEntryPlanes(doc: CadDoc, holes: MeasureCyl[], bbox: [Vec3, Vec3]): MeasureCyl[] {
  const top = bboxTop(bbox);
  return holes.map((c) => {
    const pl = entryPlaneOf(doc, c, top);
    if (!pl) return c;
    return { ...c, entry: pl.entry, depth: pl.depth, cylDepth: pl.cyl, entryFeature: pl.feature, ...(c.tipDepth !== undefined ? { tipDepth: r3(c.tipDepth + pl.shift) } : {}) };
  });
}

/** totéž pro řádek tabulky děr kontroly (`kontrola díry`, JSON `data.holes[]`): vstup a hloubka od roviny vstupu prvku */
export function holeEntryPlane(doc: CadDoc, h: { d: number; through: boolean; depth?: number; entry: Vec3; drill: Vec3; tipDepth?: number }, bbox: [Vec3, Vec3]): void {
  if (h.through || h.depth === undefined) return;
  const pl = entryPlaneOf(doc, { diameter: h.d, radius: h.d / 2, axis: h.drill, from: h.entry, to: h.entry, length: h.depth, span: 360, faces: [], entry: h.entry, drill: h.drill, through: false, depth: h.depth }, bboxTop(bbox));
  if (!pl) return;
  h.entry = pl.entry;
  h.depth = pl.depth;
  if (h.tipDepth !== undefined) h.tipDepth = r3(h.tipDepth + pl.shift);
}
