/**
 * VE28-11: české mikronávody na webu až po startu (help/tips/index.ts je tam má prázdné – scripts/rezy-startu.mjs). Vlastní soubor:
 * webpack spojí import a `import()` téhož souboru z jednoho místa a náhrada by platila pro oba.
 */
import type { MicroTip } from "../help/tips";
import type { TipPackage } from "../help/tips/index";

export const CS_LOADERS: Record<TipPackage, () => Promise<{ default: Record<string, MicroTip> }>> = {
  create: () => import("../help/tips/create.cs"),
  edit: () => import("../help/tips/edit.cs"),
  sketchdraw: () => import("../help/tips/sketchdraw.cs"),
  ext: () => import("../help/tips/ext.cs"),
  job: () => import("../help/tips/job.cs"),
  tvary: () => import("../help/tips/tvary.cs"),
};
