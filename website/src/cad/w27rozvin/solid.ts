/**
 * Vlna 27 (RZ27-06) – tvar jako skutečné těleso s tloušťkou plechu (OCCT). Koule a váza = zadaný hladký tvar (z něj se měří
 * odchylka dílků), ostatní tvary = přesně to, co vznikne stočením rozvinu. Spodek leží v z = 0, osa = Z.
 */
import { tr } from "../i18n";
import type * as R from "replicad";
import type { Vec2, Vec3 } from "../types";
import { exactCheck } from "../check";
import type { Shape } from "../ext/registry";
import { refinePcurves } from "../formats/step-pcurves";
import { d2, foldAngles, inFrame, polyLen3, v3, type Frame, type Ruling } from "./geom";
import { branchGeo, checkTrans, elbowGeo, offsetLine, offsets, roundProfile, transitionStrip, transOf } from "./shapes";
import type { Clean } from "./spec";

type Rep = typeof R;
/* eslint-disable @typescript-eslint/no-explicit-any -- OCCT vazby nemají typy pro přetížené konstruktory */
const pt = (p: Vec2): Vec3 => [p[0], 0, p[1]];

/** rotační těleso z vnějšího a vnitřního profilu (r, z) */
function revolved(r: Rep, outer: Vec2[], inner: Vec2[], smooth: boolean, R0?: { ro: number; ri: number; zc: number }): Shape {
  const curve = (p: Vec2[], rad?: number): R.Edge[] => {
    if (!smooth) return p.slice(1).map((q, i) => r.makeLine(pt(p[i]), pt(q)));
    if (rad) {
      const a = p[0];
      const b = p[p.length - 1];
      const f = (Math.atan2(a[1] - R0!.zc, a[0]) + Math.atan2(b[1] - R0!.zc, b[0])) / 2;
      return [r.makeThreePointArc(pt(a), pt([rad * Math.cos(f), R0!.zc + rad * Math.sin(f)]), pt(b))];
    }
    const st = Math.max(1, Math.floor(p.length / 160));
    return [r.makeBSplineApproximation(p.filter((_, i) => i % st === 0 || i === p.length - 1).map(pt), { tolerance: 1e-3, degMax: 5, degMin: 3 })];
  };
  const eo = curve(outer, R0?.ro);
  const ei = curve(inner, R0?.ri);
  const edges = [...eo];
  const join = (p: Vec2, q: Vec2) => d2(p, q) > 1e-7 && edges.push(r.makeLine(pt(p), pt(q)));
  join(outer[outer.length - 1], inner[inner.length - 1]);
  edges.push(...ei.reverse());
  join(inner[0], outer[0]);
  return r.revolution(r.makeFace(r.assembleWire(edges)), [0, 0, 0], [0, 0, 1]) as Shape;
}

/** kružnice proložená body v rovině (střed, poloměr, největší zbytek) */
export function circleFit(p: Vec2[]): { c: Vec2; r: number; res: number } {
  let [sx, sy, sxx, syy, sxy, sxz, syz, sz] = [0, 0, 0, 0, 0, 0, 0, 0];
  const n = p.length;
  const m: Vec2 = [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n];
  for (const q of p) {
    const x = q[0] - m[0];
    const y = q[1] - m[1];
    const z = x * x + y * y;
    sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; sz += z;
  }
  void sx;
  void sy;
  const det = sxx * syy - sxy * sxy;
  const cx = (sxz * syy - syz * sxy) / det / 2;
  const cy = (syz * sxx - sxz * sxy) / det / 2;
  const rr = Math.sqrt(sz / n + cx * cx + cy * cy);
  const c: Vec2 = [m[0] + cx, m[1] + cy];
  return { c, r: rr, res: Math.max(...p.map((q) => Math.abs(d2(q, c) - rr))) };
}

/** hranice úseků pásu: rovné plochy zvlášť, hladký ohyb po nejvýš `step` */
function patches(st: Ruling[], step: number): number[] {
  const f = foldAngles(st);
  const total = polyLen3(st.map((x) => x.a)) + polyLen3(st.map((x) => x.b));
  const wide = (i: number) => v3.dist(st[i].a, st[i + 1].a) + v3.dist(st[i].b, st[i + 1].b) > 0.02 * total;
  const out = [0];
  for (let i = 0; i < st.length - 1; ) {
    if (wide(i)) {
      out.push(++i);
      continue;
    }
    let e = i;
    let sum = 0;
    while (e < st.length - 1 && !wide(e)) sum += Math.abs(f[e++]);
    const m = Math.max(1, Math.ceil(sum / step - 1e-6));
    let acc = 0;
    let j = 1;
    for (let k = i + 1; k < e; k++) {
      acc += Math.abs(f[k]);
      if (j < m && acc >= (sum * j) / m && k > out[out.length - 1]) {
        out.push(k);
        j++;
      }
    }
    out.push(e);
    i = e;
  }
  return [...new Set(out)];
}

