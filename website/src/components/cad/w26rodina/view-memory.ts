/**
 * Paměť místa (R26-01): po přepnutí karty nebo člena rodiny je uživatel tam, kde byl – kamera modelu podle dokumentu, list
 * výkresu a jeho zvětšení. Jen v paměti otevřené stránky.
 */
export type SheetView = { x: number; y: number; z: number; /** šířka × výška plátna, pro kterou posun platí */ w: number; h: number };

const cams = new Map<string, unknown>();
export const cameraMemory = { set: (doc: string, c: unknown) => void (c && cams.set(doc, c)), get: (doc: string) => cams.get(doc), drop: (doc: string) => void cams.delete(doc) };

const views = new Map<string, SheetView>();
/** naposledy zobrazené listy (id listu je jedinečné napříč dokumenty), nejnovější první */
let recent: string[] = [];
export const sheetMemory = {
  set(sheet: string, v: SheetView) {
    views.set(sheet, v);
  },
  get: (sheet: string | undefined) => (sheet ? views.get(sheet) : undefined),
  /** list je na obrazovce */
  shown(sheet: string) {
    recent = [sheet, ...recent.filter((x) => x !== sheet)].slice(0, 200);
  },
  /** naposledy zobrazený z listů dokumentu */
  last: (ids: readonly string[]): string | undefined => recent.find((x) => ids.includes(x)),
};
