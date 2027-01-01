/**
 * VE28-02: týž velký list si řekl engine (příkaz) i okno výkresu – jádro ho počítalo a okno přebíralo dvakrát a v paměti leželo dvakrát
 * po statisících čar. Poslední velký list se proto sdílí, dokud ho někdo drží (slabý odkaz, sám paměť nezabírá). Shodu dává totožnost
 * částí dokumentu (dokument se nemění na místě), popis a volby listu a jazyk.
 */
import type { DrawingResult } from "../drawing";
import { getLang } from "../i18n";
import type { CadDoc } from "../types";
import { BIG_SHEET } from "./big-sheet";

type Key = { doc: Record<string, unknown>; text: string };
/** části dokumentu, které výpočet listu nečte: listy samy (jako u `drawingMemo`) */
const SKIP = new Set(["drawings"]);
const sameDoc = (a: Record<string, unknown>, b: Record<string, unknown>): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!SKIP.has(k) && a[k] !== b[k]) return false;
  return true;
};

export function sheetShare(): <T extends DrawingResult>(doc: CadDoc, meta: unknown, opts: unknown, compute: () => Promise<T>) => Promise<T> {
  let last: { key: Key; res: WeakRef<DrawingResult> } | null = null;
  return async <T extends DrawingResult>(doc: CadDoc, meta: unknown, opts: unknown, compute: () => Promise<T>) => {
    if (typeof WeakRef === "undefined" || (doc.components?.length ?? 0) < 300) return compute();
    const { drawings: _, ...rest } = doc as unknown as Record<string, unknown>;
    const key: Key = { doc: rest, text: JSON.stringify([getLang(), meta, opts]) };
    const hit = last && last.key.text === key.text && sameDoc(last.key.doc, rest) ? last.res.deref() : undefined;
    if (hit) return hit as T;
    const res = await compute();
    if (res.polys.length >= BIG_SHEET) last = { key, res: new WeakRef<DrawingResult>(res) };
    return res;
  };
}
