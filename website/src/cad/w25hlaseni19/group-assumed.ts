/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-12): ⚠ předpokladů opakované v jednom běhu = jeden řádek s počtem a seznamem.
 *
 * Fronta i stručný protokol dostaly z jedné zakázky desítky stejných ⚠ (`material.density-assumed` u každé komponenty
 * s materiálem jen označením – 56×, `handover.unsourced` u každého předání – 155×). Agent v nich přehlédl ostatní hlášky.
 *
 * Stručný protokol: ⚠ téhož kódu (záznamy s řádkem a bez řádku zvlášť, přes dokumenty běhu) → jeden řádek
 * `⚠ L2,L3,L4 ×3 material.density-assumed "<díl>": materiál jen označením (3×) – hustota je předpoklad: „A“ (7.85 g/cm³ Ocel), …`.
 * Plný protokol a JSON mají dál každý výskyt zvlášť (nic se neztratí). Hlášení: viz job-group.ts (jedno na zakázku).
 * Izomorfní, bez Node API.
 */
import type { Entry } from "../engine/protocol-types";
import { codeArgs } from "../engine/codes";
import { tr } from "../i18n";

/** kódy předpokladů / otevřených bodů, které se opakují u každé položky */
export const ASSUMED_GROUP_CODES: ReadonlySet<string> = new Set(["material.density-assumed", "handover.unsourced"]);

const linesOf = (e: Entry): number[] => [...new Set((e.lines?.length ? e.lines : [e.line]).filter((x): x is number => typeof x === "number" && x >= 0))].sort((a, b) => a - b);

/** položka seznamu: odlišná část hlášky (argumenty šablony), u víc dokumentů i dokument */
function itemOf(e: Entry, manyDocs: boolean): string {
  const a = e.code ? codeArgs(e.code, e.text) : null;
  let s: string;
  if (e.code === "material.density-assumed" && a && a.length >= 3) s = `„${a[0]}“ (${a[1]} g/cm³ ${a[2]})`;
  else if (a && a.length >= 1) s = a[0];
  else s = e.text;
  return manyDocs && e.doc ? `${s} @${e.doc}` : s;
}

/** text sloučeného řádku (doslovné klíče kvůli překladům) */
const label = (code: string, n: number, items: string): string =>
  code === "material.density-assumed"
    ? tr("materiál jen označením ({0}×) – hustota je předpoklad, ne ověřená: {1}", n, items)
    : tr("předání K POTVRZENÍ (A21) {0}× – rozměry bez zdroje potvrdí uživatel: {1}", n, items);

export function groupAssumed(entries: readonly Entry[]): Entry[] {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.level !== "warn" || !e.code || !ASSUMED_GROUP_CODES.has(e.code)) continue;
    const key = `${e.code}\u0000${linesOf(e).length ? "L" : "-"}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const big = new Map<Entry, Entry[]>();
  for (const g of groups.values()) {
    const count = g.reduce((s, e) => s + (e.count ?? 1), 0);
    if (g.length >= 2 || count >= 2) for (const e of g) big.set(e, g);
  }
  if (!big.size) return [...entries];
  const out: Entry[] = [];
  const done = new Set<Entry[]>();
  for (const e of entries) {
    const g = big.get(e);
    if (!g) {
      out.push(e);
      continue;
    }
    if (done.has(g)) continue;
    done.add(g);
    const manyDocs = new Set(g.map((m) => m.doc ?? "")).size > 1;
    const items = [...new Set(g.map((m) => itemOf(m, manyDocs)))];
    const count = g.reduce((s, m) => s + (m.count ?? 1), 0);
    const lines = [...new Set(g.flatMap(linesOf))].sort((a, b) => a - b);
    const { lines: _old, ...first } = g[0];
    void _old;
    out.push({ ...first, line: lines[0] ?? null, ...(lines.length ? { lines } : {}), count, text: label(g[0].code!, count, items.join(", ")) });
  }
  return out;
}
