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
 * Rozměr je ze základu, když je roven číslu základu b, b/2, 2b, b1 ± b2 nebo |b1 − b2|/2 (odvozené rozměry: výška náboje
 * 32 − 12, poloha díry na roztečné kružnici Ø90 → 45, R60 z Ø120, odsazení (120 − 90)/2). Úhel 90° / 180° a 360°/n (n z počtu kusů) je vždy
 * odvozený. Nula se nepočítá (poloha v počátku). Kóta se zapsaným zdrojem (`kóta aN odvozeno / zadal uživatel / odhad /
 * doplní zákazník / změna`) se nepočítá – je zdůvodněná.
 *
 * Výsledek (pravidlo A21):
 *  - se zdrojem (předloha): rozměr bez předlohy i bez zadání = „rozměr bez zdroje“ → K POTVRZENÍ (kóta listu bez předlohy
 *    zůstává NEZDŮVODNĚNÁ → BLOKOVÁNO jako dosud, plán 4d.2 – přísnější z obou; zadání ji ale zdůvodní);
 *  - bez zdroje (volné modelování z věty): rozměr, který není v zadání = „doplněno agentem“ → K POTVRZENÍ; zadání
 *    „rozměry dle uvážení“ (EN „dimensions at your discretion“, DE „Maße nach Ermessen“) je dovolí – jen se vypíšou;
 *  - zakázka bez zadání i bez předlohy: MNCAD nemá s čím porovnat → K POTVRZENÍ „zadání nezapsáno“.
 * Bez zakázky (člověk v GUI) se nic nekontroluje – deník není.
 *
 * Čisté funkce bez jádra; volá je `engine/ops/handover.ts` (předat) a `zadání`.
 */
import { tr } from "../i18n";

export type BriefCmd = { op: "brief"; text: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEADS = new Set(["zadání", "zadani", "brief", "vorgabe"].map(fold));

/** `zadání "text"` → příkaz; jiná hlava → null; bez textu v uvozovkách = chyba s ukázkou */
export function parseBriefLine(line: string): BriefCmd | null {
  const t = line.trim();
  const head = t.split(/\s+/)[0] ?? "";
  if (!HEADS.has(fold(head))) return null;
  const m = /^\S+\s+(?:"([^"]*)"|„([^“”]*)[“”])\s*$/.exec(t);
  const text = (m?.[1] ?? m?.[2] ?? "").trim();
  if (!m || !text) throw new Error(tr('zadání: text zadání patří do uvozovek, doslova jak ho napsal uživatel – zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"'));
  return { op: "brief", text };
}

/** text zadání z řádku deníku (null = řádek není zadání) */
export function briefOfLine(line: string): string | null {
  try {
    return parseBriefLine(line)?.text ?? null;
  } catch {
    return null;
  }
}

/** čísla textu (desetinná čárka i tečka; „11 523“ jsou dvě čísla – materiál ani norma nevadí, jen rozšíří základ) */
export function numbersOf(text: string): number[] {
  const out: number[] = [];
  // označení normy a materiálu nejsou rozměry (ISO 2768-mK, ČSN 11 523, EN 10025, materiál: ocel 11 523)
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

const near = (a: number, b: number) => Math.abs(a - b) <= 0.005 + 1e-4 * Math.max(1, Math.abs(b));

/** množina hodnot odvoditelných ze základu (b, b/2, 2b, b1 ± b2, |b1 − b2|/2, úhly 90 / 180 / 360/n pro n ≤ 64) */
export function derivedSet(base: readonly number[]): number[] {
  const b = [...new Set(base.filter((x) => x > 0).map((x) => Math.round(x * 1e6) / 1e6))];
  const out = new Set<number>([90, 180, 360]);
  for (const x of b) {
    out.add(x);
    out.add(x / 2);
    out.add(x * 2);
    if (Number.isInteger(x) && x >= 2 && x <= 64) out.add(360 / x); // rozteč pole n kusů
  }
  for (let i = 0; i < b.length; i++)
    for (let j = i + 1; j < b.length; j++) {
      out.add(b[i] + b[j]);
      if (b[i] !== b[j]) {
        out.add(Math.abs(b[i] - b[j]));
        out.add(Math.abs(b[i] - b[j]) / 2); // odsazení od kraje: (délka − rozteč) / 2
      }
    }
  return [...out];
}

export const inBase = (v: number, set: readonly number[]): boolean => Math.abs(v) < 1e-9 || set.some((x) => near(Math.abs(v), x));

/** hlavy řádků deníku, které nejsou geometrií (výkres, předání, materiál, zakázka…) – jejich čísla se nepočítají */
const MODEL_KINDS = new Set(["feature", "features", "entities", "edit", "select", "surf"]);

/** rozměry, které agent napsal do geometrických příkazů deníku: řádek → čísla mimo uvozovky */
export async function journalDims(lines: readonly string[]): Promise<{ line: string; values: number[] }[]> {
  const { parseAgentText } = await import("../agent");
  const out: { line: string; values: number[] }[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || briefOfLine(line) !== null) continue;
    let kinds: string[];
    try {
      kinds = parseAgentText(line).ops.map((o) => o.k);
    } catch {
      continue;
    }
    if (!kinds.some((k) => MODEL_KINDS.has(k))) continue;
    // názvy v uvozovkách a odkazy F3 / E2 / P5 nejsou rozměry
    // počty kusů pole (pole 4 …, pole kruhové 6 …, 2 rozteč 50) jsou počty, ne rozměry
    const plain = line
      .replace(/"[^"]*"|„[^“”]*[“”]/g, " ")
      .replace(/^(\s*(?:pole|pattern|muster)(?:\s+[\p{L}]+)?\s+)\d+/iu, "$1 ")
      .replace(/(?<![\d.,])\d+(?=\s+(?:rozte|pitch|abstand))/giu, " ");
    const values = numbersOf(plain).filter((v) => v > 0);
    if (values.length) out.push({ line, values });
  }
  return out;
}

