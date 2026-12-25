/**
 * Desetinné číslo z textu pole (AU26-15): čárka i tečka, i nedopsané „23,“. Jediné čtení čísla pro celý web i CAD – bez závislostí
 * (stránky webu nesmějí táhnout slovníky CADu). Vzorce řeší nad tím w25gui18/num-expr.ts.
 */
const PLAIN = /^\s*[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/;
export const isPlainNumber = (t: string) => PLAIN.test(t);

/** čisté číslo z textu, jinak null */
export function plainNumber(t: string): number | null {
  if (!PLAIN.test(t)) return null;
  const v = Number(t.trim().replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

/** zobrazení čísla v poli: nejvýš 6 desetinných míst, desetinná čárka (kromě angličtiny) */
export function fmtDecimal(v: number, lang?: string): string {
  if (!Number.isFinite(v)) return "";
  const s = String(Math.round(v * 1e6) / 1e6);
  return lang === "en" ? s : s.replace(".", ",");
}
