/** Texty legendy a údajů – společné pro konzoli, okno Bez výkresu a STEP. */
import { tr } from "../i18n";
import type { FactInput } from "./parse";
import { GDT_NAME, type ColorTable, type Facts } from "./table";
import { factsText } from "./spec";

export const factsLine = (f: Facts | undefined): string => factsText(f, (s) => GDT_NAME[s](), { seat: tr("dosedací"), datum: tr("základna") });
export const inputLine = (f: FactInput): string => factsLine({ tol: f.tol ? [{ text: f.tol, side: "other" }] : [], ...(f.thread ? { thread: f.thread } : {}), ...(f.ra ? { ra: f.ra } : {}), gtol: f.gtol ?? [], datum: f.datum ? [f.datum] : [], ...(f.seat ? { seat: true as const } : {}), treat: [], note: [], marks: [] });
/** počet ploch slovy (1 plocha, 2 plochy, 5 ploch) */
export const nFaces = (n: number): string => (n === 1 ? tr("{0} plocha", n) : n > 1 && n < 5 ? tr("{0} plochy", n) : tr("{0} ploch", n));
export const tableTitle = (t: ColorTable): string => (t.base ? tr("{0} – šablona MCAD, není to norma", t.name) : t.name);
