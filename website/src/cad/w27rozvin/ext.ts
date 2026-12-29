/** Vlna 27 – prvek historie „Stáčený tvar“ (`sheet.shape`): z parametrů tvaru skutečné těleso s tloušťkou; rozvin se počítá z týchž dat. */
import { tr } from "../i18n";
import { registerExt, setExtTool, type ExtParam, type Shape } from "../ext/registry";
import type { BoolMode, CadDoc } from "../types";
import { clean, defaults, type EDef, type PDef, SHAPES, shapeLabel, shapeParams, shapeChoices, commonChoices, commonParams, roundParams } from "./spec";
import { resolveShape, SHAPE_EXT } from "./source";

/** všechny klíče prvku (nápověda polí, `upravit`, obecný příkaz `prvek`); formulář průvodce ukazuje jen ty, které tvar má */
function params(): ExtParam[] {
  const num = new Map<string, PDef>();
  const en = new Map<string, EDef>();
  for (const s of SHAPES) {
    for (const p of shapeParams(s)) if (!num.has(p.key)) num.set(p.key, p);
    for (const c of shapeChoices(s)) if (!en.has(c.key)) en.set(c.key, c);
  }
  for (const p of [...roundParams(), ...commonParams()]) num.set(p.key, p);
  for (const c of commonChoices()) en.set(c.key, c);
  const opt = (c: EDef): ExtParam => ({ key: c.key, label: c.label, kind: "enum", options: c.options, ...(c.hint ? { hint: c.hint } : {}) });
  return [
    { key: "shape", label: tr("Tvar"), kind: "enum", options: SHAPES.map((s) => ({ v: s, l: shapeLabel(s) })) },
    ...[...num.values()].map((p): ExtParam => ({ key: p.key, label: p.label, kind: "number", unit: p.unit, min: p.min, max: p.max, ...(p.int ? { step: 1 } : {}), ...(p.hint ? { hint: p.hint } : {}) })),
    ...[...en.values()].map(opt),
    { key: "points", label: tr("Tabulka výška a průměr"), kind: "text", hint: tr("řádky „výška průměr“ oddělené středníkem: 0 120; 80 200; 180 140") },
    { key: "sketchId", label: tr("Profil ze skici"), kind: "sketch", optional: true, hint: tr("místo tabulky: otevřená čára zdola nahoru, svislá osa skici = osa tvaru") },
    { key: "mode", label: tr("Operace"), kind: "mode", newLabel: tr("Nové těleso / přidat") },
  ];
}

/** panel v aplikaci (components/cad/w27rozvin/face-panel.tsx), otevírá cad-app; bez aplikace příkaz `rozvin plocha F3` */
export const UNROLL_EXT = "sheet.unrollFace";
registerExt({ ext: UNROLL_EXT, label: tr("Rozvin plochy"), icon: "sheet-face", tone: "tool", tab: "sheet", group: "Tvary a rozviny", big: true, order: 1, action: true, make: () => ({}), hint: tr("klikněte na plochu modelu a dostanete její rozvin, i ze souboru STEP") });
registerExt({
  ext: SHAPE_EXT,
  label: tr("Stáčený tvar"),
  icon: "sheet-shape",
  tone: "create",
  tab: "sheet",
  group: "Tvary a rozviny",
  big: true,
  order: 0,
  hint: tr("válec, kužel, trychtýř, přechod, koleno, koule, váza… → těleso i rozvin plechu"),
  make: (doc: CadDoc, extra) => ({ ...defaults("kuzel"), mode: doc.features.some((f) => f.type !== "sketch" && f.type !== "datum") ? "add" : "new", ...extra }),
  params: params(),
  toolBody: true,
  build: async (d, ctx) => {
    const c = clean(resolveShape(d, (id) => ctx.sketches.get(id) ?? [...ctx.sketches.values()].find((s) => s.name === id)));
    const { buildSolid } = await import("./solid");
    const tool = await buildSolid(c);
    const mode = (["add", "cut", "intersect"].includes(String(d.mode)) ? d.mode : "new") as BoolMode;
    setExtTool(ctx, tool, mode === "new" ? "add" : mode);
    if (!ctx.body) {
      if (mode === "cut" || mode === "intersect") throw new Error(tr("Není z čeho odebírat – nejdřív vytvořte těleso."));
      return tool;
    }
    return (mode === "cut" ? ctx.body.cut(tool) : mode === "intersect" ? ctx.body.intersect(tool) : ctx.body.fuse(tool)) as Shape;
  },
});