/** plášť z přímek jako plochy OCCT + hrany na obou koncích */
function skin(r: Rep, st: Ruling[], idx: number[]): { faces: R.Face[]; a: R.Edge[]; b: R.Edge[] } {
  const oc = r.getOC() as any;
  const faces: R.Face[] = [];
  const ea: R.Edge[] = [];
  const eb: R.Edge[] = [];
  const edge = (p: Vec3[]): R.Edge | null => {
    const q = p.filter((x, i) => !i || v3.dist(x, p[i - 1]) > 1e-9);
    if (q.length < 2 || polyLen3(q) < 1e-6) return null;
    const l = v3.dist(q[0], q[q.length - 1]);
    const dir = v3.mul(v3.sub(q[q.length - 1], q[0]), 1 / l);
    const bow = Math.max(...q.map((x) => v3.len(v3.cross(v3.sub(x, q[0]), dir))));
    if (bow < 1e-6) return r.makeLine(q[0], q[q.length - 1]);
    // společný kruhový oblouk?
    const mid = q[q.length >> 1];
    const arc = r.makeThreePointArc(q[0], mid, q[q.length - 1]);
    const ax = v3.sub(mid, q[0]);
    const bx = v3.sub(q[q.length - 1], q[0]);
    const n = v3.cross(ax, bx);
    const n2 = v3.dot(n, n);
    const ctr = v3.add(q[0], v3.mul(v3.add(v3.mul(v3.cross(n, ax), v3.dot(bx, bx)), v3.mul(v3.cross(bx, n), v3.dot(ax, ax))), 1 / (2 * n2)));
    const rad = v3.dist(ctr, q[0]);
    if (q.every((x) => Math.abs(v3.dist(x, ctr) - rad) < 2e-4)) return arc;
    const k = Math.max(1, Math.floor(q.length / 24));
    return r.makeBSplineApproximation(q.filter((_, i) => i % k === 0 || i === q.length - 1), { tolerance: 1e-4, degMax: 5, degMin: 3 });
  };
  for (let s = 0; s + 1 < idx.length; s++) {
    const run = st.slice(idx[s], idx[s + 1] + 1);
    const A = run.map((x) => x.a);
    const B = run.map((x) => x.b);
    const a = edge(A);
    const b = edge(B);
    if (a) ea.push(a);
    if (b) eb.push(b);
    if (!a && !b) continue;
    const [a0, a1, b0, b1] = [A[0], A[A.length - 1], B[0], B[B.length - 1]];
    const flat = (e: R.Edge | null) => !e || e.geomType === "LINE";
    if (flat(a) && flat(b)) {
      const nn = v3.unit(v3.cross(v3.sub(a ? a1 : b1, a0), v3.sub(b0, a0)));
      if (!a) faces.push(r.makePolygon([a0, b1, b0]));
      else if (!b) faces.push(r.makePolygon([a0, a1, b0]));
      else if (Math.abs(v3.dot(nn, v3.sub(b1, a0))) < 1e-6) faces.push(r.makePolygon([a0, a1, b1, b0]));
      else faces.push(r.makePolygon([a0, a1, b0]), r.makePolygon([a1, b1, b0]));
      continue;
    }
    const mk = new oc.BRepOffsetAPI_ThruSections(false, true, 1e-6);
    try {
      mk.CheckCompatibility(false);
      if (a) mk.AddWire(r.assembleWire([a]).wrapped);
      else mk.AddVertex(r.makeVertex(a0).wrapped);
      if (b) mk.AddWire(r.assembleWire([b]).wrapped);
      else mk.AddVertex(r.makeVertex(b0).wrapped);
      mk.Build(new oc.Message_ProgressRange());
      faces.push(...(r.cast(mk.Shape()) as Shape).faces);
    } finally {
      mk.delete();
    }
  }
  return { faces, a: ea, b: eb };
}

/** dutý přechod: vnější a vnitřní plášť + mezikruží na koncích */
function hollow(r: Rep, so: Ruling[], si: Ruling[]): Shape {
  // úseky podle ohybu; oblouky a vrcholy snesou 45°, obecné křivky drobněji
  const mk = (s: Ruling[]) => skin(r, s, patches(s, Math.PI / 8));
  const O = mk(so);
  const I = mk(si);
  // otvor ve víku jde opačným směrem než obrys
  const rev = (w: R.Wire) => new r.Wire(r.downcast((w.wrapped as any).Reversed()));
  const caps: R.Face[] = [r.makeFace(r.assembleWire(O.a), [rev(r.assembleWire(I.a))])];
  if (O.b.length) {
    if (I.b.length) caps.push(r.makeFace(r.assembleWire(O.b), [rev(r.assembleWire(I.b))]));
    else caps.push(r.makeFace(r.assembleWire(O.b)));
  }
  return sew(r, [...O.faces, ...I.faces, ...caps]);
}

