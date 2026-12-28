/**
 * Rozložený pohled sestavy na listu (vlna 27, VM27-11): kam se která součást odsune, aby byla vidět zvlášť. Pracuje jen
 * s obálkami výskytů. Pořadí je pořadí demontáže – z hromádky se vždy bere součást, kterou na dané straně nic nedrží
 * (šroub dřív než deska, kterou drží), a při rozložení skončí nejdál. Součást, která se vysouvá napříč (boční kolík),
 * se nejdřív posune se svým nositelem a pak ven na svou stranu. Rozdíl od posuvníku ve 3D: tam se střed jen násobí,
 * takže pouzdro v desce se středem ve stejné výšce zůstane schované.
 */
import type { Vec2, Vec3 } from "../types";

export type Box3 = [Vec3, Vec3];
export type Axis = 0 | 1 | 2;
export type ExplodeOpt = { /** velikost mezer [%], 100 = běžná */ pct: number; /** směr rozkládání; bez hodnoty podle sestavy */ axis?: "X" | "Y" | "Z" };
export type Exploded = { /** posun výskytu */ off: Vec3[]; axis: Axis; /** spojnice mezi součástmi po ose montáže */ trails: [Vec3, Vec3][] };

export const EXPLODE_LIM = { min: 10, max: 400 } as const;
const E = 1e-3;
const size = (b: Box3, k: Axis) => b[1][k] - b[0][k];
const mid = (b: Box3): Vec3 => [0, 1, 2].map((k) => (b[0][k] + b[1][k]) / 2) as Vec3;
const others = (a: Axis): [Axis, Axis] => (a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]);
/** překrývají se obálky při pohledu po ose? */
const over = (p: Box3, q: Box3, a: Axis) => others(a).every((k) => p[0][k] < q[1][k] - E && q[0][k] < p[1][k] - E);
/** leží průřez `p` (kolmo k ose) uvnitř průřezu `q`? */
const within = (p: Box3, q: Box3, a: Axis) => others(a).every((k) => p[0][k] >= q[0][k] - 0.05 && p[1][k] <= q[1][k] + 0.05);
const touch = (p: Box3, q: Box3) => [0, 1, 2].every((k) => p[0][k] <= q[1][k] + 0.05 && q[0][k] <= p[1][k] + 0.05);
const lat = (b: Box3, a: Axis) => others(a).reduce<number>((s, k) => s * Math.max(size(b, k), E), 1);
const vol = (b: Box3) => [0, 1, 2].reduce((s, k) => s * Math.max(size(b, k as Axis), E), 1);

/** směry, kterými se součást dá z dotýkajících se dílů vytáhnout: počet dvojic, kde jeden průřez leží v druhém */
function slides(b: readonly Box3[]): [number, number, number][] {
  return b.map((p, i) => [0, 1, 2].map((k) => b.reduce((n, q, j) => n + (i !== j && touch(p, q) && (within(p, q, k as Axis) || within(q, p, k as Axis)) ? 1 : 0), 0)) as [number, number, number]);
}

