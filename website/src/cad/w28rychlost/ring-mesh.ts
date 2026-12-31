/**
 * VE28-13: síť zaoblení po obvodu díry nebo čepu (anuloid mezi dvěma kružnicemi). Jádro takovou plošku dělí na tisíce trojúhelníků:
 * deska s 66 zaobleními R1 jich měla 97 tisíc a čekalo se na ně půl vteřiny po každé změně dílu. Tady vznikne otočením obrysu (hrana
 * švu) do bodů, které jádro spočítalo na sousední ploše – okraj tak sedí na souseda bod po bodu a odchylka zůstává v zadané mezi.
 */
import type * as r from "replicad";

type V3 = [number, number, number];
export type RingFace = { index: number; vertices: Float32Array; normals: Float32Array; triangles: Uint32Array };
/** ploška k dopočítání: kružnice a šev (otisky hran) */
export type RingJob = { face: r.Face; index: number; rings: [number, number]; seam: r.Edge };

/** od kolika plošek se to vyplatí */
const MIN = 6;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(...a);
const unit = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const tuple = (v: r.Vector): V3 => {
  const t = v.toTuple() as V3;
  v.delete();
  return t;
};

/** Celé anuloidy, jejichž aspoň jedna kružnice sousedí s plochou, kterou síťuje jádro (`skip` = plochy, které nesíťuje). */
export function ringJobs(faces: readonly r.Face[], skip: ReadonlySet<number>): RingJob[] {
  const tori = faces.flatMap((f, i) => (!skip.has(i) && f.geomType === "TORUS" ? [i] : []));
  if (tori.length < MIN) return [];
  const own = tori.flatMap((index) => {
    const edges = faces[index].edges;
    const seen = new Map(edges.map((e) => [e.hashCode, e]));
    const arcs = [...seen.values()];
    const rings = arcs.filter((e) => e.isClosed && e.geomType === "CIRCLE");
    const seam = arcs.find((e) => !e.isClosed);
    return arcs.length === 3 && rings.length === 2 && seam ? [{ face: faces[index], index, rings: rings.map((e) => e.hashCode) as [number, number], seam }] : [];
  });
  if (own.length < MIN) return [];
  const mine = new Set(own.map((j) => j.index));
  const meshed = new Set<number>();
  faces.forEach((f, i) => {
    if (!skip.has(i) && !mine.has(i)) for (const e of f.edges) meshed.add(e.hashCode);
  });
  return own.filter((j) => j.rings.some((h) => meshed.has(h)));
}

/** body uzavřené hrany bez posledního (= první) */
export type RingOf = (hash: number) => V3[] | null;
const area = (g: readonly V3[]): V3 => {
  let n: V3 = [0, 0, 0];
  for (let i = 1; i + 1 < g.length; i++) {
    const c = cross(sub(g[i], g[0]), sub(g[i + 1], g[0]));
    n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]];
  }
  return n;
};

/**
 * Síť jedné plošky; `ringOf` = body hrany ze sítě jádra, `put` přijme body hran, které jádro nesíťovalo (šev, druhá kružnice).
 * `null` = ploška do předpokladů nesedí.
 */
