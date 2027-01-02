/** Kontrola kót prvního listu hotového dokumentu – stejný výpočet jako `výkres stav`. Jen pro testy. */
import type { KernelClient } from "../kernel-client";
import type { CadDoc } from "../types";

export async function checkOf(doc: CadDoc, kernel: KernelClient) {
  const { sheetMeta, sheetOptions, mergeSmart } = await import("../drawing-agent");
  const { withAnnotations } = await import("../drawing");
  const { sheetDimCheck } = await import("../drawing-dimcheck");
  const s = doc.drawings![0];
  const o = sheetOptions(s);
  const res = (await kernel.drawing(doc, sheetMeta(doc, s, 0) as never, o as never)) as import("../drawing-agent").SmartResult;
  const anns = res.smart ? (mergeSmart(s.annotations, o, res.smart, false, res.views)?.annotations ?? s.annotations) : s.annotations;
  return sheetDimCheck(doc, withAnnotations(res, anns), anns, o)!;
}
