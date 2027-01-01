/**
 * Vlna 28, LT28-06 – pořadí výpočtu signálů a algebraické smyčky. Výstup, který závisí jen na stavech, žádné pořadí nepotřebuje.
 * Když se prvky navzájem potřebují ve stejném okamžiku, smyčka se rozřízne v co nejmíň místech a dopočítá Newtonovou metodou.
 * Smyčka se zesílením 1 a víc (kladná zpětná vazba bez zpoždění) nemá použitelné řešení a výpočet ji odmítne.
 */
import { tr } from "../i18n";
import { factorize, Singular, solveLu } from "../w28obvody/linalg";
import { SysError } from "./model";

export type Cell = { name: string; /** hodnoty, ze kterých se výstup počítá přímo */ needs: readonly number[]; gives: readonly number[]; run: (t: number, y: Float64Array) => void };
export type Loop = { names: string[]; /** zesílení smyčky: 0 = jen zdánlivá */ gain: number };
type Ring = { cells: Cell[]; cut: number[]; info: Loop; z: Float64Array; fresh: boolean };
type Item = Cell | Ring;

/** silně souvislé skupiny v pořadí výpočtu (Tarjan) */
function groups(cells: readonly Cell[], skip: ReadonlySet<number>): Cell[][] {
  const by = new Map<number, number>();
  cells.forEach((c, i) => c.gives.forEach((s) => by.set(s, i)));
  const next = cells.map((c) => [...new Set(c.needs.filter((s) => !skip.has(s)).map((s) => by.get(s)).filter((i): i is number => i !== undefined))]);
  const [num, low, on] = [new Int32Array(cells.length).fill(-1), new Int32Array(cells.length), new Uint8Array(cells.length)];
  const stack: number[] = [];
  const out: Cell[][] = [];
  let n = 0;
  const visit = (v: number): void => {
    num[v] = low[v] = n++;
    stack.push(v);
    on[v] = 1;
    for (const w of next[v]) {
      if (num[w] < 0) visit(w), (low[v] = Math.min(low[v], low[w]));
      else if (on[w]) low[v] = Math.min(low[v], num[w]);
    }
    if (low[v] !== num[v]) return;
    const g: number[] = [];
    for (let w = -1; w !== v; ) (w = stack.pop()!), (on[w] = 0), g.push(w);
    out.push(g.sort((a, b) => a - b).map((i) => cells[i]));
  };
  cells.forEach((_, i) => num[i] < 0 && visit(i));
  return out;
}
const own = (c: Cell): boolean => c.needs.some((s) => c.gives.includes(s));

