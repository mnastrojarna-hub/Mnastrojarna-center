/**
 * Hledání podle osy a místa bez porovnávání každého s každým (RZ28-08: deska s 1000 dírami). Rejstřík vrací jen kandidáty –
 * přesnou podmínku si volající ověří sám, takže výsledek je stejný jako průchodem celého seznamu.
 */
type V2 = readonly [number, number];
type V3 = readonly [number, number, number];

/** rejstřík bodů po čtvercích 1 mm: `near(q)` = pořadí bodů do 1 mm od q (a pár dalších), vzestupně */
export class PointIndex {
  private cells = new Map<string, number[]>();
  constructor(pts: readonly V2[], idx?: readonly number[]) {
    pts.forEach((p, i) => {
      const k = `${Math.floor(p[0])},${Math.floor(p[1])}`;
      const l = this.cells.get(k);
      if (l) l.push(idx ? idx[i] : i);
      else this.cells.set(k, [idx ? idx[i] : i]);
    });
  }
  near(q: V2): number[] {
    const [x, y] = [Math.floor(q[0]), Math.floor(q[1])];
    const out: number[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.cells.get(`${x + i},${y + j}`) ?? []) out.push(n);
    return out.length > 1 ? out.sort((a, b) => a - b) : out;
  }
}

const axisK = (d: V3): number => [0, 1, 2].findIndex((k) => Math.abs(d[(k + 1) % 3]) < 1e-9 && Math.abs(d[(k + 2) % 3]) < 1e-9);
const flat = (p: V3, k: number): V2 => [p[(k + 1) % 3], p[(k + 2) % 3]];

/** pod tolik položek se rejstřík nevyplatí */
const FEW = 40;

/** osy (bod, směr): `near` = položky, jejichž osa může být do 1 mm od osy dotazu */
export class AxisIndex<T> {
  private by: (PointIndex | null)[] | null = null;
  private rest: number[] = [];
  constructor(private list: readonly T[], at: (x: T) => { p: V3; dir: V3 }) {
    if (list.length < FEW) return;
    const pts: { q: V2; i: number }[][] = [[], [], []];
    list.forEach((x, i) => {
      const { p, dir } = at(x);
      const k = axisK(dir);
      if (k < 0) this.rest.push(i);
      else pts[k].push({ q: flat(p, k), i });
    });
    this.by = pts.map((l) => (l.length ? new PointIndex(l.map((x) => x.q), l.map((x) => x.i)) : null));
  }
  near(p: V3, dir: V3): readonly T[] {
    const k = this.by ? axisK(dir) : -1;
    if (k < 0) return this.list;
    const hit = this.by![k]?.near(flat(p, k)) ?? [];
    return (this.rest.length ? [...hit, ...this.rest].sort((a, b) => a - b) : hit).map((i) => this.list[i]);
  }
}

/** rejstřík k danému poli – spočítá se jednou (pole se po výtahu nemění) */
export function axisIndexOf<T extends object>(at: (x: T) => { p: V3; dir: V3 }): (list: readonly T[]) => AxisIndex<T> {
  const memo = new WeakMap<readonly T[], { n: number; x: AxisIndex<T> }>();
  return (list) => {
    const hit = memo.get(list);
    if (hit && hit.n === list.length) return hit.x;
    const x = new AxisIndex(list, at);
    memo.set(list, { n: list.length, x });
    return x;
  };
}
