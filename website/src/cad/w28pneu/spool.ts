/** Vlna 28, LT28-02 a LT28-03 – rozvodič: otevření čtyř průchodů v čase, stejné pro vzduch i olej. */
export type Center = "closed" | "vented" | "pressure";
/** průchody zdroj→A, A→odvod, zdroj→B, B→odvod */
export type Path = 0 | 1 | 2 | 3;
/** v první půlce přestavení zavírá staré průchody, v druhé otevírá nové */
export class Spool {
  private from: readonly number[];
  private to: readonly number[];
  private at = -Infinity;
  constructor(readonly shift: number, start: readonly number[]) {
    this.from = this.to = start;
  }
  open(k: Path, t: number): number {
    const [a, b] = [this.from[k], this.to[k]];
    if (a === b) return a;
    const s = this.shift ? (t - this.at) / this.shift : t >= this.at ? 1 : 0;
    const part = Math.min(1, Math.max(0, b > a ? 2 * s - 1 : 2 * s));
    return a + (b - a) * part;
  }
  set(t: number, to: readonly number[]): void {
    this.from = ([0, 1, 2, 3] as Path[]).map((k) => this.open(k, t));
    this.to = to;
    this.at = t;
  }
  next(t: number): number {
    for (const q of [this.at, this.at + this.shift / 2, this.at + this.shift]) if (q > t) return q;
    return Infinity;
  }
}
export const OUT = [1, 0, 0, 1] as const;
export const IN = [0, 1, 1, 0] as const;
export const centerOf = (c: Center): readonly number[] => ({ closed: [0, 0, 0, 0], vented: [0, 1, 0, 1], pressure: [1, 0, 1, 0] })[c];
