/**
 * Vlna 28 (MO28-59, MO28-42): obrys rotačního dílu jako očíslované body. Buben rotoru má v řezu dvě stě bodů a tenký plášť čtrnáct
 * průměrů vedle sebe – kóty se do řezu nevejdou. Obrys se vypíše do tabulky (číslo bodu, Ø, délka od základny); prvek, který se
 * opakuje (devět drážek pro lopatky), má body označené písmeny ve zvětšeném detailu a v tabulce svůj řádek pro každý výskyt.
 *
 * Čistá funkce nad výtahem tělesa (PartGeom) – hodnoty jsou skutečné rozměry modelu, nic se neodměřuje z výkresu.
 */
import type { PartGeom } from "../drawing-dims-geom";
import type { Vec3 } from "../types";

/** bod obrysu: `t` = poloha podél osy, `r` = poloměr [mm modelu] */
export type RT = { t: number; r: number };
export type Pattern = { /** písmeno skupiny v tabulce (A, B …) přidělí až list */ runs: number[][] };
export type Outline = { ax: { dir: Vec3; p: Vec3 }; pts: RT[]; /** opakované prvky: indexy bodů po výskytech */ patterns: Pattern[] };

const E = 1e-3;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const same = (a: RT, b: RT) => Math.abs(a.t - b.t) < E && Math.abs(a.r - b.r) < E;

/** aspoň tolik výskytů a bodů na výskyt, aby šlo o opakovaný prvek pro detail */
const TIMES = 3;
const POINTS = 5;
const MOST = 14;

/** osa s největší plochou vnějších válců a kuželů, rovnoběžná s osou souřadnic */
function mainAxis(g: PartGeom): { dir: Vec3; p: Vec3 } | null {
  const by = new Map<string, { dir: Vec3; p: Vec3; area: number }>();
  for (const c of [...g.cyls, ...g.cones]) {
    if (!c.ext || !c.dir.some((x) => Math.abs(x) > 0.9999)) continue;
    const key = [...c.dir.map(Math.abs), ...c.p].map((x) => Math.round(x * 100)).join();
    const q = by.get(key);
    if (q) q.area += c.area;
    else by.set(key, { dir: c.dir, p: c.p, area: c.area });
  }
  return [...by.values()].sort((a, b) => b.area - a.area)[0] ?? null;
}

/** uzavřené obrysy poloviny řezu (řetězy hran) z válců, kuželů a čel dílu; `null` = díl není čistě z nich (zaoblení, volné plochy) */
export function outline(g: PartGeom): Outline | null {
  const ax = mainAxis(g);
  if (!ax || g.tori.length) return null;
  const on = (c: { dir: Vec3; p: Vec3 }) => {
    if (Math.abs(dot(c.dir, ax.dir)) < 0.9999) return false;
    const d: Vec3 = [c.p[0] - ax.p[0], c.p[1] - ax.p[1], c.p[2] - ax.p[2]];
    const k = dot(d, ax.dir);
    return Math.hypot(d[0] - k * ax.dir[0], d[1] - k * ax.dir[1], d[2] - k * ax.dir[2]) < 1e-2;
  };
  const edges: [RT, RT][] = [];
  const side = (c: { dir: Vec3 }) => Math.sign(dot(c.dir, ax.dir));
  for (const c of g.cyls) if (on(c)) edges.push([{ t: c.t0 * side(c), r: c.r }, { t: c.t1 * side(c), r: c.r }]);
  for (const c of g.cones) if (on(c)) edges.push([{ t: c.t0 * side(c), r: c.r0 }, { t: c.t1 * side(c), r: c.r1 }]);
  if (edges.length < 3) return null;
  // čelo spojuje sousední konce plášťů ležící v téže rovině: hrany kružnic čela od osy ven po dvojicích
  for (const p of g.planes) {
    if (Math.abs(dot(p.n, ax.dir)) < 0.9999) continue;
    const t = dot(p.c, ax.dir);
    const rs = [...new Set(p.circles.filter((c) => on({ dir: ax.dir, p: c.c })).map((c) => Math.round(c.r * 1e4) / 1e4))].sort((a, b) => a - b);
    if (rs.length === 1) edges.push([{ t, r: 0 }, { t, r: rs[0] }]);
    else if (rs.length >= 2) edges.push([{ t, r: rs[0] }, { t, r: rs[rs.length - 1] }]);
  }
  const pts: RT[] = [];
  const id = (q: RT) => {
    const i = pts.findIndex((p) => same(p, q));
    return i >= 0 ? i : pts.push({ t: q.t, r: q.r }) - 1;
  };
  const link = new Map<number, number[]>();
  for (const [a, b] of edges) {
    const [i, j] = [id(a), id(b)];
    if (i === j) continue;
    for (const [x, y] of [[i, j], [j, i]]) (link.get(x) ?? link.set(x, []).get(x)!).push(y);
  }
  // pořadí bodů po obrysu: od nejlevějšího vnějšího bodu, vnější strana napřed
  const order: number[] = [];
  const seen = new Set<number>();
  const starts = pts.map((_, i) => i).sort((a, b) => pts[a].t - pts[b].t || pts[b].r - pts[a].r);
  for (const s of starts) {
    if (seen.has(s)) continue;
    let at = s;
    const first = (link.get(s) ?? []).filter((k) => !seen.has(k)).sort((a, b) => pts[b].t - pts[a].t || pts[b].r - pts[a].r);
    seen.add(at);
    order.push(at);
    let next: number | undefined = first[0];
    while (next !== undefined) {
      at = next;
      seen.add(at);
      order.push(at);
      next = (link.get(at) ?? []).find((k) => !seen.has(k));
    }
  }
  const sorted = order.map((i) => pts[i]).filter((p) => p.r > E);
  return { ax, pts: sorted, patterns: patterns(sorted) };
}

