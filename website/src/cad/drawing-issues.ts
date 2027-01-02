/**
 * Strukturovaná hlášení výkresu (vlna 15, B5/B6): co výkresové prostředí ukazuje jako odznak („Rovina řezu neprotíná
 * těleso“, „Pohledy se v měřítku 1:2 nevejdou na list A2“), vrací jádro výkresu i jako záznam s kódem, úrovní a daty –
 * výsledek příkazů výkresu (`applyDrawingCmd(...).issues`) a stav výkresu (`drawingStatus(...).issues`) je předají dál
 * (protokol: ✗ / ⚠ s kódem z registru cad/engine/codes.ts).
 *
 * Kódy jsou z registru protokolu: `drawing.section-miss`, `drawing.warning`, `drawing.overlap`, `drawing.tolerance-missing`;
 * jemnější druh nese `kind`. Úroveň řezu mimo těleso je ✗ (error) – řez na listu chybí.
 *
 * Engine (cad/engine/ops/drawing-cmd.ts, drawing-track.ts) podle druhu rozhodne, kdy hlášení zapíše do protokolu: hlášení
 * z výpočtu listu po příkazu (`computed`) a mezistavy bloku příkazů výkresu (překryv / přesah rámečku poznámky, vynechané
 * Chytré kóty) až na konci bloku / běhu (kap. 5.3 – pozdější `výkres …` je může opravit); `výkres stav`, export, starší zápis
 * řezu a kontrola tolerancí hned na řádku příkazu.
 */
import type { DrawingResult } from "./drawing";
import { tr } from "./i18n";
import type { DrawingAnnotation } from "./types";

export type DrawingIssueKind =
  /** výkres podle předlohy bez platného úplného protokolu 1 : 1 (vlna 24, R12 – cad/reference/gate.ts) */
  | "ref-unverified"
  /** rovina řezu A–A neprotíná těleso (řez na listu chybí) */
  | "section-miss"
  /** odsazení řezu ve starším zápisu (souřadnice na ose) – vyloženo postaru a uloženo v dnešní konvenci (`data`: typed, offset, coord) */
  | "section-legacy"
  /** pohledy se v zadaném měřítku nevejdou na zadaný list (`data`: scale, sheet) */
  | "sheet-fit"
  /** pohled / řez / model se na list nevešel (`data`: view) */
  | "view-lost"
  /** tabulka děr (dlouhá, na plném listu) překrývá pohledy (`data`: rows, views) */
  | "hole-table-overlap"
  | "hole-table-rows"
  | "tech-table-overlap"
  /** tabulka ohýbané trubky zakrývá pohled (TR28-08) */
  | "tube-table-overlap"
  /** QR kód odkazu se na list nevešel (vlna 25 a15b – cad/drawing-qr.ts) */
  | "qr"
  /** tabulka R23 „Kóty k potvrzení zákazníkem“ je posunutá mimo rám / přes jiný prvek (vlna 25 kolo 10 – w25msg2/legend-table.ts) */
  | "legend-table"
  /** tabulka ozubení překrývá pohledy (`data`: tables, views) – drawing-geartable.ts */
  | "gear-table-overlap"
  /** Chytré kóty: co se nepodařilo umístit nebo okótovat */
  | "dims-skipped"
  /** kontrola tolerancí: funkční / předlohou tolerovaný rozměr bez tolerance */
  | "tolerance-missing"
  /** nová / upravená poznámka listu se překrývá s jiným textem (`ann`) – engine ji ověří znovu na konci bloku */
  | "overlap"
  /** nová / upravená poznámka listu přesahuje rámeček listu (`ann`) – engine ji ověří znovu na konci bloku */
  | "frame"
  /**
   * kontrola překryvů celého listu (vlna 22, bod 17 – cad/drawing-overlaps.ts): balónky, odkazové čáry, texty, kóty, geometrie
   * pohledů, tabulky a rám; `data` = počty po druzích a křížení odkazových čar
   */
  | "sheet-overlap"
  /** kusovník se na list nevejde ani ve sloupcích (`data`: rows, hidden, sheet) – vlna 22, bod 17 */
  | "bom-overflow"
  /** vydaný list ze starší revize modelu / vydání se stejným písmenem po změně modelu (vlna 22, bod 20 – cad/doc-outputs.ts) */
  | "stale"
  /** kontrola kót: na listu chybí velikost / poloha prvku výsledného dílu (vlna 22, bod 18 – cad/dim-complete.ts) */
  | "dims-incomplete"
  /** přesná tolerance na rozměru, který není funkční (přetolerování; ℹ – vlna 22, bod 18) */
  | "tol-nonfunctional"
  /** ruční kóta po změně modelu neodpovídá geometrii pohledu (`data.dims`: id, stav lost/moved/noView, hodnoty – vlna 22, bod 20) */
  | "dim-detached"
  /** pravidla tolerancí R9–R11 (vlna 24 – cad/drawing-tolrules.ts): hlavička, tolerance textem, funkční prvek, uložení, závit */
  | "tol-rule"
  /** detail bez jediné kóty (vlna 24, C1 – cad/drawing-sheetcheck.ts) */
  | "detail-without-dims"
  /** průměry na soustředných kružnicích téhož pohledu (vlna 24, C4) */
  | "dia-concentric"
  /** list sestavy bez celkových rozměrů / kusovníku / pozic / výkresů vyráběných dílů (vlna 24, B08 / K1-7) */
  | "asm-incomplete"
  /** list spočítaný ze starší revize modelu – nepřepočítaný po změně modelu (`data`: from, to – vlna 24, R15) */
  | "outdated"
  /** ostatní varování jádra výkresu (text jako odznak) */
  | "other";

