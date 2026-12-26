/**
 * Vlna 26 (N22-09): je těleso B totéž těleso jako A v jiné poloze, nebo jeho zrcadlový obraz? Plochy obou těles se porovnají
 * podle veličin, které na poloze nezávisí (obsah, poloměr, těžiště plochy vůči těžišti povrchu, vektor plochy, osa válce),
 * z nich se složí poloha a ta se zpřesní přesnou geometrií rovin a válců. Shoda platí, jen když sedí KAŽDÁ plocha –
 * podobný díl (posunutá díra, jiný poloměr) shodný není. Čisté funkce bez jádra; T zobrazuje souřadnice A na B: x_B = R·x_A + t.
 */
import { apply3, mul3, type Mat3 } from "../assembly";
import type { PartFace } from "../mates";
import type { MeshData, Vec3 } from "../types";

export type FaceSig = { face: number; area: number; /** těžiště plochy */ c: Vec3; /** vektor plochy / obsah: rovina = normála, celý válec = 0 */ n: Vec3; kind?: "plane" | "cylinder"; cone?: boolean; r?: number; /** bod roviny / osy a normála / směr osy (přesně z jádra) */ o?: Vec3; d?: Vec3 };
export type Body = { volume: number; area: number; faces: FaceSig[] };
export type Motion = { R: Mat3; t: Vec3; mirrored: boolean; /** plocha A → plocha B */ map: Map<number, number> };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(...a);
const unit = (a: Vec3): Vec3 => mul(a, 1 / (len(a) || 1));
const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const I3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const det3 = (m: Mat3) => dot([m[0], m[1], m[2]], cross([m[3], m[4], m[5]], [m[6], m[7], m[8]]));

/** plochy tělesa: obsah, těžiště a vektor ze sítě + přesná rovina / válec z jádra */
export function bodyOf(mesh: Pick<MeshData, "vertices" | "triangles" | "faceGroups">, m: { volume: number; area: number }, exact: readonly { face: number; info: PartFace }[]): Body {
  const { vertices: v, triangles: t, faceGroups: g } = mesh;
  const acc: { a: number; c: Vec3; n: Vec3 }[] = [];
  for (let i = 0; i + 2 < g.length; i += 3) {
    if (g[i + 2] < 0) continue;
    const f = (acc[g[i + 2]] ??= { a: 0, c: [0, 0, 0], n: [0, 0, 0] });
    for (let k = g[i]; k + 2 < Math.min(g[i] + g[i + 1], t.length); k += 3) {
      const [p, q, r] = [0, 1, 2].map((j): Vec3 => [v[t[k + j] * 3], v[t[k + j] * 3 + 1], v[t[k + j] * 3 + 2]]);
      const n = mul(cross(sub(q, p), sub(r, p)), 0.5);
      const a = len(n);
      f.a += a;
      f.n = add(f.n, n);
      f.c = add(f.c, mul(add(add(p, q), r), a / 3));
    }
  }
  const by = new Map(exact.map((x) => [x.face, x.info]));
  const faces: FaceSig[] = [];
  acc.forEach((f, face) => {
    if (!(f.a > 1e-9)) return;
    const i = by.get(face);
    const kind = i?.kind === "plane" || i?.kind === "cylinder" ? i.kind : undefined;
    faces.push({ face, area: f.a, c: mul(f.c, 1 / f.a), n: mul(f.n, 1 / f.a), ...(kind ? { kind, o: i!.origin, d: unit(i!.normal) } : {}), ...(i?.cone ? { cone: true } : {}), ...(kind === "cylinder" && i!.radius ? { r: i!.radius } : {}) });
  });
  return { volume: m.volume, area: m.area, faces };
}

const centre = (b: Body): Vec3 => {
  const s = b.faces.reduce((x, f) => x + f.area, 0) || 1;
  return b.faces.reduce<Vec3>((x, f) => add(x, mul(f.c, f.area / s)), [0, 0, 0]);
};
/** táž plocha co do velikosti a druhu (obsah ze sítě: zakřivená plocha podle dělení sítě) */
const alike = (a: FaceSig, b: FaceSig) => a.kind === b.kind && !!a.cone === !!b.cone && Math.abs(a.area - b.area) <= 0.004 * a.area + 1e-4 && Math.abs((a.r ?? 0) - (b.r ?? 0)) < 1e-3 && Math.abs(len(a.n) - len(b.n)) < 0.02;

