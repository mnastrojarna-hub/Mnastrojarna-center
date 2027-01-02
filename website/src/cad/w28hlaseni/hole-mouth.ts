/**
 * Hlášení „20 (hloubka díry) – bod … je mimo pohled“: díra zadaná bodem ve vzduchu nad dílem (vrták začíná mimo obrys) má
 * hloubku od toho bodu. Na výkres ale patří hloubka od povrchu, kterou dělník vrtá – „Ø8 ↧20“ u vrtu, který je v materiálu
 * jen 8 mm hluboko, by díl pokazila, a kóta hloubky začínala mimo pohled. Model se nemění, jen popisy a kontrola listu.
 * Čisté funkce nad výtahem geometrie.
 */
import type { PartGeom } from "../drawing-dims-geom";
import type { CadDoc, Feature, Vec3 } from "../types";
import { drillDir } from "../w25a21e/hole-side";

type HoleF = Extract<Feature, { type: "hole" }>;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const go = (p: Vec3, d: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
const TOL = 0.02;

/** obálka dílu; plochy jen když je výtah tělesa (kontrola listu bez něj zná jen obálku – popis a kontrola by se rozešly: ↧5 proti 20) */
type Solid = Pick<PartGeom, "bbox"> & Partial<Pick<PartGeom, "planes" | "cyls">>;

/** kolik vrták urazí vzduchem, než narazí na díl; 0 = bod leží v obrysu dílu */
export function airGap(g: Solid, p: Vec3, dir: Vec3, r: number, depth: number): number {
  // vzdálenost k obrysovému kvádru proti směru vrtání (bod v kvádru = zadaný na povrchu nebo uvnitř)
  const outside = [0, 1, 2].some((k) => Math.abs(dir[k]) > 1e-6 && (dir[k] > 0 ? g.bbox[0][k] - p[k] : p[k] - g.bbox[1][k]) > TOL);
  if (!outside) return 0;
  if (!g.planes || !g.cyls) {
    const k = [0, 1, 2].find((i) => Math.abs(dir[i]) > 0.999);
    const t = k === undefined ? 0 : dir[k] > 0 ? g.bbox[0][k] - p[k] : p[k] - g.bbox[1][k];
    return t > TOL && t < depth - TOL ? t : 0;
  }
  const hits: number[] = [];
  // čelo, do kterého se vrtá: rovina kolmá na osu, která osu obklopuje (i se sražením na ústí)
  for (const q of g.planes) {
    if (Math.abs(Math.abs(dot(q.n, dir)) - 1) > 1e-4 || !q.box) continue;
    const t = dot([0, 1, 2].map((k) => q.c[k] - p[k]) as Vec3, dir);
    const x = go(p, dir, t);
    if ([0, 1, 2].every((k) => x[k] > q.box![0][k] - TOL && x[k] < q.box![1][k] + TOL)) hits.push(t);
  }
  // oblé ústí (vrt do válce): začátek válcové plochy díry
  for (const c of g.cyls) {
    if (c.ext || Math.abs(c.r - r) > 1e-3 || Math.abs(Math.abs(dot(c.dir, dir)) - 1) > 1e-4) continue;
    const d = [0, 1, 2].map((k) => c.p[k] - p[k]) as Vec3;
    const t = dot(d, dir);
    if (Math.hypot(...([0, 1, 2].map((k) => d[k] - dir[k] * t) as Vec3)) > TOL) continue;
    const s = Math.sign(dot(c.dir, dir));
    hits.push(Math.min(t + s * c.t0, t + s * c.t1));
  }
  const gap = Math.min(...hits.filter((t) => t > TOL));
  return gap < depth - TOL ? gap : 0;
}

/** model pro popisy a kontrolu listu: slepé díry začínající ve vzduchu mají začátek a hloubku od povrchu (jinak týž objekt) */
export function holesFromMouth(doc: CadDoc, geom: Solid | PartGeom["bbox"] | null | undefined): CadDoc {
  const g: Solid | null | undefined = Array.isArray(geom) ? { bbox: geom } : (geom as Solid | null | undefined);
  if (!g || doc.kind === "assembly") return doc;
  let hit = false;
  const features = doc.features.map((f): Feature => {
    if (f.type !== "hole" || f.suppressed || !(f.depth > 0) || (f.end && f.end.kind !== "blind") || f.cbDiameter > 0 || (f.csDiameter ?? 0) > 0) return f;
    const pts = f.points ?? [];
    if (pts.some((q) => q.kind !== "xyz")) return f;
    const dir = drillDir(f);
    const at = pts.length ? pts.map((q) => (q as { p: Vec3 }).p) : [f.position];
    const gaps = at.map((p) => airGap(g, p, dir, f.diameter / 2, f.depth));
    const gap = gaps[0];
    if (!(gap > TOL) || gaps.some((x) => Math.abs(x - gap) > TOL)) return f;
    hit = true;
    return {
      ...f, depth: f.depth - gap, position: go(f.position, dir, gap),
      ...(pts.length ? { points: pts.map((q) => ({ ...q, p: go((q as { p: Vec3 }).p, dir, gap) })) as HoleF["points"] } : {}),
      ...(f.threadDepth && f.threadDepth > gap ? { threadDepth: f.threadDepth - gap } : {}),
    };
  });
  return hit ? { ...doc, features } : doc;
}
