/**
 * Stavba modelu z historie prvků nad jádrem OpenCascade (replicad).
 * Běží ve web workeru (prohlížeč) i v Node (testy). Předpokládá zavolané setOC().
 */
import { exactAffordable, exactMass } from "./w28motor/big-mass";
import { bodyMesh, type KernelMesh } from "./w28rychlost/flat-mesh";
import { crossesAxis } from "./w28klikani/axis-default";
import { canFollow, readyStep } from "./w28rychlost/ready-step";
import { kernelInertia, meshInertia } from "./w28motor/inertia";
import type { UnitInertia } from "./types";
import { grownTool, missText } from "./w27tvary/combine-tool";
import { rollIndex } from "./rollback";
import { cadLocale, tr } from "./i18n";
import { hostFont } from "./host-assets";
import * as r from "replicad";
import { packShapes } from "./w28motor/carry-shapes";
import { splineMass, volumeOf } from "./w28motor/spline-mass";
import { quickVolume } from "./w28rychlost/quick-volume";
import { joinApart } from "./w28rychlost/join-apart";
import { startsInAir } from "./w28rychlost/hole-start";
import { BATCH_MIN, batchSize, cutHoles, holeBatch, holeCircle, holeEffect, holePlan, type HoleEffect, type HolePlan } from "./w28rychlost/hole-batch";
import { DEFAULT_BODY, isNewBodyMode, nextBodyName } from "./bodies";
import "./fastbox";
import { MESH_ANGULAR, meshTolerance } from "./fastbool";
import { compositionOf, describeCheck, isValidShape, sameSignature, signatureOf, solidsVolume, type ShapeCheck, type ShapeSignature } from "./check";
import { beginFeatureOps, carryHealth, emptyResultCause, flagInvalidBody, badParts, invalidLeadText, invalidSince, opChainOf, verifyEffectOnly, verifyResult } from "./shape-health";
import { FEATURE_CHECK_FACES, FINAL_CHECK_FACES, effectOf, resultTypeError, settleBodyChecks, type Composition, type EffectOp } from "./feature-levels";
import { deleteFaces, offsetFaces, pushPull, ribTool, springSolid, thickenFaces, vertexPositions } from "./direct";
import { getExt } from "./ext/index";
import "./feat/index";
import { getFeatureBuilder } from "./feat/registry";
import { resolvePicks } from "./pick-sigs";
import { countFaces, importBody, wasmMB } from "./formats/kernel-import";
import { breatheAt } from "./kernel-breathe";
import { perfMark } from "./perf-log";
import { missingBlobs } from "./blobs";
import { BIG_FACES, meshMetrics, meshParams, quickDiag, withMeshQuality, type MeshQuality } from "./mesh-budget";
import { threadByName } from "./defaults";
import { drillFitsThread, fmtDrill, headBelowThread, holeHeadOf, holeKindOf, holeTip, staleHeadOf, tapDrillD, tipAngleOk, type HoleHead } from "./hole-spec";
import { resolveDoc } from "./params";
import { entityIndex, planeDefToSketchPlane, pointOf, resolveAxis, resolveDirection, resolvePlaneDef, resolveRef, V, type ResolveCtx } from "./ref-resolve";
import { linkedEdge } from "./w28nacrt/edge2d";
import { relinkSketch } from "./w28nacrt/model-refs";
import { withoutSeams } from "./w28nacrt/seams";
import { datumCycleRef, planeDefLabel, type Extent, type PlaneDef, type Thin } from "./refs";
import { findLoops, nestLoops, shapeSegs, splinePoints, type Loop, type Seg } from "./sketch";
import { isExact } from "./spline-tangent";
import { sketchSplineEdge } from "./spline-occ";
import { noteFeatureInfo, noteFeatureWarning, takeFeatureInfo, takeFeatureNoteCode, takeFeatureNotes } from "./feature-notes";
import { refImports, refMeshOf, refMeshInfo, withRefMeshes } from "./ref-mesh";
import { hiddenGrooveText, threadHelixTool } from "./feat/thread-helix";
import { pitchNote, threadClassError } from "./thread-spec";
import { draftedExtrusion, planeReach, throughLength, tiltCos, wireBounds } from "./extrude-draft";
import { profileNote } from "./profile-check";
import { buildSketch } from "./w28profil/chosen";
import { pathEntities } from "./poly-close";
import type { Axis, BodyInfo, BoolMode, BuildResult, CadDoc, FaceInfo, Feature, FeatureStatus, MeshData, PlaneName, SketchPlane, Vec2, Vec3 } from "./types";
import { flagBodyOverlaps } from "./w28motor/body-overlap";
import { curveCrossing } from "./w28motor/curve-cross";
import { loopParts } from "./w28motor/smooth-curve";
import { curveTo } from "./w28motor/smooth-edge";
import { flagSplinters } from "./w28motor/splinter";
import { exactOnlyText, finalExact, forgetFinal } from "./w28nalezy/final-exact";
import { noteBug } from "./w28hlaseni/quiet";

type Shape = r.Shape3D;

export function planeOf(p: SketchPlane): r.Plane {
  if (p.kind === "base") return r.makePlane(p.name, p.offset);
  return new r.Plane(p.origin, p.xDir, p.normal);
}

const vec = (v: r.Vector): Vec3 => [v.x, v.y, v.z];

/** Uzavřené profily skici → replicad Drawing (s otvory dle vnoření). `outerOnly` = bez otvorů. */
export function sketchDrawing(f: Extract<Feature, { type: "sketch" }>, outerOnly = false): r.Drawing | null {
  const { loops } = findLoops(f.entities);
  if (!loops.length) return null;
  const nested = nestLoops(loops).sort((a, b) => b.area - a.area);
  let result: r.Drawing | null = null;
  for (const { loop, depth } of nested) {
    if (outerOnly && depth > 0) continue;
    const d = loopDrawing(loop);
    if (!d) continue;
    if (!result) result = d;
    else if (depth % 2 === 0) result = result.fuse(d);
    else result = result.cut(d);
  }
  return result;
}

const fmtXY = (v: number) => (Math.round(v * 100) / 100).toString().replace(".", ",");

function loopDrawing(l: Loop): r.Drawing | null {
  if (l.kind === "circle") return r.drawCircle(l.r).translate(l.cx, l.cy);
  if (!l.segs.length) return null;
  const parts = loopParts(l.segs);
  const only = parts.length === 1 && "curve" in parts[0] ? curveCrossing(parts[0].curve) : null;
  if (only) noteFeatureWarning(tr("Křivka profilu kříží sama sebe u X {0}, Y {1} (souřadnice skici) – přidejte tam body, nebo profil v tom místě rozšiřte.", fmtXY(only[0]), fmtXY(only[1])));
  let pen = r.draw("seg" in parts[0] ? parts[0].seg.a : parts[0].a);
  for (const p of parts) {
    if ("curve" in p) {
      pen = curveTo(pen, p.curve, p.back, p.a, p.b); // hladká křivka = jedna hrana (MO28-13)
      continue;
    }
    const s = p.seg;
    if (s.kind === "line") pen = pen.lineTo(s.b);
    else pen = pen.threePointsArcTo(s.b, s.m);
  }
  return pen.close();
}

const axisVec = (a: Axis): Vec3 => (a === "X" ? [1, 0, 0] : a === "Y" ? [0, 1, 0] : [0, 0, 1]);

/** Rotační těleso z profilu (poloměr, výška) kolem osy Z v počátku, pak natočené do osy. */
function revolved(profile: [number, number][], axis: Axis, position: Vec3): Shape {
  let pen = r.draw(profile[0]);
  for (const p of profile.slice(1)) pen = pen.lineTo(p);
  let s = pen.close().sketchOnPlane("XZ").revolve([0, 0, 1]) as Shape;
  if (axis === "X") s = s.rotate(90, [0, 0, 0], [0, 1, 0]);
  if (axis === "Y") s = s.rotate(-90, [0, 0, 0], [1, 0, 0]);
  return s.translate(position);
}

/** Rotační profil (r, t) kolem osy Z → natočený tak, aby +Z mířila do `dir` (osový ± vektor), posunutý do `at`. */
function revolvedAlong(profile: [number, number][], dir: Vec3, at: Vec3): Shape {
  let pen = r.draw(profile[0]);
  for (const p of profile.slice(1)) pen = pen.lineTo(p);
  let s = pen.close().sketchOnPlane("XZ").revolve([0, 0, 1]) as Shape;
  const [x, y, z] = dir;
  if (z < -0.5) s = s.rotate(180, [0, 0, 0], [1, 0, 0]);
  else if (x > 0.5) s = s.rotate(90, [0, 0, 0], [0, 1, 0]);
  else if (x < -0.5) s = s.rotate(-90, [0, 0, 0], [0, 1, 0]);
  else if (y > 0.5) s = s.rotate(-90, [0, 0, 0], [1, 0, 0]);
  else if (y < -0.5) s = s.rotate(90, [0, 0, 0], [1, 0, 0]);
  return s.translate(at);
}

function oriented(s: Shape, axis: Axis, position: Vec3): Shape {
  if (axis === "X") s = s.rotate(90, [0, 0, 0], [0, 1, 0]);
  if (axis === "Y") s = s.rotate(-90, [0, 0, 0], [1, 0, 0]);
  return s.translate(position);
}

export function applyMode(body: Shape | null, tool: Shape, mode: BoolMode): Shape {
  if (!body) {
    if (mode === "cut" || mode === "intersect") throw new Error(tr("Není z čeho odebírat – nejdřív vytvořte těleso."));
    return tool;
  }
  // QA3-B25: volné křivky (šroubovice, 3D křivka) v tělese booleovskou operaci rozbijí (prázdný výsledek) – operace se provede
  // jen se solidy a plochami, křivky se k výsledku připojí beze změny
  const loose = looseCurves(body);
  if (loose.length) {
    const inSolid = new Set(body.solids.flatMap((x) => x.faces.map((f) => f.hashCode)));
    const core: Shape[] = [...body.solids, ...(body.faces.filter((f) => !inSolid.has(f.hashCode)) as unknown as Shape[])];
    if (!core.length) {
      if (mode === "cut" || mode === "intersect") throw new Error(tr("Není z čeho odebírat – nejdřív vytvořte těleso."));
      return compoundOf([tool, ...(loose as unknown as Shape[])]);
    }
    return compoundOf([applyMode(core.length === 1 ? core[0] : compoundOf(core), tool, mode), ...(loose as unknown as Shape[])]);
  }
  if (mode === "cut") return body.cut(tool);
  if (mode === "intersect") return body.intersect(tool);
  return body.fuse(tool);
}

/** hrany tělesa, které nepatří žádné ploše (volné křivky: šroubovice, 3D křivka) */
function looseCurves(body: Shape): r.Edge[] {
  if (!(body instanceof r.Compound)) return []; // solid / skořepina volné křivky neobsahují (běžný případ – bez procházení hran)
  try {
    const all = body.edges;
    const faces = body.faces;
    if (!all.length) return [];
    const onFace = new Set(faces.flatMap((f) => f.edges.map((e) => e.hashCode)));
    return all.filter((e) => !onFace.has(e.hashCode));
  } catch (bug0) {
    noteBug(bug0, "build.looseCurves");
    return [];
  }
}

export function bboxDiag(s: Shape) {
  const b = s.boundingBox;
  const [[x0, y0, z0], [x1, y1, z1]] = b.bounds;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 100;
}

type SketchF = Extract<Feature, { type: "sketch" }>;
type Ctx = { sketches: Map<string, SketchF>; body: Shape | null; features: Feature[]; bodies?: [string, Shape][] };
const rctx = (ctx: Ctx): ResolveCtx => ({ body: ctx.body, sketches: ctx.sketches, features: ctx.features, ...(ctx.bodies ? { bodies: ctx.bodies } : {}) });
const planeFrom = (p: { origin: Vec3; normal: Vec3; xDir: Vec3 }) => new r.Plane(p.origin, p.xDir, p.normal);

/** Tenká stěna z uzavřeného profilu: prstenec kolem obrysu (ven / dovnitř / na střed / dvě tloušťky). */
export function thinDrawing(d: r.Drawing, thin: Thin): r.Drawing {
  const t1 = Math.abs(thin.t1);
  const t2 = Math.abs(thin.t2 ?? thin.t1);
  if (!(t1 > 0)) throw new Error(tr("Tloušťka tenké stěny musí být kladná."));
  // QA3-U153: vnitřní odsazení větší než polovina nejužšího místa profilu zanikne a „tenká stěna“ by tiše byla plný profil
  const inner = (t: number) => {
    let o: r.Drawing | null = null;
    try {
      o = d.offset(-t);
    } catch {
      o = null;
    }
    const ok = (v: number) => Number.isFinite(v) && v > 1e-6; // prázdný obrys má rozsah ±∞ (šířka Infinity)
    if (!o || !(ok(o.boundingBox.width) && ok(o.boundingBox.height)))
      throw new Error(tr("Tloušťka stěny dovnitř {0} mm je větší než polovina nejužšího místa profilu – dutina by zanikla a vznikl by plný profil. Zmenšete tloušťku, nebo vypněte Tenkou stěnu (plné vysunutí).", Math.round(t * 1000) / 1000));
    return o;
  };
  switch (thin.side) {
    case "one":
      return d.offset(t1).cut(d);
    case "in":
      return d.cut(inner(t1));
    case "mid":
      return d.offset(t1 / 2).cut(inner(t1 / 2));
    case "two":
      return d.offset(t1).cut(inner(t2));
  }
}

/** Profil skici jako replicad skica v dané rovině (volitelně bez otvorů / jako tenká stěna; otevřený profil jen s tenkou stěnou). */
export function profileSketch(sk: SketchF, plane: r.Plane, o: { outerOnly?: boolean; thin?: Thin }, shift: Vec3 = [0, 0, 0]): r.SketchInterface {
  const d = sketchDrawing(sk, o.outerOnly);
  if (d) return (o.thin ? thinDrawing(d, o.thin) : d).sketchOnPlane(plane) as r.SketchInterface;
  if (!o.thin) throw new Error(tr("Skica neobsahuje uzavřený profil (pro otevřený profil zapněte Tenkou stěnu)."));
  const t1 = Math.abs(o.thin.t1);
  const t = o.thin.side === "two" ? (t1 + Math.abs(o.thin.t2 ?? t1)) / 2 : o.thin.side === "mid" ? t1 / 2 : t1;
  let w = sketchPathWire(sk);
  if (shift.some((v) => v)) w = w.translate(shift) as r.Wire;
  // QA3-B17: jediná úsečka (nebo přímý řetězec úseček) – rovinu odsazení jádro z jedné přímky neurčí (offset2D vrátí
  // prázdný tvar → „prázdné těleso“). Pás se postaví přímo v rovině skici: obdélník délka × tloušťka na zvolené straně
  // (Ven = po normále roviny × směr úsečky), rovné konce (očekávání testera: hranol 12 × 1 × 60 = 720 mm³).
  const straight = straightWire(w);
  if (straight) {
    const [p0, p1] = straight.map((q) => new r.Vector(q));
    const dir = p1.sub(p0).normalized();
    const n = new r.Vector(plane.zDir).cross(dir).normalized();
    const t2 = Math.abs(o.thin.t2 ?? t1);
    const [a, b] = o.thin.side === "one" ? [t1, 0] : o.thin.side === "in" ? [0, t1] : o.thin.side === "mid" ? [t1 / 2, t1 / 2] : [t1, t2];
    const P = (q: r.Vector, k: number) => q.add(n.multiply(k));
    const pts = [P(p0, a), P(p1, a), P(p1, -b), P(p0, -b)];
    const rect = r.assembleWire(pts.map((q, i) => r.makeLine(q, pts[(i + 1) % 4])));
    return new r.Sketch(rect, { defaultOrigin: plane.origin, defaultDirection: plane.zDir });
  }
  const ow = w.offset2D(t, "arc");
  return new r.Sketch(ow, { defaultOrigin: plane.origin, defaultDirection: plane.zDir });
}

/** Krajní body drátu, jsou-li všechny jeho hrany úsečky na jedné přímce (jinak null). */
function straightWire(w: r.Wire): [Vec3, Vec3] | null {
  const es = w.edges;
  if (!es.length || es.some((e) => e.geomType !== "LINE")) return null;
  const pts = es.flatMap((e) => [vec(e.startPoint), vec(e.endPoint)]);
  const a = pts[0];
  let b = a;
  for (const p of pts) if (V.len(V.sub(p, a)) > V.len(V.sub(b, a))) b = p;
  const L = V.len(V.sub(b, a));
  if (L < 1e-9) return null;
  const u = V.mul(V.sub(b, a), 1 / L);
  for (const p of pts) if (V.len(V.cross(V.sub(p, a), u)) > 1e-6) return null;
  return [a, b];
}

/** Tělesa složeného tvaru (po booleovské operaci může vzniknout více kusů). */
/** Složený tvar z více těles BEZ zániku vstupů (`r.makeCompound` vstupní tvary maže – tělesa dílu se ale dál používají). */
export function compoundOf(shapes: Shape[]): Shape {
  const oc = r.getOC();
  const builder = new oc.TopoDS_Builder();
  const compound = new oc.TopoDS_Compound();
  builder.MakeCompound(compound);
  for (const s of shapes) builder.Add(compound, s.wrapped);
  builder.delete();
  return r.cast(compound) as unknown as Shape;
}
/**
 * Nezávislá kopie tvaru (nové plochy, hrany i vrcholy). Tělesa dílu nesmějí sdílet topologii – rozdělením vzniklé poloviny
 * sdílejí plochu řezu a složený výsledek by ji počítal jen jednou (indexy ploch těles by pak nesouhlasily).
 */
