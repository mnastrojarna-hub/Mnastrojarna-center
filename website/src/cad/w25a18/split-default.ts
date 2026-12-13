/**
 * Vlna 25, kolo 9 (a18b, nález F6): výchozí poloha roviny u nového prvku Rozdělit na tělesa / Rozříznout z GUI.
 *
 * Dřív formulář otevřel rovinu XY v poloze 0 – na dílu, který začíná v Z = 0 (kvádr 40 20 10), rovina těleso
 * neprochází a formulář hned ukázal chybu „Rovina těleso nerozdělí“, dokud uživatel polohu nezměnil. Teď je výchozí
 * poloha střed obálky dílu ve směru normály roviny (XY → Z, XZ → Y, YZ → X), takže první náhled je platný řez.
 * Textový příkaz se nemění: `rozdělit XY` / `rozříznout XY` bez odsazení dál znamená polohu 0 (zápis je výslovný).
 */
import type { PlaneName, Vec3 } from "../types";

const AXIS: Record<PlaneName, 0 | 1 | 2> = { XY: 2, XZ: 1, YZ: 0 };

/** střed obálky ve směru normály základní roviny (zaokrouhleno na 0,001 mm); bez obálky undefined */
export function centeredPlaneOffset(plane: PlaneName, bbox: readonly [Vec3, Vec3] | null | undefined): number | undefined {
  if (!bbox) return undefined;
  const i = AXIS[plane];
  const lo = bbox[0][i];
  const hi = bbox[1][i];
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || !(hi > lo)) return undefined;
  return Math.round(((lo + hi) / 2) * 1000) / 1000;
}

/** doplní výchozí polohu roviny nového prvku splitBodies / split (jiný typ nebo bez tělesa = beze změny) */
export function withCenteredSplit<F extends { type: string }>(f: F, bbox: readonly [Vec3, Vec3] | null | undefined): F {
  if (f.type !== "splitBodies" && f.type !== "split") return f;
  const plane = (f as unknown as { plane?: PlaneName }).plane;
  if (!plane) return f;
  const off = centeredPlaneOffset(plane, bbox);
  return off === undefined ? f : { ...f, offset: off };
}
