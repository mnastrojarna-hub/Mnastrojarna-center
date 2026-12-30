/**
 * Vlna 25 kolo 4 (A21, R23 / R24): rozměr, který nikdo nezadal, nesmí projít jako HOTOVO.
 *
 * `zadání "věta uživatele"` (EN `brief "…"`, DE `vorgabe "…"`) zapíše zadání uživatele DOSLOVA do deníku zakázky – víc řádků
 * se sčítá. `předat` pak každý rozměr porovná se ZÁKLADEM – rozměry výrobního listu (hodnoty kót; list je úplný podle R8,
 * kóty jsou změřené z modelu), a když výrobní list není, rozměry modelu (čísla geometrických příkazů deníku: válec, díra,
 * vysunout, upravit, proměnná…):
 *
 *   základ = čísla zadání ∪ čísla kót soupisu předlohy (překreslit / vymodelovat podle).
 *
 * Vlna 25 kolo 5 (A21, ověření ver4 je vyvrátilo):
 *  - čísla zadání se čtou PODLE ROLE (`w25a21/brief-facts.ts`): průměr, poloměr, délka, poloha, počet kusů, úhel, závit;
 *    „(120,12)“ jsou dvě souřadnice, ne 120,12; počet kusů („4× Ø10“) není rozměr; norma, materiál, Ra nejsou čísla zadání;
 *  - odvozený rozměr jen z geometrického vztahu rolí (`w25a21/brief-derive.ts`): Ø ↔ r, délka ± délka, poloha od protější
 *    hrany, stěna (d1 − d2)/2, 360°/n – ne poloha − průměr (12 = 20 − 8 už neprojde);
 *  - `kóta aN odvozeno "výraz"` se OVĚŘÍ: výraz z čísel zadání, který dá hodnotu kóty a je geometrickým vztahem, jinak
 *    K POTVRZENÍ s důvodem;
 *  - geometrie modelu se měří jádrem (`w25a21/brief-model.ts`, `brief-geom.ts`): výslovně zadaný rozměr (obálka, celková
 *    výška, Ø, poloha / roztečná kružnice / úhel / hloubka / počet děr), který má model jinak = NESHODA → BLOKOVÁNO;
 *    prvek, který zadání nezná (díra, kapsa, zaoblení, sražení, skořepina, závit), = doplněno agentem → K POTVRZENÍ bez
 *    ohledu na hodnoty; řádky děr deníku se proto číselně nečtou;
 *  - kóty výrobního listu se čtou jen, když deník nemá rozměry modelu (kóta změřená z modelu má zdroj modelu).
 *
 * Čisté funkce (měření jádrem je v `brief-op.ts`); volá je `engine/ops/handover.ts` (předat) a `zadání`.
 */
import { tr } from "../i18n";
import { briefFacts, briefNumbers } from "../w25a21/brief-facts";
import { briefDerived } from "../w28agenti/brief-derived";
import { inSet, roleSet } from "../w25a21/brief-derive";
import { parseAmendLine } from "../w25a21j/brief-amend";
import type { GeomFinding } from "../w25a21/brief-geom";
import { noteBug } from "../w28hlaseni/quiet";

export type BriefCmd = { op: "brief"; text: string; /** kolo 13 (a21j): `zadání doplnit "…"` – doplněk zadání (w25a21j/brief-amend.ts) */ amend?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEADS = new Set(["zadání", "zadani", "brief", "vorgabe"].map(fold));

/** `zadání "text"` → příkaz; jiná hlava → null; bez textu v uvozovkách = chyba s ukázkou */
export function parseBriefLine(line: string): BriefCmd | null {
  const t = line.trim();
  const head = t.split(/\s+/)[0] ?? "";
  if (!HEADS.has(fold(head))) return null;
  const am = parseAmendLine(t); // kolo 13 (a21j): doplněk zadání (pokyn zákazníka) – jen přidává
  if (am) return am;
  const m = /^\S+\s+(?:"([^"]*)"|„([^“”]*)[“”])\s*$/.exec(t);
  const text = (m?.[1] ?? m?.[2] ?? "").trim();
  if (!m || !text) throw new Error(tr('zadání: text zadání patří do uvozovek, doslova jak ho napsal uživatel – zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"'));
  return { op: "brief", text };
}