export type BriefFinding = { where: "model" | "drawing"; label: string; value: number };
export type BriefVerdict = {
  /** zakázka má zadání */
  brief: boolean;
  /** dokument má předlohu (soupis kót) */
  source: boolean;
  /** zadání dovoluje rozměry dle uvážení */
  discretion: boolean;
  /** rozměry bez zdroje / doplněné agentem (bez opakování téže hodnoty) */
  added: BriefFinding[];
  /** počet do K POTVRZENÍ (0 při „dle uvážení“; bez zadání i předlohy aspoň 1) */
  pending: number;
  /** otevřené body předání – začínají „K POTVRZENÍ“, takže stav nikdy není HOTOVO, ale ani BLOKOVÁNO */
  open: string[];
};

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

/**
 * Verdikt A21 pro `předat`: `briefs` texty zadání z deníku, `sourceNums` čísla kót předlohy, `model` rozměry z deníku,
 * `drawing` kóty listu bez zapsaného zdroje a bez předlohy (label + hodnota).
 */
export function briefVerdict(i: { briefs: readonly string[]; sourceNums: readonly number[]; /** hodnoty zapsaných zdrojů kót (odvozeno, změna…) */ extra?: readonly number[]; model: readonly { line: string; values: number[] }[]; drawing: readonly { label: string; value: number }[] }): BriefVerdict {
  const brief = i.briefs.length > 0;
  const source = i.sourceNums.length > 0;
  const discretion = briefAllowsDiscretion(i.briefs);
  const set = derivedSet([...i.briefs.flatMap(numbersOf), ...i.sourceNums, ...(i.extra ?? [])]);
  const added: BriefFinding[] = [];
  const seen = new Set<string>();
  const push = (f: BriefFinding) => {
    const k = `${f.where}|${fmt(f.value)}`;
    if (seen.has(k)) return;
    seen.add(k);
    added.push(f);
  };
  for (const m of i.model) for (const v of m.values) if (!inBase(v, set)) push({ where: "model", label: fmt(v), value: v });
  for (const d of i.drawing) if (!inBase(d.value, set)) push({ where: "drawing", label: d.label, value: d.value });
  const open: string[] = [];
  const list = (xs: BriefFinding[]) => xs.slice(0, 12).map((x) => (x.where === "drawing" ? x.label : tr("{0} (model)", x.label))).join(", ") + (xs.length > 12 ? tr(" a další {0}", xs.length - 12) : "");
  if (!brief && !source) {
    open.push(tr('K POTVRZENÍ (A21): zadání nezapsáno – MNCAD nemá s čím porovnat rozměry; zapiš zadání uživatele doslova: zadání "…" a předat znovu'));
    return { brief, source, discretion, added, pending: Math.max(1, added.length), open };
  }
  if (added.length && !discretion) {
    open.push(source
      ? tr("K POTVRZENÍ (A21): rozměr bez zdroje (není v předloze ani v zadání): {0} – zeptej se uživatele (R23) nebo oprav model podle předlohy", list(added))
      : tr("K POTVRZENÍ (A21): doplněno agentem (není v zadání): {0} – zeptej se uživatele (R23), nebo ho zapiš do zadání, když ho uživatel zadal", list(added)));
  }
  return { brief, source, discretion, added, pending: discretion ? 0 : added.length, open };
}

/** řádky protokolu předání (výčet „doplněno agentem“ i při „dle uvážení“ – jen informace) */
export function briefLines(v: BriefVerdict): string[] {
  if (!v.brief && !v.source) return [tr("Zadání: nezapsáno – rozměry nelze porovnat (A21)")];
  const head = v.source ? tr("Rozměry proti předloze a zadání: bez zdroje {0}", v.added.length) : tr("Rozměry proti zadání: doplněno agentem {0}{1}", v.added.length, v.discretion ? tr(" (zadání: rozměry dle uvážení)") : "");
  return [head, ...v.added.slice(0, 20).map((x) => `  ${x.where === "drawing" ? tr("výkres") : tr("model")}: ${x.label}`)];
}