/** sešije plochy do uzavřeného tělesa; volná hrana = chyba, ne tichý děravý model */
function sew(r: Rep, faces: R.Face[]): Shape {
  const oc = r.getOC() as any;
  const s = new oc.BRepBuilderAPI_Sewing(2e-3, true, true, true, false);
  const fix = new oc.ShapeFix_Solid();
  try {
    for (const f of faces) s.Add(f.wrapped);
    s.Perform(new oc.Message_ProgressRange());
    if (Number(s.NbFreeEdges()) > 0) throw new Error(tr("Těleso tohoto tvaru se nepodařilo vytvořit – zkontrolujte rozměry."));
    return r.cast(fix.SolidFromShell(r.downcast(s.SewedShape()))) as Shape;
  } finally {
    s.delete();
    fix.delete();
  }
}

const loft = (r: Rep, a: { c: Vec2; r: number }, b: { c: Vec2; r: number }, fa: Frame, fb: Frame): Shape => {
  const wire = (f: Frame, q: { c: Vec2; r: number }) => r.assembleWire([r.makeCircle(q.r, inFrame(f, q.c), v3.cross(f.x, f.y))]);
  return r.loft([wire(fa, a), wire(fb, b)], { ruled: true }) as Shape;
};

/** kvádr zabírající poloprostor za rovinou (bod `o`, normála `n`) */
function half(r: Rep, o: Vec3, n: Vec3, size: number): Shape {
  const pl = new r.Plane(o, Math.abs(n[0]) < 0.9 ? v3.unit(v3.cross(n, [1, 0, 0])) : v3.unit(v3.cross(n, [0, 1, 0])), n);
  return r.drawRectangle(2 * size, 2 * size).sketchOnPlane(pl).extrude(size) as Shape;
}

