/**
 * MO28-96: první list z kroku „Výkres“. Dutý rotační díl a sestava s dílem schovaným uvnitř dostanou řez hned (stejně jako
 * z „Výkres auto“): dutina zvenku není vidět a pozice schovaného dílu by ukazovala na jiný. Jen nový list, kterého se uživatel
 * ještě nedotkl; vypnutý nebo jiný řez zůstane.
 */
import { camOf, type DrawingOptions, type DrawingResult, type ViewKey } from "../drawing";
import { turnedAxis } from "../drawing-dims";
import { sectionAt } from "../drawing-section";
import type { PlaneName, Vec3 } from "../types";
import { bladeCut } from "./blade-cut";
import { planAssembly, planViews } from "../w26vykres/plan";

export type SectionPick = Partial<Pick<DrawingOptions, "section" | "sectionIn" | "cuts">>;

const PLANE: PlaneName[] = ["YZ", "XZ", "XY"];
const axisOf = (v: Vec3) => [0, 1, 2].findIndex((i) => Math.abs(v[i]) > 0.9999);

/** Řez pro nový list; null = není potřeba nebo ho uživatel už má. */
export function firstSection(res: Pick<DrawingResult, "brep" | "views" | "balloonInfo">, o: DrawingOptions, assembly: boolean): SectionPick | null {
  if (o.section || o.cuts?.length) return null;
  if (assembly) {
    if (!(res.balloonInfo?.hidden?.length || res.balloonInfo?.inside?.length) || !o.views.front) return null;
    const p = planAssembly(res.views).list[0];
    return p.section ? { section: p.section, sectionIn: "front" } : null;
  }
  if (!res.brep) return null;
  const plan = planViews(res.brep);
  const t = plan.kind === "turned" && plan.list[0].section ? turnedAxis(res.brep) : null;
  if (!t) {
    // MO28-114: list lopatky ukáže až průřez
    const cut = bladeCut(res.brep, res.views, "A");
    return cut ? { cuts: [cut] } : null;
  }
  // pohled, ve kterém osa dílu leží v rovině listu: ten se nakreslí v řezu
  for (const key of ["front", "top", "left"] as ViewKey[]) {
    if (!o.views[key as keyof typeof o.views]) continue;
    const n = axisOf(camOf(key, o.rotation ?? 0).d);
    if (n < 0 || n === axisOf(t.ax.dir)) continue;
    return { section: sectionAt(PLANE[n], Math.round(t.ax.p[n] * 1000) / 1000), sectionIn: key };
  }
  return null;
}

/** Oprava po výpočtu listu s řezem: rovina mimo tělesa → bez řezu; menší obrys nárysu v řezu → řez jako samostatný pohled. */
export function settleSection(before: Pick<DrawingResult, "views">, res: Pick<DrawingResult, "views" | "issues">, o: DrawingOptions): SectionPick | null {
  if (res.issues?.some((i) => i.kind === "section-miss")) return { section: null, sectionIn: undefined };
  const [a, b] = [before, res].map((r) => r.views.find((v) => v.key === o.sectionIn));
  return a && b && (b.w < a.w * 0.999 || b.h < a.h * 0.999) ? { section: o.section, sectionIn: undefined } : null;
}

/** listy založené v této relaci příkazem Nový výkres – jen ty dostanou řez samy */
const fresh = new Set<string>();
export const markFreshSheet = (id: string): void => void fresh.add(id);
export const takeFreshSheet = (id: string): boolean => fresh.delete(id);
