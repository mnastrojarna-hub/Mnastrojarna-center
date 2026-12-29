/**
 * Slovníky pro Node (CLI, testy, sestavení stránek): oba jazyky hned. V prohlížeči ho next.config.mjs vymění za `dicts.web.ts`,
 * který slovník stáhne, až když je potřeba (VE28-11 – český uživatel stahoval 1,6 MB překladů navíc).
 */
export { DE } from "./de";
export { EN } from "./en";
export const fetchDict = async (_l: "en" | "de"): Promise<void> => undefined;
/** jazyky, jejichž slovník je v paměti */
export const ready = new Set<"en" | "de">(["en", "de"]);
