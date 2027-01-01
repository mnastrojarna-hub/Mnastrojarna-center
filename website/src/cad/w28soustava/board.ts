/** Vlna 28, LT28-06 – stavebnice soustavy: hodnoty signálů, stavy, hlídače, časové body, měřidla energie. Prvky se do ní zapisují. */
import { tr } from "../i18n";
import type { Cell } from "./graph";
import { id, SysError, type Arg, type Dim } from "./model";

export type Guard = { n: number; look: (t: number, y: Float64Array, to: number[]) => void; fire: (i: number, t: number, y: Float64Array) => void };
/** vzorkovač nebo časovač: `at` = nejbližší okamžik; v něm nejdřív nový výstup, pak se zapamatují vstupy */
export type Clock = { name: string; at: number; needs: readonly number[]; gives: readonly number[]; out?: (t: number) => void; keep?: (t: number) => void; move: (t: number) => void };
export type Account = { name: string; /** zdroj dodává, ztráta bere, zásoba je stav */ kind: "in" | "loss" | "stored"; at: (y: Float64Array) => number };

export class Board {
  /** jméno signálu → místo hodnoty */
  readonly slots = new Map<string, number>();
  readonly names: string[] = [];
  readonly dims: Dim[] = [];
  val = new Float64Array(0);
  y0: number[] = [];
  scale: number[] = [];
  /** stavy, jejichž měřítko se během výpočtu učí z průběhu */
  readonly learn = new Set<number>();
  readonly idle = new Set<number>();
  readonly cells: Cell[] = [];
  readonly reads: ((y: Float64Array) => void)[] = [];
  readonly rates: ((t: number, y: Float64Array, dy: Float64Array) => void)[] = [];
  readonly guards: Guard[] = [];
  readonly clocks: Clock[] = [];
  /** další časové zlomy, které se mění za běhu (konec přestavení ventilu) */
  readonly breaks: ((t: number) => number)[] = [];
  /** po každém přijatém kroku a po každém přepnutí */
  readonly after: ((t: number, y: Float64Array) => void)[] = [];
  /** před začátkem: stavy podle vstupů v čase těsně před nulou */
  readonly warm: ((y: Float64Array) => void)[] = [];
  readonly accounts: Account[] = [];
  /** upozornění, která vzniknou až za běhu (tabulka mimo rozsah) */
  readonly alarms = new Set<string>();
  hmax = Infinity;
  output(el: string, key: string, dim: Dim): number {
    const name = key ? `${el}.${key}` : el;
    if (this.slots.has(id(name))) throw new SysError(el, tr("jméno {0} je použité dvakrát", name), tr("dej každému prvku jiné jméno, velikost písmen nerozhoduje"));
    this.slots.set(id(name), this.names.length);
    this.dims.push(dim);
    return this.names.push(name) - 1;
  }
  seal(): void {
    this.val = new Float64Array(this.names.length);
  }
  find(who: string, ref: string): number {
    const s = this.slots.get(id(ref));
    if (s !== undefined) return s;
    const mine = this.names.filter((n) => id(n).startsWith(`${id(ref).split(".")[0]}.`) && !/\.[fm]$/i.test(n));
    throw new SysError(who, tr("signál {0} neexistuje", ref), mine.length ? tr("k dispozici je {0}", mine.slice(0, 8).join(", ")) : tr("napiš jméno jiného prvku, u tělesa s tečkou: M.x poloha, M.v rychlost"));
  }
  /** vstup jako funkce a místa, na kterých závisí */
  arg(who: string, a: Arg): { get: () => number; needs: number[]; dim: Dim } {
    if (typeof a === "number") return { get: () => a, needs: [], dim: "" };
    const s = this.find(who, a);
    return { get: () => this.val[s], needs: [s], dim: this.dims[s] };
  }
  state(v: number, scale: number, learn = true): number {
    this.scale.push(scale);
    if (learn) this.learn.add(this.y0.length);
    return this.y0.push(v) - 1;
  }
  meter(name: string, kind: "in" | "loss"): number {
    const i = this.state(0, 1, true);
    this.idle.add(i);
    this.accounts.push({ name, kind, at: (y) => y[i] });
    return i;
  }
  cell(name: string, needs: readonly number[], gives: readonly number[], run: Cell["run"]): void {
    this.cells.push({ name, needs, gives, run });
  }
  /** pevný seznam časových bodů, ve kterých se něco přepne */
  clock(c: Omit<Clock, "needs" | "gives"> & Partial<Pick<Clock, "needs" | "gives">>): Clock {
    const q: Clock = { needs: [], gives: [], ...c };
    this.clocks.push(q);
    return q;
  }
}
