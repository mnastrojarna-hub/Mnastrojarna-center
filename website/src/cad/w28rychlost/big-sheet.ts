/**
 * Vlna 28 (VE28-02): list velké sestavy nese statisíce čar. Zápis DXF by se jen vezl zprávou z vlákna jádra (stovky MB), čte ho až
 * export – dopočítá se proto při prvním čtení. SVG skládá čáry stejného stylu do společných cest (toSvg v drawing.ts): stránka
 * pak nemá pro každou čáru vlastní prvek.
 */
import type { DrawingResult } from "../drawing";
import type { AsmComponent, CadDoc } from "../types";

/** od kolika čar se list bere jako velký: společné cesty SVG */
export const BIG_SHEET = 20_000;
/** od kolika čar se DXF počítá až při čtení */
export const LAZY_DXF = 100_000;
/** kolik čar smí dohromady držet paměť spočítaných listů (poslední list zůstává vždy) */
export const MEMO_POLYS = 400_000;
/** od kolika čar MCAD sám nezkouší jiný formát a měřítko (každá zkouška = celý další list) a řekne to v hlášení */
export const NO_TRIALS = 200_000;

/** odpověď jádra: chybějící DXF velkého listu se spočítá při prvním čtení */
export async function lazyFiles(d: DrawingResult): Promise<DrawingResult> {
  if (d.dxf || !((d.polys?.length ?? 0) >= LAZY_DXF)) return d;
  const { toDxf } = await import("../drawing");
  let dxf: string | undefined;
  return Object.defineProperty(d, "dxf", { enumerable: true, configurable: true, get: () => (dxf ??= toDxf(d.sheet.h, d.polys, d.texts, d.dimLook ?? null)) });
}

/** nejnovější záznamy, které se vejdou do meze čar (první vždy) */
export function withinPolys<T>(list: readonly T[], polys: (x: T) => number, limit: number, max = MEMO_POLYS): T[] {
  let sum = 0;
  return list.slice(0, limit).filter((x, i) => (sum += polys(x)) <= max || i === 0);
}

/** od kolika součástí se sestava na výkres posílá po kouscích (doc-parts.ts – to se načte až s takovou sestavou) */
export const PARTS_FROM = 2000;
/** součásti, které se vyplatí poslat zvlášť (jen v okně; jinde zprávu nikdo nečeká) */
export const packable = (doc: CadDoc | undefined): AsmComponent[] | null => (typeof document !== "undefined" && (doc?.components?.length ?? 0) >= PARTS_FROM ? doc!.components! : null);
