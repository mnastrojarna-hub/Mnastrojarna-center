/**
 * VE28-10: zjednodušení průnikových křivek v textu BREP (`BRepToolsWrapper.Write`). Jádro samo takovou službu nenabízí; text nese
 * křivky, jejich obrazy na plochách i rozsahy hran, takže se nahradí jen ony a topologie, plochy i tolerance zůstanou.
 *
 * Mění se jen hrana, jejíž křivka patří jen jí a je neracionální, sama nebo některý její obraz na ploše má aspoň `HEAVY` řídicích bodů
 * po úsecích a všechny její obrazy jsou spline křivky nebo přímky na plochách, které umí `slim-surface.ts`. Cokoli jiného zůstane
 * beze změny.
 */
import { evaluator, readSpline, slimEdge, type Spline, type Weight } from "./slim-spline";
import { polish, surfaceAt, type Profile, type Surf, type SurfaceOf } from "./slim-surface";

/** od kolika řídicích bodů se křivka zjednodušuje */
const HEAVY = 60;
/**
 * zápis po úsecích: `formats/step-pcurves.ts` píše stupeň 5 a skoro pět řídicích bodů na uzel, aproximace průsečnic v jádře stupeň
 * 5–8 a o jeden méně bodů na uzel, než je stupeň (VE28-15); zjednodušený jich má do tří
 */
const [PIECE, DENSITY] = [5, 3.5];

type Sec = { from: number; to: number };
type Item = { /** druh */ kind: number; from: number; to: number };
type Pc = { line: number; /** čísla obrazů (u švu dvě) */ ids: number[]; surf: number; loc: string; /** slova řádku */ w: string[] };
type EdgeRec = { c3: { line: number; id: number; loc: string; w: string[] }; pcs: Pc[]; first: number; last: number; plain: boolean };

const words = (l: string) => l.trim().split(/\s+/);

function section(L: string[], name: string, from: number): Sec | null {
  for (let i = from; i < L.length; i++) if (L[i].startsWith(name + " ")) return { from: i + 1, to: L.length };
  return null;
}

/** počet čísel za druhem křivky (bez spline), podle rozměru */
const SIZE: Record<number, Record<number, number>> = { 2: { 1: 4, 2: 7, 3: 8, 4: 7, 5: 8 }, 3: { 1: 6, 2: 13, 3: 14, 4: 13, 5: 14 } };

/** rozdělí oddíl křivek na záznamy; null = neznámý zápis */
function curveItems(L: string[], s: Sec, count: number, dim: 2 | 3): Item[] | null {
  const out: Item[] = [];
  let i = s.from;
  const one = (): number | null => {
    const w = words(L[i]);
    const kind = +w[0];
    let need: number;
    if (SIZE[dim][kind]) need = 1 + SIZE[dim][kind];
    else if (kind === 6) need = 3 + (+w[2] + 1) * (dim + +w[1]);
    else if (kind === 7) need = 6 + +w[4] * (dim + +w[1]) + 2 * +w[5];
    else if (kind === 8 || kind === 9) {
      i++;
      return one() === null ? null : kind;
    } else return null;
    let got = w.length;
    i++;
    while (got < need) {
      if (i >= L.length) return null;
      got += words(L[i++]).filter(Boolean).length;
    }
    return got === need ? kind : null;
  };
  for (let k = 0; k < count; k++) {
    while (i < L.length && !L[i].trim()) i++;
    const from = i;
    const kind = i < L.length ? one() : null;
    if (kind === null) return null;
    out.push({ kind, from, to: i });
  }
  return out;
}

const splineOf = (L: string[], it: Item, dim: 2 | 3): Spline | null => (it.kind === 7 ? readSpline(words(L.slice(it.from, it.to).join(" ")).map(Number), dim) : null);

/** přímka na ploše jako spline 1. stupně v rozsahu hrany */
function lineOf(L: string[], it: Item, a: number, b: number): Spline | null {
  if (it.kind !== 1) return null;
  const [, x, y, dx, dy] = words(L[it.from]).map(Number);
  return { deg: 1, dim: 2, poles: Float64Array.from([x + a * dx, y + a * dy, x + b * dx, y + b * dy]), knots: Float64Array.from([a, a, b, b]) };
}

