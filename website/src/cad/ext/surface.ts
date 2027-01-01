/**
 * Plošné modelování (karta „Plochy“) – jako Surfaces v ZW3D / SolidWorks:
 * plošné vysunutí, rotace, rovinná plocha, tažení, šablonování, odsazení, prodloužení, oříznutí rovinou/skicou,
 * sešití, uzavření do tělesa, zesílení, rozdělení tělesa rovinou, nahrazení (posun) plochy, záplata z hran,
 * křivka průniku, promítnutí skici na plochu, šroubovice a tažení po šroubovici (závity, pružiny).
 *
 * Konvence modulu: plochy (Face/Shell) se do dokumentu ukládají vedle případného tělesa jako složené těleso
 * `makeCompound([těleso, plocha…])`. Operace „Sešít / Uzavřít / Zesílit“ pracují s volnými plochami (ty, které
 * nejsou součástí žádného solidu). Běží ve workeru i v Node (testy) – žádné DOM API.
 */
import { findLoops } from "../sketch";
import { buildSketch } from "../w28profil/chosen";
import { chainOf } from "../w28profil/pick";
import { extAxis, extDirection, extPlane, extPoint, hasPlaneDef, toAxisDef } from "./place";
import { subShapes } from "../fastbox";
import { tr } from "../i18n";
import * as r from "replicad";
import { THREAD_HINT, planeOf, sketchDrawing, sketchPathWire } from "../build";
import { pushPull, replacePlanarFace } from "../direct";
import { noteFeatureWarning } from "../feature-notes";
import { helixOf, reachNote, sweepOnHelix, threadGroove, threadReach } from "../feat/thread-helix";
import { helixSweepThread, helixThreadDims, pitchNote } from "../thread-spec";
import { cutGroove } from "../feat/thread-helix";
import { recordPlacement } from "../placements";
import { countSub, exactCheck } from "../check";
import { solidFromClosedFace } from "../surf-geom";
import type { BoolMode, CadDoc, PlaneName, Vec3 } from "../types";
import { registerExt, setExtTool, type ExtBuildCtx, type Shape, type SketchF } from "./registry";
import { noteBug } from "../w28hlaseni/quiet";
import { assertThickened, edgeTolerance } from "../w28nalezy/thicken-check";

type OC = any;
const oc = (): OC => r.getOC() as OC;
const DEG = Math.PI / 180;

// ---------------- pomocné ----------------

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown, d: string): string => (typeof v === "string" && v ? v : d);
const ids = (v: unknown): number[] => (Array.isArray(v) ? (v.filter((x) => typeof x === "number") as number[]) : []);
const sids = (v: unknown): string[] => (Array.isArray(v) ? (v.filter((x) => typeof x === "string") as string[]) : []);
const vec3 = (v: unknown, d: Vec3 = [0, 0, 0]): Vec3 => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number") ? (v as Vec3) : d);
const vec = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const scaleV = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const addV = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const lastSketch = (doc: CadDoc, skip = 0) => {
  const sk = doc.features.filter((f) => f.type === "sketch");
  return sk[sk.length - 1 - skip]?.id ?? "";
};

function needSketch(ctx: ExtBuildCtx, id: unknown, role: string): SketchF {
  const sk = typeof id === "string" ? ctx.sketches.get(id) : undefined;
  if (!sk) throw new Error(tr("Vyberte {0} (skica musí být v historii před tímto prvkem).", role));
  if (!sk.entities.some((e) => !e.construction)) throw new Error(tr("Skica „{0}“ je prázdná.", sk.name));
  return sk;
}

/** Křivky skici jako dráty: jedna souvislá (otevřená i uzavřená) křivka, jinak uzavřené profily. */
function sketchWires(sk: SketchF): r.Wire[] {
  try {
    return [sketchPathWire(sk, false)]; // profil plochy – automaticky uzavřená čára zůstane uzavřená
  } catch {
    const parts = openParts(sk);
    if (parts) return parts;
    const d = sketchDrawing(sk);
    if (!d) throw new Error(tr("Skica „{0}“ neobsahuje souvislou křivku ani uzavřený profil.", sk.name));
    const shape = closedFaces(sk);
    const faces = shape instanceof r.Face ? [shape] : shape.faces;
    const list = faces.flatMap((f) => [f.outerWire(), ...f.innerWires()]);
    if (!list.length) throw new Error(tr("Skica „{0}“ neobsahuje křivku.", sk.name));
    return list;
  }
}

/** OP28: neuzavřený obrys nebo víc samostatných čar – každý souvislý kus je vlastní drát; null = všechno je uzavřené, nebo to nejde. */
function openParts(sk: SketchF): r.Wire[] | null {
  const curves = sk.entities.filter((e) => !e.construction && e.type !== "point");
  const left = new Set(curves.map((e) => e.id));
  const groups: string[][] = [];
  for (const e of curves) {
    if (!left.has(e.id)) continue;
    const g = chainOf(curves, e.id, 1e-3);
    g.forEach((id) => left.delete(id));
    groups.push(g);
  }
  const { loops } = findLoops(curves);
  const inLoop = new Set(loops.flatMap((l) => l.sourceIds));
  if (curves.every((e) => inLoop.has(e.id))) return null;
  try {
    return groups.map((g) => sketchPathWire(buildSketch(sk, g), false));
  } catch (e) {
    noteBug(e, "surface.openParts");
    return null;
  }
}

/** Uzavřené profily skici jako plocha (s otvory) nebo složení více ploch. */
function closedFaces(sk: SketchF): r.AnyShape {
  const d = sketchDrawing(sk);
  if (!d) throw new Error(tr("Skica „{0}“ musí obsahovat uzavřený profil.", sk.name));
  const shape = (d.sketchOnPlane(planeOf(sk.plane)) as { faces(): r.AnyShape }).faces();
  if (!shape || shape.isNull || !shape.faces.length) throw new Error(tr("Skica „{0}“ neobsahuje uzavřený profil.", sk.name));
  return shape;
}

/** Skořepina (nebo jediná plocha) z libovolného tvaru – pro OCCT operace, které chtějí Shell/Face. */
/** stěna tloušťky |t| z uzavřené plochy (QA2-04): t > 0 ven, t < 0 dovnitř; jen platné objemové těleso, jinak chyba s důvodem */
function thickClosedFace(face: r.Face, t: number): r.Shape3D {
  const o = oc();
  let base: r.Shape3D;
  try {
    base = solidFromClosedFace(face);
  } catch {
    throw new Error(tr("Plochu se nepodařilo zesílit – plocha není uzavřená."));
  }
  const mk = new o.BRepOffsetAPI_MakeOffsetShape();
  let off: r.Shape3D;
  try {
    mk.PerformBySimple(base.wrapped, Math.abs(t) * (t > 0 ? 1 : -1));
    off = r.cast(mk.Shape()) as r.Shape3D;
  } catch {
    throw new Error(tr("Plochu se nepodařilo zesílit – zkuste menší tloušťku."));
  } finally {
    mk.delete();
  }
  const wall = (t > 0 ? off.cut(base) : base.cut(off)) as r.Shape3D;
  if (!r.isShape3D(wall) || !(Math.abs(r.measureVolume(wall)) > 1e-6) || !countSub(wall, "SOLID")) throw new Error(tr("Zesílení nevytvořilo objem – zkuste menší tloušťku."));
  return wall;
}

function shellOrFace(shape: r.AnyShape): r.AnyShape {
  if (shape instanceof r.Shell || shape instanceof r.Face) return shape;
  const shells = subShapes(shape, "SHELL").map((s) => r.cast(s as never));
  if (shells.length === 1) return shells[0];
  if (shells.length > 1) throw new Error(tr("Plochy netvoří jednu souvislou skořepinu – nejdřív je sešijte (Sešít plochy) nebo zvětšete toleranci."));
  const faces = shape.faces;
  if (faces.length === 1) return faces[0];
  throw new Error(tr("Plochy na sebe nenavazují – nejdřív je sešijte."));
}

/** Opraví orientaci solidu (záporný objem = obrácená skořepina). */
function fixSolid(shape: r.AnyShape): Shape {
  if (!r.isShape3D(shape)) throw new Error(tr("Výsledek není těleso."));
  let s: Shape = shape;
  if (r.measureVolume(s) < 0) {
    const o = oc();
    try {
      const fix = new o.ShapeFix_Solid(s.wrapped);
      fix.Perform(new o.Message_ProgressRange());
      const fixed = r.cast(fix.Solid());
      fix.delete();
      if (r.isShape3D(fixed)) s = fixed;
    } catch (bug0) {
      noteBug(bug0, "surface.fixSolid");
      /* zkusit otočení níže */
    }
    if (r.measureVolume(s) < 0) {
      const rev = r.cast(s.wrapped.Reversed());
      if (r.isShape3D(rev)) s = rev;
    }
  }
  return s;
}

