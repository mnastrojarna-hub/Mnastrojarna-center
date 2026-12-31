/** MO28-94: řádky panelu Stupně volnosti – kopie z pole se stejnou volností na jeden řádek, díl bez vazeb jako „bez vazby“. */
import { tr } from "../i18n";
import type { CompFreedom } from "../w26m1/volnosti";

export type FreedomRow = { id: string; name: string; count: number; text: string };

/** název bez pořadí kopie: „Šroub M16×60 (12)“ → „Šroub M16×60“ */
const baseName = (n: string) => n.replace(/ \(\d+\)$/, "");

/** `lines` = řádky protokolu ke komponentám `free` ve stejném pořadí (` „název“: 2 – posuv X, …`) */
export function freedomRows(free: CompFreedom[], lines: string[]): FreedomRow[] {
  const rows = new Map<string, FreedomRow>();
  free.forEach((c, i) => {
    const line = (lines[i] ?? "").trim();
    const head = `„${c.name}“: `;
    const rest = c.dof === 6 && !c.limits.length && !c.motors.length ? tr("6 – bez vazby, hýbe se volně") : line.startsWith(head) ? line.slice(head.length) : line;
    const name = baseName(c.name);
    const key = `${name}|${rest}`;
    const had = rows.get(key);
    if (had) had.count++;
    else rows.set(key, { id: c.id, name, count: 1, text: rest });
  });
  // jediná komponenta si nechá celý název
  return [...rows.values()].map((r) => (r.count === 1 ? { ...r, name: free.find((c) => c.id === r.id)!.name } : r));
}