/** šipky plochy: k těžišti plochy, vektor plochy, osa válce (±) */
type Arrow = { f: FaceSig; k: "c" | "n" | "d"; v: Vec3 };
function arrows(b: Body, g: Vec3, min: number): Arrow[] {
  return b.faces.flatMap((f) => {
    const c = sub(f.c, g);
    return [...(len(c) > min ? [{ f, k: "c" as const, v: c }] : []), ...(len(f.n) > 0.2 ? [{ f, k: "n" as const, v: f.n }] : []), ...(f.kind === "cylinder" && f.d ? [{ f, k: "d" as const, v: f.d }] : [])];
  });
}
const frame = (u: Vec3, v: Vec3, s: number): Mat3 => {
  const a = unit(u);
  const c = unit(cross(u, v));
  const b = cross(c, a);
  return transpose([...a, ...b, ...mul(c, s)] as Mat3); // sloupce a, b, c
};
/** nejmenší otočení, které převede u na v */
function turn(u: Vec3, v: Vec3): Mat3 {
  const [a, b] = [unit(u), unit(v)];
  const w = cross(a, b);
  const c = dot(a, b);
  if (c < -1 + 1e-9) {
    const p = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return [2 * p[0] * p[0] - 1, 2 * p[0] * p[1], 2 * p[0] * p[2], 2 * p[1] * p[0], 2 * p[1] * p[1] - 1, 2 * p[1] * p[2], 2 * p[2] * p[0], 2 * p[2] * p[1], 2 * p[2] * p[2] - 1];
  }
  const K: Mat3 = [0, -w[2], w[1], w[2], 0, -w[0], -w[1], w[0], 0];
  const K2 = mul3(K, K);
  return I3.map((x, i) => x + K[i] + K2[i] / (1 + c)) as Mat3;
}

/** přiřadí každé ploše A plochu B v poloze (R, t); null = některá plocha nesedí */
function assign(A: Body, B: Body, R: Mat3, t: Vec3): Map<number, number> | null {
  const used = new Set<number>();
  const out = new Map<number, number>();
  for (const a of A.faces) {
    const c = add(apply3(R, a.c), t);
    const n = apply3(R, a.n);
    const tol = a.kind === "plane" ? 0.01 + 1e-3 * Math.sqrt(a.area) : 0.03 + 5e-3 * Math.sqrt(a.area);
    let best = -1;
    let bd = tol;
    B.faces.forEach((b, i) => {
      if (used.has(i) || !alike(a, b)) return;
      const d = len(sub(b.c, c));
      if (d > bd || len(sub(b.n, n)) > 0.05) return;
      [best, bd] = [i, d];
    });
    if (best < 0) return null;
    used.add(best);
    out.set(a.face, B.faces[best].face);
  }
  return out;
}

/** zpřesní polohu podle rovin a os (přesná geometrie jádra) a ověří, že každá sedí */
function refine(A: Body, B: Body, R0: Mat3, t0: Vec3, map: Map<number, number>, mirrored: boolean): Motion | null {
  const bb = new Map(B.faces.map((f) => [f.face, f]));
  const pairs = A.faces.flatMap((a) => (a.d && a.o ? [{ a, b: bb.get(map.get(a.face)!)! }] : []));
  // směr osy válce nemá orientaci – srovnat podle hrubé polohy
  const dirs = pairs.map(({ a, b }) => ({ u: a.d!, v: dot(apply3(R0, a.d!), b.d!) < 0 ? mul(b.d!, -1) : b.d! }));
  let R = R0;
  if (dirs.length) {
    const p = dirs[0];
    const q = dirs.reduce((x, y) => (len(cross(p.u, y.u)) > len(cross(p.u, x.u)) + 1e-9 ? y : x));
    R = len(cross(p.u, q.u)) > 0.02 ? mul3(frame(p.v, q.v, mirrored ? -1 : 1), transpose(frame(p.u, q.u, 1))) : mul3(turn(apply3(R0, p.u), p.v), R0);
  }
  // posun: roviny určí složku po normále, válce složky kolmé k ose; zbytek hrubá poloha (nejmenší čtverce)
  const M: Mat3 = [1e-9, 0, 0, 0, 1e-9, 0, 0, 0, 1e-9];
  let y: Vec3 = mul(t0, 1e-9);
  for (const { a, b } of pairs) {
    const e = sub(b.o!, apply3(R, a.o!));
    const d = b.d!;
    const plane = a.kind === "plane";
    const P = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (plane ? d[i] * d[j] : (i === j ? 1 : 0) - d[i] * d[j])));
    P.forEach((row, i) => row.forEach((x, j) => (M[i * 3 + j] += x)));
    y = add(y, P.map((row) => dot(row as Vec3, e)) as Vec3);
  }
  const D = det3(M);
  const col = (k: number) => M.map((x, i) => (i % 3 === k ? y[Math.floor(i / 3)] : x)) as Mat3;
  const t: Vec3 = pairs.length ? [det3(col(0)) / D, det3(col(1)) / D, det3(col(2)) / D] : t0;
  for (const { a, b } of pairs) {
    const e = sub(b.o!, add(apply3(R, a.o!), t));
    const s = dot(e, b.d!);
    if ((a.kind === "plane" ? Math.abs(s) : len(sub(e, mul(b.d!, s)))) > 2e-3) return null;
    if (len(cross(apply3(R, a.d!), b.d!)) > 2e-5) return null;
  }
  const m2 = assign(A, B, R, t);
  return m2 && { R, t, mirrored, map: m2 };
}

/**
 * Poloha, ve které je A totožné s B (`mirrored` = jen po zrcadlení), nebo null. Souměrný díl, který je sám sobě zrcadlovým
 * obrazem, je „stejný“, ne „zrcadlový“.
 */
