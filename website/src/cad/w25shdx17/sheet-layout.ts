/**
 * Vlna 25 kolo 17 (shdx, S17-10): rozvin plechu z dokumentu pro aplikaci i CLI (dřív jen v components/cad/ext/sheetmetal-ui.tsx,
 * takže `akce sheet.dxf`, `akce tabulka ohybů` a `svar tabulka` v CLI daly ✗ host.app-only a rozvin pro laser z CLI nešel).
 *
 * Počítá jádro (ve webu Web Worker, v CLI in-process) stejnou cestou jako prvek Rozvinout – ext/sheetmetal-flat-kernel.ts:
 * hrany, plochy i otvory zadané Dírou, Vysunutím nebo Polem bere z těles. Co rozvinout nejde, skončí chybou a soubor nevznikne.
 */
import type { FlatLayout } from "../ext/sheetmetal-flat";
import type { CadDoc } from "../types";

export type LayoutKernel = { sheetFlat(doc: CadDoc): Promise<FlatLayout> };

export const sheetLayout = (doc: CadDoc, k: LayoutKernel): Promise<FlatLayout> => k.sheetFlat(doc);

/** bezpečný název souboru rozvinu (stejný jako tlačítko aplikace) */
export const flatFileBase = (s: string) =>
  (s || "rozvin")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 60);
