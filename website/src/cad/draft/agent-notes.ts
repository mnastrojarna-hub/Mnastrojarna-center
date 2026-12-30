/**
 * Pravidla textu 2D výkresu pro agenty (vlna 23, R1/R2/R4/R6 – stejná jako u výkresu dílu, cad/drawing-notes-rules.ts).
 *
 * Kdo je agent: textová cesta 2D výkresu = `applyDraftText` (příkazy `2d …` v enginu – konzole, CLI, HTTP, `window.mcad.run`
 * a `window.mcad.draft`) a 2D dokument z JSON řádku skriptu / setDocument. Příkazový řádek 2D editoru v GUI jde přímo přes
 * `runScriptAsync` (draft-cmdline.tsx) – člověk omezen není. Dokument otevřený ze souboru z disku (`otevřít`, CLI `--open`)
 * má text „loaded“ (D1): nikdy ✗, export neblokuje, ale export / načtení ohlásí ⚠ drawing.notes-loaded.
 *
 * Kontrola příkazu je rozdílová: příkaz agenta, který přidá nebo změní text tak, že porušuje pravidla (nebo zvýší počet řádků
 * nad limit), se nepřijme – model zůstane, jak byl, a protokol řekne ✗ s radou. Nový / změněný text dostane `by: "agent"`
 * (`stampDraftAgent`) – export 2D výkresu textovou cestou list s porušením agenta nezapíše (`draftExportGuard`).
 *
 * Kanály (D2 – všechno, co čtenář vidí): TEXT / MTEXT (odstavce `\P` i zalomení podle šířky) v modelu, na rozvrženích
 * i uvnitř definic bloků (× počet vložení bloku), definice atributů (výchozí hodnota), atributy vložení s libovolnou značkou
 * = volný text (nejvýš 5 řádků celého výkresu, heslovitě, bez údajů razítka a pokynů; štítek jen podle seznamu – „A-A“,
 * „Řez A-A“, „Detail B“, pozice „12“, oblast „Z1“, měřítko „1:2“); text kóty (náhrada hodnoty slovy = ✗); odkazy LEADER
 * = místní popis (nejvýš 8, krátce, bez údajů celého dílu); atributy razítka (technický pás TEPELNE / TVRDOST / POVRCH /
 * HRANY / TOLERANCE / DRSNOST a MATERIAL heslovitě, NAZEV / CISLO_VYKRESU / KRESLIL bez údajů razítka a pokynů).
 */
import { dictCount, dictOf, tr } from "../i18n";
import { cellValueProblem, classifyNote, DIM_TEXT_MAX, DRAFT_TEXT_TYPES, LEADER_MAX_CHARS, lineCount, NOTE_MAX_CHARS, NOTE_MAX_LEADERS, NOTE_MAX_LINES, noteStyle, processWords, TITLE_FREE_MAX, TITLE_VALUE_MAX, titleDataIn, titleDataLabel, type Origin, type TitleDataKey } from "../drawing-notes-rules";
import { TITLE_BLOCK_LABEL_KEYS, TITLE_BLOCK_LITERALS } from "./layout/sheets";
import type { DraftEntity, DraftModel } from "./model";
import { isBuilding, machineData } from "../w28stavba/building";
import { isSheetLabel } from "../w27rucne/sheet-labels";
import { addSheets, sheetName, sheetsOfSpace, MODEL_SHEET, type OnSheets } from "../w26pohyb/draft-sheets";

/** atribut technického pásu razítka 2D výkresu pro pole razítka (R1) */
const TECH_TAG: Record<TitleDataKey, string> = { heatTreatment: "TEPELNE", hardness: "TVRDOST", surfaceTreatment: "POVRCH", edges: "HRANY", tolerance: "TOLERANCE", roughness: "DRSNOST", material: "MATERIAL" };
const TECH_TAGS = new Set(Object.values(TECH_TAG));
/** atribut technického pásu → klíč buňky razítka (kontrola druhu hodnoty – cellValueProblem) */
const TAG_KEY: Record<string, string> = Object.fromEntries(Object.entries(TECH_TAG).map(([k, t]) => [t, k]));

