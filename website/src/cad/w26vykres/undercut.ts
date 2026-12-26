/**
 * Vlna 26 (V26-07): normalizovaný zápich poznaný z geometrie dílu – DIN 509 tvar E / F (u dosedacího osazení) a DIN 76-1
 * tvar A / B (výběh závitu). Název se píše, jen když souhlasí VŠECHNY rozměry normy (hloubka, šířka, rádius, šikmý výběh);
 * obyčejná drážka zůstane „šířka × Ø“. Norma se nenavrhuje, jen popisuje to, co je v modelu.
 */
import { threadOfFeature } from "../thread-spec";
import type { CadDoc, Vec3 } from "../types";
import type { GAxis, GCone, GTorus, PartGeom } from "../drawing-dims-geom";

/** DIN 509: rádius r × hloubka t1 → šířka f */
const DIN509: [r: number, t1: number, f: number][] = [
  [0.2, 0.1, 1], [0.4, 0.2, 2], [0.6, 0.2, 2], [0.6, 0.3, 2.5], [0.8, 0.3, 2.5], [1, 0.2, 2.5], [1, 0.4, 4], [1.2, 0.2, 2.5], [1.2, 0.4, 4], [1.6, 0.3, 4], [2.5, 0.4, 5], [4, 0.5, 7],
];
/** DIN 76-1, vnější závit: stoupání → rozdíl d − dg, největší šířka g2 běžná (A) a krátká (B) */
const DIN76: [P: number, dd: number, a: number, b: number][] = [
  [0.5, 0.8, 1.75, 1.25], [0.7, 1.1, 2.45, 1.75], [0.8, 1.3, 2.8, 2], [1, 1.6, 3.5, 2.5], [1.25, 2, 4.4, 3.2], [1.5, 2.3, 5.2, 3.8], [1.75, 2.6, 6.1, 4.3], [2, 3, 7, 5], [2.5, 3.6, 8.7, 6.3], [3, 4.4, 10.5, 7.5],
];
const eq = (a: number, b: number, d: number) => Math.abs(a - b) <= d;
const num = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

export type UndercutIn = {
  /** dno zápichu: úsek osy a poloměr */ t0: number; t1: number; r: number;
  /** kužely a anuloidy souosé s dílem (t podél osy) */ cones: readonly Pick<GCone, "t0" | "t1" | "r0" | "r1">[]; tori: readonly (Pick<GTorus, "t" | "R" | "r">)[];
  /** polohy čelních ploch (osazení) */ faces: readonly number[];
  /** poloměr vedlejšího válce na straně výběhu a stoupání závitu na něm */ side: (t: number) => { r: number; pitch?: number } | null;
};

/** označení normy zápichu, null = obyčejná drážka */
export function undercutName(x: UndercutIn): { name: string; cone: UndercutIn["cones"][number]; tori: UndercutIn["tori"] } | null {
  const cone = (t: number) => x.cones.find((c) => (eq(c.t0, t, 0.02) && eq(c.r0, x.r, 0.02)) || (eq(c.t1, t, 0.02) && eq(c.r1, x.r, 0.02)));
  /** rádius v rohu: anuloid končí na dně zápichu (R − r nebo R + r od osy na úrovni dna) */
  const round = (t: number) => x.tori.find((o) => eq(o.t, t, 0.02) && eq(o.R - o.r, x.r, 0.03));
  for (const [run, end] of [[x.t0, x.t1], [x.t1, x.t0]] as const) {
    const c = cone(run);
    const o = round(end);
    if (!c || !o) continue;
    const dir = Math.sign(end - run);
    const far = eq(c.t0, run, 0.02) ? { t: c.t1, r: c.r1 } : { t: c.t0, r: c.r0 };
    const depth = far.r - x.r;
    const slope = (Math.atan2(depth, Math.abs(far.t - run)) * 180) / Math.PI;
    // čelo osazení: nejblíž konci rádiusu; u tvaru F zasahuje rádius za čelo (podbroušení i čelní plochy)
    const tip = end + dir * o.r;
    const face = x.faces.filter((f) => dir * (f - end) > -0.02 && dir * (f - tip) < 0.02).sort((a, b) => Math.abs(a - tip) - Math.abs(b - tip))[0];
    if (face === undefined) continue;
    const f = Math.abs(face - far.t);
    const side = x.side(far.t - dir * 0.05);
    if (!side || !eq(side.r, far.r, 0.03)) continue;
    if (side.pitch) {
      const n = DIN76.find(([P, dd]) => eq(P, side.pitch!, 1e-6) && eq(2 * depth, dd, 0.06));
      if (n && slope >= 28 && slope <= 62) for (const [w, k] of [[n[2], "A"], [n[3], "B"]] as const) if (f <= w + 0.05 && f >= 0.75 * w) return { name: `DIN 76-${k}`, cone: c, tori: [o] };
      continue;
    }
    const n = DIN509.find(([r, t1, w]) => eq(r, o.r, 0.02) && eq(t1, depth, 0.02) && f >= w - 0.05 && f <= w + 0.25);
    if (n && slope >= 13 && slope <= 17) return { name: `DIN 509-${Math.abs(face - tip) > 0.04 ? "F" : "E"}${num(n[0])}×${num(n[1])}`, cone: c, tori: [o] };
  }
  return null;
}

export type Undercut = { name: string; /** plocha dna zápichu */ cyl: number; /** plochy, které určuje norma (rádius, výběh) */ faces: number[] };

/** normalizované zápichy dílu */
export function undercuts(g: PartGeom, doc: Pick<CadDoc, "features">): Undercut[] {
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const threads = doc.features.flatMap((f) => (f.suppressed ? [] : [threadOfFeature(f)])).flatMap((t) => (t && !t.internal ? [t.t] : []));
  return g.cyls.flatMap((x) => {
    if (!x.ext || x.t1 - x.t0 > 8) return [];
    const co = (o: GAxis) => Math.abs(dot(o.dir, x.dir)) > 0.9999 && Math.hypot(o.p[0] - x.p[0], o.p[1] - x.p[1], o.p[2] - x.p[2]) < 0.01;
    const hit = undercutName({
      t0: x.t0, t1: x.t1, r: x.r, cones: g.cones.filter((c) => c.ext && co(c)), tori: g.tori.filter(co),
      faces: g.planes.filter((p) => Math.abs(dot(p.n, x.dir)) > 0.9999).map((p) => dot(p.c, x.dir)),
      side: (t) => {
        const q = g.cyls.find((o) => o.ext && co(o) && o.t0 - 1e-3 <= t && t <= o.t1 + 1e-3);
        const th = q && threads.find((d) => Math.abs(d.d / 2 - q.r) < 0.02);
        return q ? { r: q.r, ...(th ? { pitch: th.pitch } : {}) } : null;
      },
    });
    return hit ? [{ name: hit.name, cyl: x.face, faces: [(hit.cone as GCone).face, ...hit.tori.map((t) => (t as GTorus).face)] }] : [];
  });
}

/** výtah tělesa bez ploch, jejichž rozměry dává norma zápichu (popis „DIN 509-…“ na listu je nahrazuje) */
export function withoutUndercuts(g: PartGeom, u: readonly Undercut[]): PartGeom {
  if (!u.length) return g;
  const drop = new Set(u.flatMap((x) => x.faces));
  return { ...g, cones: g.cones.filter((c) => !drop.has(c.face)), tori: g.tori.filter((t) => !drop.has(t.face)) };
}
