"use client";

/**
 * Pohybová studie – to, co potřebuje stránka i bez otevřeného panelu: poloha kroku ve 3D, zvýraznění motoru a pokyny
 * z textových příkazů. Panel sám (motion-panel.tsx) se stahuje až s prvním otevřením (VE28-11); pokyny na něj počkají ve frontě.
 */
import { useSyncExternalStore } from "react";
import type { MotionSignal } from "@/cad/asm-agent-kin";
import type { SpringStep } from "@/cad/asm-spring";
import type { MotionResult } from "@/cad/motion";
import type { Placement, Vec3 } from "@/cad/types";
/* ───────────────────────── sdílený stav zobrazení (poloha kroku, stopa) a pokyny z textových příkazů ───────────────────────── */

/** `springs` = délky pružin v kroku (cad/asm-spring.ts) – zobrazení protáhne síť volné pružiny */
export type View = { pose: Record<string, Placement> | null; trace: Vec3[] | null; springs?: Record<string, SpringStep> | null; /** neplatný krok (bod 8): zobrazená poloha je poslední platného kroku `shows` – 3D okno ho výrazně označí */ invalid?: { step: number; shows: number } | null; /** procesní vrstva (vlna 22, bod 4): výsledek a krok (index do `res.steps`), jehož stav obrobku a odpad 3D okno ukáže */ proc?: { res: MotionResult; k: number } | null };
let view: View = { pose: null, trace: null };
const subs = new Set<() => void>();
const EMPTY: View = { pose: null, trace: null };
export const motionView = {
  get: () => view,
  set(v: View) {
    view = v;
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
};
/** poloha komponent a stopa aktuálního kroku studie (null = studie se nezobrazuje) */
export function useMotionView(): View {
  return useSyncExternalStore(motionView.subscribe, motionView.get, () => EMPTY);
}
/**
 * Zvýraznění motoru ve 3D okně (vlna 22, bod 10): komponenty, které motor skutečně pohání (zkušební posun – cad/motion-reach.ts),
 * řízená vazba a osa se šipkou směru (čáry + popisek; WebGL i softwarový náhled je kreslí jako překryv měření).
 */
export type MotorHighlight = { motor: number | "draft"; mate: string; comps: string[]; lines: [Vec3, Vec3][]; label: { pos: Vec3; text: string } | null };
let hl: MotorHighlight | null = null;
const hlSubs = new Set<() => void>();
export const motorHighlight = {
  get: () => hl,
  set(v: MotorHighlight | null) {
    hl = v;
    hlSubs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    hlSubs.add(f);
    return () => void hlSubs.delete(f);
  },
};
export function useMotorHighlight(): MotorHighlight | null {
  return useSyncExternalStore(motorHighlight.subscribe, motorHighlight.get, () => null);
}
export const queue: MotionSignal[] = [];
export const sigSubs = new Set<() => void>();
/** zrušení běžícího exportu snímků (`pohyb export zrušit` – vlna 24, kolo 4, AS-498): mimo frontu, fronta na export čeká */
let exportCanceller: (() => void) | null = null;
export const setExportCanceller = (f: (() => void) | null) => void (exportCanceller = f);
/** pokyn z textového příkazu „pohyb …“ (přehrát, krok, export) – panel si ho vyzvedne */
export function pushMotionSignal(s: MotionSignal) {
  if (s.cancelExport) {
    exportCanceller?.();
    return;
  }
  queue.push(s);
  sigSubs.forEach((f) => f());
}
