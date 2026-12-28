/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-01): rozpoznání vývojové kopie (Node). Stav drží dev-copy-state.ts.
 *
 * Vývojová kopie = soubor CLI (vstup `io.entry`) leží v checkoutu repozitáře: od jeho složky nahoru existuje
 * `scripts/netguard.mjs` a zároveň `src/cad/issue-report.ts` (také ve `website/` pod danou složkou), nebo kód běží
 * uvnitř vitestu (proměnná `VITEST` nestačí). Svazek z npm (`node_modules/mncad/mncad.mjs`) ani stažený `mncad.mjs` tyto soubory nad sebou nemají.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { noteBug } from "../w28hlaseni/quiet";
import { underVitest } from "./dev-copy-state";

const has = (d: string) => fs.existsSync(path.join(d, "scripts", "netguard.mjs")) && fs.existsSync(path.join(d, "src", "cad", "issue-report.ts"));

/** kořen checkoutu nad souborem CLI, nebo null */
export function checkoutAbove(entry: string): string | null {
  let d: string;
  try {
    d = path.resolve(path.dirname(entry.startsWith("file:") ? fileURLToPath(entry) : entry));
  } catch (bug0) {
    noteBug(bug0, "dev-copy.checkoutAbove");
    return null;
  }
  for (let i = 0; i < 12; i++) {
    if (has(d)) return d;
    if (has(path.join(d, "website"))) return path.join(d, "website");
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/** důvod „vývojová kopie“ pro tento proces, nebo null (pravý uživatel) */
export function detectDevCopy(entry: string, vitest: boolean = underVitest()): string | null {
  if (vitest) return "vitest";
  const root = checkoutAbove(entry);
  return root ? `checkout ${root}` : null;
}
