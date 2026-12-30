/**
 * Vlna 25 kolo 10 (A21, stopa a21g – zbytek ověření kola 8): údaje zadání, které dřív daly jen K POTVRZENÍ, ačkoli jsou
 * rozhodnutelné z modelu / listu:
 *  - d04 symbol hloubky „Ø12,5 ↧15“ = hloubka 15 (úprava textu `featNorm`, čte ji pak brief-facts.ts jako hloubku díry),
 *  - d17 „Deska 60 × 40, tloušťka 10“ = rozměry tělesa 60 × 40 × 10 (úprava textu – obálka se pak porovná s modelem),
 *  - d14 zaoblení „corner radius R5 on all vertical edges“ / „zaoblení R3“ / „Radius R5“ proti poloměru prvků zaoblení,
 *  - d15 sražení „sražení 2 × 45°“ / „chamfer 1 mm“ / „Fase 2“ proti velikosti prvků sražení,
 *  - d17 tolerance „10 ±0,1“ ze zadání proti toleranci kóty téže hodnoty na výkrese (jiná = NESHODA, chybí = K POTVRZENÍ).
 * Prvek, který zadání chce a model nemá, i jiná hodnota = NESHODA (BLOKOVÁNO). Čisté funkce bez jádra.
 */
import { modelTols } from "../w25a21f/brief-tol";
import { tr } from "../i18n";
import { briefPhrases } from "../w28agenti/phrases"; // vlna 28: vnitřní rádius plechu není zaoblení
import { dimTolOf } from "../dim-tol";
import type { DimRow } from "../dim-source";
import type { CadDoc } from "../types";
import type { GeomFinding } from "../w25a21/brief-geom";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const num = (s: string) => Number(s.replace(",", "."));
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;

/* ───────────── úprava textu zadání (volá brief-normalize.ts) ───────────── */

const THICK_W = String.raw`tlou[sš]?[tť]?k[aou]|tl\.|thickness|dicke|st[aä]rke|thick`;
/** „Ø12,5 ↧15“ → „Ø12,5 hloubka 15“; „60 × 40, tloušťka 10“ → „60 × 40 × 10, tloušťka 10“ */
export function featNorm(text: string): string {
  let s = text.replace(/↧\s*(?=\d)/gu, " hloubka ");
  s = s.replace(
    new RegExp(String.raw`(?<![\d.,Ø⌀×x*]\s*)(?<![\d.,Ø⌀])(\d+(?:[.,]\d+)?\s*[×x*]\s*\d+(?:[.,]\d+)?)(?!\s*[×x*]|\d|[.,]\d)([^\d×;.]{0,30}?(?:${THICK_W})\s*(?:je\s+|=\s*|:\s*|of\s+|von\s+)?)(\d+(?:[.,]\d+)?)`, "giu"),
    (m, ab: string, mid: string, c: string) => `${ab} × ${c}${mid}${c}`,
  );
  return s;
}

/* ───────────── zaoblení a sražení ───────────── */

const FIL_W = /(?<![\p{L}])(?:zaobl\w*|radius\w*|radien|fillet\w*|rounded|rundung\w*|verrund\w*|polomer\w*)(?![\p{L}])/u;
const CHA_W = /(?<![\p{L}])(?:srazen\w*|srazit|zkosen\w*|zkosit|faz\w*|chamfer\w*|bevel\w*|fase\w*|anfas\w*)(?![\p{L}])/u;
const sentences = (t: string) => t.split(/(?<=[.;!?])\s+|\n+/);

/** poloměry zaoblení ze zadání (R5, „radius 5“, „zaoblení 3“) */
export function briefFilletRadii(texts: readonly string[]): number[] {
  const out: number[] = [];
  for (const t of texts)
    for (const raw of sentences(briefPhrases(t))) {
      const s = fold(raw);
      if (!FIL_W.test(s)) continue;
      // „R5“ / „r 5“ / „radius 5“ / „zaoblení 3“ (číslo za slovem zaoblení, ne díra / roztečná kružnice)
      for (const m of s.matchAll(/(?:(?<![\p{L}])r\s*|(?<!\b(?:bend(?:ing)?|biege)[\s-]*)(?:zaobl\w*|radius|radien|fillet\w*|rundung\w*|verrund\w*|polomer\w*)\s+(?:r\s*)?(?:o\s+|of\s+|von\s+|=\s*)?)(\d+(?:[.,]\d+)?)(?!\s*[×x*]|\d|[.,]\d|\s*°)/gu)) {
        const v = num(m[1]);
        if (v > 0 && !out.some((x) => eq(x, v))) out.push(v);
      }
    }
  return out;
}

/** velikosti sražení ze zadání („2 × 45°“, „sražení 2“, „chamfer 1 mm“, „Fase 0,5“) */
export function briefChamfers(texts: readonly string[]): number[] {
  const out: number[] = [];
  for (const t of texts)
    for (const raw of sentences(t)) {
      const s = fold(raw);
      if (!CHA_W.test(s)) continue;
      const ms = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?[×x*]\s*45\s*°/gu)];
      const vs = ms.length ? ms.map((m) => num(m[1])) : [...s.matchAll(/(?:srazen\w*|srazit|zkosen\w*|zkosit|faz\w*|chamfer\w*|bevel\w*|fase\w*|anfas\w*)\s+(?:o\s+|of\s+|von\s+|=\s*)?(\d+(?:[.,]\d+)?)(?!\s*[×x*]\s*\d{2,}(?!\s*°))/gu)].map((m) => num(m[1]));
      for (const v of vs) if (v > 0 && !out.some((x) => eq(x, v))) out.push(v);
    }
  return out;
}

