/**
 * Průběh v CLI (`--progress`) u stovek dílů (vlna 26, A9): nejvýš jeden řádek za sekundu, s procenty a odhadem zbývajícího času.
 * Do 50 položek se nemění nic – vypíše se každá. První a poslední položka projde vždy.
 */
export const THIN_FROM = 50;

export type ProgressStep = { op: string; index?: number; total?: number; phase?: string };
export type ThinResult = { pct: number; restSec: number | null } | null;

export class ProgressThin {
  private key = "";
  private t0 = 0;
  private i0 = 0;
  private last = 0;
  /** null = řádek vynechat; pro malé operace a pojmenované fáze `pct: -1` (beze změny textu) */
  next(e: ProgressStep, now: number): ThinResult {
    const total = e.total ?? 0;
    if (e.phase || total <= THIN_FROM) return { pct: -1, restSec: null };
    const done = Math.min((e.index ?? 0) + 1, total);
    const key = `${e.op}/${total}`;
    const first = key !== this.key || done < this.i0;
    if (first) {
      this.key = key;
      this.t0 = now;
      this.i0 = done;
    } else if (done < total && now - this.last < 1000) return null;
    this.last = now;
    const run = done - this.i0;
    return { pct: Math.floor((done / total) * 100), restSec: run >= 5 && done < total ? Math.max(1, Math.round((((now - this.t0) / run) * (total - done)) / 1000)) : null };
  }
}
