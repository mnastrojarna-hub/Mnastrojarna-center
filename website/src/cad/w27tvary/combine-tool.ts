/** TV27-04: Sloučit / Odečíst / Průnik dvou těles – vůle nástroje a srozumitelná odpověď, když se tělesa nepotkají. */
import * as r from "replicad";
import { tr } from "../i18n";
import { fmt } from "../w28start/num-text";

type Shape = r.Shape3D;

/** nástroj zvětšený o vůli na každou stranu (ostré hrany zůstanou ostré, válec zůstane válcem) */
export function grownTool(tool: Shape, clearance: number): Shape {
  if (!(clearance > 0)) throw new Error(tr("Vůle musí být kladná – zadejte mezeru na stranu v milimetrech, například 0,1."));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- OCCT shim bez typů (jako direct.ts)
  const oc = r.getOC() as any;
  const mk = new oc.BRepOffsetAPI_MakeOffsetShape();
  try {
    mk.PerformByJoin(tool.wrapped, clearance, 1e-4, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Intersection, false);
    const s = r.cast(mk.Shape()) as Shape;
    if (!r.isShape3D(s) || !(r.measureVolume(s) > r.measureVolume(tool))) throw new Error("vule");
    return s;
  } catch {
    throw new Error(tr("Vůli {0} mm se na tomhle nástroji nepodařilo vytvořit – zkuste menší vůli, nebo odečtěte bez vůle a stěny posuňte příkazem Odsadit plochy.", fmt(clearance)));
  } finally {
    mk.delete();
  }
}

/** mezera mezi tělesy; 0 = dotýkají se nebo se protínají (levná kontrola obálek jde první) */
export function bodyGap(a: Shape, b: Shape): number {
  const [a0, a1] = a.boundingBox.bounds;
  const [b0, b1] = b.boundingBox.bounds;
  if ([0, 1, 2].every((i) => a0[i] < b1[i] - 1e-4 && b0[i] < a1[i] - 1e-4)) {
    const c = a.clone().intersect(b.clone()) as Shape;
    if (r.measureVolume(c) > 1e-6) return 0;
  }
  return r.measureDistanceBetween(a, b);
}

/**
 * Tělesa se nepotkají → věta, co se děje a co s tím; null = protínají se. Starší soubory: výsledek stavby zůstává, jen se
 * místo obecného „prvek těleso nezměnil“ řekne důvod.
 */
export function missText(target: Shape, tool: Shape, op: "add" | "cut" | "intersect", targetName: string, toolName: string): string | null {
  const gap = bodyGap(target, tool);
  if (gap > 1e-4) {
    if (op === "add") return tr("Tělesa „{0}“ a „{1}“ se nedotýkají (mezera {2} mm) – sloučené těleso má dva oddělené kusy.", targetName, toolName, fmt(gap));
    return tr("Tělesa „{0}“ a „{1}“ se neprotínají – je mezi nimi mezera {2} mm. Nejdřív nástroj posaďte na místo (Umístit k, nebo Přesunout).", targetName, toolName, fmt(gap));
  }
  return op === "add" ? null : tr("Tělesa „{0}“ a „{1}“ se jen dotýkají – nemají společný objem. Posuňte nástroj hlouběji (Umístit k s odsazením, nebo Přesunout).", targetName, toolName);
}
