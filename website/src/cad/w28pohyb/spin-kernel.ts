/**
 * Meridiánové průměty (r, z) ploch tělesa kolem osy pro důkaz otáčení (w28pohyb/spin-proof.ts). Plochy, které natočení nemění (válec
 * a kužel kolem osy, rovina napříč osou), mají průmět přesný; ostatní ze sítě s mezí odchylky – průmět je vždy stejně velký nebo větší.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";
import { SPIN_TOL, spinBasis, triF, triR, type Cell } from "./spin-proof";

/* eslint-disable @typescript-eslint/no-explicit-any */
type V2 = [number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const cache = new Map<string, Cell[] | null>();

/** průměty ploch tělesa kolem osy (bod `c`, směr `u` v souřadnicích tělesa); null = nejde spočítat */
export function spinCells(key: string, body: r.Shape3D, c: Vec3, u: Vec3): Cell[] | null {
  const k = `${key}|${[...c, ...u].map((v) => Math.round(v * 1e5)).join(",")}`;
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  let out: Cell[] | null = null;
  try {
    out = compute(body, c, u);
  } catch {
    out = null; // bez průmětu zůstane úsek nepotvrzený – nikdy se nevydává za dokázaný
  }
  if (cache.size >= 400) cache.delete(cache.keys().next().value!);
  cache.set(k, out);
  return out;
}

function compute(body: r.Shape3D, c: Vec3, u: Vec3): Cell[] | null {
  const oc = r.getOC() as any;
  const [e1, e2] = spinBasis(u);
  const loc = (p: Vec3): [number, number, number] => {
    const d: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    return [dot(d, e1), dot(d, e2), dot(d, u)];
  };
  const bin: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (bin.push(x), x);
  try {
    // kopie geometrie: vlastní síť průmětu nesmí přepsat síť tělesa z mezipaměti dílů
    const mk = keep(new oc.BRepBuilderAPI_Transform((body as any).wrapped, keep(new oc.gp_Trsf()), true, false));
    const copy = keep(r.cast(mk.Shape()) as unknown as r.Shape3D);
    const bb = copy.boundingBox;
    const [lo, hi] = bb.bounds as [Vec3, Vec3];
    bb.delete();
    const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const sag = Math.min(0.2, Math.max(0.01, diag / 2000));
    const cell = Math.max(0.5, diag / 80);
    const pnt = keep(new oc.gp_Pnt());
    const du = keep(new oc.gp_Vec());
    const dv = keep(new oc.gp_Vec());
    const xyz = (q: any): Vec3 => [q.X(), q.Y(), q.Z()];
    /** rozsah r a z hrany: úsečka a kružnice kolem osy přesně, ostatní z bodů s mezí */
    const edgeRange = (e: any): { r: V2; z: V2 } => {
      const ad = new oc.BRepAdaptor_Curve(e.wrapped);
      try {
        const [t0, t1] = [ad.FirstParameter(), ad.LastParameter()] as number[];
        const type = String(e.geomType);
        const n = type === "LINE" ? 1 : 96;
        const ps: [number, number, number][] = [];
        for (let i = 0; i <= n; i++) {
          ad.D0(t0 + ((t1 - t0) * i) / n, pnt);
          ps.push(loc(xyz(pnt)));
        }
        const zs = ps.map((p) => p[2]);
        const rs = ps.map((p) => Math.hypot(p[0], p[1]));
        let [r0, r1, z0, z1] = [Math.min(...rs), Math.max(...rs), Math.min(...zs), Math.max(...zs)];
        if (type === "LINE") r0 = triR([[ps[0][0], ps[0][1]], [ps[1][0], ps[1][1]], [ps[1][0], ps[1][1]]])[0];
        else {
          // mezi sousedními body se hodnota od úsečky liší nejvýš o osminu druhé diference (dvojnásobná rezerva) – a nikdy o víc,
          // než se po celé hraně mění (osa díry vedle osy otáčení o zaokrouhlení poloh)
          const pad = (v: number[]) => {
            let d2 = 0;
            for (let i = 1; i < n; i++) d2 = Math.max(d2, Math.abs(v[i - 1] - 2 * v[i] + v[i + 1]));
            return Math.min(d2 / 4, Math.max(...v) - Math.min(...v));
          };
          const [pr, pz] = [pad(rs), pad(zs)];
          if (r1 - r0 > 1e-6) [r0, r1] = [Math.max(0, r0 - pr), r1 + pr];
          if (z1 - z0 > 1e-6) [z0, z1] = [z0 - pz, z1 + pz];
        }
        return { r: [r0, r1], z: [z0, z1] };
      } finally {
        ad.delete();
      }
    };
    const out: Cell[] = [];
    for (const f of copy.faces) {
      const face = keep(f) as any;
      const type = String(face.geomType);
      const ad = keep(new oc.BRepAdaptor_Surface(face.wrapped, true));
      const [u1, u2, v1, v2] = [ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter()] as number[];
      const at = (a: number, b: number): { p: [number, number, number]; n: Vec3 } => {
        ad.D1(a, b, pnt, du, dv);
        const n = cross(xyz(du), xyz(dv));
        const l = Math.hypot(...n) || 1;
        return { p: loc(xyz(pnt)), n: [dot(n, e1) / l, dot(n, e2) / l, dot(n, u) / l] };
      };
      // plocha, kterou natočení kolem osy nemění: posuv bodu při natočení leží v ploše (normála · (osa × poloha) = 0)
      const fr = [0.13, 0.41, 0.77];
      const own = type !== "BSPLINE_SURFACE" && type !== "BEZIER_SURFACE" && fr.every((a) =>
        fr.every((b) => {
          const { p, n } = at(u1 + (u2 - u1) * a, v1 + (v2 - v1) * b);
          return Math.abs(-p[1] * n[0] + p[0] * n[1]) < SPIN_TOL / 2;
        }),
      );
      if (own && type !== "PLANE") {
        // souosá rotační plocha: průmět je tvořicí čára (druhý parametr); válec přesně jedna úsečka
        const N = type === "CYLINDRE" ? 1 : 96;
        const ps = Array.from({ length: N + 1 }, (_, i) => at((u1 + u2) / 2, v1 + ((v2 - v1) * i) / N).p).map((p): V2 => [Math.hypot(p[0], p[1]), p[2]]);
        for (let i = 0; i < N; i++) out.push([Math.min(ps[i][0], ps[i + 1][0]), Math.max(ps[i][0], ps[i + 1][0]), Math.min(ps[i][1], ps[i + 1][1]), Math.max(ps[i][1], ps[i + 1][1]), -Math.PI, Math.PI]);
        continue;
      }
      const edges = (face.edges as any[]).map((e) => edgeRange(keep(e)));
      const mid = at((u1 + u2) / 2, (v1 + v2) / 2);
      const across = type === "PLANE" && Math.abs(Math.abs(mid.n[2]) - 1) < 1e-9;
      const along = (type === "PLANE" || type === "CYLINDRE") && Math.abs(mid.n[2]) < 1e-9;
      const m = face.mesh({ tolerance: sag, angularTolerance: 0.2 }) as { vertices: number[]; triangles: number[]; normals: number[] };
      if (!m.triangles.length) return null;
      const V = (i: number) => loc([m.vertices[i * 3], m.vertices[i * 3 + 1], m.vertices[i * 3 + 2]]);
      // rovina napříč osou: z přesně, r od hran (síť oblouk díry seče); rovina a válec podél osy: výška od hran
      const rr: V2 = across ? [Math.min(...edges.map((e) => e.r[0])), Math.max(...edges.map((e) => e.r[1]))] : [0, Infinity];
      const zr: V2 = along && edges.length ? [Math.min(...edges.map((e) => e.z[0])), Math.max(...edges.map((e) => e.z[1]))] : [-Infinity, Infinity];
      const straight = type === "PLANE" && (face.edges as any[]).every((e) => String(keep(e).geomType) === "LINE");
      const pad = straight ? 0 : 1.5 * sag;
      // hrany se stálým r nebo z (kružnice kolem osy, okraj v rovině napříč osou) a strany sítě, které na hranách leží
      const still = { r: edges.filter((e) => e.r[1] - e.r[0] < SPIN_TOL / 4).map((e) => e.r), z: edges.filter((e) => e.z[1] - e.z[0] < SPIN_TOL / 4).map((e) => e.z) };
      const used = new Map<string, number>();
      const side = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`);
      for (let i = 0; i < m.triangles.length; i += 3) for (let j = 0; j < 3; j++) { const q = side(m.triangles[i + j], m.triangles[i + ((j + 1) % 3)]); used.set(q, (used.get(q) ?? 0) + 1); } // prettier-ignore
      const rOf = (p: [number, number, number]) => Math.hypot(p[0], p[1]);
      /**
       * Rozsah r / z kousku plochy nad trojúhelníkem sítě: nemá-li tam plocha normálu ve směru měřené hodnoty (vlastní vrchol), leží
       * kraj na stranách. Strana na hraně se stálou hodnotou je přesná, strana se spádem větším než 4× odchylka je monotónní;
       * jen skoro vodorovná strana se může o odchylku sítě prohnout.
       */
      const patch = (ix: number[], t: [number, number, number][], what: "r" | "z"): V2 => {
        for (let j = 0; j < 3; j++) {
          const n: Vec3 = [m.normals[ix[j] * 3], m.normals[ix[j] * 3 + 1], m.normals[ix[j] * 3 + 2]];
          const l = rOf(t[j]) || 1;
          const c = what === "z" ? dot(n, u) : (t[j][0] * dot(n, e1) + t[j][1] * dot(n, e2)) / l;
          if (!(Math.abs(c) / (Math.hypot(...n) || 1) < 0.9)) return [-Infinity, Infinity];
        }
        let [a, b] = [Infinity, -Infinity];
        for (let j = 0; j < 3; j++) {
          const [p, q] = [t[j], t[(j + 1) % 3]];
          const [vp, vq] = what === "z" ? [p[2], q[2]] : [rOf(p), rOf(q)];
          const [v0, v1] = [Math.min(vp, vq), Math.max(vp, vq)];
          const flat = used.get(side(ix[j], ix[(j + 1) % 3])) === 1 && still[what].find((e) => v0 > e[0] - 1e-5 && v1 < e[1] + 1e-5);
          const dip = what === "z" ? 0 : v0 - triR([[p[0], p[1]], [q[0], q[1]], [q[0], q[1]]])[0];
          const e = flat || v1 - v0 > 4 * (pad + dip) ? 0 : pad + dip;
          a = Math.min(a, v0 - e);
          b = Math.max(b, v1 + e);
        }
        return [a, b];
      };
      const push = (t: [number, number, number][], rc: V2, zc: V2, depth: number) => {
        const flat = t.map((p): V2 => [p[0], p[1]]);
        const [r0, r1] = triR(flat);
        const [f0, f1] = triF(flat, r0);
        const [z0, z1] = across ? [mid.p[2], mid.p[2]] : [Math.min(t[0][2], t[1][2], t[2][2]), Math.max(t[0][2], t[1][2], t[2][2])];
        if (depth < 14 && [r1 - r0, z1 - z0, (f1 - f0) * r1].filter((v) => v > cell).length > 1) {
          // dělí se nejdelší strana; průmět v obou směrech velkého trojúhelníku by zakryl i místo, kde nic není
          const d = [0, 1, 2].map((i) => Math.hypot(...[0, 1, 2].map((a) => t[i][a] - t[(i + 1) % 3][a])));
          const i = d.indexOf(Math.max(...d));
          const [a, b, o] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]];
          const h: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
          push([a, h, o], rc, zc, depth + 1);
          push([h, b, o], rc, zc, depth + 1);
          return;
        }
        // osa díry v rovině: díra se pozná podle hran – trojúhelníky kolem ní osu neobsahují
        const q0 = r0 <= 1e-9 ? 0 : Math.max(rc[0], r0 - pad);
        const pf = r0 - pad > 1e-6 ? Math.min(Math.PI, pad / (r0 - pad)) : pad ? Math.PI : 0;
        const c: Cell = [Math.max(0, q0), Math.min(rc[1], r1 + pad), across ? z0 : Math.max(zc[0], z0 - pad), across ? z1 : Math.min(zc[1], z1 + pad), f0 - pf, f1 + pf];
        out.push(c[5] - c[4] >= 2 * Math.PI ? [c[0], c[1], c[2], c[3], -Math.PI, Math.PI] : c);
      };
      const both = (a: V2, b: V2): V2 => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
      for (let i = 0; i < m.triangles.length; i += 3) {
        const ix = [m.triangles[i], m.triangles[i + 1], m.triangles[i + 2]];
        const t = ix.map(V);
        push(t, across ? rr : both(rr, patch(ix, t, "r")), across ? zr : both(zr, patch(ix, t, "z")), 0);
      }
      if (out.length > 200_000) return null;
    }
    return out;
  } finally {
    for (const x of bin.reverse()) x.delete();
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