export function explodeOffsets(boxes: readonly Box3[], opt: ExplodeOpt): Exploded {
  const n = boxes.length;
  const off = boxes.map((): Vec3 => [0, 0, 0]);
  if (n < 2) return { off, axis: 2, trails: [] };
  const sl = n > 600 ? null : slides(boxes);
  const sum = sl ? ([0, 1, 2] as Axis[]).map((k) => sl.reduce((s, x) => s + x[k], 0)) : [0, 0, 1];
  const axis: Axis = opt.axis ? (["X", "Y", "Z"].indexOf(opt.axis) as Axis) : ([2, 0, 1] as Axis[]).reduce((a, k) => (sum[k] > sum[a] ? k : a), 2 as Axis);
  const diag = Math.hypot(...[0, 1, 2].map((k) => Math.max(...boxes.map((b) => b[1][k])) - Math.min(...boxes.map((b) => b[0][k]))));
  const gap = (p: Box3, q: Box3, a: Axis) => (opt.pct / 100) * (0.05 * diag + 0.3 * Math.min(...others(a).map((k) => Math.min(size(p, k), size(q, k)))));
  const side = boxes.map((_, i) => (sl && !opt.axis && !sl[i][axis] ? (([0, 1, 2] as Axis[]).filter((k) => sl[i][k]).sort((x, y) => sl[i][y] - sl[i][x])[0] ?? null) : null));
  const main = boxes.map((_, i) => i).filter((i) => side[i] === null);

  // -- pořadí demontáže: nahoru / dolů po ose, zbude základní díl
  const left = new Set(main);
  const seq: { i: number; up: boolean }[] = [];
  const base = main.reduce((a, i) => (vol(boxes[i]) > vol(boxes[a]) ? i : a), main[0]);
  const free = (i: number, up: boolean) => {
    for (const j of left) if (j !== i && over(boxes[i], boxes[j], axis) && (up ? boxes[j][1][axis] > boxes[i][1][axis] + E : boxes[j][0][axis] < boxes[i][0][axis] - E)) return false;
    return true;
  };
  while (left.size > 1) {
    let best: { i: number; up: boolean; area: number; d: number } | null = null;
    for (const i of left) {
      if (i === base) continue;
      const c = mid(boxes[i])[axis] - mid(boxes[base])[axis];
      for (const up of c >= -E ? [true, false] : [false, true]) {
        if (!free(i, up)) continue;
        const area = lat(boxes[i], axis);
        const d = up === c >= -E ? 0 : 1; // raději na stranu, kde součást leží
        if (!best || d < best.d || (d === best.d && area < best.area - E)) best = { i, up, area, d };
        break;
      }
    }
    if (!best) {
      // vzájemně zaklesnuté obálky: nejmenší průřez na svou stranu
      const i = [...left].filter((x) => x !== base).sort((x, y) => lat(boxes[x], axis) - lat(boxes[y], axis))[0];
      best = { i, up: mid(boxes[i])[axis] >= mid(boxes[base])[axis], area: 0, d: 0 };
    }
    left.delete(best.i);
    seq.push(best);
  }

  // -- rozestoupení od základního dílu ven
  const moved = (i: number): Box3 => [boxes[i][0].map((v, k) => v + off[i][k]) as Vec3, boxes[i][1].map((v, k) => v + off[i][k]) as Vec3];
  const trails: [Vec3, Vec3][] = [];
  const done = main.length ? [base] : [];
  /** osa součásti od její spodní plochy k ploše, ze které vyjela */
  const trail = (i: number, from: number, a: Axis, up: boolean) => {
    const c = mid(moved(i));
    const p = [...c] as Vec3;
    const q = [...c] as Vec3;
    p[a] = moved(i)[up ? 0 : 1][a];
    q[a] = moved(from)[up ? 1 : 0][a];
    trails.push([p, q]);
  };
  for (const { i, up } of seq.reverse()) {
    let far = 0;
    let from = -1;
    for (const j of done) {
      if (!over(boxes[i], boxes[j], axis)) continue;
      const m = moved(j);
      const d = up ? m[1][axis] + gap(boxes[i], boxes[j], axis) - boxes[i][0][axis] : boxes[i][1][axis] - (m[0][axis] - gap(boxes[i], boxes[j], axis));
      if (d > far) [far, from] = [d, j];
    }
    off[i][axis] = up ? far : -far;
    done.push(i);
    if (from >= 0) trail(i, from, axis, up);
  }
  // -- boční součásti: s nositelem a pak ven
  boxes.forEach((b, i) => {
    const a = side[i];
    if (a === null) return;
    const car = main.filter((j) => touch(b, boxes[j])).sort((x, y) => Number(within(b, boxes[y], a)) - Number(within(b, boxes[x], a)) || vol(boxes[y]) - vol(boxes[x]))[0];
    if (car === undefined) return;
    off[i] = [...off[car]] as Vec3;
    const m = moved(car);
    const up = mid(b)[a] >= mid(boxes[car])[a];
    const g = gap(b, boxes[car], a);
    off[i][a] = up ? m[1][a] + g - b[0][a] : m[0][a] - g - b[1][a];
    trail(i, car, a, up);
  });
  return { off, axis, trails };
}

export const moveBox = (b: Box3, o: Vec3): Box3 => [b[0].map((v, k) => v + o[k]) as Vec3, b[1].map((v, k) => v + o[k]) as Vec3];
/** spojnice na listu bez dvojic, které se kryjí */
export function uniqueLines(l: readonly [Vec2, Vec2][]): [Vec2, Vec2][] {
  const seen = new Set<string>();
  return l.filter(([p, q]) => {
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5) return false;
    const k = [p, q].map((x) => x.map((v) => v.toFixed(2)).join()).sort().join("|");
    return seen.has(k) ? false : !!seen.add(k);
  });
}
