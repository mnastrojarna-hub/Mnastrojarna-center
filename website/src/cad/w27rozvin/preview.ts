/**
 * Vlna 27 (RZ27-07) – data pro náhled stáčení: plochy kusů v prostoru při natočení `f` (0 = rovný plech, 1 = hotový tvar),
 * čáry stáčení a otvory unášené plechem. Kreslí je components/cad/w27rozvin/bend-view.tsx. Bez OCCT a bez DOM.
 */
import type { Vec2, Vec3 } from "../types";
import type { Development } from "./develop";
import { d2, poseStrip, thinStrip, v3, type FlatRuling, type Ruling } from "./geom";

type OnQuad = { q: number; w: [number, number, number, number] }; // váhy a_i, b_i, a_i+1, b_i+1
type Sheet = {
  part: number;
  inst: number[];
  strip: Ruling[];
  flat: FlatRuling[];
  lines: { q: number; ta: number; tb: number; n: number; /** číslo patří ke konci b (tam jsou čáry dál od sebe) */ far: boolean }[];
  holes: OnQuad[][];
  seam: { start: boolean; end: boolean; a: boolean; b: boolean };
  disc?: { target: Vec2[]; R: number };
};
export type Scene = { sheets: Sheet[]; parts: string[] };
export type Quad = { part: number; copy: number; p: [Vec3, Vec3, Vec3, Vec3]; /** normála ven */ n: Vec3; holes: Vec3[][]; lines: { a: Vec3; b: Vec3; n: number; far: boolean }[]; edges: { a: Vec3; b: Vec3; seam: boolean }[] };

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => v3.add(a, v3.mul(v3.sub(b, a), t));
const project = (p: Vec2, a: Vec2, b: Vec2) => {
  const l = d2(a, b);
  if (l < 1e-9) return { t: 0, e: d2(p, a), deg: true };
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l)));
  return { t, e: d2(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), deg: false };
};
function bary(p: Vec2, a: Vec2, b: Vec2, c: Vec2): [number, number, number] | null {
  const D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(D) < 1e-9) return null;
  const u = ((p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])) / D;
  const v = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / D;
  return [1 - u - v, u, v];
}
function locate(p: Vec2, f: FlatRuling[]): OnQuad {
  let best: OnQuad = { q: 0, w: [1, 0, 0, 0] };
  let bm = -Infinity;
  for (let i = 0; i + 1 < f.length; i++) {
    const s = bary(p, f[i].a, f[i].b, f[i + 1].a);
    const t = bary(p, f[i + 1].a, f[i].b, f[i + 1].b);
    if (s && Math.min(...s) > bm) (bm = Math.min(...s)), (best = { q: i, w: [s[0], s[1], s[2], 0] });
    if (t && Math.min(...t) > bm) (bm = Math.min(...t)), (best = { q: i, w: [0, t[1], t[0], t[2]] });
  }
  return best;
}

export function sceneOf(dv: Development, step = (2 * Math.PI) / 72): Scene {
  const sheets = dv.parts.map((fp, part): Sheet => {
    const pc = fp.piece;
    if (pc.kind === "disc") return { part, inst: [0], strip: [], flat: [], lines: [], holes: [], seam: { start: false, end: false, a: false, b: false }, disc: { target: dv.built.target ?? [], R: pc.disc! } };
    const keep = thinStrip(pc.strip, step);
    const strip = keep.map((i) => pc.strip[i]);
    const flat = keep.map((i) => pc.flat[i]);
    const near = (i: number, s: "a" | "b") => Math.min(...[i - 1, i + 1].filter((j) => fp.lines[j]).map((j) => d2(fp.lines[j][s], fp.lines[i][s])), 1e9);
    const lines = fp.lines.flatMap((l, li) => {
      let b: { q: number; ta: number; tb: number; e: number } | null = null;
      for (let i = 0; i + 1 < flat.length; i++) {
        const A = project(l.a, flat[i].a, flat[i + 1].a);
        const B = project(l.b, flat[i].b, flat[i + 1].b);
        const c = { q: i, ta: A.deg ? B.t : A.t, tb: B.deg ? A.t : B.t, e: A.e + B.e };
        if (!b || c.e < b.e - 1e-9) b = c;
      }
      return b ? [{ q: b.q, ta: b.ta, tb: b.tb, n: l.n, far: near(li, "b") > 1.3 * near(li, "a") }] : [];
    });
    return { part, inst: pc.inst.length ? pc.inst : [0], strip, flat, lines, holes: pc.holes.map((h) => h.p2.filter((_, i) => i % Math.max(1, Math.floor(h.p2.length / 72)) === 0).map((p) => locate(p, flat))), seam: { start: pc.sides.start === "seam", end: pc.sides.end === "seam", a: pc.sides.a === "seam", b: pc.sides.b === "seam" } };
  });
  return { sheets, parts: dv.parts.map((p) => p.name) };
}