/** Složené těleso z více částí; jediná 3D část se vrátí přímo. */
function asBody(parts: r.AnyShape[]): Shape {
  const live = parts.filter((p) => p && !p.isNull);
  if (!live.length) throw new Error(tr("Výsledek je prázdný."));
  if (live.length === 1 && r.isShape3D(live[0])) return live[0];
  return r.makeCompound(live) as Shape;
}

const solidsOf = (body: Shape): r.Solid[] => body.solids;

/** Plochy, které nejsou součástí žádného solidu (volné plochy / skořepiny). */
function freeFaces(body: Shape | null): r.Face[] {
  if (!body) return [];
  const inSolid = new Set(solidsOf(body).flatMap((s) => s.faces.map((f) => f.hashCode)));
  return body.faces.filter((f) => !inSolid.has(f.hashCode));
}

/** Nové těleso: zachová existující solidy i volné plochy a přidá novou plochu. */
function withSurface(ctx: ExtBuildCtx, surf: r.AnyShape | r.AnyShape[]): Shape {
  const add = Array.isArray(surf) ? surf : [surf];
  return ctx.body ? asBody([ctx.body, ...add]) : asBody(add);
}

/** Nahradí volné plochy novými (solidy zůstávají). */
function replaceFree(ctx: ExtBuildCtx, parts: r.AnyShape[]): Shape {
  return asBody([...(ctx.body ? solidsOf(ctx.body) : []), ...parts]);
}

function fuseAll(parts: Shape[]): Shape {
  let acc = parts[0];
  for (const p of parts.slice(1)) acc = acc.fuse(p);
  return acc;
}

/** Solid z operace → booleovsky s existujícími solidy; volné plochy zůstanou (pokud `consumeFree` není true). */
function applySolid(ctx: ExtBuildCtx, solid: Shape, mode: BoolMode, consumeFree = false): Shape {
  const solids = ctx.body ? solidsOf(ctx.body) : [];
  const free = consumeFree ? [] : freeFaces(ctx.body);
  let result: Shape = solid;
  if (solids.length && mode !== "new") {
    const base = fuseAll(solids as Shape[]);
    if (mode === "cut") result = base.cut(solid);
    else if (mode === "intersect") result = base.intersect(solid);
    else result = base.fuse(solid);
  }
  return asBody([result, ...free]);
}

function bboxDiag(s: Shape | null) {
  if (!s) return 200;
  const [[x0, y0, z0], [x1, y1, z1]] = s.boundingBox.bounds;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 200;
}

/** Velký kvádr na jedné straně základní roviny (side = +1 ponechá kladnou stranu → kvádr leží na záporné). */
function sideBox(pl: r.Plane, removeSide: 1 | -1, D: number): r.Solid {
  // hranol nad velkým čtvercem v rovině (rovina může být obecná – plocha modelu, tři body…)
  const n = norm(vec(pl.zDir));
  return r.basicFaceExtrusion(planeFace(pl, D), new r.Vector(scaleV(n, removeSide * D)));
}

/** Velká čtvercová plocha v základní rovině. */
function planeFace(pl: r.Plane, D: number): r.Face {
  const P = (x: number, y: number) => vec(pl.toWorldCoords([x, y]));
  const w = r.assembleWire([r.makeLine(P(-D, -D), P(D, -D)), r.makeLine(P(D, -D), P(D, D)), r.makeLine(P(D, D), P(-D, D)), r.makeLine(P(-D, D), P(-D, -D))]);
  return r.makeFace(w);
}

/** Sešití ploch do skořepiny (tolerancí). `freeEdges` = počet volných (nesešitých) hran → 0 = uzavřená skořepina. */
function sewInfo(faces: r.AnyShape[], tol = 1e-4): { shape: r.AnyShape; freeEdges: number } {
  if (!faces.length) throw new Error(tr("Není co sešít – nejdřív vytvořte plochy."));
  const o = oc();
  const s = new o.BRepBuilderAPI_Sewing(tol, true, true, true, false);
  try {
    for (const f of faces) s.Add(f.wrapped);
    s.Perform(new o.Message_ProgressRange());
    const freeEdges = Number(s.NbFreeEdges());
    const shape = faces.length === 1 ? faces[0] : r.cast(r.downcast(s.SewedShape()));
    return { shape, freeEdges };
  } finally {
    s.delete();
  }
}
const sew = (faces: r.AnyShape[], tol = 1e-4): r.AnyShape => sewInfo(faces, tol).shape;

/** Volné plochy jako jedno 3D těleso (skořepina / složené), na kterém lze dělat booleovské operace. */
function surfaceBody(faces: r.Face[]): Shape {
  const s = sew(faces);
  return r.isShape3D(s) ? s : (r.makeCompound([s]) as Shape);
}

function shellFaces(s: r.AnyShape): r.Face[] {
  return (s as Shape).faces ?? [];
}

/** Otevřený drát rotovaný kolem osy → plocha. */
function revolveWire(wire: r.Wire, origin: Vec3, dir: Vec3, angleDeg: number): r.AnyShape {
  const o = oc();
  const ax = r.makeAx1(origin, dir);
  const b = new o.BRepPrimAPI_MakeRevol(wire.wrapped, ax, Math.max(0.1, Math.min(360, angleDeg)) * DEG, false);
  try {
    return r.cast(b.Shape());
  } finally {
    b.delete();
    ax.delete();
  }
}

/** Drát vysunutý o vektor → plocha (skořepina). */
function extrudeWire(wire: r.Wire, start: Vec3, v: Vec3): r.AnyShape {
  const [shell] = r.complexExtrude(wire, start, v, undefined, true);
  return shell;
}

/** Hrany seřazené do souvislé smyčky podle koncových bodů. */
function orderEdges(edges: r.Edge[]): r.Edge[] {
  const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4;
  const out: r.Edge[] = [edges[0]];
  const used = new Set([0]);
  let end = vec(edges[0].endPoint);
  while (out.length < edges.length) {
    let found = false;
    for (let i = 0; i < edges.length; i++) {
      if (used.has(i)) continue;
      const e = edges[i];
      if (near(vec(e.startPoint), end)) {
        out.push(e);
        end = vec(e.endPoint);
      } else if (near(vec(e.endPoint), end)) {
        out.push(e);
        end = vec(e.startPoint);
      } else continue;
      used.add(i);
      found = true;
      break;
    }
    if (!found) throw new Error(tr("Vybrané hrany netvoří souvislou uzavřenou smyčku."));
  }
  return out;
}

const PLANES = [
  { v: "XY", l: "XY" },
  { v: "XZ", l: "XZ" },
  { v: "YZ", l: "YZ" },
];
const TAB = "surface" as const;

// ---------------- Plochy ----------------

registerExt({
  ext: "surf.extrude",
  label: tr("Plošné vysunutí"),
  icon: "surf-extrude",
  tone: "create",
  tab: TAB,
  group: "Plochy",
  big: true,
  order: 1,
  hint: tr("křivka skici (i otevřená) vysunutá do plochy"),
  make: (doc) => ({ sketchId: lastSketch(doc), distance: 20, symmetric: false, reverse: false }),
  params: [
    { key: "sketchId", label: tr("Skica (křivka)"), kind: "sketch" },
    { key: "distance", label: tr("Vzdálenost"), kind: "number", min: 0.01 },
    { key: "dir", label: tr("Směr vysunutí"), kind: "direction", allowNormal: true, hint: tr("výchozí kolmo na rovinu skici; jinak osa, vektor, hrana nebo normála plochy") },
    { key: "symmetric", label: tr("Symetricky na obě strany"), kind: "bool" },
    { key: "reverse", label: tr("Opačný směr"), kind: "bool" },
  ],
  build: (d, ctx) => {
    const sk = buildSketch(needSketch(ctx, d.sketchId, tr("skicu s křivkou")), sids(d.curves));
    const dist = num(d.distance);
    if (!(dist > 0)) throw new Error(tr("Vzdálenost musí být kladná."));
    const pl = planeOf(sk.plane);
    // směr: kolmo na skicu (výchozí, jako dřív), nebo zadaný osou / vektorem / odkazem
    const n = extDirection(d, ctx, "dir", { base: { normal: norm(vec(pl.zDir)), xDir: vec(pl.xDir) } });
    const len = (d.reverse ? -1 : 1) * dist;
    const shells: r.AnyShape[] = [];
    for (const w of sketchWires(sk)) {
      const start = vec(w.startPoint);
      if (d.symmetric) {
        const from = addV(start, scaleV(n, -len / 2));
        shells.push(extrudeWire(w.translate(scaleV(n, -len / 2)) as r.Wire, from, scaleV(n, len)));
      } else shells.push(extrudeWire(w, start, scaleV(n, len)));
    }
    return withSurface(ctx, shells.length > 1 ? sew(shells) : shells[0]);
  },
});

