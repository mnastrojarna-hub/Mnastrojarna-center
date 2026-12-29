/**
 * Přesný anuloid místo aproximovaného zaoblení při zápisu STEP (vlna 24 kolo 9, xc – RES8-XA-K1).
 *
 * Proč: zaoblení hrany mezi dvěma souosými rotačními plochami (rovina kolmá k ose, válec, koule se středem na ose – např.
 * kvádr + koule + zaoblit) je přesně anuloid, ale jádro ho postaví jako racionální B-splajnovou plochu (kolem osy stupeň 10)
 * s aproximační chybou: hrana zaoblení/koule leží od koule až 3,3e-6 mm (tolerance hrany v modelu 4,4e-6, model platný).
 * STEP tolerance hran nenese; čtečka je odhadne z 23 bodů hrany, mezera mezi nimi kmitá (≈ 40 vln po obvodu) → odhad je
 * menší než skutečná mezera, p-křivku na kouli čtečka nahradí průmětem a plocha je po načtení vadná. Zápis to jinak
 * neopraví – mezera je v geometrii.
 *
 * Co se dělá: B-splajnová plocha, jejíž sousední plochy (rovina / válec / koule) jsou souosé a jejíž body leží na anuloidu
 * (meridiánový řez = kružnice, odchylka do 1e-5 mm), se v textu BREP nahradí přesným anuloidem: osa ze sousedních ploch,
 * poloměr trubice z proložení, střed trubice přesně v průsečíku ekvidistant sousedních ploch (anuloid se pak obou sousedů
 * přesně dotýká). Hrany na ploše dostanou p-křivky na anuloidu (průmět 3D křivky), dotykové hrany pak zpřesnění p-křivek
 * (refinePcurves – tečný dotyk) převede na společné body obou ploch. Výsledek se přijme jen tehdy, když jsou všechny hrany
 * anuloidu přesné (do 9,5e-8 mm), tvar projde přesnou kontrolou a objem se nezmění (do 1e-6). Jinak null a zapíše se
 * původní tvar. Sousední kužel / anuloid zatím neumí (jádro nezpřístupní jejich parametry) – plocha se nechá.
 */
import * as r from "replicad";
import { xyzReader } from "../w28motor/fast-xyz";
import { exactCheck, solidsVolume } from "../check";
import { edRecords, refinePcurves, splitCurve2ds } from "./step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";

type V3 = [number, number, number];
type UV = [number, number];

/** největší odchylka B-splajnové plochy od anuloidu (mm) */
const FIT_TOL = 1e-5;
/** hrany anuloidu po zpřesnění musí ležet na plochách do této meze (jako ACCEPT v refinePcurves) */
const EDGE_OK = 9.5e-8;
const TWO_PI = 2 * Math.PI;

export type ToriFix = { shape: r.AnyShape; faces: number };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(...a);
const unit = (a: V3): V3 => mul(a, 1 / len(a));

/** meridiánový profil sousední plochy v polorovině (ρ, z) vůči ose: přímka n·(ρ, z) = d nebo kružnice */
type Prof = { kind: "line"; n: UV; d: number } | { kind: "circle"; c: UV; R: number };

