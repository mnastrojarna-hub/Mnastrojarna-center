/**
 * U1 (vlna 24, kolo 4, stopa ux2): pořadí polí automatického formuláře prvku rozšíření. Uživatel vybírá bod klikem v modelu,
 * souřadnice jsou jen doplněk – číselný vektor bez vlastního pole „… odkazem“ (např. Posun kopie u Znovu použít nástroj) se
 * ukáže až za poli výběru bodu klikem (Posun od bodu / k bodu). Vektor s vlastním odkazem (`<klíč>Ref`) stojí za ním už v registru.
 */
import type { ExtParam } from "./registry";

export function extParamOrder(params: ExtParam[]): ExtParam[] {
  const lastPoint = params.reduce((k, q, i) => (q.kind === "point" ? i : k), -1);
  if (lastPoint < 0) return params;
  const late = params.filter((q, i) => q.kind === "vec3" && i < lastPoint && !params.some((r) => r.kind === "point" && r.key === `${q.key}Ref`));
  if (!late.length) return params;
  const rest = params.filter((q) => !late.includes(q));
  const at = rest.indexOf(params[lastPoint]);
  return [...rest.slice(0, at + 1), ...late, ...rest.slice(at + 1)];
}

/** Číselný vektor má ve formuláři jen roli doplňku (pod „Přesně…“): ve stejném prvku je pole výběru bodu klikem. */
export const vecIsComplement = (params: ExtParam[]) => params.some((q) => q.kind === "point");

/** Pole „… odkazem“ patřící k vektoru `key` (konvence klíče `<klíč>Ref`), nebo null. */
export const vecRefParam = (params: ExtParam[], key: string): ExtParam | null => params.find((q) => q.kind === "point" && q.key === `${key}Ref`) ?? null;
