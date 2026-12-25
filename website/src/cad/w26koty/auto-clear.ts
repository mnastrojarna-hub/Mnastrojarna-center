/**
 * Vlna 26 (Q26-02): co MNCAD sám nakótuje, nesmí vlastní kontrola listu vzápětí odmítnout jako překryv.
 *
 * Fronta hlášení: `drawing.overlap` po `výkres dokótovat` / `výkres kontrola úplnosti` u malých dílů – „text kóty × vlastní
 * vynášecí čára“ (kóta 1 mm v měřítku 1:1: číslo širší než mezera mezi vynášecími čarami), úhlová kóta s obloukem kratším než
 * text, úchylka uložení za popiskem přes vynášecí čáru. Rozmístění Chytrých kót (`DimLayout`) hlídá obdélníky textů proti
 * obrysům a jiným textům, ne proti vlastním čarám kóty, a kontrola listu (`sheetOverlaps`) je přísnější než rozmístění.
 *
 * Oprava: po rozmístění se list zkontroluje TOUTÉŽ kontrolou jako `výkres stav` a kóty / popisy, jejichž text je v některém
 * překryvu, se přesunou (`clearDims`: jiná řada, druhá strana, hodnota za šipkou na prodloužené kótovací čáře, jiný směr
 * odkazu, větší oblouk úhlu). Měřené body ani hodnota se nemění. Přesun se přijme jen tehdy, když překryvů na listu podle
 * kontroly listu skutečně ubude a určení středů oblouků (R16) se nezhorší – jinak zůstane původní rozmístění.
 */
import { withAnnotations, textBox, type DrawingOptions, type DrawingResult } from "../drawing";
import { clearDims, type ClearMove } from "../drawing-dims-clear";
import { centerCheck } from "../drawing-centers";
import { annotationBoxes } from "../drawing-dims-layout";
import { boxesOverlap } from "../drawing-symbols";
import { sheetOverlaps, type SheetOverlaps } from "../drawing-overlaps";
import type { DrawingAnnotation } from "../types";

type Box = [number, number, number, number];
const within = (b: Box, at: Box, tol = 0.16) => b[0] >= at[0] - tol && b[1] >= at[1] - tol && b[2] <= at[2] + tol && b[3] <= at[3] + tol;

/** id kót a popisů (jen z `ids`), jejichž text leží v některém překryvu kontroly listu */
export function overlapOffenders(res: Pick<DrawingResult, "texts">, ov: SheetOverlaps, anns: readonly DrawingAnnotation[], ids: ReadonlySet<string>): string[] {
  if (!ov.total) return [];
  const byUnit = new Map<string, Box[]>();
  for (const t of res.texts) {
    if (!t.u || !t.s.trim()) continue;
    const l = byUnit.get(t.u);
    const b = textBox(t) as Box;
    if (l) l.push(b);
    else byUnit.set(t.u, [b]);
  }
  const out: string[] = [];
  for (const a of anns) {
    if (!ids.has(a.id) || (a.type !== "dim" && a.type !== "callout")) continue;
    const boxes = byUnit.get(`${a.type}:${a.id}`) ?? [];
    // čára této kóty přes text jiné kóty („… × čára kóty <id>“) – posunout se smí i ta, která kříží
    const named = ov.hits.some((h) => (h.kind === "text-dim" || h.kind === "text-ext") && h.what.endsWith(` ${a.id}`));
    if (named || boxes.some((b) => ov.hits.some((h) => within(b, h.at)))) out.push(a.id);
  }
  return out;
}

/** dvojice obdélníků textů poznámek, které se dotýkají (stejné měřítko jako rozmístění Chytrých kót – `boxesOverlap`) */
function boxPairs(base: DrawingResult, anns: readonly DrawingAnnotation[]): number {
  const items = annotationBoxes(base, anns as DrawingAnnotation[]).flatMap((x) => x.boxes);
  let n = 0;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (boxesOverlap(items[i], items[j])) n++;
  return n;
}

export type AutoClear = { anns: DrawingAnnotation[]; moved: ClearMove[]; before: number; after: number };

/**
 * Kóty `ids` (výchozí: všechny kóty a popisy bez ruční polohy) bez překryvů podle kontroly listu. `base` = list BEZ poznámek.
 * `guard` = další podmínka přesunu (úplnost kót); určení středů oblouků se hlídá vždy.
 */
export function clearAutoOverlaps(base: DrawingResult, anns0: readonly DrawingAnnotation[], opts: Pick<Partial<DrawingOptions>, "centerLines"> = {}, ids?: Iterable<string>, guard?: (next: DrawingAnnotation[]) => boolean): AutoClear {
  let anns = [...anns0];
  const want = new Set(ids ?? anns0.filter((a) => a.placed !== "user").map((a) => a.id));
  let ov = sheetOverlaps(withAnnotations(base, anns));
  const before = ov.total;
  const moved: ClearMove[] = [];
  for (let pass = 0; pass < 2 && ov.total; pass++) {
    const off = overlapOffenders(withAnnotations(base, anns), ov, anns, want);
    if (!off.length) break;
    const c0 = centerCheck(base.views, anns, opts).ok;
    // přesun nesmí přidat dotyk obdélníků textů kót (přísnější měřítko rozmístění Chytrých kót než kontrola listu)
    let p0 = boxPairs(base, anns);
    const cl = clearDims(base, anns, off, (next) => {
      const p = boxPairs(base, next);
      if (p > p0 || centerCheck(base.views, next, opts).ok < c0 || (guard && !guard(next))) return false;
      p0 = p;
      return true;
    });
    if (!cl.moved.length) break;
    const ov2 = sheetOverlaps(withAnnotations(base, cl.anns));
    if (ov2.total >= ov.total) break; // přesun podle sondy kontrole listu nepomohl – původní rozmístění zůstává
    anns = cl.anns;
    ov = ov2;
    moved.push(...cl.moved);
  }
  return { anns, moved, before, after: ov.total };
}