export class Flow {
  private items: Item[] = [];
  readonly loops: Loop[] = [];
  constructor(cells: readonly Cell[], readonly val: Float64Array) {
    for (const g of groups(cells, new Set())) {
      if (g.length === 1 && !own(g[0])) {
        this.items.push(g[0]);
        continue;
      }
      // řez: postupně se vybírá prvek s nejvíc odběrateli, dokud ve zbytku žádná smyčka nezůstane
      const cut = new Set<number>();
      let rest: Cell[][] = [g];
      for (;;) {
        const ring = rest.find((q) => q.length > 1 || q.some((c) => c.needs.some((s) => c.gives.includes(s) && !cut.has(s))));
        if (!ring) break;
        const used = (c: Cell) => c.gives.filter((s) => !cut.has(s) && ring.some((q) => q.needs.includes(s)));
        const weigh = (c: Cell) => ring.filter((q) => used(c).some((s) => q.needs.includes(s))).length / Math.max(1, used(c).length);
        const best = ring.reduce((a, b) => (weigh(b) > weigh(a) ? b : a));
        used(best).forEach((s) => cut.add(s));
        rest = groups(g, cut);
      }
      const info: Loop = { names: g.map((c) => c.name), gain: 0 };
      this.loops.push(info);
      this.items.push({ cells: rest.flat(), cut: [...cut], info, z: new Float64Array(cut.size), fresh: true });
    }
  }
  /** jména prvků v pořadí výpočtu */
  names(): string[] {
    return this.items.flatMap((q) => ("run" in q ? [q.name] : q.cells.map((c) => c.name)));
  }
  run(t: number, y: Float64Array): void {
    for (const q of this.items) {
      if ("run" in q) q.run(t, y);
      else this.solve(q, t, y);
    }
  }
  /** přepnutí: dosavadní řešení smyčky nemusí platit, hledá se znovu z více míst */
  refresh(): void {
    for (const q of this.items) if (!("run" in q)) q.fresh = true;
  }
  private solve(q: Ring, t: number, y: Float64Array): void {
    const from = (z0: ArrayLike<number>) => this.newton(q, t, y, z0);
    const first = from(q.z) ?? from(new Float64Array(q.cut.length));
    if (!first) throw new SysError(q.info.names.join(" → "), tr("algebraická smyčka: prvky se navzájem potřebují ve stejném okamžiku a řešení se nenašlo"), tr("vlož do smyčky zpoždění, přenos 1. řádu nebo integrátor"));
    if (q.fresh) {
      const size = 1 + Math.max(...first.map(Math.abs));
      for (const s of [10 * size, -10 * size]) {
        const other = from(new Float64Array(q.cut.length).fill(s));
        if (other?.some((v, i) => Math.abs(v - first[i]) > 1e-6 * size)) this.refuse(q, tr("má víc řešení"));
      }
      q.fresh = false;
    }
    q.z = first;
    this.pass(q, t, y, first);
  }
  private refuse(q: Ring, why: string): never {
    throw new SysError(q.info.names.join(" → "), tr("algebraická smyčka {0}: prvky se navzájem potřebují ve stejném okamžiku", why), tr("vlož do smyčky zpoždění, přenos 1. řádu nebo integrátor, nebo zmenši její zesílení"));
  }
  /** jeden průchod smyčkou: z hodnot v řezu nové hodnoty v řezu */
  private pass(q: Ring, t: number, y: Float64Array, z: ArrayLike<number>): Float64Array {
    q.cut.forEach((s, i) => (this.val[s] = z[i]));
    const out = new Float64Array(z.length);
    for (const c of q.cells) {
      c.run(t, y);
      // výstup v řezu se schová a ostatním zůstane odhad
      for (const s of c.gives) {
        const i = q.cut.indexOf(s);
        if (i >= 0) (out[i] = this.val[s]), (this.val[s] = z[i]);
      }
    }
    return out;
  }
  private newton(q: Ring, t: number, y: Float64Array, z0: ArrayLike<number>): Float64Array | null {
    const n = q.cut.length;
    let z = Float64Array.from(z0);
    let g = this.pass(q, t, y, z);
    const miss = (a: Float64Array, b: Float64Array) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
    for (let k = 0; k < 60; k++) {
      const r = miss(g, z);
      if (!Number.isFinite(r)) return null;
      const done = r <= 1e-13 * (1 + Math.max(...z.map(Math.abs)));
      if (done && (k > 0 || q.info.gain) && !q.fresh) return z;
      const J = new Float64Array(n * n);
      for (let j = 0; j < n; j++) {
        const d = 1e-6 * Math.max(1, Math.abs(z[j]));
        const a = Float64Array.from(z);
        a[j] += d;
        const up = this.pass(q, t, y, a);
        for (let i = 0; i < n; i++) J[i * n + j] = (i === j ? 1 : 0) - (up[i] - g[i]) / d;
      }
      let step: Float64Array;
      try {
        const lu = factorize(J, n);
        // determinant I − G: 1 − zesílení smyčky; u nuly a pod ní řešení neexistuje nebo by v reálu uteklo
        let det = 1;
        for (let i = 0; i < n; i++) det *= lu.a[i * n + i] / lu.s[lu.p[i]];
        det *= sign(lu.p);
        if (Math.abs(1 - det) > Math.abs(q.info.gain)) q.info.gain = 1 - det;
        if (det <= 1e-9) this.refuse(q, tr("má zesílení 1 nebo větší"));
        step = solveLu(lu, g.map((v, i) => v - z[i]));
      } catch (e) {
        if (e instanceof Singular) this.refuse(q, tr("má zesílení 1 nebo větší"));
        throw e;
      }
      if (done) return z;
      let part = 1;
      for (;;) {
        const a = z.map((v, i) => v + part * step[i]);
        const ga = this.pass(q, t, y, a);
        if (miss(ga, a) < r || part < 1e-4) {
          if (part < 1e-4 && r <= 1e-9 * (1 + Math.max(...z.map(Math.abs)))) return z;
          [z, g] = [a, ga];
          break;
        }
        part /= 2;
      }
    }
    const r = miss(g, z);
    return r <= 1e-9 * (1 + Math.max(...z.map(Math.abs))) ? z : null;
  }
}
/** znaménko permutace */
function sign(p: Int32Array): 1 | -1 {
  const seen = new Uint8Array(p.length);
  let s: 1 | -1 = 1;
  for (let i = 0; i < p.length; i++) {
    for (let k = i, len = 0; !seen[k]; k = p[k], len++) {
      seen[k] = 1;
      if (len) s = s === 1 ? -1 : 1;
    }
  }
  return s;
}
