/**
 * Jednotky zobrazení a zadávání délek a úhlů (QA3-B45, SETG-005/006/010): jedno společné místo pro celé rozhraní. Model a
 * dokument jsou vždy v mm a stupních; zobrazení a vstup v jednotce z Nastavení → Obecné (mm / palce, desetinná místa délky
 * a úhlu). Hodnoty nastavuje aplikace (`setDisplayUnits` při každé změně nastavení), čtou je pole vlastností, skicář,
 * stavový řádek a popisky měření.
 */
export type DisplayUnits = { units: "mm" | "inch"; decimals: number; angleDecimals: number };

export const INCH_MM = 25.4;
let cur: DisplayUnits = { units: "mm", decimals: 2, angleDecimals: 1 };
const subs = new Set<() => void>();

export function setDisplayUnits(u: DisplayUnits): void {
  if (u.units === cur.units && u.decimals === cur.decimals && u.angleDecimals === cur.angleDecimals) return;
  cur = { units: u.units, decimals: u.decimals, angleDecimals: u.angleDecimals };
  for (const f of subs) f();
}
export const displayUnits = (): DisplayUnits => cur;
export function subscribeDisplayUnits(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}

/** kolik mm je jedna zobrazená jednotka délky */
export const lenScale = (u: DisplayUnits = cur) => (u.units === "inch" ? INCH_MM : 1);
/** značka jednotky délky */
export const lenUnit = (u: DisplayUnits = cur) => (u.units === "inch" ? "in" : "mm");
/** mm → číslo v zobrazené jednotce (pro editaci: bez zaokrouhlení na desetinná místa zobrazení, jen šum) */
export const lenToDisplay = (mm: number, u: DisplayUnits = cur) => Math.round((mm / lenScale(u)) * 1e6) / 1e6;
/** číslo zadané v zobrazené jednotce → mm */
export const lenFromDisplay = (v: number, u: DisplayUnits = cur) => v * lenScale(u);

// vlna 26 (A6): formátovač se staví jednou na jazyk a počet míst – `toLocaleString` s volbami ho stavěl při každém čísle
const nfs = new Map<string, Intl.NumberFormat>();
const nf = (locale: string, d: number) => {
  const k = `${locale}|${d}`;
  let f = nfs.get(k);
  if (!f) nfs.set(k, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: d })));
  return f;
};
const fmtNum = (v: number, d: number, locale?: string) => (locale ? nf(locale, d).format(v) : String(Math.round(v * 10 ** d) / 10 ** d + 0));
/** délka pro zobrazení: v jednotce z nastavení, s jejími desetinnými místy, se značkou (`unit=false` bez značky) */
export function lenText(mm: number, opts: { unit?: boolean; locale?: string } = {}, u: DisplayUnits = cur): string {
  const s = fmtNum(mm / lenScale(u), u.decimals, opts.locale);
  return opts.unit === false ? s : `${s} ${lenUnit(u)}`;
}
/** úhel pro zobrazení s desetinnými místy úhlu z nastavení */
export function angText(deg: number, opts: { unit?: boolean; locale?: string } = {}, u: DisplayUnits = cur): string {
  const s = fmtNum(deg, u.angleDecimals, opts.locale);
  return opts.unit === false ? s : `${s}°`;
}
