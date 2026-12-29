/** TR28 – těleso trubky: rovné kusy přesné válce / hranoly, ohyby přesná rotace průřezu, konce řezané nebo tvarované. */
import * as r from "replicad";
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { Shape } from "../ext/registry";
import type { Seg } from "../sketch";
import type { Vec3 } from "../types";
import { cutRange, dirAt, endUse, formedWall, type Wall } from "./ends";
import { endFrame } from "./end-frame";
import { at3, frameAt, segFrames, type Frame, type TubePath } from "./path";
import type { TubeSpec } from "./spec";

type S = r.Solid;
const face = (f: Frame, segs: Seg[], round: number): r.Face =>
  r.makeFace(r.assembleWire(round > 0 ? [r.makeCircle(round, f.p, f.d)] : segs.map((s) => (s.kind === "line" ? r.makeLine(at3(f, ...s.a), at3(f, ...s.b)) : r.makeThreePointArc(at3(f, ...s.a), at3(f, ...s.m), at3(f, ...s.b))))));
const push = (fc: r.Face, d: Vec3, l: number) => r.basicFaceExtrusion(fc, new r.Vector([d[0] * l, d[1] * l, d[2] * l] as Vec3)) as unknown as S;

/** Tělesa tvaru (trubka musí být vždy jedno). */
const lumps = (s: S): S[] => [...r.iterTopo(s.wrapped, "solid")].map((x) => r.cast(x) as unknown as S);
const whole = (s: S) => {
  const l = lumps(s);
  return l.length === 1 && r.measureVolume(l[0]) > 0;
};
/** Trubka podél dráhy: každý kus je dutý sám a kusy se spojí. Odečíst dutinu až z celku jde jen záložně – u některých úhlů
 *  ohybu se díl v místě ohybu rozpadl na dvě tělesa. */
