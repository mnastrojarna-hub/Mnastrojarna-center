/**
 * MO28-102: díl kreslený na svém místě ve stroji patří do sestavy na její počátek. Vložený díl se dřív vždy odložil vedle
 * a poloha se musela třemi poli vracet na nulu. Volba v nabídce vkládání se pamatuje; hotový díl vrátí tlačítko v panelu.
 */
import { useSyncExternalStore } from "react";
import type { Placement, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

const KEY = "mcad.insertAtOrigin";
let now: boolean | null = null;
const subs = new Set<() => void>();

/** vkládat díly na počátek sestavy (jinak vedle toho, co už v ní je) */
export function insertAtOrigin(): boolean {
  if (now === null) {
    try {
      now = localStorage.getItem(KEY) === "1";
    } catch (bug0) {
      noteBug(bug0, "atOrigin.read");
      now = false; // bez úložiště platí volba do zavření stránky
    }
  }
  return now;
}
export function setInsertAtOrigin(on: boolean): void {
  now = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch (bug0) {
    noteBug(bug0, "atOrigin.write");
  }
  subs.forEach((f) => f());
}
const watch = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useInsertAtOrigin = (): boolean => useSyncExternalStore(watch, insertAtOrigin, () => false);

/** poloha vkládaného dílu: počátek, nebo odložený vedle */
export const insertPosition = (beside: Vec3): Vec3 => (insertAtOrigin() ? [0, 0, 0] : beside);

export const ORIGIN: Placement = { position: [0, 0, 0], rotation: [0, 0, 0] };
export const isAtOrigin = (p: Placement): boolean => [...p.position, ...p.rotation].every((v) => Math.abs(v) < 1e-9);