/** text zadání z řádku deníku (null = řádek není zadání) */
export function briefOfLine(line: string): string | null {
  try {
    return parseBriefLine(line)?.text ?? null;
  } catch (bug0) {
    noteBug(bug0, "brief-check.briefOfLine");
    return null;
  }
}

/**
 * čísla ZADÁNÍ (kolo 5, bod 4: souřadnice „(120,12)“ = dva body, „20; 20“ poloha, desetinná čárka v cs, rozsahy, ×, Ø, M, H7 –
 * w25a21/brief-facts.ts); počty kusů („4×“, „16 otvorů“) nejsou rozměry
 */
export const numbersOf = (text: string): number[] => briefNumbers(text);

/** čísla ŘÁDKU DENÍKU (syntaxe příkazů: mezera odděluje, čárka i tečka je desetinná; materiál ani norma nejsou rozměry) */
export function lineNumbers(text: string): number[] {
  const out: number[] = [];
  text = text.replace(/\b(?:ISO|ČSN|CSN|DIN|EN|W\.?\s?Nr\.?)\s*\d[\d\s.-]*/giu, " ").replace(/(?:materiál|material|werkstoff|ocel|steel|stahl)\b[^.;\n]*/giu, " ");
  const re = /(?<![\p{L}\d])-?\d+(?:[.,]\d+)?/gu;
  // Ø120, ⌀8, M8, R10 – značka před číslem je součást rozměru (odkazy F3 / P5 / a4 zůstanou mimo)
  const plain = text.replace(/[Ø⌀]|(?<!\p{L})[MR](?=\d)/gu, " ");
  for (const m of plain.matchAll(re)) {
    const v = Math.abs(Number(m[0].replace(",", ".")));
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

const DISCRETION = [/rozmery (dle|podle|na) (vlastniho )?uvazeni/, /rozmery volne/, /dimensions? (are )?(at|to) (your |the agent'?s )?discretion/, /free dimensions/, /masse nach (eigenem )?ermessen/, /abmessungen nach (eigenem )?ermessen/];
/** zadání dovoluje rozměry dle uvážení agenta */
export const briefAllowsDiscretion = (texts: readonly string[]): boolean => texts.some((t) => DISCRETION.some((re) => re.test(fold(t))));

/** hodnoty odvoditelné ze zadání podle ROLÍ čísel (kolo 5, bod 2 – w25a21/brief-derive.ts) + čísla předlohy / zapsané zdroje */
export const derivedFrom = (briefs: readonly string[], extra: readonly number[] = []): number[] => [...roleSet(briefFacts(briefs).toks, extra), ...briefDerived(briefs)];
export const inBase = inSet;

/** hlavy řádků deníku, které nejsou geometrií (výkres, předání, materiál, zakázka…) – jejich čísla se nepočítají */
const MODEL_KINDS = new Set(["feature", "features", "entities", "edit", "select", "surf"]);

/** rozměry, které agent napsal do geometrických příkazů deníku: řádek → čísla mimo uvozovky */
export async function journalDims(lines: readonly string[], o: { /** díry kontroluje měření (zadání je) – řádky děr se nečtou */ skipHoles?: boolean } = {}): Promise<{ line: string; values: number[] }[]> {
  const { parseAgentText } = await import("../agent");
  const out: { line: string; values: number[] }[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || briefOfLine(line) !== null) continue;
    let ops: ReturnType<typeof parseAgentText>["ops"];
    try {
      ops = parseAgentText(line).ops;
    } catch (bug0) {
      noteBug(bug0, "brief-check.journalDims");
      continue;
    }
    if (!ops.some((op) => MODEL_KINDS.has(op.k))) continue;
    const holeOnly = (op: (typeof ops)[number]) => (op.k === "feature" && op.feature.type === "hole") || (op.k === "features" && op.features.every((f) => f.type === "hole"));
    if (o.skipHoles && ops.every(holeOnly)) continue;
    // názvy v uvozovkách a odkazy F3 / E2 / P5 nejsou rozměry
    // počty kusů pole (pole 4 …, pole kruhové 6 …, 2 rozteč 50) jsou počty, ne rozměry
    const plain = line
      .replace(/"[^"]*"|„[^“”]*[“”]/g, " ")
      // směrové vektory (normála 1 0 0, osax 0 1 0, směr 0 0 1) nejsou rozměry
      .replace(/\b(?:normála|normala|normal|osax|xaxis|xachse|směr|smer|dir|direction|richtung)\s+-?[\d.,]+\s+-?[\d.,]+\s+-?[\d.,]+/giu, " ")
      .replace(/^(\s*(?:pole|pattern|muster)(?:\s+[\p{L}]+)?\s+)\d+/iu, "$1 ")
      // integrace kola 5: „kruhové pole 6 …“, `upravit "Pole 1" count=8` – počet kusů pole není rozměr
      .replace(/^(\s*[\p{L}]+\s+(?:pole|pattern|muster)\s+)\d+/iu, "$1 ")
      .replace(/\b(?:count|počet|pocet|anzahl)\s*=\s*\d+/giu, " ")
      .replace(/(?<![\d.,])\d+(?=\s+(?:rozte|pitch|abstand))/giu, " ");
    const values = lineNumbers(plain).filter((v) => v > 0);
    if (values.length) out.push({ line, values });
  }
  return out;
}

export type BriefFinding = { where: "model" | "drawing" | "geom" | "deriv"; label: string; value: number };
export type BriefVerdict = {
  /** zakázka má zadání */
  brief: boolean;
  /** dokument má předlohu (soupis kót) */
  source: boolean;
  /** zadání dovoluje rozměry dle uvážení */
  discretion: boolean;
  /** rozměry / prvky bez zdroje, doplněné agentem (bez opakování téže hodnoty) */
  added: BriefFinding[];
  /** kolo 5 (bod 1): výslovně zadaný rozměr má model jinak – NESHODA, předání BLOKOVÁNO */
  mismatch: string[];
  /** počet do K POTVRZENÍ (0 při „dle uvážení“; bez zadání i předlohy aspoň 1) */
  pending: number;
  /** otevřené body předání – „K POTVRZENÍ (A21)…“ (nikdy HOTOVO) a „NESHODA (A21)…“ (BLOKOVÁNO) */
  open: string[];
  /** kolo 7 (a21d, N2): převod jednotek zadání na mm (cm, palce) – vypíše se v protokolu */
  units?: string;
  /** kolo 18 (pravda): otázky pro uživatele k hodnotám bez zdroje (w25pravda18/value-source.ts) */
  asks?: string[];
};

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

/**
 * Verdikt A21 pro `předat`: `briefs` texty zadání z deníku, `sourceNums` čísla kót předlohy, `extra` hodnoty zapsaných a
 * ověřených zdrojů kót (zadal uživatel, změna, odhad, ověřené odvození), `model` rozměry z deníku, `drawing` kóty listu (čtou se
 * jen, když deník rozměry modelu nemá – jinak jsou kóty listu změřené z modelu a mají jeho zdroj), `geom` nálezy geometrie
 * (w25a21/brief-geom.ts), `deriv` neověřená odvození kót.
 */
export function briefVerdict(i: { briefs: readonly string[]; sourceNums: readonly number[]; extra?: readonly number[]; model: readonly { line: string; values: number[] }[]; drawing: readonly { label: string; value: number }[]; geom?: readonly GeomFinding[]; deriv?: readonly { label: string; value: number; why: string }[] }): BriefVerdict {
  const brief = i.briefs.length > 0;
  const source = i.sourceNums.length > 0;
  const discretion = briefAllowsDiscretion(i.briefs);
  const set = derivedFrom(i.briefs, [...i.sourceNums, ...(i.extra ?? [])]);
  const added: BriefFinding[] = [];
  const seen = new Set<string>();
  const push = (f: BriefFinding) => {
    const k = f.where === "geom" || f.where === "deriv" ? `${f.where}|${f.label}` : `${f.where}|${fmt(f.value)}`;
    if (seen.has(k)) return;
    seen.add(k);
    added.push(f);
  };
  for (const g of i.geom ?? []) if (g.kind === "added") push({ where: "geom", label: g.text, value: 0 });
  for (const d of i.deriv ?? []) push({ where: "deriv", label: tr("{0}: odvození neodpovídá zadání – {1}", d.label, d.why), value: d.value });
  for (const m of i.model) for (const v of m.values) if (!inBase(v, set)) push({ where: "model", label: fmt(v), value: v });
  if (!i.model.length) for (const d of i.drawing) if (!inBase(d.value, set)) push({ where: "drawing", label: d.label, value: d.value });
  const mismatch = [...new Set((i.geom ?? []).filter((g) => g.kind === "mismatch").map((g) => g.text))];
  const open: string[] = [];
  const units = brief ? briefFacts(i.briefs).units : undefined;
  const list = (xs: BriefFinding[]) => xs.slice(0, 12).map((x) => (x.where === "model" ? tr("{0} (model)", x.label) : x.label)).join(", ") + (xs.length > 12 ? tr(" a další {0}", xs.length - 12) : "");
  if (!brief && !source) {
    open.push(tr('K POTVRZENÍ (A21): zadání nezapsáno – MCAD nemá s čím porovnat rozměry; zapiš zadání uživatele doslova: zadání "…" a předat znovu'));
    return { brief, source, discretion, added, mismatch, pending: Math.max(1, added.length), open };
  }
  if (mismatch.length) open.push(tr("NESHODA (A21): výslovně zadaný rozměr má model jinak: {0} – oprav model podle zadání (upravit prvek ve stromu), nebo zapiš záměrnou změnu (kóta aN změna \"…\")", mismatch.slice(0, 8).join("; ") + (mismatch.length > 8 ? tr(" a další {0}", mismatch.length - 8) : "")));
  if (added.length && !discretion) {
    open.push(source
      ? tr("K POTVRZENÍ (A21): rozměr bez zdroje (není v předloze ani v zadání): {0} – zeptej se uživatele (R23) nebo oprav model podle předlohy", list(added))
      : tr("K POTVRZENÍ (A21): doplněno agentem (není v zadání): {0} – zeptej se uživatele (R23), nebo ho zapiš do zadání, když ho uživatel zadal", list(added)));
  }
  return { brief, source, discretion, added, mismatch, pending: discretion ? 0 : added.length, open, ...(units ? { units } : {}) };
}

/** řádky protokolu předání (výčet „doplněno agentem“ i při „dle uvážení“ – jen informace) */
export function briefLines(v: BriefVerdict): string[] {
  if (!v.brief && !v.source) return [tr("Zadání: nezapsáno – rozměry nelze porovnat (A21)")];
  const head = v.source ? tr("Rozměry proti předloze a zadání: bez zdroje {0}", v.added.length) : tr("Rozměry proti zadání: doplněno agentem {0}{1}", v.added.length, v.discretion ? tr(" (zadání: rozměry dle uvážení)") : "");
  const where = (x: BriefFinding) => (x.where === "drawing" ? tr("výkres") : x.where === "model" ? tr("model") : x.where === "deriv" ? tr("kóta") : tr("prvek"));
  return [
    head,
    ...(v.units ? [tr("  zadání: jednotky převedeny na mm – {0}", v.units)] : []),
    ...v.added.slice(0, 20).map((x) => `  ${where(x)}: ${x.label}`),
    ...(v.mismatch.length ? [tr("Rozměry proti zadání: NESHODA {0}", v.mismatch.length), ...v.mismatch.slice(0, 20).map((x) => `  ${tr("NESHODA")}: ${x}`)] : []),
  ];
}
