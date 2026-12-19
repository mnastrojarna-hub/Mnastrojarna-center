/** Vlna 25 kolo 17 (shdx, S17-09): `edges=all` u ohybu z hrany a lemu (parser obecného prvku, agent.ts). */
/**
 * `prvek sheet.flange edges=all` (i `vše`, `alle`): u ohybu z hrany a lemu „všechny hrany“ = všechny rovné hrany obrysu
 * horní plochy (výchozí výběr při stavbě), ne všech 12 hran desky včetně tloušťkových a spodních (S17-09).
 * Vrací [] (= výchozí) nebo hodnotu beze změny.
 */
export function sheetAllEdges(ext: string, key: string, v: unknown): unknown {
  if ((ext !== "sheet.flange" && ext !== "sheet.hem") || key !== "edges") return v;
  const w = (Array.isArray(v) && v.length === 1 ? v[0] : v) as unknown;
  if (typeof w !== "string") return v;
  const f = w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return ["vse", "all", "vsechny", "alle", "alles"].includes(f) ? [] : v;
}