export function ringMesh(j: RingJob, ringOf: RingOf, put: (hash: number, line: V3[]) => void, tolerance: number, angular: number): RingFace | null {
  const known = j.rings.map(ringOf);
  const first = known[0] ? 0 : 1;
  const base = known[first];
  if (!base || base.length < 3) return null;
  const axis = unit(area(base));
  // střed: body jsou po kružnici, konec polygonu může mít jiný krok → ze tří bodů, ne průměrem
  const center = circumcenter(base[0], base[Math.floor(base.length / 3)], base[Math.floor((2 * base.length) / 3)]);
  if (!center) return null;
  const at = (t: number) => tuple(j.seam.pointAt(t));
  const near = (a: V3, b: V3) => len(sub(a, b)) <= 1e-4;
  const flip = !near(at(0), base[0]);
  if (flip && !near(at(1), base[0])) return null; // šev nevychází z prvního bodu kružnice
  const x = unit(sub(base[0], center));
  const y = cross(axis, x);
  /** poloměr a výška nad středem */
  const polar = (p: V3): [number, number, number] => {
    const d = sub(p, center);
    return [Math.hypot(dot(d, x), dot(d, y)), dot(d, axis), dot(d, y)];
  };
  // stočení obrysu a jeho délka → počet řad tak, aby úhel i průhyb zůstaly v mezích
  const probe = Array.from({ length: 9 }, (_, i) => polar(at(flip ? 1 - i / 8 : i / 8)));
  if (probe.some((p) => Math.abs(p[2]) > 1e-4)) return null; // šev neleží v rovině osy
  let [turn, long] = [0, 0];
  for (let i = 1; i < 9; i++) {
    const [dx, dy] = [probe[i][0] - probe[i - 1][0], probe[i][1] - probe[i - 1][1]];
    long += Math.hypot(dx, dy);
    if (i < 8) {
      const [ex, ey] = [probe[i + 1][0] - probe[i][0], probe[i + 1][1] - probe[i][1]];
      turn += Math.abs(Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey));
    }
  }
  turn *= 8 / 7;
  /** úhel kolem osy od švu; body sítě mají jednoduchou přesnost, první bod proto smí být nepatrně před nulou */
  const angleOf = (p: V3) => {
    const d = sub(p, center);
    const a = Math.atan2(dot(d, y), dot(d, x));
    return a < -1e-4 ? a + 2 * Math.PI : Math.max(0, a);
  };
  const wide = Math.max(...probe.map((p) => p[0]));
  const angles = base.map(angleOf);
  if (angles.some((a, i) => i > 0 && !(a > angles[i - 1]))) return null;
  const gap = Math.max(...angles.map((a, i) => (angles[i + 1] ?? 2 * Math.PI) - a));
  if (turn > 3.3 || wide * (1 - Math.cos(gap / 2)) > tolerance * 1.05) return null; // kružnice jsou na širší místo příliš hrubé
  const rows = Math.max(1, Math.ceil(turn / angular - 1e-6), Math.ceil(Math.sqrt((long * turn) / (8 * tolerance))));
  const profile = Array.from({ length: rows + 1 }, (_, i) => polar(at(flip ? 1 - i / rows : i / rows)));
  // normála: kolmo na obrys, strana podle jádra
  const slope = (i: number): [number, number] => {
    const [a, b] = [at01(i / rows - 1e-3), at01(i / rows + 1e-3)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  };
  function at01(t: number) {
    const u = Math.min(1, Math.max(0, t));
    return polar(at(flip ? 1 - u : u));
  }
  const world = (rad: number, h: number, a: number): V3 => {
    const [c, s] = [rad * Math.cos(a), rad * Math.sin(a)];
    return [center[0] + c * x[0] + s * y[0] + h * axis[0], center[1] + c * x[1] + s * y[1] + h * axis[1], center[2] + c * x[2] + s * y[2] + h * axis[2]];
  };
  const mid = Math.floor(rows / 2);
  const m0 = slope(mid);
  const out = tuple(j.face.normalAt(world(profile[mid][0], profile[mid][1], 0)));
  const side = m0[0] * dot(out, x) + m0[1] * dot(out, axis);
  if (!(Math.abs(side) > 0.98)) return null;
  const normals2 = profile.map((_, i) => slope(i).map((v) => v * Math.sign(side)) as [number, number]);

  const vertices: number[] = [];
  const normals: number[] = [];
  const row = (i: number, points: readonly V3[], list: readonly number[]): { from: number; list: readonly number[] } => {
    const from = vertices.length / 3;
    // první bod je i na konci (šev), aby obě strany švu měly vlastní vrchol
    [...points, points[0]].forEach((p, k) => {
      vertices.push(...p);
      const a = k < list.length ? list[k] : 0;
      const [nr, nh] = normals2[i];
      const [c, s] = [nr * Math.cos(a), nr * Math.sin(a)];
      normals.push(c * x[0] + s * y[0] + nh * axis[0], c * x[1] + s * y[1] + nh * axis[1], c * x[2] + s * y[2] + nh * axis[2]);
    });
    return { from, list: [...list, 2 * Math.PI] };
  };
  let end: V3[] | null = known[1 - first];
  let endAngles: number[] = angles;
  const [er, eh] = profile[rows];
  if (end) {
    const list = end.map(angleOf);
    if (list.length > 2 && list[1] > list[list.length - 1]) {
      end = [end[0], ...end.slice(1).reverse()];
      list.splice(1, list.length - 1, ...list.slice(1).reverse());
    }
    if (list.some((a, i) => (i > 0 && !(a > list[i - 1])) || !near(end![i], world(er, eh, a)))) return null;
    endAngles = list;
  } else {
    end = angles.map((a) => world(er, eh, a));
    put(j.rings[1 - first], [...end, end[0]]);
  }
  const lines = profile.map((p, i) => (i === 0 ? row(0, base, angles) : i === rows ? row(rows, end!, endAngles) : row(i, angles.map((a) => world(p[0], p[1], a)), angles)));
  put(j.seam.hashCode, profile.map((p, i) => (i === 0 ? base[0] : i === rows ? end![0] : world(p[0], p[1], 0))));

  // pás mezi dvěma řadami; řady mohou mít různý počet bodů
  const triangles: number[] = [];
  const v = (i: number): V3 => [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]];
  const add = (a: number, b: number, c: number) => {
    const n = cross(sub(v(b), v(a)), sub(v(c), v(a)));
    if (len(n) < 1e-14) return;
    const s = n[0] * normals[3 * a] + n[1] * normals[3 * a + 1] + n[2] * normals[3 * a + 2];
    if (s >= 0) triangles.push(a, b, c);
    else triangles.push(a, c, b);
  };
  for (let i = 0; i < rows; i++) {
    const [p, q] = [lines[i], lines[i + 1]];
    let [a, b] = [0, 0];
    while (a + 1 < p.list.length || b + 1 < q.list.length) {
      if (b + 1 >= q.list.length || (a + 1 < p.list.length && p.list[a + 1] <= q.list[b + 1])) add(p.from + a, p.from + ++a, q.from + b);
      else add(p.from + a, q.from + b, q.from + ++b);
    }
  }
  return { index: j.index, vertices: Float32Array.from(vertices), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}

function circumcenter(a: V3, b: V3, c: V3): V3 | null {
  const [u, v] = [sub(b, a), sub(c, a)];
  const n = cross(u, v);
  const d = 2 * dot(n, n);
  if (!(d > 1e-18)) return null;
  const [uu, vv] = [dot(u, u), dot(v, v)];
  const [p, q] = [cross(v, n), cross(n, u)];
  return [a[0] + (uu * p[0] + vv * q[0]) / d, a[1] + (uu * p[1] + vv * q[1]) / d, a[2] + (uu * p[2] + vv * q[2]) / d];
}
