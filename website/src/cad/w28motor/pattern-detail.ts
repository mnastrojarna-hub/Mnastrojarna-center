/**
 * MO28-36: profil opakovaného prvku (stromečková drážka v disku, 72×) se kótuje na jednom výskytu ve zvětšeném detailu, ne v malém
 * pohledu přes celý díl. Profil souměrný k ose výskytu dostane šířky přes osu a úhly jen na jedné straně (ISO 129-1 – souměrný
 * tvar), místo kót od protějšího kraje dílu a dvojic stejných úhlů.
 *
 * Sem patří jen návrh kót a výběr místa; o tom, zda je list s detailem lepší, rozhoduje `výkres auto` přepočtem.
 */
import { annotationGeometry, bindDetailDims, detailToSheet, nextDetailLabel, withAnnotations, type DetailView, type DrawingOptions, type DrawingResult, type PlacedView } from "../drawing";
import { circularRings, type Ring } from "../dim-pattern";
import { sheetOverlaps } from "../drawing-overlaps";
import { uid, type CadDoc, type DetailDimRef, type DrawingAnnotation, type Vec2, type Vec3 } from "../types";
import { corners, detailScales, frameOf, layoutDetail, moved, radius, type Crowd, type Lin, type Moved } from "../w27vykres/detail-crowd";
import { freeSpot, occupancy } from "../w26vykres/free";

type Ang = Extract<DrawingAnnotation, { type: "dim"; kind: "angle" }>;
/** kóty jednoho výskytu: `x` = šířky pro detail, `angs` = úhly na jedné straně osy, `drop` = kóty pohledu, které nahradí */
export type PatternCrowd = { x: Crowd; angs: Ang[]; drop: DrawingAnnotation[]; /** osa souměrnosti v pohledu, ke které šířky patří */ axis?: DrawingAnnotation };

/** aspoň tolik úhlů na jednom výskytu, aby byl v malém pohledu nečitelný */
const ENOUGH = 4;
const E = 0.02;
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const eq = (a: number, b: number) => Math.abs(a - b) < E;
const mine = (a: DrawingAnnotation) => a.type === "dim" && a.view !== "sheet" && a.placed !== "user" && (!!a.auto || !!a.filled) && !a.text && !a.tolerance;

/** opakovaný profil v pohledu, který má kóty natěsnané na jednom výskytu; `null` = žádný takový nebo není souměrný k ose výskytu */
export function patternCrowd(res: Pick<DrawingResult, "views">, anns: readonly DrawingAnnotation[], doc: Pick<CadDoc, "features">, ends = false): PatternCrowd | null {
  for (const ring of circularRings(doc))
    for (const v of res.views) {
      const p = one(v, ring, anns, ends);
      if (p) return p;
    }
  return null;
}

