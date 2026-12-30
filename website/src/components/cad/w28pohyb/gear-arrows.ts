"use client";
/** KT28-15: šipky otáčení kol ve 3D okně – sdílený stav mezi seznamem vazeb a oknem modelu (překryv měření). */
import { useSyncExternalStore } from "react";
import type { Vec3 } from "@/cad/types";

export type GearArrows = { mate: string; points: Vec3[]; lines: [Vec3, Vec3][]; labels: { pos: Vec3; text: string }[] };
let now: GearArrows | null = null;
const subs = new Set<() => void>();
export const gearArrows = {
  get: () => now,
  set(v: GearArrows | null) {
    if (v === now) return;
    now = v;
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
};
export const useGearArrows = (): GearArrows | null => useSyncExternalStore(gearArrows.subscribe, gearArrows.get, () => null);
