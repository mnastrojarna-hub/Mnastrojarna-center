/**
 * Vlna 26, nález A1: žebro se v podélném řezu neřeže (ISO 128-50) – zůstane bez šraf a od tělesa ho dělí obrysová hrana.
 * Šrafy proto dává řez téhož dílu bez žeber (`withoutRibs` – kernel-ops postaví dokument s potlačenými žebry), hranici dává
 * řez samotného žebra (rozdíl obou těles). Žebro přeříznuté napříč (rovina kolmo k jeho tloušťce) se šrafuje dál.
 */
import type * as r from "replicad";
import { isValidShape } from "../check";
import type { FaceLoops } from "../drawing-views";
import type { CadDoc, Vec2, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";
import { cutAll } from "../fastbool";
import { quickVolume } from "../w28rychlost/quick-volume";
import { lengthwise, withoutStruts } from "../w28vykresy2/struts";

/** dokument bez žeber (null = díl žebro nemá); vlna 28: i bez ramen a vzpěr v kruhovém poli */
export const withoutRibs = withoutStruts;
/** největší tloušťka žeber dílu [mm] */
export const ribThickness = (doc: CadDoc): number => doc.features.reduce((m, f) => (f.type === "rib" && !f.suppressed ? Math.max(m, f.thickness) : m), 0);

type Sec = { view: { polys: { layer: string; pts: Vec2[] }[] }; loops: FaceLoops; whole?: { name: string; polys: Vec2[][] }[] };

/** úsečky hran plochy → uzavřený obrys (největší řetěz) */
export function chainLoop(edges: Vec2[][]): Vec2[] {
  const rest = edges.map((e) => [...e]);
  const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  let best: Vec2[] = [];
  while (rest.length) {
    const c = rest.shift()!;
    for (let i = 0; i < rest.length; ) {
      const e = rest[i];
      const end = c[c.length - 1];
      if (near(e[0], end)) c.push(...e.slice(1));
      else if (near(e[e.length - 1], end)) c.push(...e.slice(0, -1).reverse());
      else {
        i++;
        continue;
      }
      rest.splice(i, 1);
      i = 0;
    }
    if (c.length > best.length) best = c;
  }
  return best;
}

const onPoly = (p: Vec2, l: readonly Vec2[]) =>
  l.some((b, i) => {
    if (!i) return false;
    const a = l[i - 1];
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const n = d[0] * d[0] + d[1] * d[1] || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / n));
    return Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1]) < 1e-2;
  });

/** rovina řezu (ramena řezu): normála a poloha */
export type RibPlane = { n: Vec3; at: number };
/** žebra jednoho listu: díl bez žeber, jednotlivá žebra (objemový rozdíl) a největší tloušťka */
export type Ribs = { bare: r.Shape3D; solids: r.Shape3D[]; t: number };

/**
 * Rozdíl dílu a téhož dílu bez žeber. Obě tělesa mají až na žebra tytéž plochy, jádro je přitom protíná každou s každou (skříň
 * s 244 plochami 16 s). MO28-105: napřed se řekne, že plochy splývají a jinde se neprotínají (6 s); výsledek platí, jen když je
 * platný a jeho objem je přesně rozdílem objemů, jinak se počítá jako dřív.
 */
function ribDiff(shape: r.Shape3D, bare: r.Shape3D): r.Shape3D {
  try {
    const d = cutAll(shape.clone() as r.Shape3D, [bare.clone() as r.Shape3D], { optimisation: "commonFace", checked: true }) as r.Shape3D;
    const [v, w] = [quickVolume(shape), quickVolume(bare)];
    if (Math.abs(quickVolume(d) - (v - w)) <= 1e-7 * Math.abs(v) && isValidShape(d)) return d;
    d.delete();
  } catch (bug0) {
    noteBug(bug0, "ribs.ribDiff");
  }
  return shape.clone().cut(bare.clone()) as r.Shape3D;
}

export function ribsOf(shape: r.Shape3D, bare: r.Shape3D, t: number): Ribs | null {
  const diff = ribDiff(shape, bare);
  const solids = ((diff as unknown as { solids?: r.Shape3D[] }).solids ?? [diff]) as r.Shape3D[];
  return solids.length ? { bare, solids, t } : null;
}

