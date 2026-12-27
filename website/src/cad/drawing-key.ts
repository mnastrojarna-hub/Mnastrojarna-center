import type { CadDoc } from "./types";

/** otisk geometrie dokumentu pro výkres (razítko, název a poznámky listu do něj nepatří) */
export const docGeometryKey = (d: CadDoc) => JSON.stringify({ f: d.features, v: d.variables, bindings: d.bindings, c: d.configs, a: d.activeConfig, b: d.bodies, k: d.kind ?? "part", comp: d.components, mates: d.mates });