/** parametry hrany, kde její obraz na vytažené ploše přechází uzel profilu (skok křivosti) */
function joinsOf({ knots: base, period: T }: Profile, pc: Spline, a: number, b: number, axis = 0): number[] {
  const at = evaluator(pc);
  const p = new Float64Array(2);
  const u = (t: number) => (at(t, p), p[axis]);
  const grid = [...new Set([a, b, ...pc.knots.filter((x) => x > a && x < b)])].sort((x, y) => x - y);
  const out: number[] = [];
  for (let i = 0; i + 1 < grid.length; i++) {
    for (let k = 0; k < 4; k++) {
      const step = (grid[i + 1] - grid[i]) / 4;
      const [x, y] = [grid[i] + step * k, grid[i] + step * (k + 1)];
      const [f, g] = [u(x), u(y)];
      const [lo, hi] = [Math.min(f, g), Math.max(f, g)];
      if (!(hi > lo)) continue;
      const turns = T ? [Math.floor((lo - base[0]) / T) * T, Math.floor((hi - base[0]) / T) * T] : [0];
      for (const q of new Set(turns.flatMap((s) => base.map((z) => z + s)))) {
        if (!(q >= lo && q < hi)) continue;
        let [c, d] = [x, y];
        for (let r = 0; r < 60 && d - c > 1e-15 * (b - a); r++) {
          const m = (c + d) / 2;
          if ((u(m) < q) === (f < g)) c = m;
          else d = m;
        }
        out.push((c + d) / 2);
      }
    }
  }
  return out;
}
/** kolik mm znamená jednotka parametru plochy podél obrazu (nejvýš) */
function scaleOf(at: Surf, pc: Spline, a: number, b: number): [number, number] {
  const e = evaluator(pc);
  const p = new Float64Array(2);
  let [x, y] = [0, 0];
  for (let i = 0; i <= 64; i++) {
    e(a + ((b - a) * i) / 64, p);
    const q = at(p[0], p[1]);
    x = Math.max(x, Math.hypot(...q.du));
    y = Math.max(y, Math.hypot(...q.dv));
  }
  return [x, y];
}

/** konec obrazu hrany na ploše: bod a jednotkový směr dovnitř hrany */
type End = { edge: number; p: readonly number[]; d: readonly number[] };
/** dvě hrany plochy vycházející z bodu skoro stejným směrem (rad) a jak blízko bod musí být (mm) */
const [CUSP, SPOT] = [2e-3, 1e-4];

/** konce obrazu `pc` v rozsahu `a`–`b` */
function endsOf(at: Surf, pc: Spline, a: number, b: number, edge: number): End[] {
  const e = evaluator(pc);
  const [x, y] = [new Float64Array(2), new Float64Array(2)];
  return [[a, 1], [b, -1]].map(([t, way]) => {
    e(t, x);
    e(t + way * 1e-5 * (b - a), y);
    const { p, du, dv } = at(x[0], x[1]);
    const d = [0, 1, 2].map((k) => du[k] * (y[0] - x[0]) + dv[k] * (y[1] - x[1]));
    const l = Math.hypot(...d) || 1;
    return { edge, p, d: d.map((q) => q / l) };
  });
}

const heavy = (l: string, [, , , deg, n, k] = words(l.slice(0, 60)).map(Number)) => deg >= PIECE && n >= HEAVY && n >= DENSITY * k;

/** záznamy ploch: řádek začátku každé plochy */
function surfaceStarts(L: string[], s: Sec, to: number, count: number): number[] | null {
  const out: number[] = [];
  const skipCurve = (i: number): number | null => {
    const one = curveItems(L, { from: i, to }, 1, 3);
    return one ? one[0].to : null;
  };
  let i: number = s.from;
  const one = (): boolean => {
    const w = words(L[i]);
    const kind = +w[0];
    const plain: Record<number, number> = { 1: 13, 2: 14, 3: 15, 4: 14, 5: 15 };
    if (plain[kind]) {
      let got = w.length;
      i++;
      while (got < plain[kind] && i < to) got += words(L[i++]).filter(Boolean).length;
      return got === plain[kind];
    }
    if (kind === 6 || kind === 7) {
      const e = skipCurve(i + 1);
      if (e === null) return false;
      i = e;
      return true;
    }
    if (kind === 10 || kind === 11) {
      i++;
      return one();
    }
    if (kind === 8 || kind === 9) {
      const n = w.map(Number);
      // 8: racionálnost u v, stupně, body; 9: racionálnost u v, uzavřenost u v, stupně, počty bodů, počty uzlů
      const rat = n[1] || n[2] ? 1 : 0;
      const need = kind === 8 ? 5 + (n[3] + 1) * (n[4] + 1) * (3 + rat) : 11 + n[7] * n[8] * (3 + rat) + 2 * (n[9] + n[10]);
      let got = w.length;
      i++;
      while (got < need && i < to) got += words(L[i++]).filter(Boolean).length;
      return got === need;
    }
    return false;
  };
  for (let k = 0; k < count; k++) {
    while (i < to && !L[i].trim()) i++;
    out.push(i);
    if (i >= to || !one()) return null;
  }
  return out;
}

/** zaokrouhlení řídicích bodů (mm): stokrát pod přesností jádra, soubor má o desetinu míň číslic */
const ROUND = 1e-9;