/** nálezy zaoblení a sražení: zadání proti prvkům modelu */
export function edgeFindings(texts: readonly string[], doc: Pick<CadDoc, "features">): GeomFinding[] {
  const out: GeomFinding[] = [];
  const feats = doc.features.filter((f) => !f.suppressed);
  const rs = briefFilletRadii(texts);
  if (rs.length) {
    const got = feats.flatMap((f) => (f.type === "fillet" ? [f.radius, ...Object.values(f.radii ?? {})] : []));
    if (!got.length) out.push({ kind: "mismatch", text: tr("zaoblení R{0} ze zadání model nemá", rs.map(fmt).join(", R")) });
    for (const g of [...new Set(got)]) if (!rs.some((r) => eq(r, g))) out.push({ kind: "mismatch", text: tr("zaoblení: zadání R{0}, model R{1}", rs.map(fmt).join(", R"), fmt(g)) });
  }
  const cs = briefChamfers(texts);
  if (cs.length) {
    const got = feats.flatMap((f) => (f.type === "chamfer" ? [f.distance, ...(f.d2 !== undefined && f.kind === "twoDistances" ? [f.d2] : [])] : []));
    if (!got.length) out.push({ kind: "mismatch", text: tr("sražení {0} ze zadání model nemá", cs.map(fmt).join(", ")) });
    for (const g of [...new Set(got)]) if (!cs.some((c) => eq(c, g))) out.push({ kind: "mismatch", text: tr("sražení: zadání {0}, model {1}", cs.map(fmt).join(", "), fmt(g)) });
  }
  return out;
}

/* ───────────── tolerance ± ze zadání ───────────── */

export type BriefPm = { v: number; tol: number };
/** „10 ±0,1“, „10 +/- 0,1“, „Ø20 ± 0.05“ */
export function briefPmTols(texts: readonly string[]): BriefPm[] {
  const out: BriefPm[] = [];
  for (const t of texts)
    for (const m of t.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?(?:±|\+\/-|\+-)\s*(\d+(?:[.,]\d+)?)/gu)) {
      const v = num(m[1]);
      const tol = num(m[2]);
      if (!out.some((x) => eq(x.v, v) && eq(x.tol, tol))) out.push({ v, tol });
    }
  return out;
}

/** tolerance ± ze zadání proti kótě téže hodnoty na výkrese */
export function pmFindings(texts: readonly string[], doc: Pick<CadDoc, "drawings" | "functional" | "features">, rows: readonly DimRow[]): GeomFinding[] {
  const pms = briefPmTols(texts);
  if (!pms.length) return [];
  const out: GeomFinding[] = [];
  const sheets = doc.drawings ?? [];
  const byId = new Map(rows.map((r) => [`${r.sheet}|${r.annId}`, r]));
  for (const p of pms) {
    if (!sheets.length) {
      if (modelTols(doc).some((x) => eq(x.d, p.v) && x.tol.replace(",", ".") === `±${p.tol}`)) continue;
      out.push({ kind: "added", text: tr("tolerance {0} ±{1} ze zadání – výkres není, tolerance se nedá ověřit", fmt(p.v), fmt(p.tol)) });
      continue;
    }
    const got: string[] = [];
    let seen = 0;
    for (const s of sheets)
      for (const a of s.annotations ?? []) {
        if (a.type !== "dim") continue;
        const row = byId.get(`${s.id}|${a.id}`);
        if (row?.value === undefined || !eq(row.value, p.v)) continue;
        seen++;
        const t = dimTolOf(a)?.tol;
        if (!t) continue;
        if (t.kind === "sym") got.push(`±${fmt(t.v)}`);
        else if (t.kind === "dev") got.push(`+${fmt(t.upper)}/${fmt(t.lower)}`);
        else if (t.kind === "fit") got.push(t.code);
        else got.push(`${fmt(t.min)}…${fmt(t.max)}`);
      }
    const want = `±${fmt(p.tol)}`;
    if (got.includes(want)) continue;
    if (got.length) out.push({ kind: "mismatch", text: tr("tolerance {0}: zadání ±{1}, výkres {2}", fmt(p.v), fmt(p.tol), [...new Set(got)].join(", ")) });
    else out.push({ kind: "added", text: seen ? tr("tolerance {0} ±{1} ze zadání na výkrese chybí – výkres tolerance aN ±{1}", fmt(p.v), fmt(p.tol)) : tr("tolerance {0} ±{1} ze zadání – na výkrese není kóta {0}", fmt(p.v), fmt(p.tol)) });
  }
  return out;
}

/** nálezy zaoblení, sražení a tolerance ± (volá w25a21f/brief-extra.ts) */
export function featFindings(texts: readonly string[], doc: Pick<CadDoc, "features" | "drawings" | "functional">, rows: readonly DimRow[]): GeomFinding[] {
  return [...edgeFindings(texts, doc), ...pmFindings(texts, doc, rows)];
}
