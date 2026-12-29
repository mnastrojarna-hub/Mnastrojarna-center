/** TR28-01: prvek Ohýbaná trubka – rovné kusy jsou přesné válce, ohyby přesné anuloidy (žádná aproximace křivkami). */
import * as r from "replicad";
import { fmt } from "../agent-asm";
import { applyMode } from "../build";
import { registerExt, setExtTool, type Shape } from "../ext/registry";
import { noteFeatureInfo } from "../feature-notes";
import { tr } from "../i18n";
import type { BoolMode, Vec3 } from "../types";
import { parsePath, pathHint, tubePath, type TubePath } from "./path";

export const BENT = "tube.bent";
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** plné těleso podél dráhy (kruh o poloměru `rad`) */
function rod(path: TubePath, rad: number): Shape {
  let out: Shape | null = null;
  for (const s of path.segs) {
    const start = s.kind === "line" ? s.from : s.at;
    const face = r.makeFace(r.assembleWire([r.makeCircle(rad, start, s.dir)]));
    const part = (s.kind === "line"
      ? r.basicFaceExtrusion(face, new r.Vector([s.dir[0] * s.len, s.dir[1] * s.len, s.dir[2] * s.len] as Vec3))
      : r.revolution(face, s.center, s.axis, (s.angle * 180) / Math.PI)) as unknown as Shape;
    out = out ? ((out as r.Solid).fuse(part as r.Solid) as Shape) : part;
  }
  return out!;
}

registerExt({
  ext: BENT,
  label: tr("Ohýbaná trubka"),
  icon: "tube",
  tone: "create",
  tab: "create",
  group: "Primitiva",
  toolBody: true,
  hint: tr("trubka nebo plná tyč s ohyby podle bodů ve 3D a poloměru ohybu – výfuk, potrubí, zábradlí, rám"),
  make: (doc) => ({ outer: 30, inner: 26, radius: 60, path: "0 0 0; 0 0 200; 200 0 200", mode: doc.features.some((f) => f.type !== "sketch") ? "add" : "new" }),
  params: [
    { key: "outer", label: tr("Vnější průměr"), kind: "number", min: 0.01 },
    { key: "inner", label: tr("Vnitřní průměr"), kind: "number", min: 0, hint: tr("0 = plná tyč") },
    { key: "radius", label: tr("Poloměr ohybu"), kind: "number", min: 0.01, hint: tr("na ose trubky; platí pro ohyby bez vlastního poloměru") },
    { key: "path", label: tr("Body dráhy"), kind: "text", hint: pathHint() },
    { key: "mode", label: tr("Operace"), kind: "mode" },
  ],
  build: (d, ctx) => {
    const outer = num(d.outer);
    const inner = num(d.inner);
    if (!(outer > 0)) throw new Error(tr("Vnější průměr trubky musí být větší než 0."));
    if (inner < 0 || inner >= outer) throw new Error(tr("Vnitřní průměr {0} musí být menší než vnější {1} (0 = plná tyč).", fmt(inner), fmt(outer)));
    const path = tubePath(parsePath(String(d.path ?? "")), num(d.radius), outer);
    const full = rod(path, outer / 2);
    const tool = inner > 0 ? ((full as r.Solid).cut(rod(path, inner / 2) as r.Solid) as Shape) : full;
    noteFeatureInfo(tr("rozvinutá délka {0} mm, ohybů {1}", fmt(path.length), path.bends), { length: path.length, bends: path.bends });
    const mode = (["new", "add", "cut", "intersect"].includes(String(d.mode)) ? d.mode : "add") as BoolMode;
    setExtTool(ctx, tool, mode === "new" ? "add" : mode);
    return applyMode(ctx.body, tool, mode);
  },
});
