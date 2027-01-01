/**
 * AU28-10: export malého dílu přehrával celý deník zakázky – i desítky velkých dílů, které s ním nesouvisí. Tady se z deníku
 * vybere jen historie jednoho dílu: řádky jeho záložky a záložek, na které se odkazuje názvem (do libovolné hloubky), a řádky
 * s účinkem na celou relaci (nastavení).
 *
 * List, který dílu založil příkaz `výkresy dílů` v sestavě, se přehraje týmž příkazem v záložce dílu (`výkres auto …`).
 *
 * Kontrola tím neslábne: vybrané řádky se přehrají stejně a díl se porovná stejně (geometrie, počet prvků, kóty listů). Když
 * výběr nejde určit (null) nebo výsledek nesedí, přehraje se celý deník (engine/provenance-replay.ts `proveDoc`). Výslovné
 * `zakázka ověřit` přehrává vždy celý deník.
 */
import { parseAgentText } from "../agent";
import { parseGenesis } from "../job-genesis";
import { lineOwn, type OwnDoc, type ReplayRun } from "../provenance";

export type JournalSlice = { runs: ReplayRun[]; own: OwnDoc[]; lines: number; skipped: number };
type Group = { names: Set<string>; text: string; need: boolean };
type Row = { run: number; text: string; group: Group | null; own: OwnDoc[]; /** `výkresy dílů` v sestavě: týž příkaz pro jeden díl */ sheet?: string };

const low = (s: string): string => s.trim().toLowerCase();
/** příkazy s účinkem na celou relaci zůstávají vždy */
const GLOBAL = new Set<string>(["api", "job"]);
/** příkazy sestavy, po kterých není jisté, která záložka je aktivní */
const HOPS = new Set<string>(["open"]);

/** historie dílu `name` z běhů deníku; null = výběr nejde určit nebo by nic neušetřil */
export function sliceJournal(runs: readonly ReplayRun[], recs: readonly OwnDoc[], name: string): JournalSlice | null {
  const groups: Group[] = [];
  const byName = (n: string): Group | undefined => groups.find((g) => g.names.has(low(n)));
  const open = (names: readonly string[]): Group => {
    let g = names.map(byName).find((x) => !!x);
    if (!g) groups.push((g = { names: new Set(), text: "", need: false }));
    for (const n of names) g.names.add(low(n));
    return g;
  };
  const rows: Row[] = [];
  let cur: Group | null = null;
  let ownAt = 0;
  for (const [run, r] of runs.entries()) {
    for (const text of r.lines) {
      const own = lineOwn(text).map((file) => recs[ownAt++] ?? { file });
      const gen = rows.length ? null : parseGenesis(text);
      if (gen) {
        cur = open([gen.name]);
        cur.need = true; // první řádek zakládá relaci
        rows.push({ run, text, group: cur, own });
        continue;
      }
      const p = parseAgentText(text);
      if (p.errors?.length || !p.ops.length) return null;
      const made: string[] = [];
      let group: Group | null | undefined;
      let sheet: string | undefined;
      for (const op of p.ops) {
        if (GLOBAL.has(op.k)) group = null;
        else if (op.k === "out" && op.cmd.kind === "partDrawings" && !op.cmd.plan) sheet = `výkres auto${op.cmd.format ? ` ${op.cmd.format}` : ""}`;
        else if (op.k === "new") made.push(op.name);
        else if (op.k === "open") {
          if (!own[0]?.name) return null;
          cur = open([own[0].name]);
        } else if (op.k === "asm" && op.cmd.k === "tab") {
          const g = typeof op.cmd.target === "string" ? byName(op.cmd.target) : undefined;
          if (!g) return null;
          cur = g;
        } else if (op.k === "asm" && op.cmd.k === "closeTab") {
          const g = typeof op.cmd.target === "string" ? byName(op.cmd.target) : undefined;
          if (!g) return null;
          group = g;
          if (g === cur) cur = null; // aktivní bude jiná záložka – další řádek ji musí určit
        } else if (op.k === "asm" && HOPS.has(op.cmd.k)) return null;
        else if (op.k === "meta" && op.patch.name && cur) cur.names.add(low(op.patch.name));
      }
      if (made.length) cur = open(made);
      if (group === undefined) {
        if (!cur) return null;
        group = cur;
      }
      if (group) group.text += `\n${low(text)}`;
      rows.push({ run, text, group, own, ...(sheet ? { sheet } : {}) });
    }
  }
  const target = byName(name);
  if (!target) return null;
  const queue = [target];
  target.need = true;
  for (const g of queue) for (const o of groups) {
    if (o === g || (o.need && queue.includes(o)) || ![...o.names].some((n) => g.text.includes(n))) continue;
    o.need = true;
    queue.push(o);
  }
  let drawn = false;
  let born = false;
  const keep = rows.flatMap((r): { run: number; text: string; own: OwnDoc[] }[] => {
    if (r.group === target) [born, drawn] = [true, drawn || /^(výkres|drawing|zeichnung)\b/iu.test(r.text.trim())];
    if (!r.group || r.group.need) return [r];
    if (!r.sheet || drawn || !born || name.includes('"')) return [];
    drawn = true;
    return [`záložka "${name}"`, r.sheet].map((text) => ({ run: r.run, text, own: [] }));
  });
  if (keep.length >= rows.length) return null;
  const out = runs.map((r, i): ReplayRun => ({ at: r.at, lines: keep.filter((k) => k.run === i).map((k) => k.text) })).filter((r) => r.lines.length);
  return { runs: out, own: keep.flatMap((k) => k.own), lines: keep.length, skipped: rows.length - keep.length };
}
