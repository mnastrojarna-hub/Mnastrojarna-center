/**
 * Vlna 25 kolo 14 (stopa drw5, cizí agent kola 13 – T04 bod 2): kóta, jejíž prvek modelu zmizel, se nesmí potichu přepojit
 * na jiný prvek.
 *
 * Dřív: po `smazat "Díra 2"` a novém přidání díry na stejné místo `výkres přepočítat` / `výkres dokótovat`
 * * převázal ruční kótu Ø smazané díry na novou díru (kolo 8, a21e) jen s ℹ – zastaralý text „4× Ø6 H7“ zůstal jako platný;
 * * Chytrý popis smazané díry s úpravou uživatele (H7, „?“ zákazníka) zmizel bez hlášení;
 * * výpis přepočtu porovnával kóty podle pořadí, takže „a4 Ø40 skrz → 2× Ø6 ↧10“ vypadalo jako přepojení kóty na jiný prvek.
 *
 * Teď:
 * * ruční kóta vázaná na prvek (`fref`), jehož kotva v pohledu už není (prvek smazán / potlačen), je **osiřelá**
 *   (`why: "feature"`) i tehdy, když na stejném místě leží nový prvek – ⚠ `drawing.dim-detached`, list agenta se neexportuje
 *   a předání ji nevydá jako platnou (`deadFeatureDim`);
 * * vygenerovaný popis díry (`hole:<id>`) s úpravou uživatele, jehož díra zmizela, zůstane na listu jako **zastaralý**
 *   (`staleKept` v mergeSmart) a hlásí se stejně (`staleAutoAttach`) – úprava se neztratí tiše;
 * * výpis přepočtu páruje kóty podle id (`drawing-recompute-values.ts`).
 */
import type { DimAnn, PlacedView } from "../drawing";
import type { DrawingAnnotation } from "../types";

type FRef = { f: string; d: [number, number] } | null;
const baseId = (id: string) => id.split(":")[0];

/** kotvy pohledu (pole i prázdné = pohled kotvy má; undefined = pohled bez kotev, nelze rozhodnout) */
const anchorIds = (v: PlacedView | undefined): Set<string> | null => {
  const an = (v as (PlacedView & { anchors?: { id: string }[] }) | undefined)?.anchors;
  return Array.isArray(an) ? new Set(an.map((x) => baseId(x.id))) : null;
};

/** ruční kóta vázaná na prvky (fref), z nichž v pohledu žádný není – prvek smazán nebo potlačen */
export function deadFeatureDim(v: PlacedView | undefined, a: DimAnn): boolean {
  const fr = ((a as DimAnn & { fref?: FRef[] }).fref ?? []).filter((x): x is NonNullable<FRef> => !!x);
  if (!fr.length) return false;
  const ids = anchorIds(v);
  if (!ids) return false;
  return fr.every((x) => !ids.has(baseId(x.f)));
}

/** klíč vygenerovaného popisu, který patří prvku modelu (popis díry `hole:<id>`) */
export const featureKey = (auto: string | undefined): boolean => !!auto && auto.startsWith("hole:");

/** značka zastaralého vygenerovaného popisu (jeho prvek zmizel, úprava uživatele zůstala) */
export type StaleMark = { stale?: "feature" };
export const isStaleAuto = (a: DrawingAnnotation): boolean => (a as DrawingAnnotation & StaleMark).stale === "feature";

/**
 * Vygenerované popisy prvků s úpravou uživatele, které nová generace Chytrých kót nezná (prvek zmizel): zůstanou na listu
 * jako zastaralé (nikdy tiše nesmazané). `edited` = má úpravu uživatele (tolerance, „?“, revize, ruční poloha).
 */
export function staleKept(ann: readonly DrawingAnnotation[], have: ReadonlySet<string | undefined>, edited: (a: DrawingAnnotation) => boolean, already: readonly DrawingAnnotation[]): DrawingAnnotation[] {
  return ann.filter((a) => featureKey(a.auto) && !have.has(a.auto) && !already.includes(a) && edited(a)).map((a) => (isStaleAuto(a) ? a : (Object.assign({}, a, { stale: "feature" as const }) as DrawingAnnotation)));
}
