/**
 * LT28-19: vzájemná poloha dvou dílů téže podsestavy. Podsestava se hýbe jako celek, takže poloha dílů uvnitř se v pohybu nemění;
 * počítaná přes světové souřadnice se ale v každé poloze liší o zaokrouhlení (~1e-7 mm). Kontrola kolizí pak tutéž dvojici
 * počítala v každém kroku znovu a jádro u ploch ležících na sobě (kuželová hlava v zahloubení) hlásilo průnik, který v klidu není.
 * Proto se poloha bere z nejbližší společné podsestavy – v každém kroku bitově stejná.
 */
import { flattenAssembly } from "../assembly";
import type { AsmComponent, CadDoc, Placement } from "../types";

export type InnerRel = (a: readonly string[], b: readonly string[]) => [Placement, Placement] | null;

export function innerRel(doc: CadDoc): InnerRel {
  const maps = new Map<string, Map<string, Placement> | null>();
  const leavesOf = (path: readonly string[]): Map<string, Placement> | null => {
    const key = path.join("/");
    const known = maps.get(key);
    if (known !== undefined) return known;
    let d: CadDoc | null = doc;
    for (const id of path) {
      const src: AsmComponent["source"] | undefined = d?.components?.find((x) => x.id === id)?.source;
      d = src?.kind === "asm" ? src.doc : null;
    }
    const m = d ? new Map(flattenAssembly(d).map((l) => [l.path.join("/"), l.placement])) : null;
    maps.set(key, m);
    return m;
  };
  return (a, b) => {
    let k = 0;
    while (k < a.length - 1 && k < b.length - 1 && a[k] === b[k]) k++;
    if (!k) return null;
    const m = leavesOf(a.slice(0, k));
    const pa = m?.get(a.slice(k).join("/"));
    const pb = m?.get(b.slice(k).join("/"));
    return pa && pb ? [pa, pb] : null;
  };
}
