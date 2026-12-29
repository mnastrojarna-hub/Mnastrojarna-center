import { noteBug } from "../w28hlaseni/quiet";

/**
 * Vlna 25 kolo 11 (A21, stopa a21h – Z3 cizího agenta kola 10): ZASTARALÁ HODNOTA Z PŘEPSANÉ ÚPRAVY.
 *
 * Kontrola A21 čte rozměry modelu i z řádků deníku `upravit "prvek" klíč=hodnota` (brief-check.ts `journalDims`). Když agent
 * tentýž parametr později upravil znovu (`position=…;17,7` → `position=…;70`) nebo prvek smazal, první hodnota už v modelu
 * není – a přesto ji předávací zpráva dál hlásila jako „doplněno agentem 17,7“. Řádek úpravy, jejíž všechny parametry
 * přepsala pozdější úprava téhož prvku (nebo prvek pozdější `smazat`), se do rozměrů modelu nečte. Platí poslední hodnota.
 */
type Edit = { target: string; keys: string[] } | { del: string[] } | null;

const norm = (s: string) => s.trim().toLowerCase();

async function editOf(line: string): Promise<Edit> {
  const { parseAgentText } = await import("../agent");
  let ops: ReturnType<typeof parseAgentText>["ops"];
  try {
    ops = parseAgentText(line).ops;
  } catch (bug0) {
    noteBug(bug0, "edit-superseded.editOf");
    return null;
  }
  if (ops.length !== 1 || ops[0].k !== "edit") return null;
  const cmd = (ops[0] as { cmd: { kind: string; target?: string; targets?: string[]; pairs?: [string, string][]; patch?: unknown } }).cmd;
  if (cmd.kind === "edit" && cmd.target && cmd.pairs?.length && !cmd.patch) return { target: norm(cmd.target), keys: cmd.pairs.map(([k]) => norm(k)) };
  if (cmd.kind === "delete" && cmd.targets?.length) return { del: cmd.targets.map(norm) };
  return null;
}

/** řádky deníku bez úprav, které pozdější úprava téhož parametru (nebo smazání prvku) přepsala */
export async function withoutSuperseded(lines: readonly string[]): Promise<string[]> {
  const eds = await Promise.all(lines.map(editOf));
  return lines.filter((_, i) => {
    const e = eds[i];
    if (!e || !("target" in e)) return true;
    const later = eds.slice(i + 1);
    if (later.some((x) => x && "del" in x && x.del.includes(e.target))) return false;
    return !e.keys.every((k) => later.some((x) => x && "target" in x && x.target === e.target && x.keys.includes(k)));
  });
}
