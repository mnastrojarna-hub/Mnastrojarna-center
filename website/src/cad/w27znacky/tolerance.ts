/**
 * Vlna 27 (VM27-06, DD27): tolerance kóty se znaménky – JEDEN zdroj pro výkres z modelu i pro 2D výkres DWG / DXF.
 *
 * Model `DimTol`, čtení a zápis jsou v cad/dim-tol.ts (uložení, úchylky, ±, mezní rozměry); tady je zadání tak, jak ho
 * člověk kliká: velikost úchylky a znaménko zvlášť (+/−, +/+, −/−, +/0, 0/−). Úchylky jsou vždy SKUTEČNÉ se znaménkem
 * (dolní −0,05 = -0.05); převod na DIMTM (DXF píše dolní úchylku s opačným znaménkem) dělá zápis DXF.
 */
import { dimTolDeviations, dimTolImplausible, fmtDimTol, parseDimTol, type DimTol } from "../dim-tol";
import { tr } from "../i18n";

export { dimTolDeviations, dimTolImplausible, fmtDimTol, parseDimTol, type DimTol };

export type Sign = 1 | -1;
/** úchylka zadaná velikostí a znaménkem */
export type SignedDev = { v: number; sign: Sign };

/** předvolby znamének: horní / dolní */
export const DEV_FORMS = [
  { id: "pm", upper: 1, lower: -1, label: "+ / −" },
  { id: "pp", upper: 1, lower: 1, label: "+ / +" },
  { id: "mm", upper: -1, lower: -1, label: "− / −" },
  { id: "p0", upper: 1, lower: 0, label: "+ / 0" },
  { id: "0m", upper: 0, lower: -1, label: "0 / −" },
] as const;
export type DevForm = (typeof DEV_FORMS)[number]["id"];

const clean = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
/** číslo se znaménkem (−0 = 0) */
export const devValue = (d: SignedDev): number => clean(Math.abs(d.v) * d.sign);
export const signedDev = (n: number, zero: Sign = 1): SignedDev => ({ v: Math.abs(clean(n)), sign: n < 0 ? -1 : n > 0 ? 1 : zero });

/** předvolba znamének k úchylkám */
export function devForm(upper: number, lower: number): DevForm | null {
  if (upper > 0) return lower < 0 ? "pm" : lower > 0 ? "pp" : "p0";
  return upper === 0 ? (lower < 0 ? "0m" : null) : "mm";
}

/**
 * Úchylky → tolerance. Prohozené meze se neopravují potichu: `error` je řekne a `swapped` nabídne opravu jedním klikem.
 * Stejně velké úchylky s opačnými znaménky = souměrná tolerance ±.
 */
export function devTol(upper: number, lower: number): { tol: DimTol; error?: undefined } | { tol?: undefined; error: string; swapped?: DimTol } {
  if (!Number.isFinite(upper) || !Number.isFinite(lower)) return { error: tr("Zadejte horní i dolní úchylku.") };
  const [u, l] = [clean(upper), clean(lower)];
  if (u === l) return { error: tr("Horní a dolní úchylka jsou stejné – tolerance by neměla žádné pásmo.") };
  if (u < l) return { error: tr("Horní úchylka {0} je menší než dolní {1}.", signText(u), signText(l)), swapped: { kind: "dev", upper: l, lower: u } };
  return { tol: u === -l ? { kind: "sym", v: u } : { kind: "dev", upper: u, lower: l } };
}

/** text úchylky se znaménkem („+0,02“, „−0,05“, „0“) */
export function signText(n: number, places?: number): string {
  if (Math.abs(n) < 1e-9) return "0";
  const t = fmtDimTol({ kind: "sym", v: Math.abs(n) }).slice(1);
  if (places === undefined) return `${n > 0 ? "+" : "−"}${t}`;
  const sep = t.includes(".") ? "." : ",";
  return `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(places).replace(".", sep)}`;
}

/** řádky mezních úchylek na výkres: horní nahoře, dolní pod ní, stejný počet míst (ISO 129-1); nula bez míst a bez znaménka */
export function devLines(upper: number, lower: number): [string, string] {
  const places = (n: number) => (String(clean(Math.abs(n))).split(".")[1] ?? "").length;
  const p = Math.max(places(upper), places(lower));
  return [signText(upper, p), signText(lower, p)];
}
