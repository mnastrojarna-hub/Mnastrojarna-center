/**
 * ZV28-02: „vadná plocha 1 z 8“ nikomu neřekne, kde hledat. Ke každé vadné ploše tvar a střed v souřadnicích souboru,
 * k modelu body, kde se dvě plochy jen dotýkají – nejčastější příčina vady po zpětném načtení.
 */
import type * as r from "replicad";
import { cadLocale, tr } from "../i18n";
import { snapTouchPoints } from "./step-snap";

const MAX = 5;
const KIND = (t: string): string =>
  ({ PLANE: tr("rovina"), CYLINDRE: tr("válec"), CONE: tr("kužel"), SPHERE: tr("koule"), TORUS: tr("anuloid") })[t] ?? tr("obecná plocha");
const num = (v: number) => (Math.abs(v) < 5e-4 ? 0 : v).toLocaleString(cadLocale(), { maximumFractionDigits: 3 });
const at = (p: readonly number[]) => `[${p.map(num).join("; ")}]`;

/** „F1 válec u [-36; 0; 9]“ */
export function badPlaces(shape: r.AnyShape, ids: readonly number[]): string[] {
  const faces = (shape as r.Shape3D).faces;
  try {
    return ids.slice(0, MAX).flatMap((id) => {
      const f = faces[id - 1];
      return f ? [tr("F{0} {1} u {2}", id, KIND(f.geomType), at(f.boundingBox.center))] : [];
    });
  } finally {
    faces.forEach((f) => f.delete());
  }
}

/** body, kde se v modelu dvě plochy dotýkají v jediném bodě */
export const touchPlaces = (shape: r.AnyShape): string[] => snapTouchPoints(shape, false).points.slice(0, MAX).map((p) => at(p.at));
