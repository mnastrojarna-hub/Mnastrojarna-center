/**
 * MO28-112: označení komponent sestavy. Stejně pojmenované kusy rozliší pořadové číslo „Čep (2)“ – ve stromu, ve výběru vazby
 * i v seznamu vazeb totéž (dřív číslo ukazoval jen výběr a počítal ho bez vybrané komponenty, takže se lišilo podle ní).
 */
import type { AsmComponent } from "../types";

const memo = new WeakMap<readonly AsmComponent[], Map<string, string>>();

/** označení podle id komponenty; spočítá se jednou na seznam (strom má i tisíce řádků) */
export function compLabels(comps: readonly AsmComponent[]): Map<string, string> {
  let out = memo.get(comps);
  if (out) return out;
  const total = new Map<string, number>();
  for (const c of comps) total.set(c.name, (total.get(c.name) ?? 0) + 1);
  const nth = new Map<string, number>();
  out = new Map();
  for (const c of comps) {
    const n = (nth.get(c.name) ?? 0) + 1;
    nth.set(c.name, n);
    out.set(c.id, total.get(c.name)! > 1 ? `${c.name} (${n})` : c.name);
  }
  memo.set(comps, out);
  return out;
}

/** označení jedné komponenty v seznamu */
export const compLabel = (comps: readonly AsmComponent[] | undefined, c: Pick<AsmComponent, "id" | "name">): string => (comps && compLabels(comps).get(c.id)) ?? c.name;