registerExt({
  ext: "surf.revolve",
  label: tr("Plošná rotace"),
  icon: "surf-revolve",
  tone: "create",
  tab: TAB,
  group: "Plochy",
  big: true,
  order: 2,
  hint: tr("otevřený profil rotovaný kolem osy (osa skici, čára skici, hrana, válcová plocha, dva body…)"),
  make: (doc) => ({ sketchId: lastSketch(doc), angle: 360, axis: { kind: "sketchY" } }),
  params: [
    { key: "sketchId", label: tr("Skica (profil)"), kind: "sketch" },
    { key: "angle", label: tr("Úhel"), kind: "number", unit: "°", min: 0.1, max: 360 },
    { key: "axis", label: tr("Osa rotace"), kind: "axis", sketchKey: "sketchId" },
  ],
  build: (d, ctx) => {
    const sk = buildSketch(needSketch(ctx, d.sketchId, tr("skicu s profilem")), sids(d.curves));
    const pl = planeOf(sk.plane);
    // osa: osy skici (dřívější „x“ / „y“) beze změny výpočtu, jinak čára skici / hrana / válcová plocha / dva body / globální osa…
    const ad = toAxisDef(d.axis) ?? { kind: "sketchY" };
    const fromSketch = ad.kind === "sketchX" || ad.kind === "sketchY";
    const ax = fromSketch ? { origin: vec(pl.origin), dir: norm(vec(ad.kind === "sketchX" ? pl.xDir : pl.yDir)) } : extAxis(d, ctx, "axis", { sketchKey: "sketchId" });
    const dir = ax.dir;
    const origin = ax.origin;
    const parts = sketchWires(sk).map((w) => revolveWire(w, origin, dir, num(d.angle, 360)));
    return withSurface(ctx, parts.length > 1 ? sew(parts) : parts[0]);
  },
});

registerExt({
  ext: "surf.planar",
  label: tr("Rovinná plocha"),
  icon: "surf-planar",
  tone: "create",
  tab: TAB,
  group: "Plochy",
  order: 3,
  hint: tr("uzavřený profil skici → rovinná plocha (i s otvory)"),
  make: (doc) => ({ sketchId: lastSketch(doc) }),
  params: [{ key: "sketchId", label: tr("Skica (uzavřený profil)"), kind: "sketch" }],
  build: (d, ctx) => withSurface(ctx, closedFaces(needSketch(ctx, d.sketchId, tr("skicu s uzavřeným profilem")))),
});

registerExt({
  ext: "surf.sweep",
  label: tr("Tažení plochy"),
  icon: "surf-sweep",
  tone: "create",
  tab: TAB,
  group: "Plochy",
  big: true,
  order: 4,
  hint: tr("otevřený profil tažený po dráze (druhá skica)"),
  make: (doc) => ({ profileId: lastSketch(doc, 1), pathId: lastSketch(doc), frenet: false }),
  params: [
    { key: "profileId", label: tr("Profil (skica)"), kind: "sketch" },
    { key: "pathId", label: tr("Dráha (skica)"), kind: "sketch" },
    { key: "frenet", label: tr("Frenet (profil se natáčí s dráhou)"), kind: "bool" },
  ],
  build: (d, ctx) => {
    const prof = buildSketch(needSketch(ctx, d.profileId, tr("skicu profilu")), sids(d.curves));
    const path = needSketch(ctx, d.pathId, tr("skicu dráhy"));
    if (prof.id === path.id) throw new Error(tr("Profil a dráha musí být dvě různé skici."));
    const spine = sketchPathWire(path);
    const parts = sketchWires(prof).map((w) => r.genericSweep(w, spine, { frenet: !!d.frenet }, true)[0]);
    return withSurface(ctx, parts.length > 1 ? sew(parts) : parts[0]);
  },
});

registerExt({
  ext: "surf.loft",
  label: tr("Šablonování ploch"),
  icon: "surf-loft",
  tone: "create",
  tab: TAB,
  group: "Plochy",
  order: 5,
  hint: tr("plocha přes 2 a více křivek (v různých rovinách)"),
  make: (doc) => ({ sketchIds: [lastSketch(doc, 1), lastSketch(doc)].filter(Boolean), ruled: false }),
  params: [
    { key: "sketchIds", label: tr("Křivky (skici v pořadí)"), kind: "sketches" },
    { key: "ruled", label: tr("Přímkové plochy (bez vyhlazení)"), kind: "bool" },
  ],
  build: (d, ctx) => {
    const list = sids(d.sketchIds).map((id) => needSketch(ctx, id, "skici"));
    if (list.length < 2) throw new Error(tr("Šablonování potřebuje alespoň dvě skici."));
    const wires = list.map((sk) => sketchWires(sk)[0]);
    const [first, ...rest] = wires.map((w) => new r.Sketch(w));
    const shell = first.loftWith(rest, { ruled: !!d.ruled }, true);
    return withSurface(ctx, shell);
  },
});

// ---------------- Úpravy ploch ----------------

registerExt({
  ext: "surf.offset",
  label: tr("Odsazená plocha"),
  icon: "surf-offset",
  tone: "feature",
  tab: TAB,
  group: "Úpravy ploch",
  big: true,
  order: 10,
  hint: tr("kopie plochy odsazená po normále (bez výběru = všechny volné plochy)"),
  pick: { kind: "faces", key: "faces" },
  rollback: true,
  make: (_doc, extra) => ({ faces: ids(extra?.faces), distance: 5, keepOriginal: true }),
  params: [
    { key: "faces", label: tr("Plochy"), kind: "faces", hint: tr("nic = všechny volné plochy") },
    { key: "distance", label: tr("Odsazení"), kind: "number", step: 0.5, hint: tr("záporné = opačným směrem") },
    { key: "keepOriginal", label: tr("Zachovat původní plochu"), kind: "bool" },
  ],
  build: (d, ctx) => {
    if (!ctx.body) throw new Error(tr("Nejdřív vytvořte plochu nebo těleso."));
    const dist = num(d.distance);
    if (!dist) throw new Error(tr("Odsazení nesmí být nulové."));
    const sel = ids(d.faces);
    const faces = sel.length ? sel.map((i) => ctx.body!.faces[i]).filter(Boolean) : freeFaces(ctx.body);
    if (!faces.length) throw new Error(tr("Vyberte plochy k odsazení."));
    const offs = faces.map((f) => {
      try {
        return r.makeOffset(f, dist);
      } catch {
        throw new Error(tr("Tuto plochu se nepodařilo odsadit – zkuste menší vzdálenost."));
      }
    });
    const res = offs.length > 1 ? sew(offs) : offs[0];
    if (d.keepOriginal !== false) return withSurface(ctx, res);
    if (!sel.length) return replaceFree(ctx, [res]); // bez výběru: všechny volné plochy nahradí odsazené
    // vybrané plochy bez zachování: volné plochy se nahradí odsazenými, ostatní volné zůstanou; plocha tělesa (solidu)
    // zůstat musí – bez ní by těleso přestalo být uzavřené (ohlásí se varováním, ne potichu)
    const free = freeFaces(ctx.body);
    const isFree = (f: r.Face) => free.some((x) => x.isSame(f));
    const inSolid = faces.filter((f) => !isFree(f)).length;
    if (inSolid) noteFeatureWarning(tr("Původní plochy tělesa ({0}) zůstávají – plochu solidu odstranit nelze; nahrazují se jen volné plochy.", inSolid));
    return replaceFree(ctx, [...free.filter((x) => !faces.some((f) => f.isSame(x))), res]);
  },
});

