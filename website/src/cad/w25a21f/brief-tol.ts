/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nález V8-4 ověření kola 8): TOLERANCE ZE ZADÁNÍ proti toleranci na výkrese.
 *
 * Dřív zadání „středová díra Ø10 H7“ s výkresem `výkres tolerance Ø10 H8` prošlo jako HOTOVO – tolerance zadání se s listem
 * neporovnávala. Teď každé uložení ISO 286 u průměru v zadání („Ø10 H7“, „Ø20 h6“, „Ø8 H7/g6“) musí být na výkrese u kóty /
 * popisu téhož Ø:
 *  - stejná značka = SHODA,
 *  - kóta / popis Ø má jinou značku (H8) = NESHODA (BLOKOVÁNO),
 *  - tolerance na výkrese chybí (nebo výkres není) = K POTVRZENÍ s návodem (výkres tolerance aN H7).
 * Čisté funkce; vstup = dokument po sloučení Chytrých kót (předat) a řádky kót (hodnota z geometrie).
 */
import { tr } from "../i18n";
import { dimTolOf } from "../dim-tol";
import { holeDrillD } from "../hole-spec";
import type { DimRow } from "../dim-source";
import type { CadDoc, DrawingAnnotation } from "../types";
import type { GeomFinding } from "../w25a21/brief-geom";

export type BriefFit = { d: number; fit: string };
const num = (s: string) => Number(s.replace(",", "."));
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const norm = (s: string) => s.replace(/\s+/g, "");
/** uložení ISO 286 za průměrem: „Ø10 H7“, „Ø10H7“, „⌀20 h6“, „Ø8 H7/g6“ (velikost písmen rozhoduje: díra / hřídel) */
const FIT_RE = /[Ø⌀]\s*(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?((?:[A-Z]{1,2}|[a-z]{1,2})\d{1,2}(?:\s*\/\s*[a-z]{1,2}\d{1,2})?)(?![\p{L}\d])/gu;

/** uložení u průměrů zadání (bez opakování) */
export function briefFits(texts: readonly string[]): BriefFit[] {
  const out: BriefFit[] = [];
  for (const t of texts)
    for (const m of t.matchAll(FIT_RE)) {
      const fit = norm(m[2]);
      // „Ø10 mm“ / „Ø6 in“ nejsou uložení; „Ø8 M8“ také ne (závit)
      if (/^(?:mm|in|M\d+)$/i.test(fit) || /^M\d/.test(fit)) continue;
      const d = num(m[1]);
      if (!out.some((x) => Math.abs(x.d - d) < 1e-6 && x.fit === fit)) out.push({ d, fit });
    }
  return out;
}

const FIT_IN = /(?<![\p{L}])((?:[A-Z]{1,2}|[a-z]{1,2})\d{1,2}(?:\/[a-z]{1,2}\d{1,2})?)(?![\p{L}\d])/gu;
/** značky uložení u poznámky listu: strukturované pole kóty, `tol` popisu, text popisu */
function fitsOf(a: DrawingAnnotation, label: string): string[] {
  const out = new Set<string>();
  const t = dimTolOf(a);
  if (t?.tol.kind === "fit") out.add(norm(t.tol.code));
  if (a.type === "callout" && a.tol) out.add(norm(a.tol));
  const text = [label, ...(a.type === "callout" ? a.lines : [])].join(" ").replace(/[Ø⌀]\s*\d+(?:[.,]\d+)?/g, " ").replace(/\bM\d+(?:[×x]\d+(?:[.,]\d+)?)?/g, " ");
  for (const m of text.matchAll(FIT_IN)) if (!/^(?:R[az]?\d+|M\d+|[A-Z]\d{3,})$/u.test(m[1])) out.add(norm(m[1]));
  return [...out];
}

/** Ø poznámky listu: kóta průměru (hodnota z geometrie) nebo první Ø popisu */
function diaOf(a: DrawingAnnotation, row: DimRow | undefined): number | undefined {
  if (a.type === "dim" && (a.kind === "diameter" || (a.prefix ?? "").includes("Ø"))) return row?.value;
  if (a.type === "callout") {
    const m = /[Ø⌀]\s*(\d+(?:[.,]\d+)?)/.exec((a.lines[0] ?? "").replace(/\?/g, ""));
    return m ? num(m[1]) : undefined;
  }
  return undefined;
}

/** tolerance zapsané u válcových ploch modelu (`tolerance plocha`, BD28) – u dílu bez výkresu je zadání splněné v modelu */
export function modelTols(doc: Pick<CadDoc, "functional" | "features">): { d: number; tol: string }[] {
  return (doc.functional ?? []).flatMap((m) => {
    if (m.kind !== "functional" || !m.tol) return [];
    const f = m.feature ? doc.features.find((x) => x.id === m.feature && !x.suppressed) : undefined;
    const d = f?.type === "hole" ? holeDrillD(f) : m.geom?.t === "cyl" ? 2 * m.geom.r : undefined;
    return d === undefined ? [] : [{ d, tol: norm(m.tol) }];
  });
}

export function tolFindings(texts: readonly string[], doc: Pick<CadDoc, "drawings" | "functional" | "features">, rows: readonly DimRow[]): GeomFinding[] {
  const fits = briefFits(texts);
  if (!fits.length) return [];
  const out: GeomFinding[] = [];
  const sheets = doc.drawings ?? [];
  const byId = new Map(rows.map((r) => [`${r.sheet}|${r.annId}`, r]));
  for (const f of fits) {
    if (!sheets.length) {
      const have = modelTols(doc).filter((x) => Math.abs(x.d - f.d) < 0.011).map((x) => x.tol);
      if (have.includes(f.fit)) continue;
      if (have.length) {
        out.push({ kind: "mismatch", text: tr("tolerance Ø{0}: zadání {1}, model {2}", fmt(f.d), f.fit, [...new Set(have)].join(", ")) });
        continue;
      }
      out.push({ kind: "added", text: tr("tolerance Ø{0} {1} ze zadání – výkres není, tolerance se nedá ověřit", fmt(f.d), f.fit) });
      continue;
    }
    const got: string[] = [];
    let seen = 0;
    for (const s of sheets)
      for (const a of s.annotations ?? []) {
        if (a.type !== "dim" && a.type !== "callout") continue;
        const row = byId.get(`${s.id}|${a.id}`);
        const d = diaOf(a, row);
        if (d === undefined || Math.abs(d - f.d) > 0.011) continue;
        seen++;
        got.push(...fitsOf(a, row?.label ?? ""));
      }
    if (got.includes(f.fit)) continue;
    if (got.length) out.push({ kind: "mismatch", text: tr("tolerance Ø{0}: zadání {1}, výkres {2}", fmt(f.d), f.fit, [...new Set(got)].join(", ")) });
    else out.push({ kind: "added", text: seen ? tr("tolerance Ø{0} {1} ze zadání na výkrese chybí – výkres tolerance aN {1}", fmt(f.d), f.fit) : tr("tolerance Ø{0} {1} ze zadání – na výkrese není kóta Ø{0}", fmt(f.d), f.fit) });
  }
  return out;
}
