/**
 * Vlna 25, kolo 17 (mcpd, AG17-04): duplicitní kóta po změně rozvržení listu.
 *
 * (a) Chytré kóty se po změně rozvržení (`výkres řez XZ`, jiný formát) přegenerují a nová generace přidá kótu / popis, který
 *     už list nese jako vlastní kótu (dokótovat / ruční): „2× Ø6 ↧10“ vedle „2× Ø6 H7“. Nově vygenerovaná poznámka (klíč,
 *     který stará generace neměla) se stejným významem jako vlastní nepomocná kóta listu se nepřidá – rozměr jednou (ISO 129-1).
 *     Dřív vygenerované kóty zůstávají beze změny (jejich duplicitu dál hlásí ⚠ drawing.dim-duplicate).
 * (b) Rada ⚠ drawing.dim-duplicate nesmí navrhnout smazání tolerované kóty (H7, ±, úchylky) – tolerance by zmizela z výkresu.
 *     Nadbytečná je kóta / popis bez tolerance; nesou-li toleranci všechny, rada žádné smazání nenavrhne.
 */
import type { PlacedView } from "../drawing";
import { dimSameMeaning } from "../drawing-dimdup";
import { dimAffixes, dimTolOf, isAuxDim } from "../dim-tol";
import type { DrawingAnnotation } from "../types";
import type { DimAnn } from "../drawing";
import { deadFeatureDim, isStaleAuto } from "../w25drw5/stale-feature";

/** nově vygenerované poznámky (klíč `auto` mimo `oldKeys`), které by zdvojily vlastní nepomocnou kótu listu, vypadnou */
export function dropSmartDupes(gen: DrawingAnnotation[], user: readonly DrawingAnnotation[], oldKeys: ReadonlySet<string>, views: readonly PlacedView[] | undefined): DrawingAnnotation[] {
  if (!views?.length) return gen;
  // integrace kola 17: osiřelá kóta (její prvek smazán – w25drw5) ani zastaralý popis smazané díry rozměr nového prvku
  // nenesou; nová kóta se kvůli nim nevynechá (jinak po smazání osiřelé kóty chybí – R8, a21e T04)
  const dead = (a: DrawingAnnotation) => isStaleAuto(a) || deadFeatureDim(views.find((v) => v.key === (a as { view?: string }).view), a as DimAnn);
  const own = user.filter((a) => (a.type === "dim" || a.type === "callout") && !isAuxDim(a) && !dead(a));
  if (!own.length) return gen;
  return gen.filter((a) => {
    if (!a.auto || oldKeys.has(a.auto) || (a.type !== "dim" && a.type !== "callout") || isAuxDim(a)) return true;
    return !dimSameMeaning(views, own, a).length;
  });
}

/** kóta / popis nese toleranci (strukturovanou, v příponě, uložení popisu) – rada ji ke smazání nenavrhne */
export function dupTolerated(a: DrawingAnnotation): boolean {
  if (a.type === "dim") return !!a.tolerance || !!dimTolOf(a) || dimAffixes(a).tol.length > 0;
  if (a.type === "callout") return !!(a as { tol?: unknown }).tol;
  return false;
}

/** nadbytečný člen duplicitní skupiny: nejvyšší `rank` mezi netolerovanými (při shodě pozdější); null = všechny tolerované */
export function dupVictim(real: readonly DrawingAnnotation[], rank: (a: DrawingAnnotation) => number): DrawingAnnotation | null {
  const free = real.filter((a) => !dupTolerated(a));
  if (!free.length) return null;
  return free.reduce((m, a) => (rank(a) >= rank(m) ? a : m));
}