registerExt({
  ext: "surf.extend",
  label: tr("Prodloužit plochu"),
  icon: "surf-extend",
  tone: "feature",
  tab: TAB,
  group: "Úpravy ploch",
  order: 11,
  hint: tr("rovinná plocha se zvětší o danou délku po celém obvodu; zakřivená v parametrech plochy (uzavřený obvod válce se neprodlužuje). Jednu hranu prodlouží Prodloužit přes hranu"),
  pick: { kind: "faces", key: "faces" },
  rollback: true,
  make: (_doc, extra) => ({ faces: ids(extra?.faces), length: 10 }),
  params: [
    { key: "faces", label: tr("Plochy"), kind: "faces" },
    { key: "length", label: tr("Délka prodloužení"), kind: "number", min: 0.01, hint: tr("po celém obvodu plochy; jen od jedné hrany (strana, délka) → Plochy › Prodloužit přes hranu") },
  ],
  build: (d, ctx) => {
    if (!ctx.body) throw new Error(tr("Nejdřív vytvořte plochu."));
    const len = num(d.length);
    if (!(len > 0)) throw new Error(tr("Délka musí být kladná."));
    const sel = ids(d.faces);
    if (!sel.length) throw new Error(tr("Vyberte plochu k prodloužení."));
    const all = ctx.body.faces;
    const picked = new Set(sel);
    const kept = freeFaces(ctx.body).filter((f) => !sel.some((i) => all[i]?.isSame(f)));
    const extended = sel.map((i) => {
      const f = all[i];
      if (!f) throw new Error(tr("Vybraná plocha už v modelu není."));
      if (f.geomType === "PLANE") {
        const w = f.outerWire().offset2D(len, "arc");
        return r.makeFace(w);
      }
      // zakřivená plocha: rozšíření v parametrickém prostoru
      const o = oc();
      const { uMin, uMax, vMin, vMax } = f.UVBounds;
      const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      // QA3-B125: jádro vrací plochu přímo (ne handle s .get()); uzavřený periodický směr (obvod válce) se neprodlužuje –
      // přesah přes 360° by dal plochu sama přes sebe, prodlužuje se jen otevřený směr (výška pláště)
      const handle = (o.BRep_Tool.Surface_2 ?? o.BRep_Tool.Surface)(f.wrapped);
      const surf = typeof handle?.get === "function" ? handle.get() : handle;
      const full = (periodic: boolean, period: () => number, a: number, b: number) => periodic && b - a >= period() - 1e-7;
      const uFull = full(!!surf.IsUPeriodic?.(), () => surf.UPeriod(), uMin, uMax);
      const vFull = full(!!surf.IsVPeriodic?.(), () => surf.VPeriod(), vMin, vMax);
      // body plochy v SKUTEČNÝCH parametrech (pointOnSurface replicadu bere parametry normované 0–1 – dřív zkreslilo délku)
      const pu = (u: number, v: number): Vec3 => {
        const p = surf.Value(u, v);
        const out: Vec3 = [p.X(), p.Y(), p.Z()];
        p.delete();
        return out;
      };
      const du = uFull ? 0 : (len * (uMax - uMin)) / Math.max(1e-6, dist(pu(uMin, (vMin + vMax) / 2), pu(uMax, (vMin + vMax) / 2)));
      const dv = vFull ? 0 : (len * (vMax - vMin)) / Math.max(1e-6, dist(pu((uMin + uMax) / 2, vMin), pu((uMin + uMax) / 2, vMax)));
      const mk = new o.BRepBuilderAPI_MakeFace(surf, uMin - du, uMax + du, vMin - dv, vMax + dv, 1e-6);
      try {
        const face = r.cast(mk.Shape());
        if (!(face instanceof r.Face)) throw new Error("x");
        return face;
      } catch {
        throw new Error(tr("Zakřivenou plochu tohoto typu nelze prodloužit – použijte Odsazenou plochu nebo ji vytvořte znovu větší."));
      } finally {
        mk.delete();
      }
    });
    void picked;
    return replaceFree(ctx, [...kept, ...extended]);
  },
});

registerExt({
  ext: "surf.trimPlane",
  label: tr("Oříznout rovinou"),
  icon: "surf-trim",
  tone: "cut",
  tab: TAB,
  group: "Úpravy ploch",
  order: 12,
  hint: tr("odřízne část volných ploch na jedné straně roviny"),
  make: () => ({ plane: "XY", offset: 0, keep: "positive" }),
  params: [
    { key: "planeDef", label: tr("Rovina odkazem"), kind: "plane", hint: tr("plocha modelu, tři body, pomocná rovina… – má přednost před základní rovinou níže") },
    { key: "plane", label: tr("Rovina"), kind: "enum", options: PLANES },
    { key: "offset", label: tr("Odsazení roviny"), kind: "number" },
    { key: "keep", label: tr("Ponechat stranu"), kind: "enum", options: [{ v: "positive", l: tr("+ (po normále)") }, { v: "negative", l: "−" }] },
  ],
  build: (d, ctx) => {
    const free = freeFaces(ctx.body);
    if (!free.length) throw new Error(tr("Není co oříznout – vytvořte nejdřív plochu."));
    const D = bboxDiag(ctx.body) * 4;
    const box = sideBox(extPlane(d, ctx), str(d.keep, "positive") === "positive" ? -1 : 1, D);
    const cut = surfaceBody(free).cut(box);
    if (!shellFaces(cut).length) throw new Error(tr("Rovina plochu neprotíná na zvolené straně nic nezůstalo – otočte stranu."));
    return replaceFree(ctx, [cut]);
  },
});

registerExt({
  ext: "surf.trimSketch",
  label: tr("Oříznout skicou"),
  icon: "surf-trim-sketch",
  tone: "cut",
  tab: TAB,
  group: "Úpravy ploch",
  order: 13,
  hint: tr("uzavřený profil skici promítnutý na plochy – ponechá vnitřek nebo vnějšek"),
  make: (doc) => ({ sketchId: lastSketch(doc), keep: "inside" }),
  params: [
    { key: "sketchId", label: tr("Skica (uzavřený profil)"), kind: "sketch" },
    { key: "keep", label: tr("Ponechat"), kind: "enum", options: [{ v: "inside", l: tr("Vnitřek profilu") }, { v: "outside", l: tr("Vnějšek") }] },
  ],
  build: (d, ctx) => {
    const free = freeFaces(ctx.body);
    if (!free.length) throw new Error(tr("Není co oříznout – vytvořte nejdřív plochu."));
    const sk = needSketch(ctx, d.sketchId, tr("skicu s uzavřeným profilem"));
    const D = bboxDiag(ctx.body) * 4;
    const pl = planeOf(sk.plane);
    const n = norm(vec(pl.zDir));
    const dr = sketchDrawing(sk);
    if (!dr) throw new Error(tr("Skica musí obsahovat uzavřený profil."));
    const prism = (dr.sketchOnPlane(pl).extrude(2 * D) as Shape).translate(scaleV(n, -D));
    const surf = surfaceBody(free);
    const res = str(d.keep, "inside") === "inside" ? surf.intersect(prism) : surf.cut(prism);
    if (!shellFaces(res).length) throw new Error(tr("Profil skici plochu neprotíná."));
    return replaceFree(ctx, [res]);
  },
});

registerExt({
  ext: "surf.sew",
  label: tr("Sešít plochy"),
  icon: "surf-sew",
  tone: "feature",
  tab: TAB,
  group: "Úpravy ploch",
  order: 14,
  hint: tr("spojí volné plochy do jedné skořepiny"),
  make: () => ({ tolerance: 0.01 }),
  params: [{ key: "tolerance", label: tr("Tolerance"), kind: "number", min: 0.0001, step: 0.01 }],
  build: (d, ctx) => {
    const free = freeFaces(ctx.body);
    if (free.length < 2) throw new Error(tr("K sešití jsou potřeba alespoň dvě volné plochy."));
    return replaceFree(ctx, [sew(free, num(d.tolerance, 0.01))]);
  },
});

