/**
 * Řez A–A má na listu vždy písmeno A. Když se zapne až po průřezu, pohledu nebo detailu, který A dostal jako první, dostane ten
 * další volné písmeno – jinak by na listu byla dvě různá A. Přejmenují se i odkazy na něj (kóty, detail z řezu, okno pohledu).
 */
import { nextDetailLabel, type DrawingOptions } from "../drawing";
import type { DrawingAnnotation } from "../types";

export function yieldSectionLetter(o: Partial<DrawingOptions>, anns: readonly DrawingAnnotation[] = []): { patch: Partial<DrawingOptions>; anns: DrawingAnnotation[]; from: string; to: string } | null {
  const kind = o.cuts?.some((x) => x.label === "A") ? "cut" : o.aux?.some((x) => x.label === "A") ? "aux" : o.details?.some((x) => x.label === "A") ? "detail" : null;
  if (!kind) return null;
  const to = nextDetailLabel({ ...o, section: { plane: "XZ", offset: 0 } });
  const [from, key] = [`${kind}:A`, `${kind}:${to}`];
  const re = <T extends { label?: string; view?: string; parent?: string }>(list: T[] | undefined, own: boolean) =>
    list?.map((x) => ({ ...x, ...(own && x.label === "A" ? { label: to } : {}), ...(x.view === from ? { view: key } : {}), ...(x.parent === from ? { parent: key } : {}) }));
  const patch: Partial<DrawingOptions> = {
    ...(o.cuts ? { cuts: re(o.cuts, kind === "cut") } : {}),
    ...(o.aux ? { aux: re(o.aux, kind === "aux") } : {}),
    ...(o.details ? { details: re(o.details, kind === "detail") } : {}),
    ...(o.breaks ? { breaks: re(o.breaks, false) } : {}),
    ...(o.brokenOut ? { brokenOut: re(o.brokenOut, false) } : {}),
    ...(o.viewOpts?.[from] ? { viewOpts: Object.fromEntries(Object.entries(o.viewOpts).map(([k, v]) => [k === from ? key : k, v])) } : {}),
  };
  return { patch, anns: anns.map((a) => (a.view === from ? { ...a, view: key } : a)), from: "A", to };
}