export function congruence(A: Body, B: Body): Motion | null {
  if (!A.faces.length || A.faces.length !== B.faces.length) return null;
  if (Math.abs(A.volume - B.volume) > 1e-5 * Math.abs(A.volume) + 1e-3 || Math.abs(A.area - B.area) > 1e-5 * A.area + 1e-3) return null;
  const [ga, gb] = [centre(A), centre(B)];
  const size = Math.sqrt(A.area);
  const [aa, ab] = [arrows(A, ga, 0.02 * size), arrows(B, gb, 0.01 * size)];
  const cand = (x: Arrow) => ab.filter((y) => y.k === x.k && alike(x.f, y.f) && Math.abs(len(x.v) - len(y.v)) <= (x.k === "c" ? 0.05 + 5e-3 * size : 0.03)).flatMap((y) => (x.k === "d" ? [y, { ...y, v: mul(y.v, -1) }] : [y]));
  const tryR = (R: Mat3, mirrored: boolean) => {
    const t = sub(gb, apply3(R, ga));
    const m = assign(A, B, R, t);
    return m && refine(A, B, R, t, m, mirrored);
  };
  if (!aa.length) return tryR(I3, false);
  const list = aa.map((x) => ({ x, c: cand(x) }));
  if (list.some((l) => !l.c.length)) return null;
  const by = (p: (typeof list)[number], q: (typeof list)[number]) => p.c.length - q.c.length || len(q.x.v) - len(p.x.v);
  const one = list.reduce((p, q) => (by(p, q) <= 0 ? p : q));
  const off = list.filter((l) => len(cross(unit(l.x.v), unit(one.x.v))) > 0.05);
  if (!off.length) {
    for (const c of one.c) {
      const r = tryR(turn(one.x.v, c.v), false);
      if (r) return r;
    }
    return null;
  }
  const two = off.reduce((p, q) => (by(p, q) <= 0 ? p : q));
  const [u, v] = [one.x.v, two.x.v];
  const FA = transpose(frame(u, v, 1));
  const ang = dot(unit(u), unit(v));
  for (const mirrored of [false, true])
    for (const p of one.c)
      for (const q of two.c) {
        if (Math.abs(dot(unit(p.v), unit(q.v)) - ang) > 0.01 || len(cross(unit(p.v), unit(q.v))) < 0.02) continue;
        const r = tryR(mul3(frame(p.v, q.v, mirrored ? -1 : 1), FA), mirrored);
        if (r) return r;
      }
  return null;
}

/** otočení z A do B jako pootočení kolem X, pak Y, pak Z (pevné osy, počátek) – prvky Posun / otočení dílu [°] */
export function fixedXYZ(m: Mat3): Vec3 {
  const d = (x: number) => (x * 180) / Math.PI;
  const s = Math.max(-1, Math.min(1, -m[6]));
  if (Math.abs(s) > 1 - 1e-12) return [d(Math.atan2(-m[5], m[4])), d(Math.asin(s)), 0];
  return [d(Math.atan2(m[7], m[8])), d(Math.asin(s)), d(Math.atan2(m[3], m[0]))];
}

/** podíl obsahu rovin a os dílu rovnoběžných s hlavními osami (1 = díl stojí v místní orientaci) */
export function alignedShare(b: Body): number {
  let all = 0;
  let ok = 0;
  for (const f of b.faces) {
    if (!f.d) continue;
    all += f.area;
    if (f.d.some((x) => Math.abs(x) > 1 - 1e-7)) ok += f.area;
  }
  return all ? ok / all : 1;
}

const CUBE: Mat3[] = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].flatMap((o) =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((b) => o.flatMap((c) => [0, 1, 2].map((k) => (k === c ? ((b >> k) & 1 ? -1 : 1) : 0))) as Mat3).filter((m) => det3(m) > 0),
);
/** otočení do místní orientace: největší rovina (u hřídele osa) na osu, směr nejdelší kolmé plochy na X; null = nic se tím nezlepší */
export function localFrame(b: Body): Mat3 | null {
  const dirs: { d: Vec3; a: number }[] = [];
  for (const f of b.faces) {
    if (!f.d) continue;
    const e = dirs.find((x) => len(cross(x.d, f.d!)) < 1e-6);
    if (e) e.a += f.area;
    else dirs.push({ d: f.d, a: f.area });
  }
  dirs.sort((p, q) => q.a - p.a);
  if (!dirs.length) return null;
  const z = dirs[0].d;
  const x = dirs.slice(1).find((q) => Math.abs(dot(q.d, z)) < 1e-6)?.d;
  const R0 = x ? transpose(frame(x, cross(z, x), 1)) : turn(z, [0, 0, 1]);
  // ze 24 poloh krychle ta nejblíž dnešní poloze – díl se nepřevrátí vzhůru nohama
  const R = CUBE.map((q) => mul3(q, R0)).reduce((p, q) => (q[0] + q[4] + q[8] > p[0] + p[4] + p[8] + 1e-9 ? q : p));
  const turned: Body = { ...b, faces: b.faces.map((f) => (f.d ? { ...f, d: apply3(R, f.d) } : f)) };
  return alignedShare(turned) > alignedShare(b) + 1e-6 ? R : null;
}
