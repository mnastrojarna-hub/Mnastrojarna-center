/**
 * Vlna 25, stopa a18 (A18): programový inventář VŠECH příkazů a ovládacích prvků, vytažený z kódu.
 *
 *  - textové příkazy 3D: hlavy příkazů (1–2 vedoucí slova) ze všech řádků AGENT_COMMANDS (jediný zdroj návodu,
 *    taháku i `mncad help commands`), včetně variant oddělených „·“, „/“ a „|“;
 *  - textové příkazy 2D výkresu: registr `commands()` modulu draft;
 *  - ovládací prvky GUI: TIP_MANIFEST (každé tlačítko / položka nabídky / dialog 3D – jeho úplnost vůči zdrojákům
 *    hlídá help/tips.test.ts), tlačítka pásu 2D výkresu (jádro + rozšíření) a klávesové zkratky (settings.ts).
 *
 * Zařazení každé položky do matice (kategorie, u modelování scénáře) je v classes.ts; a18-inventory.test.ts shodí
 * build, když přibude nebo zmizí položka, která v zařazení není.
 */
import { AGENT_COMMANDS } from "../agent";
import { TIP_MANIFEST, type ManifestRow } from "../help/tips-manifest";
import { CS_TIPS, TIP_PACKAGES } from "../help/tips/index";
import { DEFAULT_SHORTCUTS, DEFAULT_SKETCH_SHORTCUTS } from "../settings";

const WORD = /^(?:2d|[\p{Ll}][\p{Ll}-]*)$/u;
const PLACEHOLDER = /^(?:[a-z]{1,2}\d?|[a-z]\d|dx|dy|dz|cx|cy|cz|nx|ny|nz|ux|uy|uz|rx|ry|rz)$/;

/** hlavy jednoho řádku AGENT_COMMANDS (např. „pole“, „pole kruhové“, „otočit“, „posunout“) */
export function headsOfRow(cmd: string): string[] {
  const out = new Set<string>();
  for (const part of cmd.split(/\s+·\s+|\s+\/\s+/)) {
    const toks = part.trim().split(/\s+/);
    if (!toks[0]) continue;
    for (const first of toks[0].split("|")) {
      const ws = [first, ...toks.slice(1)];
      const head: string[] = [];
      for (const w of ws) {
        if (head.length >= 2) break;
        if (!WORD.test(w)) break;
        if (head.length >= 1 && PLACEHOLDER.test(w)) break;
        head.push(w);
      }
      if (head.length) out.add(head.join(" "));
    }
  }
  return [...out];
}

/** hlava → řádky AGENT_COMMANDS (cmd), v pořadí výskytu */
export function commandHeads(): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const row of AGENT_COMMANDS) for (const h of headsOfRow(row.cmd)) m.set(h, [...(m.get(h) ?? []), row.cmd]);
  return m;
}

export type GuiControl = { id: string; label: string; where: string; source: "tip" | "kbd"; pkg: string; cmd?: string };

/** ovládací prvky 3D (TIP_MANIFEST) + klávesové zkratky; `cmd` = rovnocenný textový příkaz z mikronávodu */
export function guiControls(): GuiControl[] {
  const out: GuiControl[] = [];
  for (const pkg of TIP_PACKAGES) {
    const tips = CS_TIPS[pkg] as Record<string, { cmd?: string } | undefined>;
    for (const [id, label, where] of TIP_MANIFEST[pkg] as readonly ManifestRow[]) out.push({ id, label, where, source: "tip", pkg, ...(tips[id]?.cmd ? { cmd: tips[id]!.cmd } : {}) });
  }
  for (const [grp, defs] of [["model", DEFAULT_SHORTCUTS], ["sketch", DEFAULT_SKETCH_SHORTCUTS]] as const)
    for (const [id, key] of Object.entries(defs)) out.push({ id: `kbd:${id}`, label: key, where: `klávesa (${grp})`, source: "kbd", pkg: grp });
  return out;
}
