/**
 * Vlna 26 N20-09: tři souběžné výpočty stroji došla paměť a systém je zabil (kód 137). Před během se porovná VOLNÁ paměť stroje
 * s mezí běhu; když je jí málo, běh to řekne hned (a poradí postupný běh), ne až po zabití. Mez pod celkovou pamětí stroje a radu
 * po zabití řeší w25vykres19/mem-budget.ts a run.killed.
 */
import fs from "node:fs";
import os from "node:os";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

/** paměť, se kterou běžný díl nebo malá sestava doběhne (MB) */
export const LOW_FREE_MB = 1500;

/** volná paměť stroje včetně uvolnitelné mezipaměti (MB) */
export function freeMemoryMB(read: () => string | null = () => {
  try {
    return fs.readFileSync("/proc/meminfo", "utf8");
  } catch (bug0) {
    noteBug(bug0, "mem-start.freeMemoryMB");
    return null;
  }
}): number {
  const kb = /^MemAvailable:\s+(\d+) kB/m.exec(read() ?? "")?.[1];
  return kb ? Math.floor(Number(kb) / 1024) : Math.floor(os.freemem() / 1048576);
}

/** pod touto volnou pamětí stroje už systém zabíjí procesy (MB) */
export const DANGER_FREE_MB = 350;
/** běh menší než tohle nemá smysl zastavovat – paměť drží někdo jiný (MB) */
const WORTH_STOPPING_MB = 800;
/**
 * N19-04 (M1): paměť dojde i běhu pod `--max-mem`, když ji mezitím vezmou jiné programy – list A0 sestavy pak skončil zabitím
 * (kód 137) bez výsledku a bez hlášky. Hlídač proto čte i volnou paměť stroje a běh zastaví sám, dokud to jde říct.
 */
export const machineStarved = (freeMB: number, usedMB: number): boolean => freeMB > 0 && freeMB < DANGER_FREE_MB && usedMB > WORTH_STOPPING_MB;

/** varování před během (null = paměti je dost) */
export function lowMemoryNote(maxMemMB: number, freeMB: number = freeMemoryMB()): string | null {
  const need = Math.min(LOW_FREE_MB, maxMemMB > 0 ? maxMemMB : LOW_FREE_MB);
  if (freeMB >= need) return null;
  return tr("⚠ stroj má volných jen {0} MB paměti a běh smí použít {1} MB – hrozí ukončení systémem (kód 137). Pouštějte výpočty po jednom (mncad davka), nebo snižte --max-mem na {2}", freeMB, maxMemMB || "∞", Math.max(256, Math.floor((freeMB * 0.8) / 64) * 64));
}