registerExt({
  ext: "surf.close",
  label: tr("Uzavřít do tělesa"),
  icon: "surf-close",
  tone: "feature",
  tab: TAB,
  group: "Těleso ↔ plocha",
  big: true,
  order: 20,
  hint: tr("uzavřené volné plochy → solid (lze sloučit/odebrat s existujícím tělesem)"),
  // výchozí Přidat (jako formulář): bez tělesa v dílu je totéž co dřívější „new“, s tělesem se výsledek sloučí místo náhrady
  make: () => ({ mode: "add", tolerance: 0.01 }),
  params: [
    { key: "tolerance", label: tr("Tolerance sešití"), kind: "number", min: 0.0001, step: 0.01 },
    { key: "mode", label: tr("Operace"), kind: "mode", newLabel: tr("Nahradit tělesa") },
  ],
  build: (d, ctx) => {
    const free = freeFaces(ctx.body);
    if (!free.length) throw new Error(tr("Nejsou žádné volné plochy k uzavření."));
    const info = sewInfo(free, num(d.tolerance, 0.01));
    if (info.freeEdges > 0) throw new Error(tr("Plochy neuzavírají objem – {0} volných hran (chybí stěna nebo jsou mezery; zvětšete toleranci).", info.freeEdges));
    const shell = shellOrFace(info.shape);
    // QA2-03: jedna uzavřená (periodická) plocha bez volných hran – plný anuloid, koule – objem uzavírá; počet ploch nerozhoduje
    if (shell instanceof r.Face) {
      let one: r.Shape3D;
      try {
        one = solidFromClosedFace(shell);
      } catch {
        throw new Error(tr("Plocha neuzavírá objem – zkontrolujte, že je uzavřená (bez volných hran)."));
      }
      if (!(Math.abs(r.measureVolume(one)) > 1e-6)) throw new Error(tr("Plocha neuzavírá objem – zkontrolujte, že je uzavřená (bez volných hran)."));
      return applySolid(ctx, fixSolid(one), str(d.mode, "add") as BoolMode, true);
    }
    const o = oc();
    let solid: r.AnyShape;
    try {
      const fix = new o.ShapeFix_Solid();
      solid = r.cast(fix.SolidFromShell(shell.wrapped));
      fix.delete();
    } catch {
      throw new Error(tr("Plochy neuzavírají objem – zkontrolujte, že na sebe navazují (Sešít plochy)."));
    }
    if (!r.isShape3D(solid) || !(Math.abs(r.measureVolume(solid)) > 1e-6)) throw new Error(tr("Plochy neuzavírají objem – chybí některá stěna nebo jsou mezery."));
    return applySolid(ctx, fixSolid(solid), str(d.mode, "add") as BoolMode, true);
  },
});

registerExt({
  ext: "surf.thicken",
  label: tr("Zesílit plochu"),
  icon: "surf-thicken",
  tone: "feature",
  tab: TAB,
  group: "Těleso ↔ plocha",
  big: true,
  order: 21,
  hint: tr("z VOLNÝCH ploch (bez tělesa) vznikne solid dané tloušťky; plochy existujícího tělesa zesílí Tvorba › Zesílit"),
  make: () => ({ thickness: 2, side: "normal", mode: "add" }),
  params: [
    { key: "thickness", label: tr("Tloušťka"), kind: "number", min: 0.01, step: 0.5 },
    { key: "side", label: tr("Strana"), kind: "enum", options: [{ v: "normal", l: tr("Po normále") }, { v: "reverse", l: tr("Proti normále") }] },
    { key: "mode", label: tr("Operace"), kind: "mode", newLabel: tr("Nahradit tělesa") },
  ],
  build: (d, ctx) => {
    const free = freeFaces(ctx.body);
    if (!free.length) throw new Error(tr("Nejsou žádné volné plochy k zesílení."));
    const t = num(d.thickness) * (str(d.side, "normal") === "reverse" ? -1 : 1);
    if (!t) throw new Error(tr("Tloušťka musí být kladná."));
    const sewn = sewInfo(free);
    const shell = shellOrFace(sewn.shape);
    // QA2-04: jedna uzavřená plocha (plný anuloid, koule) – MakeThickSolid ji nezesílí (nemá okraj); stěna = rozdíl tělesa
    // z plochy a jeho odsazení: „po normále“ = ven (přidá materiál vně plochy), „proti normále“ = dovnitř
    if (shell instanceof r.Face && sewn.freeEdges === 0) return applySolid(ctx, fixSolid(thickClosedFace(shell, t)), str(d.mode, "add") as BoolMode, true);
    const o = oc();
    const mk = new o.BRepOffsetAPI_MakeThickSolid();
    const before = edgeTolerance(shell);
    let solid: r.AnyShape;
    try {
      mk.MakeThickSolidBySimple(shell.wrapped, t);
      mk.Build(new o.Message_ProgressRange());
      solid = r.cast(mk.Shape());
    } catch {
      throw new Error(tr("Plochu se nepodařilo zesílit – zkuste menší tloušťku nebo nejdřív plochy sešijte."));
    } finally {
      mk.delete();
    }
    if (!r.isShape3D(solid) || !(Math.abs(r.measureVolume(solid)) > 1e-6)) throw new Error(tr("Zesílení nevytvořilo objem – zkuste menší tloušťku."));
    const thick = fixSolid(solid);
    assertThickened(shell, before, free, thick, t);
    return applySolid(ctx, thick, str(d.mode, "add") as BoolMode, true);
  },
});

/**
 * QA3-U08: rovina příkazu Rozdělit těleso. Rovina odkazem má přednost; základní rovina: nově (`pos`) odsazení = poloha na
 * kolmé ose (normála +Z / +Y / +X), starší dokumenty = normála základní roviny jádra (XZ → −Y) a odsazení po ní.
 * `flip` obrátí normálu (prohodí stranu + a −).
 */
export function splitPlane(d: Record<string, unknown>, ctx: Parameters<typeof extPlane>[1]): r.Plane {
  const flip = d.flip === true || d.flip === 1 || d.flip === "1" || d.flip === "true";
  if (hasPlaneDef(d) || d.pos) return extPlane(d, ctx, { flip });
  const name = (["XY", "XZ", "YZ"].includes(String(d.plane)) ? d.plane : "XY") as PlaneName;
  const off = num(d.offset);
  const s = flip ? -1 : 1;
  if (name === "XY") return new r.Plane([0, 0, off], [1, 0, 0], [0, 0, s]);
  if (name === "XZ") return new r.Plane([0, -off, 0], [1, 0, 0], [0, -s, 0]);
  return new r.Plane([off, 0, 0], [0, 1, 0], [s, 0, 0]);
}

registerExt({
  ext: "surf.split",
  label: tr("Rozdělit těleso"),
  icon: "surf-split",
  tone: "cut",
  tab: TAB,
  group: "Těleso ↔ plocha",
  order: 22,
  hint: tr("rozřízne solid rovinou – obě části zůstanou, nebo jen jedna"),
  // QA3-U08: `pos: 1` = odsazení je POLOHA roviny na kolmé ose (XZ → Y = odsazení), stejně jako u Rozříznout a Rozdělit
  // na tělesa; starší dokumenty bez `pos` mají původní význam (odsazení po normále základní roviny, u XZ normála −Y)
  make: () => ({ plane: "XY", offset: 0, keep: "both", flip: false, pos: 1 }),
  params: [
    { key: "planeDef", label: tr("Rovina odkazem"), kind: "plane", hint: tr("plocha modelu, tři body, pomocná rovina… – má přednost před základní rovinou níže") },
    { key: "plane", label: tr("Rovina"), kind: "enum", options: PLANES },
    { key: "offset", label: tr("Poloha roviny"), kind: "number", hint: tr("souřadnice na kolmé ose: XY → Z, XZ → Y, YZ → X (stejně jako u Rozříznout a Rozdělit na tělesa)") },
    { key: "flip", label: tr("Obrátit směr"), kind: "bool", hint: tr("prohodí stranu + a − (normála roviny opačně)") },
    { key: "keep", label: tr("Ponechat"), kind: "enum", options: [{ v: "both", l: tr("Obě části") }, { v: "positive", l: tr("+ strana (ve směru normály)") }, { v: "negative", l: tr("− strana (proti normále)") }] },
  ],
  build: (d, ctx) => {
    const solids = ctx.body ? solidsOf(ctx.body) : [];
    if (!solids.length) throw new Error(tr("Rozdělit lze jen těleso (solid)."));
    const base = fuseAll(solids as Shape[]);
    const res = base.split(splitPlane(d, ctx));
    const keep = str(d.keep, "both");
    const parts = (keep === "both" ? [res.positive, res.negative] : keep === "positive" ? [res.positive] : [res.negative]).filter((p): p is r.Solid | r.Compound => !!p);
    if (!parts.length) throw new Error(tr("Rovina těleso neprotíná."));
    return asBody([...parts, ...freeFaces(ctx.body)]);
  },
});

