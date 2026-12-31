/**
 * MO28-02 (motor vyklikaný myší): předvyplněná osa podle toho, co je v dílu nakreslené.
 *
 * - Rotace měla vždy osu Y skici. Profil hřídele kreslený podél X osu Y protíná, takže první, co člověk po kliknutí na
 *   „Rotovat“ viděl, byla chyba stavby. Teď se vezme osa, kterou profil neprotíná.
 * - Kruhové pole a díry na kružnici měly vždy osu Z, i když je díl otočený kolem X. Teď je to osa prvního tělesa dílu.
 */
import { planeBasis } from "../defaults";
import { entitiesBbox } from "../sketch-dxf-import";
import type { Axis, AxisDef, CadDoc, Feature, SketchEntity, SketchPlane, Vec3 } from "../types";

/** Profil leží na obou stranách osy skici (o víc než `tol` mm) – rotací kolem ní by se těleso protlo samo se sebou. */
export function crossesAxis(entities: SketchEntity[], axis: "x" | "y", tol = 1e-3): boolean {
  const box = entitiesBbox(entities.filter((e) => !e.construction && e.type !== "point"));
  if (!box) return false;
  const k = axis === "x" ? 1 : 0; // vzdálenost od osy X skici je souřadnice y
  return box[0][k] < -tol && box[1][k] > tol;
}

/**
 * Osa rotace pro nový prvek: Y skici; X, když profil protíná jen Y, nebo když leží vedle obou os a k X má víc než čtyřikrát blíž
 * (pouzdro hřídele kreslené na svém místě ve stroji – kolem Y by vznikl několikametrový prstenec).
 */
export function revolveAxis(entities: SketchEntity[]): "x" | "y" {
  if (crossesAxis(entities, "x")) return "y";
  if (crossesAxis(entities, "y")) return "x";
  const box = entitiesBbox(entities.filter((e) => !e.construction && e.type !== "point"));
  if (!box) return "y";
  const gap = (k: 0 | 1) => Math.max(0, box[0][k], -box[1][k]);
  return gap(1) > 0 && gap(0) > 4 * gap(1) ? "x" : "y";
}

/** Osa rotace pro formulář: osa X skici uložená jen v `axis` se dřív ukázala jako „Osa Y skici“, i když se točilo kolem X (MO28-85). */
export const revolveAxisDef = (f: { axis: "x" | "y"; axisDef?: AxisDef }): AxisDef | undefined => f.axisDef ?? (f.axis === "x" ? { kind: "sketchX" } : undefined);

/** Doplní osu nové rotaci s vybranou skicou; výslovně zadaná osa odkazem zůstává. */
export function withRevolveAxis(doc: CadDoc, f: Feature): Feature {
  if (f.type !== "revolve" || f.axisDef || !f.sketchId) return f;
  const sk = doc.features.find((x) => x.id === f.sketchId);
  if (sk?.type !== "sketch") return f;
  const used = f.curves?.length ? sk.entities.filter((e) => f.curves!.includes(e.id)) : sk.entities;
  return { ...f, axis: revolveAxis(used) };
}

const globalAxis = (v: Vec3): Axis | null => {
  const l = Math.hypot(...v) || 1;
  const i = v.findIndex((c) => Math.abs(c) / l > 0.99999);
  return i < 0 ? null : (["X", "Y", "Z"] as const)[i];
};

/** Hlavní osa dílu: osa prvního tělesa (rotace, válec, vysunutí…); šikmá nebo žádná = Z. */
export function mainAxisOf(doc: CadDoc): Axis {
  const planeOf = (id: string): SketchPlane | null => {
    const s = doc.features.find((x) => x.id === id);
    return s?.type === "sketch" ? s.plane : null;
  };
  for (const f of doc.features) {
    if (f.suppressed) continue;
    if (f.type === "revolve") {
      const k = f.axisDef?.kind;
      if (f.axisDef?.kind === "global") return f.axisDef.axis;
      // osa vybraná ve formuláři (sketchX / sketchY) znamená totéž co `axis`; dřív pole hřídele nabídlo osu Z (MO28-85)
      if (k && k !== "sketchX" && k !== "sketchY") return "Z";
      const p = planeOf(f.sketchId);
      if (p) return globalAxis(planeBasis(p)[k === "sketchX" ? "x" : k === "sketchY" ? "y" : f.axis]) ?? "Z";
    }
    if (f.type === "extrude") {
      const p = planeOf(f.sketchId);
      if (p) return globalAxis(planeBasis(p).n) ?? "Z";
    }
    if (f.type === "cylinder" || f.type === "cone" || f.type === "tube") return f.dirDef ? "Z" : f.axis;
    if (f.type === "box" || f.type === "import" || f.type === "loft" || f.type === "sweep") return "Z";
  }
  return "Z";
}

/** Osa a střed nového kruhového pole v sestavě: jako u posledního kruhového pole, jinak hlavní osa prvního nenatočeného dílu. */
export function patternAxisOf(doc: CadDoc, compId?: string): { axis: Axis | Vec3; center: Vec3 } {
  const list = doc.components ?? [];
  const last = list.map((c) => c.pattern?.def).filter((d) => d?.kind === "circular").pop();
  if (last?.kind === "circular") return { axis: last.axis, center: last.center };
  const first = list.find((c) => c.source.kind === "part" && c.placement.rotation.every((r) => Math.abs(r) < 1e-6));
  if (first?.source.kind !== "part") return { axis: "Z", center: [0, 0, 0] };
  const axis = mainAxisOf(first.source.doc);
  if (first.id === compId) return { axis, center: [0, 0, 0] }; // kolem vlastní osy by kopie splynuly
  const k = { X: 0, Y: 1, Z: 2 }[axis];
  return { axis, center: first.placement.position.map((v, i) => (i === k ? 0 : v)) as Vec3 };
}
