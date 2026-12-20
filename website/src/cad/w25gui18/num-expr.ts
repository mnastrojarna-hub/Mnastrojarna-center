/**
 * Kolo 18 (gui, „vzorce všude“): jedno vyhodnocení textu číselného pole pro celé GUI.
 *
 * Každé číselné pole přijme číslo i vzorec – `15-5` → 10, `2*12,5` → 25 (desetinná čárka), `(40-2)/2` → 19, proměnné
 * modelu (`delka/2`), funkce (`sqrt(2)`, `sin(30)`). Vyhodnocuje se až po Enter nebo opuštění pole; chyba se vrátí jako
 * text hlášky a zadání v poli zůstane (žádná tichá oprava, žádné smazání).
 *
 * Proměnné modelu drží `num-scope` (nastaví je aplikace podle aktivního dokumentu), pole je může přepsat vlastním `scope`.
 */
import { tr } from "@/cad/i18n";
import { evalExpr } from "@/cad/params";

/** čisté číslo (desetinná čárka i tečka, bez operátorů) */
const PLAIN = /^\s*[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/;

export const isPlainNumber = (t: string) => PLAIN.test(t);

/** čisté číslo z textu, jinak null (pro průběžné potvrzení během psaní) */
export function plainNumber(t: string): number | null {
  if (!PLAIN.test(t)) return null;
  const v = Number(t.trim().replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

export type NumLimits = {
  min?: number;
  max?: number;
  /** jen celé číslo (počet, index, DPI…) */
  integer?: boolean;
  /** vlastní kontrola – text chyby, nebo null */
  check?: (v: number) => string | null;
};

export type NumEval = { ok: true; value: number } | { ok: false; error: string };

/** Mezní kontrola výsledku – text chyby, nebo null. */
export function numLimitError(v: number, lim: NumLimits = {}): string | null {
  if (lim.integer && Math.abs(v - Math.round(v)) > 1e-9) return tr("Hodnota {0} musí být celé číslo.", fmtNum(v));
  if (lim.min != null && v < lim.min - 1e-12) return tr("Hodnota {0} je mimo rozsah – musí být alespoň {1}.", fmtNum(v), fmtNum(lim.min));
  if (lim.max != null && v > lim.max + 1e-12) return tr("Hodnota {0} je mimo rozsah – smí být nejvýše {1}.", fmtNum(v), fmtNum(lim.max));
  return lim.check?.(v) ?? null;
}

/**
 * Text pole → číslo. Prázdný text = chyba „Zadejte číslo nebo vzorec“. Úvodní `=` (jako v tabulce) se toleruje.
 * Desetinná čárka platí i ve vzorci (`2*12,5`); argumenty funkcí se pak oddělují středníkem (`max(2,5; 3)`).
 */
export function evalNumText(text: string, scope: Record<string, number> = {}, lim: NumLimits = {}): NumEval {
  const t = text.trim().replace(/^=\s*/, "").replace(/[\u2212\u2013]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/");
  if (!t) return { ok: false, error: tr("Zadejte číslo nebo vzorec (např. 15-5, 2*12,5, (40-2)/2).") };
  let v: number;
  try {
    v = evalExpr(t, scope);
  } catch (e) {
    return { ok: false, error: tr("Vzorec „{0}“ nelze vyhodnotit: {1}", text.trim(), (e as Error).message) };
  }
  if (lim.integer) v = Math.round(v * 1e9) / 1e9;
  const bad = numLimitError(v, lim);
  return bad ? { ok: false, error: bad } : { ok: true, value: v };
}

/** zobrazení hodnoty v poli: nejvýš 6 desetinných míst, desetinná čárka (kromě angličtiny) */
export function fmtNum(v: number, lang?: string): string {
  if (!Number.isFinite(v)) return "";
  const s = String(Math.round(v * 1e6) / 1e6);
  return lang === "en" ? s : s.replace(".", ",");
}

/**
 * Číslo z textu pole, které si drží vlastní text a vlastní hlášku (DPI, odsazení, tolerance…): čisté číslo i vzorec
 * (`150*2`), jinak NaN – volající pak ukáže svou hlášku a zadání nechá v poli.
 */
export function numOf(text: string, scope: Record<string, number> = {}): number {
  if (!text.trim()) return NaN;
  const p = plainNumber(text);
  if (p !== null) return p;
  const r = evalNumText(text, scope);
  return r.ok ? r.value : NaN;
}

/** Je text vzorec (ne čisté číslo)? – takové zadání se po Enter / opuštění pole nahradí výsledkem. */
export const isFormulaText = (t: string) => !!t.trim() && !isPlainNumber(t);
