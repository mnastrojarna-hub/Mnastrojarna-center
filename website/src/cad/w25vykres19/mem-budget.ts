/**
 * Vlna 25 kolo 19, N19-04: souhrnný list A0 sestavy skončil kódem 137 (proces zabit operačním systémem), bez PDF a bez
 * hlášky – hlídač paměti CLI (`--max-mem`, watchdog.ts) by běh ukončil srozumitelně ✗ `run.memory`, ale jeho mez byla nad
 * pamětí, kterou stroj / kontejner procesu skutečně dá (`--max-mem 0` = bez meze, nebo víc než cgroup / RAM), takže dřív
 * zasáhl systém (SIGKILL – nic se nezapíše). Teď se mez hlídače sníží na rozpočet stroje (85 % menší z mezí cgroup a RAM)
 * a CLI to řekne; zabitý běh pak hlásí další volání jako `run.killed` (kolo 18) i s pamětí.
 */
import fs from "node:fs";
import os from "node:os";
import { tr } from "../i18n";

/** podíl fyzické meze, kterou smí běh použít (zbytek: Node, vlákna, systém) */
export const BUDGET_SHARE = 0.85;

export type MemProbe = { totalMB: number; cgroupMB: number | null };

/** mez paměti cgroup v1/v2 (MB), nebo null (bez meze / nečitelná) */
export function cgroupLimitMB(read: (f: string) => string | null = (f) => {
  try {
    return fs.readFileSync(f, "utf8");
  } catch {
    return null;
  }
}): number | null {
  for (const f of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
    const t = read(f)?.trim();
    if (!t || t === "max") continue;
    const b = Number(t);
    if (Number.isFinite(b) && b > 0 && b < 2 ** 60) return Math.floor(b / 1048576);
  }
  return null;
}

export const probeMemory = (): MemProbe => ({ totalMB: Math.floor(os.totalmem() / 1048576), cgroupMB: cgroupLimitMB() });

/** rozpočet paměti běhu (MB) pro daný stroj */
export const machineBudgetMB = (p: MemProbe): number => Math.floor(Math.min(p.totalMB, p.cgroupMB ?? Infinity) * BUDGET_SHARE);

/**
 * mez hlídače pro `--max-mem` (`0` = bez meze): nikdy nad rozpočtem stroje – jinak proces zabije systém (kód 137) dřív,
 * než hlídač ✗ run.memory ohlásí. `note` = řádek pro stderr, když se mez snížila.
 */
export function effectiveMaxMem(requested: number, p: MemProbe = probeMemory()): { mb: number; note?: string } {
  const budget = machineBudgetMB(p);
  if (!(budget > 256)) return { mb: requested };
  if (requested > 0 && requested <= budget) return { mb: requested };
  const mb = budget;
  const what = requested > 0 ? tr("--max-mem {0} MB", requested) : tr("--max-mem 0 (bez meze)");
  return { mb, note: tr("ℹ mez paměti běhu snížena na {0} MB ({1} je nad pamětí stroje {2} MB) – při vyčerpání skončí běh srozumitelně ✗ run.memory, ne zabitím procesu (kód 137); velký list (A0 sestavy) rozdělte na menší listy nebo exportujte po listech", mb, what, Math.min(p.totalMB, p.cgroupMB ?? Infinity)) };
}

/** rada k zabitému běhu podle paměti procesu (MB) před zabitím */
export function killedMemoryHint(rssMB: number | undefined, p: MemProbe = probeMemory()): string {
  if (!rssMB || rssMB < machineBudgetMB(p) * 0.7) return "";
  return tr(" – paměť procesu před ukončením {0} MB z {1} MB stroje: nejspíš vyčerpaná paměť (velký list, A0 sestavy) – rozdělte list nebo exportujte po listech, případně menší --max-mem", rssMB, Math.min(p.totalMB, p.cgroupMB ?? Infinity));
}
