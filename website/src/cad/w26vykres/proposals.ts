/**
 * Vlna 26 (V26-05, V26-06): co na výkres navrhl MNCAD, a ne zadání.
 *
 * Drsnost funkčních ploch se navrhuje podle předepsané tolerance (IT) – na list se píše s otazníkem („Ra 1,6?“) a výstup je
 * K POTVRZENÍ (R23), dokud ji člověk nepotvrdí (`výkres drsnost potvrdit`, tlačítko „Potvrdit návrhy“) nebo nepřepíše.
 * Otazník v textu značky je jediný nositel stavu: přenese ho skript, soubor dokumentu i výstup.
 */
import { dimTolDeviations, dimTolOf, type DimTol } from "../dim-tol";
import { fitOfSuffix, itValue } from "../drawing-fits";
import { cadLocale, tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc } from "../types";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
type Rough = Extract<DrawingAnnotation, { type: "roughness" }>;
export const isProposal = (a: DrawingAnnotation): a is Rough => a.type === "roughness" && a.ra.trimEnd().endsWith("?");

/** navržené Ra [µm] podle stupně přesnosti; null = stačí obecná drsnost */
export function raForGrade(it: number, hole: boolean): number | null {
  if (it <= 5) return 0.4;
  if (it === 6) return 0.8;
  if (it === 7) return hole ? 1.6 : 0.8;
  if (it === 8) return 1.6;
  return null;
}

/** navržené Ra pro toleranci kóty Ø (H7, h6, ±0,01, +0,012/+0,004) */
export function raForTol(t: DimTol, nominal: number): number | null {
  if (t.kind === "fit") {
    const m = /^([A-Za-z]{1,2})(\d{1,2})/.exec(t.code);
    return m ? raForGrade(Number(m[2]), m[1] === m[1].toUpperCase()) : null;
  }
  const d = dimTolDeviations(t, nominal);
  if (!d) return null;
  const w = d.upper - d.lower;
  // číselná tolerance: nejbližší hrubší stupeň IT téže šířky pole
  for (let it = 5; it <= 8; it++) {
    const v = itValue(nominal, it);
    if (v && w <= v / 1000 + 1e-9) return raForGrade(it, true);
  }
  return null;
}
export const raText = (ra: number): string => `Ra ${ra.toLocaleString(cadLocale())}?`;

/** tolerance kóty Ø nebo popisu díry („2× Ø10 H7 skrz“) a jmenovitý průměr */
export function toleratedDia(a: DrawingAnnotation, value: number | undefined): { tol: DimTol; d: number } | null {
  if (a.type === "dim") {
    if (a.kind !== "diameter" && !/Ø/.test(a.prefix ?? "")) return null;
    const t = dimTolOf(a);
    return t && value ? { tol: t.tol, d: value } : null;
  }
  if (a.type !== "callout") return null;
  // tolerance z příkazu / tlačítka Tol. stojí u popisu zvlášť (`tol`), v řádku „Ø10 skrz“ není
  const own = /Ø\s*(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "");
  const fit = own ? fitOfSuffix(a.tol) : null;
  if (own && fit) return { tol: { kind: "fit", code: fit }, d: Number(own[1].replace(",", ".")) };
  for (const l of a.lines) {
    const m = /Ø\s*(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,2}\d{1,2})(?!\d)/.exec(l);
    const code = m ? fitOfSuffix(m[2]) : null;
    if (m && code) return { tol: { kind: "fit", code }, d: Number(m[1].replace(",", ".")) };
  }
  return null;
}

/** navržené značky listu bez otazníku (potvrzeno) */
export const confirmProposals = (anns: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; n: number } => {
  let n = 0;
  const out = anns.map((a) => (isProposal(a) ? (n++, { ...a, ra: a.ra.replace(/\s*\?\s*$/, "") }) : a));
  return { anns: out, n };
};

/** list založil / upravil `výkres auto` – prázdné povinné buňky razítka se tisknou jako „?“ */
export const asksTitle = (s: Pick<DrawingDoc, "options">): boolean => ((o) => o?.isoNote === true && o.askTitle !== false)(s.options as { isoNote?: boolean; askTitle?: boolean } | undefined);
export const ASK_KEYS = ["number", "author", "material"] as const;
const ASK: Record<(typeof ASK_KEYS)[number], () => string> = { number: () => tr("číslo výkresu"), author: () => tr("kreslil"), material: () => tr("materiál") };

/** otevřené body listů: navržená drsnost a nevyplněné razítko listu z `výkres auto` (R23 – K POTVRZENÍ) */
export function proposalPoints(doc: CadDoc): string[] {
  const out: string[] = [];
  const list = doc.drawings ?? [];
  for (const s of list) {
    const at = list.length > 1 ? tr("List „{0}“", s.name) + ": " : "";
    const p = s.annotations.filter(isProposal);
    if (p.length) out.push(tr("{0}K POTVRZENÍ (návrh MNCADu): drsnost {1} – návrh podle tolerance nebo označené plochy, zadání ji neuvádí; potvrďte výkres drsnost potvrdit, nebo přepište výkres upravit aN hodnota=\"Ra …\"", at, p.map((a) => a.ra).join(", ")));
    if (!asksTitle(s)) continue;
    const m = s.meta as Record<string, unknown> | undefined;
    const has = (v: unknown) => typeof v === "string" && v.trim() !== "";
    const miss = ASK_KEYS.filter((k) => !has(m?.[k]) && !has(k === "material" ? doc.material : (doc.props as Record<string, unknown> | undefined)?.[k]));
    if (miss.length) out.push(tr("{0}K POTVRZENÍ (návrh MNCADu): razítko – chybí {1} (na listu „?“); doplňte výkres razítko číslo=\"…\" kreslil=\"…\" materiál=\"…\"", at, miss.map((k) => ASK[k]()).join(", ")));
  }
  return out;
}
/** bod je návrh k potvrzení (ne chyba) – drawing-confirm.ts */
export const isProposalPoint = (t: string): boolean => /(?:^|: )(?:K POTVRZENÍ \(návrh|TO CONFIRM \(proposal|ZU BESTÄTIGEN \(Vorschlag)/u.test(t);
export const isConfirmWord = (w: string | undefined): boolean => ["potvrdit", "potvrd", "confirm", "bestatigen", "bestaetigen"].includes(fold(w ?? ""));
