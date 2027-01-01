/**
 * Uzavřený řetězec kót z programu (8 + 50 + 58) nezůstane na listu bez závorky: nadbytečnou kótu dá do závorky nástroj sám (R18b,
 * ISO 129-1). Platí pro list dílu (úplnost kót a středy oblouků se nesmí zhoršit) i sestavy, kde se úplnost rozměrů nekontroluje.
 */
import { missingItems, type DimCompleteResult } from "../dim-complete";
import { dimRuleIssues } from "../drawing-dimrules";
import { sheetDimCheck } from "../drawing-dimcheck";
import { centerCheck } from "../drawing-centers";
import { withAnnotations, type DrawingOptions, type DrawingResult } from "../drawing";
import { openChains } from "../w27vykres/open-chains";
import type { CadDoc, DrawingAnnotation } from "../types";

/** list bez kontroly úplnosti (sestava) */
const FREE = { items: [], size: { ok: 0, total: 0 }, pos: { ok: 0, total: 0 } } as unknown as DimCompleteResult;

/** uzavřené řetězce listu (id členů) */
export const closedChains = (res: Pick<DrawingResult, "views">, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): string[][] =>
  dimRuleIssues(res.views, anns, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).flatMap((q) => (q.code === "drawing.dim-chain-closed" ? [q.ids] : []));

export function closeChains(doc: CadDoc, res: DrawingResult, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): { anns: DrawingAnnotation[]; made: DrawingAnnotation[] } {
  const same = { anns: [...anns], made: [] };
  if (!closedChains(res, anns, o).length) return same;
  const check = (l: readonly DrawingAnnotation[]) => sheetDimCheck(doc, withAnnotations(res, [...l]), l, o);
  const r = check(anns);
  const c0 = centerCheck(res.views, anns, o).ok;
  const one = (l: DrawingAnnotation[]) => (centerCheck(res.views, l, o).ok < c0 ? null : r ? check(l) : FREE);
  const f = openChains(res.views, anns, r ? { ...r, overdet: [] } : FREE, (l) => { const x = one(l); return x && { ...x, overdet: [] }; }, (l) => closedChains(res, l, o), new Set(), (x) => missingItems(x).length);
  return f.made.length ? { anns: f.anns, made: f.made } : same;
}
