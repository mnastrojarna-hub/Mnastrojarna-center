/**
 * Spravedlivá fronta (SV28-02): kdo je na řadě. Firma s méně běžícími úlohami jde první, při shodě ta, na kterou se nejdéle
 * nedostalo – jedna firma s padesáti úlohami proto druhou nezdrží. Tarif s předností počítá s větším dílem, nikoho ale nevytlačí.
 */
export type Waiting = { id: string; firm: string; user: string; created: number; priority: number; /** odhad paměti [MB] */ needMB: number; /** po pádu na paměť: jen samostatně */ alone?: boolean };
export type Running = { id: string; firm: string; user: string; /** větší z odhadu a skutečnosti [MB] */ usedMB: number; alone?: boolean };
export type Rules = { slots: number; perFirm: number; memoryMB: number };

/** kdy firma naposled dostala místo */
export type Turns = Map<string, number>;

export function next(waiting: readonly Waiting[], running: readonly Running[], r: Rules, turns: Turns): Waiting | null {
  if (!waiting.length || running.length >= r.slots || running.some((x) => x.alone)) return null;
  const busy = new Map<string, number>();
  for (const x of running) for (const k of [x.firm, `${x.firm}|${x.user}`]) busy.set(k, (busy.get(k) ?? 0) + 1);
  const own = (x: Waiting) => busy.get(`${x.firm}|${x.user}`) ?? 0; // ani kolega z téže firmy nečeká za celou dávkou druhého
  const firms = [...new Map(waiting.map((x) => [x.firm, x.priority])).entries()].filter(([f]) => (busy.get(f) ?? 0) < r.perFirm);
  const share = (f: string, p: number) => (busy.get(f) ?? 0) / (1 + Math.min(3, Math.max(0, p)) * 0.5);
  firms.sort(([a, pa], [b, pb]) => share(a, pa) - share(b, pb) || (turns.get(a) ?? 0) - (turns.get(b) ?? 0) || a.localeCompare(b));
  const used = running.reduce((n, x) => n + x.usedMB, 0);
  for (const [f] of firms) {
    const mine = waiting.filter((x) => x.firm === f).sort((a, b) => own(a) - own(b) || a.created - b.created || a.id.localeCompare(b.id));
    const first = mine[0];
    if (first.alone) return running.length ? null : first;
    // velká úloha, na kterou teď není paměť, drží své pořadí: menší ji nesmějí předbíhat donekonečna
    if (running.length && used + first.needMB > r.memoryMB) return null;
    return first;
  }
  return null;
}
