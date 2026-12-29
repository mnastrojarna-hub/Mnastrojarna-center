/**
 * Průběh otevření velké sestavy jako jeden celek (vlna 26, A9): čtení souboru → struktura → díly z mezipaměti → výpočet dílů na
 * více jádrech procesoru. Ukazatel výpočtu (compute-chip.tsx) ho ukazuje místo průběhu jednotlivého jádra – jedno jádro hlásí
 * jen své dávky, takže by procenta skákala a po doběhnutí hlavního jádra by průběh i Zrušit zmizely, i když pomocná počítají.
 */
import type { CadProgress } from "../kernel-client";

export type OpenProgress = CadProgress & { cancel?: () => void };
let cur: OpenProgress | null = null;
const subs = new Set<(p: OpenProgress | null) => void>();
const emit = () => subs.forEach((f) => f(cur));

export const openProgress = (): OpenProgress | null => cur;
export function onOpenProgress(fn: (p: OpenProgress | null) => void): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}
export type OpenRun = {
  /** hotovo `done` z `total` dílů; `name` = díl, který se právě počítá */
  step(done: number, name?: string, total?: number): void;
  end(): void;
};
/** Začne průběh; `cancel` zruší celou operaci (tlačítko Zrušit). Souběžně běží nejvýš jeden – novější ho nahradí. */
export function beginOpen(op: string, total: number, cancel?: () => void, type?: string): OpenRun {
  const at = Date.now();
  const me: OpenProgress = { op, phase: total ? "feature" : "start", index: -1, total, startedAt: at, featureAt: at, ...(type ? { type } : {}), ...(cancel ? { cancel } : {}) } as OpenProgress;
  const mine = me;
  let last = mine;
  cur = me;
  emit();
  return {
    step(done, name, total) {
      if (cur !== last) return;
      // čas od posledního pokroku se počítá od dokončeného dílu, ne od každé zprávy
      const moved = done !== last.index + 1;
      cur = last = { ...last, index: done - 1, ...(name !== undefined ? { name } : {}), ...(total !== undefined ? { total } : {}), featureAt: moved ? Date.now() : last.featureAt };
      emit();
    },
    end() {
      if (cur !== last) return;
      cur = null;
      emit();
    },
  };
}
/** Zruší běžící otevření; false = žádné neběží. */
export function cancelOpen(): boolean {
  const c = cur?.cancel;
  if (!c) return false;
  c();
  return true;
}