/** průsečíky dvou profilů (jen ρ > 0) */
function meet(A: Prof, B: Prof): UV[] {
  if (A.kind === "circle" && B.kind === "line") return meet(B, A);
  if (A.kind === "line" && B.kind === "line") {
    const det = A.n[0] * B.n[1] - A.n[1] * B.n[0];
    if (Math.abs(det) < 1e-12) return [];
    return [[(A.d * B.n[1] - B.d * A.n[1]) / det, (A.n[0] * B.d - B.n[0] * A.d) / det]];
  }
  if (A.kind === "line" && B.kind === "circle") {
    // bod přímky: p0 + s·t, p0 = n·d, t ⟂ n
    const p0: UV = [A.n[0] * A.d, A.n[1] * A.d];
    const t: UV = [-A.n[1], A.n[0]];
    const w: UV = [p0[0] - B.c[0], p0[1] - B.c[1]];
    const bq = w[0] * t[0] + w[1] * t[1];
    const cq = w[0] * w[0] + w[1] * w[1] - B.R * B.R;
    const disc = bq * bq - cq;
    if (disc < 0) return [];
    const sq = Math.sqrt(disc);
    return [-bq - sq, -bq + sq].map((s) => [p0[0] + s * t[0], p0[1] + s * t[1]] as UV);
  }
  if (A.kind === "circle" && B.kind === "circle") {
    const dx = B.c[0] - A.c[0];
    const dy = B.c[1] - A.c[1];
    const D = Math.hypot(dx, dy);
    if (!(D > 1e-12) || D > A.R + B.R || D < Math.abs(A.R - B.R)) return [];
    const a = (A.R * A.R - B.R * B.R + D * D) / (2 * D);
    const h = Math.sqrt(Math.max(0, A.R * A.R - a * a));
    const m: UV = [A.c[0] + (a * dx) / D, A.c[1] + (a * dy) / D];
    return [
      [m[0] - (h * dy) / D, m[1] + (h * dx) / D],
      [m[0] + (h * dy) / D, m[1] - (h * dx) / D],
    ];
  }
  return [];
}
const offset = (p: Prof, s: number): Prof | null => (p.kind === "line" ? { kind: "line", n: p.n, d: p.d + s } : p.R + s > 0 ? { kind: "circle", c: p.c, R: p.R + s } : null);

/** kružnice proložená body (ρ, z) – algebraicky (Kåsa), v posunutých souřadnicích */
function fitCircle(pts: UV[]): { c: UV; r: number } | null {
  const m: UV = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  const A = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const y = [0, 0, 0];
  for (const p of pts) {
    const x = p[0] - m[0];
    const z = p[1] - m[1];
    const row = [x, z, 1];
    const rhs = -(x * x + z * z);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j];
      y[i] += row[i] * rhs;
    }
  }
  // Gauss 3 × 3
  const M = A.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r2 = c + 1; r2 < 3; r2++) if (Math.abs(M[r2][c]) > Math.abs(M[p][c])) p = r2;
    if (!(Math.abs(M[p][c]) > 1e-300)) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r2 = c + 1; r2 < 3; r2++) {
      const f = M[r2][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r2][k] -= f * M[c][k];
    }
  }
  const x = [0, 0, 0];
  for (let c = 2; c >= 0; c--) {
    let v = M[c][3];
    for (let k = c + 1; k < 3; k++) v -= M[c][k] * x[k];
    x[c] = v / M[c][c];
  }
  const c: UV = [-x[0] / 2 + m[0], -x[1] / 2 + m[1]];
  const r2 = (x[0] * x[0] + x[1] * x[1]) / 4 - x[2];
  return r2 > 0 ? { c, r: Math.sqrt(r2) } : null;
}

/**
 * Nový tvar s přesnými anuloidy místo B-splajnových zaoblení, nebo null. Vstupní tvar se nemění; vrácený tvar (`shape`)
 * patří volajícímu (uvolnit `delete()`).
 */