export function deepCopy(s: Shape): Shape {
  const oc = r.getOC();
  const t = new oc.gp_Trsf();
  const b = new oc.BRepBuilderAPI_Transform(s.wrapped, t, true);
  try {
    return r.cast(b.Shape()) as unknown as Shape;
  } finally {
    b.delete();
    t.delete();
  }
}
export function solidsOf(s: Shape): Shape[] {
  const list = (s as unknown as { solids?: Shape[] }).solids;
  return list && list.length ? list : [s];
}
const corners = (s: Shape): Vec3[] => {
  const [[x0, y0, z0], [x1, y1, z1]] = s.boundingBox.bounds as [Vec3, Vec3];
  return [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): Vec3 => [x, y, z])));
};
const minProj = (s: Shape, o: Vec3, d: Vec3) => Math.min(...corners(s).map((c) => V.dot(V.sub(c, o), d)));
const maxProj = (s: Shape, o: Vec3, d: Vec3) => Math.max(...corners(s).map((c) => V.dot(V.sub(c, o), d)));
/** Kus nejblíže počátku ve směru d (pro „k dalšímu“). */
export function nearestSolid(parts: Shape, o: Vec3, d: Vec3): { solid: Shape; far: number } {
  let best: Shape | null = null;
  let bestT = Infinity;
  for (const sl of solidsOf(parts)) {
    const t = minProj(sl, o, d);
    if (t < bestT) {
      bestT = t;
      best = sl;
    }
  }
  if (!best) throw new Error(tr("Ve směru operace není žádné těleso."));
  return { solid: best, far: maxProj(best, o, d) };
}

export function needSketch(ctx: { sketches: Map<string, SketchF> }, id: string, role = "skica"): SketchF {
  const sk = ctx.sketches.get(id);
  if (!sk) throw new Error(tr("Chybí {0} – vyberte ji v parametrech.", role));
  return sk;
}

/** Uzavřené smyčky skici jako dráty v prostoru, s hloubkou vnoření (0 = vnější obrys, 1 = otvor…). */
export function sketchWires(sk: SketchF, plane: r.Plane = planeOf(sk.plane)): { wire: r.Wire; depth: number; area: number }[] {
  const { loops } = findLoops(sk.entities);
  if (!loops.length) throw new Error(tr("Skica „{0}“ neobsahuje uzavřený profil.", sk.name));
  return nestLoops(loops).map(({ loop, depth, area }) => {
    const d = loopDrawing(loop);
    if (!d) throw new Error(tr("Skica „{0}“ obsahuje neplatný profil.", sk.name));
    const s = d.sketchOnPlane(plane) as r.Sketch;
    if (!s.wire) throw new Error(tr("Skica „{0}“ obsahuje neplatný profil.", sk.name));
    return { wire: s.wire, depth, area };
  });
}

/**
 * Otevřená i uzavřená křivka skici (úsečky, oblouky, lomené čáry, tvary) jako jeden drát – dráha tažení. Jako dráha
 * (`asPath`) bez automatického uzavření lomených čar z textu (poly-close.ts pathEntities).
 */
export function sketchPathWire(sk: SketchF, asPath = true): r.Wire {
  const ents = asPath ? pathEntities(sk.entities) : sk.entities;
  const plane = planeOf(sk.plane);
  const W = (p: Vec2): Vec3 => vec(plane.toWorldCoords(p));
  const segs: Seg[] = [];
  const closedEdges: r.Edge[] = [];
  // Hladká křivka (spline) jako dráha = jedna B-spline hrana. Řetězec oblouků (jak se spline kreslí v profilu) má v navázání
  // oblouků skoky křivosti, po kterých tažení vytvoří sebeprotínající plochy a booleovská operace selže.
  const splines = ents.filter((e) => e.type === "spline" && !e.construction && e.points.length >= 2);
  const others = ents.filter((e) => !e.construction && e.type !== "point" && e.type !== "spline");
  if (splines.length === 1 && !others.length) {
    const e = splines[0] as Extract<typeof splines[number], { type: "spline" }>;
    if (isExact(e)) return r.assembleWire([sketchSplineEdge(e, plane)]); // tečny → přesná interpolace (GeomAPI_Interpolate)
    const pts = splinePoints(e.points, e.closed, 8).map(W);
    if (e.closed) pts.push(pts[0]);
    const edge = r.makeBSplineApproximation(pts, { tolerance: 1e-3, degMin: 3, degMax: 3 });
    return r.assembleWire([edge]);
  }
  for (const e of ents) {
    if (e.type === "line") {
      if (!e.construction) segs.push({ kind: "line", a: e.a, b: e.b });
    } else if (e.type === "arc") segs.push({ kind: "arc", a: e.a, m: e.b, b: e.c });
    else if (e.type === "polyline") {
      e.points.slice(1).forEach((p, i) => segs.push({ kind: "line", a: e.points[i], b: p }));
      if (e.closed && e.points.length > 2) segs.push({ kind: "line", a: e.points[e.points.length - 1], b: e.points[0] });
    } else if (e.type === "circle") {
      closedEdges.push(r.makeCircle(e.r, W([e.cx, e.cy]), vec(plane.zDir)));
    } else {
      const s = shapeSegs(e);
      if (s) segs.push(...s);
    }
  }
  if (closedEdges.length && !segs.length) {
    if (closedEdges.length > 1) throw new Error(tr("Dráha musí být jedna souvislá křivka."));
    return r.assembleWire(closedEdges);
  }
  if (!segs.length) throw new Error(tr("Skica dráhy „{0}“ je prázdná.", sk.name));
  const ordered = chainSegs(segs);
  const edges = ordered.map((s) => (s.kind === "line" ? r.makeLine(W(s.a), W(s.b)) : r.makeThreePointArc(W(s.a), W(s.m), W(s.b))));
  return r.assembleWire(edges);
}

/** Otevřená (nebo uzavřená) křivka skici jako seřazené 2D segmenty – pro žebro. */
export function sketchChain(sk: SketchF): Seg[] {
  const segs: Seg[] = [];
  for (const e of pathEntities(sk.entities)) {
    if (e.construction) continue;
    if (e.type === "line") segs.push({ kind: "line", a: e.a, b: e.b });
    else if (e.type === "arc") segs.push({ kind: "arc", a: e.a, m: e.b, b: e.c });
    else if (e.type === "polyline") {
      e.points.slice(1).forEach((p, i) => segs.push({ kind: "line", a: e.points[i], b: p }));
      if (e.closed && e.points.length > 2) segs.push({ kind: "line", a: e.points[e.points.length - 1], b: e.points[0] });
    }
  }
  if (!segs.length) throw new Error(tr("Skica „{0}“ musí obsahovat čáru (úsečku, lomenou čáru nebo oblouk).", sk.name));
  return chainSegs(segs);
}

const near2 = (p: Vec2, q: Vec2, eps = 1e-3) => Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;
const revSeg = (s: Seg): Seg => (s.kind === "line" ? { kind: "line", a: s.b, b: s.a } : { kind: "arc", a: s.b, m: s.m, b: s.a });

/** Seřadí segmenty do jedné souvislé křivky (začíná volným koncem, pokud existuje). */
export function chainSegs(segs: Seg[]): Seg[] {
  const ends = segs.flatMap((s) => [s.a, s.b]);
  const degree = (p: Vec2) => ends.filter((q) => near2(p, q)).length;
  let startIdx = 0;
  let flip = false;
  for (let i = 0; i < segs.length; i++) {
    if (degree(segs[i].a) === 1) {
      startIdx = i;
      flip = false;
      break;
    }
    if (degree(segs[i].b) === 1) {
      startIdx = i;
      flip = true;
      break;
    }
  }
  const used = new Array(segs.length).fill(false);
  const chain: Seg[] = [flip ? revSeg(segs[startIdx]) : segs[startIdx]];
  used[startIdx] = true;
  for (;;) {
    const end = chain[chain.length - 1].b;
    let found = false;
    for (let j = 0; j < segs.length; j++) {
      if (used[j]) continue;
      if (near2(segs[j].a, end)) chain.push(segs[j]);
      else if (near2(segs[j].b, end)) chain.push(revSeg(segs[j]));
      else continue;
      used[j] = true;
      found = true;
      break;
    }
    if (!found) break;
  }
  if (used.some((u) => !u)) throw new Error(tr("Dráha musí být jedna souvislá křivka (bez větvení a mezer)."));
  return chain;
}

export function combine(parts: { solid: Shape; depth: number }[]): Shape {
  let acc: Shape | null = null;
  for (const { solid, depth } of parts.sort((a, b) => a.depth - b.depth)) {
    if (!acc) acc = solid;
    else acc = depth % 2 === 0 ? acc.fuse(solid) : acc.cut(solid);
  }
  if (!acc) throw new Error(tr("Profil je prázdný."));
  return acc;
}

// ---------------- text ----------------

export const FONT_FAMILY = "MnRoboto";
let fontReady: Promise<void> | null = null;

/** Zaregistruje písmo pro prvek Text (v Node testech; v prohlížeči se načte /fonts/Roboto-Bold.ttf). */
export async function registerTextFont(data: ArrayBuffer | string) {
  await r.loadFont(data, FONT_FAMILY, true);
  fontReady = Promise.resolve();
}

function ensureFont(): Promise<void> {
  if (!fontReady) {
    fontReady = (async () => {
      const own = hostFont("Roboto-Bold.ttf"); // písmo od hostitele (CLI), jinak z webu
      if (own) return void (await r.loadFont(await own, FONT_FAMILY, true));
      if (typeof fetch !== "function" || typeof location === "undefined") throw new Error("no fetch");
      const res = await fetch(new URL("/fonts/Roboto-Bold.ttf", location.origin).toString());
      if (!res.ok) throw new Error("font");
      await r.loadFont(await res.arrayBuffer(), FONT_FAMILY, true);
    })();
    fontReady.catch(() => (fontReady = null));
  }
  return fontReady.catch(() => {
    throw new Error(tr("Písmo pro text se nepodařilo načíst – zkontrolujte připojení a zkuste to znovu."));
  });
}

// ---------------- díry a závity ----------------

/** Hloubka kuželového zahloubení. */
const csDepthOf = (csD: number, d: number, angle: number) => Math.max(0, (csD / 2 - d / 2) / Math.tan(((angle || 90) * Math.PI) / 360));

type HoleF = Extract<Feature, { type: "hole" }>;

/**
 * Průměr vrtání a „hlava“ díry (zahloubení; u závitové díry s `head` zahloubení + vrták + závit – hole-spec.ts) – z poloměru
 * hlavy se odvozuje krátký nástup nad zadaným bodem.
 */
function holeHead(f: HoleF): { kind: NonNullable<HoleF["kind"]>; head: HoleHead | null; d: number; headR: number; back: number } {
  const kind = holeKindOf(f);
  const head = holeHeadOf(f);
  let d = f.diameter;
  if (kind === "tapped") {
    const t = threadByName(f.thread);
    if (!t) throw new Error(tr("Neznámý závit „{0}“ – {1}.", f.thread ?? "", tr(THREAD_HINT)));
    d = tapDrillD(t, f.tapDrill, f.diameter); // tabulkový vrták / jádro D1 / zadaný průměr (hole-spec.ts)
    const pn = pitchNote(t); // stoupání mimo ISO 261 (M18×3) – ⚠, ne ticho (vlna 22, bod 22d)
    if (pn) noteFeatureWarning(pn, "thread.pitch-nonstandard");
    if (d >= t.d) throw new Error(tr("Vrták závitové díry Ø{0} musí být menší než závit {1} (Ø{2}).", fmtDrill(d), t.name, fmtDrill(t.d)));
    // JSON / starší zápis: průměr, který vypadá jako vrták z výkresu, se bez tapDrill „custom“ nepoužije – ohlásit, ne tiše zahodit
    if ((f.tapDrill ?? "table") === "table" && Math.abs(f.diameter - t.tap) > 5e-4 && Math.abs(f.diameter - t.d) > 5e-4 && drillFitsThread(f.diameter, t))
      noteFeatureWarning(tr("Průměr Ø{0} se u závitové díry {1} nepoužije – vrtá se tabulkový vrták Ø{2}; zadaný vrták: tapDrill custom (upravit … tapDrill=custom, formulář Vrták pro závit – Vlastní).", fmtDrill(f.diameter), t.name, fmtDrill(t.tap)));
  }
  if (!(d > 0)) throw new Error(tr("Průměr díry musí být kladný."));
  const rd = d / 2;
  const headR = head ? Math.max(rd, head.d / 2) : rd;
  // zahloubení menší než závit: závit by zasahoval do zahloubení (stavba proběhne, protokol ⚠)
  const low = headBelowThread(f);
  if (low && low.d > d) noteFeatureWarning(tr("Zahloubení Ø{0} je menší než závit {1} (Ø{2}) – závit zasahuje do zahloubení; zvětšete zahloubení nad Ø{2}.", fmtDrill(low.d), low.thread.name, fmtDrill(low.thread.d)));
  // starší závitová díra bez head s uloženým zahloubením: geometrie beze změny, ale ne potichu (hole-spec.ts staleHeadOf)
  const old = staleHeadOf(f);
  if (old) noteFeatureWarning(tr("Uložené zahloubení {0} se nevrtá – závitová díra nemá head (starší zápis). Zahloubit: upravit \"{1}\" head={2}; smazat: upravit \"{1}\" head=none", old.kind === "counterbore" ? `Ø${fmtDrill(old.d)}×${fmtDrill(old.depth)}` : tr("kuželové Ø{0}", fmtDrill(old.d)), f.name, old.kind));
  return { kind, head, d, headR, back: Math.max(headR, 0.5) };
}

/**
 * Nástroj jedné díry v bodě `at`, vrtané ve směru `dir` (jednotkový). `end.flat` = rovné dno (ukončení k ploše).
 * `strict` = bez nástupu nad bodem (přesně od bodu) – pro kontrolu, že díra ve směru vrtání opravdu zasáhne materiál.
 */
function holeToolAt(f: HoleF, body: Shape | null, at: Vec3, dir: Vec3, end: HoleReach, strict = false): Shape {
  return revolvedAlongAny(holeProfile(f, body, at, end, strict), dir, at);
}
type HoleReach = { through: boolean; depth: number; flat: boolean };
/** profil nástroje: poloměr a výška od bodu ve směru vrtání */
function holeProfile(f: HoleF, body: Shape | null, at: Vec3, end: HoleReach, strict = false): [number, number][] {
  const { head, d, back } = holeHead(f);
  const big = body ? bboxDiag(body) * 2 + V.len(V.sub(at, body.boundingBox.center as Vec3)) * 2 + 10 : 1000;
  const rd = d / 2;
  // Díra začíná v zadaném bodě a vrtá jen ve směru vrtání. Nad bodem se odebere jen krátký nástup (poloměr hlavy díry) –
  // čistý začátek na šikmé nebo válcové ploše; materiál dál nad bodem (protější stěna) zůstane. `bothWays` = skrz oběma směry.
  const B = f.bothWays && end.through ? big : strict ? 0 : back;
  const pts: [number, number][] = [[0, -B]];
  if (head?.kind === "counterbore") {
    if (!(head.d > d && head.depth > 0)) throw new Error(tr("Zahloubení musí mít větší průměr než díra a kladnou hloubku."));
    pts.push([head.d / 2, -B], [head.d / 2, head.depth], [rd, head.depth]);
  } else if (head?.kind === "countersink") {
    const csD = head.d;
    if (!(csD > d)) throw new Error(tr("Průměr kuželového zahloubení musí být větší než průměr díry."));
    const angle = Math.min(170, Math.max(30, head.angle));
    pts.push([csD / 2, -B], [csD / 2, 0], [rd, csDepthOf(csD, d, angle)]);
  } else pts.push([rd, -B]);
  if (end.through) pts.push([rd, big], [0, big]);
  else {
    if (!(end.depth > 0)) throw new Error(tr("Hloubka díry musí být kladná."));
    if (head?.kind === "counterbore" && end.depth <= head.depth) throw new Error(tr("Hloubka díry musí být větší než hloubka zahloubení."));
    const tip = holeTip(f); // null = ploché dno (tipAngle 180)
    if (!end.flat && f.tipAngle !== undefined && !tipAngleOk(f.tipAngle)) noteFeatureWarning(tr("Úhel hrotu {0}° je mimo 60–170° – použito {1}.", fmtDrill(f.tipAngle), tip === null ? tr("ploché dno") : `${fmtDrill(tip)}°`));
    pts.push([rd, end.depth], [0, end.flat || tip === null ? end.depth : end.depth + rd / Math.tan((tip * Math.PI) / 360)]);
  }
  // bez nástupu (strict) splývají dva body profilu zahloubení – nulová úsečka by jádro shodila
  return pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 1e-9);
}

