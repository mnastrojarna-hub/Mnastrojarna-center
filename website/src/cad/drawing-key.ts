import type { CadDoc } from "./types";

/** otisk geometrie dokumentu pro výkres (razítko, název a poznámky listu do něj nepatří; zachycené natočení vazby také ne – polohu
 * dílů nemění, a starší sestavě s ozubením ho otevření převede na nový zápis, hotový výkres by se pak počítal znovu) */
export const docGeometryKey = (d: CadDoc) =>
  JSON.stringify({ f: d.features, v: d.variables, bindings: d.bindings, c: d.configs, a: d.activeConfig, b: d.bodies, k: d.kind ?? "part", comp: d.components, mates: d.mates?.map(({ phase: _p, ...m }) => m) });
