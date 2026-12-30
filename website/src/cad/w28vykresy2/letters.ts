/**
 * MO28-65: písmena řezů, pohledů a detailů jdou na listu po sobě. Detail, který si program založil a pak ho nenakreslil (nevešel se)
 * nebo zase odebral (bez kóty), po sobě mezeru nenechá – zbylé automatické detaily se přepíší na nejbližší volná písmena
 * ve stejném pořadí. Písmeno, které dal uživatel nebo které už je zapsané na jiném pohledu či řezu, se nemění.
 */
import type { DrawingOptions } from "../drawing";
import type { DetailDimRef, DrawingAnnotation } from "../types";

/** ISO 129 / 128: bez I, O a Q (pletou se s číslicemi) – stejná řada jako `nextDetailLabel` */
const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ".split("");

/** staré → nové písmeno automatických detailů; prázdná mapa = pořadí už je v pořádku */
export function detailLetters(o: Pick<Partial<DrawingOptions>, "details" | "section" | "aux" | "cuts">): Map<string, string> {
  const own = (o.details ?? []).filter((d) => d.auto).map((d) => d.label);
  const used = new Set([...(o.section ? ["A"] : []), ...[...(o.aux ?? []), ...(o.cuts ?? []), ...(o.details ?? []).filter((d) => !d.auto)].map((x) => x.label)]);
  const free = LETTERS.filter((l) => !used.has(l));
  const at = (l: string) => LETTERS.indexOf(l);
  return new Map([...own].sort((a, b) => at(a) - at(b)).flatMap((l, i): [string, string][] => (free[i] && free[i] !== l ? [[l, free[i]]] : [])));
}

/** volby a poznámky listu s písmeny po sobě; `null` = není co měnit */
export function closeLetterGaps(o: Partial<DrawingOptions>, anns: readonly DrawingAnnotation[]): { details: NonNullable<DrawingOptions["details"]>; anns: DrawingAnnotation[]; map: Map<string, string> } | null {
  const map = detailLetters(o);
  if (!map.size) return null;
  const key = (v: string) => (v.startsWith("detail:") ? `detail:${map.get(v.slice(7)) ?? v.slice(7)}` : v);
  return {
    map,
    details: (o.details ?? []).map((d) => (d.auto && map.has(d.label) ? { ...d, label: map.get(d.label)! } : d)),
    anns: anns.map((a) => {
      const det = (a as { det?: DetailDimRef }).det;
      const view = key(a.view);
      if (view === a.view && !(det && map.has(det.label))) return a;
      return { ...a, view, ...(det ? { det: { ...det, label: map.get(det.label) ?? det.label } } : {}) } as DrawingAnnotation;
    }),
  };
}