/** záznam křivky; `mm` = kolik mm znamená jednotka souřadnice podle os */
const text = (c: Spline, mm: readonly number[]): string => {
  const digits = mm.map((k) => Math.min(17, Math.max(0, Math.ceil(Math.log10(k / ROUND)))));
  const uniq: [number, number][] = [];
  for (const k of c.knots) {
    const last = uniq[uniq.length - 1];
    if (last && last[0] === k) last[1]++;
    else uniq.push([k, 1]);
  }
  const p: string[] = [];
  for (let i = 0; i < c.poles.length; i += c.dim) p.push(Array.from(c.poles.subarray(i, i + c.dim), (x, d) => +x.toFixed(digits[d])).join(" "));
  return `7 0 0  ${c.deg} ${c.poles.length / c.dim} ${uniq.length}  ${p.join("  ")}\n ${uniq.map(([k, m]) => `${k} ${m}`).join(" ")} `;
};

export type SlimBrep = { text: string; /** zjednodušených hran */ edges: number; /** řídicích bodů křivek a obrazů před a po */ before: number; after: number };

/**
 * Text bez sítě (zobrazení po ní zůstane na původním tvaru): síť hrany nese parametry křivky, které se zjednodušením změní, a do
 * STEP nepatří. Oddíly sítě se vyprázdní, v hranách zmizí odkazy 5–7 a v plochách odkaz `2 číslo`.
 */
export function stripMesh(L: string[]): string[] {
  const out: string[] = [];
  let skip = false;
  for (let i = 0; i < L.length; i++) {
    const m = /^(Locations|Curve2ds|Curves|Polygon3D|PolygonOnTriangulations|Surfaces|Triangulations|TShapes) \d+\s*$/.exec(L[i]);
    if (m) skip = /^(Poly|Tri)/.test(m[1]);
    if (m && skip) out.push(`${m[1]} 0`);
    if (skip) continue;
    out.push(L[i]);
    if (m?.[1] !== "TShapes") continue;
    for (i++; i < L.length; i++) {
      const ed = L[i] === "Ed";
      if (!ed && L[i] !== "Fa") {
        out.push(L[i]);
        continue;
      }
      out.push(L[i], L[i + 1]);
      i += 2;
      if (!ed) {
        out.push(/^2\s+\d+\s*$/.test(L[i]) ? "" : L[i]); // bez sítě je na místě odkazu prázdný řádek
        continue;
      }
      for (; i < L.length && L[i].trim() !== "0"; i++) if (!/^[567]\s/.test(L[i].trim())) out.push(L[i]);
      out.push(L[i]);
    }
  }
  return out;
}

