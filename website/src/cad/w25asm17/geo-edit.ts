/**
 * Kolo 17 (asm, S17-01): úprava existujícího prvku dílu (`upravit "Díra 1" diameter=15`, přepnutí konfigurace) mění
 * geometrii, ale prvek není v `added`. ⚠ asm.stale-copy jen tehdy, když se geometrie některé kopie dílu v otevřené
 * sestavě opravdu liší od dílu po změně – kopie upravená v sestavě na tutéž podobu (korpus 51-stale-config) zastaralá není.
 */
import { sourceKey } from "../assembly";
import { copyOrigin, originName } from "../asm-refresh";
import type { Workspace } from "../engine/workspace";
import type { CadDoc } from "../types";

export function geoCopyDiffers(ws: Workspace, part: CadDoc): boolean {
  const key = part.name.trim().toLowerCase();
  const sig = copyOrigin(part).sig;
  for (const t of ws.tabs()) {
    if (t.kind !== "assembly") continue;
    const d = ws.docOf?.(t.id);
    for (const c of d?.components ?? []) {
      if (c.source.kind !== "part" || originName(c)?.toLowerCase() !== key) continue;
      if (sourceKey(c.source) !== sig) return true;
    }
  }
  return false;
}
