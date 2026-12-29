/**
 * Ohyb podle čáry – otvory, zářezy a obrys v ohýbaném pruhu (W27-P1-1).
 *
 * Pruh 0…BA podél čáry se při ohýbání nahrazuje válcovým obloukem. Dřív vznikl vždy plný přes celou šířku plechu, takže díra
 * vyvrtaná před ohybem v modelu i ve STEPu zmizela (rozvin ji přitom měl). Tady se určí, co v pruhu proti plnému plechu chybí,
 * a totéž se vyřízne z oblouku: poloha podél pruhu → úhel (neutrální vlákno, stejně jako rozvin), stěny radiální.
 * Co takhle ohnout nejde (slepá díra, zahloubení, šikmá díra, materiál mimo tloušťku plechu), ohyb ZASTAVÍ chybou.
 */
import * as r from "replicad";
import { tr } from "../i18n";
import { interpolateCurve } from "../spline-occ";
import { cylinderFace } from "../surf-geom";
import type { Vec3 } from "../types";
import { thruSections } from "../feat/sweep-loft";
import { sewSolid } from "./gears-shell";
import type { Shape } from "./registry";
import { facesOn } from "./sheetmetal-flat-kernel";
import { noteBug } from "../w28hlaseni/quiet";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dist = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));
const vt = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
const volOf = (s: Shape) => {
  try {
    return Math.abs(r.measureVolume(s));
  } catch (bug0) {
    noteBug(bug0, "sheetmetal-bend-cut.volOf");
    return 0;
  }
};

/** Ohýbaný pruh: `o` = bod čáry ohybu na vnitřní ploše, `u` podél čáry, `w` k ohýbané straně, `n` dovnitř ohybu. */
export type BendStrip = { o: Vec3; u: Vec3; w: Vec3; n: Vec3; ba: number; R: number; t: number; angle: number };

/** rozsah tělesa ve směru `u` od bodu `o` (přesně i u zakřivených hran) */
export function extentAlong(s: Shape, o: Vec3, u: Vec3): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of s.edges) {
    const at = (t: number) => dot(sub(vt(e.pointAt(t)), o), u);
    const n = e.geomType === "LINE" ? 1 : 32;
    const v = Array.from({ length: n + 1 }, (_, i) => at(i / n));
    lo = Math.min(lo, ...v);
    hi = Math.max(hi, ...v);
    if (n === 1) continue;
    // vrchol oblouku mezi vzorky: zpřesnění dělením intervalu
    for (const sg of [1, -1]) {
      const best = v.reduce((k, x, i) => (sg * x > sg * v[k] ? i : k), 0);
      let [a, b] = [Math.max(0, best - 1) / n, Math.min(n, best + 1) / n];
      for (let k = 0; k < 60; k++) {
        const [p, q] = [a + (b - a) / 3, b - (b - a) / 3];
        if (sg * at(p) > sg * at(q)) b = q;
        else a = p;
      }
      const x = at((a + b) / 2);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  }
  return [lo, hi];
}

const stop = (why: string): never => {
  throw new Error(tr("Ohyb zastaven – {0}", why));
};