export function exactFilletTori(shape: r.AnyShape, dbg?: (m: string) => void): ToriFix | null {
  const o = r.getOC() as any;
  const trash: { delete: () => void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete: () => void }), x);
  let mid: r.AnyShape | null = null;
  try {
    const SE = o.TopAbs_ShapeEnum;
    const ST = o.GeomAbs_SurfaceType;
    const identity = keep(new o.TopLoc_Location());
    const hashOf = (s: any): number => o.ReplicadShapeHasher.HashCode(s.Located(identity, false), 2147483647);
    const isId = (x: any): boolean => {
      try {
        return x.Location().IsIdentity() as boolean;
      } catch (bug0) {
        noteBug(bug0, "step-tori.isId");
        return false;
      }
    };
    const xyz = xyzReader() as (p: any) => V3;
    // unikátní hrany v pořadí průzkumníka = pořadí záznamů Ed (jako refinePcurves)
    const edges: any[] = [];
    const edgeIdx = new Map<number, number[]>();
    const findEdge = (e: any): number => {
      for (const k of edgeIdx.get(hashOf(e)) ?? []) if (edges[k].IsPartner(e)) return k;
      return -1;
    };
    {
      const ex = keep(new o.TopExp_Explorer());
      ex.Init(shape.wrapped, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
      for (; ex.More(); ex.Next()) {
        const e = ex.Current();
        if (findEdge(e) >= 0) continue;
        const h = hashOf(e);
        edgeIdx.set(h, [...(edgeIdx.get(h) ?? []), edges.length]);
        edges.push(keep(o.TopoDS.Edge(e)));
      }
    }
    // plochy a jejich hrany (výskyty s orientací – šev má dvě p-křivky)
    type FaceRec = { face: any; uses: { k: number; e: any }[] };
    const faces: FaceRec[] = [];
    {
      const seen = new Map<number, number[]>(); // podle TShape – bez čtvercového hledání u dílů s tisíci ploch
      const fx = keep(new o.TopExp_Explorer());
      fx.Init(shape.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE);
      for (; fx.More(); fx.Next()) {
        const fc = fx.Current();
        const hf = hashOf(fc);
        if ((seen.get(hf) ?? []).some((i) => faces[i].face.IsPartner(fc))) continue;
        seen.set(hf, [...(seen.get(hf) ?? []), faces.length]);
        const face = keep(o.TopoDS.Face(fc));
        const uses: FaceRec["uses"] = [];
        const ex = keep(new o.TopExp_Explorer());
        ex.Init(face, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
        for (; ex.More(); ex.Next()) {
          const e = ex.Current();
          const k = findEdge(e);
          if (k < 0 || uses.some((x) => x.k === k && x.e.IsEqual(e))) continue;
          uses.push({ k, e: keep(o.TopoDS.Edge(e)) });
        }
        faces.push({ face, uses });
      }
    }
    const facesOfEdge = new Map<number, number[]>();
    faces.forEach((f, i) => f.uses.forEach(({ k }) => facesOfEdge.set(k, [...new Set([...(facesOfEdge.get(k) ?? []), i])])));

    const P = keep(new o.gp_Pnt(0, 0, 0));
    const S = keep(new o.gp_Pnt(0, 0, 0));
    const Su = keep(new o.gp_Vec(0, 0, 0));
    const Sv = keep(new o.gp_Vec(0, 0, 0));
    const P2 = keep(new o.gp_Pnt2d(0, 0));

    type Torus = { O: V3; Z: V3; X: V3; Y: V3; R: number; r: number };
    type Plan = { fi: number; tor: Torus; pcs: { k: number; e: any; text: string; at: number[]; uv: UV[]; dev: number }[] };
    const plans: Plan[] = [];

    for (let fi = 0; fi < faces.length; fi++) {
      const { face, uses } = faces[fi];
      if (!isId(face)) continue;
      const sa = keep(new o.BRepAdaptor_Surface(face, false));
      if (sa.GetType() !== ST.GeomAbs_BSplineSurface) continue;
      // --- osa ze sousedních ploch ---
      const nb: { type: "plane" | "cyl" | "sphere"; p: V3; d: V3; R: number }[] = [];
      for (const { k } of uses)
        for (const j of facesOfEdge.get(k) ?? []) {
          if (j === fi || nb.some((x) => (x as any).j === j)) continue;
          const f2 = faces[j].face;
          if (!isId(f2)) continue;
          const s2 = keep(new o.BRepAdaptor_Surface(f2, false));
          const t2 = s2.GetType();
          if (t2 === ST.GeomAbs_Plane) {
            const ax = s2.Plane().Axis();
            nb.push(Object.assign({ type: "plane" as const, p: xyz(ax.Location()), d: unit(xyz(ax.Direction())), R: 0 }, { j }));
          } else if (t2 === ST.GeomAbs_Cylinder) {
            const c = s2.Cylinder();
            nb.push(Object.assign({ type: "cyl" as const, p: xyz(c.Axis().Location()), d: unit(xyz(c.Axis().Direction())), R: c.Radius() as number }, { j }));
          } else if (t2 === ST.GeomAbs_Sphere) {
            const s = s2.Sphere();
            nb.push(Object.assign({ type: "sphere" as const, p: xyz(s.Location()), d: [0, 0, 1] as V3, R: s.Radius() as number }, { j }));
          }
        }
      const cyl = nb.find((x) => x.type === "cyl");
      const sph = nb.filter((x) => x.type === "sphere");
      const pln = nb.find((x) => x.type === "plane");
      let A: V3 | null = null;
      let Z: V3 | null = null;
      if (cyl) [A, Z] = [cyl.p, cyl.d];
      else if (sph.length && pln) [A, Z] = [sph[0].p, pln.d];
      else if (sph.length >= 2 && len(sub(sph[1].p, sph[0].p)) > 1e-6) [A, Z] = [sph[0].p, unit(sub(sph[1].p, sph[0].p))];
      if (!A || !Z || nb.length < 2) continue;
      const a0 = A;
      const z0 = Z;
      const onAxis = (p: V3) => len(cross(sub(p, a0), z0)) < 1e-7;
      const coaxial = nb.every((x) => (x.type === "sphere" ? onAxis(x.p) : len(cross(x.d, z0)) < 1e-9 && (x.type === "plane" || onAxis(x.p))));
      if (!coaxial) {
        dbg?.(`f${fi}: sousední plochy nejsou souosé`);
        continue;
      }
      const mer = (p: V3): UV => {
        const w = sub(p, a0);
        const z = dot(w, z0);
        return [len(sub(w, mul(z0, z))), z];
      };
      const profs: Prof[] = nb.map((x) => (x.type === "plane" ? { kind: "line", n: [0, 1], d: dot(sub(x.p, a0), z0) } : x.type === "cyl" ? { kind: "line", n: [1, 0], d: x.R } : { kind: "circle", c: [0, dot(sub(x.p, a0), z0)], R: x.R }));
      // --- body plochy v meridiánové polorovině, proložení kružnicí ---
      const u1 = sa.FirstUParameter() as number;
      const u2 = sa.LastUParameter() as number;
      const v1 = sa.FirstVParameter() as number;
      const v2 = sa.LastVParameter() as number;
      const grid: { uv: UV; p: V3 }[] = [];
      const G = 24;
      for (let i = 0; i <= G; i++)
        for (let j = 0; j <= G; j++) {
          const uv: UV = [u1 + ((u2 - u1) * i) / G, v1 + ((v2 - v1) * j) / G];
          sa.D0(uv[0], uv[1], S);
          grid.push({ uv, p: xyz(S) });
        }
      const fit = fitCircle(grid.map((g) => mer(g.p)));
      if (!fit || !(fit.c[0] > fit.r)) continue;
      const resid = Math.max(...grid.map((g) => Math.abs(Math.hypot(mer(g.p)[0] - fit.c[0], mer(g.p)[1] - fit.c[1]) - fit.r)));
      if (!(resid < FIT_TOL)) {
        dbg?.(`f${fi}: B-splajn není anuloid (odchylka ${resid.toExponential(2)} mm)`);
        continue;
      }
      // --- střed trubice přesně: průsečík ekvidistant dvou sousedů (poloměr z proložení) ---
      let best: UV | null = null;
      for (let i = 0; i < profs.length; i++)
        for (let j = i + 1; j < profs.length; j++)
          for (const s1 of [-fit.r, fit.r])
            for (const s2 of [-fit.r, fit.r]) {
              const pa = offset(profs[i], s1);
              const pb = offset(profs[j], s2);
              for (const q of pa && pb ? meet(pa, pb) : []) if (q[0] > 0 && (!best || Math.hypot(q[0] - fit.c[0], q[1] - fit.c[1]) < Math.hypot(best[0] - fit.c[0], best[1] - fit.c[1]))) best = q;
            }
      if (!best || !(Math.hypot(best[0] - fit.c[0], best[1] - fit.c[1]) < 10 * FIT_TOL)) {
        dbg?.(`f${fi}: střed trubice nesedí na ekvidistanty sousedů`);
        continue;
      }
      const dev = Math.max(...grid.map((g) => Math.abs(Math.hypot(mer(g.p)[0] - best![0], mer(g.p)[1] - best![1]) - fit.r)));
      if (!(dev < FIT_TOL)) {
        dbg?.(`f${fi}: anuloid od plochy ${dev.toExponential(2)} mm`);
        continue;
      }
      // --- rámec anuloidu: X ke švu (nebo k rohu plochy), Z tak, aby přirozená normála souhlasila s B-splajnem ---
      const O = add(a0, mul(z0, best[1]));
      const seamUse = uses.find((x, i) => uses.some((y, j) => j !== i && y.k === x.k));
      let ref: V3;
      if (seamUse) {
        const c3 = keep(new o.BRepAdaptor_Curve(seamUse.e));
        c3.D0((c3.FirstParameter() + c3.LastParameter()) / 2, P);
        ref = xyz(P);
      } else {
        sa.D0(u1, v1, S);
        ref = xyz(S);
      }
      const radial = (p: V3, Zs: V3) => sub(sub(p, O), mul(Zs, dot(sub(p, O), Zs)));
      const um = (u1 + u2) / 2;
      const vm = (v1 + v2) / 2;
      sa.D1(um, vm, S, Su, Sv);
      const pm = xyz(S);
      const nOld = unit(cross(xyz(Su), xyz(Sv)));
      // přirozená normála anuloidu míří od středu trubice (pravotočivý rámec)
      const tubeC = add(add(O, mul(unit(radial(pm, z0)), best[0])), [0, 0, 0]);
      const outward = unit(sub(pm, tubeC));
      if (!(Math.abs(dot(nOld, outward)) > 0.9)) continue;
      if (dot(nOld, outward) < 0) {
        dbg?.(`f${fi}: normála B-splajnu míří do trubice – levotočivý anuloid zatím ne`);
        continue;
      }
      const X = unit(radial(ref, z0));
      const tor: Torus = { O, Z: z0, X, Y: cross(z0, X), R: best[0], r: fit.r };
      const param = (p: V3): UV => {
        const w = sub(p, tor.O);
        const x = dot(w, tor.X);
        const y = dot(w, tor.Y);
        const z = dot(w, tor.Z);
        return [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y) - tor.R)];
      };
      const torAt = (uv: UV): V3 => {
        const rr = tor.R + tor.r * Math.cos(uv[1]);
        return add(tor.O, add(add(mul(tor.X, rr * Math.cos(uv[0])), mul(tor.Y, rr * Math.sin(uv[0]))), mul(tor.Z, tor.r * Math.sin(uv[1]))));
      };
      // --- úhel u jako funkce parametru B-splajnu „kolem osy“ (tabulka, rozvinutá, posunutá do [0, 2π]) ---
      const angAlong = (dir: 0 | 1) => {
        const out: number[] = [];
        for (let i = 0; i <= 256; i++) {
          const uv: UV = dir === 0 ? [u1 + ((u2 - u1) * i) / 256, vm] : [um, v1 + ((v2 - v1) * i) / 256];
          sa.D0(uv[0], uv[1], S);
          const a = param(xyz(S))[0];
          out.push(i ? a + TWO_PI * Math.round((out[i - 1] - a) / TWO_PI) : a);
        }
        return out;
      };
      const tu = angAlong(0);
      const tv = angAlong(1);
      const around: 0 | 1 = Math.abs(tu[256] - tu[0]) >= Math.abs(tv[256] - tv[0]) ? 0 : 1;
      const tab = around === 0 ? tu : tv;
      const lo = Math.min(...tab);
      const shift = TWO_PI * (Math.abs(lo / TWO_PI - Math.round(lo / TWO_PI)) < 1e-6 ? Math.round(lo / TWO_PI) : Math.floor(lo / TWO_PI));
      for (let i = 0; i < tab.length; i++) tab[i] -= shift;
      const [s1, s2] = around === 0 ? [u1, u2] : [v1, v2];
      const uGuess = (uv: UV) => {
        const s = ((Math.min(s2, Math.max(s1, uv[around])) - s1) / (s2 - s1)) * 256;
        const i = Math.min(255, Math.floor(s));
        return tab[i] + (tab[i + 1] - tab[i]) * (s - i);
      };
      const vC = param(pm)[1];
      // --- p-křivky hran na anuloidu: průmět 3D křivky (hrubě, zpřesní refinePcurves) ---
      const pcs: Plan["pcs"] = [];
      let ok = true;
      for (const { k, e } of uses) {
        if (o.BRep_Tool.Degenerated(e) || !isId(e)) {
          ok = false;
          break;
        }
        const c3 = keep(new o.BRepAdaptor_Curve(e));
        const c2 = keep(new o.BRepAdaptor_Curve2d(e, face));
        const a = c3.FirstParameter() as number;
        const b = c3.LastParameter() as number;
        if (!(b > a) || Math.abs(c2.FirstParameter() - a) > 1e-9 * (1 + Math.abs(a)) || Math.abs(c2.LastParameter() - b) > 1e-9 * (1 + Math.abs(b))) {
          ok = false;
          break;
        }
        // kubický B-splajn (N úseků, rovnoměrné uzly) s póly v průmětech Grevillových bodů – hladký (bez zlomů), přesnost
        // ~1e-5 mm stačí jako odhad pro průmět v refinePcurves
        const N = 64;
        const knots = [a, a, a, a, ...Array.from({ length: N - 1 }, (_, i) => a + ((b - a) * (i + 1)) / N), b, b, b, b];
        const uvAt = (t: number): UV => {
          c3.D0(t, P);
          c2.D0(t, P2);
          const [ua, va] = param(xyz(P));
          const ug = uGuess([P2.X(), P2.Y()]);
          return [ua + TWO_PI * Math.round((ug - ua) / TWO_PI), va + TWO_PI * Math.round((vC - va) / TWO_PI)];
        };
        const poles: UV[] = Array.from({ length: N + 3 }, (_, j) => uvAt((knots[j + 1] + knots[j + 2] + knots[j + 3]) / 3));
        const pa = keep(new o.NCollection_Array1_gp_Pnt2d(1, poles.length));
        poles.forEach(([u, v], i) => {
          const q = new o.gp_Pnt2d(u, v);
          pa.SetValue(i + 1, q);
          q.delete();
        });
        const ka = keep(new o.NCollection_Array1_double(1, N + 1));
        const ma = keep(new o.NCollection_Array1_int(1, N + 1));
        for (let i = 0; i <= N; i++) {
          ka.SetValue(i + 1, a + ((b - a) * i) / N);
          ma.SetValue(i + 1, i === 0 || i === N ? 4 : 1);
        }
        const bs = keep(new o.Geom2d_BSplineCurve(pa, ka, ma, 3, false));
        let d = 0;
        for (let i = 0; i <= 4 * N; i++) {
          const t = a + ((b - a) * i) / (4 * N);
          c3.D0(t, P);
          bs.D0(t, P2);
          d = Math.max(d, len(sub(xyz(P), torAt([P2.X(), P2.Y()]))));
        }
        const text = o.GeomToolsWrapper.Write(bs) as string;
        const at = [0.13, 0.3, 0.5, 0.71, 0.89].map((f) => a + (b - a) * f);
        pcs.push({ k, e, text, at, uv: at.map((t) => (c2.D0(t, P2), [P2.X(), P2.Y()] as UV)), dev: d });
      }
      if (!ok) continue;
      dbg?.(`f${fi}: anuloid R ${tor.R} r ${tor.r} (od B-splajnu ${dev.toExponential(2)} mm), hran ${pcs.length}`);
      plans.push({ fi, tor, pcs });
    }
    if (!plans.length) return null;

    // --- úprava textu BREP ---
    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const iC2 = lines.findIndex((l) => /^Curve2ds \d+\s*$/.test(l));
    const iC3 = lines.findIndex((l) => /^Curves \d+\s*$/.test(l));
    const iSf = lines.findIndex((l) => /^Surfaces \d+\s*$/.test(l));
    const iTr = lines.findIndex((l) => /^Triangulations \d+\s*$/.test(l));
    const iTS = lines.findIndex((l) => /^TShapes \d+\s*$/.test(l));
    if (iC2 < 0 || iC3 < iC2 || iSf < iC3 || iTr < iSf || iTS < iTr) return null;
    const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
    const nS = Number(lines[iSf].trim().split(/\s+/)[1]);
    const entries = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const eds = entries && edRecords(lines, iTS + 1);
    if (!entries || !eds || eds.length !== edges.length) {
      dbg?.(`text BREP: záznamů hran ${eds?.length ?? "?"} × hran ${edges.length}`);
      return null;
    }
    const c2Cache = new Map<number, any>();
    const c2Of = (idx: number) => {
      if (!c2Cache.has(idx)) c2Cache.set(idx, keep(o.GeomToolsWrapper.Read(entries[idx - 1] + " \n")));
      return c2Cache.get(idx);
    };
    const added2: string[] = [];
    const addedS: string[] = [];
    const tolSet = new Map<number, number>();
    const faceSurf = new Map<number, number>(); // stará plocha → nová
    for (const pl of plans) {
      // reprezentace hran se starou p-křivkou (shoda v 5 bodech) → index staré plochy
      type Hit = { pc: Plan["pcs"][number]; line: number; slot: number; surf: number };
      const hits: Hit[] = [];
      let bad = false;
      for (const pc of pl.pcs) {
        const h: Hit[] = [];
        for (const li of eds[pc.k].reps) {
          const tk = lines[li].trim().split(/\s+/);
          const surfAt = tk[0] === "2" ? 2 : tk[0] === "3" ? 3 : -1;
          if (surfAt < 0 || tk[surfAt + 1] !== "0") continue;
          for (const slot of tk[0] === "2" ? [1] : [1, 2]) {
            const idx = parseInt(tk[slot], 10);
            if (!(idx >= 1 && idx <= n2)) continue;
            const c = c2Of(idx);
            if (pc.at.every((t, j) => (c.D0(t, P2), Math.hypot(P2.X() - pc.uv[j][0], P2.Y() - pc.uv[j][1]) <= 1e-9 * (1 + Math.hypot(...pc.uv[j]))))) h.push({ pc, line: li, slot, surf: Number(tk[surfAt]) });
          }
        }
        if (h.length !== 1) bad = true;
        hits.push(...h);
      }
      const surfs = new Set(hits.map((h) => h.surf));
      if (bad || surfs.size !== 1) {
        dbg?.(`f${pl.fi}: p-křivky v záznamu nesedí`);
        continue;
      }
      const old = [...surfs][0];
      // stará plocha jen u této plochy (jeden záznam Fa) a jen u těchto hran
      const faRefs = lines.map((l, i) => (l.trim() === "Fa" ? i + 1 : -1)).filter((i) => i > iTS && Number(lines[i].trim().split(/\s+/)[2]) === old && lines[i].trim().split(/\s+/)[3] === "0");
      const otherReps = eds.some((ed, k) => !pl.pcs.some((pc) => pc.k === k) && ed.reps.some((li) => {
        const tk = lines[li].trim().split(/\s+/);
        return (tk[0] === "2" && Number(tk[2]) === old) || (tk[0] === "3" && Number(tk[3]) === old);
      }));
      if (faRefs.length !== 1 || otherReps || faceSurf.has(old)) {
        dbg?.(`f${pl.fi}: plocha sdílená – nechává se`);
        continue;
      }
      const t = pl.tor;
      const ns = nS + addedS.length + 1;
      addedS.push(["5", ...t.O, ...t.Z, ...t.X, ...t.Y, t.R, t.r].map(String).join(" "));
      faceSurf.set(old, ns);
      const fa = lines[faRefs[0]].trim().split(/\s+/);
      fa[2] = String(ns);
      lines[faRefs[0]] = fa.join(" ");
      for (const h of hits) {
        const idx = n2 + added2.length + 1;
        added2.push(h.pc.text.trimEnd());
        const tk = lines[h.line].trim().split(/\s+/);
        tk[h.slot] = tk[h.slot].replace(/^\d+/, String(idx));
        tk[tk[0] === "2" ? 2 : 3] = String(ns);
        lines[h.line] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
        tolSet.set(h.pc.k, Math.max(tolSet.get(h.pc.k) ?? 0, 2 * h.pc.dev, 1e-6));
      }
    }
    if (!addedS.length) return null;
    for (const [k, tl] of tolSet) {
      const tk = lines[eds[k].header].trim().split(/\s+/);
      if (Number(tk[0]) >= tl) continue;
      tk[0] = String(tl);
      lines[eds[k].header] = ` ${tk.join(" ")}`;
    }
    lines[iC2] = `Curve2ds ${n2 + added2.length}`;
    lines[iSf] = `Surfaces ${nS + addedS.length}`;
    let raw: any = null;
    try {
      raw = o.BRepToolsWrapper.Read([...lines.slice(0, iC3), ...added2, ...lines.slice(iC3, iTr), ...addedS, ...lines.slice(iTr)].join("\n"));
    } catch {
      raw = null;
    }
    if (!raw || raw.IsNull()) return null;
    mid = r.cast(raw) as r.AnyShape;
    // --- p-křivky a dotykové hrany zpřesnit (průmět; tečný dotyk → společné body obou ploch) ---
    const ref = refinePcurves(mid, dbg);
    if (!ref) {
      dbg?.("anuloid: zpřesnění neproběhlo");
      return null;
    }
    const out = ref.shape;
    // --- pojistka: všechny hrany anuloidů přesné, přesná kontrola, objem ---
    let worst = 0;
    let tori = 0;
    {
      const fx = keep(new o.TopExp_Explorer());
      fx.Init(out.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE);
      for (; fx.More(); fx.Next()) {
        const face = keep(o.TopoDS.Face(fx.Current()));
        const sa = keep(new o.BRepAdaptor_Surface(face, false));
        if (sa.GetType() !== ST.GeomAbs_Torus) continue;
        tori++;
        const ex = keep(new o.TopExp_Explorer());
        ex.Init(face, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
        for (; ex.More(); ex.Next()) {
          const e = keep(o.TopoDS.Edge(ex.Current()));
          if (o.BRep_Tool.Degenerated(e)) continue;
          const c3 = keep(new o.BRepAdaptor_Curve(e));
          const c2 = keep(new o.BRepAdaptor_Curve2d(e, face));
          const a = c3.FirstParameter() as number;
          const b = c3.LastParameter() as number;
          for (let i = 0; i <= 400; i++) {
            const t = a + ((b - a) * i) / 400;
            c3.D0(t, P);
            c2.D0(t, P2);
            sa.D0(P2.X(), P2.Y(), S);
            worst = Math.max(worst, P.Distance(S));
          }
        }
      }
    }
    const chk = exactCheck(out);
    const v0 = solidsVolume(shape);
    const v1 = solidsVolume(out);
    if (!(worst < EDGE_OK) || !chk.valid || !(Math.abs(v1 - v0) <= 1e-6 * Math.max(1, Math.abs(v0)))) {
      dbg?.(`anuloid: hrany ${worst.toExponential(2)} mm, kontrola ${chk.valid ? "platná" : `vadná ${chk.badFaces}`}, objem ${v0} → ${v1}`);
      out.delete();
      return null;
    }
    return { shape: out, faces: tori };
  } catch (e) {
    dbg?.(String(e));
    return null;
  } finally {
    mid?.delete();
    for (const x of trash) {
      try {
        x.delete();
      } catch (bug0) {
        noteBug(bug0, "step-tori.exactFilletTori");
        /* už uvolněno */
      }
    }
  }
}
