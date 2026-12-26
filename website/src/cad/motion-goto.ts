/**
 * Mezipoloha kolize mezi kroky a minima vůle (QA3-U144; vlna 24, kolo 4 – AS-526): JEDNO místo pro tlačítka panelu
 * („⚠ Kolize mezi kroky…“, „Na minimum…“) i textový příkaz `pohyb přejít kolize [N] | minimum` (cad/asm-agent-motion-ui.ts).
 * Čistý modul (Node) – polohy komponent v mezipoloze, čas, motory a popis; bez polohy (nedohledáno) jen krok.
 */
import { fmt } from "./agent-asm";
import { leafLabel } from "./clash-report";
import { tr } from "./i18n";
import type { MotionResult } from "./motion";
import { clearanceOf, type BetweenHit, type ClearanceMin, type ClearancePair } from "./motion-clearance";
import type { CadDoc, Placement, Vec3 } from "./types";

/** mezipoloha zobrazená místo kroku `k`: polohy komponent mezi kroky `k` a `k + 1`, čas, motory, popis, úsečka vůle */
export type MidPose = { k: number; t: number; place: Record<string, Placement>; text: string; motors?: number[]; gap?: { p1: Vec3; p2: Vec3; d: number }; /** kolize (ne minimum vůle) */ clash?: true };

/** krok pro skok na minimum: dohledaná poloha mezi kroky → nejbližší krok úseku (kolo 6), jinak začátek úseku / krok minima */
export const jumpStep = (m: ClearanceMin): number => (m.between ? (m.located ? Math.min(m.between[1], Math.max(m.between[0], Math.round(m.pos))) : m.between[0]) : Math.round(m.pos));

/** kolize nalezené mezi kroky (zjemněním / spojitou kontrolou) v pořadí výsledku */
export const betweenHits = (res: MotionResult | null | undefined): BetweenHit[] => clearanceOf(res).between ?? [];

/** popis kolize mezi kroky (tlačítko panelu i text) */
export const betweenLabel = (h: BetweenHit, doc: CadDoc): string => tr("Kolize mezi kroky {0} a {1}: „{2}“ × „{3}“ (poloha {4}) – v krocích samotných není", h.k0, h.k1, leafLabel(doc, [h.a]), leafLabel(doc, [h.b]), fmt(h.pos, 3));

/** mezipoloha kolize mezi kroky; null = poloha nedohledána (jen krok `h.k0`) */
export function clashMid(h: BetweenHit): MidPose | null {
  return h.place ? { k: h.k0, t: h.t, place: h.place, motors: h.motors, clash: true, text: tr("kolize mezi kroky {0} a {1} (poloha {2})", h.k0, h.k1, fmt(h.pos, 3)) } : null;
}

/** sledovaná dvojice s nejmenší vůlí (první s minimem – jako panel) */
export const bestMinPair = (res: MotionResult | null | undefined): (ClearancePair & { min: ClearanceMin }) | null =>
  (clearanceOf(res).clearance?.pairs.find((p) => p.min) as (ClearancePair & { min: ClearanceMin }) | undefined) ?? null;

/** mezipoloha minima vůle; null = minimum v kroku nebo poloha nedohledána (pak krok `jumpStep`) */
export function minMid(m: ClearanceMin): MidPose | null {
  if (!m.between || !m.place) return null;
  return { k: m.between[0], t: m.t, place: m.place, motors: m.motors, text: tr("minimum vůle {0} mm mezi kroky {1} a {2}", fmt(m.d, 4), m.between[0], m.between[1]), ...(m.p1 && m.p2 ? { gap: { p1: m.p1, p2: m.p2, d: m.d } } : {}) };
}
