/**
 * Vlna 25 kolo 16 (stopa drwm, GUI16-01): tolerance přidaná v GUI (tlačítko „Tol.“ u kóty / popisu díry) prodlouží text
 * („Ø10H7 skrz (+0,015/0)“), ale popis zůstal, kde byl – úchylka ležela přes obrys pohledu a přes odkazové čáry, bez
 * jakéhokoli upozornění (i v PDF). Textový příkaz `výkres tolerance` už text odsouval (OPP1-23, `clearDims`); GUI teď jde
 * stejnou cestou: po změně textu kóty / popisu se kóta přesune tam, kde se nepřekrývá (stejná sonda jako kontrola listu),
 * měřené body ani hodnota se nemění. Přesunutá vygenerovaná kóta / popis dostane `placed: "user"`, aby přesun přežil
 * přegenerování Chytrých kót (změna modelu, přepnutí jazyka listu).
 *
 * Co se odsunout nedá, zůstane a ohlásí ho kontrola listu (`sheetOverlaps`) – v GUI řádek ⚠ v panelu Kontrola kót a ve
 * stavovém řádku (`overlapNote`), tedy nikdy „Co chybí: nic“ nad překryvem.
 */
import { tr } from "../i18n";
import type { DrawingOptions, DrawingResult } from "../drawing";
import { clearDims, poseMove, type ClearMove } from "../drawing-dims-clear";
import { clearAutoOverlaps } from "../w26koty/auto-clear";
import { moveCallouts } from "../w26vykres/frame-gap";
import { centerCheck } from "../drawing-centers";
import { OVERLAP_KINDS, overlapKindText, type SheetOverlaps } from "../drawing-overlaps";
import type { DrawingAnnotation } from "../types";

const fmt1 = (n: number) => String(Math.round(n * 10) / 10);

/**
 * Poznámky listu po změně kóty / popisu `id` (tolerance, přípona): text, který se teď překrývá s obrysem, jiným textem,
 * čarou nebo rámem, se odsune. `base` = výsledek listu BEZ poznámek (jako `computeSheet`). Bez překryvu se nic nemění.
 */
export function relayoutEdited(base: DrawingResult | null, anns: readonly DrawingAnnotation[], id: string, opts: Pick<Partial<DrawingOptions>, "centerLines"> = {}): { anns: DrawingAnnotation[]; moved: ClearMove | null; /** sousední kóty a popisy, které uhnuly (N22-10) */ others?: number } {
  if (!base) return { anns: [...anns], moved: null };
  const a = anns.find((x) => x.id === id);
  if (!a || (a.type !== "dim" && a.type !== "callout")) return { anns: [...anns], moved: null };
  const now = centerCheck(base.views, anns, opts).ok;
  const cl = clearDims(base, anns, [id], (cand) => centerCheck(base.views, cand, opts).ok >= now);
  // vlna 26 (N22-10): text s úchylkami se pořád nevejde – uhnou sousední kóty a popisy (ne ty, které člověk umístil rukou),
  // aby kvůli toleranci nebylo potřeba znovu `výkres auto`; přijme se jen úbytek překryvů. Kontrola listu hlídá texty délkových
  // kót, `moveCallouts` i popisy děr přeťaté kótou.
  const ac = clearAutoOverlaps(base, cl.anns, opts);
  const mc = moveCallouts(base, ac.anns);
  const ids = new Set([...cl.moved, ...ac.moved].map((m) => m.id).concat(mc.filter((x, i) => x !== ac.anns[i]).map((x) => x.id)));
  if (!ids.size) return { anns: [...anns], moved: null };
  const at = mc.find((x) => x.id === id)!;
  return {
    anns: mc.map((x) => (ids.has(x.id) ? ({ ...x, placed: "user" } as DrawingAnnotation) : x)),
    moved: at === a ? null : poseMove(base, a, at),
    others: [...ids].filter((x) => x !== id).length,
  };
}

/** „ · uhnuly sousední kóty: 2“ (příkaz i GUI) */
export const othersText = (n: number | undefined): string => (n ? tr(" · uhnuly sousední kóty a popisy: {0}", n) : "");

/** hláška k přesunu (toast GUI) */
export function movedText(m: ClearMove): string {
  return m.to.ang !== undefined
    ? tr("Text kóty by překryl obrys nebo jiný text – odsunuto bez překryvu (odkaz {0}°, {1} mm)", fmt1(((-m.to.ang % 360) + 360) % 360), fmt1(m.to.offset))
    : tr("Text kóty by překryl obrys nebo jiný text – odsunuto bez překryvu (odsazení {0})", fmt1(m.to.offset));
}

/** řádek ⚠ pro GUI (panel Kontrola kót, stavový řádek, export): počet a druhy překryvů, příklad a rada pro myš; null = bez překryvu */
export function overlapNote(o: SheetOverlaps | null): string | null {
  if (!o?.total) return null;
  const kinds = OVERLAP_KINDS.filter((k) => o.byKind[k]).map((k) => `${overlapKindText(k)} ${o.byKind[k]}`).join(", ");
  const ex = o.hits.slice(0, 2).map((h) => h.what).join("; ");
  return tr("Překryv na listu ({0}): {1}; např. {2} – přetáhněte text kóty / popisu jinam, nebo zvolte větší formát či menší měřítko", o.total, kinds, ex);
}