export type DrawingIssue = {
  level: "error" | "warn" | "note";
  /** kód z registru protokolu (cad/engine/codes.ts) */
  code: "drawing.score" | "drawing.section-miss" | "drawing.warning" | "drawing.overlap" | "drawing.bom-overflow" | "drawing.tolerance-missing" | "drawing.stale" | "drawing.tolerances-older" | "drawing.dims-incomplete" | "drawing.tol-nonfunctional" | "drawing.dim-detached" | "drawing.pmi-lost" | "drawing.pmi-unplaced" | "drawing.notes-limit" | "drawing.note-style" | "drawing.note-title-data" | "drawing.notes-sheet" | "drawing.leaders-limit" | "drawing.note-not-model" | "drawing.pmi-range" | "drawing.sheet-empty" | "drawing.sheet-duplicate" | "drawing.note-to-title" | "drawing.note-replaced" | "drawing.title-conflict" | "drawing.notes-loaded" | "drawing.title-tolerances-missing" | "drawing.dim-tol-unstructured" | "drawing.dim-untoleranced-functional" | "drawing.fit-nonstandard" | "drawing.thread-class-missing" | "drawing.detail-without-dims" | "drawing.dia-concentric" | "drawing.asm-incomplete" | "drawing.gear-table-missing" | "drawing.overview" | "drawing.ref-unverified" | "drawing.dim-aux-functional" | "drawing.dim-chain-closed" | "drawing.dim-chain-conflict" | "drawing.dim-duplicate" | "drawing.arc-center" | "drawing.outdated" | "drawing.fill-repeat";
  kind: DrawingIssueKind;
  /** text hlášky (přeložený) */
  text: string;
  /** strojově čitelné údaje (rovina a odsazení řezu, měřítko a list, kóta …) */
  data?: Record<string, unknown>;
  /** id listu, ke kterému hlášení patří (název listu do protokolu, ověření poznámky na konci bloku) */
  sheetId?: string;
  /** poznámka listu u překryvu / přesahu rámečku (`overlap` / `frame`) */
  ann?: DrawingAnnotation;
  /** hlášení výpočtu listu po příkazu (ne vlastní nález příkazu) – engine ho zapíše při vyhodnocení listu na konci bloku */
  computed?: boolean;
};

/** Všechna hlášení výsledku výkresu: strukturovaná z jádra + zbylá textová varování jako `drawing.warning` / `other`. */
export function issuesOf(res: Pick<DrawingResult, "warnings"> & { issues?: DrawingIssue[] }): DrawingIssue[] {
  const out: DrawingIssue[] = [...(res.issues ?? [])];
  // varování, ke kterému jádro dalo strukturované hlášení, se neopakuje (text odznaku bývá kratší než text hlášení)
  const covered = new Set(out.map((i) => (i.data?.badge as string | undefined) ?? i.text));
  for (const w of res.warnings ?? []) if (!covered.has(w)) out.push({ level: "warn", code: "drawing.warning", kind: "other", text: w });
  return out;
}