/** směr hrany mezi sousedními body obrysu (osm směrů) */
const turn = (a: RT, b: RT) => `${Math.abs(b.t - a.t) < E ? 0 : Math.sign(b.t - a.t)}${Math.abs(b.r - a.r) < E ? 0 : Math.sign(b.r - a.r)}`;

/** opakované úseky obrysu se stejným sledem směrů hran, které jsou proti dílu malé (vejdou se do detailu) */
export function patterns(pts: readonly RT[]): Pattern[] {
  const n = pts.length;
  const size = Math.max(...pts.map((p) => p.t)) - Math.min(...pts.map((p) => p.t));
  const dir = pts.slice(1).map((p, i) => turn(pts[i], p));
  const used = new Set<number>();
  const out: Pattern[] = [];
  const extent = (i: number, m: number) => {
    const q = pts.slice(i, i + m);
    return Math.max(Math.max(...q.map((p) => p.t)) - Math.min(...q.map((p) => p.t)), Math.max(...q.map((p) => p.r)) - Math.min(...q.map((p) => p.r)));
  };
  for (let round = 0; round < 3; round++) {
    let best: { runs: number[][]; gain: number } | null = null;
    for (let m = POINTS; m <= MOST; m++) {
      const by = new Map<string, number[]>();
      for (let i = 0; i + m <= n; i++) {
        if (extent(i, m) > 0.1 * size || Array.from({ length: m }, (_, k) => i + k).some((k) => used.has(k))) continue;
        const key = dir.slice(i, i + m - 1).join("|");
        const l = by.get(key) ?? by.set(key, []).get(key)!;
        if (!l.length || i - l[l.length - 1] >= m) l.push(i);
      }
      for (const l of by.values()) {
        // podobná velikost výskytů – jinak nejde o týž prvek
        const e = l.map((i) => extent(i, m)).sort((a, b) => a - b);
        if (l.length < TIMES || e[e.length - 1] > 2.5 * e[0]) continue;
        const gain = (l.length - 1) * m - e[e.length - 1] / size;
        if (!best || gain > best.gain) best = { runs: l.map((i) => Array.from({ length: m }, (_, k) => i + k)), gain };
      }
    }
    if (!best) break;
    for (const r of best.runs) for (const k of r) used.add(k);
    out.push({ runs: best.runs });
  }
  return out;
}

export type Row = { /** označení bodu na listu („12“, „B3c“) */ n: string; d: number; /** délka od základny (levé čelo listu) */ x: number; at: RT };

/** řádky tabulky; `letter(i)` = písmeno detailu i-tého opakovaného prvku; `flip` = základna je na konci s větším t */
export function profileRows(o: Outline, letter: (i: number) => string, flip = false): Row[] {
  const ts = o.pts.map((p) => p.t);
  const base = flip ? Math.max(...ts) : Math.min(...ts);
  const name = new Map<number, string>();
  o.patterns.forEach((p, i) => p.runs.map((r) => r).sort((a, b) => Math.abs(o.pts[a[0]].t - base) - Math.abs(o.pts[b[0]].t - base)).forEach((r, k) => r.forEach((q, j) => name.set(q, `${letter(i)}${k + 1}${String.fromCharCode(97 + j)}`))));
  let k = 0;
  const own: Row[] = [];
  const rest: Row[] = [];
  o.pts.forEach((p, i) => {
    const row = (n: string): Row => ({ n, d: 2 * p.r, x: Math.abs(p.t - base), at: p });
    const n = name.get(i);
    if (n) rest.push(row(n));
    else own.push(row(String(++k)));
  });
  const key = (n: string): [string, number, string] => ((m) => [m[1], Number(m[2]), m[3]])(/^([A-Z]+)(\d+)([a-z])$/.exec(n)!);
  rest.sort((a, b) => ((p, q) => p[0].localeCompare(q[0]) || p[1] - q[1] || p[2].localeCompare(q[2]))(key(a.n), key(b.n)));
  return [...own, ...rest];
}