registerExt({
  ext: "surf.replaceFace",
  label: tr("Nahradit plochu (posun)"),
  icon: "surf-replace",
  tone: "feature",
  tab: TAB,
  group: "Těleso ↔ plocha",
  order: 23,
  hint: tr("rovinná plocha tělesa se posune po normále a sousední plochy se dotáhnou"),
  pick: { kind: "faces", key: "faces" },
  rollback: true,
  make: (_doc, extra) => ({ faces: ids(extra?.faces), distance: 5 }),
  params: [
    { key: "faces", label: tr("Plochy tělesa"), kind: "faces" },
    { key: "distance", label: tr("Posun"), kind: "number", step: 0.5, hint: tr("záporně dovnitř") },
  ],
  build: (d, ctx) => {
    if (!ctx.body || !solidsOf(ctx.body).length) throw new Error(tr("Nahradit plochu lze jen na tělese (solidu)."));
    const sel = ids(d.faces);
    if (!sel.length) throw new Error(tr("Vyberte plochu tělesa."));
    const dist = num(d.distance, 5);
    if (!dist) throw new Error(tr("Posun nesmí být nulový."));
    // QA3-B22: operace jen nad solidy – volné plochy v modelu zůstanou beze změny (dřív booleovská operace celého
    // složeného tvaru vrátila prázdné těleso); QA3-B23: přesný posun jedné rovinné plochy (sousední plochy se dotáhnou)
    const all = ctx.body.faces;
    const picked = sel.map((i) => all[i]).filter(Boolean);
    if (!picked.length) throw new Error(tr("Vyberte plochu tělesa."));
    const free = freeFaces(ctx.body);
    if (picked.some((f) => free.some((g) => g.isSame(f)))) throw new Error(tr("Nahradit plochu: vybraná plocha je volná plocha, ne plocha tělesa – vyberte plochu solidu (volnou plochu posuňte příkazem Odsazená plocha)."));
    const out = solidsOf(ctx.body).map((s) => {
      const mine = picked.filter((f) => s.faces.some((g) => g.isSame(f)));
      if (!mine.length) return s as Shape;
      const exact = mine.length === 1 ? replacePlanarFace(s as Shape, mine[0], dist) : null;
      if (exact) return exact;
      const idx = mine.map((f) => s.faces.findIndex((g) => g.isSame(f)));
      return pushPull(s as Shape, idx, dist);
    });
    return asBody([...out, ...free]);
  },
});

/**
 * QA3-B127: záplata prostorové (nerovinné) smyčky z výplně jádra může být přesnou kontrolou neplatná (hrany smyčky leží
 * ~0,01 mm od proložené plochy, orientace drátu) – rychlá kontrola projde, ale STEP po načtení přesně neprojde. Na kopii se
 * zkusí přepočet tolerancí hran; neprojde-li ani pak, záplata se odmítne s vysvětlením (model zůstane v posledním platném
 * stavu) – přesně neplatná plocha se do modelu nepřidá potichu. Totéž hlídá Výplň N-stran (`why` = text odmítnutí;
 * MOD-surf.patch protokolu TEXT/GUI: výplň G0 téže smyčky dřív prošla jako přesně neplatná plocha).
 */
export function exactPatch(face: r.Face, why?: () => string): r.Face {
  const first = exactCheck(face);
  if (first.valid) return face;
  const o = oc() as unknown as { gp_Trsf: new () => { delete(): void }; BRepBuilderAPI_Transform: new (s: unknown, t: unknown, c: boolean) => { Shape(): unknown; delete(): void }; BRepLib: { UpdateEdgeTolerance(s: unknown, a: number, b: number): boolean; UpdateTolerances(s: unknown, f: boolean): void } };
  const t = new o.gp_Trsf();
  const b = new o.BRepBuilderAPI_Transform(face.wrapped, t, true);
  try {
    const copy = r.cast(b.Shape() as never) as unknown as r.Face;
    o.BRepLib.UpdateEdgeTolerance(copy.wrapped, 1e-7, 0.05);
    o.BRepLib.UpdateTolerances(copy.wrapped, false);
    if (exactCheck(copy).valid) return copy;
  } catch (bug0) {
    noteBug(bug0, "surface.exactPatch");
    /* odmítnutí níže */
  } finally {
    b.delete();
    t.delete();
  }
  if (why) throw new Error(why());
  throw new Error(tr("Záplata z hran: plocha proložená touto prostorovou smyčkou je přesnou kontrolou neplatná (hrany smyčky neleží na proložené ploše v toleranci) – záplata odmítnuta, model zůstává v posledním platném stavu. Použijte Výplň N-stran s návazností G1, nebo smyčku rozdělte na menší, rovinnější části."));
}

registerExt({
  ext: "surf.patch",
  label: tr("Záplata z hran"),
  icon: "surf-patch",
  tone: "create",
  tab: TAB,
  group: "Úpravy ploch",
  order: 15,
  hint: tr("hladká plocha vyplní uzavřenou smyčku vybraných hran (N-stranná výplň)"),
  pick: { kind: "edges", key: "edges" },
  rollback: true,
  make: (_doc, extra) => ({ edges: ids(extra?.edges) }),
  params: [{ key: "edges", label: tr("Hrany smyčky"), kind: "edges" }],
  build: (d, ctx) => {
    if (!ctx.body) throw new Error(tr("Nejdřív vytvořte plochu nebo těleso s hranami."));
    const all = ctx.body.edges;
    const edges = ids(d.edges).map((i) => all[i]).filter(Boolean);
    if (edges.length < 2) throw new Error(tr("Vyberte alespoň dvě hrany tvořící uzavřenou smyčku."));
    const wire = r.assembleWire(orderEdges(edges));
    let face: r.Face;
    try {
      face = r.makeNonPlanarFace(wire);
    } catch {
      try {
        face = r.makeFace(wire);
      } catch {
        throw new Error(tr("Z vybraných hran se nepodařilo vytvořit plochu – smyčka musí být uzavřená."));
      }
    }
    return withSurface(ctx, exactPatch(face));
  },
});

// ---------------- Křivky ----------------

registerExt({
  ext: "surf.section",
  label: tr("Křivka průniku"),
  icon: "surf-section",
  tone: "ref",
  tab: TAB,
  group: "Křivky",
  order: 30,
  hint: tr("průsečnice tělesa/ploch s rovinou (pomocná 3D křivka; do skici ji převede Promítnout hrany)"),
  make: () => ({ plane: "XY", offset: 0 }),
  params: [
    { key: "planeDef", label: tr("Rovina odkazem"), kind: "plane", hint: tr("plocha modelu, tři body, pomocná rovina… – má přednost před základní rovinou níže") },
    { key: "plane", label: tr("Rovina"), kind: "enum", options: PLANES },
    { key: "offset", label: tr("Odsazení"), kind: "number" },
  ],
  build: (d, ctx) => {
    if (!ctx.body) throw new Error(tr("Nejdřív vytvořte těleso nebo plochu."));
    const D = bboxDiag(ctx.body) * 2;
    const face = planeFace(extPlane(d, ctx), D);
    const o = oc();
    const s = new o.BRepAlgoAPI_Section(ctx.body.wrapped, face.wrapped, true);
    let curves: r.AnyShape;
    try {
      curves = r.cast(s.Shape());
    } finally {
      s.delete();
    }
    if (!curves.edges.length) throw new Error(tr("Rovina model neprotíná."));
    return asBody([ctx.body, curves]);
  },
});

registerExt({
  ext: "surf.project",
  label: tr("Promítnout skicu na plochu"),
  icon: "surf-project",
  tone: "ref",
  tab: TAB,
  group: "Křivky",
  order: 31,
  hint: tr("křivky skici promítnuté po normále skici na vybranou plochu"),
  pick: { kind: "faces", key: "faces" },
  rollback: true,
  make: (doc, extra) => ({ sketchId: lastSketch(doc), faces: ids(extra?.faces) }),
  params: [
    { key: "sketchId", label: tr("Skica"), kind: "sketch", hint: tr("promítá se kolmo k rovině skici (po její normále, na obě strany) – pro jiný směr natočte rovinu skici, např. skicou na pomocné rovině kolmé ke směru") },
    { key: "faces", label: tr("Cílové plochy"), kind: "faces" },
  ],
  build: (d, ctx) => {
    if (!ctx.body) throw new Error(tr("Nejdřív vytvořte těleso nebo plochu."));
    const sk = needSketch(ctx, d.sketchId, "skicu");
    const sel = ids(d.faces);
    if (!sel.length) throw new Error(tr("Vyberte cílovou plochu."));
    const D = bboxDiag(ctx.body) * 2;
    const pl = planeOf(sk.plane);
    const n = norm(vec(pl.zDir));
    const targets = sel.map((i) => ctx.body!.faces[i]).filter(Boolean);
    const o = oc();
    const out: r.AnyShape[] = [];
    for (const w of sketchWires(sk)) {
      const back = w.translate(scaleV(n, -D)) as r.Wire;
      const sheet = extrudeWire(back, vec(back.startPoint), scaleV(n, 2 * D));
      for (const t of targets) {
        const s = new o.BRepAlgoAPI_Section(t.wrapped, sheet.wrapped, true);
        try {
          const c = r.cast(s.Shape());
          if (c.edges.length) out.push(c);
        } finally {
          s.delete();
        }
      }
    }
    if (!out.length) throw new Error(tr("Promítnutá křivka na vybranou plochu nedopadá."));
    return asBody([ctx.body, ...out]);
  },
});

