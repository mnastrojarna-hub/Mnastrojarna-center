/**
 * MO28-34: kóta, která sama nemá kam (úzký úhel v patce lopatky mezi kótami R a souřadnicemi) – zkusí se její polohy i za cenu
 * překryvu s jinou kótou, když ta pak uhne. `clearDims` přesouvá vždy jen jednu kótu a ostatní bere jako pevné.
 */
import type { DrawingAnnotation } from "../types";
import type { DrawingResult } from "../drawing";
import { withAnnotations } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { clearDims, dimPositions } from "../drawing-dims-clear";

/** nejvíc překryvů, při kterých se dvojice zkouší (jinak je list přeplněný a pomůže jen formát) */
const FEW = 4;
/** kolik poloh jedné kóty se zkusí */
const TRY = 16;

const count = (res: DrawingResult, anns: DrawingAnnotation[]) => sheetOverlaps(withAnnotations(res, anns)).total;

export function yieldDims(res: DrawingResult, anns0: DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = anns0;
  let n = count(res, anns);
  if (!n || n > FEW) return anns0;
  const free = (a: DrawingAnnotation) => a.type === "dim" && a.placed !== "user" && a.view !== "sheet" && !a.text && !(a as { ord?: boolean }).ord;
  for (const a of anns0) {
    if (!n) break;
    // jen kóta, která na překryvu má podíl
    if (!free(a) || count(res, anns.filter((x) => x.id !== a.id)) >= n) continue;
    const near = anns.filter((x) => x.id !== a.id && x.view === a.view && free(x)).map((x) => x.id);
    for (const c of dimPositions(res, anns.find((x) => x.id === a.id)!, TRY)) {
      const next = clearDims(res, anns.map((x) => (x.id === a.id ? c : x)), near).anns;
      const m = count(res, next);
      if (m < n) [anns, n] = [next, m];
      if (!n) break;
    }
  }
  return anns;
}