/** Rotační profil (r, t) kolem +Z → natočený do libovolného jednotkového směru `dir`, posunutý do `at`. */
function revolvedAlongAny(profile: [number, number][], dir: Vec3, at: Vec3): Shape {
  let pen = r.draw(profile[0]);
  for (const p of profile.slice(1)) pen = pen.lineTo(p);
  let s = pen.close().sketchOnPlane("XZ").revolve([0, 0, 1]) as Shape;
  const z: Vec3 = [0, 0, 1];
  const c = V.dot(z, dir);
  if (c < -0.999999) s = s.rotate(180, [0, 0, 0], [1, 0, 0]);
  else if (c < 0.999999) {
    const ax = V.norm(V.cross(z, dir));
    s = s.rotate((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI, [0, 0, 0], ax);
  }
  return s.translate(at);
}

/**
 * Začíná díra uvnitř materiálu? Vrták pak odebere i materiál nad bodem (nástup v délce poloměru hlavy) – vrátí upozornění.
 * Zkouší se bod těsně nad začátkem: na ploše (rovné, šikmé i válcové) je ve vzduchu, uvnitř tělesa má od něj vzdálenost 0.
 */
function holeStartInside(f: HoleF, ctx: Ctx, body: Shape): string | null {
  const rc = rctx(ctx);
  const h = holeHead(f);
  const pts: Vec3[] = f.points?.length ? f.points.map((p) => pointOf(rc, p, tr("bod díry"))) : [f.position];
  const d: Vec3 = f.dirDef ? resolveDirection(rc, f.dirDef, { normal: axisVec(f.axis) }) : axisVec(f.axis);
  const up = f.flip ? V.mul(d, -1) : d; // proti směru vrtání
  const lift = holeLift(h.back);
  const solids = solidsOf(body); // „uvnitř“ pozná jádro jen u objemového tělesa, ne u složeného tvaru
  if (startsInAir(solids, pts, up, lift)) return null; // MO28-105: rychlý důkaz z povrchu; jinak rozhodne těleso bod po bodu
  const inside = pts.filter((at) => {
    try {
      return solids.some((s) => r.measureDistanceBetween(r.makeVertex(V.add(at, V.mul(up, lift))) as unknown as Shape, s) < 1e-7);
    } catch (bug0) {
      noteBug(bug0, "build.inside");
      return false; // vzdálenost nejde změřit – bez upozornění, tvar díry se nemění
    }
  });
  return inside.length ? startInsideText(inside[0], h.back) : null;
}
/** kousek nad zadaným bodem, kde se zkouší, jestli díra začíná ve vzduchu */
const holeLift = (back: number) => Math.min(0.2, back / 4);
const startInsideText = (at: Vec3, back: number) =>
  tr("Bod díry [{0}] leží uvnitř materiálu – díra odebrala i {1} mm nad ním. Zadejte bod na povrchu, odkud se vrtá; při vrtání zespodu obraťte směr (směr 0 0 1).", at.map(fmtDrill).join("; "), fmtDrill(back));

/**
 * Díra pro společný řez (w28rychlost/hole-batch.ts): nástroj, účinek a hlášky, jaké by dala stavba po jedné. `null` = díra závisí na
 * mezistavu tělesa nebo na něj působí tak, že se účinek předem říct nedá. Místo díry se v rozboru zabere v obou případech – mimo
 * něj ani díra postavená samostatně těleso nezmění, takže rozbor platí dál.
 */
type BatchHole = { f: PlainF & Feature; tool: Shape; effect: HoleEffect; toolVolume: number; notes: string[]; code?: string };
/** díra, jejíž poloha, směr i konec jsou dané čísly */
type RoundF = Extract<Feature, { type: "cylinder" }>;
type PlainF = HoleF | RoundF;
const plainHole = (f: Feature): f is PlainF & Feature =>
  // odebraný válec v ose (textem `válec 8 40 … odebrat`) se řeže a kontroluje stejně jako díra bez dna
  (f.type === "cylinder" && !f.suppressed && f.mode === "cut" && !f.dirDef && !f.positionRef && f.radius > 0 && f.height > 0) ||
  (f.type === "hole" && !f.suppressed && !f.dirDef && (!f.points?.length || f.points.every((p) => p.kind === "xyz")) && (!f.end || f.end.kind === "blind" || f.end.kind === "throughAll"));
/** válec odebraný od tělesa: nástroj i účinek jako u díry, jen bez nástupu nad bodem */
function batchRound(f: RoundF & Feature, plan: HolePlan): BatchHole | null {
  const profile: [number, number][] = [[0, 0], [f.radius, 0], [f.radius, f.height], [0, f.height]];
  const effect = holeEffect(plan, profile, f.position, 1, 0);
  plan.taken.push(holeCircle(plan, profile, f.position));
  const toolVolume = Math.PI * f.radius * f.radius * f.height;
  if (!effect || !(effect.removed > 2e-3 * toolVolume)) return null;
  return { f, tool: r.makeCylinder(f.radius, f.height, f.position, axisVec(f.axis)), effect, toolVolume, notes: [] };
}
function batchHole(f: PlainF & Feature, plan: HolePlan, ctx: Ctx): BatchHole | null {
  if (f.type === "cylinder") return batchRound(f, plan);
  let tool: Shape | null = null;
  let ok = false;
  try {
    takeFeatureNotes();
    takeFeatureNoteCode();
    const { headR, back } = holeHead(f);
    const at = f.points?.length ? f.points.map((p) => pointOf(rctx(ctx), p, tr("bod díry"))) : [f.position];
    const reach: HoleReach = { through: (f.end?.kind ?? (f.depth > 0 ? "blind" : "throughAll")) === "throughAll", depth: f.depth, flat: false };
    const effect: HoleEffect = { removed: 0, faces: 0 };
    let inside: Vec3 | null = null;
    let known = true;
    for (const p of at) {
      const profile = holeProfile(f, ctx.body, p, reach);
      const e = holeEffect(plan, profile, p, f.flip ? 1 : -1, holeLift(back));
      plan.taken.push(holeCircle(plan, profile, p));
      known &&= !!e;
      if (!e) continue;
      effect.removed += e.removed;
      effect.faces += e.faces;
      if (e.inside) inside ??= p;
    }
    if (!known) return null;
    // úbytek jen v rozsahu nástupu nad bodem (nebo žádný) posuzuje stavba po jedné
    if (!(effect.removed > at.length * Math.PI * headR * headR * back * 1.001 + 1e-9)) return null;
    tool = holeTools(f, ctx);
    if (inside && !f.bothWays) noteFeatureWarning(startInsideText(inside, back), "hole.start-inside");
    const toolVolume = Math.abs(volumeOf(tool));
    if (!(effect.removed > 2e-3 * toolVolume && effect.removed <= toolVolume * (1 + 1e-6))) return null;
    ok = true;
    return { f, tool, effect, toolVolume, notes: takeFeatureNotes(), code: takeFeatureNoteCode() };
  } finally {
    if (!ok) tool?.delete();
  }
}

/** Všechny díry prvku (více poloh), s ukončením slepá / skrz / k dalšímu / k ploše. */
function holeTools(f: HoleF, ctx: Ctx, strict = false): Shape {
  // R11 (vlna 24, kolo 4 – OPP1-8): třída závitu díry zadaná vlastností (upravit … threadClass=, JSON) prochází stejnou
  // validací ISO 965 jako příkaz díra / závit – „9Z“ je chyba prvku, ne popis „M8-9Z“ na výkrese
  const ce = f.kind === "tapped" && f.threadClass?.trim() ? threadClassError(f.threadClass.trim(), true) : null;
  if (ce) throw new Error(ce);
  const rc = rctx(ctx);
  const body = ctx.body;
  const pts: Vec3[] = f.points?.length ? f.points.map((p) => pointOf(rc, p, tr("bod díry"))) : [f.position];
  let dir: Vec3;
  if (f.dirDef) {
    const d = resolveDirection(rc, f.dirDef, { normal: axisVec(f.axis) });
    dir = f.flip ? d : V.mul(d, -1); // výchozí: vrtání proti směru (shora dolů)
  } else dir = axisVec(f.axis).map((v) => (f.flip ? v : -v)) as Vec3;
  const end = f.end ?? (f.depth > 0 ? { kind: "blind" as const } : { kind: "throughAll" as const });
  const tools = pts.map((at) => {
    if (end.kind === "blind") return holeToolAt(f, body, at, dir, { through: false, depth: f.depth, flat: false }, strict);
    if (end.kind === "throughAll") return holeToolAt(f, body, at, dir, { through: true, depth: 0, flat: false }, strict);
    if (end.kind === "toVertex") {
      const p = pointOf(rc, end.ref, tr("cílový bod díry"));
      const t = V.dot(V.sub(p, at), dir);
      if (!(t > 1e-6)) throw new Error(tr("Cílový bod neleží ve směru vrtání (zkuste obrátit směr)."));
      return holeToolAt(f, body, at, dir, { through: false, depth: t, flat: true }, strict);
    }
    if (end.kind === "toFace" || end.kind === "offsetFromFace") {
      const g = resolveRef(rc, end.ref);
      if (!g.plane || g.radius) throw new Error(tr("Ukončení díry „k ploše“ vyžaduje rovinnou plochu nebo pomocnou rovinu."));
      const n = g.plane.normal;
      const den = V.dot(dir, n);
      if (Math.abs(den) < 1e-9) throw new Error(tr("Cílová plocha je rovnoběžná s osou díry."));
      const off = end.kind === "offsetFromFace" ? end.d : (end.offset ?? 0);
      const o2 = V.add(g.plane.origin, V.mul(n, off * (den > 0 ? -1 : 1)));
      const t = V.dot(V.sub(o2, at), n) / den;
      if (!(t > 1e-6)) throw new Error(tr("Cílová plocha neleží ve směru vrtání (zkuste obrátit směr)."));
      return holeToolAt(f, body, at, dir, { through: false, depth: t, flat: true }, strict);
    }
    // k dalšímu / k tělesu (jako u vysunutí): díra projde první stěnou tělesa ve směru vrtání a skončí za ní
    if (!body) throw new Error(end.kind === "toBody" ? tr("Ukončení „k tělesu“ potřebuje těleso.") : tr("Ukončení „k dalšímu“ potřebuje těleso."));
    const T = holeToolAt(f, body, at, dir, { through: true, depth: 0, flat: false }, strict);
    const inside = T.intersect(body);
    return nearestSolid(inside, at, dir).solid;
  });
  return joinApart(tools) ?? tools.reduce((a, b) => a.fuse(b));
}

/**
 * Profil (r, t) zjednodušeného modelovaného závitu: soustava V-drážek (bez stoupání – vizuálně i hmotnostně odpovídá závitu).
 * Vnější: prstenec vně válce Ø d s drážkami dovnitř. Vnitřní (v díře Ø jádra): jádro uvnitř díry s drážkami ven (do materiálu).
 */
export function threadProfile(t: { d: number; pitch: number }, length: number, internal = false): [number, number][] {
  const n = Math.max(1, Math.round(length / t.pitch));
  const P = length / n;
  const R = t.d / 2;
  const rmin = R - 0.6134 * t.pitch;
  if (internal) {
    // nástroj od osy po zuby: valley rmin (ve vzduchu díry), špička R (v materiálu)
    const pts: [number, number][] = [[0, 0], [0, length], [rmin, length]];
    for (let k = n - 1; k >= 0; k--) pts.push([R, k * P + P / 2], [rmin, k * P]);
    return pts;
  }
  const Rout = R + t.pitch + 1;
  const pts: [number, number][] = [[Rout, 0], [Rout, length], [R, length]];
  for (let k = n - 1; k >= 0; k--) pts.push([rmin, k * P + P / 2], [R, k * P]);
  return pts;
}

export const THREAD_HINT = "zadejte M2 až M100, hrubé nebo jemné stoupání (např. M18×1,5); jiný průměr se stoupáním (M110×3)";

/**
 * Modelovaný závit: soustružené V-drážky (vizuálně i hmotnostně odpovídá závitu), nebo s `helix` skutečná šroubovice
 * z označení – stejné jádro a stejná čísla jako Tažení po šroubovici s `thread=` (feat/thread-helix.ts `threadHelixTool`).
 * Hlavní stavba prvku je v feat/refs-more.ts (poloha a osa odkazem); tato cesta slouží nástroji pro pole / zrcadlení.
 */
function threadTool(f: Extract<Feature, { type: "thread" }>, body: Shape | null): Shape {
  const t = threadByName(f.designation);
  if (!t) throw new Error(tr("Neznámý závit „{0}“ – {1}.", f.designation, tr(THREAD_HINT)));
  if (!(f.length > 0)) throw new Error(tr("Délka závitu musí být kladná."));
  if (f.helix) return threadHelixTool(f, t, body, f.position, axisVec(f.axis));
  return revolved(threadProfile(t, f.length, f.internal), f.axis, f.position);
}

type ExtrudeF = Extract<Feature, { type: "extrude" }>;

/**
 * Vysunutí se všemi způsoby zadání: začátek (rovina skici / odsazení / od plochy / od vrcholu), směr (normála / osa /
 * hrana / 2 body / normála plochy / vektor / úhel), ukončení (na vzdálenost / skrz vše / k dalšímu / k vrcholu /
 * k ploše / odsazeně od plochy / k tělesu / střední rovina), nezávislý druhý směr, tenká stěna, úkos, kroucení, měřítko konce.
 */
function extrudeTool(f: ExtrudeF, ctx: Ctx): Shape {
  const sk = buildSketch(needSketch(ctx, f.sketchId), f.curves);
  const rc = rctx(ctx);
  let plane = planeOf(sk.plane);
  const n0 = V.norm(vec(plane.zDir));
  const xDir = vec(plane.xDir);
  const origin0 = vec(plane.origin);
  // začátek
  let shift = 0;
  if (f.from?.kind === "offset") shift = f.from.d;
  else if (f.from?.kind === "face" || f.from?.kind === "vertex") shift = V.dot(V.sub(pointOf(rc, f.from.ref, f.from.kind === "face" ? tr("plochu začátku") : tr("vrchol začátku")), origin0), n0);
  const shiftV = V.mul(n0, shift);
  if (shift) plane = plane.translate(shiftV);
  const origin = V.add(origin0, shiftV);
  // směr
  const dirV = resolveDirection(rc, f.dir, { normal: n0, xDir });
  if (Math.abs(V.dot(dirV, n0)) < 1e-6) throw new Error(tr("Směr vysunutí nesmí ležet v rovině skici."));
  // „sklon a [k +X]“ + obráceně: na druhou stranu skici, strana sklonu zůstane (zrcadlení přes rovinu skici); jinak celý směr opačně
  const d1 = !f.reverse ? dirV : f.dir?.kind === "angle" && (f.dir.toward || f.dir.keepSide) ? V.sub(dirV, V.mul(n0, 2 * V.dot(dirV, n0))) : V.mul(dirV, -1);
  const ext1: Extent = f.extent ?? (f.symmetric ? { kind: "midPlane", d: f.distance } : { kind: "blind", d: f.distance });
  const sketch = () => profileSketch(sk, plane, { outerOnly: f.outerOnly, thin: f.thin }, shiftV);
  const body = ctx.body;
  const big = body ? bboxDiag(body) * 2 + V.len(V.sub(origin, body.boundingBox.center as Vec3)) * 2 + 10 : 1000;
  const draft = f.draftAngle ?? 0;
  // „výška“: vzdálenost na vzdálenost / střední rovina se měří kolmo na rovinu skici, ne podél šikmého směru
  const along = (d: number) => (f.normalHeight ? d / tiltCos(dirV, n0) : d);
  const drafting = Math.abs(draft) > 1e-6;
  // úkos „skrz“ / „k dalšímu“: nástroj jen kousek za těleso (dlouhý by se při úkosu dovnitř zúžil do ztracena), aspoň za břit – extrude-draft.ts
  const reach = (dir: Vec3, bounds = body?.boundingBox.bounds as [Vec3, Vec3] | undefined): number => {
    if (!drafting || !bounds) return big;
    const t = throughLength(bounds, origin, dir, n0);
    if (t === null) throw new Error(tr("Ve směru vysunutí za rovinou skici není těleso – nástroj míří od tělesa (zkuste Opačný směr / „obráceně“)."));
    return Math.max(t, (Math.max(0, f.draftLand ?? 0) + 1) / tiltCos(dir, n0));
  };

  const side = (dir: Vec3, ext: Extent): Shape => {
    const blind = (dist: number, back?: number): Shape => {
      if (!(dist > 1e-9)) throw new Error(tr("Vzdálenost vysunutí musí být kladná."));
      if (drafting) {
        if (f.thin) throw new Error(tr("Úkos a tenkou stěnu nelze kombinovat."));
        const wires = sketchWires(sk, plane).filter((w) => !f.outerOnly || w.depth === 0);
        return draftedExtrusion(wires, { dir, n0, dist, back, draft, land: f.draftLand, sharp: f.draftCorners === "sharp" });
      }
      const opts: { extrusionDirection: Vec3; twistAngle?: number; extrusionProfile?: { profile: "linear"; endFactor: number } } = { extrusionDirection: dir };
      if (f.twist) opts.twistAngle = f.twist;
      if (f.endScale && Math.abs(f.endScale - 1) > 1e-9) opts.extrusionProfile = { profile: "linear", endFactor: f.endScale };
      return sketch().extrude(dist, opts) as Shape;
    };
    switch (ext.kind) {
      case "blind":
        return blind(along(ext.d));
      case "midPlane":
        // úkos (nový – text / formulář uloží draftCorners): obrys skici zůstane v rovině skici, obě poloviny se od ní odsazují;
        // starší dokumenty bez draftCorners beze změny (úkos od spodního konce posunutého nástroje)
        if (drafting && f.draftCorners) return blind(along(ext.d) / 2, along(ext.d) / 2);
        return blind(along(ext.d)).translate(V.mul(dir, -along(ext.d) / 2)) as Shape;
      case "throughAll":
        return blind(reach(dir));
      case "toVertex": {
        const p = pointOf(rc, ext.ref, tr("vrchol ukončení"));
        // „výška kolmo“ (text k vrcholu u šikmého směru): po rovinu rovnoběžnou se skicou přes bod; jinak průmět do směru (starší dokumenty)
        const t = f.normalHeight ? V.dot(V.sub(p, origin), n0) / V.dot(dir, n0) : V.dot(V.sub(p, origin), dir);
        if (!(t > 1e-6)) throw new Error(tr("Vybraný bod neleží před rovinou skici ve směru vysunutí (zkuste Opačný směr)."));
        return blind(t);
      }
      case "toFace":
      case "offsetFromFace": {
        const off = ext.kind === "toFace" ? (ext.offset ?? 0) : ext.d;
        const g = resolveRef(rc, ext.ref);
        if (g.plane && !g.radius) {
          // rovinná plocha / pomocná rovina: přesně rovinným řezem (platí i pro šikmou plochu)
          const nn = g.plane.normal;
          const den = V.dot(dir, nn);
          if (Math.abs(den) < 1e-9) throw new Error(tr("Cílová plocha je rovnoběžná se směrem vysunutí."));
          const toward = V.mul(nn, den > 0 ? -1 : 1); // normála mířící zpět k profilu
          const o2 = V.add(g.plane.origin, V.mul(toward, off));
          const tC = V.dot(V.sub(o2, origin), nn) / den;
          if (!(tC > 1e-6)) throw new Error(tr("Cílová plocha neleží před rovinou skici ve směru vysunutí (zkuste Opačný směr)."));
          // úkos: rovina rovnoběžná se skicou = přesně výška; šikmá = nástroj jen kousek za rovinu (dlouhý by se zúžil do ztracena)
          if (drafting && Math.abs(Math.abs(V.dot(nn, n0)) - 1) < 1e-9) return blind(tC);
          const T = blind(drafting ? planeReach(wireBounds(sketchWires(sk, plane).map((w) => w.wire)), o2, nn, dir, n0, draft) : big);
          const res = T.split(new r.Plane(o2, V.perp(nn), nn));
          const keep = asShape(V.dot(V.sub(origin, o2), nn) >= 0 ? res.positive : res.negative);
          if (!keep) throw new Error(tr("Vysunutí k ploše nevytvořilo těleso."));
          return keep;
        }
        if (off) throw new Error(tr("Odsazení lze použít jen u rovinné plochy nebo pomocné roviny."));
        if (drafting) throw new Error(tr("Úkos nelze kombinovat s ukončením k zakřivené ploše – použijte rovinnou plochu, pomocnou rovinu nebo „k dalšímu“."));
        if (!body || ext.ref.kind !== "face") throw new Error(tr("Vyberte plochu tělesa."));
        const i = entityIndex(body, "face", ext.ref.index, ext.ref.sig);
        try {
          return sketch().extrudeUntil(body.faces[i], { extrusionDirection: dir }) as Shape;
        } catch {
          throw new Error(tr("Vysunutí k zakřivené ploše se nezdařilo – plocha musí celý profil zakrýt. Zkuste „K dalšímu“ nebo rovinnou plochu."));
        }
      }
      case "toNext":
      case "toBody": {
        if (!body) throw new Error(tr("Ukončení „k dalšímu“ potřebuje stávající těleso."));
        const removing = f.mode === "cut" || f.mode === "intersect";
        const pick = (T: Shape) => nearestSolid(removing ? T.intersect(body) : T.cut(body), origin, dir);
        const near = pick(drafting ? (sketch().extrude(big, { extrusionDirection: dir }) as Shape) : blind(big));
        if (!removing && near.far > big * 0.95) throw new Error(tr("Ve směru vysunutí není další plocha tělesa (použijte Na vzdálenost nebo Skrz vše)."));
        // úkos: hloubku najde rovný nástroj, nástroj s úkosem pak končí kousek za nalezenou stěnou
        return drafting ? pick(blind(reach(dir, near.solid.boundingBox.bounds as [Vec3, Vec3]))).solid : near.solid;
      }
    }
  };
  let tool = side(d1, ext1);
  if (f.extent2) tool = tool.fuse(side(V.mul(d1, -1), f.extent2));
  return tool;
}

type RevolveF = Extract<Feature, { type: "revolve" }>;

/** Rotace: osa 8 způsoby, úhel v jednom / obou směrech / symetricky, tenká stěna. */
function revolveTool(f: RevolveF, ctx: Ctx): Shape {
  const sk = buildSketch(needSketch(ctx, f.sketchId), f.curves);
  const rc = rctx(ctx);
  const plane = planeOf(sk.plane);
  const ax = resolveAxis(rc, f.axisDef, sk, f.axis);
  const prof = () => profileSketch(sk, plane, { thin: f.thin });
  // A4: úhel mimo (0; 360] se tiše neořezává (−360 dříve dalo 0,01° a jiný objem) – odmítnout s vysvětlením
  for (const [w, a] of [[tr("Úhel"), f.angle], [tr("Úhel (směr 2)"), f.angle2 ?? 0]] as const)
    if (!Number.isFinite(a) || a < 0 || a > 360) throw new Error(tr("{0} rotace {1}° je mimo rozsah 0–360° – pro opačný směr použijte volbu Směr nebo jinou osu.", w, a));
  // UK27: osa kolmá na rovinu skici otočí profil sám v sobě – vznikla „platná“ plocha s objemem 0 (skica XZ + „osa Y“ = osa modelu)
  const nz = plane.zDir;
  if (Math.abs(nz.x * ax.dir[0] + nz.y * ax.dir[1] + nz.z * ax.dir[2]) > 0.9999 * Math.hypot(...ax.dir))
    throw new Error(tr("Osa rotace je kolmá na rovinu skici – těleso by nemělo objem. Zvolte osu ležící v rovině skici (bez volby osy se použije svislá osa Y skici)."));
  const a1 = Math.max(0.01, Math.min(360, f.angle || 360));
  const rev = (dir: Vec3, angle: number) => {
    try {
      return prof().revolve(dir, { origin: ax.origin, angle }) as Shape;
    } catch (e) {
      // MO28-02: jádro hlásí jen číslo výjimky; nejčastější příčina (profil přes osu skici) má říct, co změnit
      const used = f.curves?.length ? sk.entities.filter((x) => f.curves!.includes(x.id)) : sk.entities;
      if (!f.axisDef && crossesAxis(used, f.axis)) throw new Error(tr("Profil leží na obou stranách osy rotace, těleso by se protlo samo se sebou. V poli Osa zvolte osu, kterou profil neprotíná."));
      throw e;
    }
  };
  let s = rev(ax.dir, a1);
  if (f.symmetric && a1 < 360) s = s.rotate(-a1 / 2, ax.origin, ax.dir) as Shape;
  else if (f.angle2 && f.angle2 > 0 && a1 < 360) s = s.fuse(rev(V.mul(ax.dir, -1), Math.min(360 - a1, f.angle2)));
  return s;
}

/** Nástrojové těleso prvku (pro pole/zrcadlení) — null u prvků, které nástroj nemají. */
async function toolOf(f: Feature, ctx: Ctx): Promise<Shape | null> {
  switch (f.type) {
    case "extrude":
      return extrudeTool(f, ctx);
    case "revolve":
      return revolveTool(f, ctx);
    case "sweep": {
      const prof = buildSketch(needSketch(ctx, f.profileId, tr("skica profilu")), f.curves);
      const path = needSketch(ctx, f.pathId, tr("skica dráhy"));
      if (prof.id === path.id) throw new Error(tr("Profil a dráha musí být dvě různé skici."));
      const spine = sketchPathWire(path);
      return combine(
        sketchWires(prof).map(({ wire, depth }) => {
          const s = r.genericSweep(wire, spine, { frenet: f.frenet, transitionMode: "right" }) as Shape;
          return { solid: s, depth };
        }),
      );
    }
    case "loft": {
      if (f.sketchIds.length < 2) throw new Error(tr("Šablonování potřebuje alespoň dvě skici (profily)."));
      const sets = f.sketchIds.map((id, k) => sketchWires(needSketch(ctx, id, `skica ${k + 1}`)));
      const outer = sets.map((ws) => ws.filter((w) => w.depth === 0).sort((a, b) => b.area - a.area)[0]?.wire);
      if (outer.some((w) => !w)) throw new Error(tr("Každá skica musí mít uzavřený vnější profil."));
      let s = r.loft(outer as r.Wire[], { ruled: f.ruled }) as Shape;
      // otvory: jen pokud mají všechny skici stejný počet
      const holes = sets.map((ws) => ws.filter((w) => w.depth === 1).sort((a, b) => b.area - a.area));
      if (holes[0].length && holes.every((h) => h.length === holes[0].length)) {
        for (let k = 0; k < holes[0].length; k++) s = s.cut(r.loft(holes.map((h) => h[k].wire), { ruled: f.ruled }));
      }
      return s;
    }
    case "box": {
      const [w, h, d] = f.size;
      if (!(w > 0 && h > 0 && d > 0)) throw new Error(tr("Rozměry musí být kladné."));
      const [x, y, z] = f.position;
      const c1: Vec3 = f.centered ? [x - w / 2, y - h / 2, z - d / 2] : [x, y, z];
      return r.makeBox(c1, [c1[0] + w, c1[1] + h, c1[2] + d]);
    }
    case "cylinder":
      if (!(f.radius > 0 && f.height > 0)) throw new Error(tr("Rozměry musí být kladné."));
      return r.makeCylinder(f.radius, f.height, f.position, axisVec(f.axis));
    case "sphere":
      if (!(f.radius > 0)) throw new Error(tr("Poloměr musí být kladný."));
      return r.makeSphere(f.radius).translate(f.position);
    case "cone":
      if (!(f.height > 0) || f.radius1 < 0 || f.radius2 < 0 || f.radius1 + f.radius2 <= 0) throw new Error(tr("Neplatné rozměry kuželu."));
      return revolved(
        [[0, 0], [Math.max(f.radius1, 1e-4), 0], [Math.max(f.radius2, 1e-4), f.height], [0, f.height]],
        f.axis,
        f.position,
      );
    case "tube": {
      if (!(f.outer > f.inner && f.inner >= 0 && f.height > 0)) throw new Error(tr("Vnější průměr musí být větší než vnitřní."));
      let t = r.makeCylinder(f.outer / 2, f.height) as Shape;
      if (f.inner > 0) t = t.cut(r.makeCylinder(f.inner / 2, f.height));
      return oriented(t, f.axis, f.position);
    }
    case "hole":
      return holeTools(f, ctx);
    case "thread": {
      const pn = pitchNote(threadByName(f.designation)); // stoupání mimo ISO 261 – ⚠ i u kosmetického závitu (22d)
      if (pn) noteFeatureWarning(pn, "thread.pitch-nonstandard");
      return f.modeled ? threadTool(f, ctx.body) : null;
    }
    case "text": {
      if (!f.text.trim()) throw new Error(tr("Zadejte text."));
      if (!(f.height > 0 && f.depth > 0)) throw new Error(tr("Výška písma a hloubka musí být kladné."));
      await ensureFont();
      let d = r.drawText(f.text, { fontSize: f.height, fontFamily: FONT_FAMILY });
      const c = d.boundingBox.center;
      d = d.translate(-c[0], -c[1]);
      if (f.angle) d = d.rotate(f.angle, [0, 0]);
      d = d.translate(f.position[0], f.position[1]);
      const plane = planeOf(f.plane);
      // gravírování jde proti normále roviny (do materiálu), vystouplý text po normále
      const s = d.sketchOnPlane(plane).extrude(f.mode === "cut" ? -f.depth : f.depth) as Shape;
      return s;
    }
    case "spring":
      return springSolid(f);
    default:
      return null;
  }
}

function modeOf(f: Feature): BoolMode {
  if (f.type === "hole" || f.type === "thread") return "cut";
  return "mode" in f ? f.mode : "add";
}

export function edgeFilter(body: Shape, edges: number[] | "all") {
  if (edges === "all") return null;
  const all = body.edges;
  const picked = edges.map((i) => all[i]).filter(Boolean);
  if (!picked.length) throw new Error(tr("Vyberte hrany v modelu."));
  return picked;
}

/** Rovina kolmá na osu (XY ⟂ Z, XZ ⟂ Y, YZ ⟂ X) posunutá o `offset` v kladném směru osy. */
export function axisPlane(name: PlaneName, offset: number): r.Plane {
  if (name === "XY") return new r.Plane([0, 0, offset], [1, 0, 0], [0, 0, 1]);
  if (name === "XZ") return new r.Plane([0, offset, 0], [1, 0, 0], [0, 1, 0]);
  return new r.Plane([offset, 0, 0], [0, 1, 0], [1, 0, 0]);
}

function asShape(s: unknown): Shape | null {
  return s ? (s as Shape) : null;
}

/** Vrátí výsledné těleso po prvek `untilIndex` (vč.) + stav prvků. Proměnné, vazby a aktivní stav se uplatní předem. */
export type Resolved = NonNullable<BuildResult["resolved"]>;

/** Průběh stavby: právě počítaný prvek (index od 0) z celkového počtu; `phase: "mesh"` = závěrečný výpočet sítě. */
export type BuildProgress = { index: number; total: number; id?: string; name?: string; type?: string; phase: "feature" | "mesh" };
export type BuildProgressFn = (p: BuildProgress) => void;

/** Těleso dílu s názvem (více těles): první v seznamu je aktivní. */
export type NamedBody = { name: string; shape: Shape };

// ── mezipaměť stavby ──────────────────────────────────────────────────────────────────────────────────────────────
// Stav po prvcích, jejichž výpočet trval déle. Další stavba dokumentu se stejným začátkem historie (přidaný prvek na konci,
// úprava posledního prvku, návrat v historii, opakovaná stavba téhož dokumentu) začne od posledního shodného stavu místo od
// nuly. Tvary se po vzniku nemění, proto stačí držet jejich kopie (kopie = další odkaz na tutéž geometrii, levné).
type ToolEntry = { tool: Shape; mode: BoolMode };
export type Checkpoint = {
  /** počet prvků, po kterých stav platí */
  n: number;
  ms: number;
  body: Shape | null;
  bodySig: ShapeSignature | null;
  others: [string, Shape][];
  activeName: string;
  sketches: [string, SketchF][];
  tools: [string, ToolEntry][];
  status: FeatureStatus[];
  features: Feature[];
  resolved: Resolved;
  /** VE28-08: stav ze souboru – bez nástrojových těles prvků (w28rychlost/ready-step.ts) */
  ready?: true;
};
type Chain = { docKey: string; keys: string[]; points: Checkpoint[]; used: number };
const CHAIN_MAX = 3; // model, výkres (závity zjednodušeně) a jeden další dokument vedle sebe
/** LT28-20: navíc zůstanou díly stavěné déle než vteřinu – v zakázce s více díly je drobný nýt nesmí vytlačit */
export const SLOW = { ms: 1000, max: 8 };
const CHECKPOINT_MIN_MS = 0; // stav se ukládá po každém prvku (kopie tvaru je jen další odkaz); počet stavů hlídá CHECKPOINT_MAX
const CHECKPOINT_MAX = 24;
let chains: Chain[] = [];
let chainClock = 0;
/** celý postup dílu tak, jak ho rozlišuje mezipaměť stavby, a jeho poslední stav (když ho drží) */
export function lastStep(input: CadDoc): { docKey: string; keys: string[]; point?: Checkpoint } {
  const { doc } = resolveDoc(input);
  const [docKey, keys] = [docKeyOf(doc), doc.features.slice(0, rollIndex(doc.features)).map((f) => JSON.stringify(f))];
  const c = chains.find((x) => x.docKey === docKey && x.keys.length >= keys.length && keys.every((k, i) => k === x.keys[i]));
  return { docKey, keys, point: c?.points.find((p) => p.n === keys.length) };
}

/** Stavy v mezipaměti mají vlastní obaly OCCT pro tělesa i nástroje. */
function disposeCheckpoint(p: Checkpoint): void {
  p.body?.delete();
  for (const [, shape] of p.others) shape.delete();
  for (const [, entry] of p.tools) entry.tool.delete();
}

/** Zahodí mezipaměť stavby (testy, uvolnění paměti). */
export function clearBuildCache() {
  forgetFinal();
  slowResults = [];
  chains = [];
  lastDocResult = null;
}
/** stavba kratší než tohle se po výměně jádra udělá znovu (ms) */
export const carryLimit = { minMs: 3000 };
/**
 * Mezipaměť stavby přes výměnu jádra (w28motor/carry-shapes.ts): volá se před zahozením starého jádra, vrácená funkce ji obnoví
 * v novém. Stavy s ⚠ nebo ✗ se nepřenášejí – jejich nález drží odkaz na původní těleso.
 */
export function carryBuildCache(): (() => void) | null {
  const clean = (p: Checkpoint) => p.status.every((s) => s.ok && !s.warning);
  const kept = chains.map((c) => ({ ...c, points: c.points.filter(clean) })).filter((c) => c.points.reduce((ms, p) => ms + p.ms, 0) >= carryLimit.minMs);
  if (!kept.length) return null;
  const last = lastDocResult && lastDocResult.res.ms >= carryLimit.minMs && lastDocResult.res.status.every((s) => s.ok && !s.warning) ? lastDocResult : null;
  const shapes: Shape[] = last?.res.body ? [last.res.body] : [];
  for (const c of kept) for (const p of c.points) shapes.push(...(p.body ? [p.body] : []), ...p.others.map(([, s]) => s), ...p.tools.map(([, t]) => t.tool));
  const load = packShapes(shapes);
  if (!load) return null;
  return () => {
    const it = load().values();
    const next = () => it.next().value as Shape;
    const body = last?.res.body ? next() : null;
    const back = kept.map((c) => ({ ...c, points: c.points.map((p) => ({ ...p, body: p.body && next(), others: p.others.map(([k]): [string, Shape] => [k, next()]), tools: p.tools.map(([k, t]): [string, ToolEntry] => [k, { ...t, tool: next() }]) })) }));
    if (chains.length || lastDocResult) return; // mezitím vznikla nová stavba
    chains = back;
    if (last) lastDocResult = { key: last.key, res: { ...last.res, body } };
  };
}
/** vstupy na úrovni dokumentu, které mohou ovlivnit geometrii prvků */
const docKeyOf = (d: CadDoc) => JSON.stringify([d.variables ?? null, d.bindings ?? null, d.configs ?? null, d.activeConfig ?? null, d.material, d.kind ?? "part"]);
/** Tělesa po jednotlivých prvcích z mezipaměti stavby celého dokumentu (jen ke čtení; filtr výběru Prvek – face-owner.ts). */
export function cachedSteps(input: CadDoc): { n: number; shapes: Shape[]; status: FeatureStatus[]; tools: [string, { tool: Shape }][] }[] {
  const { doc } = resolveDoc(input);
  const docKey = docKeyOf(doc);
  const keys = doc.features.slice(0, rollIndex(doc.features)).map((f) => JSON.stringify(f)); // posuvník stromu: jen prvky nad ním (rollback.ts)
  const c = chains.find((x) => x.docKey === docKey && x.keys.length === keys.length && x.keys.every((k, i) => k === keys[i]));
  if (c?.points.some((p) => p.ready)) return []; // stav ze souboru nezná předchozí kroky – volající si je postaví (`steps`)
  return (c?.points ?? []).map((p) => ({ n: p.n, shapes: [p.body, ...p.others.map(([, s]) => s)].filter((s): s is Shape => !!s), status: p.status, tools: p.tools }));
}

/**
 * `opts.preferActive`: po stavbě přepne aktivní těleso na `doc.activeBody` (jen pro zobrazení v editoru dílu – aktivní těleso je
 * ve výsledném složeném tvaru první, takže indexy jeho ploch a hran souhlasí s tím, co prvky ukládají). Komponenty sestav se staví bez toho.
 */
/**
 * QA2-01: starší skica založená na pomocné rovině nesla jen pevnou kopii roviny (popisek = název roviny, stejný počátek
 * a normála jako uložená rovina). Takovou skicu svážeme s rovinou, aby po změně rodiče následovala.
 */
function legacyDatumDef(f: SketchF, features: Feature[], i: number): PlaneDef | undefined {
  const p = f.plane;
  if (p.kind !== "custom" || !p.label) return undefined;
  const same = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
  const d = features.slice(0, i).find((x) => x.type === "datum" && x.name === p.label);
  if (!d || d.type !== "datum" || !same(d.origin, p.origin) || !same(d.normal, p.normal)) return undefined;
  return { kind: "datum", featureId: d.id };
}

export async function buildShape(input: CadDoc, untilIndex = Infinity, opts: { preferActive?: boolean; onProgress?: BuildProgressFn; noCache?: boolean; /** potřebuje i mezistavy – hotový stav ze souboru nestačí */ steps?: boolean } = {}): Promise<{ body: Shape | null; status: FeatureStatus[]; paramErrors: string[]; resolved: Resolved; bodies: NamedBody[] }> {
  const { doc, errors: paramErrors } = resolveDoc(input);
  // posuvník stromu (kolo 18, rollback.ts): prvky pod ním se nestaví – stavba končí před prvním vráceným prvkem
  const roll = rollIndex(doc.features);
  const wantAll = untilIndex >= doc.features.length - 1;
  if (roll < doc.features.length) untilIndex = Math.min(untilIndex, roll - 1);
  // chybějící data importu (dorazí s dalším požadavkem) – selhaný import se nesmí zapamatovat pro tentýž dokument
  if (missingBlobs(input).length) opts = { ...opts, noCache: true };
  const sketches = new Map<string, SketchF>();
  const tools = new Map<string, ToolEntry>();
  const status: FeatureStatus[] = [];
  const features: Feature[] = doc.features.slice(); // vyřešené skici / pomocné roviny nahrazují původní (pro odkazy)
  const resolved: Resolved = { planes: {}, datums: {} };
  let body: Shape | null = null;
  /** podpis aktuálního tělesa (objem, plochy, hrany) – pro zjištění, že prvek těleso nezměnil */
  let bodySig: ShapeSignature | null = null;
  // ── více těles: `body` je aktivní těleso `activeName`, ostatní čekají v `others` (viz bodies.ts) ──
  const others = new Map<string, Shape>();
  let activeName = DEFAULT_BODY;
  const bodyNames = () => [activeName, ...others.keys()];
  /** přepne aktivní těleso na existující odložené */
  const activate = (name: string) => {
    const s = others.get(name);
    if (!s) throw new Error(tr("Těleso „{0}“ v dílu není (tělesa: {1}).", name, bodyNames().join(", ")));
    if (body) others.set(activeName, body);
    others.delete(name);
    body = s;
    activeName = name;
    bodySig = signatureOf(body);
  };
  const shapeOfBody = (name: string): Shape | null => (name === activeName ? body : (others.get(name) ?? null));
  // QA3-B01: všechna tělesa v pořadí složeného tvaru (aktivní první) – odkazy na entity neaktivních těles
  const ctxOf = (): Ctx => ({ sketches, body, features, ...(others.size ? { bodies: [...(body ? [[activeName, body] as [string, Shape]] : []), ...others] } : {}) });
  /** složení tělesa před právě stavěným prvkem (prvek může původní těleso spotřebovat – měří se před stavbou) */
  let compBefore: Composition | null = null;
  /** Dokončení prvku: kontrola, že se operace projevila a že výsledek je platné objemové těleso → ✓ / ⚠ / ✗. */
  const finish = (f: Feature, next: Shape | null): Shape | null => {
    const info = takeFeatureInfo(); // výsledek prvku (svarový kov) do stavu
    const extra = info ? { ...(info.text ? { info: info.text } : {}), ...(info.data ? { data: info.data } : {}) } : {};
    if (next === body || !next) {
      // prvek bez změny tělesa (kosmetický závit, pomocná geometrie…) může mít hlášku stavitele (nestandardní stoupání – 22d)
      const early = takeFeatureNotes();
      const code = takeFeatureNoteCode();
      status.push(early.length ? { id: f.id, ok: true, warning: early.join(" "), ...(code ? { warnCode: code } : {}), ...extra } : { id: f.id, ok: true, ...extra });
      return next;
    }
    // velký import do prázdného dílu: podpis (objem) a kontrola platnosti by trvaly desítky sekund – podpis se nevytvoří
    if (f.type === "import" && !body && countFaces(next.wrapped, BIG_FACES + 1) > BIG_FACES) {
      bodySig = null;
      status.push({ id: f.id, ok: true, body: { ...compositionOf(next), valid: null, why: "approx" } });
      return next;
    }
    let sig = signatureOf(next);
    let warning: string | undefined;
    const changing = expectsChange(f);
    // úrovně stavu (feature-levels.ts): složení tělesa před prvkem a řetěz booleovských operací prvku (druh, objem nástrojů)
    const chain = body && changing ? opChainOf(next) : null;
    const sigBefore = bodySig;
    if (body && changing && sameSignature(bodySig, sig)) {
      if (f.type === "shell") throw new Error(tr("Skořepinu se nepodařilo vytvořit – jádro vrátilo těleso beze změny. Otevřete jen rovinné plochy (zaoblené plochy jádro otevřít neumí); u zaoblených hran musí být tloušťka stěny menší než poloměr zaoblení, nebo zaoblete až po skořepině."));
      warning = tr("Prvek těleso nezměnil (objem i počet ploch zůstaly stejné) – nástroj se s tělesem nepřekrývá, leží mimo něj, nebo operace v jádře selhala. Zkontrolujte polohu a rozměry.");
    }
    /** výsledek kontroly platnosti po prvku; `null` = po prvku se nekontrolovalo (velké těleso – až na konci stavby) */
    let valid: boolean | null = null;
    let expected: number | undefined;
    /** prvek těleso nezměnil (shodný podpis, nebo kontrola účinku proti nástroji) */
    let noEffect = !!warning;
    const volumes: [number, number] | undefined = body && bodySig && sig ? [bodySig.volume, sig.volume] : undefined;
    // platnost výsledku: jen u prvků, které mění těleso (jinak by se kontrola opakovala zbytečně); velká tělesa se kontrolují až na konci
    if (changing && sig && sig.faces <= FEATURE_CHECK_FACES) {
      // síť jako pro zobrazení + kontrola; výsledek s příznakem vady: operace znovu s tolerancí, pak oprava tělesa (shape-health.ts)
      const v = verifyResult(next, f, volumes, invalidSince(body));
      if (body && bodySig && !v.check.solids && bodySig.faces > 0) throw new Error(noSolidError(f, v.check, !v.check.solids && !v.check.shells && !v.check.faces ? emptyResultCause(next) : null));
      if (v.shape !== next) {
        next = v.shape;
        sig = signatureOf(next) ?? sig;
        warning = undefined; // opravená operace se projevila
      }
      if (v.warning && !(v.noEffect && warning)) warning = (warning ? warning + " " : "") + v.warning;
      noEffect = (noEffect && v.shape === next) || !!v.noEffect;
      valid = v.check.valid;
      expected = v.expected;
      if (f.type === "loft" && f.mode === "add" && body && !invalidSince(body) && (!valid || !isValidShape(next, true))) {
        throw new Error(tr("Sjednocení šablonování s tělesem dalo neplatnou geometrii. Prvek byl odmítnut a těleso zůstalo v posledním platném stavu."));
      }
      // Q-B01 / Q-X1: skořepina s neplatným výsledkem (typicky stěny s úkosem a zaoblenými rohy – odsazení se v rozích neprotne
      // přesně) se odmítne s vysvětlením; těleso zůstane v posledním platném stavu (dřív ⚠ s obecnou hláškou o tečnosti profilu)
      if (f.type === "shell" && valid === false && !invalidSince(body)) {
        const bad = badParts(next);
        throw new Error(tr("Skořepina tloušťky {0} mm by dala neplatné těleso{1} – prvek odmítnut, těleso zůstává v posledním platném stavu. Jádro neumí přesně odsadit stěny tohoto tvaru (typicky úkos spolu se zaoblenými rohy nebo poloměr menší než tloušťka): zkuste menší tloušťku, ostré rohy a zaoblení až po skořepině, nebo skořepinu bez úkosu.", Math.abs(f.thickness), bad.length ? ` (${bad.join("; ")})` : ""));
      }
    } else {
      carryHealth(body, next); // bez kontroly platnosti: těleso neplatné už před prvkem takové zůstává
      if (changing && sig) {
        // účinek operace proti nástroji se posoudí i u velkého tělesa (22b: nad limit ploch se dřív neposuzoval vůbec)
        const e = verifyEffectOnly(next, volumes, invalidSince(body));
        if (e.warning && !(e.noEffect && warning)) warning = (warning ? warning + " " : "") + e.warning;
        noEffect ||= !!e.noEffect;
        expected = e.expected;
      }
    }
    // očekávaný typ výsledku: po prvku objemového typu musí zůstat objemové těleso bez nových volných ploch (všechny velikosti)
    const comp = compositionOf(next);
    const typeError = resultTypeError(f.type === "ext" ? { ...f, solidExt: !!getExt(f.ext) && getExt(f.ext)!.tab !== "surface" } : f, compBefore, comp);
    if (typeError) throw new Error(typeError);
    // QA3-B28: objemové těleso se záporným objemem = obrácená orientace z jádra; nikdy ho nepotvrdit jako úspěch
    if (changing && sig && comp.solids > 0 && Number.isFinite(sig.volume) && sig.volume < -1e-6) throw new Error(tr("Operace by dala těleso se záporným objemem ({0} mm³ – jádro obrátilo orientaci tělesa) – prvek odmítnut, těleso zůstává v posledním platném stavu. Zkuste opačný směr nebo jinou tloušťku.", sig.volume.toFixed(3).replace(".", ",")));
    bodySig = sig;
    const notes = takeFeatureNotes(); // přiblížení / nedosažená návaznost ohlášené stavitelem (feature-notes.ts)
    let warnCode = takeFeatureNoteCode(); // kód hlášky stavitele (thread.tip-tangent …) – protokol ho použije místo feature.warning
    notes.push(profileNote(f, sketches, false)); // vada profilu skici (křížení, mezera, překryv…) – profile-check.ts
    if (notes.some(Boolean)) warning = [f.type === "combine" ? "" : warning, ...notes].filter(Boolean).join(" ");
    const levels: Pick<FeatureStatus, "effect" | "body"> = { body: { ...comp, valid: changing && sig && sig.faces <= FEATURE_CHECK_FACES ? valid : null, ...(changing && sig && sig.faces <= FEATURE_CHECK_FACES ? {} : { why: changing ? ("feature-faces" as const) : ("feature-none" as const) }) } };
    // QA3-U17: plášť / plochy → objemové těleso (Uzavřít do tělesa): „objem“ pláště není objem tělesa – účinek = nové těleso
    const becameSolid = !!body && compBefore?.solids === 0 && comp.solids > 0;
    const v0 = body && !becameSolid ? (sigBefore?.volume ?? NaN) : 0;
    if (changing && sig && Number.isFinite(sig.volume) && Number.isFinite(v0)) {
      const op: EffectOp = !body || becameSolid ? "new" : chain?.kind === "Cut" ? "cut" : chain?.kind === "Fuse" ? "add" : chain?.kind === "Common" ? "intersect" : "modify";
      levels.effect = effectOf(op, sig.volume - v0, op === "cut" || op === "add" ? chain!.tool : undefined, v0);
      if (expected !== undefined) levels.effect.expected = expected;
      // malý úběr / přídavek proti velkému nástroji, který přesná kontrola průnikem potvrdila (nebo operace bez příznaku vady), není „žádný“
      if (levels.effect.level === "none" && !noEffect && Math.abs(levels.effect.dV) > 1e-9 * Math.max(1, Math.abs(v0))) levels.effect.level = op === "modify" || op === "new" || op === "intersect" ? "changed" : "partial";
      // očekávaný výsledek drážky závitu (22a/22b-H): profil leží 0,15 mm za povrchem ve vzduchu, drážka tedy odebere jen ČÁST
      // nástroje. Celý nástroj = drážka celá v materiálu (skrytý kanál) – ⚠ i tam, kde sonda feat/thread-helix.ts nic nenašla
      // (jen jedna operace drážky: s náběhem je v řetězu i výbrus hřbetu a „celý nástroj“ by nic neříkal)
      const e = levels.effect;
      const wholeTool = e.level === "full" && e.tool !== undefined && Math.abs(e.dV) <= e.tool * (1 + 1e-3);
      if (op === "cut" && wholeTool && isThreadGroove(f) && !warnCode?.startsWith("thread.")) {
        warning = [warning, hiddenGrooveText()].filter(Boolean).join(" ");
        warnCode = "thread.no-reach";
      }
    }
    const coded = warning && warnCode ? { warnCode } : {};
    status.push(warning ? { id: f.id, ok: true, warning, ...coded, ...extra, ...levels } : { id: f.id, ok: true, ...extra, ...levels });
    return next;
  };

  // ── mezipaměť: najít nejdelší shodný začátek historie a navázat na uložený stav ──
  const count = Math.min(doc.features.length, untilIndex === Infinity ? doc.features.length : untilIndex + 1);
  let start = 0;
  /** první prvek, který se proti minulé stavbě téhož dokumentu změnil (-1 = nový dokument) */
  let changedAt = -1;
  let mine: Chain | null = null;
  /** navazuje se na stav ze souboru – nástroje předchozích prvků chybí */
  let part = false;
  if (!opts.noCache) {
    const docKey = docKeyOf(doc);
    const keys = doc.features.slice(0, count).map((f) => JSON.stringify(f));
    const usable = (p: Checkpoint) => !p.ready || (!opts.steps && canFollow(doc.features.slice(p.n, count)));
    const whole = (c: Chain) => c.docKey === docKey && c.points.some((p) => p.n === count && usable(p)) && keys.every((k, i) => k === c.keys[i]);
    const saved = readyStep.of && !opts.steps && wantAll && count && !chains.some(whole) ? await readyStep.of(input, docKey, keys, doc.features) : null;
    let best: Chain | null = null;
    let bestLen = 0;
    for (const c of chains) {
      if (c.docKey !== docKey) continue;
      let m = 0;
      while (m < keys.length && m < c.keys.length && keys[m] === c.keys[m]) m++;
      if (m > bestLen) {
        best = c;
        bestLen = m;
      }
    }
      if (best) changedAt = bestLen;
    const keep = best ? best.points.filter((p) => p.n <= bestLen && usable(p)) : [];
    const cp = saved ?? [...keep].sort((a, b) => b.n - a.n)[0];
    mine = { docKey, keys, points: saved ? [...keep.filter((p) => p.n !== saved.n), saved] : keep, used: ++chainClock };
    part = !!cp?.ready;
    if (cp) {
      start = cp.n;
      body = cp.body ? carryHealth(cp.body, cp.body.clone() as Shape) : null;
      bodySig = cp.bodySig;
      for (const [k, v] of cp.others) others.set(k, carryHealth(v, v.clone() as Shape));
      activeName = cp.activeName;
      for (const [k, v] of cp.sketches) sketches.set(k, v);
      for (const [k, v] of cp.tools) tools.set(k, { tool: v.tool.clone() as Shape, mode: v.mode });
      status.push(...cp.status.map((x) => ({ ...x })));
      for (let i = 0; i < cp.n; i++) features[i] = cp.features[i];
      Object.assign(resolved.planes, cp.resolved.planes);
      Object.assign(resolved.datums, cp.resolved.datums);
      if (cp.resolved.sketches) resolved.sketches = { ...cp.resolved.sketches };
    }
    // řetěz, na který se navázalo, se nahradí; jinak se uvolní nejdéle nepoužitý
    if (best) {
      for (const p of best.points) if (!mine.points.includes(p)) disposeCheckpoint(p);
      best.points = []; // vlastnictví zachovaných stavů přechází do nového řetězu
    }
    chains = chains.filter((c) => c !== best);
    chains.push(mine);
    if (chains.length > CHAIN_MAX) {
      chains.sort((a, b) => b.used - a.used);
      // načtený model si mezistavy nedrží: velký STEP by zabral paměť jádra
      const slow = (c: Chain) => c.points.reduce((v, p) => v + p.ms, 0) >= SLOW.ms && !c.keys.some((k) => k.includes('"type":"import"'));
      const extra = chains.splice(CHAIN_MAX);
      const stay = extra.filter(slow).slice(0, SLOW.max);
      chains.push(...stay);
      for (const chain of extra.filter((c) => !stay.includes(c))) {
        chain.points.forEach(disposeCheckpoint);
        chain.points = [];
      }
    }
  }
  /** uloží stav po `n` prvcích (kopie tvarů – původní objekty může další prvek spotřebovat) */
  const checkpoint = (n: number, ms: number) => {
    if (!mine) return;
    const replaced = mine.points.find((p) => p.n === n);
    if (replaced) disposeCheckpoint(replaced);
    mine.points = mine.points.filter((p) => p.n !== n);
    mine.points.push({
      n,
      ms,
      body: body ? carryHealth(body, body.clone() as Shape) : null,
      bodySig,
      others: [...others].map(([k, v]) => [k, carryHealth(v, v.clone() as Shape)]),
      activeName,
      sketches: [...sketches],
      tools: [...tools].map(([k, v]) => [k, { tool: v.tool.clone() as Shape, mode: v.mode }]),
      status: status.map((x) => ({ ...x })),
      features: features.slice(0, n),
      resolved: { planes: { ...resolved.planes }, datums: { ...resolved.datums }, ...(resolved.sketches ? { sketches: { ...resolved.sketches } } : {}) },
      ...(part ? { ready: true as const } : {}),
    });
    if (mine.points.length > CHECKPOINT_MAX) {
      // vyřadit nejlevnější stav (jeho prvek se příště přepočítá nejrychleji); poslední stav zůstává
      const last = Math.max(...mine.points.map((p) => p.n));
      const drop = mine.points.filter((p) => p.n !== last).sort((a, b) => a.ms - b.ms)[0];
      disposeCheckpoint(drop);
      mine.points = mine.points.filter((p) => p !== drop);
    }
  };

  /**
   * Otisky výběru hran/ploch (pick-sigs.ts): indexy prvku se znovu najdou v tělese, se kterým bude prvek pracovat (úprava dřívějšího
   * prvku je mohla přečíslovat). Chyba (entita zmizela a index je mimo rozsah) se ohlásí až jako chyba prvku.
   */
  const picksFor = (raw: Feature): { feature: Feature; warnings: string[]; error?: unknown } => {
    if (raw.suppressed) return { feature: raw, warnings: [] };
    const target = raw.body && raw.body !== activeName ? (others.get(raw.body) ?? (isNewBodyMode(raw) ? body : null)) : body;
    try {
      return resolvePicks(raw, target);
    } catch (error) {
      return { feature: raw, warnings: [], error };
    }
  };

  // ── řada nezávislých děr jedním řezem (w28rychlost/hole-batch.ts) ──
  let plan: { of: HolePlan; after: Shape } | null = null; // rozbor tělesa před řadou; platí i pro těleso po posledním společném řezu
  let batchFrom = 0; // po nezdaru se společný řez zkusí až od tohoto prvku
  const single: { of?: HolePlan; index: number } = { index: -1 }; // díra v řadě, která se staví samostatně (její místo rozbor zná)
  /** Vyřídí díry od prvku `i` společným řezem; vrátí jejich počet (0 = prvek `i` se staví samostatně). */
  const holesAt = (i: number): number => {
    const first = doc.features[i];
    if (!holeBatch.on || i < batchFrom || !body || !bodySig || !Number.isFinite(bodySig.volume) || !plainHole(first) || invalidSince(body)) return 0;
    const size = batchSize(bodySig.faces);
    let end = i;
    // před prvkem, od kterého se dokument změnil proti minulé stavbě, řez končí: jeho další úprava pak naváže na uložený stav
    for (; end < doc.features.length && end <= untilIndex && end - i < size && (end === i || end !== changedAt); end++) {
      const f = doc.features[end];
      if (!plainHole(f) || f.axis !== first.axis || (f.body && f.body !== activeName)) break;
    }
    if (end - i < BATCH_MIN && !(plan?.after === body && end - i > 1)) return 0;
    const t0 = Date.now();
    const of = plan?.after === body && plan.of.axis === first.axis ? plan.of : looseCurves(body).length ? null : holePlan(body, first.axis);
    plan = null;
    if (!of) {
      batchFrom = end;
      return 0;
    }
    const got: BatchHole[] = [];
    let placed = false;
    const ctx: Ctx = { ...ctxOf(), body: of.body };
    try {
      for (let n = i; n < end; n++) {
        const f = doc.features[n];
        opts.onProgress?.({ index: n, total: doc.features.length, id: f.id, name: f.name, type: f.type, phase: "feature" });
        const h = batchHole(f as PlainF & Feature, of, ctx);
        placed = true;
        if (!h) break;
        got.push(h);
      }
    } catch (bug0) {
      noteBug(bug0, "build.holesAt"); // chybu zadání díry ohlásí stavba po jedné
    }
    const done = got.length > 1 ? cutHoles(body, bodySig, got.map((h) => h.tool), got.map((h) => h.effect)) : null;
    if (!done) {
      // nepovedený řez: celý úsek po jedné; díra, která do řady nepatří: jen ona
      if (got.length > 1) batchFrom = end;
      else if (placed) Object.assign(single, { of, index: i });
      for (const h of got) h.tool.delete();
      return 0;
    }
    let volume = bodySig.volume;
    const comp = compositionOf(body);
    const ms = Math.round((Date.now() - t0) / got.length);
    for (const h of got) {
      const effect = effectOf("cut", -h.effect.removed, h.toolVolume, volume);
      volume -= h.effect.removed;
      comp.faces += h.effect.faces;
      const small = comp.faces <= FEATURE_CHECK_FACES;
      const warning = [...h.notes, profileNote(h.f, sketches, false)].filter(Boolean).join(" ");
      status.push({ id: h.f.id, ok: true, ...(warning ? { warning, ...(h.code ? { warnCode: h.code } : {}) } : {}), body: { ...comp, valid: small ? true : null, ...(small ? {} : { why: "feature-faces" as const }) }, effect, ...(ms >= 1 ? { ms } : {}) });
      tools.set(h.f.id, { tool: h.tool, mode: "cut" });
    }
    body = done.shape;
    bodySig = done.sig;
    plan = { of, after: body };
    checkpoint(i + got.length, Date.now() - t0);
    return got.length;
  };

  for (let i = start; i < doc.features.length && i <= untilIndex; i++) {
    await breatheAt(wasmMB() * 1048576); // mezi prvky: díl s desítkami řezů jinak nechá v haldě stovky MB mrtvých tvarů
    const batch = holesAt(i);
    if (batch) {
      i += batch - 1;
      continue;
    }
    const { feature: f, warnings: pickWarn, error: pickErr } = picksFor(doc.features[i]);
    if (f.suppressed) {
      status.push({ id: f.id, ok: true, suppressed: true }); // nestaví se: stav „potlačen“ (ℹ), ne ✓ (feature-levels.ts)
      if (f.type === "sketch") sketches.set(f.id, f);
      continue;
    }
    /** stav před založením nového tělesa – při chybě prvku se vrátí */
    let startedNew: { name: string } | null = null;
    const tFeature = Date.now();
    const nStatus = status.length;
    takeFeatureNotes(); // hlášky předchozího (např. neúspěšného) prvku zahodit
    takeFeatureInfo();
    beginFeatureOps();
    opts.onProgress?.({ index: i, total: doc.features.length, id: f.id, name: f.name, type: f.type, phase: "feature" });
    try {
      if (f.body && f.body !== activeName) {
        if (others.has(f.body)) activate(f.body);
        else if (!body) activeName = f.body; // první těleso s vlastním názvem
        else if (isNewBodyMode(f)) {
          startedNew = { name: activeName };
          others.set(activeName, body);
          body = null;
          bodySig = null;
          activeName = f.body;
        } else throw new Error(tr("Těleso „{0}“ v dílu není – zvolte existující těleso, nebo operaci „Nové těleso“.", f.body));
      }
      if (pickErr) throw pickErr;
      compBefore = body ? compositionOf(body) : null;
      let next: Shape | null = body;
      const custom = f.type !== "sketch" && f.type !== "datum" && f.type !== "ext" ? getFeatureBuilder(f.type) : undefined;
      if (custom) {
        // „nové těleso“: odkazy polohy / osy (na střed plochy F8, osa hrana E3) se řeší na tělese před prvkem, ne na prázdném novém
        const refBody = startedNew ? (others.get(startedNew.name) ?? null) : undefined;
        const bl = ctxOf().bodies;
        // Oprava výsledku sjednocení může měnit sdílenou topologii. Pro loft oddělit náboj, aby šlo při vadě zachovat původní těleso.
        const isolated = body && f.type === "loft" && f.mode === "add" ? carryHealth(body, deepCopy(body)) : null;
        try {
          const out = await custom(f, { body: isolated ?? body, sketches, features, tools, index: i, doc, warn: (m) => pickWarn.push(m), ...(refBody ? { refBody } : {}), ...(bl ? { bodies: bl } : {}) });
          if (out !== null && out !== undefined) next = out;
          body = finish(f, next);
        } finally {
          if (isolated && isolated !== body) isolated.delete();
        }
        continue;
      }
      switch (f.type) {
        case "sketch": {
          const pd = f.planeDef ?? legacyDatumDef(f, doc.features, i);
          /** entity navázané na hrany modelu před skicou (NA28-01) */
          const follow = (s: SketchF): SketchF => {
            const got = relinkSketch(s, (l, pl) => linkedEdge(rctx(ctxOf()), l, pl));
            for (const w of got.warnings) pickWarn.push(w);
            if (!got.changed) return s;
            (resolved.sketches ??= {})[s.id] = { entities: got.sketch.entities, constraints: got.sketch.constraints };
            features[i] = got.sketch;
            return got.sketch;
          };
          if (!pd) {
            sketches.set(f.id, follow(f));
            break;
          }
          try {
            const plane = planeDefToSketchPlane(rctx(ctxOf()), pd, f.planeDef ? planeDefLabel(pd) : f.plane.kind === "custom" ? f.plane.label : undefined);
            const sk: SketchF = { ...f, plane };
            features[i] = sk;
            sketches.set(f.id, follow(sk));
            resolved.planes[f.id] = plane;
          } catch (e) {
            sketches.set(f.id, f); // rovinu nelze vyřešit – použije se poslední známá
            throw e;
          }
          break;
        }
        case "datum": {
          if (f.planeDef) {
            const cyc = datumCycleRef(features, f.id, f.planeDef);
            if (cyc) throw new Error(tr("Cyklický odkaz: rovina „{0}“ nesmí odkazovat na sebe ani na pozdější prvek „{1}“ – zvolte prvek výše ve stromu.", f.name, cyc));
            const p = resolvePlaneDef(rctx(ctxOf()), f.planeDef);
            features[i] = { ...f, origin: p.origin, normal: p.normal, xDir: p.xDir };
            resolved.datums[f.id] = p;
          }
          if (Math.hypot(...f.normal) < 1e-9) throw new Error(tr("Normála roviny nesmí být nulová."));
          break;
        }
        case "import": {
          if (f.ref) {
            // A5 (w24r4): referenční síť – bez převodu na těleso; síť přidá buildDoc do výsledku, tady jen výsledek prvku
            const rm = refMeshOf(f);
            noteFeatureInfo(refMeshInfo(rm), { refMesh: rm.triangles, closed: rm.closed, ms: rm.ms });
            next = body;
            break;
          }
          const s = await importBody(f);
          next = body ? body.fuse(s) : s;
          break;
        }
        case "fillet":
        case "chamfer": {
          if (!body) throw new Error(tr("Není co zaoblit – nejdřív vytvořte těleso."));
          const size = f.type === "fillet" ? f.radius : f.distance;
          if (!(size > 0)) throw new Error(tr("Hodnota musí být kladná."));
          const picked = edgeFilter(body, f.edges);
          const cfg = picked ? (e: r.Edge) => (picked.some((p) => p.isSame(e)) ? size : null) : size;
          next = f.type === "fillet" ? body.clone().fillet(cfg as never) : body.clone().chamfer(cfg as never);
          break;
        }
        case "shell": {
          if (!body) throw new Error(tr("Není co skořepinovat."));
          if (!(f.thickness > 0)) throw new Error(tr("Tloušťka musí být kladná."));
          const all = body.faces;
          const picked = f.faces.map((k) => all[k]).filter(Boolean);
          if (!picked.length) throw new Error(tr("Vyberte plochy, které se mají otevřít."));
          next = body.clone().shell(Math.abs(f.thickness), (ff) => ff.when(({ element }) => picked.some((p) => p.isSame(element as r.Face))));
          break;
        }
        case "draft": {
          if (!body) throw new Error(tr("Není těleso pro úkos."));
          if (!(Math.abs(f.angle) > 0 && Math.abs(f.angle) < 45)) throw new Error(tr("Úhel úkosu musí být mezi 0 a 45°."));
          const all = body.faces;
          const picked = f.faces.map((k) => all[k]).filter(Boolean);
          if (!picked.length) throw new Error(tr("Vyberte plochy, které se mají zkosit."));
          const neutral = f.planeDef ? planeFrom(resolvePlaneDef(rctx(ctxOf()), f.planeDef)) : axisPlane(f.plane, f.offset);
          next = body.clone().draft(f.angle, (ff) => ff.when(({ element }) => picked.some((p) => p.isSame(element as r.Face))), neutral);
          break;
        }
        case "split": {
          if (!body) throw new Error(tr("Není co rozříznout."));
          // `faceRef` (starší zápis v JSON) = rovina vybrané plochy; ve formuláři je to volba „Rovina plochy“ v poli Řezná rovina
          const cutDef: PlaneDef | undefined = f.planeDef ?? (f.faceRef ? { kind: "face", ref: f.faceRef } : undefined);
          const res = body.clone().split(cutDef ? planeFrom(resolvePlaneDef(rctx(ctxOf()), cutDef)) : axisPlane(f.plane, f.offset));
          const keep = asShape(f.keep === "positive" ? res.positive : res.negative);
          if (!keep) throw new Error(tr("Na zvolené straně roviny nic nezůstane – změňte stranu nebo posunutí."));
          next = keep;
          break;
        }
        case "splitBodies": {
          if (!body) throw new Error(tr("Není co rozdělit – nejdřív vytvořte těleso."));
          const res = body.clone().split(f.planeDef ? planeFrom(resolvePlaneDef(rctx(ctxOf()), f.planeDef)) : axisPlane(f.plane, f.offset));
          const pos = asShape(res.positive);
          const neg = asShape(res.negative);
          if (!pos || !neg || !solidsOf(pos).length || !solidsOf(neg).length) throw new Error(tr("Rovina těleso nerozdělí – musí jím procházet (změňte rovinu nebo posunutí)."));
          const nameB = f.nameB?.trim() || nextBodyName(bodyNames());
          if (bodyNames().includes(nameB)) throw new Error(tr("Těleso „{0}“ už v dílu je – zvolte jiný název.", nameB));
          others.set(nameB, deepCopy(neg));
          next = pos;
          break;
        }
        case "copyBody": {
          const srcName = f.source?.trim() || activeName;
          const src = shapeOfBody(srcName);
          if (!src) throw new Error(tr("Těleso „{0}“ v dílu není (tělesa: {1}).", srcName, bodyNames().join(", ")));
          const name = f.newName?.trim() || nextBodyName(bodyNames());
          if (bodyNames().includes(name)) throw new Error(tr("Těleso „{0}“ už v dílu je – zvolte jiný název.", name));
          let copy = deepCopy(src);
          if (f.translate.some((v) => v)) copy = copy.translate(f.translate);
          others.set(name, copy);
          break; // aktivní těleso se nemění
        }
        case "combine": {
          const targetName = f.target?.trim() || activeName;
          const toolName = f.tool?.trim();
          if (!toolName) throw new Error(tr("Vyberte nástrojové těleso."));
          if (toolName === targetName) throw new Error(tr("Cílové a nástrojové těleso musí být dvě různá tělesa."));
          if (!shapeOfBody(targetName)) throw new Error(tr("Těleso „{0}“ v dílu není (tělesa: {1}).", targetName, bodyNames().join(", ")));
          if (!shapeOfBody(toolName)) throw new Error(tr("Těleso „{0}“ v dílu není (tělesa: {1}).", toolName, bodyNames().join(", ")));
          if (targetName !== activeName) activate(targetName); // výsledek patří cílovému tělesu – stane se aktivním
          // ponechaný nástroj: operace pracuje s jeho nezávislou kopií, aby výsledek s nástrojem nesdílel plochy
          const toolShape = f.keepTool ? deepCopy(others.get(toolName)!) : others.get(toolName)!;
          const target = body!;
          if (f.op === "cut" && f.clearance) next = target.cut(grownTool(toolShape, f.clearance));
          else next = f.op === "cut" ? target.cut(toolShape) : f.op === "intersect" ? target.intersect(toolShape) : target.fuse(toolShape);
          {
            // TV27-04: tělesa, která se neprotínají – důvod místo obecného „prvek těleso nezměnil“ (w27tvary/combine-tool.ts)
            const [v0, v1] = [quickVolume(target), next ? quickVolume(next) : 0];
            const missed = f.op === "cut" ? Math.abs(v0 - v1) <= 1e-9 * Math.max(1, v0) : f.op === "intersect" ? !(v1 > 1e-6) : solidsOf(next).length > solidsOf(target).length;
            const why = missed ? missText(target, toolShape, f.op, targetName, toolName) : null;
            if (why && f.op === "intersect") throw new Error(why);
            if (why) noteFeatureWarning(why);
          }
          if (!f.keepTool) others.delete(toolName);
          break;
        }
        case "transform": {
          if (!body) throw new Error(tr("Není těleso k transformaci."));
          if (!(f.scale > 0)) throw new Error(tr("Měřítko musí být kladné."));
          let s: Shape = body;
          if (Math.abs(f.scale - 1) > 1e-12) s = s.scale(f.scale, [0, 0, 0]);
          if (f.rotateAngle) s = s.rotate(f.rotateAngle, [0, 0, 0], axisVec(f.rotateAxis));
          if (f.translate.some((v) => v)) s = s.translate(f.translate);
          next = s;
          break;
        }
        case "pattern": {
          if (!body) throw new Error(tr("Není těleso."));
          const src = tools.get(f.featureId);
          if (!src) throw new Error(tr("Vyberte prvek (vysunutí, díra, primitivum…), který se má opakovat."));
          let acc: Shape = body;
          if (f.kind === "linear") {
            const n1 = Math.max(1, Math.round(f.count));
            const n2 = Math.max(1, Math.round(f.count2 ?? 1));
            const unit = (d: Vec3): Vec3 => {
              const len = Math.hypot(d[0], d[1], d[2]);
              if (!len) throw new Error(tr("Směr pole nesmí být nulový."));
              return [d[0] / len, d[1] / len, d[2] / len];
            };
            const d1 = unit(f.direction);
            const d2 = n2 > 1 ? unit(f.direction2 ?? [0, 1, 0]) : ([0, 0, 0] as Vec3);
            const s2 = f.spacing2 ?? f.spacing;
            if (n1 * n2 > 400) throw new Error(tr("Pole má příliš mnoho kusů (max. 400)."));
            for (let a = 0; a < n1; a++)
              for (let b = 0; b < n2; b++) {
                if (!a && !b) continue;
                const off: Vec3 = [0, 1, 2].map((k) => d1[k] * f.spacing * a + d2[k] * s2 * b) as Vec3;
                acc = applyMode(acc, src.tool.clone().translate(off), src.mode);
              }
          } else if (f.kind === "circular") {
            if (f.count > 400) throw new Error(tr("Pole má příliš mnoho kusů (max. 400)."));
            for (let k = 1; k < Math.max(1, Math.round(f.count)); k++) {
              const step = (f.angle >= 360 ? 360 / f.count : f.angle / Math.max(1, f.count - 1)) * k;
              acc = applyMode(acc, src.tool.clone().rotate(step, f.center, axisVec(f.axis)), src.mode);
            }
          } else throw new Error(tr("Tento typ pole (po křivce / podle skici / výplňové) zatím není v jádře k dispozici."));
          next = acc;
          break;
        }
        case "pushPull":
          if (!body) throw new Error(tr("Není těleso – nejdřív vytvořte nebo importujte model."));
          next = pushPull(body, f.faces, f.distance);
          break;
        case "offsetFace":
          if (!body) throw new Error(tr("Není těleso – nejdřív vytvořte nebo importujte model."));
          next = offsetFaces(body, f.faces, f.distance);
          break;
        case "deleteFace":
          if (!body) throw new Error(tr("Není těleso – nejdřív vytvořte nebo importujte model."));
          next = deleteFaces(body, f.faces);
          break;
        case "thicken": {
          if (!body) throw new Error(tr("Zesílení potřebuje těleso s plochami."));
          const tool = thickenFaces(body, f.faces, f.thickness);
          next = f.mode === "new" ? tool : applyMode(body, tool, f.mode);
          break;
        }
        case "rib": {
          if (!body) throw new Error(tr("Žebro potřebuje těleso, ke kterému se připojí."));
          const sk = needSketch(ctxOf(), f.sketchId, tr("skica žebra"));
          next = body.fuse(ribTool(body, sk, sketchChain(sk), planeOf(sk.plane), f.thickness, f.direction, f.flip));
          break;
        }
        case "mirror": {
          if (!body) throw new Error(tr("Není co zrcadlit."));
          const origin: Vec3 = f.plane === "YZ" ? [f.offset, 0, 0] : f.plane === "XZ" ? [0, f.offset, 0] : [0, 0, f.offset];
          const mirrored = (s: Shape) => (f.planeDef ? s.clone().mirror(planeFrom(resolvePlaneDef(rctx(ctxOf()), f.planeDef))) : s.clone().mirror(f.plane, origin)) as Shape;
          // QA3-B18: „Vybrané prvky“ bez výběru není „celé těleso“ – vyžádat výběr
          if (f.featureIds && !f.featureIds.length) throw new Error(tr("Zrcadlení „Vybrané prvky“: nevybrán žádný prvek – zaškrtněte prvky k zrcadlení, nebo zvolte Celé těleso."));
          if (f.featureIds?.length) {
            // zrcadlení jen vybraných prvků: zrcadlí se jejich nástrojová tělesa a uplatní stejnou operací (přidat / odebrat)
            let acc: Shape = body;
            for (const id of f.featureIds) {
              const t = tools.get(id);
              if (!t) throw new Error(tr("Zrcadlený prvek „{0}“ nemá nástrojové těleso – zrcadlit lze vysunutí, rotace, primitiva, díry, tažení a text.", features.find((x) => x.id === id)?.name ?? id));
              acc = applyMode(acc, mirrored(t.tool), t.mode === "new" ? "add" : t.mode);
            }
            next = acc;
            break;
          }
          const m = mirrored(body);
          next = f.keepOriginal ? body.fuse(m) : m;
          // RPL-05_telesa (kolo 6): zrcadlený celek souměrného dílu zaplní dřívější díry – nikdy tiše (⚠ u zrcadlení, ne až kontrolou děr)
          if (f.keepOriginal) {
            const filled: string[] = [];
            for (const [id, t] of tools) {
              const ff = features.find((x) => x.id === id);
              if (!ff || ff.type !== "hole" || t.mode !== "cut" || filled.length >= 5) continue;
              try {
                const before = r.measureVolume(body.clone().intersect(t.tool.clone()) as Shape);
                const after = r.measureVolume(next.clone().intersect(t.tool.clone()) as Shape);
                if (after - before > Math.max(0.5, 0.01 * r.measureVolume(t.tool))) filled.push(ff.name);
              } catch (bug0) {
                noteBug(bug0, "build.buildShape");
                /* průnik nešel spočítat – bez hlášky */
              }
            }
            if (filled.length) noteFeatureWarning(tr("Zrcadlení celého tělesa zaplnilo díru: {0} (zrcadlený materiál ji překryl – díl je podle roviny souměrný). Zrcadlit jen díru: prvek adv.mirrorFeatures features=\"{1}\" plane={2}.", filled.map((n) => `„${n}“`).join(", "), filled[0], f.plane));
          }
          break;
        }
        case "ext": {
          const def = getExt(f.ext);
          if (!def) throw new Error(tr("Neznámý prvek rozšíření „{0}“ – modul není načten.", f.ext));
          if (!def.build) break;
          const putBody = (name: string, shape: Shape) => {
            if (name === activeName) throw new Error(tr("Aktivní těleso vrací prvek výsledkem stavby."));
            others.set(name, shape); // svarový kov (weld-kernel.ts): nové těleso / úprava dalšího tělesa
          };
          const dropBody = (name: string) => void others.delete(name);
          const out = await def.build(f.data ?? {}, { body, sketches, doc, index: i, featureId: f.id, tools, bodies: new Map<string, Shape>([...(body ? [[activeName, body] as [string, Shape]] : []), ...others]), activeBody: activeName, resolvePlane: (pd) => resolvePlaneDef(rctx(ctxOf()), pd), resolvePoint: (ref) => pointOf(rctx(ctxOf()), ref, tr("bod prvku")), resolveDirection: (dd, base) => resolveDirection(rctx(ctxOf()), dd, base ?? { normal: [0, 0, 1] }), resolveAxis: (ad, sid) => resolveAxis(rctx(ctxOf()), ad, sid ? (sketches.get(sid) ?? null) : null), putBody, dropBody });
          if (out !== null && out !== undefined) next = out; // null = prvek bez geometrie (těleso zůstává)
          break;
        }
        default: {
          if (f.type === "thread" && !body) throw new Error(tr("Závit potřebuje těleso (válcovou plochu)."));
          const tool = await toolOf(f, ctxOf());
          if (!tool) break;
          const mode = modeOf(f);
          tools.set(f.id, { tool: tool.clone(), mode });
          next = applyMode(body, tool, mode);
          if (f.type === "hole" && body && !f.bothWays) {
            // bod uvnitř materiálu: nástup odebere i kus nad bodem (dutina, nebo otvor až k povrchu) – nikdy tiše
            const over = holeStartInside(f, ctxOf(), body);
            if (over) noteFeatureWarning(over, "hole.start-inside");
            // Krátký nástup nad zadaným bodem nesmí být jediné, co díra odebrala: bod na spodní ploše s vrtáním ven z tělesa
            // by jinak tiše vyřízl mělkou kapsu. Je-li úbytek jen v rozsahu nástupu, ověří se díra přesně od bodu.
            const h = holeHead(f);
            const n = f.points?.length || 1;
            const v0 = bodySig?.volume ?? r.measureVolume(body);
            const removed = v0 - quickVolume(next);
            if (removed <= n * Math.PI * h.headR * h.headR * h.back * 1.001 + 1e-9) {
              try {
                const strict = applyMode(body, holeTools(f, ctxOf(), true), mode);
                if (Math.abs(quickVolume(strict) - v0) <= 1e-9 * Math.max(1, Math.abs(v0))) next = strict; // ve směru vrtání není materiál → ⚠ „těleso nezměnil“
              } catch (bug0) {
                noteBug(bug0, "build.buildShape.2");
                /* kontrolu nelze provést – platí výsledek s nástupem */
              }
            }
          }
        }
      }
      body = finish(f, next);
    } catch (e) {
      if (f.type === "loft") {
        tools.get(f.id)?.tool.delete();
        tools.delete(f.id);
      }
      status.push({ id: f.id, ok: false, error: [humanError(e), profileNote(f, sketches, true)].filter(Boolean).join(" ") });
      if (startedNew && !body) {
        // nové těleso nevzniklo – vrátit se k původnímu aktivnímu
        const prev = others.get(startedNew.name);
        if (prev) {
          others.delete(startedNew.name);
          body = prev;
          activeName = startedNew.name;
          bodySig = signatureOf(body);
        }
      }
    } finally {
      const dt = Date.now() - tFeature;
      if (status.length > nStatus && f.type !== "sketch" && dt >= 1) status[status.length - 1].ms = dt;
      const st = status.length > nStatus ? status[status.length - 1] : null;
      if (st?.ok && pickWarn.length) st.warning = [...pickWarn, st.warning].filter(Boolean).join(" ");
      if (dt >= CHECKPOINT_MIN_MS || i === count - 1) checkpoint(i + 1, dt);
      if (single.index === i && single.of && body) plan = { of: single.of, after: body };
    }
  }
  // vrácené prvky (pod posuvníkem): stav ℹ „vrácen“ – nestavěly se, nikdy ✓ ani ✗ (feature-levels.ts)
  if (wantAll) for (let i = roll; i < doc.features.length; i++) status.push({ id: doc.features[i].id, ok: true, suppressed: true, rolled: true });
  if (opts.preferActive && input.activeBody && input.activeBody !== activeName && others.has(input.activeBody)) activate(input.activeBody);
  const bodies: NamedBody[] = [...(body ? [{ name: activeName, shape: body as Shape }] : []), ...[...others].map(([name, shape]) => ({ name, shape }))];
  const all = bodies.length > 1 ? compoundOf(bodies.map((b) => b.shape)) : (bodies[0]?.shape ?? null);
  return { body: all, status, paramErrors, resolved, bodies };
}

/** Drážka závitu po šroubovici (profil Závit 60°): Tažení po šroubovici s tímto profilem, prvek Závit se šroubovicí. */
function isThreadGroove(f: Feature): boolean {
  if (f.type === "thread") return !!f.modeled && !!f.helix;
  return f.type === "ext" && f.ext === "surf.helixSweep" && f.data?.profile === "thread60" && !(Number(f.data?.leadIn) > 0);
}

/** režim booleovské operace prvku (pole `mode` prvku nebo dat rozšíření); díra vždy odebírá */
function boolModeOf(f: Feature): string | undefined {
  if (f.type === "hole") return "cut";
  if (f.type === "ext") return typeof f.data?.mode === "string" ? f.data.mode : undefined;
  const m = (f as { mode?: unknown }).mode;
  return typeof m === "string" ? m : undefined;
}
/**
 * Hláška ✗, když po prvku nezůstalo objemové těleso (22b, kolo 6). Prázdný výsledek odebrání / průniku znamená, že nástroj
 * ubral celé těleso (není to selhání jádra); rada o dráze a profilu platí jen pro tažení; jinak obecná věta s rozborem.
 */
export function noSolidError(f: Feature, c: ShapeCheck, cause: "covered" | "disjoint" | null = null): string {
  const mode = boolModeOf(f);
  const empty = !c.solids && !c.shells && !c.faces;
  // jistá příčina jen ověřená proti tělesu před operací (`emptyResultCause`): prázdný výsledek sám může být i selhání jádra
  if (empty && mode === "cut" && cause === "covered") return tr("Nástroj ubral celé těleso – po odebrání nezůstal žádný materiál (nástroj překrývá celé těleso). Zmenšete nebo posuňte nástroj, nebo změňte režim.");
  if (empty && mode === "intersect" && cause === "disjoint") return tr("Průnik s nástrojem je prázdný – nástroj se s tělesem nepřekrývá, nezůstal žádný materiál. Posuňte nebo zvětšete nástroj, nebo změňte režim.");
  const sweep = f.type === "sweep" || (f.type === "ext" && (f.ext === "surf.sweep" || f.ext === "surf.helixSweep"));
  if (sweep) return tr("Operace nevrátila objemové těleso ({0}) – jádro selhalo; změňte parametry (dráha se nesmí protínat ani být tečná k povrchu, profil musí být uzavřený a kolmý na dráhu).", describeCheck(c));
  return tr("Operace nevrátila objemové těleso ({0}) – jádro selhalo; změňte parametry prvku (rozměry, polohu, režim).", describeCheck(c));
}

/** Prvky, u kterých se očekává změna tělesa (přidání / odebrání materiálu, úprava tvaru). */
const CHANGING_TYPES = new Set<string>(["extrude", "revolve", "sweep", "loft", "box", "cylinder", "sphere", "cone", "tube", "hole", "text", "spring", "import", "fillet", "chamfer", "shell", "draft", "split", "pattern", "pushPull", "offsetFace", "deleteFace", "thicken", "rib", "combine", "splitBodies"]);
function expectsChange(f: Feature): boolean {
  if (f.type === "ext") return typeof f.data?.mode === "string";
  if (f.type === "thread") return !!f.modeled;
  if (f.type === "mirror") return !!f.keepOriginal;
  return CHANGING_TYPES.has(f.type);
}

const fmtPt = (v: string) => (Math.round(Number(v) * 1000) / 1000).toLocaleString(cadLocale());
const curveName = (k: string) => (/circle/i.test(k) ? tr("kružnice nebo oblouk") : /line/i.test(k) ? tr("úsečka") : /ellipse/i.test(k) ? tr("elipsa") : tr("křivka"));
export function humanError(e: unknown): string {
  if (e instanceof Error && e.message && !/^\d+$/.test(e.message)) {
    if (/deleted/i.test(e.message)) return tr("Vnitřní chyba jádra – zkuste upravit parametry.");
    if (/has not type|is null/i.test(e.message)) return tr("Operace vrátila prázdné těleso – nejčastěji kvůli volným plochám v modelu (sešijte je nebo uzavřete do tělesa) nebo neplatné geometrii.");
    // QA3-U31: replicad „Point (x,y) not on curve CIRCLE …“ – obrysy skici se dotýkají (nulová tloušťka mezi profily)
    const pc = /^Point \(([-\d.e]+),\s*([-\d.e]+)\) not on curve (\w+)/i.exec(e.message);
    if (pc) return tr("Obrys skici nejde složit: v bodě [{0}; {1}] se profily dotýkají nebo na sebe nenavazují ({2}) – mezi nimi by vznikla nulová tloušťka. Profily oddělte (mezera), nebo je spojte do jednoho obrysu (oříznutím).", fmtPt(pc[1]), fmtPt(pc[2]), curveName(pc[3]));
    return e.message;
  }
  return tr("Operaci nelze provést s těmito parametry (např. příliš velký poloměr zaoblení nebo neplatná geometrie).");
}

type DocResult = BuildResult & { body: Shape | null };
/** poslední výsledek `buildDoc` – tentýž dokument podruhé (ověřovací stavba konzole a hned nato stavba aplikace, opakovaný „stav“) se nepočítá znovu */
let lastDocResult: { key: string; res: DocResult } | null = null;
/** dřívější výsledky dílů stavěných dlouho (LT28-20) */
let slowResults: { key: string; res: DocResult }[] = [];
const copyMeshData = (m: MeshData): MeshData => ({ vertices: m.vertices.slice(), normals: m.normals.slice(), triangles: m.triangles.slice(), faceGroups: m.faceGroups.slice(), lines: m.lines.slice(), edgeGroups: m.edgeGroups.slice(), ...(m.open ? { open: true } : {}) });
/** kopie výsledku: pole sítě se do UI předávají přenosem (původní pole tím zanikají) a těleso si jádro po další stavbě uvolní */
const copyDocResult = (x: DocResult): DocResult => ({ ...x, mesh: x.mesh ? copyMeshData(x.mesh) : null, vertices: x.vertices?.slice(), status: x.status.map((s) => ({ ...s })), body: x.body ? (x.body.clone() as Shape) : null });

/**
 * Závěr stavby dílu (MT28-17): `body` = konečné těleso, které prošlo rychlou kontrolou (null = přesná kontrola se nepouští), `m` = verdikt
 * rychlé kontroly. Vrátí stavy prvků s výsledkem závěrečné kontroly a verdikt přesné kontroly (null = neproběhla).
 */
export async function settleFinal(doc: CadDoc, body: Shape | null, status: FeatureStatus[], m: { valid?: boolean; faces: number; approx?: boolean }): Promise<{ status: FeatureStatus[]; exact: boolean | null }> {
  const sure = body ? finalExact(body) : null;
  const valid = sure ? sure.valid : m.valid;
  if (valid === false) {
    let steps = cachedSteps(doc);
    // tvar ze souboru nezná mezistavy: bez nich by vinu dostal poslední prvek
    if (!steps.length && doc.features.length > 1 && !status.some((s) => s.warning?.includes(invalidLeadText()))) {
      for (const b of (await buildShape(doc, Infinity, { preferActive: true, steps: true })).bodies) b.shape.delete();
      steps = cachedSteps(doc);
    }
    flagInvalidBody(doc.features, status, steps, sure ? (s) => isValidShape(s, true) : undefined, sure ? exactOnlyText(sure) : undefined);
  }
  return { status: settleBodyChecks(status, { ...m, valid, exact: !!sure }, invalidLeadText()), exact: sure ? sure.valid : null };
}

/** hotový výsledek stavby doplněný o přesnou kontrolu (těleso se znovu nestaví); už zkontrolovaný nebo neplatný se vrátí beze změny */
async function withExact(doc: CadDoc, x: DocResult): Promise<DocResult> {
  if (!x.metrics?.valid || x.metrics.approx || x.metrics.validCheck === "exact" || !x.body) return x;
  const f = await settleFinal(doc, x.body, x.status.map((s) => ({ ...s })), x.metrics);
  return f.exact === null ? x : { ...x, status: f.status, metrics: { ...x.metrics, valid: f.exact, validCheck: "exact" } };
}

/**
 * `opts.light`: lehká komponenta sestavy (díl velké sestavy STEP) – hrubší síť, objem a plocha ze sítě, bez kontroly platnosti.
 * `opts.exact`: platnost ověří přesná kontrola; bez ní je těleso jen „zběžně platné“ (stavba v aplikaci na ni nečeká, doplní se v klidu).
 */
export async function buildDoc(doc: CadDoc, opts: { tolerance?: number; onProgress?: BuildProgressFn; light?: boolean; quality?: MeshQuality; exact?: boolean } = {}): Promise<DocResult> {
  const t0 = Date.now();
  const key = JSON.stringify([doc.features, doc.variables ?? null, doc.bindings ?? null, doc.configs ?? null, doc.activeConfig ?? null, doc.material, doc.kind ?? "part", doc.activeBody ?? null, opts.tolerance ?? null, opts.light ?? null, opts.quality ?? null]);
  const hit = lastDocResult?.key === key ? lastDocResult : slowResults.find((x) => x.key === key);
  if (hit) {
    if (opts.exact && !opts.light) hit.res = await withExact(doc, hit.res);
    return { ...copyDocResult(hit.res), ms: Date.now() - t0 };
  }
  const { body, status, paramErrors, resolved, bodies } = await buildShape(doc, Infinity, { preferActive: true, onProgress: opts.onProgress });
  opts.onProgress?.({ index: doc.features.length, total: doc.features.length, phase: "mesh" });
  let sr = shapeResult(body, { status, paramErrors, t0, tolerance: opts.tolerance, light: opts.light, quality: opts.quality, exactBox: !opts.light && !doc.features.some((f) => f.type === "import") });
  // A5 (w24r4): referenční sítě (prvek Import s `ref`) – trojúhelníky do sítě výsledku; bez tělesa metriky ze sítě (přibližné)
  const refs = refImports(doc.features, status).map((f) => refMeshOf(f));
  if (refs.length) {
    const tri = refs.reduce((n, x) => n + x.triangles, 0);
    const mesh = withRefMeshes(sr.mesh, refs);
    if (sr.metrics) sr = { ...sr, mesh, metrics: { ...sr.metrics, refMesh: tri } };
    else {
      const lo = [0, 1, 2].map((k) => Math.min(...refs.map((x) => x.bbox[0][k]))) as Vec3;
      const hi = [0, 1, 2].map((k) => Math.max(...refs.map((x) => x.bbox[1][k]))) as Vec3;
      // objem jen u uzavřených sítí; otevřená síť = objem neurčen (⚠ geom.volume-failed), ne „0“ ani odhad
      const closed = refs.every((x) => x.volume !== null);
      const vol = closed ? refs.reduce((v, x) => v + (x.volume ?? 0), 0) : 0;
      sr = { ...sr, mesh, metrics: { volume: vol, area: refs.reduce((a, x) => a + x.area, 0), bbox: [lo, hi], faces: 0, edges: 0, approx: true, refMesh: tri, ...(closed ? {} : { volumeFailed: true }) } };
    }
  }
  // neplatné těleso, které žádný prvek nehlásí (velká tělesa se po prvcích nekontrolují) → varování prvku, u kterého vada vznikla;
  // úroveň „konečné těleso“: prvky, po kterých se platnost nekontrolovala, dostanou výsledek závěrečné kontroly (nebo důvod, proč není)
  let settled = status;
  if (sr.metrics) {
    const f = await settleFinal(doc, opts.exact && sr.metrics.valid && !sr.metrics.approx && !opts.light ? body : null, status, sr.metrics);
    settled = f.status;
    if (f.exact !== null) sr = { ...sr, metrics: { ...sr.metrics, valid: f.exact, validCheck: "exact" } };
  }
  // KT28-16: tělesa zaříznutá do sebe uvnitř jednoho dílu (lehká komponenta velké sestavy se nekontroluje – hlásí se v jejím dílu)
  const checked = opts.light ? settled : flagSplinters(body, solidsOf, doc.features, flagBodyOverlaps(bodies, doc.features, settled));
  const res: DocResult = { ...sr, status: checked, resolved, bodies: bodyInfos(bodies, bodies.length === 1 ? sr.metrics?.volume : undefined) };
  if (!missingBlobs(doc).length) {
    const cached = copyDocResult(res);
    if (lastDocResult && lastDocResult.res.ms >= SLOW.ms && (lastDocResult.res.metrics?.faces ?? 1e9) <= 3000) {
      slowResults.push(lastDocResult);
      for (const old of slowResults.splice(0, slowResults.length - SLOW.max)) old.res.body?.delete();
    } else lastDocResult?.res.body?.delete();
    lastDocResult = { key, res: cached };
  }
  return res;
}

/** Přehled těles dílu: rozsahy globálních indexů ploch a hran ve složeném tvaru (aktivní těleso je první) a objem. */
export function bodyInfos(bodies: NamedBody[], knownVolume?: number): BodyInfo[] {
  let fs = 0;
  let es = 0;
  return bodies.map((b, i) => {
    const faceCount = b.shape.faces.length;
    const edgeCount = b.shape.edges.length;
    let volume = knownVolume ?? 0;
    if (knownVolume === undefined)
      try {
        volume = volumeOf(b.shape);
      } catch (bug0) {
        noteBug(bug0, "build.bodyInfos");
        /* otevřené těleso */
      }
    const info: BodyInfo = { name: b.name, active: i === 0, faceStart: fs, faceCount, edgeStart: es, edgeCount, volume };
    fs += faceCount;
    es += edgeCount;
    return info;
  });
}

/** Síť ploch a hran tělesa rovnou jako typovaná pole (deska se stovkami děr rychle: w28rychlost/flat-mesh.ts). */
export const meshArrays = (body: Shape, tolerance: number, angular: number, round = false): KernelMesh => bodyMesh(body, tolerance, angular, round);

/** Síť, hrany, vrcholy a metriky libovolného tělesa (i složeného – např. podsestavy). */
export function shapeResult(body: Shape | null, o: { status?: FeatureStatus[]; paramErrors?: string[]; t0?: number; tolerance?: number; light?: boolean; quality?: MeshQuality; /** díl z postupu: přesná obálka i u složitého tvaru (import ji má ze sítě) */ exactBox?: boolean } = {}): BuildResult & { body: Shape | null } {
  const t0 = o.t0 ?? Date.now();
  const status = o.status ?? [];
  const paramErrors = o.paramErrors ?? [];
  const opts = { tolerance: o.tolerance };
  if (!body) return { status, paramErrors, mesh: null, metrics: null, ms: Date.now() - t0, body: null };
  // velká tělesa (import 46 MB: přesný kvádr 104 s, objem + plocha 20 s) a lehké komponenty: rychlý kvádr, adaptivní síť, metriky ze sítě
  const nFaces = countFaces(body.wrapped, BIG_FACES + 1);
  const big = !!o.light || nFaces > BIG_FACES;
  let tm = Date.now();
  const mp = withMeshQuality(big ? meshParams(quickDiag(body), o.light ? 0 : countFaces(body.wrapped), o.light) : { tolerance: meshTolerance(bboxDiag(body)), angular: MESH_ANGULAR }, o.quality);
  const tol = opts.tolerance ?? mp.tolerance;
  if (big) perfMark("kernel.bounds", Date.now() - tm, { light: o.light ? 1 : 0 });
  tm = Date.now();
  const m = meshArrays(body, tol, mp.angular, !big); // zaoblení děr a čepů bez zbytečně husté sítě (VE28-13); velká tělesa z ní berou objem → síť jádra
  if (big) perfMark("kernel.mesh", Date.now() - tm, { triangles: m.triangles.length / 3, tolerance: +tol.toFixed(3), wasmMB: wasmMB() });
  const faces = body.faces;
  const edges = body.edges;
  const faceIndex = new Map(faces.map((f, i) => [f.hashCode, i]));
  const edgeIndex = new Map(edges.map((e, i) => [e.hashCode, i]));
  // skupiny [začátek, počet, otisk plochy / hrany] → [začátek, počet, index plochy / hrany]
  const faceGroups = m.faceGroups;
  for (let i = 2; i < faceGroups.length; i += 3) faceGroups[i] = faceIndex.get(faceGroups[i]) ?? -1;
  const edgeGroups = m.edgeGroups;
  for (let i = 2; i < edgeGroups.length; i += 3) edgeGroups[i] = edgeIndex.get(edgeGroups[i]) ?? -1;
  let volume = 0;
  let area = 0;
  let volumeFailed = false;
  let inertia: UnitInertia | undefined;
  let bb: [Vec3, Vec3];
  let exact = !big;
  let measured = !big;
  if (big) {
    const mm = meshMetrics(m.vertices, m.triangles);
    volume = mm.volume;
    area = mm.area;
    exact = !!o.exactBox && faces.length <= 20 * BIG_FACES;
    bb = exact ? (body.boundingBox.bounds as [Vec3, Vec3]) : mm.bbox;
    if (exact && exactAffordable(faces)) {
      // MO28-83: hmotnost dílu z postupu má být přesná i u tisíců ploch (disk se zámky) – odhad ze sítě byl vedle až o 0,17 %
      tm = Date.now();
      const p = exactMass(body, mm.volume);
      if (p) ({ volume, area, inertia } = p);
      measured = !!p;
      perfMark("kernel.volume", Date.now() - tm, { faces: faces.length });
    }
  } else {
    try {
      const fine = splineMass(body); // plochy z hladkých křivek jádro integruje nepřesně (MO28-15)
      const vp = fine ? null : r.measureShapeVolumeProperties(body);
      volume = fine?.volume ?? vp!.volume;
      inertia = fine?.inertia ?? kernelInertia(vp!.wrapped);
      area = fine?.area ?? r.measureArea(body);
    } catch {
      volumeFailed = true; // otevřené těleso – objem 0 se v protokolu ohlásí (⚠ geom.volume-failed)
    }
    bb = body.boundingBox.bounds as [Vec3, Vec3];
  }
  // platnost a počet těles – u velmi složitých tvarů (sestavy) se kontrola platnosti vynechá (drahá)
  let valid: boolean | undefined;
  let solids: number | undefined;
  let free: number | undefined;
  try {
    // levné i u velkých těles (průchod topologií) – počet těles a volných ploch je znám, i když se platnost nekontroluje
    const comp = compositionOf(body);
    solids = comp.solids;
    free = comp.free;
    if (!big && faces.length <= FINAL_CHECK_FACES) valid = isValidShape(body);
  } catch (bug0) {
    noteBug(bug0, "build.shapeResult");
    /* bez kontroly */
  }
  // 22c: objem (a z něj hmotnost) jen z objemových těles – otevřená plocha ani skořepina bez „Uzavřít do tělesa“ objem
  // nemá (dřív „objem 5 cm³“ u plochy a 29 cm³ místo 24 u tělesa s volnou plochou); 0 těles → 0 a vrstvy nad tím ukážou „–“
  if (solids === 0) {
    volume = 0;
    volumeFailed = false; // bez tělesa není co měřit (objem „–“, ne ⚠ geom.volume-failed)
  } else if (free && measured && !volumeFailed)
    try {
      volume = solidsVolume(body);
    } catch (bug0) {
      noteBug(bug0, "build.shapeResult.2");
      /* zůstane objem celého tvaru */
    }
  if (!solids) inertia = undefined;
  else if (!measured || free || !inertia) inertia = meshInertia(m.vertices, m.triangles);
  return {
    status,
    paramErrors,
    body,
    ms: Date.now() - t0,
    mesh: { vertices: m.vertices, normals: m.normals, triangles: m.triangles, faceGroups, ...withoutSeams(body, m.lines, edgeGroups), ...(solids === 0 || free ? { open: true } : {}) },
    metrics: { volume, area, bbox: bb, faces: faces.length, edges: edges.length, valid, solids, ...(free ? { free } : {}), ...(measured ? {} : { approx: true, ...(exact ? { exactBox: true } : {}) }), ...(volumeFailed ? { volumeFailed: true } : {}), ...(inertia ? { inertia } : {}) },
    vertices: safeVertices(body),
  };
}

function safeVertices(body: Shape): Float32Array {
  try {
    return vertexPositions(body);
  } catch {
    return new Float32Array(0);
  }
}

/** Informace o ploše (pro „skicu na ploše“). */
export function faceInfo(body: Shape, index: number): FaceInfo | null {
  const f = body.faces[index];
  if (!f) return null;
  const planar = f.geomType === "PLANE";
  const c = f.center;
  const n = f.normalAt(c);
  // xDir kolmý na normálu (preferuje globální X, jinak Y)
  const ref: Vec3 = Math.abs(n.x) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const nv: Vec3 = [n.x, n.y, n.z];
  const dot = ref[0] * nv[0] + ref[1] * nv[1] + ref[2] * nv[2];
  const x: Vec3 = [ref[0] - dot * nv[0], ref[1] - dot * nv[1], ref[2] - dot * nv[2]];
  const xl = Math.hypot(...x) || 1;
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  return {
    index,
    planar,
    origin: [round(c.x), round(c.y), round(c.z)],
    normal: nv.map(round) as Vec3,
    xDir: x.map((v) => round(v / xl)) as Vec3,
  };
}
