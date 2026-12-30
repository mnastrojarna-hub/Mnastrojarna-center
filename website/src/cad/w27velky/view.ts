/**
 * Vlna 27 (MG27-06): pohled na velkou sestavu složený z průmětů dílů. Průmět dílu (přesné hrany a obrysy, skryté hrany samotného
 * dílu) počítá jádro jednou na díl a směr; výskyty se posunou na místo a zakryjí se navzájem podle sítí (visible.ts).
 */
import type * as r from "replicad";
import type { Cam, ViewEnt } from "../drawing";
import { subArc, type PolyArc } from "../drawing-arcs";
import type { Vec2, Vec3 } from "../types";
import { hiddenItems, lineEdges, netOf, type Item, type Net } from "../w28pamet/cover";
import { meshOf, occsOf, toLocal, type Occ } from "./parts";
import { mendRuns, specks } from "../w28vykresy2/whole-edges";
import { drawStep } from "./progress";
import { lengthOf, makeScene, sliceLine, type Occluder, type Scene } from "./visible";

export type Geo = { lines: Vec2[][]; arcs: (PolyArc | undefined)[]; ents: ViewEnt[] };
/** průmět jednoho dílu v jeho souřadnicích (mezipaměť podle dílu a směru je u volajícího) */
export type PartView = (shape: r.Shape3D, cam: Cam, hidden: boolean, /** dovolená odchylka čar (mm) */ tol: number, /** skryté hrany bude chtít další volání */ soon?: boolean) => { vis: Geo; hid: Geo | null; /** hrany téhož průmětu, které volání nevrací (tečné) – konec čáry může ležet na nich; null nebo bez údaje = nejsou známé */ rest?: Pick<Geo, "lines" | "ents"> | null };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TAU = 2 * Math.PI;
/** nejvýš tolik úseček na celou kružnici při hledání zakrytých úseků oblouku (hranice pak leží na oblouku) */
const ARC_N = 48;

const move = (l: Vec2[], d: Vec2): Vec2[] => l.map((q) => [q[0] + d[0], q[1] + d[1]]);

const upVec = (cam: Cam): Vec3 => [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
const nets = new WeakMap<object, Net>();
/** výskyty jako zakrývající tělesa v pohledu; body se počítají do společného pole (stovky výskytů by držely stovky MB) */
function itemsOf(occ: readonly Occ[], cam: Cam): Item[] {
  const up = upVec(cam);
  let buf = new Float64Array(0);
  return occ.map((o) => {
    const m = meshOf(o.part);
    const [lx, lu, ld] = [toLocal(o, cam.x), toLocal(o, up), toLocal(o, cam.d)];
    const [tx, tu, td] = [dot(cam.x, o.t), dot(up, o.t), dot(cam.d, o.t)];
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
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
    return { points, net: () => netFor(m), tol: m.tol, lo, hi };
  });
}
/** testy: porovnání s výpočtem, který promítá všechno */
export const skipHidden = { on: true };
/** výskyty, které v pohledu celé zakrývají jiné (VE28-10) */
export const goneIn = (occ: readonly Occ[], cam: Cam): Uint8Array => hiddenItems(itemsOf(occ, cam));
type Seen = { scene: Scene; /** pořadí výskytu ve scéně; −1 = celý zakrytý, ve scéně není */ at: Int32Array; /** výskyt není v pohledu vůbec vidět */ dark: (i: number) => boolean };
/** scéna posledního pohledu: průměty předem i složení pohledu se ptají téže; drží se jen jedna (desítky MB) */
let last: { occ: readonly Occ[]; key: string; seen: Seen } | null = null;
export const dropScene = (): void => void (last = null);
/** zakrývání výskytů v pohledu; `all` = i se součástmi, které celé leží za jinými (skryté hrany) */
export function sceneOf(occ: readonly Occ[], cam: Cam, all: boolean): Seen {
  const key = [...cam.d, ...cam.x, all, skipHidden.on].join();
  if (last?.occ === occ && last.key === key) return last.seen;
  last = null;
  const items = itemsOf(occ, cam);
  const cull = !all && skipHidden.on;
  const gone = cull ? hiddenItems(items) : null;
  const at = new Int32Array(occ.length).fill(-1);
  let n = 0;
  for (let i = 0; i < at.length; i++) if (!gone?.[i]) at[i] = n++;
  const scene = makeScene(items.flatMap((o, i): Occluder[] => (gone?.[i] ? [] : [{ p: o.points, t: o.net().t, tol: o.tol, lo: o.lo, hi: o.hi, back: backOf(occ[i]) }])));
  const memo = new Int8Array(occ.length);
  const dark = (i: number): boolean => at[i] < 0 || (cull && (memo[i] ||= scene.dark(at[i], () => lineEdges(items[i].net(), items[i].points())) ? 1 : -1) > 0);
  const seen = { scene, at, dark };
  last = { occ, key, seen };
  return seen;
}
/** smysl odvrácených trojúhelníků výskytu v pohledu; undefined = síť není uzavřená */
function backOf(o: Occ): 1 | -1 | undefined {
  const m = meshOf(o.part);
  let s = turns.get(m);
  if (s === undefined) {
    const { t, closed } = netFor(m);
    let v = 0;
    for (let k = 0; k < t.length; k += 3) {
      const [a, b, c] = [3 * t[k], 3 * t[k + 1], 3 * t[k + 2]];
      v += m.v[a] * (m.v[b + 1] * m.v[c + 2] - m.v[b + 2] * m.v[c + 1]) - m.v[a + 1] * (m.v[b] * m.v[c + 2] - m.v[b + 2] * m.v[c]) + m.v[a + 2] * (m.v[b] * m.v[c + 1] - m.v[b + 1] * m.v[c]);
    }
    turns.set(m, (s = closed ? Math.sign(v) : 0));
  }
  const R = o.R;
  const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
  return s ? ((det < 0 ? -s : s) as 1 | -1) : undefined;
}
const turns = new WeakMap<object, number>();
type Mesh = ReturnType<typeof meshOf>;
const netFor = (m: Mesh): Net => nets.get(m) ?? (nets.set(m, netOf(m.v, m.t)), nets.get(m)!);

/** úsečka nebo oblouk pohledu jako lomená čára */
const entLine = (e: ViewEnt): Vec2[] => (e.t === "line" ? [e.a, e.b] : Array.from({ length: 25 }, (_, k) => ((t): Vec2 => [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)])(e.a0 + (e.da * k) / 24)));

