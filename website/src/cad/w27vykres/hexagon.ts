/**
 * Pravidelný šestihran (hlava šroubu, matice, klíčové plochy, vybrání pro klíč): na výkres patří jediný rozměr přes plochy
 * (OK). Úhly 60°, poloha rohů, délka hrany a rozměr přes rohy z něj plynou a kótovat je znamená rozměr předurčit (ISO 129-1).
 *
 * Platí pro šestihran s jednou dvojicí ploch rovnoběžnou s osami dílu. Pootočený šestihran úhel natočení potřebuje.
 */
import type { GPlane, PartGeom } from "../drawing-dims-geom";
import type { Vec3 } from "../types";

export type Hexagon = {
  /** osa hranolu, osa rozměru přes plochy, osa rozměru přes rohy */
  axis: 0 | 1 | 2;
  flat: 0 | 1 | 2;
  tip: 0 | 1 | 2;
  /** rozměr přes plochy a jejich souřadnice, souřadnice krajních rohů */
  s: number;
  flats: [number, number];
  tips: [number, number];
  /** šikmé plochy šestihranu (číslo plochy tělesa) */
  faces: number[];
};

const [C, S] = [0.5, Math.sqrt(3) / 2];
const eq = (a: number, b: number) => Math.abs(a - b) < 2e-3;

export function hexagons(g: Pick<PartGeom, "planes">): Hexagon[] {
  const out: Hexagon[] = [];
  const dirIs = (p: GPlane, k: number, a: number, m: number, b: number) => Math.abs(p.n[k] - a) < 1e-4 && Math.abs(p.n[m] - b) < 1e-4;
  for (const axis of [0, 1, 2] as const)
    for (const flat of [0, 1, 2] as const) {
      if (flat === axis) continue;
      const tip = (3 - axis - flat) as 0 | 1 | 2;
      const slanted = g.planes.filter((p) => Math.abs(p.n[axis]) < 1e-6 && Math.abs(Math.abs(p.n[flat]) - C) < 1e-4);
      if (slanted.length < 4) continue;
      const ends = (sg: number) => g.planes.filter((p) => Math.abs(p.n[flat] - sg) < 1e-6);
      for (const hi of ends(1))
        for (const lo of ends(-1)) {
          // vnější šestihran má normály od osy, vybrání k ose
          const w = hi.c[flat] - lo.c[flat];
          const s = Math.abs(w);
          if (s < 1e-3) continue;
          const d = w / 2;
          const c0 = (hi.c[flat] + lo.c[flat]) / 2;
          const p0 = slanted[0];
          for (const p of [p0, ...slanted.slice(1)]) {
            const t0 = p.c[tip] - (d - p.n[flat] * (p.c[flat] - c0)) / p.n[tip];
            if (out.some((h) => h.axis === axis && h.flat === flat && eq(h.s, s) && eq((h.tips[0] + h.tips[1]) / 2, t0) && eq((h.flats[0] + h.flats[1]) / 2, c0))) continue;
            const on = (a: number, b: number) => slanted.filter((q) => dirIs(q, flat, a, tip, b) && eq(q.n[flat] * (q.c[flat] - c0) + q.n[tip] * (q.c[tip] - t0), d));
            const four = [on(C, S), on(C, -S), on(-C, S), on(-C, -S)];
            if (four.some((l) => !l.length)) continue;
            // plochy musí ležet v témže úseku osy
            const all = [hi, lo, ...four.flat()].flatMap((q) => (q.box ? [q.box] : []));
            if (Math.max(...all.map((b) => b[0][axis])) > Math.min(...all.map((b) => b[1][axis])) + 1e-3) continue;
            const r = s / Math.sqrt(3);
            out.push({ axis, flat, tip, s, flats: [c0 - s / 2, c0 + s / 2], tips: [t0 - r, t0 + r], faces: four.flat().map((q) => q.face) });
          }
        }
    }
  return out;
}

/** celkový rozměr dílu v ose `k` je rozměr šestihranu přes rohy */
export const acrossCorners = (g: Pick<PartGeom, "planes">, bbox: readonly [Vec3, Vec3] | readonly Vec3[], k: number): Hexagon | undefined =>
  hexagons(g).find((h) => h.tip === k && Math.abs(h.tips[0] - bbox[0][k]) < 5e-3 && Math.abs(h.tips[1] - bbox[1][k]) < 5e-3);