registerExt({
  ext: "surf.helix",
  label: tr("Šroubovice"),
  icon: "surf-helix",
  tone: "ref",
  tab: TAB,
  group: "Křivky",
  order: 32,
  hint: tr("pomocná 3D křivka (pružina, závit) – těleso po šroubovici vytvoří Tažení po šroubovici"),
  make: () => ({ radius: 10, pitch: 5, turns: 4, position: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, lefthand: false }),
  params: [
    { key: "radius", label: tr("Poloměr"), kind: "number", min: 0.01 },
    { key: "pitch", label: tr("Stoupání"), kind: "number", min: 0.01 },
    { key: "turns", label: tr("Počet závitů"), kind: "number", min: 0.05, step: 0.5, unit: "" },
    { key: "positionRef", label: tr("Střed začátku odkazem"), kind: "point", hint: tr("vrchol, střed hrany, bod skici… – má přednost před souřadnicemi níže") },
    { key: "position", label: tr("Střed začátku"), kind: "vec3" },
    { key: "axis", label: tr("Osa"), kind: "direction", hint: tr("X / Y / Z, vektor čísly, nebo odkazem: osa válcové plochy, hrana, normála plochy") },
    { key: "lefthand", label: tr("Levotočivá"), kind: "bool" },
  ],
  build: (d, ctx) => {
    const R = num(d.radius);
    const p = num(d.pitch);
    const t = num(d.turns);
    if (!(R > 0 && p > 0 && t > 0)) throw new Error(tr("Poloměr, stoupání i počet závitů musí být kladné."));
    const helix = r.makeHelix(p, p * t, R, extPoint(d, ctx, "position"), extDirection(d, ctx, "axis"), !!d.lefthand);
    return withSurface(ctx, helix);
  },
});

/** data prvku Šroubovice vybraného v „Převzít šroubovici“ (null = vlastní čísla); prvek musí být v historii dřív */
function helixSource(d: Record<string, unknown>, ctx: ExtBuildCtx): Record<string, unknown> | null {
  const id = typeof d.helixId === "string" ? d.helixId : "";
  if (!id) return null;
  const i = ctx.doc.features.findIndex((f) => f.id === id);
  const f = ctx.doc.features[i];
  if (!f || f.type !== "ext" || f.ext !== "surf.helix" || i >= ctx.index) throw new Error(tr("Převzatá šroubovice v historii před tímto prvkem není – vyberte jinou, nebo pole vyprázdněte."));
  if (f.suppressed) throw new Error(tr("Převzatá šroubovice „{0}“ je potlačená.", f.name));
  return f.data as Record<string, unknown>;
}