function one(v: PlacedView, ring: Ring, anns: readonly DrawingAnnotation[], ends: boolean): PatternCrowd | null {
  if (!v.cam || !v.ents || v.brk?.length || v.sec || !ring.src || ring.n < 3 || Math.abs(dot(v.cam.d, ring.dir)) < 0.999) return null;
  const up = cross(v.cam.d, v.cam.x);
  const P = (q: Vec3): Vec2 => [dot(q, v.cam!.x), -dot(q, up)];
  const C = P(ring.c);
  const S = P(ring.src);
  // osa výskytu ve směru osy pohledu; k = směr šířek
  const k = eq(S[0], C[0]) ? 0 : eq(S[1], C[1]) ? 1 : null;
  if (k === null) return null;
  const o = 1 - k;
  const R = Math.abs(S[o] - C[o]);
  const half = R * Math.sin((Math.PI * Math.min(ring.step, 180)) / 360);
  if (R < 1e-3) return null;
  const at = (q: Vec2) => Math.abs(q[k] - C[k]) < half && (q[o] - C[o]) * (S[o] - C[o]) > 0 && Math.abs(q[o] - S[o]) < 0.5 * R;
  const angs = anns.filter((a): a is Ang => a.type === "dim" && a.kind === "angle" && a.view === v.key && mine(a) && at(a.a) && at(a.b));
  if (angs.length < ENOUGH) return null;
  // rohy profilu: rohy pohledu v obdélníku ramen úhlů a jejich zrcadlení k ose výskytu
  const arm = angs.flatMap((a) => [a.a, a.b]);
  const w = Math.max(...arm.map((q) => Math.abs(q[k] - C[k])));
  const [lo, hi] = [Math.min(...arm.map((q) => q[o])), Math.max(...arm.map((q) => q[o]))];
  const pts = corners(v).filter((q) => Math.abs(q[k] - C[k]) < w + E && q[o] > lo - E && q[o] < hi + E);
  const twin = (q: Vec2) => pts.some((r) => eq(r[k], 2 * C[k] - q[k]) && eq(r[o], q[o]));
  if (pts.length < 4 || !pts.every(twin)) return null;
  const isLin = (a: DrawingAnnotation): a is Lin => a.type === "dim" && a.kind === (k ? "vertical" : "horizontal") && a.view === v.key && mine(a) && !(a as { ord?: boolean }).ord;
  const lins = anns.filter((a): a is Lin => isLin(a) && [a.a, a.b].some((q) => at(q) && pts.some((r) => eq(r[k], q[k]) && eq(r[o], q[o]))));
  // roh na obvodu dílu určuje průměr a úhel boku – šířka by rozměr předurčila
  const rim = (q: Vec2) => v.ents!.some((e) => e.t === "arc" && !e.hidden && len(e.c, C) < E && eq(len(q, C), e.r));
  const widths = [...new Set(pts.filter((q) => (ends || !rim(q)) && q[k] - C[k] > 0.05).map((q) => Math.round((q[k] - C[k]) * 1000) / 1000))].sort((a, b) => a - b);
  if (!widths.length) return null;
  const items = widths.map((c): Moved => {
    const a = { id: uid(), view: v.key, type: "dim", kind: k ? "vertical" : "horizontal", a: [0, 0], b: [0, 0], offset: 0, filled: true, by: "agent" } as unknown as Lin;
    a.a[k] = C[k] - c;
    a.b[k] = C[k] + c;
    return { a, k, c: [C[k] - c, C[k] + c] };
  });
  // úhly: z dvojice zrcadlových ramen jen jeden, všechny na téže straně osy
  const side = (a: Ang) => a.a[k] + a.b[k] - 2 * C[k];
  const same = (p: Vec2, q: Vec2) => eq(p[o], q[o]) && eq(Math.abs(p[k] - C[k]), Math.abs(q[k] - C[k]));
  const keep: Ang[] = [];
  for (const a of [...angs].sort((p, q) => side(p) - side(q))) if (!keep.some((b) => (same(a.a, b.a) && same(a.b, b.b)) || (same(a.a, b.b) && same(a.b, b.a)))) keep.push(a);
  const c: Vec2 = [0, 0];
  c[k] = C[k];
  c[o] = (lo + hi) / 2;
  const shortest = Math.min(...keep.map((a) => len(a.a, a.b)));
  return { x: { view: v.key, items, pts, c, r: Math.max(...pts.map((q) => len(q, c))), min: Math.min(2 * widths[0], 0.4 * shortest), gap: Infinity }, angs: keep, drop: [...angs, ...lins] };
}

/** kóty v detailu `det` místo kót v pohledu; úhly dostanou volné místo v kruhu */
export function patternDims(res: DrawingResult, p: PatternCrowd, det: Pick<DetailView, "label" | "scale" | "r">, rest: readonly DrawingAnnotation[]): DrawingAnnotation[] {
  const lin = [...moved(p.x, det.scale, det.r, det.label).anns.values()];
  const angs = p.angs.map((a): DrawingAnnotation => {
    const { view, auto: _a, geo: _g, snap: _s, jog: _j, pack: _p, placed: _q, ...q } = a as Ang & Record<string, unknown>;
    void [_a, _g, _s, _j, _p, _q];
    return { ...q, id: uid(), view: "sheet", det: { label: det.label, view, p1: a.a, p2: a.b, q1: a.a2, q2: a.b2 }, offset: 12, filled: true } as unknown as DrawingAnnotation;
  });
  return [...rest, ...(p.axis ? [p.axis] : []), ...bindDetailDims(res, [...lin, ...clearAngles(res, lin, bindDetailDims(res, angs), det, p.x.items[0].k, p.x.c[p.x.items[0].k])])];
}

/** týž úhel na druhé straně osy výskytu */
function mirrored(res: DrawingResult, a: Ang, k: 0 | 1, axis: number): Ang {
  const M = (q: Vec2): Vec2 => (k ? [q[0], 2 * axis - q[1]] : [2 * axis - q[0], q[1]]);
  const det = (a as { det?: DetailDimRef }).det!;
  const m = { ...a, ang: k ? -a.ang : 180 - a.ang, det: { ...det, p1: M(det.p1), p2: M(det.p2), q1: M(det.q1!), q2: M(det.q2!) } } as unknown as DrawingAnnotation;
  return bindDetailDims(res, [m])[0] as Ang;
}

