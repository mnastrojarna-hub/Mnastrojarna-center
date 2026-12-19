/**
 * Kolo 17 (asm, S17-06): `vložit "Podsestava"` – otevřená sestava se dřív hlásila „není mezi otevřenými záložkami“,
 * přestože záložka byla otevřená (findPart hledá jen díly). Teď se otevřená sestava vloží jako podsestava (kopie
 * sestavy – jako „Vložit díl / model“ se souborem .mncad sestavy v GUI); sestava do sebe sama nejde.
 */
import type { CadDoc } from "../types";
import type { Workspace } from "../engine/workspace";

const fold = (s: string) => s.trim().toLowerCase();

/** otevřená sestava `name` (záložka) – null, není-li */
export function findOpenAssembly(ws: Workspace, name: string): CadDoc | null {
  const key = fold(name);
  for (const t of ws.tabs()) {
    if (t.kind !== "assembly" || fold(t.title) !== key) continue;
    const d = ws.docOf?.(t.id);
    if (d && d.kind === "assembly") return d;
  }
  return null;
}

/** obsahuje sestava `sub` (do hloubky) podsestavu jménem `name`? – vložení by vytvořilo cyklus */
export function containsAsm(sub: CadDoc, name: string, depth = 0): boolean {
  if (depth > 16) return true;
  if (fold(sub.name) === fold(name)) return true;
  return (sub.components ?? []).some((c) => c.source.kind === "asm" && containsAsm(c.source.doc, name, depth + 1));
}