const edgePoints = new WeakMap<object, Vec3[]>();
/** skutečný rozsah tělesa podél směru (body hran – obálka v osách by šikmé žebro nadhodnotila) */
function extentAlong(s: r.Shape3D, n: Vec3): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  // body hran se čtou z jádra jednou – ptá se každý směr, rovina i návrh listu (MO28-105)
  let at = edgePoints.get(s);
  if (!at) {
    at = [];
    for (const e of s.edges)
      for (let i = 0; i <= 8; i++) {
        const p = e.pointAt(i / 8);
        at.push([p.x, p.y, p.z]);
      }
    edgePoints.set(s, at);
  }
  for (const p of at) {
    const v = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}

/**
 * Řez s nešrafovanými žebry – pro řez rovinou, lomený, natočený i částečný. `cut(tvar)` = řezné plochy tvaru týmž řezem,
 * `planes` = roviny ramen řezu. Žebro je řezané podélně, když ho některé rameno protíná a žebro má kolmo k němu jen svou
 * tloušťku; napříč nebo šikmo přeříznuté se šrafuje dál. null = žádné podélně řezané žebro (řez zůstane, jaký je).
 */
export function ribHatch(polys: readonly { layer: string; pts: Vec2[] }[], ribs: Ribs, planes: readonly RibPlane[], cut: (s: r.Shape3D) => FaceLoops | null): { loops: FaceLoops; lines: Vec2[][]; whole: { name: string; polys: Vec2[][] } } | null {
  const across: FaceLoops = [];
  const whole: Vec2[][] = [];
  const lines: Vec2[][] = [];
  for (const s of ribs.solids) {
    const loops = cut(s);
    if (!loops?.length) continue;
    const along = planes.some((p) => {
      const [lo, hi] = extentAlong(s, p.n);
      if (p.at <= lo - 1e-6 || p.at >= hi + 1e-6) return false;
      if (hi - lo <= ribs.t * 1.02 + 0.01) return true;
      const k = p.n.map(Math.abs).indexOf(Math.min(...p.n.map(Math.abs)));
      const e: Vec3 = [+(k === 0), +(k === 1), +(k === 2)];
      const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const u0 = cross(p.n, e);
      const l = Math.hypot(...u0);
      const u = u0.map((c) => c / l) as Vec3;
      const [us, vs] = [u, cross(p.n, u)].map((d) => extentAlong(s, d)).map(([x, y]) => y - x);
      return lengthwise(hi - lo, us, vs);
    });
    if (!along) {
      across.push(...loops);
      continue;
    }
    for (const l of loops) {
      whole.push(chainLoop(l));
      // hranice žebra a tělesa: hrany, které na obraze ještě nejsou (tenká čára = okraj částečného řezu)
      lines.push(...l.filter((e) => ![0.21, 0.5, 0.77].every((q) => {
        const i = Math.min(e.length - 2, Math.floor(q * (e.length - 1)));
        const f = q * (e.length - 1) - i;
        const m: Vec2 = [e[i][0] + (e[i + 1][0] - e[i][0]) * f, e[i][1] + (e[i + 1][1] - e[i][1]) * f];
        return polys.some((p) => (p.layer === "visible" || p.layer === "thin") && onPoly(m, p.pts));
      })));
    }
  }
  if (!whole.length) return null;
  const base = cut(ribs.bare);
  return base ? { loops: [...base, ...across], lines, whole: { name: "žebro", polys: whole } } : null;
}

/** řez rovinou A–A s nešrafovanými žebry */
export function ribSection<T extends Sec>(full: T, ribs: Ribs, plane: RibPlane, cut: (s: r.Shape3D) => FaceLoops | null): T {
  const x = ribHatch(full.view.polys, ribs, [plane], cut);
  return x ? { ...full, loops: x.loops, loopSolid: undefined, whole: [...(full.whole ?? []), x.whole], view: { ...full.view, polys: [...full.view.polys, ...x.lines.map((pts) => ({ layer: "visible", pts }))] } } : full;
}
