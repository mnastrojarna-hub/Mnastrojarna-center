/** Skica z výkresu jako prvky 3D dílu (DD27-10): skica na rovině XY / XZ / YZ a rovnou Vysunout nebo Rotovat. */
import { tr } from "../../i18n";
import { emptyDoc, uid, type BoolMode, type CadDoc, type Feature, type PlaneName } from "../../types";
import type { DraftModel } from "../model";
import { draftToSketch, type ToSketch, type ToSketchOpts } from "./to-sketch";
import { turnProfile } from "./turn-profile";

export type SketchThen = { kind: "sketch" } | { kind: "extrude"; d: number; mode?: BoolMode } | { kind: "revolve"; axis: "x" | "y"; angle?: number; mode?: BoolMode };
export type SketchPart = { features: Feature[]; sketch: ToSketch; loops: number; open: number };

export function sketchPart(m: DraftModel, name: string, o: ToSketchOpts & { plane?: PlaneName; then?: SketchThen } = {}): SketchPart {
  const then = o.then ?? { kind: "sketch" };
  const s = draftToSketch(m, then.kind === "revolve" ? { ...o, origin: "center", axes: false } : o);
  if (!s.entities.some((e) => !e.construction)) throw new Error(tr("Ve výkresu není čára, ze které by šla udělat skica"));
  let entities = s.entities;
  if (then.kind === "revolve") {
    entities = turnProfile(s.entities, then.axis, 0);
    if (!entities.length) throw new Error(tr("Nad osou není žádný obrys. Vyberte druhou osu nebo jiný pohled."));
  } else if (then.kind === "extrude" && !s.profile.loops.length) throw new Error(tr("Obrys není uzavřený, vysunout nejde. Zvětšete spojovanou mezeru, nebo vložte jen skicu a dokreslete ji."));
  const id = uid();
  const features: Feature[] = [{ id, name: tr("Skica z výkresu {0}", name), type: "sketch", plane: { kind: "base", name: o.plane ?? "XY", offset: 0 }, entities }];
  if (then.kind === "extrude") features.push({ id: uid(), name: tr("Vysunutí z výkresu"), type: "extrude", sketchId: id, distance: Math.abs(then.d), symmetric: false, reverse: then.d < 0, mode: then.mode ?? "add" });
  if (then.kind === "revolve") features.push({ id: uid(), name: tr("Rotace z výkresu"), type: "revolve", sketchId: id, angle: then.angle ?? 360, axis: then.axis, mode: then.mode ?? "add" });
  return { features, sketch: s, loops: s.profile.loops.length, open: s.profile.openIds.length };
}
export const partName = (drawing: string) => tr("{0} – díl", drawing);
/** nový díl, nebo přidání na konec otevřeného dílu (první prvek nového dílu nemá k čemu přidávat) */
export function withFeatures(into: CadDoc | null, name: string, f: Feature[]): CadDoc {
  const d = into ?? emptyDoc(partName(name));
  const empty = !d.features.length;
  return { ...d, kind: "part", features: [...d.features, ...f.map((x) => (empty && "mode" in x && x.mode === "add" ? ({ ...x, mode: "new" } as Feature) : x))] };
}