registerExt({
  ext: "surf.helixSweep",
  label: tr("Tažení po šroubovici"),
  icon: "surf-helix-sweep",
  tone: "create",
  tab: TAB,
  group: "Křivky",
  order: 33,
  hint: tr("profil (kruh, závit 60° nebo skica) tažený po šroubovici – závit, pružina, spirálová drážka"),
  toolBody: true,
  // závit z katalogu (22d): poloměr / stoupání / hloubka z označení podle strany – stavba i formulář (živě) stejná čísla
  derive: (d) => {
    const des = helixSweepThread(d);
    if (!des) return null;
    const dims = helixThreadDims(des, str(d.side, "external") === "internal");
    return { values: { radius: dims.radius, pitch: dims.pitch, depth: dims.depth }, source: des.name };
  },
  make: (doc) => ({ profile: "circle", wire: 2, depth: 1.2, side: "external", leadIn: 0, sketchId: lastSketch(doc), radius: 10, pitch: 5, turns: 4, position: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, lefthand: false, mode: "add" }),
  params: [
    { key: "profile", label: tr("Profil"), kind: "enum", options: [{ v: "circle", l: tr("Kruh (drát)") }, { v: "thread60", l: tr("Závit 60°") }, { v: "sketch", l: tr("Skica") }] },
    { key: "thread", label: tr("Závit z katalogu"), kind: "text", hint: tr("jen Závit 60°: označení M18×1,5 / M8 – poloměr, stoupání a hloubku doplní katalog podle strany (vnější: válec Ø d; vnitřní: díra vrtaná vrtákem závitu); prázdné = čísla níže") },
    { key: "cls", label: tr("Toleranční třída (ISO 965)"), kind: "text", hint: tr("jen Závit 60°: třída závitu na výkrese (M60×2-6H); prázdné = výchozí 6H vnitřní / 6g vnější") },
    { key: "wire", label: tr("Průměr drátu"), kind: "number", min: 0.01, hint: tr("pro profil Kruh") },
    { key: "depth", label: tr("Hloubka závitu"), kind: "number", min: 0.01, hint: tr("pro profil Závit 60°") },
    { key: "side", label: tr("Závit"), kind: "enum", options: [{ v: "external", l: tr("Vnější (na válci)") }, { v: "internal", l: tr("Vnitřní (v díře)") }], hint: tr("poloměr = povrch, kde závit začíná: válec, nebo díra (jádro); hloubka jde do materiálu") },
    { key: "leadIn", label: tr("Náběh (otáček)"), kind: "number", min: 0, step: 0.25, unit: "", hint: tr("jen Závit 60°: jako u závitového kalibru – hřbet prvního závitu je od začátku vybroušený a během zadaných otáček se zvedá do plného profilu (0 = bez náběhu)") },
    { key: "sketchId", label: tr("Skica profilu"), kind: "sketch", optional: true, hint: tr("uzavřený profil u začátku šroubovice (např. osa Z → rovina XZ), celý na jedné straně osy; tažení začne tam, kde profil leží – jeho vzdálenost od osy určuje průměr") },
    { key: "helixId", label: tr("Převzít šroubovici"), kind: "feature", ext: "surf.helix", hint: tr("existující prvek Šroubovice – poloměr, stoupání, závity, střed, osa a smysl se převezmou z něj (čísla níže se nepoužijí); prázdné = vlastní šroubovice") },
    { key: "radius", label: tr("Poloměr šroubovice"), kind: "number", min: 0.01, hint: tr("poloměr válce / díry; u profilu Skica se nepoužije – polohu průřezu určuje skica") },
    { key: "pitch", label: tr("Stoupání"), kind: "number", min: 0.01 },
    { key: "turns", label: tr("Počet závitů"), kind: "number", min: 0.05, step: 0.5, unit: "" },
    { key: "positionRef", label: tr("Střed začátku odkazem"), kind: "point", hint: tr("vrchol, střed hrany, bod skici… – má přednost před souřadnicemi níže") },
    { key: "position", label: tr("Střed začátku"), kind: "vec3" },
    { key: "axis", label: tr("Osa"), kind: "direction", hint: tr("X / Y / Z, vektor čísly, nebo odkazem: osa válcové plochy, hrana, normála plochy") },
    { key: "lefthand", label: tr("Levotočivá"), kind: "bool" },
    { key: "mode", label: tr("Operace"), kind: "mode" },
  ],
  build: (d, ctx) => {
    const profile = str(d.profile, "circle");
    const internal = str(d.side, "external") === "internal";
    // závit z katalogu (vlna 22, bod 22d): označení „M18×1,5“ vyplní poloměr povrchu, stoupání a hloubku podle strany –
    // stejná čísla jako prvek Závit se šroubovicí (thread-spec.ts helixThreadDims, jádro feat/thread-helix.ts)
    const des = profile === "thread60" ? helixSweepThread(d) : null;
    if (profile === "thread60" && typeof d.thread === "string" && d.thread.trim() && !des) throw new Error(tr("Neznámý závit „{0}“ – {1}.", d.thread, tr(THREAD_HINT)));
    const dims = des ? helixThreadDims(des, internal) : null;
    // QA3-U21: geometrie šroubovice převzatá z existujícího prvku Šroubovice (asociativně – změna šroubovice změní tažení)
    const g = helixSource(d, ctx) ?? d;
    const R = dims ? dims.radius : num(g.radius);
    const p = dims ? dims.pitch : num(g.pitch);
    const t = num(g.turns);
    if (!(R > 0 && p > 0 && t > 0)) throw new Error(tr("Poloměr, stoupání i počet závitů musí být kladné."));
    if (t > 200) throw new Error(tr("Nejvýš 200 závitů."));
    const center = extPoint(g, ctx, "position");
    const dir = extDirection(g, ctx, "axis");
    if (ctx.featureId) recordPlacement(ctx.featureId, { position: center, dir }); // výkres a kolize: osa závitu i při poloze odkazem
    const lefthand = !!g.lefthand;
    const mode = str(d.mode, "add") as BoolMode;
    const removing = mode === "cut" || mode === "intersect";
    const leadIn = profile === "thread60" ? Math.max(0, Math.min(num(d.leadIn), t)) : 0;
    const depth = dims ? dims.depth : num(d.depth);
    if (des) {
      const note = pitchNote(des);
      if (note) noteFeatureWarning(note, "thread.pitch-nonstandard");
    }
    let groove: Shape;
    let helixAt: (u: number) => { z: number; rad: Vec3 };
    if (profile === "thread60") {
      const spec = { R, depth, pitch: p, turns: t, center, dir, lefthand, internal, removing };
      const g = threadGroove(spec);
      groove = g.groove;
      helixAt = g.helixAt;
      // drážka musí řezat povrch, na kterém závit vzniká (22a): tečná špička / skrytý kanál / obrácená strana → ⚠ s kódem
      if (ctx.body && mode !== "intersect") {
        const note = reachNote(threadReach(ctx.body, spec, g, countSub(ctx.body, "FACE")), spec, des ? { name: des.name, d: des.d, tap: des.tap } : undefined);
        if (note) noteFeatureWarning(note.text, note.code);
      }
    } else {
      const h = helixOf({ R, pitch: p, turns: t, center, dir, lefthand });
      helixAt = h.helixAt;
      const start = vec(h.helix.startPoint);
      const tangent = norm(vec(h.helix.tangentAt(0)));
      let wire: r.Wire;
      if (profile === "circle") {
        const w = num(d.wire);
        if (!(w > 0) || w >= p) throw new Error(tr("Průměr drátu musí být kladný a menší než stoupání."));
        wire = r.assembleWire([r.makeCircle(w / 2, start, tangent)]);
      } else {
        const sk = needSketch(ctx, d.sketchId, tr("skicu profilu"));
        wire = sketchWires(sk)[0];
        // QA3-B27: profil přes osu šroubovice dá degenerované těleso s nulovým objemem – odmítnout s vysvětlením
        // body profilu kolmo k ose; v rovině procházející osou leží na jedné přímce u – profil přes osu má body na obou stranách
        const perp: Vec3[] = [];
        for (const e of wire.edges)
          for (let k = 0; k <= 16; k++) {
            const q = vec(e.pointAt(k / 16));
            const rel: Vec3 = [q[0] - center[0], q[1] - center[1], q[2] - center[2]];
            const z = rel[0] * dir[0] + rel[1] * dir[1] + rel[2] * dir[2];
            perp.push([rel[0] - dir[0] * z, rel[1] - dir[1] * z, rel[2] - dir[2] * z]);
          }
        const far = perp.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a), [0, 0, 0] as Vec3);
        const fl = Math.hypot(...far);
        const u: Vec3 = fl > 1e-9 ? [far[0] / fl, far[1] / fl, far[2] / fl] : [0, 0, 0];
        const inAxisPlane = perp.every((q) => Math.hypot(q[1] * u[2] - q[2] * u[1], q[2] * u[0] - q[0] * u[2], q[0] * u[1] - q[1] * u[0]) < 1e-6);
        let lo = Infinity;
        let hi = -Infinity;
        for (const q of perp) {
          const sd = q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
          lo = Math.min(lo, sd);
          hi = Math.max(hi, sd);
        }
        let crosses = inAxisPlane && lo < -1e-6 && hi > 1e-6;
        if (!inAxisPlane) {
          // profil v rovině napříč osou: osa nesmí procházet plochou profilu
          try {
            const face = r.makeFace(wire);
            const nrm = vec(face.normalAt());
            const den = nrm[0] * dir[0] + nrm[1] * dir[1] + nrm[2] * dir[2];
            if (Math.abs(den) > 1e-9) {
              const fc = vec(face.center);
              const tt = ((fc[0] - center[0]) * nrm[0] + (fc[1] - center[1]) * nrm[1] + (fc[2] - center[2]) * nrm[2]) / den;
              const probe = r.makeVertex([center[0] + dir[0] * tt, center[1] + dir[1] * tt, center[2] + dir[2] * tt]);
              crosses = r.measureDistanceBetween(face as never, probe as never) < 1e-6;
              probe.delete();
            }
          } catch (bug0) {
            noteBug(bug0, "surface.build");
            /* profil bez plochy – rozhodne samotné tažení */
          }
        }
        if (crosses)
          throw new Error(tr("Profil skici protíná osu šroubovice – vzniklo by těleso s nulovým objemem. Posuňte profil celý na jednu stranu osy, k poloze šroubovice."));
      }
      groove = sweepOnHelix(h.helix, wire);
    }
    // K6 (QA1-02): drážka závitu, kterou jádro neodebere (konec přesně na čele díry – M60×2, R 29, 19,5 otáčky), se postaví
    // od druhého konce (geometricky totožná) – jinak „neudělá nic“ a rada R 29 by byla v rozporu s výsledkem
    if (profile === "thread60" && mode === "cut" && ctx.body && solidsOf(ctx.body).length) {
      const spec = { R, depth, pitch: p, turns: t, center, dir, lefthand, internal, removing };
      const v0 = r.measureVolume(fuseAll(solidsOf(ctx.body) as Shape[]));
      const res = cutGroove((tool) => applySolid(ctx, tool, mode), v0, groove, spec);
      groove = res.tool;
      setExtTool(ctx, groove, mode);
      if (leadIn <= 0) return res.out;
    }
    setExtTool(ctx, groove, mode === "new" ? "add" : mode); // zrcadlení / pole prvků (bez výbrusu náběhu)
    if (leadIn <= 0) return applySolid(ctx, groove, mode);
    // Náběh jako u závitového kalibru: drážka je od začátku plná, ale HŘBET prvního závitu je vybroušený – od začátku
    // šroubovice (hřbet odstraněn až na dno drážky) se během `leadIn` otáček plynule zvedá do plného profilu.
    // Výbrus = šablonování obdélníkových řezů podél šroubovice (šířka = stoupání, radiální hloubka klesá k nule), odebráno z tělesa.
    const h = depth;
    const inwardSign = (removing ? -1 : 1) * (internal ? -1 : 1); // směr od povrchu R do materiálu (jako u profilu)
    const crestR = removing ? R : R + h * inwardSign; // poloměr hřbetu (povrch, který zůstal mezi drážkami)
    const outward = removing ? inwardSign : -inwardSign; // směr od hřbetu ke dnu drážky
    const M = Math.max(12, Math.ceil(leadIn * 48));
    const sections: r.Wire[] = [];
    for (let k = 0; k <= M; k++) {
      const u = (leadIn * k) / M;
      const { z, rad } = helixAt(u);
      const dd = h * (1 - k / M); // od plného výbrusu po nulu
      const r1 = crestR - outward * 0.2; // 0,2 mm ve vzduchu za hřbetem
      const r2 = crestR + outward * dd;
      const P = (rr: number, ax: number): Vec3 => addV(addV(center, scaleV(rad, rr)), scaleV(dir, ax));
      const a = P(r1, z - p / 2);
      const b = P(r2, z - p / 2);
      const c = P(r2, z + p / 2);
      const e = P(r1, z + p / 2);
      sections.push(r.assembleWire([r.makeLine(a, b), r.makeLine(b, c), r.makeLine(c, e), r.makeLine(e, a)]));
    }
    let relief: Shape;
    try {
      relief = r.loft(sections, { ruled: false }); // hladká plocha výbrusu (bez facet mezi řezy)
    } catch {
      throw new Error(tr("Náběh závitu se nepodařilo vytvořit – zmenšete počet otáček náběhu nebo hloubku závitu."));
    }
    const body = applySolid(ctx, groove, mode);
    // výbrus hřbetu se vždy odebírá (i u přidaného závitu odebírá z hřbetu nově přidaného materiálu)
    return applySolid({ ...ctx, body }, relief, "cut");
  },
});

/** pomocné funkce pro plochy třídy A (surface-a.ts) */
export { asBody, freeFaces, replaceFree, sew, withSurface };
