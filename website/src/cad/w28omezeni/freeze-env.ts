/**
 * Omezení odkazu pro `createShareLink` (SO28): výsledné tvary dá jádro, listy se spočítají jako při exportu a jdou jako obraz SVG.
 * Stejná cesta pro dialog Sdílet, `window.mcad.share` i textové `sdílet jen prohlížení` v prohlížeči a v CLI.
 */
import { drawExtras } from "../engine/asm-status";
import { documentSheetJobs, type DrawEnv } from "../engine/files";
import { drawingMemo } from "../engine/sheet-eval";
import type { ShareOptions } from "../share";
import type { CadDoc } from "../types";
import { freezeDoc } from "./freeze";
import { allRights, type Right, type SheetImage } from "./rights";

/** listy dokumentu (i výkresy dílů sestavy) jako obraz; neúplné kóty sdílení nebrání – list je vidět tak, jak je */
export async function sheetImages(env: DrawEnv, d: CadDoc): Promise<SheetImage[]> {
  const { renderSheet } = await import("../drawing-export");
  const compute = drawingMemo(env.kernel);
  const out: SheetImage[] = [];
  for (const j of documentSheetJobs(d)) {
    const extras = await drawExtras(env.ws, env.kernel, j.doc, { ...(env.hooks ?? {}), flat: env.flat ?? true });
    const s = await renderSheet(j.doc, j.index, compute, extras);
    out.push({ name: j.label, w: s.out.sheet.w, h: s.out.sheet.h, svg: s.out.svg });
  }
  return out;
}

/** volba `limit` pro odkaz dokumentu `d`; všechna práva (nebo žádná volba) = obyčejný odkaz */
export function limitFor(env: DrawEnv, d: CadDoc, rights: readonly Right[] | undefined): Pick<ShareOptions, "limit"> {
  if (!rights || allRights(rights)) return {};
  return { limit: { rights, freeze: () => freezeDoc(d, { body: (x) => env.kernel.exportFile(x, "brep"), sheets: (x) => sheetImages(env, x) }) } };
}
