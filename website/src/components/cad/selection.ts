/** Výběr entit ve 3D (jako filtr výběru v ZW3D). */
import { tr } from "@/cad/i18n";
import type { Vec3 } from "@/cad/types";

export type SelFilter = "all" | "feature" | "face" | "edge" | "vertex" | "body" | "component" | "subasm";

export const FILTER_LABEL: Record<SelFilter, string> = {
  all: "Vše",
  feature: "Prvek",
  face: "Plocha",
  edge: "Hrana",
  vertex: "Bod",
  body: tr("Těleso / tvar"),
  component: "Komponenta",
  subasm: "Podsestava",
};

/**
 * Vybraná entita. `compId` = id listové komponenty v sestavě (u podsestav cesta „a/b/c“), `topId` = komponenta nejvyšší úrovně.
 * `index` = index plochy/hrany/vrcholu v tělese dílu, `point` = bod kliknutí ve světových souřadnicích.
 */
export type SelItem =
  | { kind: "face"; index: number; compId?: string; topId?: string; point?: Vec3 }
  /** `at` = uchopený bod na hraně (začátek / konec / střed délky / střed kružnice) – měření a odkazy; `point` je jeho poloha */
  | { kind: "edge"; index: number; compId?: string; topId?: string; point?: Vec3; at?: "start" | "end" | "mid" | "center" }
  | { kind: "vertex"; index: number; compId?: string; topId?: string; point: Vec3 }
  | { kind: "body"; compId?: string; topId?: string; point?: Vec3 }
  | { kind: "component"; compId: string; topId?: string; point?: Vec3 }
  | { kind: "feature"; featureId: string };

export const selKey = (s: SelItem) =>
  s.kind === "feature" ? `f:${s.featureId}` : s.kind === "body" || s.kind === "component" ? `${s.kind}:${s.compId ?? ""}` : `${s.kind}:${s.compId ?? ""}:${s.index}${s.kind === "edge" && s.at ? ":" + s.at : ""}`;

export const SNAP_LABEL: Record<NonNullable<Extract<SelItem, { kind: "edge" }>["at"]>, string> = { start: "začátek hrany", end: "konec hrany", mid: "střed hrany", center: "střed kružnice" };

export const sameSel = (a: SelItem, b: SelItem) => selKey(a) === selKey(b);

export const KIND_LABEL: Record<SelItem["kind"], string> = {
  face: "Plocha",
  edge: "Hrana",
  vertex: "Bod",
  body: tr("Těleso"),
  component: "Komponenta",
  feature: "Prvek",
};

/** Popisek měření v prostoru (kóta). */
export type MeasureGfx = { lines: [Vec3, Vec3][]; points: Vec3[]; labels: { pos: Vec3; text: string }[] };

/**
 * QA3-U51: popis položky měření – uchopený bod hrany (střed délky, konec, střed kružnice) se liší od celé hrany
 * („◦ Střed hrany 9“ × „Hrana 9“); výsledek se počítá k bodu, ne k hraně.
 */
export function measureItemLabel(it: SelItem): string {
  if (it.kind === "edge" && it.at && it.point) {
    const n = it.index + 1;
    return it.at === "mid" ? tr("◦ Střed hrany {0}", n) : it.at === "center" ? tr("◦ Střed kružnice hrany {0}", n) : it.at === "start" ? tr("◦ Začátek hrany {0}", n) : tr("◦ Konec hrany {0}", n);
  }
  return `${tr(KIND_LABEL[it.kind])}${it.kind === "face" || it.kind === "edge" || it.kind === "vertex" ? ` ${it.index + 1}` : ""}`;
}