/** Oblouk ohybu (`arc`, plný) bez toho, co v pruhu plechu (`strip`, rozsah `s0`…`s1` podél čáry) chybí. */
export function cutBend(arc: Shape, strip: Shape, f: BendStrip, s0: number, s1: number): Shape {
  const { o, u, w, n, ba, R, t } = f;
  // rovina s osami u a n×u; podle orientace leží pruh (směr w) na její kladné, nebo záporné straně
  const side = dot([n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], w) > 0 ? 1 : -1;
  const full = (r.drawRectangle(s1 - s0, ba).translate((s0 + s1) / 2, (side * ba) / 2).sketchOnPlane(new r.Plane(sub(o, mul(n, t)), u, n)) as unknown as { extrude(d: number): Shape }).extrude(t);
  const vf = (s1 - s0) * ba * t;
  const tol = Math.max(1e-3, 1e-6 * vf);
  const vs = volOf(strip);
  const missing = full.clone().cut(strip.clone()) as Shape;
  const vm = volOf(missing);
  // co je v pruhu navíc (stojící příruba, nálitek), by oblouk potichu zahodil
  if (vs - (vf - vm) > 10 * tol) stop(tr("v ohýbaném pruhu je materiál mimo tloušťku plechu (příruba, prolis, nálitek). Posuňte čáru ohybu, nebo ten prvek přidejte až po ohybu."));
  if (vm <= tol) return arc;

  const ar = (f.angle * Math.PI) / 180;
  const C = add(o, mul(n, R));
  const P = (rad: number, s: number, x: number): Vec3 => {
    const th = (x / ba) * ar;
    return add(add(C, mul(u, s)), add(mul(w, rad * Math.sin(th)), mul(n, -rad * Math.cos(th))));
  };
  const rIn = R - Math.min(0.5, R / 2);
  const rOut = R + t + 0.5;
  const depth = (p: Vec3) => dot(sub(p, o), n);
  let out = arc;
  let want = volOf(arc);
  for (const s of missing.solids as unknown as Shape[]) {
    const v = volOf(s);
    if (v <= tol / 10) continue;
    const top = facesOn(s, depth);
    const bot = facesOn(s, (p) => depth(p) + t);
    const area = (fs: r.Face[]) => fs.reduce((q, x) => q + r.measureArea(x), 0);
    const [at, ab] = [area(top), area(bot)];
    if (Math.abs(at * t - v) > 1e-3 * v + tol || Math.abs(ab * t - v) > 1e-3 * v + tol) stop(tr("otvor v ohýbaném pruhu nejde kolmo skrz celý plech (slepá díra, zahloubení, šikmá díra, sražení nebo zaoblení hrany). Posuňte čáru ohybu nebo otvor, nebo ho udělejte až po ohybu."));
    for (const face of top) {
      let tool: Shape;
      try {
        tool = bentTool(face, o, u, w, C, P, rIn, rOut);
      } catch {
        tool = null as never;
      }
      const a = r.measureArea(face);
      const wantTool = (a * (ar / ba) * (rOut * rOut - rIn * rIn)) / 2;
      if (!tool || Math.abs(volOf(tool) - wantTool) > 1e-3 * wantTool + 1e-3) stop(tr("otvor nebo zářez v ohýbaném pruhu se nepodařilo ohnout. Posuňte čáru ohybu nebo otvor, nebo ho udělejte až po ohybu."));
      out = out.cut(tool) as Shape;
      want -= (a * (ar / ba) * ((R + t) ** 2 - R * R)) / 2;
    }
  }
  // pojistka: oblouk musí ztratit přesně to, co chybí v pruhu
  if (Math.abs(volOf(out) - want) > 1e-3 * vm + 0.01) stop(tr("otvor nebo zářez v ohýbaném pruhu se nepodařilo ohnout. Posuňte čáru ohybu nebo otvor, nebo ho udělejte až po ohybu."));
  return out;
}

/** Nástroj z rovné plochy pruhu: táž plocha navinutá na dva válce (rIn, rOut) a mezi nimi radiální stěny. */
function bentTool(face: r.Face, o: Vec3, u: Vec3, w: Vec3, C: Vec3, P: (rad: number, s: number, x: number) => Vec3, rIn: number, rOut: number): Shape {
  if (face.clone().innerWires().length) throw new Error("ostrov");
  const loc = (p: Vec3): [number, number] => [dot(sub(p, o), u), dot(sub(p, o), w)];
  const [inner, outer]: [r.Edge[], r.Edge[]] = [[], []];
  const walls: r.Face[] = [];
  for (const e of face.edges) {
    const closed = dist(vt(e.pointAt(0)), vt(e.pointAt(1))) < 1e-7;
    for (const [a, b] of closed ? [[0, 0.5], [0.5, 1]] : [[0, 1]]) {
      const at = (rad: number, k: number) => P(rad, ...loc(vt(e.pointAt(a + (b - a) * k))));
      const [A, B] = [loc(vt(e.pointAt(a))), loc(vt(e.pointAt(b)))];
      const line = e.geomType === "LINE";
      const mk = (rad: number): r.Edge => {
        if (line && Math.abs(A[1] - B[1]) < 1e-7) return r.makeLine(at(rad, 0), at(rad, 1));
        if (line && Math.abs(A[0] - B[0]) < 1e-7) return r.makeThreePointArc(at(rad, 0), at(rad, 0.5), at(rad, 1));
        const N = Math.max(24, Math.min(200, Math.ceil(e.length / 0.1)));
        const k = Array.from({ length: N + 1 }, (_, i) => i / N);
        // stejné parametry na obou válcích → přímky mezi nimi jsou radiální
        return interpolateCurve(k.map((x) => at(rad, x)), { params: k }).edge;
      };
      const [ei, eo] = [mk(rIn), mk(rOut)];
      inner.push(ei);
      outer.push(eo);
      if (line && (Math.abs(A[1] - B[1]) < 1e-7 || Math.abs(A[0] - B[0]) < 1e-7)) {
        // hrana podél čáry ohybu nebo kolmo na ni → rovinná stěna
        walls.push(r.makeFace(r.assembleWire([ei, r.makeLine(at(rIn, 1), at(rOut, 1)), eo, r.makeLine(at(rOut, 0), at(rIn, 0))])));
      } else walls.push(...thruSections([r.assembleWire([ei]), r.assembleWire([eo])], { ruled: true, solid: false, compat: false }).faces);
    }
  }
  const c = face.center;
  const [s, x] = loc(vt(c));
  const cap = (rad: number, es: r.Edge[]) => cylinderFace(C, u, rad, P(rad, s, x), r.assembleWire(es));
  return sewSolid([cap(rIn, inner), cap(rOut, outer), ...walls], 1e-4);
}