/** poloměr oblouku, sektor, strana osy a posun hodnoty každého úhlu tak, aby se hodnoty v detailu nekřížily */
function clearAngles(res0: DrawingResult, lin: DrawingAnnotation[], angs: DrawingAnnotation[], det: Pick<DetailView, "label" | "scale" | "r">, k: 0 | 1, axis: number): DrawingAnnotation[] {
  const d = res0.details?.find((x) => x.label === det.label);
  if (!d?.src || !detailToSheet(res0, det.label, [d.src.cx, d.src.cy])) return angs;
  // jen okolí detailu – celý list se 72 drážkami by se počítal zbytečně znovu
  const [x0, y0, x1, y1] = [d.x - 40, d.y - 20, d.x + d.w + 40, d.y + d.h + 90];
  const inside = (q: Vec2) => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1;
  const res: DrawingResult = { ...res0, polys: res0.polys.filter((l) => l.pts.some(inside)), texts: res0.texts.filter((t) => inside([t.x, t.y])) };
  const cost = (list: DrawingAnnotation[]) => sheetOverlaps(withAnnotations(res, [...lin, ...list])).total;
  let out = angs;
  let n = cost(out);
  for (let round = 0; round < 3 && n; round++)
    for (let i = 0; i < out.length && n; i++) {
      const least = cost(out.filter((_, j) => j !== i));
      if (least >= n) continue;
      let best: { l: DrawingAnnotation[]; n: number } | null = null;
      search: for (const jog of [0, 9, -9, 16, -16])
        for (const side of [out[i] as Ang, mirrored(res0, out[i] as Ang, k, axis)])
          for (const turn of [0, 180])
            for (let off = 8; off <= 44; off += 3) {
              const c = { ...side, offset: off, ang: side.ang + turn, ...(jog ? { jog } : { jog: undefined }) } as DrawingAnnotation;
              if (!annotationGeometry(res, [c]).texts.every((t) => inside([t.x, t.y]))) continue;
              const l = out.map((q, x) => (x === i ? c : q));
              const m = cost(l);
              if (!best || m < best.n) best = { l, n: m };
              if (m <= least) break search;
            }
      if (best && best.n < n) [out, n] = [best.l, best.n];
    }
  return out;
}

/** možná umístění detailu na volném místě listu, od nejvhodnějšího měřítka */
export function patternPlaces(res: DrawingResult, o: DrawingOptions, anns: readonly DrawingAnnotation[], p: PatternCrowd): DetailView[] {
  const v = res.views.find((q) => q.key === p.x.view)!;
  const label = nextDetailLabel(o);
  const near: Vec2 = [v.px + (p.x.c[0] - v.x0) * v.s, v.py + (p.x.c[1] - v.y0) * v.s];
  const gone = new Set(p.drop.map((a) => a.id));
  const full = withAnnotations(res, anns.filter((a) => !gone.has(a.id)));
  const out: DetailView[] = [];
  for (const scale of detailScales(res, v, p.x)) {
    const r = radius(p.x.r, scale);
    const { room } = layoutDetail(p.x, scale, r);
    const d = 2 * r * scale;
    const q0 = r * v.s + 8;
    const occ = occupancy({ ...full, polys: [...full.polys, ...frameOf([near[0] - q0, near[1] - q0], 2 * q0, 2 * q0)] }, 2);
    const spot = freeSpot(occ, room.l + d + room.r + 4, d + room.b + 13, near);
    if (spot) out.push({ id: uid(), label, view: p.x.view, cx: p.x.c[0], cy: p.x.c[1], r, scale, at: [Math.round((spot[0] + room.l + 2) * 100) / 100, Math.round((spot[1] + 11) * 100) / 100], auto: true });
  }
  return out;
}

/**
 * MO28-39: hodnota úhlu přes hranu nebo jiný text, i když je vedle místo – jiný poloměr oblouku, protější sektor nebo posun hodnoty.
 * Mění jen úhly zakreslené automaticky; když žádné místo nepomůže, zůstane, co bylo.
 */
export function freeAngles(res: DrawingResult, anns: readonly DrawingAnnotation[]): DrawingAnnotation[] {
  const total = (l: DrawingAnnotation[]) => sheetOverlaps(withAnnotations(res, l)).total;
  let out = [...anns];
  let n = total(out);
  for (let i = 0; i < out.length && n; i++) {
    const a = out[i];
    if (a.type !== "dim" || a.kind !== "angle" || !mine(a)) continue;
    const least = total(out.filter((_, j) => j !== i));
    if (least >= n) continue;
    const { jog: _j, ...plain } = a as Ang & { jog?: number };
    void _j;
    let best: { l: DrawingAnnotation[]; n: number } | null = null;
    search: for (const jog of [0, 9, -9, 16, -16])
      for (const turn of [0, 180])
        for (const off of [8, 11, 14, 17, 20, 24, 28, 34, 40]) {
          const l = out.map((q, x) => (x === i ? ({ ...plain, offset: off, ang: a.ang + turn, ...(jog ? { jog } : {}) } as DrawingAnnotation) : q));
          const m = total(l);
          if (!best || m < best.n) best = { l, n: m };
          if (m <= least) break search;
        }
    if (best && best.n < n) [out, n] = [best.l, best.n];
  }
  return out;
}