export async function buildSolid(c: Clean): Promise<Shape> {
  const r = await import("replicad");
  const o = offsets(c);
  const p = c.p;
  const cut = (a: Shape, b: Shape) => a.cut(b) as Shape;
  const fuse = (a: Shape, b: Shape) => a.fuse(b) as Shape;
  let out: Shape;
  switch (c.shape) {
    case "valec": {
      const [ro, ri] = [p.d / 2 + o.outer, p.d / 2 + o.inner];
      const [t0, t1] = [Math.tan((p.cut2 * Math.PI) / 180), Math.tan((p.cut * Math.PI) / 180)];
      const [z0, z1] = [-ro * Math.abs(t0) - (t0 ? 1 : 0), p.h + ro * Math.abs(t1) + (t1 ? 1 : 0)];
      out = cut(r.makeCylinder(ro, z1 - z0, [0, 0, z0], [0, 0, 1]), r.makeCylinder(ri, z1 - z0 + 2, [0, 0, z0 - 1], [0, 0, 1]));
      const S = 4 * (ro + z1 - z0);
      if (t1) out = cut(out, half(r, [0, 0, p.h], v3.unit([-t1, 0, 1]), S));
      if (t0) out = cut(out, half(r, [0, 0, 0], v3.unit([t0, 0, -1]), S));
      break;
    }
    case "kuzel":
    case "trychtyr": {
      const ref: Vec2[] = c.shape === "kuzel" ? [[p.d1 / 2, 0], [p.d2 / 2, p.h]] : [[p.d2 / 2, 0], [p.d2 / 2, p.h2], [p.d1 / 2, p.h2 + p.h]];
      out = revolved(r, offsetLine(ref, o.outer), offsetLine(ref, o.inner), false);
      break;
    }
    case "koule":
    case "vaza": {
      const ref = roundProfile(c);
      const zc = c.shape === "koule" ? Math.sqrt(Math.max(0, (p.d / 2) ** 2 - (p.c1 / 2) ** 2)) : 0;
      out = revolved(r, offsetLine(ref.pts, o.outer), offsetLine(ref.pts, o.inner), ref.smooth, ref.r ? { ro: ref.r + o.outer, ri: ref.r + o.inner, zc } : undefined);
      break;
    }
    case "vystredny":
    case "ctverec":
    case "prechod":
    case "kalhoty": {
      const T = transOf(c);
      checkTrans(T);
      const at = (d: number) => transitionStrip(T, c, d, 0).strip;
      const [so, si] = [at(p.t), at(0)];
      const ends = (s: Ruling[]) => {
        const uv = (f: Frame, k: "a" | "b") => dedupe(s.map((x): Vec2 => [v3.dot(v3.sub(x[k], f.o), f.x), v3.dot(v3.sub(x[k], f.o), f.y)]));
        return { a: circleFit(uv(T.fa, "a")), b: T.B.length > 1 ? circleFit(uv(T.fb, "b")) : null };
      };
      const round2 = c.shape === "vystredny" || c.shape === "kalhoty";
      const [eo, ei] = round2 ? [ends(so), ends(si)] : [null, null];
      const good = !!eo?.b && !!ei?.b && Math.max(eo.a.res, eo.b.res, ei.a.res, ei.b.res) < 0.02;
      if (c.shape !== "kalhoty") {
        out = good ? cut(loft(r, eo!.a, eo!.b!, T.fa, T.fb), loft(r, ei!.a, ei!.b!, T.fa, T.fb)) : hollow(r, so, si);
        break;
      }
      // kalhoty: každá noha jen na své straně roviny souměrnosti, druhá je otočená o 180°
      const S = 4 * (p.a + p.h + p.d1);
      const legs = (q: { a: { c: Vec2; r: number }; b: { c: Vec2; r: number } | null }) => {
        const one = cut(loft(r, q.a, q.b!, T.fa, T.fb), half(r, [0, 0, 0], [-1, 0, 0], S));
        return fuse(one, one.clone().rotate(180, [0, 0, 0], [0, 0, 1]) as Shape);
      };
      out = cut(legs(eo!), legs(ei!));
      break;
    }
    case "koleno": {
      const { g, at } = elbowGeo(c);
      const [ro, ri] = [p.d / 2 + o.outer, p.d / 2 + o.inner];
      const L = (p.rs + ro) * Math.tan(g) + 1;
      const S = 6 * (p.rs + ro + p.h2 + L);
      const segs: Shape[] = [];
      for (let i = 0; i < p.seg; i++) {
        const f = at(i);
        const o0 = f([0, 0, 0]);
        const dir = v3.sub(f([0, 0, 1]), o0);
        const z0 = i === 0 ? -p.h2 : -L;
        const z1 = i === p.seg - 1 ? p.h2 : L;
        let s = cut(r.makeCylinder(ro, z1 - z0, f([0, 0, z0]), dir), r.makeCylinder(ri, z1 - z0 + 2, f([0, 0, z0 - 1]), dir));
        // roviny řezů procházejí středem ohybu (rs, 0, 0)
        const nrm = (sg: number) => v3.sub(f([p.rs + Math.sin(g), 0, sg * Math.cos(g)]), f([p.rs, 0, 0]));
        if (i < p.seg - 1) s = cut(s, half(r, f([p.rs, 0, 0]), nrm(1), S));
        if (i) s = cut(s, half(r, f([p.rs, 0, 0]), nrm(-1), S));
        segs.push(s);
      }
      out = segs.reduce(fuse);
      break;
    }
    case "odbocka": {
      const [Ro, Ri, bo, bi] = [p.d1 / 2 + o.outer, p.d1 / 2 + o.inner, p.d2 / 2 + o.outer, p.d2 / 2 + o.inner];
      const G = branchGeo(c, Ro, bo);
      const o0 = G.xf([0, 0, 0]);
      const dir = v3.sub(G.xf([0, 0, 1]), o0);
      const X = (rad: number, e: number) => r.makeCylinder(rad, p.l + 2 * e, [-p.l / 2 - e, 0, 0], [1, 0, 0]) as Shape;
      const solid = fuse(X(Ro, 0), r.makeCylinder(bo, p.h, o0, dir) as Shape);
      out = cut(cut(solid, X(Ri, 1)), r.makeCylinder(bi, p.h + 1, o0, dir) as Shape);
      break;
    }
  }
  const v = r.measureVolume(out);
  if (!Number.isFinite(v) || Math.abs(v) < 1e-9) throw new Error(tr("Těleso tohoto tvaru se nepodařilo vytvořit – zkontrolujte rozměry."));
  if (v < 0) out = r.cast((out.wrapped as any).Reversed()) as Shape;
  // průnik dvou nohou: křivka na ploše se od hrany odchyluje víc, než hrana dovoluje – přísná kontrola (i zpětné načtení
  // STEP) těleso odmítne. Zpřesnění se vezme jen tehdy, když vadu opravdu odstraní.
  if (c.shape === "kalhoty" && !exactCheck(out).valid) {
    const fine = refinePcurves(out)?.shape as Shape | undefined;
    if (fine && exactCheck(fine).valid) out = fine;
  }
  return out;
}
const dedupe = (p: Vec2[]) => {
  const q = p.filter((x, i) => !i || d2(x, p[i - 1]) > 1e-9);
  return q.length > 1 && d2(q[0], q[q.length - 1]) < 1e-9 ? q.slice(0, -1) : q;
};
