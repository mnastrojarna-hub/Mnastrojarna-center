/**
 * Vlna 27 (MG27-06): pohled na velkou sestavu složený z průmětů dílů. Průmět dílu (přesné hrany a obrysy, skryté hrany samotného
 * dílu) počítá jádro jednou na díl a směr; výskyty se posunou na místo a zakryjí se navzájem podle sítí (visible.ts).
 */
import type * as r from "replicad";
import type { Cam, ViewEnt } from "../drawing";
import { subArc, type PolyArc } from "../drawing-arcs";
import type { Vec2, Vec3 } from "../types";
import { meshOf, occsOf, toLocal } from "./parts";
import { drawStep } from "./progress";
import { makeScene, sliceLine, type Occluder } from "./visible";

export type Geo = { lines: Vec2[][]; arcs: (PolyArc | undefined)[]; ents: ViewEnt[] };
/** průmět jednoho dílu v jeho souřadnicích (mezipaměť podle dílu a směru je u volajícího) */
export type PartView = (shape: r.Shape3D, cam: Cam, hidden: boolean, /** dovolená odchylka čar (mm) */ tol: number, /** skryté hrany bude chtít další volání */ soon?: boolean) => { vis: Geo; hid: Geo | null };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TAU = 2 * Math.PI;
/** nejvýš tolik úseček na celou kružnici při hledání zakrytých úseků oblouku (hranice pak leží na oblouku) */
const ARC_N = 48;

const move = (l: Vec2[], d: Vec2): Vec2[] => l.map((q) => [q[0] + d[0], q[1] + d[1]]);

export function bigView(shape: r.Shape3D, cam: Cam, part: PartView, withHidden: boolean, soon = false): { vis: Geo; hid: Geo | null } | null {
  const occ = occsOf(shape);
  if (!occ) return null;
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const vis: Geo = { lines: [], arcs: [], ents: [] };
  const hid: Geo | null = withHidden ? { lines: [], arcs: [], ents: [] } : null;
  let buf = new Float64Array(0);
  const scene = makeScene(
    occ.map((o): Occluder => {
      const m = meshOf(o.part);
      const [lx, lu, ld] = [toLocal(o, cam.x), toLocal(o, up), toLocal(o, cam.d)];
      const [tx, tu, td] = [dot(cam.x, o.t), dot(up, o.t), dot(cam.d, o.t)];
      const lo: Vec3 = [Infinity, Infinity, Infinity];
      const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
      /** body dílu v pohledu – do společného pole, scéna si vezme jen trojúhelníky (stovky výskytů by držely stovky MB) */
      const points = () => {
        if (buf.length < m.v.length) buf = new Float64Array(m.v.length);
        const p = buf;
        for (let i = 0; i < m.v.length; i += 3) {
          const [x, y, z] = [m.v[i], m.v[i + 1], m.v[i + 2]];
          p[i] = lx[0] * x + lx[1] * y + lx[2] * z + tx;
          p[i + 1] = -(lu[0] * x + lu[1] * y + lu[2] * z + tu);
          p[i + 2] = ld[0] * x + ld[1] * y + ld[2] * z + td;
        }
        return p;
      };
      const p = points();
      for (let i = 0; i < m.v.length; i++) {
        const k = i % 3;
        if (p[i] < lo[k]) lo[k] = p[i];
        if (p[i] > hi[k]) hi[k] = p[i];
      }
      return { p: points, t: m.t, tol: m.tol, lo, hi };
    }),
  );
  occ.forEach((o, i) => {
    if (i % 20 === 0) drawStep("view", i, occ.length);
    const pv = part(o.part.local, { d: toLocal(o, cam.d), x: toLocal(o, cam.x) }, withHidden, o.part.line ?? 0, soon);
    const d: Vec2 = [dot(cam.x, o.t), -dot(up, o.t)];
    const add = (g: Geo, pts: Vec2[], arc: PolyArc | undefined) => {
      g.lines.push(pts);
      g.arcs.push(arc);
    };
    pv.vis.lines.forEach((l, k) => {
      const pts = move(l, d);
      const a = pv.vis.arcs[k];
      const arc = a && { ...a, c: [a.c[0] + d[0], a.c[1] + d[1]] as Vec2 };
      const seen = scene.visible(i, pts);
      if (!seen) return add(vis, pts, arc);
      const cut = (s: [number, number][], g: Geo) => s.forEach(([p, q]) => ((x) => add(g, x, arc && subArc(arc, x)))(sliceLine(pts, p, q)));
      cut(seen, vis);
      if (hid) cut(rest(seen, pts.length - 1), hid);
    });
    for (const e0 of pv.vis.ents) {
      const e: ViewEnt = e0.t === "line" ? { ...e0, a: [e0.a[0] + d[0], e0.a[1] + d[1]], b: [e0.b[0] + d[0], e0.b[1] + d[1]] } : { ...e0, c: [e0.c[0] + d[0], e0.c[1] + d[1]] };
      const n = e.t === "line" ? 1 : Math.max(4, Math.ceil((Math.abs(e.da) / TAU) * ARC_N));
      const pts: Vec2[] = e.t === "line" ? [e.a, e.b] : Array.from({ length: n + 1 }, (_, k) => ((t): Vec2 => [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)])(e.a0 + (e.da * k) / n));
      const seen = scene.visible(i, pts);
      if (!seen) {
        vis.ents.push(e);
        continue;
      }
      const cut = (s: [number, number][], hidden: boolean): ViewEnt[] =>
        s.map(([p, q]): ViewEnt => {
          const h = hidden ? { hidden: true } : {};
          if (e.t === "arc") return { ...e, ...h, a0: e.a0 + (e.da * p) / n, da: (e.da * (q - p)) / n };
          const x = sliceLine(pts, p, q);
          return { ...e, ...h, a: x[0], b: x[x.length - 1] };
        });
      vis.ents.push(...cut(seen, false));
      hid?.ents.push(...cut(rest(seen, n), true));
    }
    if (hid && pv.hid) {
      pv.hid.lines.forEach((l, k) => ((a) => add(hid, move(l, d), a && { ...a, c: [a.c[0] + d[0], a.c[1] + d[1]] }))(pv.hid!.arcs[k]));
      for (const e of pv.hid.ents) hid.ents.push(e.t === "line" ? { ...e, a: move([e.a], d)[0], b: move([e.b], d)[0] } : { ...e, c: move([e.c], d)[0] });
    }
  });
  drawStep("view", occ.length, occ.length);
  return { vis, hid };
}

/** doplněk úseků v rozsahu 0…n */
function rest(seen: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const [a, b] of seen) {
    if (a > from + 1e-9) out.push([from, a]);
    from = b;
  }
  if (n > from + 1e-9) out.push([from, n]);
  return out;
}
