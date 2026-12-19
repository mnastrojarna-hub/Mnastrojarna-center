/**
 * Kolo 17 (asm, S17-08): popis vazby do hlášení konfliktu. Dvě vazby se stejným popisem („Souosost Čep → Deska“ ke dvěma
 * dírám) se dřív nedaly rozlišit („… omezují ji: „Souosost Čep → Deska““). Stejnojmenné vazby dostanou číslo vazby
 * (jako `sestava vazba N …`) a plochy; jedinečné popisy zůstávají beze změny.
 */
import { mateName } from "../motion-quasi";
import { tr } from "../i18n";
import type { Mate } from "../types";

const faceOf = (r: Mate["a"]): string => (r.face >= 0 ? `${r.ent === "edge" ? "E" : r.ent === "vertex" ? "V" : "F"}${r.face + 1}` : "");

export function distinctMateNames(all: readonly Mate[], active: readonly Mate[], comp: (id: string) => string): { label: (m: Mate) => string } {
  const count = new Map<string, number>();
  for (const m of active) {
    const k = mateName(m, comp);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return {
    label: (m) => {
      const base = mateName(m, comp);
      if ((count.get(base) ?? 0) < 2) return base;
      const n = all.findIndex((x) => x.id === m.id) + 1;
      const faces = [faceOf(m.a), faceOf(m.b)].filter(Boolean).join(" → ");
      return faces ? tr("{0} (vazba {1}, {2})", base, n, faces) : tr("{0} (vazba {1})", base, n);
    },
  };
}