function tubeBody(path: TubePath, frames: Frame[], sec: TubeSpec["sec"]): S {
  const round = sec.kind === "round";
  const rod = (i: number, segs: Seg[], R: number): S => {
    const s = path.segs[i];
    const fc = face(frames[i], segs, R);
    return s.kind === "line" ? push(fc, s.dir, s.len) : (r.revolution(fc, s.center, s.axis, (s.angle * 180) / Math.PI) as unknown as S);
  };
  const sum = (l: S[]) => l.slice(1).reduce((a, x) => a.fuse(x) as S, l[0]);
  const all = (segs: Seg[], R: number) => path.segs.map((_, i) => rod(i, segs, R));
  const outer = () => all(sec.outer, round ? sec.w / 2 : 0);
  const inner = sec.inner.map((g) => () => all(g, round ? sec.w / 2 - sec.t : 0));
  const pieces = sum(inner.reduce((l, g) => { const c = g(); return l.map((x, i) => x.cut(c[i]) as S); }, outer()));
  if (whole(pieces)) return pieces;
  const body = inner.reduce((x, g) => x.cut(sum(g())) as S, sum(outer()));
  if (whole(body)) return body;
  throw new Error(tr("Trubku se nepodařilo spojit do jednoho tělesa – posuňte některý bod dráhy nebo změňte poloměr ohybu."));
}
/** dráha s prodlouženým / zkráceným krajním rovným kusem */
function stretch(path: TubePath, a: number, b: number): TubePath {
  const segs = path.segs.slice();
  const first = segs[0];
  if (a && first.kind === "line") segs[0] = { ...first, from: first.from.map((x, k) => x - first.dir[k] * a) as Vec3, len: first.len + a };
  const last = segs[segs.length - 1];
  if (b && last.kind === "line") segs[segs.length - 1] = { ...last, len: last.len + b };
  return { ...path, segs };
}
/** nástroj řezu: vše za řeznou plochou (rovina, nebo válec hlavní trubky a za ním poloprostor) */
function cutter(spec: TubeSpec, side: "a" | "b", f: Frame): S {
  const e = spec.ends[side];
  const { max, min } = cutRange(spec, side);
  const [px, py] = dirAt(e.rot);
  const p: Vec3 = [0, 1, 2].map((k) => f.u[k] * px + f.v[k] * py) as Vec3;
  const q: Vec3 = [0, 1, 2].map((k) => -f.u[k] * py + f.v[k] * px) as Vec3;
  const at = (a: number, b: number, s: number): Vec3 => [0, 1, 2].map((k) => f.p[k] + p[k] * a + q[k] * b + f.d[k] * s) as Vec3;
  const big = 2 * (spec.sec.w + spec.sec.h) + 2 * (max - min) + (e.kind === "cope" ? 2 * e.d : 0);
  const poly = (pts: Vec3[], arc?: Vec3) => r.makeFace(r.assembleWire(pts.map((a, i) => (i === 0 && arc ? r.makeThreePointArc(a, arc, pts[1]) : r.makeLine(a, pts[(i + 1) % pts.length])))));
  if (e.kind === "miter") {
    const t = Math.tan((e.ang * Math.PI) / 180);
    // profil v rovině (p, ven), vytažený kolmo na ni
    return push(poly([at(-big, -big, -big * t), at(big, -big, big * t), at(big, -big, big * t + big), at(-big, -big, big * t + big)]), q, 2 * big);
  }
  const A = (e.ax * Math.PI) / 180;
  const R = e.d / 2 + e.gap;
  // w = kolmo na hlavní osu i na q, míří ven z trubky; m = hlavní osa
  const w: Vec3 = [0, 1, 2].map((k) => -Math.cos(A) * p[k] + Math.sin(A) * f.d[k]) as Vec3;
  const m: Vec3 = [0, 1, 2].map((k) => Math.sin(A) * p[k] + Math.cos(A) * f.d[k]) as Vec3;
  const Q = (b: number, h: number): Vec3 => [0, 1, 2].map((k) => f.p[k] + q[k] * (e.off + b) + w[k] * h - m[k] * 2 * big) as Vec3;
  return push(poly([Q(-R, 0), Q(R, 0), Q(big, 0), Q(big, big), Q(-big, big), Q(-big, 0)], Q(0, -R)), m, 4 * big);
}
/** rotační stěna tvarovaného konce */
function formed(f: Frame, outer: Wall, inner: Wall): S {
  const at = (s: number, rad: number) => at3(f, 0, rad, s);
  const run = (w: Wall) => w.slice(1).map((b, i) => (b.mid ? r.makeThreePointArc(at(w[i].s, w[i].r), at(...b.mid), at(b.s, b.r)) : r.makeLine(at(w[i].s, w[i].r), at(b.s, b.r))));
  const [o1, i1] = [outer[outer.length - 1], inner[inner.length - 1]];
  const wire = r.assembleWire([...run(outer), r.makeLine(at(o1.s, o1.r), at(i1.s, i1.r)), ...run(inner).reverse(), r.makeLine(at(inner[0].s, inner[0].r), at(outer[0].s, outer[0].r))]);
  return r.revolution(r.makeFace(wire), f.p, f.d, 360) as unknown as S;
}
/** kruh → plochý konec: přechod přímkovými plochami, čtyři odpovídající si části obrysu */
function pressed(f: Frame, D: number, T: number, W: number, from: number, to: number): S {
  const h = T / 2;
  const x = Math.max(1e-3, (W - T) / 2);
  const circle = (R: number, s: number) => {
    const a = Math.PI / 4;
    const P = (k: number) => at3(f, R * Math.cos(k), R * Math.sin(k), s);
    return r.assembleWire([1, 3, 5, 7].map((k) => r.makeThreePointArc(P(k * a), P((k + 1) * a), P((k + 2) * a))));
  };
  const flat = (s: number) => {
    const P = (a: number, b: number) => at3(f, a, b, s);
    return r.assembleWire([r.makeLine(P(x, h), P(-x, h)), r.makeThreePointArc(P(-x, h), P(-x - h, 0), P(-x, -h)), r.makeLine(P(-x, -h), P(x, -h)), r.makeThreePointArc(P(x, -h), P(x + h, 0), P(x, h))]);
  };
  const cone = r.loft([circle(D / 2, from), flat(to)], { ruled: true }) as unknown as S;
  return cone.fuse(r.loft([flat(to), flat(0)], { ruled: true }) as unknown as S) as S;
}

