/**
 * Vlna 25 kolo 17 (shdx, S17-11): koutový svar na vypouklé hraně dílu, který stojí na jiném dílu, musí mít pod druhým
 * ramenem plochu toho dílu. Dřív `svar koutový a5 hrany spodní oboustranně` na stojině lícující s koncem desky dal svar
 * i na čelech stojiny (420 mm místo 400 mm) – trojúhelník visel ve vzduchu za hranou desky a výkres byl „HOTOVO“.
 *
 * Sonda: bod těsně pod koncem ramene (0,9·z od kouta, 0,05 mm do druhého dílu) musí ležet v druhém dílu – u rovné hrany
 * na začátku, uprostřed a na konci, u oblouku uprostřed. Nikde = svar se na hraně vynechá s ⚠, jen někde = ⚠ přesah.
 */
import type { Vec3 } from "../types";

type EdgeLike = { geomType: string; pointAt(t: number): { x: number; y: number; z: number } };
type CornerLike = { P: Vec3; l2: Vec3; gap: number; jn?: Vec3 };

export type LegSupport = "full" | "partial" | "none";

export function legSupport(edge: EdgeLike, k: CornerLike, z: number, isInside: (p: Vec3) => boolean): LegSupport {
  if (!k.jn) return "full";
  const jn = k.jn;
  const ts = edge.geomType === "LINE" ? [0.02, 0.5, 0.98] : [0.5];
  const hits = ts.map((t) => {
    const e = edge.pointAt(t);
    const p: Vec3 = [e.x + jn[0] * k.gap, e.y + jn[1] * k.gap, e.z + jn[2] * k.gap];
    const q: Vec3 = [p[0] + k.l2[0] * 0.9 * z + jn[0] * 0.05, p[1] + k.l2[1] * 0.9 * z + jn[1] * 0.05, p[2] + k.l2[2] * 0.9 * z + jn[2] * 0.05];
    return isInside(q);
  });
  return hits.every(Boolean) ? "full" : hits.some(Boolean) ? "partial" : "none";
}