/** zjednoduší těžké křivky; `tol` = dovolená odchylka v mm. null = není co zjednodušit nebo neznámý zápis. */
export function slimBrep(brep: string, tol: number): SlimBrep | null {
  if (!/CASCADE Topology V[13],/.test(brep.slice(0, 200))) return null;
  const L = stripMesh(brep.split("\n"));
  const count = (s: Sec) => +words(L[s.from - 1])[1];
  const s2 = section(L, "Curve2ds", 0);
  const s3 = s2 && section(L, "Curves", s2.from);
  const ss = s3 && section(L, "Surfaces", s3.from);
  const st = ss && section(L, "TShapes", ss.from);
  if (!s2 || !s3 || !ss || !st) return null;
  const c2 = curveItems(L, s2, count(s2), 2);
  const c3 = curveItems(L, s3, count(s3), 3);
  const sf = surfaceStarts(L, ss, st.from, count(ss));
  if (!c2 || !c3 || !sf) return null;
  const used2 = new Map<number, number>();
  const used3 = new Map<number, number>();
  const plus = (m: Map<number, number>, k: number) => m.set(k, (m.get(k) ?? 0) + 1);
  const edges: EdgeRec[] = [];
  for (let i = st.from; i < L.length; i++) {
    if (L[i] !== "Ed") continue;
    const e: { c3: EdgeRec["c3"] | null; pcs: Pc[]; plain: boolean } = { c3: null, pcs: [], plain: true };
    let [first, last] = [NaN, NaN];
    for (i += 2; i < L.length && L[i].trim() !== "0"; i++) {
      const w = words(L[i]);
      if (w[0] === "1") {
        e.c3 = { line: i, id: +w[1], loc: w[2], w };
        [first, last] = [+w[3], +w[4]];
        plus(used3, +w[1]);
      } else if (w[0] === "2" || w[0] === "3") {
        const ids = w[0] === "2" ? [+w[1]] : [+w[1], +w[2]];
        const at = w[0] === "2" ? 2 : 4;
        e.pcs.push({ line: i, ids, surf: +w[at], loc: w[at + 1], w });
        ids.forEach((k) => plus(used2, k));
      } else if (w[0] !== "4") e.plain = false;
    }
    if (e.c3 && e.c3.id > 0) edges.push({ ...e, c3: e.c3, first, last });
  }
  let [done, before, after] = [0, 0, 0];
  const surfs = new Map<number, SurfaceOf | null>();
  const surf = (id: number) => {
    if (!surfs.has(id)) surfs.set(id, surfaceAt(L, sf[id - 1]));
    return surfs.get(id)!;
  };
  // Hrot: dvě hrany vycházejí z vrcholu týmž směrem (otvor tečný k okraji plochy). Jejich průsečík se posune o tisíce odchylky
  // křivky, `step-cusps.ts` ho ladí na 1e-12 – taková hrana se nezjednodušuje.
  const ends = new Map<number, End[]>();
  const endsOn = (id: number): End[] => {
    if (!ends.has(id)) {
      const f = surf(id);
      ends.set(id, !f ? [] : edges.flatMap((e, k) => e.pcs.filter((p) => p.surf === id).flatMap((p) => p.ids.flatMap((n) => {
        const pc = c2[n - 1] && (splineOf(L, c2[n - 1], 2) ?? lineOf(L, c2[n - 1], e.first, e.last));
        return pc ? endsOf(f.at, pc, e.first, e.last, k) : [];
      }))));
    }
    return ends.get(id)!;
  };
  const cusped = (k: number) => edges[k].pcs.some((p) => {
    const all = endsOn(p.surf);
    return all.some((x) => x.edge === k && all.some((y) => y.edge !== k && Math.hypot(x.p[0] - y.p[0], x.p[1] - y.p[1], x.p[2] - y.p[2]) < SPOT && Math.hypot(x.d[0] - y.d[0], x.d[1] - y.d[1], x.d[2] - y.d[2]) < CUSP));
  });
  const put = (it: Item, c: Spline, mm: readonly number[]) => {
    L[it.from] = text(c, mm);
    for (let i = it.from + 1; i < it.to; i++) L[i] = "\0";
  };
  for (const [index, e] of edges.entries()) {
    const it = c3[e.c3.id - 1];
    if (!e.plain || it?.kind !== 7 || used3.get(e.c3.id) !== 1) continue;
    if (![it, ...e.pcs.flatMap((p) => p.ids.map((id) => c2[id - 1]))].some((x) => x?.kind === 7 && heavy(L[x.from]))) continue;
    const curve = splineOf(L, it, 3);
    if (!curve || curve.knots[curve.deg] > e.first + 1e-9 || curve.knots[curve.knots.length - 1 - curve.deg] < e.last - 1e-9) continue;
    const on: Spline[] = [];
    const to: Item[] = [];
    const joins: number[] = [];
    const on2: Surf[] = [];
    const scale: Weight[] = [[1, 1, 1].map((x) => x / tol)];
    let ok = true;
    for (const p of e.pcs) {
      const same = Math.abs(+p.w[p.w.length - 2] - e.first) + Math.abs(+p.w[p.w.length - 1] - e.last) < 1e-9;
      for (const id of p.ids) {
        const at = c2[id - 1];
        const pc = at && (splineOf(L, at, 2) ?? lineOf(L, at, e.first, e.last));
        const f = surf(p.surf);
        const k = pc && f && scaleOf(f.at, pc, e.first, e.last);
        if (!same || !pc || !f || !k || used2.get(id) !== 1 || !k.every((x) => x > 0 && Number.isFinite(x))) {
          ok = false;
          break;
        }
        if (f.profile) joins.push(...joinsOf(f.profile, pc, e.first, e.last));
        if (f.cross) joins.push(...joinsOf(f.cross, pc, e.first, e.last, 1));
        on2.push(f.at);
        on.push(pc);
        to.push(at);
        scale.push([k[0] / tol, k[1] / tol]);
      }
      if (!ok) break;
    }
    if (!ok || cusped(index)) continue;
    const got = slimEdge(curve, on, e.first, e.last, scale, joins, e.pcs.length === 2 && on2.length === 2 ? (row) => polish(on2[0], on2[1], row) : undefined);
    const size = (x: Spline) => x.poles.length / x.dim;
    const all = [curve, ...on].reduce((s, x) => s + size(x), 0);
    before += all;
    after += got ? got.curves.reduce((s, x) => s + size(x), 0) : all;
    if (!got) continue;
    done++;
    put(it, got.curves[0], [1, 1, 1]);
    to.forEach((x, i) => put(x, got.curves[i + 1], scale[i + 1].map((k) => k * tol)));
    const range = `0 ${got.length}`;
    L[e.c3.line] = `1  ${e.c3.id} ${e.c3.loc} ${range}`;
    for (const p of e.pcs) L[p.line] = `${p.w.slice(0, -2).join(" ")} ${range}`;
  }
  return done ? { text: L.filter((l) => l !== "\0").join("\n"), edges: done, before, after } : { text: brep, edges: 0, before, after };
}