/** varování neúplných kót listu (kontrola kót, bod 18 – cad/drawing-dimcheck.ts) – klíč překladu; export i stav ho poznají podle klíče */
export const DIMS_INCOMPLETE_KEY = "kóty neúplné – {0}";
/** klíče hlášení závorek a řetězců kót (vlna 24, R18 – cad/drawing-dimrules.ts); sheet-eval.ts podle nich přiřadí kód */
export const DIM_AUX_KEY = "funkční kóta v závorce (R18a): {0} – funkční / tolerovaná kóta nesmí být pomocná; {1}";
export const DIM_CHAIN_KEY = "uzavřený řetězec kót bez pomocné kóty v závorce (R18b): {0} – {1}";
export const DIM_CHAIN_CONFLICT_KEY = "rozporný řetězec kót (R18b): {0} – součet dílčích {1} ≠ {2}; {3}";
/** vlna 24, kolo 6 (vd1): týž rozměr kótovaný dvakrát (cad/drawing-dimdup.ts) – ⚠ drawing.dim-duplicate */
export const DIM_DUP_KEY = "duplicitní kóta (ISO 129-1 – každý rozměr jen jednou): {0} – {1}";
/** klíč hlášení ruční kóty bez geometrie po změně modelu (cad/drawing-dim-attach.ts, vlna 22 bod 20) */
export const DIM_DETACHED_KEY = "ruční kóty po změně modelu neodpovídají geometrii ({0}): {1} – {2}";
/** ruční kóty bez vazby na geometrii už od vložení (rameno úhlové kóty mimo hranu / osu – R4O1-19, kolo 6) – klíč překladu */
export const DIM_UNBOUND_KEY = "ruční kóty neleží na geometrii pohledu ({0}): {1} – {2}";

/** odznak řezu mimo těleso (drawing.ts) – klíč překladu */
export const SECTION_MISS_BADGE = "Rovina řezu neprotíná těleso – upravte odsazení.";

/** text jádra odpovídá přeloženému klíči (zástupné {n} = cokoli) – v jazyce běhu, ne podle českého textu */
export function isTextOfKey(text: string, key: string): boolean {
  const t = tr(key);
  if (text === t || text === key) return true;
  const re = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{\d+\\\}/g, ".*?")}$`, "s");
  return re(t).test(text) || re(key).test(text);
}

/** Hlášení z textu varování jádra bez strukturovaného hlášení (export listů): odznak řezu mimo těleso = ✗ drawing.section-miss. */
export function warningIssue(text: string): DrawingIssue {
  if (isTextOfKey(text, DIMS_INCOMPLETE_KEY)) return { level: "warn", code: "drawing.dims-incomplete", kind: "dims-incomplete", text };
  if (isTextOfKey(text, DIM_DETACHED_KEY)) return { level: "warn", code: "drawing.dim-detached", kind: "dim-detached", text };
  if (isTextOfKey(text, DIM_UNBOUND_KEY)) return { level: "warn", code: "drawing.dim-detached", kind: "dim-detached", text }; // R4O1-19 (kolo 6)
  return isTextOfKey(text, SECTION_MISS_BADGE) ? { level: "error", code: "drawing.section-miss", kind: "section-miss", text } : { level: "warn", code: "drawing.warning", kind: "other", text };
}

/** hlášení, o kterém rozhodne až konec bloku příkazů výkresu (mezistav: další `výkres upravit …` ho může opravit) */
export const deferredIssue = (i: Pick<DrawingIssue, "kind">): boolean => i.kind === "overlap" || i.kind === "frame" || i.kind === "dims-skipped";

/** Řádek protokolu příkazu výkresu: „✗ …“ (chyba) / „⚠ …“ (varování). */
export const issueLine = (i: DrawingIssue) => `${i.level === "error" ? "✗" : i.level === "note" ? "ℹ" : "⚠"} ${i.text}`;