/** řetězec rámečku tolerance → buňky jako čitelný text (kódy písma GDT pryč, %%c → Ø, %%d → °, %%p → ±) */
function toleranceCells(s: string): string[] {
  return s
    .split(/\^J|\\P/)
    .flatMap((row) => row.split(/%%v/i))
    .map((c) => c.replace(/\{\\F[^;]*;[^}]*\}/g, " ").replace(/%%c/gi, "Ø").replace(/%%d/gi, "°").replace(/%%p/gi, "±").replace(/[{}]/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
/** slova v buňce tolerance mimo hodnotu, základny a modifikátory (CZ, SZ, ACS, LD, MD, PD, UF, ALL …) */
const GDT_WORDS = new Set(["cz", "sz", "acs", "ld", "md", "pd", "uf", "all", "around", "lmc", "mmc", "max", "min", "cf", "lt", "nc", "st", "ug", "dr", "fr"]);
const gdtWords = (cell: string): string[] => (cell.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().match(/[a-z]{2,}/g) ?? []).filter((w) => !GDT_WORDS.has(w));
/** slova značky drsnosti mimo hodnotu (Ra 0,8, Rz 6,3, N7, „max“) */
const surfWords = (t: string): string[] => (t.replace(/\bR(?:a|z|max)\b/g, " ").replace(/\bN\d{1,2}\b/g, " ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().match(/[a-z]{2,}/g) ?? []).filter((w) => !["max", "min", "um", "mm"].includes(w));
const FREE_TAGS = new Set(["NAZEV", "CISLO_VYKRESU", "KRESLIL", "KONTROLOVAL", "SCHVALIL", "DATUM", "REVIZE", "MERITKO", "LIST", "FORMAT", "FIRMA", "ZAKAZNIK", "PROJEKT", "HMOTNOST", "POCET"]);

/** text MTEXT bez formátovacích kódů, po odstavcích (`\P`) */
export function mtextLines(s: string): string[] {
  return s
    .split(/\\P/)
    .map((l) => l.replace(/\\[ACcFfHQTWpLlOoKk](?:[^;\\{}]*;)?/g, "").replace(/\\~/g, " ").replace(/[{}]/g, "").trim())
    .filter(Boolean);
}

/**
 * Štítek, který poznámkou není (D2 – výslovný seznam, ne „každé krátké slovo“): označení řezu / pohledu / detailu („A“,
 * „A-A“, „Řez A-A“, „Detail B“), číslo pozice („12“, „Poz. 3“), oblast úpravy („Z1“), měřítko („1:2“, „M 2:1“).
 * „Kalit“, „HRC60“, „±0,1“ ani „Odmastit“ štítkem nejsou.
 */
export const isLabel = (t: string): boolean => /^[A-Z](?:\s*[-–]\s*[A-Z])?$/.test(t) || /^(?:řez|rez|detail|pohled|section|view|schnitt|ansicht|einzelheit)\s+[A-Z]{1,2}\d?(?:\s*[-–]\s*[A-Z]{1,2}\d?)?(?:\s*\(\s*\d+\s*:\s*\d+\s*\))?$/i.test(t) || /^\d{1,3}$/.test(t) || /^(?:poz|pos|pozice|position)\.?\s*\d{1,3}$/i.test(t) || /^Z\d{1,2}$/.test(t) || /^(?:M\s*)?\d{1,3}\s*:\s*\d{1,3}$/.test(t);

/** blok razítka rozvržení (cad/draft/layout/sheets.ts TITLE_BLOCK) */
const TITLE_BLOCK_NAME = "ISO7200_TITLE";
/** pevné texty skutečného razítka rozvržení ve všech jazycích (popisky buněk, firma, promítání) */
let labelSet: Set<string> | null = null;
let labelsOf = -1;
const titleLabels = (): Set<string> => {
  if (labelSet && labelsOf === dictCount()) return labelSet;
  labelsOf = dictCount();
  const en = dictOf("en") as Record<string, string>;
  const de = dictOf("de") as Record<string, string>;
  labelSet = new Set([...TITLE_BLOCK_LITERALS, ...TITLE_BLOCK_LABEL_KEYS.flatMap((k) => [k, en[k], de[k]].filter((x): x is string => !!x))]);
  return labelSet;
};
/** atributy, které razítko rozvržení definuje (hodnoty nesou vložení – kontroluje je atribut vložení) */
const TITLE_ATTDEF_TAGS = new Set(["POZNAMKA", "LIST"]);

type Item = { /** N21-03: list → počet výskytů (rozvržení, ve kterém je text vidět) */ on: OnSheets; key: string; text: string; kind: "free" | "leader" | "attr" | "dim" | "gdt" | "surf"; tag?: string; lines: number; by: Origin; measurement?: number; value?: boolean; /** Q26-10: text má tvar kóty („R3“, „Ø12 H7“, „-76,9 mm“) */ dimForm?: boolean };

/**
 * Q26-10: text, který je celý kótou – počet, značka (R, SR, Ø, M, □), číslo, „×“ druhý rozměr / úhel, jednotka a krátká
 * tolerance: „R3“, „2× Ø5“, „M8×1,25“, „2×45°“, „Ø20 H7“, „12,5 ±0,1“, „-76,9 mm“. Takový odkaz není místní POPIS (do limitu
 * odkazů s popisem se nepočítá a styl poznámky se na něj nevztahuje) a takový volný text není poznámka nad razítkem.
 * Slova („R3 všude“, „Brousit Ø20“) kótou nejsou.
 */
const DIM_FORM_RE = /^(?:\d{1,3}\s*[×x]\s*)?(?:(?:SR|SØ|R|Ø|⌀|M|□)\s*)?[+\-−]?\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?\s*(?:mm|°)?(?:\s*(?:[A-Za-z]{1,2}\d{1,2}|-\s*\d[A-Za-z]|±\s*\d+(?:[.,]\d+)?°?|[+\-−]\d+(?:[.,]\d+)?\s*\/\s*[+\-−]\d+(?:[.,]\d+)?))?$/;
export const isDimFormText = (t: string): boolean => {
  const v = t.replace(/%%c/gi, "Ø").replace(/%%d/gi, "°").replace(/%%p/gi, "±").replace(/\s+/g, " ").trim();
  return v.length <= DIM_TEXT_MAX && /\d/.test(v) && DIM_FORM_RE.test(v);
};

/**
 * Vlna 26 N22-11: krátký popis osy nebo legendy grafu na hladině DIAGRAM… / GRAF… není poznámka výkresu (do limitu 5 řádků se
 * nepočítá). Pokyn, údaj razítka nebo věta jí na té hladině zůstává – hladina není cesta kolem pravidel.
 */
export const isChartLabel = (layer: string | undefined, t: string): boolean =>
  /^(diagram|graf|chart|graph)/i.test(layer ?? "") && !t.includes("\n") && t.length <= 28 && t.split(/\s+/).length <= 4 && !processWords(t).length && !titleDataIn(t).length && !/\b(HRC|Ra|Rz)\b/.test(t);

const byOf = (e: { by?: Origin }): Origin => e.by ?? "user";
type X = DraftEntity & { s?: string; w?: number; h?: number; text?: string; attribs?: { tag: string; value: string }[]; block?: string; def?: string; tag?: string; measurement?: number; kind?: string };

/** řádky TEXT / MTEXT (zalomení podle šířky rámečku MTEXT: přibližně 0,6 × výška na znak) */
function textItem(e: X): { text: string; lines: number } | null {
  const ls = e.type === "mtext" ? mtextLines(e.s ?? "") : [String(e.s ?? "").trim()].filter(Boolean);
  const text = ls.join("\n");
  if (!text || (ls.length === 1 && (isLabel(ls[0]) || isSheetLabel(ls[0]) || titleLabels().has(ls[0])))) return null;
  const perLine = e.type === "mtext" && (e.w ?? 0) > 0 && (e.h ?? 0) > 0 ? Math.max(8, Math.floor((e.w ?? 0) / ((e.h ?? 2.5) * 0.6))) : Infinity;
  return { text, lines: ls.reduce((n, l) => n + Math.max(lineCount(l), Number.isFinite(perLine) ? Math.ceil(l.length / perLine) : 1), 0) };
}

/** všechny texty 2D výkresu (model + rozvržení + definice bloků × počet vložení) */
function itemsOf(m: DraftModel): Item[] {
  const out: Item[] = [];
  const spaces: { space: string; list: DraftEntity[] }[] = [{ space: "model", list: m.entities }, ...(m.layouts ?? []).map((l) => ({ space: `layout:${l.id}`, list: l.entities }))];
  // počet vložení každého bloku (model, rozvržení i vnořené bloky – vnořené jednou za každé vložení nadřazeného)
  const inserts = new Map<string, number>();
  const sheetsAt = sheetsOfSpace(m);
  const insertsOn = new Map<string, OnSheets>();
  const countIn = (list: DraftEntity[], k: number, depth: number, sheets: (e: DraftEntity) => OnSheets) => {
    for (const e of list) {
      const x = e as X;
      if (e.type !== "insert" || !x.block) continue;
      const arr = (e as { arr?: { items: unknown[] } }).arr;
      const n = k * (arr ? 1 + arr.items.length : Math.max(1, ((e as { cols?: number }).cols ?? 1) * ((e as { rows?: number }).rows ?? 1)));
      inserts.set(x.block, (inserts.get(x.block) ?? 0) + n);
      const own = addSheets(new Map(), sheets(e), n / k);
      insertsOn.set(x.block, addSheets(insertsOn.get(x.block) ?? new Map(), own));
      const b = m.blocks?.find((q) => q.name === x.block);
      if (b && depth < 8) countIn(b.entities, n, depth + 1, () => own);
    }
  };
  for (const { list, space } of spaces) countIn(list, 1, 0, (e) => sheetsAt(space, e));
  // definice razítka rozvržení: pevné popisky buněk („Název“, „Materiál“ …) poznámkou nejsou – hodnoty nesou atributy
  // vložení. Pozná se podle obsahu, ne podle jména (kolo 4, bod 4): text, který v razítku rozvržení není (MTEXT agenta
  // v bloku „ISO7200_TITLE“), se počítá jako každý jiný text bloku × počet vložení.
  // vlna 27: tabulka programu (kusovník, technické podmínky, kontrolní tabulka) má vlastní rámeček a záhlaví – buňky nejsou řádky
  // poznámek nad razítkem (dřív kusovník od tří řádků agentovi odmítl limit); věta v buňce prosté tabulky poznámkou zůstává
  const cell = new Set((m.blocks ?? []).filter((b) => b.table && (b.table.kind || (b.table.head && (b.table.rows[0]?.length ?? 0) > 1))).map((b) => b.name));
  const inCell = (space: string, t: string): boolean => {
    const b = space.startsWith("block:") && cell.has(space.slice(6)) ? m.blocks!.find((x) => x.name === space.slice(6)) : undefined;
    return !!b && (!!b.table!.kind || t.length <= NOTE_MAX_CHARS);
  };
  const lists = [...spaces.map((s) => ({ ...s, mult: 1, title: false })), ...(m.blocks ?? []).map((b) => ({ space: `block:${b.name}`, list: b.entities, mult: inserts.get(b.name) ?? 0, title: b.name === TITLE_BLOCK_NAME }))];
  for (const { space, list, mult, title } of lists) {
    for (const e of list) {
      const x = e as X;
      const by = byOf(x);
      const key = `${space}|${e.id}`;
      const on = space.startsWith("block:") ? (insertsOn.get(space.slice(6)) ?? new Map([[MODEL_SHEET, 1]])) : sheetsAt(space, e);
      const own = title ? m.blocks?.find((b) => b.name === TITLE_BLOCK_NAME)?.title : undefined; // pevné texty a údaje vlastního razítka firmy (vlna 28)
      if (own && ((e.type === "text" && own.texts.includes(String(x.s ?? "").trim())) || (e.type === "attdef" && !!x.tag && own.widths[x.tag] !== undefined))) continue;
      if (title && e.type === "text" && titleLabels().has(String(x.s ?? "").trim())) continue;
      if (title && e.type === "attdef" && (TECH_TAGS.has(x.tag ?? "") || FREE_TAGS.has(x.tag ?? "") || TITLE_ATTDEF_TAGS.has(x.tag ?? ""))) continue;
      if (e.type === "text" || e.type === "mtext") {
        const t = textItem(x);
        if (t && inCell(space, t.text)) continue;
        if (t && isChartLabel(e.layer, t.text)) continue; // N22-11: popis osy / legendy grafu
        if (t && mult > 0) out.push({ on, key, text: t.text, kind: "free", lines: t.lines * mult, by, ...(isDimFormText(t.text) ? { dimForm: true } : {}) });
      } else if (e.type === "attdef") {
        // definice atributu: výchozí hodnota se ukáže v každém vložení (v modelu je vidět sama)
        const v = String(x.def ?? "").trim();
        if (v && !isLabel(v) && (mult > 0 || !space.startsWith("block:"))) out.push({ on, key, text: v, kind: TECH_TAGS.has(x.tag ?? "") || FREE_TAGS.has(x.tag ?? "") ? "attr" : "free", tag: x.tag, lines: lineCount(v) * Math.max(1, mult), by });
      } else if (e.type === "leader" && x.text) {
        const text = mtextLines(x.text).join(" ");
        if (text && mult > 0) out.push({ on, key, text, kind: "leader", lines: 0, by, ...(isDimFormText(text) ? { dimForm: true } : {}) });
      } else if (e.type === "tolerance") {
        // rámeček geometrické tolerance (kolo 4, bod 5 / F6): buňky = značka, hodnota, základny – slova jsou poznámka
        const cells = toleranceCells(String((x as { s?: string }).s ?? ""));
        if (cells.length && mult > 0) out.push({ on, key, text: cells.join(" | "), kind: "gdt", lines: 0, by });
      } else if (e.type === "surfsym") {
        // značka drsnosti (F6): požadavek „Ra 0,8“ + nejvýš jedno slovo způsobu výroby (pole ISO 1302 „c“)
        const req = String(x.text ?? "").trim();
        const proc = String((x as { process?: string }).process ?? "").trim();
        if ((req || proc) && mult > 0) out.push({ on, key, text: [req, proc].filter(Boolean).join(" · "), kind: "surf", lines: 0, by, value: /^(?:R[az]|Rmax|N\d)|^\d/i.test(req) || /\bR[az]\s*\d/.test(req) });
      } else if (e.type === "dimension" && x.text?.trim() && x.text.trim() !== "<>") {
        out.push({ on, key, text: x.text.trim(), kind: "dim", lines: 0, by, ...(typeof x.measurement === "number" ? { measurement: x.measurement } : {}) });
      } else if (e.type === "insert" && x.attribs?.length) {
        for (const a of x.attribs) {
          const v = (a.value ?? "").trim();
          if (!v || v === "—" || v === "–" || isLabel(v)) continue;
          const k = `${key}|${a.tag}`;
          if (a.tag === "POZNAMKA") {
            if (/^(?:rozměry v mm|dimensions in mm|maße in mm)$/i.test(v)) continue;
            out.push({ on, key: k, text: v, kind: "free", tag: a.tag, lines: lineCount(v), by });
          } else if (TECH_TAGS.has(a.tag) || FREE_TAGS.has(a.tag)) out.push({ on, key: k, text: v, kind: "attr", tag: a.tag, lines: 0, by });
          // atribut s jinou značkou (POZN2, NOTE …) je volný text na výkrese (D2)
          else out.push({ on, key: k, text: v, kind: "free", tag: a.tag, lines: lineCount(v), by });
        }
      }
    }
  }
  return out;
}

export type DraftNotesFinding = { key: string; text: string; count?: number; by: Origin; code: "drawing.notes-limit" | "drawing.leaders-limit" | "drawing.note-style" | "drawing.note-title-data"; /** druh položky (třídění – draft/notes-sort.ts) */ kind?: Item["kind"] };

/** rada, kam s údajem razítka ve 2D */
const titleHint2d = (keys: TitleDataKey[]) => tr("do razítka rozvržení: 2d upravit-atributy <razítko> {0} (nebo 2d rozvržení nové … {0})", keys.map((k) => `${TECH_TAG[k]}="…"`).join(" "));
const mix = (bs: Origin[]): Origin => (bs.includes("agent") ? "agent" : bs.includes("loaded") ? "loaded" : "user");

/** text kóty zakryl hodnotu: nemá „<>“ ani číslo, nebo nese čísla bez naměřené hodnoty */
function dimHides(text: string, measurement?: number): boolean {
  if (text.includes("<>")) return false;
  const nums = [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((x) => parseFloat(x[0].replace(",", ".")));
  if (!nums.length) return true;
  return measurement !== undefined && !nums.some((n) => Math.abs(n - measurement) <= Math.max(0.051, measurement * 1e-3));
}

/** položka počítaná do limitu řádků volného textu / do limitu odkazů s popisem (Q26-10: bez textů tvaru kóty) */
const isNoteItem = (i: Item) => i.kind === "free" && !i.dimForm;
const isLeaderNote = (i: Item) => (i.kind === "leader" && !i.dimForm) || (i.kind === "surf" && surfWords(i.text).length > 0);

/**
 * Q26-10: rada k novým / změněným volným textům tvaru kóty („-76,9 mm“) – text se do limitu poznámek nepočítá, ale rozměr
 * z geometrie patří do asociativní kóty (hodnota se pak měří, text ji jen tvrdí). Jen řádek „→“ (ℹ), příkaz se přijme.
 */
export function draftDimTextHints(before: DraftModel, after: DraftModel): string[] {
  const old = new Set(itemsOf(before).filter((i) => i.kind === "free" && i.dimForm).map((i) => `${i.key}|${i.text}`));
  const fresh = itemsOf(after).filter((i) => i.kind === "free" && i.dimForm && !old.has(`${i.key}|${i.text}`));
  if (!fresh.length) return [];
  return [tr("→ text „{0}“ má tvar kóty – do limitu poznámek se nepočítá; rozměr z geometrie kótujte asociativně (hodnotu pak měří výkres): kóta-lineární 0,0 100,0 50,-15 · kóta-průměr e3 60,40 · kóta-poloměr e3 40,30", fresh[0].text.slice(0, 24)) + (fresh.length > 1 ? tr(" (a dalších {0})", fresh.length - 1) : "")];
}

/** řádky poznámek a odkazy s popisem po listech (N21-03) */
function budgetOf(items: readonly Item[]): { lines: OnSheets; leaders: OnSheets } {
  const lines: OnSheets = new Map();
  const leaders: OnSheets = new Map();
  for (const i of items) {
    const all = [...i.on.values()].reduce((a, n) => a + n, 0) || 1;
    // `lines` položky bloku je součet přes všechna vložení → díl na každé vložení
    if (isNoteItem(i)) for (const [s, n] of i.on) lines.set(s, (lines.get(s) ?? 0) + (i.key.startsWith("block:") ? (i.lines * n) / all : i.lines));
    else if (isLeaderNote(i)) for (const s of i.on.keys()) leaders.set(s, (leaders.get(s) ?? 0) + 1);
  }
  return { lines, leaders };
}
const sheetWord = (m: DraftModel, key: string): string => {
  const n = sheetName(m, key);
  return n ? tr("list „{0}“", n) : tr("2D výkres");
};

/** nálezy pravidel textu 2D výkresu (klíč položky; `count` = limit řádků / popisů; `by` = původ) */
export function draftNotesAudit(m: DraftModel): DraftNotesFinding[] {
  const items = itemsOf(m);
  const out: DraftNotesFinding[] = [];
  // ST28-02/03: na stavebním listu jsou popisky místností, legendy a výpisy obsah výkresu – hlídá se jen údaj strojního dílu
  if (isBuilding(m)) {
    for (const i of items) {
      const bad = machineData(i.text);
      if (bad) out.push({ key: i.key, by: i.by, kind: i.kind, code: "drawing.note-title-data", text: tr("„{0}“ na stavebním výkresu nemá co dělat („{1}“ je údaj strojního dílu) – strojní díl patří na vlastní výkres z modelu", i.text.replace(/\s+/g, " ").slice(0, 60), bad) });
    }
    return out;
  }
  // Q26-10: text tvaru kóty („-76,9 mm“, „R3“) není poznámka nad razítkem a odkaz jen s kótou není místní popis
  // N21-03: limity platí pro list (rozvržení), ne pro celý projekt – sada se 7 formáty má na každém své poznámky
  const b = budgetOf(items);
  for (const [sheet, n] of b.lines) {
    if (n <= NOTE_MAX_LINES) continue;
    const free = items.filter((i) => isNoteItem(i) && i.on.has(sheet));
    out.push({ key: `limit:${sheet}`, count: n, by: mix(free.map((i) => i.by)), code: "drawing.notes-limit", text: tr("{0} by měl {1} řádků volného textu (nejvýš {2} na listu): {3} – údaje celého dílu do razítka (technický pás), popis plochy krátce odkazem, nadbytečné smažte", sheetWord(m, sheet), n, NOTE_MAX_LINES, free.slice(0, 6).map((i) => `„${i.text.replace(/\s+/g, " ").slice(0, 28)}“`).join(" · ")) });
  }
  // místní popisy (D2): odkazy s popisem + značky drsnosti se slovy (limit 8 platí i pro ně)
  for (const [sheet, n] of b.leaders) {
    if (n <= NOTE_MAX_LEADERS) continue;
    out.push({ key: `leaders:${sheet}`, count: n, by: mix(items.filter((i) => isLeaderNote(i) && i.on.has(sheet)).map((i) => i.by)), code: "drawing.leaders-limit", text: tr("{0} by měl {1} odkazů s popisem (nejvýš {2} na listu) – slučte popisy stejné úpravy, údaje celého dílu dejte do razítka", sheetWord(m, sheet), n, NOTE_MAX_LEADERS) });
  }
  for (const i of items) {
    const f = (code: DraftNotesFinding["code"], text: string) => out.push({ key: i.key, text, by: i.by, code, kind: i.kind });
    if (i.dimForm) continue; // Q26-10: kóta zapsaná textem / odkazem – ne poznámka (rada „kótujte asociativně“: draftDimTextHints)
    if (i.kind === "free") {
      const cls = classifyNote(i.text.replace(/\n/g, "; "));
      if (cls?.parts.length) {
        f("drawing.note-title-data", tr("„{0}“ obsahuje údaj razítka ({1}) – {2}", i.text.replace(/\s+/g, " ").slice(0, 60), cls.parts.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(cls.parts.map((p) => p.key))));
        continue;
      }
      const bad = i.text.split("\n").map((l) => [l, noteStyle(l)] as const).find(([, w]) => w);
      if (bad) f("drawing.note-style", tr("„{0}“ není heslovitý: {1} – zkraťte (strojařsky, bez vět)", bad[0].slice(0, 60), bad[1]!));
    } else if (i.kind === "leader") {
      const why = noteStyle(i.text, LEADER_MAX_CHARS, 5);
      const bad = classifyNote(i.text)?.parts.filter((p) => p.key !== "edges" && p.key !== "roughness") ?? [];
      if (why) f("drawing.note-style", tr("odkaz „{0}“ není heslovitý: {1} – popis u plochy krátce (např. „Brousit“)", i.text.slice(0, 40), why));
      else if (bad.length) f("drawing.note-title-data", tr("odkaz „{0}“ obsahuje údaj celého dílu ({1}) – {2}", i.text.slice(0, 40), bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(bad.map((p) => p.key))));
    } else if (i.kind === "gdt") {
      // rámeček tolerance nese jen značku, hodnotu, modifikátory a základny – slovo = poznámka; údaj razítka / pokyn = ✗
      const ws = i.text.split(" | ").flatMap(gdtWords);
      const bad = titleDataIn(i.text.replace(/ \| /g, "; "), ["tolerance"]);
      const pw = processWords(i.text);
      if (bad.length) f("drawing.note-title-data", tr("geometrická tolerance „{0}“ obsahuje údaj razítka ({1}) – {2}", i.text.slice(0, 40), bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(bad.map((p) => p.key))));
      else if (pw.length) f("drawing.note-style", tr("geometrická tolerance „{0}“ je pokyn („{1}“) – rámeček nese jen značku, hodnotu a základny", i.text.slice(0, 40), pw[0]));
      else if (ws.length) f("drawing.note-style", tr("geometrická tolerance „{0}“ nese text („{1}“) – rámeček nese jen značku, hodnotu a základny (např. ⌖ Ø0,1 A B)", i.text.slice(0, 40), ws.slice(0, 3).join(" ")));
    } else if (i.kind === "surf") {
      // značka drsnosti: hodnota Ra / Rz a nejvýš jedno slovo způsobu výroby; slova bez hodnoty, víc slov, údaj razítka, pokyn = ✗
      const ws = surfWords(i.text);
      const bad = titleDataIn(i.text, ["roughness"]);
      const pw = processWords(i.text);
      if (bad.length) f("drawing.note-title-data", tr("značka drsnosti „{0}“ obsahuje údaj razítka ({1}) – {2}", i.text.slice(0, 40), bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(bad.map((p) => p.key))));
      else if (pw.length) f("drawing.note-style", tr("značka drsnosti „{0}“ je pokyn („{1}“) – značka nese hodnotu Ra / Rz a nanejvýš jedno slovo způsobu výroby", i.text.slice(0, 40), pw[0]));
      else if (ws.length && !i.value) f("drawing.note-style", tr("značka drsnosti „{0}“ nemá hodnotu Ra / Rz – slova bez hodnoty jsou poznámka (např. „Ra 0,8“ + postup „broušeno“)", i.text.slice(0, 40)));
      else if (ws.length > 1) f("drawing.note-style", tr("značka drsnosti „{0}“: {1} slova – způsob výroby nejvýš jedním slovem (pole ISO 1302)", i.text.slice(0, 40), ws.length));
    } else if (i.kind === "dim") {
      // D2: text kóty = hodnota (s „<>“ nebo číslem) a nanejvýš krátká tolerance – ne poznámka, ne údaj razítka
      const why = noteStyle(i.text, DIM_TEXT_MAX, 4);
      const bad = titleDataIn(i.text, ["tolerance"]);
      const pw = processWords(i.text);
      if (why) f("drawing.note-style", tr("text kóty „{0}“: {1} – u kóty jen hodnota a tolerance, ne poznámka", i.text.slice(0, 40), why));
      else if (bad.length) f("drawing.note-title-data", tr("text kóty „{0}“ obsahuje údaj razítka ({1}) – {2}", i.text.slice(0, 40), bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(bad.map((p) => p.key))));
      else if (pw.length) f("drawing.note-style", tr("text kóty „{0}“ je pokyn („{1}“) – u kóty jen hodnota a tolerance", i.text.slice(0, 40), pw[0]));
      else if (dimHides(i.text, i.measurement)) f("drawing.note-style", tr("text kóty „{0}“ nahrazuje naměřenou hodnotu – ponechte „<>“ nebo číslo rozměru", i.text.slice(0, 40)));
    } else {
      const tech = TECH_TAGS.has(i.tag!);
      const why = noteStyle(i.text, tech ? TITLE_VALUE_MAX : TITLE_FREE_MAX, tech ? 5 : 8);
      const bad = !tech ? titleDataIn(i.text) : [];
      // Q26-10: název výkresu (NAZEV) je jmenná fráze – podstatné jméno „kontrola“ („Kolo / kontrola“, „Kontrola házení“) není
      // pokyn; sloveso („zkontrolovat“, „kontrolovat 100 %“) a ostatní pokyny se hlídají dál
      const pw = !tech ? processWords(i.text).filter((w) => !(i.tag === "NAZEV" && /^kontrol[aeyu]$/.test(w))) : [];
      const cp = tech ? cellValueProblem(TAG_KEY[i.tag!] ?? "", i.text) : null;
      if (why) f("drawing.note-style", tr("atribut razítka {0} „{1}“: {2} – hodnota buňky heslovitě", i.tag!, i.text.slice(0, 40), why));
      else if (cp) f("drawing.note-title-data", tr("atribut razítka {0}: {1}", i.tag!, cp));
      else if (bad.length) f("drawing.note-title-data", tr("atribut razítka {0} „{1}“ obsahuje údaj jiného pole ({2}) – {3}", i.tag!, i.text.slice(0, 40), bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint2d(bad.map((p) => p.key))));
      else if (pw.length) f("drawing.note-style", tr("atribut razítka {0} „{1}“ je pokyn („{2}“) – buňka nese jméno / číslo, pokyny na výkres nepatří", i.tag!, i.text.slice(0, 40), pw[0]));
    }
  }
  return out;
}

/** textová podoba položek (klíč → text) – co příkaz změnil */
const itemMap = (m: DraftModel) => new Map(itemsOf(m).map((i) => [i.key, `${i.text}|${i.lines}`]));

/**
 * Porušení, která příkaz agenta způsobil (nová / změněná položka s nálezem, limit, který příkaz zvýšil nebo kterého se
 * agent nově účastní) – prázdné = v pořádku.
 */
export function draftNotesGuard(before: DraftModel, after: DraftModel): DraftNotesFinding[] {
  const fb = draftNotesAudit(before);
  const ib = itemMap(before);
  const ia = itemMap(after);
  return draftNotesAudit(after).filter((f) => {
    if (f.count !== undefined) {
      const p = fb.find((x) => x.key === f.key);
      return !p || f.count > (p.count ?? 0);
    }
    return ia.get(f.key) !== ib.get(f.key);
  });
}

/** podpis textu entity (změna textu = nový zápis agenta) */
const sig = (e: DraftEntity): string => {
  const x = e as X & { prompt?: string };
  return JSON.stringify([x.s, x.text, x.def, x.tag, x.prompt, (x as { process?: string }).process, x.attribs?.map((a) => [a.tag, a.value])]);
};

/**
 * Po příkazu agenta: nové a textově změněné textové entity (model, rozvržení, definice bloků) dostanou `by: "agent"` – export
 * textovou cestou pak pozná text agenta (D1). Nezměněné entity si původ nechají.
 */
export function stampDraftAgent(before: DraftModel, after: DraftModel): DraftModel {
  const prev = new Map<string, string>();
  const reg = (space: string, list?: DraftEntity[]) => list?.forEach((e) => DRAFT_TEXT_TYPES.has(e.type) && prev.set(`${space}|${e.id}`, sig(e)));
  reg("model", before.entities);
  before.layouts?.forEach((l) => reg(`layout:${l.id}`, l.entities));
  before.blocks?.forEach((b) => reg(`block:${b.name}`, b.entities));
  let changed = false;
  const st = (space: string, list: DraftEntity[]) =>
    list.map((e) => {
      if (!DRAFT_TEXT_TYPES.has(e.type) || e.by === "agent" || prev.get(`${space}|${e.id}`) === sig(e)) return e;
      changed = true;
      return { ...e, by: "agent" as const };
    });
  const out: DraftModel = {
    ...after,
    entities: st("model", after.entities),
    ...(after.layouts ? { layouts: after.layouts.map((l) => ({ ...l, entities: st(`layout:${l.id}`, l.entities) })) } : {}),
    ...(after.blocks ? { blocks: after.blocks.map((b) => ({ ...b, entities: st(`block:${b.name}`, b.entities) })) } : {}),
  };
  return changed ? out : after;
}

/** export 2D výkresu textovou cestou: porušení agenta (`bad` – export se odmítne) a text načteného souboru (`loaded` – ⚠) */
export function draftExportGuard(m: DraftModel): { bad: DraftNotesFinding[]; loaded: DraftNotesFinding[] } {
  const all = draftNotesAudit(m);
  return { bad: all.filter((f) => f.by === "agent"), loaded: all.filter((f) => f.by === "loaded") };
}

/** řádek stavu 2D výkresu: „Poznámky nad razítkem: 2/5 řádků · odkazy s popisem 1/8“ (+ nálezy agenta / načteného souboru) */
export function draftNotesLine(m: DraftModel): string {
  const items = itemsOf(m);
  const all = draftNotesAudit(m);
  const ag = all.filter((f) => f.by === "agent").length;
  const ld = all.filter((f) => f.by === "loaded").length;
  const tail = [ag ? tr("✗ porušení agenta {0}", ag) : "", ld ? tr("⚠ ze souboru {0}", ld) : ""].filter(Boolean).join(", ");
  const b = budgetOf(items);
  if (isBuilding(m)) return tr("Texty stavebního výkresu: {0} (bez limitu řádků)", items.filter((i) => i.kind === "free").length) + (tail ? ` · ${tail}` : "");
  const top = (o: OnSheets) => [...o].reduce<[string, number]>((x, y) => (y[1] > x[1] ? y : x), ["", 0]);
  const [t, l] = [top(b.lines), top(b.leaders)];
  const where = b.lines.size > 1 && sheetName(m, t[0]) ? tr(" (nejvíc list „{0}“, limit platí pro každý list)", sheetName(m, t[0])!) : "";
  return tr("Poznámky nad razítkem: {0}/{1} řádků{2} · odkazy s popisem {3}/{4}", t[1], NOTE_MAX_LINES, where, l[1], NOTE_MAX_LEADERS) + (tail ? ` · ${tail}` : "");
}
