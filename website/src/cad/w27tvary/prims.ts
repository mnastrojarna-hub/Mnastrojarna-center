/** TV27-01: hranol, jehlan (N hran), klín a prstenec v jádře. Všechny rovné stěny jsou přesné rovinné plochy, prstenec přesná anuloidová plocha. */
import * as r from "replicad";
import { applyMode } from "../build";
import { extDirection, extPoint } from "../ext/place";
import { registerExt, setExtTool, type ExtBuildCtx, type ExtDef, type ExtParam, type Shape } from "../ext/registry";
import { placeSpring } from "../ext/springs-kernel";
import { noteFeatureInfo } from "../feature-notes";
import { tr } from "../i18n";
import type { BoolMode, CadDoc, Vec3 } from "../types";
import { PRISM, PYRAMID, TORUS, WEDGE, polySpec, ringPts, torusSpec, wedgeSpec, type Data, type PrimExt } from "./solids";

type P3 = [number, number, number];
const extrudePoly = (pts: P3[], along: P3) => r.basicFaceExtrusion(r.makePolygon(pts) as r.Face, new r.Vector(along)) as unknown as Shape;

/** těleso v počátku prvku (osa +Z) */
export function primSolid(ext: PrimExt, data: Data): Shape {
  if (ext === WEDGE) {
    const { x, y, z, top } = wedgeSpec(data);
    const side: P3[] = top > 0 ? [[0, 0, 0], [x, 0, 0], [top, 0, z], [0, 0, z]] : [[0, 0, 0], [x, 0, 0], [0, 0, z]];
    return extrudePoly(side, [0, y, 0]);
  }
  if (ext === TORUS) {
    const { R, r: q } = torusSpec(data);
    return r.drawCircle(q).translate(R, 0).sketchOnPlane("XZ").revolve([0, 0, 1]) as Shape;
  }
  const s = polySpec(ext, data);
  const lo = ringPts(s, s.R, 0);
  if (ext === PRISM) return extrudePoly(lo, [0, 0, s.h]);
  const hi = ringPts(s, s.Rt, s.h);
  const faces = [r.makePolygon(lo)];
  if (s.Rt > 0) faces.push(r.makePolygon(hi));
  lo.forEach((_, i) => {
    const j = (i + 1) % s.n;
    faces.push(r.makePolygon(s.Rt > 0 ? [lo[i], lo[j], hi[j], hi[i]] : [lo[i], lo[j], [0, 0, s.h]]));
  });
  return r.makeSolid(faces) as unknown as Shape;
}

/** směr osy tvaru (i s „obráceně“) a jeho poloha */
export function primPlace(data: Data, ctx: ExtBuildCtx): { at: Vec3; axis: Vec3 } {
  const a = extDirection(data, ctx, "axis", { fallback: [0, 0, 1] });
  return { at: extPoint(data, ctx, "at"), axis: data.axisFlip === true ? [-a[0] || 0, -a[1] || 0, -a[2] || 0] : a };
}

function build(ext: PrimExt, data: Data, ctx: ExtBuildCtx): Shape {
  const local = primSolid(ext, data);
  const { at, axis } = primPlace(data, ctx);
  noteFeatureInfo("", { place: { at, dir: axis } }); // táhla v modelu (handles.ts) vědí, kde tvar zadaný odkazem stojí
  const tool = placeSpring(local, axis, at);
  const mode = (["new", "add", "cut", "intersect"].includes(String(data.mode)) ? data.mode : "add") as BoolMode;
  setExtTool(ctx, tool, mode === "new" ? "add" : mode);
  return applyMode(ctx.body, tool, mode);
}

