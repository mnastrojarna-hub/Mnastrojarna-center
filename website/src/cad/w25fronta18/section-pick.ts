/**
 * Kolo 18 (fronta, AG1-04): výchozí řez `výkres z modelu`. Dřív vždy „řez XZ“ s odsazením 0 – těleso mimo rovinu Y = 0
 * (válec na Y 10, díl vysunutý ze skici mimo počátek) dalo ✗ drawing.section-miss a STOP celého příkazu.
 *
 * Řez jde osou rotačního prvku (válec / trubka: rovina, která osu obsahuje), jinak středem obálky tělesa. Rovina mimo
 * obálku se nikdy nevybere: když osa leží mimo těleso (např. jen díra), řez jde středem obálky.
 */
import type { PlaneName, Vec3 } from "../types";
import { SECTION_AXIS, sectionAt } from "../drawing-section";

type Feat = { type: string; axis?: unknown; position?: Vec3; mode?: string };
export type SectionPick = { plane: PlaneName; offset: number; coord: number; by: "axis" | "center" };

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** rovina a odsazení (konvence skici) výchozího řezu pro díl s obálkou `bbox` */
export function pickSection(features0: readonly unknown[], bbox: [Vec3, Vec3] | null | undefined, plane0: PlaneName = "XZ"): SectionPick | null {
  if (!bbox) return null;
  const features = features0 as readonly Feat[];
  const inside = (pl: PlaneName, c: number) => c > bbox[0][SECTION_AXIS[pl]] + 1e-6 && c < bbox[1][SECTION_AXIS[pl]] - 1e-6;
  const rot = features.find((f) => (f.type === "cylinder" || f.type === "tube") && f.mode !== "cut" && f.position && typeof f.axis === "string");
  if (rot) {
    const ax = String(rot.axis).toLowerCase();
    // rovina obsahující osu: osa Z nebo X → XZ (souřadnice Y osy), osa Y → YZ (souřadnice X osy)
    const pl: PlaneName = ax === "y" ? "YZ" : "XZ";
    const c = r3(rot.position![SECTION_AXIS[pl]]);
    if (inside(pl, c)) return { plane: pl, offset: sectionAt(pl, c).offset, coord: c, by: "axis" };
  }
  const k = SECTION_AXIS[plane0];
  const c = r3((bbox[0][k] + bbox[1][k]) / 2);
  if (!(bbox[1][k] - bbox[0][k] > 1e-6)) return null;
  return { plane: plane0, offset: sectionAt(plane0, c).offset, coord: c, by: "center" };
}

/** část příkazu `výkres …` pro řez: „řez XZ odsazení −10,5“ (odsazení s tečkou – parser výkresu) */
export const sectionPart = (p: SectionPick): string => `řez ${p.plane} odsazení ${p.offset}`;