export function bigView(shape: r.Shape3D, cam: Cam, part: PartView, withHidden: boolean, soon = false): { vis: Geo; hid: Geo | null } | null {
  const occ = occsOf(shape);
  if (!occ) return null;
  const up = upVec(cam);
  const vis: Geo = { lines: [], arcs: [], ents: [] };
  const hid: Geo | null = withHidden ? { lines: [], arcs: [], ents: [] } : null;
  // součást celá za jinými nemá co ukázat – pro skryté hrany se ale promítnout musí
  const { at, scene, dark } = sceneOf(occ, cam, !!hid);
  const skip = new Map<Geo, Set<number>>();
  occ.forEach((o, i) => {
    if (i % 20 === 0) drawStep("view", i, occ.length);
    if (dark(i)) return;
    const pv = part(o.part.local, { d: toLocal(o, cam.d), x: toLocal(o, cam.x) }, withHidden, o.part.line ?? 0, soon);
    const d: Vec2 = [dot(cam.x, o.t), -dot(up, o.t)];
    const add = (g: Geo, pts: Vec2[], arc: PolyArc | undefined) => {
      g.lines.push(pts);
      g.arcs.push(arc);
    };
    const pen = o.part.dot ?? 0.01;
    let none = skip.get(pv.vis);
    if (!none) skip.set(pv.vis, (none = specks(pv.vis.lines, pen, pv.rest ? [...pv.rest.lines, ...[...pv.rest.ents, ...pv.vis.ents].map(entLine)] : undefined)));
    const mend = (seen: [number, number][], pts: Vec2[]) => mendRuns(seen, pts.length - 1, (a, b) => lengthOf(pts, a, b), 3 * pen);
    pv.vis.lines.forEach((l, k) => {
      if (none.has(k)) return;
      const pts = move(l, d);
      const a = pv.vis.arcs[k];
      const arc = a && { ...a, c: [a.c[0] + d[0], a.c[1] + d[1]] as Vec2 };
      const raw = scene.visible(at[i], pts);
      if (!raw) return add(vis, pts, arc);
      const seen = mend(raw, pts);
      const cut = (s: [number, number][], g: Geo) => s.forEach(([p, q]) => ((x) => add(g, x, arc && subArc(arc, x)))(sliceLine(pts, p, q)));
      cut(seen, vis);
      if (hid) cut(rest(seen, pts.length - 1), hid);
    });
    for (const e0 of pv.vis.ents) {
      const e: ViewEnt = e0.t === "line" ? { ...e0, a: [e0.a[0] + d[0], e0.a[1] + d[1]], b: [e0.b[0] + d[0], e0.b[1] + d[1]] } : { ...e0, c: [e0.c[0] + d[0], e0.c[1] + d[1]] };
      const n = e.t === "line" ? 1 : Math.max(4, Math.ceil((Math.abs(e.da) / TAU) * ARC_N));
      const pts: Vec2[] = e.t === "line" ? [e.a, e.b] : Array.from({ length: n + 1 }, (_, k) => ((t): Vec2 => [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)])(e.a0 + (e.da * k) / n));
      if (lengthOf(pts, 0, n) < 1e-3) continue;
      const raw = scene.visible(at[i], pts);
      if (!raw) {
        vis.ents.push(e);
        continue;
      }
      const seen = mend(raw, pts);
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