export function tubeSolid(spec: TubeSpec): Shape {
  const { sec, path, roll } = spec;
  const over = { a: 0, b: 0 };
  for (const s of ["a", "b"] as const) {
    const e = spec.ends[s];
    const seg = path.segs[s === "a" ? 0 : path.segs.length - 1];
    if (e.kind === "flat") continue;
    if (seg.kind !== "line") throw new Error(tr("Úprava konce potřebuje rovný konec trubky – prodlužte krajní bod dráhy."));
    const use = endUse(spec, s);
    const room = path.segs.length === 1 ? seg.len / 2 : seg.len;
    if (use > room - 1e-6 && e.kind !== "miter" && e.kind !== "cope") throw new Error(tr("Úprava konce zabere {0} mm, ale rovný kus má jen {1} mm – prodlužte ho.", fmt(use), fmt(room)));
    over[s] = e.kind === "miter" || e.kind === "cope" ? cutRange(spec, s).max + 0.05 * (sec.w + sec.h) : -use;
  }
  const p2 = stretch(path, over.a, over.b);
  const frames = segFrames(p2, roll);
  const round = sec.kind === "round";
  let body = tubeBody(p2, frames, sec);
  for (const s of ["a", "b"] as const) {
    const e = spec.ends[s];
    const f = endFrame(path, roll, s);
    if (e.kind === "miter" || e.kind === "cope") body = body.cut(cutter(spec, s, f)) as S;
    else if (e.kind === "cap") body = body.fuse(push(face({ ...f, p: at3(f, 0, 0, -e.t) }, sec.outer, round ? sec.w / 2 : 0), f.d, e.t)) as S;
    else if (e.kind === "press") {
      // zploštění drží obvod střední čáry stěny: π(D − s) = 2(W − T) + π(T − s)
      const W = e.t + (Math.PI * (sec.w - e.t)) / 2;
      const g: Frame = { ...f, u: at3({ ...f, p: [0, 0, 0] }, Math.cos((e.rot * Math.PI) / 180), Math.sin((e.rot * Math.PI) / 180)), v: at3({ ...f, p: [0, 0, 0] }, -Math.sin((e.rot * Math.PI) / 180), Math.cos((e.rot * Math.PI) / 180)) };
      let bit = pressed(g, sec.w, e.t, W, -e.len - e.tr, -e.len);
      if (e.t > 2 * sec.t + 1e-6) bit = bit.cut(pressed(g, sec.w - 2 * sec.t, e.t - 2 * sec.t, W - 2 * sec.t, -e.len - e.tr, -e.len)) as S;
      else {
        // stěny na sobě: dutina se zužuje až k začátku plochého kusu
        const thin = Math.max(0.02, sec.t / 100);
        const cone = pressed(g, sec.w - 2 * sec.t, thin, W - 2 * sec.t, -e.len - e.tr, -e.len);
        const stop = push(face({ ...f, p: at3(f, 0, 0, -e.len) }, [], 2 * sec.w), f.d, 2 * e.len);
        bit = bit.cut(cone.cut(stop) as S) as S;
      }
      body = body.fuse(bit) as S;
    } else if (e.kind !== "flat") {
      const w = formedWall(e, sec.w / 2, sec.t)!;
      body = body.fuse(formed(f, w.outer, w.inner)) as S;
    }
  }
  for (const h of spec.holes) {
    const f = frameAt(path, h.at, roll);
    const [x, y] = dirAt(h.phi);
    const d: Vec3 = at3({ ...f, p: [0, 0, 0] }, x, y);
    const l = sec.w / 2 + h.d;
    body = body.cut(push(r.makeFace(r.assembleWire([r.makeCircle(h.d / 2, h.through ? (f.p.map((c, k) => c - d[k] * l) as Vec3) : f.p, d)])), d, h.through ? 2 * l : l)) as S;
  }
  if (!whole(body)) throw new Error(tr("Trubka by se rozpadla na víc kusů – upravte konec nebo díru."));
  return body as Shape;
}
