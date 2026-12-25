/**
 * Vlna 26 N20-09: tři souběžné výpočty stroji došla paměť a systém je zabil (kód 137). Před během se porovná VOLNÁ paměť stroje
 * s mezí běhu; když je jí málo, běh to řekne hned (a poradí postupný běh), ne až po zabití. Mez pod celkovou pamětí stroje a radu
 * po zabití řeší w25vykres19/mem-budget.ts a run.killed.
 */
import fs from "node:fs";
import os from "node:os";
import { tr } from "../i18n";

/** paměť, se kterou běžný díl nebo malá sestava doběhne (MB) */
export const LOW_FREE_MB = 1500;

/** volná paměť stroje včetně uvolnitelné mezipaměti (MB) */
export function freeMemoryMB(read: () => string | null = () => {
  try {
    return fs.readFileSync("/proc/meminfo", "utf8");
  } catch {
    return null;
  }
}): number {
  const kb = /^MemAvailable:\s+(\d+) kB/m.exec(read() ?? "")?.[1];
  return kb ? Math.floor(Number(kb) / 1024) : Math.floor(os.freemem() / 1048576);
}

/** varování před během (null = paměti je dost) */
export function lowMemoryNote(maxMemMB: number, freeMB: number = freeMemoryMB()): string | null {
  const need = Math.min(LOW_FREE_MB, maxMemMB > 0 ? maxMemMB : LOW_FREE_MB);
  if (freeMB >= need) return null;
  return tr("⚠ stroj má volných jen {0} MB paměti a běh smí použít {1} MB – hrozí ukončení systémem (kód 137). Pouštějte výpočty po jednom (mncad davka), nebo snižte --max-mem na {2}", freeMB, maxMemMB || "∞", Math.max(256, Math.floor((freeMB * 0.8) / 64) * 64));
}
