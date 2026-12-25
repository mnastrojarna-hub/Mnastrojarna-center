import { hashPair } from "../assembly";
import type { CadDoc } from "../types";

/**
 * Klíč obsahu dílu, který přežije nový běh skriptu: id prvků jsou náhodná, proto se nahradí pořadím (i v odkazech mezi prvky).
 * Dva stejně postavené díly mají stejný klíč, jakákoli jiná změna dá jiný.
 */
export function stablePartKey(d: CadDoc): string {
  let s = JSON.stringify({ f: d.features, v: d.variables, b: d.bindings, c: d.activeConfig, cf: d.configs });
  d.features.forEach((f, i) => {
    if (f.id.length >= 3) s = s.split(f.id).join(`#${i}`);
  });
  const [a, b] = hashPair(s);
  return `s${a.toString(36)}${b.toString(36)}${s.length.toString(36)}`;
}