/** plochy scény při stočení `f`; `only` = jen jeden díl (index), u opakovaných dílů jen jeden kus */
export function poseScene(sc: Scene, f: number, only?: number): Quad[] {
  const out: Quad[] = [];
  for (const s of sc.sheets) {
    if (only !== undefined && s.part !== only) continue;
    if (s.disc) {
      // kotouč se tlačí na tvar: prstence o stejné ploše
      const T = s.disc.target;
      const area = [0];
      for (let i = 1; i < T.length; i++) area.push(area[i - 1] + (T[i][0] + T[i - 1][0]) * d2(T[i], T[i - 1]));
      const st = Math.max(1, Math.floor(T.length / 28));
      const ix = T.map((_, i) => i).filter((i) => i % st === 0 || i === T.length - 1);
      const tot = area[area.length - 1] || 1;
      const up = T[0][0] > T[T.length - 1][0]; // širší konec dole
      const rim = up ? 0 : tot;
      const z0 = T[up ? 0 : T.length - 1][1];
      const ring = ix.map((i): Vec2 => [f * T[i][0] + (1 - f) * s.disc!.R * Math.sqrt(Math.abs(area[i] - (tot - rim)) / tot), f * T[i][1] + (1 - f) * z0]);
      const N = 48;
      const P = (r: Vec2, k: number): Vec3 => [r[0] * Math.cos((2 * Math.PI * k) / N), r[0] * Math.sin((2 * Math.PI * k) / N), r[1]];
      for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < N; k++) {
        const p: Quad["p"] = [P(ring[i], k), P(ring[i + 1], k), P(ring[i + 1], k + 1), P(ring[i], k + 1)];
        const c = v3.cross(v3.sub(p[2], p[0]), v3.sub(p[1], p[3]));
        out.push({ part: s.part, copy: 0, p, n: v3.len(c) > 1e-12 ? v3.unit(c) : [0, 0, 1], holes: [], lines: [], edges: [...(i === 0 ? [{ a: p[0], b: p[3], seam: false }] : []), ...(i + 2 === ring.length ? [{ a: p[1], b: p[2], seam: false }] : [])] });
      }
      continue;
    }
    const pose = f >= 1 ? s.strip : poseStrip(s.strip, s.flat, f);
    const holes = s.holes.map((h) => h.map((o): Vec3 => [0, 1, 2].map((k) => o.w[0] * pose[o.q].a[k] + o.w[1] * pose[o.q].b[k] + o.w[2] * pose[o.q + 1].a[k] + o.w[3] * pose[o.q + 1].b[k]) as Vec3));
    const hq = s.holes.map((h) => [Math.min(...h.map((o) => o.q)), Math.max(...h.map((o) => o.q))]);
    (only === undefined ? s.inst : s.inst.slice(0, 1)).forEach((ang, copy) => {
      const [c, n] = [Math.cos(ang), Math.sin(ang)];
      const R = (p: Vec3): Vec3 => (ang ? [p[0] * c - p[1] * n, p[0] * n + p[1] * c, p[2]] : p);
      for (let i = 0; i + 1 < pose.length; i++) {
        const [a, b, a2, b2] = [pose[i].a, pose[i].b, pose[i + 1].a, pose[i + 1].b].map(R) as [Vec3, Vec3, Vec3, Vec3];
        // normála ven: (a_i+1 − a_i) × (b_i − a_i), obecně z úhlopříček
        const x = v3.cross(v3.sub(b2, a), v3.sub(b, a2));
        const E: Quad["edges"] = [{ a, b: a2, seam: s.seam.a }, { a: b, b: b2, seam: s.seam.b }];
        if (i === 0) E.push({ a, b, seam: s.seam.start });
        if (i + 2 === pose.length) E.push({ a: a2, b: b2, seam: s.seam.end });
        out.push({
          part: s.part, copy, p: [a, b, b2, a2], n: v3.len(x) > 1e-12 ? v3.unit(x) : [0, 0, 1],
          holes: holes.filter((_, h) => i >= hq[h][0] && i <= hq[h][1]).map((h) => h.map(R)),
          lines: s.lines.filter((l) => l.q === i).map((l) => ({ a: lerp(a, a2, l.ta), b: lerp(b, b2, l.tb), n: l.n, far: l.far })),
          edges: E.filter((e) => v3.dist(e.a, e.b) > 1e-6),
        });
      }
    });
  }
  return out;
}