const placeParams = (): ExtParam[] => [
  { key: "at", label: tr("Poloha X Y Z"), kind: "vec3" },
  { key: "atRef", label: tr("Poloha odkazem"), kind: "point", hint: tr("volitelné") },
  { key: "axis", label: tr("Osa"), kind: "direction" },
  { key: "axisFlip", label: tr("Obrátit směr"), kind: "bool" },
  { key: "mode", label: tr("Operace"), kind: "mode" },
];
export const SIZE_BY = () => [
  { v: "flats", l: tr("Přes plochy (klíč)") },
  { v: "corners", l: tr("Přes rohy") },
  { v: "side", l: tr("Délka strany") },
];
const nParam = (): ExtParam => ({ key: "n", label: tr("Počet hran"), kind: "number", unit: "", min: 3, max: 100, step: 1 });
const started = (doc: CadDoc) => doc.features.some((f) => f.type !== "sketch" && f.type !== "datum" && f.type !== "datumAxis" && f.type !== "datumPoint" && f.type !== "csys");
const place = (doc: CadDoc) => ({ at: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, mode: started(doc) ? "add" : "new" });

const reg = (d: Pick<ExtDef, "label" | "icon" | "hint" | "params"> & { ext: PrimExt; data: Data }) =>
  registerExt({ ext: d.ext, label: d.label, icon: d.icon, hint: d.hint, tone: "create", tab: "create", group: "Primitiva", toolBody: true, make: (doc) => ({ ...d.data, ...place(doc) }), params: [...d.params!, ...placeParams()], build: (data, ctx) => build(d.ext, data, ctx) });

reg({
  ext: PRISM, label: tr("Hranol"), icon: "prim-prism", hint: tr("šestihran hlavy šroubu, čtyřhran, trojúhelník… 3 až 100 hran, rozměr přes plochy (klíč), přes rohy nebo délkou strany"),
  data: { n: 6, sizeBy: "flats", size: 30, height: 20, angle: 0 },
  params: [nParam(), { key: "sizeBy", label: tr("Rozměr se měří"), kind: "enum", options: SIZE_BY() }, { key: "size", label: tr("Rozměr"), kind: "number", min: 0.001 }, { key: "height", label: tr("Výška"), kind: "number", min: 0.001 }, { key: "angle", label: tr("Natočení kolem osy"), kind: "number", unit: "°", step: 15 }],
});
reg({
  ext: PYRAMID, label: tr("Jehlan"), icon: "prim-pyramid", hint: tr("jehlan se 3 až 100 hranami; s horním rozměrem větším než 0 je komolý"),
  data: { n: 4, sizeBy: "flats", size: 30, top: 0, height: 30, angle: 45 },
  params: [nParam(), { key: "sizeBy", label: tr("Rozměr se měří"), kind: "enum", options: SIZE_BY() }, { key: "size", label: tr("Rozměr dole"), kind: "number", min: 0.001 }, { key: "top", label: tr("Rozměr nahoře"), kind: "number", min: 0, hint: tr("0 = špička") }, { key: "height", label: tr("Výška"), kind: "number", min: 0.001 }, { key: "angle", label: tr("Natočení kolem osy"), kind: "number", unit: "°", step: 15 }],
});
reg({
  ext: WEDGE, label: tr("Klín"), icon: "prim-wedge", hint: tr("kvádr se šikmou plochou; délka nahoře 0 = ostrá hrana"),
  data: { x: 40, y: 20, z: 20, top: 0 },
  params: [{ key: "x", label: tr("Délka dole"), kind: "number", min: 0.001 }, { key: "y", label: tr("Šířka"), kind: "number", min: 0.001 }, { key: "z", label: tr("Výška"), kind: "number", min: 0.001 }, { key: "top", label: tr("Délka nahoře"), kind: "number", min: 0, hint: tr("0 = ostrá hrana") }],
});
reg({
  ext: TORUS, label: tr("Prstenec"), icon: "prim-torus", hint: tr("kruhový prstenec (O-kroužek, oko) – vnější průměr a průměr průřezu"),
  data: { outer: 40, section: 8 },
  params: [{ key: "outer", label: tr("Vnější průměr"), kind: "number", min: 0.001 }, { key: "section", label: tr("Průměr průřezu"), kind: "number", min: 0.001 }],
});
