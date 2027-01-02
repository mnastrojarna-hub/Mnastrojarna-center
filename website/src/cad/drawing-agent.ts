/**
 * Provedení textových příkazů výkresu (cad/agent-drawing.ts) nad dokumentem a textový stav výkresu pro agenty:
 * list, měřítko, pohledy, každá kóta s pohledem, duplicity, chybějící rozměry (Kontrola kót), co se nevešlo.
 * Sloučení Chytrých kót: vygenerované poznámky (`auto`) se nahradí, vlastní zůstanou; úpravy vygenerovaných kót
 * (tolerance, přípona, text) se podle klíče přenesou.
 * Příkazy pracují s aktivním listem (`výkres list N`, záložka listu ve výkresu) – viz `activeSheet`.
 */
import { sheetPlaces, sheetPlacesText } from "./w28vazba/mista-listu";
import { quiet } from "./w28hlaseni/quiet";
import { splitSuffix } from "./dim-suffix";
import { whyText } from "./w26vykres/tol-why";
import { fitPlayLines, tolCounts } from "./w26vykres/tol-count";
import { valueChanges } from "./drawing-recompute-values";
import { applyTemplate, defaultTemplateRec, deleteTemplate, findTemplate, removeTemplate, sameName, saveTemplate, settingsPersist, templateFromMeta, templatesLine, templateText, withDocTemplate, type TitleTemplateRec } from "./title-templates";
import { positionLines } from "./drawing-pos-agent";
import { bomAuto } from "./w27velky/bom-auto";
import { posCheckLine } from "./w27velky/pos-check";
import type { DrawingCmd, SheetRef, TitleField } from "./agent-drawing";
import { VIEW_CS } from "./agent-drawing";
import { yieldSectionLetter } from "./w27vykres/section-letter";
import { closeLetterGaps } from "./w28vykresy2/letters";
import { defaultDrawingOptions, holeRowText, nextDetailLabel, modelViewKey, scaleLabel, STANDARD_SCALES, viewExtent, withAnnotations, type BalloonItem, type BomItem, type DetailView, type DimAnn, type DrawingMeta, type DrawingOptions, type DrawingResult, type ModelView, type PlacedView, type RevisionItem, type ViewKey } from "./drawing";
import { onlyMoved, sameGen, type SmartDims, type SmartReport } from "./drawing-dims";
import { dimDuplicates } from "./drawing-dimdup";
import { overdeterminedChain, sameSize, toleranceCheck, type ChainMember, type RefTolDim, type TolDim } from "./drawing-functional";
import { hasDrawnSprings, threadsOfDoc } from "./drawing-doc";
import { techMarks } from "./w26vyroba/tech-table";
import { gearTableStatus } from "./drawing-geartable";
import { drawingGearTables } from "./gears/data";
import { attachLabel, dimAttachIssue, rebindDim, settleDim, userDimAttach } from "./drawing-dim-attach";
import { noteViews } from "./w27vykres/view-changes";
import { addChanges, changeText, diffAnns } from "./w27vykres/changes";
import { applyLook, defaultDimLook } from "./w27vykres/dim-look-cmd";
import { applyLay } from "./w28razitko/cmd";
import { applyFeedback } from "./w27vykres/feedback-cmd";
import { applyExtra } from "./w27vykres/extra-cmd";
import { freeMark, dimsOverIso, shapeClashes, tidyMarks } from "./w27vykres/spread";
import { angleRoom } from "./w28motor/angle-room";
import { clearHits, revealCallouts } from "./w27vykres/clear-hits";
import { clearAfterNote } from "./w28motor/after-note";
import { fullOverlaps, overlapsAll } from "./w26vykres/frame-gap";
import { crowdDetails } from "./w27vykres/detail-crowd";
import { shaftCut } from "./w27vykres/shaft-cut";
import { laidText, layoutRows, repackScaled } from "./w27vykres/rows-pack";
import { blockedText, coveredBy, roomForRows, roomText, slideTexts, smartKeys, takeOver } from "./w27vykres/neat";
import { mixedGroup, modelRaDias } from "./w28bezvykresu/dias";
import type { SheetTake } from "./w28provazani/sheet-tols";
import { sheetBehind } from "./w28bezvykresu/sheet-state";
import { tolSig } from "./w28bezvykresu/sig";
import { basisOf, orphanText, outdatedIssue, outdatedLine, pendingOf, recomputeSheet, settledText, sheetOutdated, stampBasis } from "./drawing-recompute";
import { annLabel, annList, agentToSheet, agentToView, detailSize, dimValue, findDims, findView, makeManualDim, makeMark, outsideFrame, overlappingTexts, patchAnn, resolveAnns, resolveOne, shortId, viewRangeLines, viewToAgent } from "./drawing-marks";
import { dimCheck } from "./dim-check";
import { dimCheckDetail, dimCheckLine, isMissing, itemText, missingItems, type DimReq } from "./dim-complete";
import { freeformTexts, agentSheet, dimAuxGuard, dimCheckIssues, fillDims, obliqueHoleAux, sheetDimCheck, skipCovered } from "./drawing-dimcheck";
import { asmOverallCheck, asmSheetCheck, detailIssues, sheetExtraIssues } from "./drawing-sheetcheck";
import { refIssue, refStateQuick } from "./reference/gate";
import { isControlSheet } from "./reference/print";
import { filledTwice } from "./w27vykres/fill-twice";
import { dimRuleSheetIssues } from "./drawing-dimrules";
import { centerCheck, centerIssues, centerLine } from "./drawing-centers";
import { othersText, relayoutEdited } from "./w25drwm16/tol-relayout";
import { leaderIssue } from "./drawing-notes-place";
import { makeCenterMark } from "./drawing-centers-cmd";
import { fitDeviations, fitSuffix, parseFit } from "./drawing-fits";
import { classInText, threadClassError } from "./thread-spec";
import { fmtDimTol, isAuxDim } from "./dim-tol";
import { staleKept } from "./w25drw5/stale-feature"; // vlna 25 kolo 14 (drw5): kóta smazaného prvku se nepřepojuje
import { r23KeepSuffix } from "./w25mcpx/tol-keep-mark"; // vlna 25 kolo 12 (mcpx)
import { parseTolArg, tolRuleIssues } from "./drawing-tolrules";
import { applyViewsCmd, nextViewLetter, viewsStatusLines } from "./drawing-views-agent";
import { cadLocale, dictOf, getLang, tr } from "./i18n";
import { applyGeneralTol, applyTitleFields, titleRevisionCheck, titleStatusLines, titleValueProblem, type TitleCmdField } from "./agent-title";
import { generalTolFields, inheritTitle, parseGeneralTol } from "./title-block";
import { loadSettings } from "./settings";
import { MATERIALS, sheetMaterial } from "../lib/mesh-metrics";
import { withDesignation } from "./material-designation";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc, type Vec2, type Vec3 } from "./types";
import { freezeAnnNos, keepOrder } from "./w25e/ann-ids"; // vlna 25 kolo 5: stálá id poznámek (a1…)
import { drawingKey, drawingLabel, drawingSets, drawingsLine, inDrawing, nextDrawingName, resolveDrawing, setSheets, sheetCount, sheetPos } from "./drawing-sets";
import type { DrawingExportResult } from "./drawing-export";
import { issueLine, issuesOf, warningIssue, type DrawingIssue } from "./drawing-issues";
import { SECTION_AXIS, sectionAt, sectionCoord, sectionStatusText, sectionText } from "./drawing-section";
import { pickSection } from "./w25fronta18/section-pick";
import { pmiMarksOf, zoneLegendLines } from "./pmi-marks";
import { dimLegendLines } from "./dim-source";
import { calloutMarked, carryQ } from "./w25drw/carry-q"; // vlna 25 kolo 11 (drw): „?“ R23 přežije přegenerování
import { isSideLine, trimNoteDots, auditDoc, auditItems, classifyNote, lostTokens, noteBody, withoutGenerated, TITLE_DATA_CMD, findingLevel, freeTextLines, freeTextList, isFreeAnn, LEADER_MAX_CHARS, limitHint, lineCount, linesOf, mainSheet, newAgentFindings, NOTE_MAX_LEADERS, NOTE_MAX_LINES, notesBudgetLine, noteStyle, orderedSheets, stampOrigin, TEXT_MAX_H, titleDataLabel, TITLE_VALUE_MAX, titleHint, type AuditFinding, type AuditInput, type GenLine, type NoteClass } from "./drawing-notes-rules";
import { formNotesOfDoc } from "./drawing-doc";
import { draftNotesAudit } from "./draft/agent-notes";
import { loadedDraftText } from "./draft/notes-sort";
import type { DraftModel } from "./draft/model";
import { CodedError, scopedText } from "./engine/codes";
import { issueSheet, modelId, nextRev as nextRevOf, sheetIssueLine, sheetState, staleSheetText, withdrawIssue, withdrawnTrace, withdrawnTraceText } from "./doc-outputs";
import { asmWeldIssues } from "./asm-weld-check";
import { confirmTitleKeys, prefDefaultKeys } from "./w25g/title-defaults";
import { withGeneral } from "./w25g/title-general";
import { asksTitle } from "./w26vykres/proposals";
import { relayout } from "./w26vykres/relayout";
import { hasSubs, levelExtras, switchSheets } from "./w26podsestavy/bom-level";
import { keepTolerances, mayKeep, pairs } from "./w28audit/keep-tolerance";
import { rangesText } from "./drawing-balloons";
import { dimMark, markFilled, marksLegend } from "./w25g/fill-mark";
import { dropSmartDupes } from "./w25mcpd17/smart-dup"; // kolo 17 (mcpd, AG17-04)
import { dropOrdinateDupes } from "./w28motor/ordinate-rows";

export { annLabel, dimValue, findDims } from "./drawing-marks";

export type SmartResult = DrawingResult & { smart?: SmartDims };
export type DrawingCompute = (doc: CadDoc, meta: DrawingMeta, opts: Partial<DrawingOptions>) => Promise<SmartResult>;
/**
 * Údaje, které zná jen aplikace: hmotnost (výsledek stavby), kusovník a pozice komponent sestavy – jako výkresové prostředí.
 * `partDrawings` = vyráběné díly sestavy, jejichž kopie v sestavě je starší, ale díl v záložce výkres má (vlna 22, bod 22g):
 * R22 je nepočítá jako „bez výkresu“ – rada je obnovit kopii. `staleCopies` = texty zastaralých kopií (asm-refresh
 * `staleCopyText`): otevřený bod stavu výstupu (R21) – soubor sestavy nese údaje z vložení, není HOTOVO (vlna 24 kolo 4, int3).
 * `failed` = prvky historie, které se při stavbě nepostavily (✗ feature.failed – otevřený bod výstupu R21, kolo 6 R4O1-17).
 */
export type DrawingExtras = {
  massKg?: number;
  /** N20-11: hmotnost z předpokládané hustoty (označení bez třídy) – do razítka nejde, protokol předlohy ji uvede s poznámkou */
  massAssumedKg?: number;
  /** N20-11: sestava – díly, kvůli nimž je hmotnost jen předpokládaná */
  massOpen?: string;
  bom?: BomItem[];
  balloons?: BalloonItem[];
  /** V26-11: úroveň, na které jsou `bom` a `balloons` (přepínač okna); `atLevel` = kusovník a pozice na zvolené úrovni listu */
  level?: import("./w26podsestavy/bom-level").BomLevel;
  atLevel?: (l: import("./w26podsestavy/bom-level").BomLevel) => import("./w26podsestavy/bom-level").LevelSet;
  /** V26-11: sestava v záložce podle názvu a otisku kopie (připojení listů podsestav) */
  subOf?: import("./w26podsestavy/sub-sheets").SubLookup;
  partDrawings?: string[];
  staleCopies?: string[];
  failed?: { name: string; error: string }[];
  /** další otevřené body z ⚠ prvků (kolo 17 S17-11 – svar bez opory; w25shdx17/feature-open.ts) */
  open?: string[];
  /** díl v záložce podle názvu (rada `sestava obnovit` u zastaralé kopie v otevřených bodech sestavy) */
  partOf?: import("./asm-refresh").PartLookup;
  /** nálezy značek svarů sestavy včetně dotyku v jádře (vlna 24, kolo 6 – asm-weld-check.ts) – otevřené body výstupu */
  weldIssues?: string[];
  /** vzdálenost těles v jádře hostitele (okno: `cad.clearance`) – dotyk komponent spoje, když nálezy nejsou spočtené předem */
  weldClearance?: import("./asm-weld-check").WeldClearance;
};
/** `partHasDrawing` pro kontrolu listu sestavy (B08 / R22) z doplňků hostitele */
export const partDrawingOf = (extras: Pick<DrawingExtras, "partDrawings"> | undefined) => (name: string) => !!extras?.partDrawings?.includes(name);
/**
 * Prostředí příkazů výkresu v aplikaci: doplňky razítka a otevřené záložky (pro „výkres model "záložka"“);
 * `referenceDims` = tolerované kóty předlohy (výtah z DWG/DXF/PDF – balík předlohy) pro `výkres kontrola tolerancí`.
 */
/**
 * `input` = soubor vstupů hostitele podle názvu (CLI `--files`, HTTP `body.files`, připojené soubory konzole) – logo razítka
 * a šablony hlavičky názvem souboru i bez prohlížeče (vlna 22, bod 22j)
 */
export type DrawingEnv = { extras?: (doc: CadDoc) => DrawingExtras; tabs?: () => { title: string; doc: CadDoc }[]; referenceDims?: (doc: CadDoc) => RefTolDim[]; input?: (name: string) => Promise<{ name: string; bytes: Uint8Array } | null>; /** texty zadání zakázky (vlna 26, V26-05) */ brief?: () => Promise<string[]> };

/** číslo do protokolu: na setiny, desetinná čárka podle jazyka (EN 6.8, CS / DE 6,8) */
const fmtN = (n: number) => String(Math.round(n * 100) / 100).replace(".", getLang() === "en" ? "." : ",");
/** rozměr na tisíciny (hodnoty kót – B7) */
const fmtN3 = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
/** číslo na 3 desetinná místa s oddělovačem jazyka (protokol) */
const fmtN3L = (n: number) => String(Math.round(n * 1000) / 1000 || 0).replace(".", getLang() === "en" ? "." : ",");
/** desetinná místa tolerance v zápisu jazyka (cs/de „0,005“, en „0.005“) – lícování (H7, g6) zůstávají */
export const localDecimals = (t: string) => {
  const sep = (1.5).toLocaleString(cadLocale()).includes(",") ? "," : ".";
  return t.replace(/(\d)[.,](\d)/g, `$1${sep}$2`);
};
/** název pohledu; pohled dalšího modelu na listu (`m:<id>`) názvem modelu z voleb listu */
const VIEW_NAME = (k: string, o?: Partial<DrawingOptions>) =>
  k.startsWith("m:") ? (o?.models?.find((m) => modelViewKey(m.id) === k)?.name ?? k) : k.startsWith("aux:") ? tr("pohled {0}", k.slice(4)) : k.startsWith("cut:") ? tr("řez {0}–{0}", k.slice(4)) : tr(k === "section" ? "řez" : k === "sheet" ? "list" : VIEW_CS[k as keyof typeof VIEW_CS] ?? k);

/**
 * Tabulka děr textem (15. vlna, B9): jen díry – konkávní válcové plochy; vnější válce soustruženého dílu se nevypisují. Řádek
 * = jedna díra („A1 M8 Ø6,8 ⌴Ø20 [0; 60]“), pohled tabulky (díry s osou ve směru pohledu) a díry s jinou osou, které v ní nejsou.
 */
function holeTableLine(res: DrawingResult, o?: Partial<DrawingOptions>): string {
  const info = res.holeTableInfo;
  const other = info?.other.length ? info.other.map((h) => tr("Ø{0} osa {1}", fmtN(h.d), h.axis)).join(", ") : "";
  const view = info ? VIEW_NAME(info.view, o) : "";
  if (res.holes?.length) {
    const rows = res.holes.map((h) => `${h.tag} ${h.thread ? `${h.thread} Ø${fmtN(h.d)}${(h.steps ?? []).map((x) => ` ⌴Ø${fmtN(x)}`).join("")}` : holeRowText(h, fmtN)} [${fmtN(h.x)}; ${fmtN(h.y)}]`).join(" · ");
    return tr("Tabulka děr (pohled {0}, {1}): {2}", view, res.holes.length, rows) + (other ? tr(" · díry s jinou osou nejsou v tabulce ({0}): {1}", info!.other.length, other) : "");
  }
  if (other) return tr("Tabulka děr: v pohledu {0} žádná díra s osou ve směru pohledu; díry s jinou osou ({1}): {2} – přidejte pohled ve směru jejich osy", view, info!.other.length, other);
  return tr("Tabulka děr: žádné díry (vnější válce – hřídel, osazení – se nevypisují)");
}

// ---------------------------------------------------------------- aktivní list (textové příkazy ↔ výkresové prostředí)

export { splitSuffix };
let activeId: string | null = null;
const activeSubs = new Set<(id: string | null) => void>();
/**
 * Aktivní list výkresu (id listu): nastaví ho `výkres list N` / nový list a přepnutí záložky listu ve výkresu. Příkazy výkresu
 * pracují s ním a výkres se otevře na něm. Neznámé id (jiný dokument) = první list.
 */
export const activeSheet = {
  get: () => activeId,
  set(id: string | null, notify = true) {
    if (id === activeId) return;
    activeId = id;
    if (notify) for (const f of activeSubs) f(id);
  },
  subscribe(f: (id: string | null) => void) {
    activeSubs.add(f);
    return () => void activeSubs.delete(f);
  },
};
/** index aktivního listu v dokumentu (neznámý → 0) */
export function activeSheetIndex(doc: CadDoc): number {
  const i = doc.drawings?.findIndex((s) => s.id === activeId) ?? -1;
  return i >= 0 ? i : 0;
}
/** popis listu „2 „Detail““ (číslo listu v jeho výkresu) */
const sheetName = (doc: CadDoc, i: number) => `${sheetPos(doc, i).pos + 1} „${doc.drawings?.[i]?.name ?? tr("List {0}", i + 1)}“`;
/**
 * Přehled listů aktivního výkresu: „Listy (2): 1 „List 1“ A3 · 2 „Detail“ auto (aktivní)“; u více výkresů s názvem výkresu
 * a přehledem výkresů (cad/drawing-sets.ts).
 */
export function sheetsLine(doc: CadDoc, active = activeSheetIndex(doc)): string {
  const list = doc.drawings ?? [];
  if (!list.length) return tr("Listy: zatím žádný (první vznikne příkazem výkresu)");
  const set = setSheets(doc, active);
  const line = tr("Listy ({0}): {1}", set.length, set.map((i) => `${sheetName(doc, i)} ${String((list[i].options as Partial<DrawingOptions>).sheet ?? "auto")}${i === active ? tr(" (aktivní)") : ""}`).join(" · "));
  const sets = drawingSets(doc);
  return sets.length > 1 ? `${drawingsLine(doc, active)}\n${tr("Výkres „{0}“ – {1}", sets.find((x) => x.sheets.includes(active))?.name ?? "", line)}` : line;
}
/** List aktivního výkresu podle čísla (od 1) nebo názvu → index v doc.drawings – chyba se seznamem listů. */
/**
 * Automatický název listu kusovníku a technických podmínek v kterémkoli jazyce: skript anglické konzole najde list i v českém
 * rozhraní, kde vznikl s českým názvem (vlna 26, N19-19a).
 */
function isAutoSheetName(s: { options?: unknown }, ref: string): boolean {
  const o = (s.options ?? {}) as Partial<DrawingOptions>;
  const key = o.techOnly ? "Technické podmínky" : o.bomOnly ? "Kusovník" : null;
  return !!key && (["cs", "en", "de"] as const).some((l) => (dictOf(l)?.[key] ?? key).toLowerCase() === ref.trim().toLowerCase());
}

export function resolveSheet(doc: CadDoc, ref: SheetRef): number {
  const list = doc.drawings ?? [];
  const set = list.length ? setSheets(doc, activeSheetIndex(doc)) : [];
  const i = typeof ref === "number" ? (set[ref - 1] ?? -1) : (set.find((k) => list[k].name.toLowerCase() === ref.trim().toLowerCase()) ?? set.find((k) => isAutoSheetName(list[k], ref)) ?? -1);
  if (i >= 0 && i < list.length) return i;
  throw new Error(tr("list {0} neexistuje – {1}; nový list: výkres list nový \"název\"", typeof ref === "number" ? ref : `„${ref}“`, sheetsLine(doc)));
}

/** Volby nového výkresu: Chytré kóty (uložené výkresy si ponechají svůj režim kót; makeDrawing má dál výchozí „auto“). */
export const NEW_DRAWING_OPTIONS: DrawingOptions = { ...defaultDrawingOptions, dimensions: "smart" };

/**
 * Předvolby nového listu z Nastavení → Výkres (B55): formát (mimo „auto“), systém promítání, autor a nepředepsané
 * tolerance. Prázdné hodnoty se nepřenáší – výrobní požadavek na výkrese je jen ten, který uživatel zadal.
 */
export function sheetPrefs(): { options: Partial<DrawingOptions>; meta: { author?: string; tolerance?: string; roughness?: string; edges?: string } } {
  const s = loadSettings();
  const options: Partial<DrawingOptions> = {};
  if (s.sheet && s.sheet !== "auto") options.sheet = s.sheet;
  if (s.projection === "A" || s.projection === "E") options.projection = s.projection;
  const meta: { author?: string; tolerance?: string; roughness?: string; edges?: string } = {};
  if (s.author?.trim()) meta.author = s.author.trim();
  if (s.tolerance?.trim()) meta.tolerance = s.tolerance.trim();
  // R9a (vlna 24): obecná drsnost a hrany z Nastavení firmy do hlavičky nového listu
  if (s.roughness?.trim()) meta.roughness = s.roughness.trim();
  if (s.edges?.trim()) meta.edges = s.edges.trim();
  return { options, meta };
}

/** Volby nového listu: Chytré kóty + předvolby z Nastavení. */
export const newSheetOptions = (): DrawingOptions => ({ ...NEW_DRAWING_OPTIONS, balance: true, views: { ...defaultDrawingOptions.views }, details: [], ...sheetPrefs().options, ...((l) => (l ? { dimLook: l } : {}))(defaultDimLook()) }) as DrawingOptions;

/** Údaje razítka nového listu BEZ pojmenované šablony hlavičky: dokument + Nastavení → Výkres (i pro `výkres hlavička žádná`). */
export function newSheetTitle(doc: CadDoc): Record<string, unknown> {
  const pm = sheetPrefs().meta;
  // vlna 25 kolo 7 (qr): buňky vyplněné z Nastavení firmy se pamatují jako výchozí – k potvrzení (w25g/title-defaults.ts)
  const pref = prefDefaultKeys(pm);
  return withGeneral({ name: doc.name, number: doc.props?.number ?? "", author: doc.props?.author || pm.author || "", revision: doc.props?.revision ?? "", tolerance: pm.tolerance ?? "", ...(pm.roughness ? { roughness: pm.roughness } : {}), ...(pm.edges ? { edges: pm.edges } : {}), ...(pref.length ? { prefDefaults: pref } : {}), ...defaultTemplate() }, doc);
}

/** Nový list s výchozími volbami (Chytré kóty, předvolby z Nastavení). */
export function newSheet(doc: CadDoc, n = 1): DrawingDoc {
  return {
    id: uid(),
    name: tr("List {0}", n),
    options: newSheetOptions() as unknown as Record<string, unknown>,
    meta: withDefaultTitle(newSheetTitle(doc)),
    annotations: [],
  };
}

/** výchozí pojmenovaná šablona hlavičky z Nastavení (logo, firma, druh razítka …) na údaje nového listu (vlna 22, bod 22j) */
function withDefaultTitle(meta: Record<string, unknown>): Record<string, unknown> {
  const rec = defaultTemplateRec();
  if (rec) applyTemplate(meta, rec);
  return meta;
}

/** šablony hlavičky z Nastavení, které listy dokumentu používají (`titleTpl`), se zkopírují do dokumentu (jdou s ním dál) */
export function syncDocTemplates(doc: CadDoc): void {
  for (const s of doc.drawings ?? []) {
    const n = (s.meta as Partial<DrawingMeta>).titleTpl;
    if (!n || doc.titleTemplates?.some((t) => sameName(t.name, n))) continue;
    const hit = findTemplate(doc, n);
    if (hit) doc.titleTemplates = withDocTemplate(doc, hit.rec).titleTemplates;
  }
}

/** šablona razítka nových listů z Nastavení (výchozí ISO 7200 se do listu nezapisuje) */
function defaultTemplate(): { template?: string } {
  const t = loadSettings().titleTemplate;
  return t && t !== "iso7200" ? { template: t } : {};
}

/**
 * Další výkres dílu (tlačítko Nový výkres, `výkres nový`): sada listů s názvem „Výkres N“ (nebo `name`) a s listem 1 –
 * vrací dokument, id nového listu (otevře se na něm) a název. Díl bez výkresu dostane první výkres.
 */
export function addDrawing(doc: CadDoc, name?: string): { doc: CadDoc; sheetId: string; name: string } {
  const has = !!doc.drawings?.length;
  const n = name?.trim() || (has ? nextDrawingName(doc) : tr("Výkres 1"));
  if (drawingSets(doc).some((x) => x.name.toLowerCase() === n.toLowerCase())) throw new Error(tr("výkres „{0}“ už existuje – {1}", n, drawingsLine(doc)));
  const s = inDrawing(newSheet(doc, 1), !has && n === tr("Výkres 1") ? "" : n);
  return { doc: { ...doc, drawings: [...(doc.drawings ?? []), s] }, sheetId: s.id, name: n };
}

/** Volby listu (doplněné o výchozí). */
export function sheetOptions(s: DrawingDoc): DrawingOptions {
  const o = s.options as Partial<DrawingOptions>;
  return { ...defaultDrawingOptions, ...o, views: { ...defaultDrawingOptions.views, ...(o.views ?? {}) } };
}

/** Označení materiálu do razítka jako ve výkresovém prostředí (vlastní označení, jinak třída materiálu; sestava dle kusovníku). */
export const materialLabel = (doc: CadDoc) => (doc.kind === "assembly" ? tr("dle kusovníku") : doc.materialName?.trim() || sheetMaterial((MATERIALS.find((m) => m.id === doc.material) ?? MATERIALS[0]).label));

/**
 * Údaje razítka pro výpočet výkresu z dokumentu (jako výkresové prostředí): materiál, závity, číslo listu, dnešní datum,
 * kusovník (podle volby listu) a pozice komponent z `extras`.
 */
export function sheetMeta(doc: CadDoc, s: DrawingDoc, idx = 0, extras?: DrawingExtras): DrawingMeta {
  // kolo 5 (bypass-F2): údaje generátoru (poznámky k plechu, popisy ploch, kusovník, svary …) z uložených údajů listu se neberou –
  // spočítá je jádro / tato funkce z modelu; jinak by je JSON dokument agenta podvrhl mimo kontrolu textu
  const m = withoutGenerated(s.meta as Record<string, unknown>) as Partial<DrawingMeta>;
  const o = s.options as Partial<DrawingOptions>;
  const lv = levelExtras(extras, o); // V26-11: kusovník a pozice na úrovni zvolené listem
  return {
    ...m,
    name: m.name || doc.name,
    material: materialLabel(doc),
    date: m.date || new Date().toLocaleDateString(cadLocale()),
    threads: threadsOfDoc(doc),
    // číslo listu v jeho výkresu (razítko „List 1/2“); list mimo dokument (ještě neuložený první list) = idx
    ...(doc.drawings?.[idx] ? { sheetIndex: sheetPos(doc, idx).pos + 1, sheetCount: sheetPos(doc, idx).count } : { sheetIndex: idx + 1, sheetCount: Math.max(1, doc.drawings?.length ?? 1) }),
    ...(extras?.massKg !== undefined ? { massKg: extras.massKg } : {}),
    ...(asksTitle(s) ? { ask: true as const } : {}), // vlna 26 (V26-06)
    ...(lv.bom?.length && o.bomTable !== false ? { bom: lv.bom } : {}),
    ...(lv.balloons?.length ? { components: lv.balloons } : {}),
    // revize modelu do patičky razítka a metadat PDF / DXF (vlna 22, bod 20 – cad/doc-outputs.ts); 2D výkres ji nemá
    ...(doc.kind !== "draft" ? { modelRev: modelId(doc).rev } : {}),
    // popisy ploch a oblastní úpravy z modelu (vlna 23, R2 / R3) – součást údajů listu (paměť výpočtu listu je rozliší)
    ...(pmiMarksOf(doc).length ? { pmi: pmiMarksOf(doc) } : {}),
    // R23 (vlna 25): legenda a tabulka kót k potvrzení zákazníkem („45?“) – z dokumentu, ne z uložených údajů listu
    ...(dimLegendLines(doc, s.id).length ? { dimLegend: dimLegendLines(doc, s.id) } : {}),
  };
}

/**
 * Sloučí vygenerované Chytré kóty do poznámek listu. `force` = přegenerovat (i smazané vygenerované); jinak jen když se
 * změnil model nebo rozvržení (`smartGen`). Vrátí null, když není co měnit.
 */
/**
 * `userLost` = vygenerované kóty s úpravou uživatele (tolerance, uložení, přípona, revize), jejichž klíč nová generace nezná
 * a které se nezachovaly – úprava zmizí (zkouška 959: díly vložené do sestavy mají nová id prvků); volající ji ohlásí ⚠.
 */
export function mergeSmart(ann: DrawingAnnotation[], opts: Partial<DrawingOptions>, smart: SmartDims, force = false, /** kolo 17 (mcpd, AG17-04): pohledy listu – nová generace nezdvojí vlastní kótu */ views?: readonly PlacedView[]): { annotations: DrawingAnnotation[]; gen: string; userLost?: number } | null {
  const off = new Set(force ? [] : (opts.smartOff ?? []));
  const old = new Map(ann.filter((a) => a.auto).map((a) => [a.auto!, a]));
  const user = ann.filter((a) => !a.auto);
  // vlastní kóta, která nahradila vygenerovanou a po změně modelu na geometrii nesedí, ji nezastupuje: vygenerovaná se vrátí,
  // jinak by listu rozměr chyběl a export by se odmítl; potvrzením (`výkres upravit aN …`) ji zase převezme
  const loose = new Set(views && user.some((a) => (a as { covers?: string[] }).covers?.length) ? userDimAttach([...views], user).map((x) => x.ann.id) : []);
  for (const a of user) if (loose.has(a.id)) for (const k of (a as { covers?: string[] }).covers ?? []) off.delete(k);
  // stejný model a rozvržení: jen potvrzená vlastní kóta si vygenerovanou zase převezme
  if (!force && sameGen(opts.smartGen, smart.gen) && !(views && ann.some((a) => a.auto && off.has(a.auto)))) return null;
  // posunutý pohled: řady kót jsou vůči pohledu, zůstanou, jak je list srovnal. Nová generace o doplněných kótách neví
  // a položila by se na ně (LT28-19, polovina kola: posun levého pohledu → 10 překryvů v řezu)
  if (!force && onlyMoved(opts.smartGen, smart.gen) && !loose.size) {
    const keys = new Set(smart.annotations.map((a) => a.auto!).filter((k) => !off.has(k)));
    if (keys.size && keys.size === old.size && [...keys].every((k) => old.has(k))) return { annotations: ann, gen: smart.gen };
  }
  let gen = smart.annotations
    .filter((a) => !off.has(a.auto!))
    .map((a) => {
      const o = old.get(a.auto!);
      if (!o || o.type !== a.type) return a;
      const keep = { ...a, id: o.id, ...(typeof o.no === "number" ? { no: o.no } : {}) } as DrawingAnnotation; // vlna 25 kolo 5: id aN zůstává
      if (keep.type === "dim" && o.type === "dim") {
        // přenese se jen úprava uživatele (tolerance) – ne přípona, kterou stará kóta měla vygenerovanou (stoupání, závorka)
        const user = splitSuffix(o).user;
        if (user) {
          const n = splitSuffix(keep);
          keep.suffix = `${n.head}${user}${n.tail}`;
        }
        if (o.text !== undefined && o.text !== keep.text) keep.text = o.text;
        // R11: třída závitu změněná uživatelem (výkres tolerance M8 5H) zůstane i po přegenerování
        if (o.prefix === "M" && keep.prefix === "M") {
          const oc = classInText(splitSuffix(o).head);
          const nc = classInText(splitSuffix(keep).head);
          if (oc && nc && oc !== nc) keep.suffix = (keep.suffix ?? "").replace(`-${nc}`, `-${oc}`);
          else if (oc && !nc) {
            const n = splitSuffix(keep);
            keep.suffix = `${n.head}-${oc}${n.user}${n.tail}`;
          }
        }
        // R13: strukturovaná tolerance kóty (cad/dim-tol.ts) jde s kótou
        if (o.tolerance && !keep.tolerance) keep.tolerance = o.tolerance;
        // vlna 27 (VM27-06): druh kóty, desetinná místa a vlastní předpona zůstanou i po změně modelu
        if (o.role) keep.role = o.role;
        // závorka pomocné kóty přidaná až po generování (řetězec 8 + 50 + 58, `výkres upravit aN pomocná=ano`) zůstane
        if (o.paren !== undefined) {
          const own = o.paren === isAuxDim(keep) ? keep : (patchAnn({ ...keep, auto: undefined } as DrawingAnnotation, { aux: o.paren }) as typeof keep);
          keep.prefix = own.prefix;
          keep.suffix = own.suffix;
          keep.paren = o.paren;
        }
        if (o.places !== undefined) keep.places = o.places;
        if (!keep.prefix && o.prefix && !/^\(?(\d+×\s*)?[MØR□]?$/.test(o.prefix)) keep.prefix = o.prefix;
      }
      if (keep.type === "callout" && o.type === "callout" && o.tol) keep.tol = o.tol;
      // ruční poloha (odsazení / posun) vygenerované kóty a popisu přežije přegenerování po změně modelu (vlna 22, bod 17)
      if (o.placed === "user") keepPlacement(keep, o);
      else if (o.placed === "pack") keepRow(keep, o);
      if (o.placed === "pack" && keep.type === "dim") keep.pack = o.pack;
      // revize (trojúhelník) a zobrazení úchylek uložení zůstávají u přegenerované kóty
      if (o.rev) keep.rev = o.rev;
      if (o.tolShow) keep.tolShow = o.tolShow;
      return carryQ(o, keep); // vlna 25 kolo 11 (drw): „?“ R23 popisu (doplní zákazník / odhad) zůstane
    });
  // táž poloha vygenerovaná dvakrát v jednom pohledu (řada od osy i od kraje): na list jen jednou, přednost má kóta bez závorky
  gen = gen.filter((a, i) => a.type !== "dim" || !a.auto || !gen.some((b, j) => j !== i && b.type === "dim" && b.auto === a.auto && b.view === a.view && b.kind === a.kind && (Number(isAuxDim(b)) - Number(isAuxDim(a)) || j - i) < 0));
  gen = dropOrdinateDupes(gen, user); // MO28-29: rozměr už nese souřadnicová řada
  gen = dropSmartDupes(gen, user.filter((a) => !loose.has(a.id) || !(a as { covers?: string[] }).covers?.length), new Set(old.keys()), views); // kolo 17 (mcpd, AG17-04): w25mcpd17/smart-dup.ts
  // vygenerovaná kóta s úpravou uživatele (tolerance, revize), která se tentokrát nevešla, zůstane (souřadnice pohledu jdou s ním)
  const dropped = new Set(smart.report.dropped ?? []);
  const have = new Set(gen.map((a) => a.auto));
  const kept0 = ann.filter((a) => a.auto && dropped.has(a.auto) && !have.has(a.auto) && !off.has(a.auto) && userEdited(a));
  // vlna 25 kolo 14 (drw5): popis smazaného prvku s úpravou uživatele (H7, „?“) zůstane jako zastaralý (⚠), ne tiše pryč
  const kept = [...kept0, ...staleKept(ann, have, userEdited, kept0)];
  const userLost = force ? 0 : ann.filter((a) => a.auto && !have.has(a.auto) && !off.has(a.auto) && !kept.some((k) => k.id === a.id) && userEdited(a)).length;
  const merged = keepOrder(ann, [...user, ...gen, ...kept], true);
  return { annotations: views ? repackScaled(views, merged) : merged, gen: smart.gen, ...(userLost ? { userLost } : {}) };
}

/** varování listu: ruční úpravy vygenerovaných kót se nepodařilo přiřadit (do protokolu ⚠ drawing.warning) */
export const lostEditsText = (n: number) => tr("{0} ručních úprav kót se nepodařilo přiřadit – kóty se přegenerovaly bez nich (tolerance, uložení, přípony)", n);

/**
 * Ruční poloha staré vygenerované kóty / popisu přenesená na novou (vlna 22, bod 17): délková kóta odsazení (znaménko strany
 * podle nové kóty), průměr / poloměr / úhel směr a odsazení, souřadnicová posun textu, popis koleno. Měřené body jsou nové.
 */
function keepPlacement(keep: DrawingAnnotation, o: DrawingAnnotation) {
  keep.placed = "user";
  if (keep.type === "dim" && o.type === "dim") {
    const k = keep as Record<string, unknown>;
    const q = o as Record<string, unknown>;
    if (typeof q.offset === "number" && typeof k.offset === "number") k.offset = "ang" in q || (k.offset as number) === 0 ? q.offset : Math.sign(k.offset as number) * Math.abs(q.offset as number);
    if (typeof q.ang === "number" && "ang" in k) k.ang = q.ang;
    if (typeof q.jog === "number") k.jog = q.jog;
  } else if (keep.type === "callout" && o.type === "callout") keep.at = o.at;
}

/** řada, kterou kótě dalo dokótování, zůstane, dokud se nezmění měřená místa (strana i konce vynášecích čar patří k řadě) */
function keepRow(keep: DrawingAnnotation, o: DrawingAnnotation) {
  if (keep.type === "callout" && o.type === "callout" && keep.view === o.view && keep.lines[0] === o.lines[0]) return void Object.assign(keep, { tip: o.tip, at: o.at, placed: "pack" });
  if (keep.type !== "dim" || o.type !== "dim" || keep.kind !== o.kind || keep.view !== o.view || (keep.kind !== "horizontal" && keep.kind !== "vertical")) return;
  const [n, q] = [keep, o] as unknown as { a: Vec2; b: Vec2; offset: number; jog?: number }[];
  const i = keep.kind === "horizontal" ? 0 : 1;
  const [x, y] = [n, q].map((d) => [d.a[i], d.b[i]].sort((s, t) => s - t));
  if (Math.abs(x[0] - y[0]) > 1e-3 || Math.abs(x[1] - y[1]) > 1e-3) return;
  Object.assign(n, { a: q.a, b: q.b, offset: q.offset, placed: "pack" });
  if (q.jog === undefined) delete n.jog;
  else n.jog = q.jog;
}

/** vygenerovaná poznámka s úpravou uživatele (tolerance / přípona, vlastní text, revize, zobrazení úchylek, ruční poloha) */
export function userEdited(a: DrawingAnnotation): boolean {
  if (a.rev || a.tolShow || a.placed === "user" || a.role || a.places !== undefined) return true;
  if (a.type === "dim") return !!a.tolerance || !!splitSuffix(a).user.trim() || a.text !== undefined;
  return a.type === "callout" && (!!a.tol?.trim() || calloutMarked(a));
}

// ---------------------------------------------------------------- funkční rozměry a kontrola tolerancí (B8, 5.3)

type DimA = Extract<DrawingAnnotation, { type: "dim" }>;
/** vygenerovaná kóta uzavřeného řetězu rotačního dílu (článek `len:c:` nebo celková délka `len:all`) */
const isChainDim = (a: DrawingAnnotation): a is DimA => a.type === "dim" && !!a.auto && (a.auto.startsWith("len:c:") || a.auto === "len:all");
/** rozměry řetězu v pohledu `view` (hodnota, nese-li toleranci) – přeurčený řetěz (B8) */
function chainMembers(views: PlacedView[], anns: DrawingAnnotation[], view: string): ChainMember[] {
  return anns.filter((a): a is DimA => isChainDim(a) && a.view === view).map((a) => ({ value: dimValue(views, a), tol: !!a.tolerance || !!splitSuffix(a).user.trim() }));
}

/** doplněk řádku „✓ Chytré kóty …“: funkční rozměry a způsob kótování poloh děr podle pohledů */
function smartExtras(o: DrawingOptions, rep: SmartReport): string {
  const parts: string[] = [];
  if (o.dimFunctional?.length) parts.push(tr("funkční {0}", o.dimFunctional.map(fmtN3).join(", ")));
  const hm = Object.entries(rep.holeMode ?? {}).filter(([, m]) => m !== "edges");
  if (hm.length) parts.push(tr("polohy děr {0}", hm.map(([k, m]) => `${m === "ordinate" ? tr("souřadnicově") : tr("tabulkou děr")} (${VIEW_NAME(k, o)})`).join(", ")));
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}

/**
 * `výkres kontrola tolerancí` (5.3): funkční rozměry listu (kótovat … funkční …) a tolerované kóty předlohy (`ref`)
 * musí být na listu kótou s tolerancí. Řádky protokolu (⚠ / ✓ a seznam) a hlášení `drawing.tolerance-missing`.
 */
export function tolCheckLines(views: PlacedView[], anns: DrawingAnnotation[], o: Partial<DrawingOptions>, refDims: RefTolDim[] | null = null): { lines: string[]; issues: DrawingIssue[] } {
  // null = předloha není připojena (výtah kót předlohy dodá balík předlohy) – kontrolují se jen funkční rozměry
  const ref = refDims ?? [];
  const dims: TolDim[] = anns.flatMap((a, i): TolDim[] => {
    if (a.type === "dim" && a.kind !== "angle") return [{ id: shortId(i, anns), label: annLabel(views, a), value: dimValue(views, a), view: a.view, tolerance: (a.tolerance ? fmtDimTol(a.tolerance) : "") || splitSuffix(a).user.trim() || (a.text && /[±+\-]\d|[A-Za-z]{1,2}\d/.test(a.text) ? a.text : ""), reference: a.prefix === "(", dia: a.kind === "diameter" || a.kind === "radius" || /^[ØM]/.test(a.prefix ?? "") }];
    if (a.type === "callout") {
      const m = /[ØM](\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "");
      return m ? [{ id: shortId(i, anns), label: annLabel(views, a), value: Number(m[1].replace(",", ".")), view: a.view, tolerance: a.tol ?? "", reference: false, dia: true }] : [];
    }
    return [];
  });
  const rows = toleranceCheck(dims, o.dimFunctional ?? [], ref);
  const at = (d: TolDim) => `${d.id} ${d.label} (${VIEW_NAME(d.view, o)})`;
  if (!rows.length) {
    // N22-05 (vlna 26): prázdný rozsah není úspěch – list s tolerovanými kótami, které nejsou označené jako funkční, dřív
    // dostal „✓ … není co kontrolovat“ a vypadalo to, že tolerance prošly kontrolou. Teď ℹ s počty a id tolerovaných kót.
    const tol = dims.filter((d) => !d.reference && d.tolerance);
    if (tol.length)
      return { lines: [tr("ℹ kontrola tolerancí: rozsah kontroly je prázdný – funkčních rozměrů 0, tolerovaných kót na listu {0}: {1}; tyto kóty se NEKONTROLOVALY (nejsou označené jako funkční – kótovat … funkční …) a tolerované kóty předlohy nejsou připojené", tol.length, tol.slice(0, 12).map(at).join(", ") + (tol.length > 12 ? " …" : "")), tolCounts(dims, rows), ...fitPlayLines(dims, at)], issues: [] };
    return { lines: [tr("✓ kontrola tolerancí: list nemá funkční rozměry (kótovat … funkční …) ani tolerované kóty předlohy – není co kontrolovat")], issues: [] };
  }
  const issues: DrawingIssue[] = [];
  const body = rows.map((r) => {
    const what = r.kind === "functional" ? tr("funkční") : tr("předloha {0}", r.expect ?? "");
    const real = r.dims.filter((d) => !d.reference);
    let text: string;
    if (r.status === "ok") return `  ✓ ${fmtN3(r.value)} ${what}: ${real.filter((d) => d.tolerance).map(at).join(", ")}`;
    if (r.status === "missing-dim") text = tr("{0} ({1}): na listu není kóta s touto hodnotou – doplňte ji (kótovat / výkres kóta …)", fmtN3(r.value), what);
    else if (r.status === "reference") text = tr("{0} ({1}): na listu jen pomocná kóta {2} – výkres tolerance {0} … ji převede na funkční", fmtN3(r.value), what, r.dims.map(at).join(", "));
    else text = tr("{0} ({1}): kóta bez tolerance {2} – výkres tolerance {3} …", fmtN3(r.value), what, real.map(at).join(", "), real[0].id);
    issues.push({ level: "warn", code: "drawing.tolerance-missing", kind: "tolerance-missing", text, data: { value: r.value, source: r.kind, status: r.status, ids: r.dims.map((d) => d.id), ...(r.expect ? { expected: r.expect } : {}) } });
    return `  ⚠ ${text}`;
  });
  const nf = rows.filter((r) => r.kind === "functional").length;
  const head = refDims === null
    ? issues.length ? tr("⚠ kontrola tolerancí: bez tolerance {0} z {1} funkčních rozměrů (předloha není připojena – kóty předlohy se nekontrolují)", issues.length, rows.length) : tr("✓ kontrola tolerancí: všech {0} funkčních rozměrů má toleranci (předloha není připojena – kóty předlohy se nekontrolují)", rows.length)
    : issues.length ? tr("⚠ kontrola tolerancí: bez tolerance {0} z {1} rozměrů (funkčních {2}, z předlohy {3})", issues.length, rows.length, nf, rows.filter((r) => r.kind === "reference").length) : tr("✓ kontrola tolerancí: všech {0} rozměrů má toleranci (funkčních {1}, z předlohy {2})", rows.length, nf, rows.filter((r) => r.kind === "reference").length);
  return { lines: [head, ...body, ...fitPlayLines(dims, at), tolCounts(dims, rows)], issues };
}

// ---------------------------------------------------------------- popisky a duplicity

/**
 * Skupiny kót se stejným významem – duplicity (stejná osa a interval, stejná kružnice i přes Ø / R / popis díry / délkovou
 * kótu přes kružnici, stejný průměr z boku, stejné R rotační plochy, stejný popis). Vlna 24, kolo 6 (vd1): sdílený čistý
 * modul cad/drawing-dimdup.ts – totéž hlásí pravidla kót R18 (⚠ drawing.dim-duplicate) a hlídá dokótování.
 */
export { dimDuplicates };

// ---------------------------------------------------------------- provedení příkazů

/**
 * `file` = soubor z `výkres export …` (aplikace ho uloží / stáhne); `issues` = strukturovaná hlášení posledního výpočtu
 * listu (řez mimo těleso ✗, pohledy se nevejdou ⚠ … – cad/drawing-issues.ts) a vlastní nálezy příkazu (překryv poznámky,
 * vynechané kóty, řádky „! …“) pro protokol – engine podle druhu rozhodne, kdy je zapíše (cad/engine/ops/drawing-cmd.ts).
 */
export type DrawingCmdResult = { doc: CadDoc; log: string[]; changed: boolean; open: boolean; file?: DrawingExportResult; /** textové soubory příkazu (styl kót) */ files?: { name: string; text: string }[]; issues?: DrawingIssue[]; /** VY-010: zavřít výkresové prostředí */ close?: boolean };

const TITLE_KEY: Record<TitleField, string> = { name: "název", number: "číslo", author: "kreslil", revision: "revize", date: "datum", material: "materiál", tolerance: "nepředepsané", edges: "hrany", note: "poznámka" };
const today = () => new Date().toLocaleDateString(cadLocale());

/** Razítko a revize do protokolu / stavu. */
function titleLines(doc: CadDoc, s: DrawingDoc): string[] {
  const m = s.meta as Partial<DrawingMeta>;
  const v = (x?: string) => x?.trim() || "—";
  const revs = m.revisions ?? [];
  // revize jako na listu: prázdné pole = poslední z tabulky revizí; revize mimo tabulku = upozornění
  const rev = titleRevisionCheck(m);
  return [
    tr("Razítko: název {0} · číslo {1} · kreslil {2} · revize {3} · datum {4} · materiál {5}", v(m.name || doc.name), v(m.number), v(m.author), rev.shown, m.date?.trim() || today(), v(materialLabel(doc))),
    revs.length ? tr("Revize ({0}): {1}", revs.length, revs.map((r) => `${r.rev} ${r.date || "—"} „${r.note}“${r.author ? ` (${r.author})` : ""}`).join(" · ")) : tr("Revize: žádné"),
    ...(rev.warning ? [tr("⚠ {0}", rev.warning)] : []),
    // šablona, promítání, logo, další pole, nepředepsané tolerance a jak se pole vešla (cad/agent-title.ts) – s názvem
    // a materiálem z dokumentu jako na listu
    ...titleStatusLines(doc, { ...m, name: m.name || doc.name, material: materialLabel(doc) }, sheetOptions(s).projection),
  ];
}

// ---------------------------------------------------------------- poznámky agenta (vlna 23, R1–R6 – cad/drawing-notes-rules.ts)

/** generované řádky nad razítkem: legenda oblastních úprav z modelu (původ = původ úpravy) a poznámka k plechu (jeden řádek) */
export function generatedFreeText(doc: CadDoc): { legend: GenLine[]; form: string[] } {
  const form = doc.kind === "assembly" || doc.kind === "draft" ? [] : formNotesOfDoc(doc);
  return { legend: zoneLegendLines(doc), form: form.length ? [form.join(", ")] : [] };
}

/** název listu do hlášky (u více výkresů s názvem výkresu) */
const sheetTitle = (doc: CadDoc, idx: number) => {
  const s = doc.drawings?.[idx];
  const n = s?.name || tr("list {0}", idx + 1);
  return drawingSets(doc).length > 1 ? `${drawingLabel(drawingKey(s ?? {}))} / ${n}` : n;
};

/** nálezy pravidel textu celého dokumentu (všechny kanály – cad/drawing-notes-rules.ts `auditDoc`) */
export const auditOf = (doc: CadDoc): AuditFinding[] => auditDoc(doc as AuditInput, generatedFreeText(doc), (i) => sheetTitle(doc, i));

/**
 * R4: po změně listu příkazem agenta – volný text celého dokumentu (všechny výkresy a listy) nejvýš NOTE_MAX_LINES řádků;
 * jinak ✗ drawing.notes-limit s výpisem řádků (agent / ručně) a radou. `what` = co příkaz přidal (do hlášky).
 */
function checkNotesBudget(doc: CadDoc, idx: number, what: string) {
  const items = freeTextLines(doc, undefined, generatedFreeText(doc));
  const total = linesOf(items);
  if (total > NOTE_MAX_LINES) throw new CodedError("drawing.notes-limit", [sheetTitle(doc, idx), tr("{0} – dokument by měl {1} řádků volného textu, nejvýš {2} (všechny výkresy a listy dohromady): {3}; {4}", what, total, NOTE_MAX_LINES, freeTextList(items, 8, drawingSets(doc).length > 1 || (doc.drawings?.length ?? 0) > 1 ? (i) => sheetTitle(doc, i) : undefined), limitHint())]);
}

/** limit řádků volného textu dokumentu (vysvětlivka oblastní úpravy z modelu – engine/ops/functional.ts); i bez výkresu */
export function checkDocNotesBudget(doc: CadDoc, what: string): void {
  const items = doc.drawings?.length ? freeTextLines(doc, undefined, generatedFreeText(doc)) : [];
  const legend = doc.drawings?.length ? [] : generatedFreeText(doc).legend;
  const total = linesOf(items) + legend.reduce((n, l) => n + lineCount(l.text), 0);
  if (total > NOTE_MAX_LINES) throw new CodedError("drawing.notes-limit", [doc.drawings?.length ? sheetTitle(doc, activeSheetIndex(doc)) : tr("model"), tr("{0} – výkres by měl {1} řádků volného textu nad razítkem (vysvětlivky úprav se počítají), nejvýš {2}: {3}; {4}", what, total, NOTE_MAX_LINES, items.length ? freeTextList(items) : legend.map((l) => `„${l.text}“`).join(" · "), tr("úpravy se stejným předpisem slučte do jedné vysvětlivky (stejný text = jeden řádek „Z1, Z2 …“), úpravu celého dílu dejte do razítka (výkres razítko tepelné=… tvrdost=…)"))]);
}

/** R5: volný text agenta jen na hlavním listu (pohledy s kótami) – list jen s poznámkami / „výkres + list poznámek“ nevznikne */
function checkFirstSheet(doc: CadDoc, idx: number, what: string) {
  const main = mainSheet(doc);
  if (idx !== main) throw new CodedError("drawing.notes-sheet", [sheetTitle(doc, idx), tr("{0} – volný text patří jen na hlavní list „{1}“ (pohledy s kótami) nad razítko, nejvýš {2} řádků v celém dokumentu; na dalších listech a výkresech jen pohledy, řezy, detaily, kóty a odkazy na geometrii", what, sheetTitle(doc, main), NOTE_MAX_LINES)]);
}

/** R4: heslovitý řádek (každý řádek textu), jinak ✗ drawing.note-style s důvodem */
function checkStyle(doc: CadDoc, idx: number, text: string, max?: number, maxWords?: number) {
  for (const l of text.split(/\r?\n/)) {
    const why = noteStyle(l, max, maxWords);
    if (why) throw new CodedError("drawing.note-style", [sheetTitle(doc, idx), tr("„{0}“: {1} – pište strojařsky heslovitě (např. „Hrany srazit 0,5×45°“ patří do razítka, „Brousit“ k ploše odkazem), ne větou", l.trim(), why)]);
  }
}

/**
 * R1: volný text, který je údajem razítka, se zapíše do razítka (meta listu, materiál do dokumentu) – vrací řádek ℹ;
 * smíšený text (údaj razítka ve větě) = ✗ drawing.note-title-data s radou, jak ho rozdělit. `null` = text údajem není.
 */
function moveToTitle(doc: CadDoc, idx: number, m: Record<string, unknown>, cls: NoteClass, text: string, conflicts: string[] = []): string {
  // kolo 5 (correct-F4): přesun jen beze ztráty – co by se ztratilo / rozdělilo do jiné buňky („58 HRC ±2“ ≠ tolerance ±2,
  // „Kalit 58÷62 HRC“, „ISO 2768-mK / ISO 8015“), se nepřesune vůbec: ✗ s radou, jak údaj zapsat celý
  const tolText = (v: string) => {
    try {
      return generalTolFields(parseGeneralTol(v)).tolerance || v;
    } catch {
      return v;
    }
  };
  const written = cls.parts.map((p) => (p.key === "tolerance" ? tolText(p.value) : p.value));
  const lost = cls.lost?.length ? cls.lost : cls.parts.length && !cls.mixed ? lostTokens(text, written) : [];
  if (lost.length) throw new CodedError("drawing.note-title-data", [sheetTitle(doc, idx), tr("„{0}“: přesun do razítka by údaj změnil („{1}“ by se ztratilo nebo rozdělilo do jiné buňky) – nepřesouvá se nic; zapište ho do razítka celý: {2}", text, lost.join(", "), wholeHint(cls, text))]);
  if (cls.mixed || !cls.parts.length) {
    throw new CodedError("drawing.note-title-data", [
      sheetTitle(doc, idx),
      tr("„{0}“ obsahuje údaj razítka ({1}) – do poznámky nepatří; zapište ho do razítka: {2}{3}", text, cls.parts.map((p) => titleDataLabel(p.key)).join(", ") || "—", titleHint(cls.parts), cls.rest.length ? tr(" a zbytek zkraťte na samostatnou heslovitou poznámku („{0}“)", cls.rest.join(", ")) : "") +
        (cls.parts.some((p) => p.value.length > TITLE_VALUE_MAX) ? tr(" – hodnota buňky razítka heslovitě, nejvýš {0} znaků (např. hrany=\"ISO 13715 -0,3\")", TITLE_VALUE_MAX) : ""),
    ]);
  }
  // D3: hodnota se do razítka přesune jen v tvaru, který přijme i `výkres razítko …=` (tvrdost s jednotkou, drsnost s hodnotou)
  for (const p of cls.parts) {
    const bad = titleValueProblem(p.key, p.value);
    if (bad) throw new CodedError("drawing.note-title-data", [sheetTitle(doc, idx), tr("„{0}“: {1} – do razítka se nepřesune; zapište ho přímo: {2}", text, bad, titleHint([p]))]);
  }
  const done: string[] = [];
  for (const p of cls.parts) {
    if (p.key === "material") {
      const cur = doc.materialName?.trim() ?? "";
      if (cur && fold(cur).includes(fold(p.value))) {
        done.push(tr("materiál „{0}“ (už v razítku)", cur));
        continue;
      }
      // D3: materiál je údaj MODELU – poznámka s jiným materiálem, než má model, model nepřepíše (✗, model je zdroj)
      if (cur) throw new CodedError("drawing.note-title-data", [sheetTitle(doc, idx), tr("„{0}“: materiál „{1}“ se liší od materiálu modelu „{2}“ – materiál razítka je materiál modelu; jiný materiál zadejte modelu (materiál {1}), poznámkou ne", text, p.value, cur)]);
      doc.materialName = p.value;
      (doc as { materialBy?: "agent" }).materialBy = "agent";
      done.push(tr("materiál „{0}“", p.value));
      continue;
    }
    if (p.key === "tolerance") {
      const old = typeof m.tolerance === "string" ? m.tolerance.trim() : "";
      // kolo 5: zásada ISO 8015 k obecným tolerancím v razítku přibude („ISO 2768-mK“ + „ISO 8015“ → „ISO 2768-mK / ISO 8015“)
      const rest8015 = fold(p.value).replace(/(?:\s*\/\s*)?(?:(?:čsn|csn|din)\s+)?(?:en\s+)?iso\s*8015/, "").trim();
      if (old && /8015/.test(p.value) && !/8015/.test(old) && (!rest8015 || fold(old) === rest8015)) {
        m.tolerance = `${old} / ISO 8015`;
        done.push(tr("nepředepsané „{0}“", String(m.tolerance)));
        continue;
      }
      if (old && fold(old) !== fold(p.value) && !fold(old).includes(fold(p.value)) && !isPrefDefault("tolerance", old)) {
        conflicts.push(tr("nepředepsané: v razítku „{0}“, poznámka „{1}“ – ponecháno „{0}“", old, p.value));
        keepConflict(m, "tolerance", old, p.value);
        done.push(tr("nepředepsané „{0}“ (rozpor – ponecháno)", old));
        continue;
      }
      applyGeneralTol(m, p.value);
      done.push(tr("nepředepsané „{0}“", String(m.tolerance ?? p.value)));
      continue;
    }
    const old = typeof m[p.key] === "string" ? (m[p.key] as string).trim() : "";
    // D3: buňka už nese JINOU hodnotu (dřívější poznámka, příkaz razítka, ruční zápis) – první hodnota zůstane, obě se ukážou ⚠
    // R9a (vlna 24): výchozí hodnota firmy z Nastavení (nový list ji dostal sám) není rozpor – údaj z poznámky ji nahradí
    if (old && fold(old) !== fold(p.value) && isPrefDefault(p.key, old)) {
      m[p.key] = p.value;
      done.push(tr("{0} „{1}“ (místo výchozí „{2}“)", titleDataLabel(p.key), p.value, old));
      continue;
    }
    if (old && fold(old) !== fold(p.value)) {
      conflicts.push(tr("{0}: v razítku „{1}“, poznámka „{2}“ – ponecháno „{1}“ (jednu hodnotu zvolte příkazem výkres razítko {3}=\"…\")", titleDataLabel(p.key), old, p.value, TITLE_DATA_CMD[p.key]));
      keepConflict(m, p.key, old, p.value);
      done.push(tr("{0} „{1}“ (rozpor – ponecháno)", titleDataLabel(p.key), old));
      continue;
    }
    m[p.key] = p.value;
    done.push(`${titleDataLabel(p.key)} „${p.value}“`);
  }
  confirmTitleKeys(m, cls.parts.map((p) => p.key));
  return tr("„{0}“ → {1} (údaje razítka se nepíšou jako poznámka)", text, done.join(", "));
}

/** hodnota razítka je výchozí hodnota firmy z Nastavení (obecné tolerance, drsnost, hrany – R9a), kterou nový list dostal sám */
function isPrefDefault(key: string, v: string): boolean {
  const pm = sheetPrefs().meta as Record<string, string | undefined>;
  return (key === "tolerance" || key === "roughness" || key === "edges") && !!pm[key] && fold(pm[key]!) === fold(v);
}

/** rada pro údaj, který se nepřesune beze ztráty: jedno pole = celý text do jeho buňky, víc polí = hodnoty po polích */
function wholeHint(cls: NoteClass, text: string): string {
  const keys = [...new Set(cls.parts.map((p) => p.key))];
  if (keys.length === 1) {
    const body = noteBody(text).replace(/"/g, "'");
    // tolerance úhlů („Úhly ±0°30′“) má vlastní buňku
    const cell = keys[0] === "tolerance" && /úhl|uhl|angle|winkel/i.test(text) ? "úhly" : TITLE_DATA_CMD[keys[0]];
    return `výkres razítko ${cell}="${body}"`;
  }
  return `${titleHint(cls.parts)} ${tr("(hodnoty doplňte celé – nic z poznámky nesmí chybět)")}`;
}

/** rozpor v buňce razítka zůstane v údajích listu, dokud ho agent nevyřeší příkazem `výkres razítko <pole>=` (⚠ při každém vyhodnocení) */
type TitleConflict = { key: string; kept: string; other: string };
function keepConflict(m: Record<string, unknown>, key: string, kept: string, other: string): void {
  const list = ((m.titleConflicts as TitleConflict[] | undefined) ?? []).filter((c) => !(c.key === key && c.other === other));
  m.titleConflicts = [...list, { key, kept, other }];
}

/** malá písmena bez diakritiky (porovnání hodnot razítka) */
const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
/** ⚠ drawing.title-conflict: přesun do buňky razítka, která už nese jinou hodnotu (D3 – první zůstane, obě v hlášce) */
const conflictIssues = (conflicts: readonly string[], sheetId: string): DrawingIssue[] => conflicts.map((c) => ({ level: "warn", code: "drawing.title-conflict", kind: "other", text: c, sheetId }));

/** zapnuté pohledy listu (bez zapnutého pohledu kreslí jádro přední – drawing.ts) */
const viewsOnSheet = (o: DrawingOptions): string[] => {
  const on = Object.entries(o.views).filter(([, v]) => v).map(([k]) => k);
  return on.length ? on : ["front"];
};
/** list nemá vlastní pohledy navíc: žádný řez, detail, další model, pomocný pohled ani řez lomenou čarou */
const plainViews = (o: DrawingOptions): boolean => !o.section && !o.details?.length && !o.models?.length && !(o as { aux?: unknown[] }).aux?.length && !(o as { cuts?: unknown[] }).cuts?.length && !(o as { brokenOut?: unknown[] }).brokenOut?.length;

/** nález pravidel jako hlášení listu (úroveň podle původu: agent ✗, člověk ℹ) */
const issueOfFinding = (f: AuditFinding, sheetId: string): DrawingIssue => ({ level: findingLevel(f), code: f.code, kind: "other", text: f.text, sheetId, ...(f.data ? { data: f.data } : {}) });

/**
 * R7 (vlna 23): nálezy pravidel textu pro list `idx` – položky listu (volný text, místní popisy, kóty, razítko, revize),
 * nálezy celého dokumentu (limit řádků a popisů, popisy / úpravy v modelu, materiál) na hlavním listu a na listu, který
 * volný text nese; list bez pohledu (R5) a list, který jen opakuje pohledy jiného listu. Agent = ✗, ruční text = ℹ rada.
 */
export function notesSheetIssues(doc: CadDoc, idx: number, res?: Pick<DrawingResult, "views">): DrawingIssue[] {
  const s = doc.drawings?.[idx];
  if (!s || doc.kind === "draft") return [];
  const out: DrawingIssue[] = [];
  const main = mainSheet(doc);
  const carries = freeTextLines(doc, [idx]).length > 0;
  const mine = auditOf(doc).filter((f) => f.sheet === idx || (f.sheet < 0 && (idx === main || carries)));
  for (const f of mine) out.push(issueOfFinding(f, s.id));
  // D1: text ze souboru otevřeného z disku, který tento běh nezměnil – ne ✗ a export neblokuje, ale ✓ to není
  for (const c of ((s.meta as { titleConflicts?: TitleConflict[] }).titleConflicts ?? [])) out.push({ level: "warn", code: "drawing.title-conflict", kind: "other", text: tr("{0}: v razítku „{1}“, poznámka „{2}“ – ponecháno „{1}“ (jednu hodnotu zvolte příkazem výkres razítko {3}=\"…\")", titleDataLabel(c.key as never), c.kept, c.other, TITLE_DATA_CMD[c.key as keyof typeof TITLE_DATA_CMD] ?? c.key), sheetId: s.id });
  const loaded = mine.filter((f) => f.by === "loaded");
  if (loaded.length) out.push({ level: "warn", code: "drawing.notes-loaded", kind: "other", text: loadedText(doc, loaded), sheetId: s.id, data: { count: loaded.length } });
  const set = setSheets(doc, idx);
  const pos = set.indexOf(idx);
  const o = sheetOptions(s);
  // R5: list dílu bez pohledu (ne list jen s kusovníkem sestavy) – „list jen s poznámkami“
  const noViews = res ? !res.views.length && !o.views.iso && !o.models?.length && !o.details?.length : false;
  if (noViews && !o.bomOnly) out.push({ level: "warn", code: "drawing.sheet-empty", kind: "other", text: tr("list nemá žádný pohled – list jen s poznámkami nebo prázdný list výkres nemá; přidejte pohledy (výkres pohledy přední,horní) nebo list smažte (výkres list smazat {0})", pos + 1), sheetId: s.id, data: { sheetPos: pos + 1 } });
  // R5: list, který jen opakuje pohledy jiného listu dokumentu (rozdělení „výkres + poznámky“ v jakémkoli pořadí i přes další
  // výkres): jeho pohledy jsou podmnožinou pohledů jiného listu ve stejném měřítku, nemá řez / detail / model navíc a kromě
  // vygenerovaných kót nese jen volný text
  // kontrolní výkres (R12) má záměrně tytéž pohledy jako výrobní list – kopií není a za kopii se nepočítá (kolo 4, OPP2-19)
  const ctlId = (doc as { refList?: { sheet?: string } }).refList?.sheet;
  if (!noViews && !o.bomOnly && plainViews(o) && (doc.drawings?.length ?? 0) > 1 && s.id !== ctlId) {
    const mine = res ? [...res.views.map((v) => v.key), ...(o.views.iso ? ["iso"] : [])] : viewsOnSheet(o);
    const own = s.annotations.some((a) => !a.auto && a.type !== "text" && !(a.type === "note" && isFreeAnn(a)));
    const twin = orderedSheets(doc).find((j) => {
      if (j === idx || doc.drawings![j].id === ctlId) return false;
      const tw = sheetOptions(doc.drawings![j]);
      if (tw.bomOnly) return false; // list jen s kusovníkem pohledy nemá – kopií pohledů být nemůže
      const has = new Set(viewsOnSheet(tw));
      // stejné měřítko (list s pohledem ve větším měřítku je detailní list, ne kopie); ze dvou shodných listů je kopií ten další
      const same = mine.every((k) => has.has(k)) && String(tw.scale) === String(o.scale);
      const twinOwn = doc.drawings![j].annotations.some((a) => !a.auto && a.type !== "text" && !(a.type === "note" && isFreeAnn(a)));
      return same && (has.size > mine.length || twinOwn || orderedSheets(doc).indexOf(j) < orderedSheets(doc).indexOf(idx));
    });
    // D4: list agenta, který jen opakuje pohledy jiného listu a nese text = ✗ (rozdělení „výkres + poznámky“); prázdná kopie
    // (nový list s výchozími pohledy, který agent teprve nastaví) poznámkami není – ⚠ jako u člověka
    const agentSheet = s.annotations.some((a) => a.by === "agent" && (a.type === "text" || (a.type === "note" && isFreeAnn(a))));
    // kolo 4 (bod 11): kopie pohledů v dokumentu, kde agent píše volný text (na kopii NEBO na listu, který kopíruje) = dělení
    // „list s výkresem + list s poznámkami“ v kterémkoli pořadí → ✗; prázdná kopie bez textu v dokumentu dál ⚠
    const agentText = freeTextLines(doc).some((x) => x.by === "agent");
    // hlavní list kopií není (dřív ⚠ obviňovalo list s kótami); text hlášky podle toho, co kopie nese
    if (twin !== undefined && !own && idx !== main)
      out.push({ level: agentSheet || agentText ? "error" : "warn", code: "drawing.sheet-duplicate", kind: "other", text: carries ? tr("list „{0}“ opakuje pohledy listu „{1}“ a nepřidává nic než text – výkres se na „list s výkresem + list s poznámkami“ nedělí; smažte ho a údaje dejte do razítka / k ploše", sheetTitle(doc, idx), sheetTitle(doc, twin)) : agentText ? tr("list „{0}“ opakuje pohledy listu „{1}“, který nese poznámky – výkres se na „list s výkresem + list s poznámkami“ nedělí; jeden list s pohledy, kótami a nejvýš 5 řádky nad razítkem, druhý list smažte (výkres list smazat {2})", sheetTitle(doc, idx), sheetTitle(doc, twin), pos + 1) : tr("list „{0}“ opakuje pohledy listu „{1}“ a nenese nic vlastního (žádný řez, detail ani ruční kóta) – smažte ho (výkres list smazat {2}) nebo na něm nastavte jiné pohledy", sheetTitle(doc, idx), sheetTitle(doc, twin), pos + 1), sheetId: s.id, data: { sheetPos: pos + 1 } });
  }
  return out;
}

/**
 * Dokument načtený textovou cestou (JSON řádek, setDocument, `otevřít`, CLI `--open`) – přerazítkovaný na agenta: porušení
 * pravidel textu po kódech (počet + první nález) pro řádek ✗ načtení. Načtený dokument zůstane otevřený (agent ho opraví
 * příkazy `výkres smazat …`), ale běh skončí chybou a export listu s porušením se odmítne.
 */
export type IngestFinding = { code: AuditFinding["code"] | "drawing.notes-loaded" | "asm.weld-invalid"; args: [string, string]; /** text nálezu celého dokumentu bez „list …:“ (kolo 5, correct-F7) */ text?: string };
export function ingestFindings(doc: CadDoc): IngestFinding[] {
  if (doc.kind === "draft") return draftIngest(doc);
  const audit = auditOf(doc);
  const all = audit.filter((f) => f.by === "agent" && findingLevel(f) === "error");
  const by = new Map<string, AuditFinding[]>();
  for (const f of all) by.set(f.code, [...(by.get(f.code) ?? []), f]);
  // kolo 5 (correct-F7): nález celého dokumentu (limit, materiál, název, popis v modelu) patří k hlavnímu listu – tam ho ukáže
  // i vyhodnocení listu (stejný text = jeden řádek); dokument bez výkresu: „model: …“ místo „list model: …“
  const at = (sheet: number, code: IngestFinding["code"], msg: string): IngestFinding => {
    const i = sheet >= 0 ? sheet : doc.drawings?.length ? mainSheet(doc) : -1;
    return i >= 0 ? { code, args: [sheetTitle(doc, i), msg] } : { code, args: [tr("model"), msg], text: scopedText(code, tr("model"), msg) };
  };
  const out: IngestFinding[] = [...by.entries()].map(([code, list]) => at(list[0].sheet, code as AuditFinding["code"], tr("dokument agenta (JSON / setDocument v tomto běhu nebo soubor s textem, který uložil agent): {0}{1}", list[0].text, list.length > 1 ? tr(" (a dalších {0})", list.length - 1) : "")));
  // D1: soubor otevřený z disku – jeho text agent nevytvořil: ⚠ (žádná zelená), export povolen
  const loaded = audit.filter((f) => f.by === "loaded");
  if (loaded.length) out.push(at(loaded[0].sheet, "drawing.notes-loaded", loadedText(doc, loaded)));
  // značky svarů sestavy (vlna 24, kolo 6 – R4O2-5): data, která by zápis textem odmítl (velikost ≤ 0, metoda mimo ISO 4063,
  // písmeno k jinému typu, počet < 1, duplicitní spoj, chybějící komponenta) – ⚠ u každé značky, výstup výkresu PRACOVNÍ
  for (const x of asmWeldIssues(doc)) out.push({ code: "asm.weld-invalid", args: [x.label, x.problems.join("; ")] });
  return out;
}

/** 2D výkres z JSON řádku (agent → ✗ po kódech) nebo ze souboru z disku (⚠ drawing.notes-loaded) – cad/draft/agent-notes.ts */
function draftIngest(doc: CadDoc): IngestFinding[] {
  if (!doc.draft) return [];
  const all = draftNotesAudit(doc.draft as DraftModel);
  const out: IngestFinding[] = [];
  const by = new Map<string, typeof all>();
  for (const f of all.filter((x) => x.by === "agent")) by.set(f.code, [...(by.get(f.code) ?? []), f]);
  for (const [code, list] of by) out.push({ code: code as AuditFinding["code"], args: [doc.name, tr("dokument agenta (JSON / setDocument v tomto běhu nebo soubor s textem, který uložil agent): {0}{1}", list[0].text, list.length > 1 ? tr(" (a dalších {0})", list.length - 1) : "")] });
  const loaded = all.filter((x) => x.by === "loaded");
  if (loaded.length) out.push({ code: "drawing.notes-loaded", args: [doc.name, loadedDraftText(loaded)] });
  return out;
}

/** původ buňky / názvu listu */
const metaByOf = (s: DrawingDoc, k: string) => ((s.meta as { by?: Record<string, string> }).by ?? {})[k] ?? "user";

/** text ⚠ drawing.notes-loaded: kolik nálezů, které pravidlo, že agent text nezměnil a export je povolen */
export function loadedText(doc: CadDoc, loaded: readonly AuditFinding[]): string {
  const codes = [...new Set(loaded.map((f) => f.code))];
  const lim = loaded.find((f) => f.code === "drawing.notes-limit" && f.key === "doc");
  return tr("text ze souboru otevřeného z disku porušuje pravidla pro agenty ({0} nálezů: {1}{2}) – agent ho nezměnil, export je povolen; co agent změní, platí jako jeho text (✗). První: {3}", loaded.length, codes.join(", "), lim ? tr("; volný text {0}/{1} řádků", String(lim.data?.count ?? lim.item), NOTE_MAX_LINES) : "", loaded[0].text.split(" – ")[0]);
}

/**
 * Export výkresu textovou cestou (výkres export, window.mcad.exportDrawing, CLI --formats): list, na kterém agent porušil
 * pravidla textu, se neexportuje – výkres s 10 větami nad razítkem ani „list poznámek“ nevznikne ani jako soubor (R4, R5).
 */
export function exportGuard(doc: CadDoc, sheets: number[]): AuditFinding[] {
  const audit = auditOf(doc);
  const bad = audit.filter((f) => f.by === "agent" && findingLevel(f) === "error" && (f.sheet < 0 || sheets.includes(f.sheet)));
  // kolo 4 (bod 11): kopie listu agenta při dělení „výkres + poznámky“ (✗ drawing.sheet-duplicate) se neexportuje ani v sadě listů
  const dup = sheets.flatMap((i) => notesSheetIssues(doc, i).filter((x) => x.code === "drawing.sheet-duplicate" && x.level === "error").map((x) => ({ i, x })));
  if (!bad.length && dup.length) throw new CodedError("drawing.notes-sheet", [sheetTitle(doc, dup[0].i), tr("export odmítnut – {0}", dup[0].x.text)]);
  // D1: nálezy textu načteného souboru export nezastaví – volající je ohlásí ⚠ drawing.notes-loaded
  if (!bad.length) return audit.filter((f) => f.by === "loaded" && (f.sheet < 0 || sheets.includes(f.sheet)));
  const f = bad[0];
  throw new CodedError(f.code, [f.sheet >= 0 ? sheetTitle(doc, f.sheet) : sheetTitle(doc, sheets[0] ?? 0), tr("export odmítnut – {0}{1}", f.text, bad.length > 1 ? tr(" (a dalších {0} nálezů – výkres stav)", bad.length - 1) : "")]);
}

/** AU26-03: nálezy auditu textu úrovně ✗ jako otevřené body výstupu (`ids` = exportované listy, jinak všechny) */
export function auditErrorPoints(doc: CadDoc, ids?: readonly string[]): string[] {
  const on = (i: number) => i < 0 || !ids?.length || ids.includes(doc.drawings?.[i]?.id ?? "");
  return auditOf(doc).filter((f) => findingLevel(f) === "error" && on(f.sheet)).map((f) => tr("✗ audit výkresu ({0}): {1}", f.sheet >= 0 ? sheetTitle(doc, f.sheet) : tr("celý výkres"), f.text));
}

/** příkazy, u kterých protokol ukáže hlášení výpočtu listu řádkem ✗ / ⚠ (ostatní je vrací jen v `issues`) */
const ISSUE_LINES = new Set<DrawingCmd["k"]>(["set", "dim", "views"]);
/** kola dílu pro stav výkresu (sestava = žádná) */
const gearsOf = (doc: CadDoc) => (doc.kind === "assembly" ? [] : drawingGearTables(doc)); // TG2-TABULKA-2X
const ISSUE_KINDS = new Set<DrawingIssue["kind"]>(["section-miss", "section-legacy", "sheet-fit", "view-lost", "hole-table-overlap", "hole-table-rows", "tech-table-overlap", "tube-table-overlap", "gear-table-overlap", "legend-table"]);

/**
 * Provede příkaz výkresu nad dokumentem – nad aktivním listem (`výkres list N`; chybí-li list, založí se první).
 * `compute` = výpočet výkresu v jádře; `env` = doplňky aplikace (kusovník, pozice, hmotnost, otevřené záložky).
 * Výsledek nese `issues` posledního výpočtu listu; u voleb listu a kót je protokol ukáže i řádkem ✗ / ⚠ (B5, B6).
 */
export async function applyDrawingCmd(doc0: CadDoc, cmd: DrawingCmd, compute0: DrawingCompute, env: DrawingEnv = {}): Promise<DrawingCmdResult> {
  let last: SmartResult | null = null;
  const compute: DrawingCompute = async (d, m, o) => (last = await compute0(d, m, o));
  const r0 = withTolerances(doc0, cmd, await applyCmd(doc0, cmd, compute, env), () => last?.views.map((v) => v.key));
  // R6: co zapsal příkaz textové cesty, je od agenta (razítko původu na jediném místě zápisu); R1/R2/R4/R5: nový porušený
  // kanál textu (kóta, razítko, revize, odkaz, text …), který žádná cílená kontrola příkazu nezachytila, příkaz odmítne
  const r = r0.changed || r0.doc !== doc0 ? { ...r0, doc: stampDoc(doc0, r0.doc) } : r0;
  if (r.doc !== doc0 && r.doc.drawings?.length) guardAgentText(doc0, r.doc);
  const res = last as SmartResult | null;
  // stav výkresu sbírá hlášení všech vypsaných listů sám, export hlásí varování všech exportovaných listů sám
  if (!res || cmd.k === "status" || cmd.k === "export") return r;
  const own = r.issues ?? [];
  const sheetId = r.doc.drawings?.[activeSheetIndex(r.doc)]?.id;
  // hlášení výpočtu listu (`computed`) – vlastní nález příkazu se stejným textem se neopakuje
  const computed = issuesOf(res)
    .filter((i) => !own.some((o) => o.text === i.text))
    .map((i): DrawingIssue => ({ ...i, computed: true, ...(sheetId ? { sheetId } : {}) }));
  const issues = [...computed, ...own];
  const lines = ISSUE_LINES.has(cmd.k) || (cmd.k === "sheet" && "then" in cmd && !!cmd.then) ? issues.filter((i) => i.level === "error" || ISSUE_KINDS.has(i.kind)).map(issueLine) : [];
  return { ...r, log: [...r.log, ...lines.filter((l) => !r.log.includes(l))], ...(issues.length ? { issues } : {}) };
}

/** AU28-19: příkaz, který list jen přerovnal, vrátí předepsané tolerance, které cestou zmizely; co vrátit nejde, ohlásí */
function withTolerances(doc0: CadDoc, cmd: DrawingCmd, r: DrawingCmdResult, viewKeys: () => string[] | undefined): DrawingCmdResult {
  if (!r.changed || r.doc === doc0 || !mayKeep(cmd.k) || (cmd.k === "dim" && cmd.mode !== "smart")) return r;
  const todo = pairs(doc0.drawings, r.doc.drawings);
  if (!todo.length) return r;
  const list = [...r.doc.drawings!];
  const log: string[] = [];
  const issues: DrawingIssue[] = [];
  const active = activeSheetIndex(r.doc);
  for (const [old, i] of todo) {
    const k = keepTolerances(old.annotations, list[i].annotations, i === active ? viewKeys() : undefined);
    if (k.back.length) {
      list[i] = { ...list[i], annotations: k.annotations };
      log.push(tr("  zadané tolerance zachovány: {0}", k.back.join(", ")));
    }
    for (const x of k.lost) {
      const text = tr("zadaná tolerance {0} po změně listu nemá kótu – zapište ji znovu (výkres tolerance …)", x.label);
      log.push(`! ${text}`);
      issues.push({ level: "warn", code: "drawing.tolerance-missing", kind: "tolerance-missing", text, sheetId: list[i].id, data: { lost: x.label, view: x.view } });
    }
  }
  if (!log.length) return r;
  return { ...r, doc: { ...r.doc, drawings: list }, log: [...r.log, ...log], ...(issues.length ? { issues: [...(r.issues ?? []), ...issues] } : {}) };
}

/** listy dokumentu po příkazu textové cesty s razítkem původu „agent“ u všeho, co příkaz zapsal nebo změnil */
function stampDoc(doc0: CadDoc, doc: CadDoc): CadDoc {
  if (!doc.drawings?.length) return doc;
  const prev = new Map((doc0.drawings ?? []).map((s) => [s.id, s]));
  let changed = false;
  const stamped = doc.drawings.map((s) => {
    const n = stampOrigin(prev.get(s.id), s, "agent");
    if (n !== s) changed = true;
    return n;
  });
  // R15: nový list (a list staršího dokumentu bez razítka) je spočítaný z nynějšího modelu – razítko přepočtu
  const drawings = stampBasis(doc, stamped);
  if (drawings !== stamped) changed = true;
  const mat = doc.materialName !== doc0.materialName && doc.materialName?.trim() ? { materialBy: "agent" as const } : {};
  return changed || Object.keys(mat).length ? { ...doc, drawings, ...mat } : doc;
}

/** nové porušení pravidel textu, které příkaz agenta způsobil → ✗ (dokument se nezmění) */
function guardAgentText(doc0: CadDoc, doc: CadDoc): void {
  const gen0 = generatedFreeText(doc0);
  const gen1 = generatedFreeText(doc);
  const fresh = newAgentFindings(auditDoc(doc0 as AuditInput, gen0), auditOf(doc), auditItems(doc0 as AuditInput, gen0), auditItems(doc as AuditInput, gen1));
  if (!fresh.length) return;
  const f = fresh[0];
  throw new CodedError(f.code, [f.sheet >= 0 ? sheetTitle(doc, f.sheet) : sheetTitle(doc, activeSheetIndex(doc)), fresh.length > 1 ? `${f.text} ${tr("(a dalších {0}: {1})", fresh.length - 1, fresh.slice(1, 3).map((x) => x.text.split(" – ")[0]).join(" · "))}` : f.text]);
}

/** připojení listů dílů k sestavě a řádky protokolu (cad/w26vykres/attach.ts) */
async function attachParts(d: CadDoc, x: DrawingExtras | undefined): Promise<{ components: CadDoc["components"]; n: number; log: string[] }> {
  const { attachPartSheets, partSheetLines, partSheets } = await import("./w26vykres/attach");
  const { attachSubSheets, subSheetLines } = await import("./w26podsestavy/sub-sheets");
  const a = attachPartSheets(d, x?.partOf, x?.subOf);
  // V26-11: i listy podsestav (`sestava obnovit vše` podsestavy nemění)
  const b = attachSubSheets({ ...d, components: a.components }, x?.subOf);
  const head = [...(a.attached.length ? [tr("✓ připojeny výkresy dílů: {0}", a.attached.join(", "))] : []), ...(b.attached.length ? [tr("✓ připojeny výkresy podsestav: {0}", b.attached.join(", "))] : [])];
  const now = { ...d, components: b.components };
  return { components: b.components, n: a.attached.length + b.attached.length, log: [...head, ...partSheetLines(partSheets(now, x?.partOf, x?.subOf)), ...subSheetLines(now, x?.subOf)] };
}

async function applyCmd(doc0: CadDoc, cmd: DrawingCmd, compute: DrawingCompute, env: DrawingEnv): Promise<DrawingCmdResult> {
  // VY-010 (kolo 4): `výkres zavřít` = tlačítko „Zavřít výkres“ – aplikace se vrátí do modelu, list se nezakládá ani nemění
  if (cmd.k === "close") return { doc: doc0, log: [tr("✓ výkres zavřen – zpět v modelu; výkres zůstává v dokumentu")], changed: false, open: false, close: true };
  if (doc0.kind === "assembly" && cmd.k === "dim" && cmd.mode === "smart") throw new Error(tr("Chytré kóty jsou pro díly – u sestavy použijte „kótovat celkově“ a pozice"));
  if (cmd.k === "attach") {
    // N22-08: listy dílů ze záložek ke kopiím v sestavě – list sestavy se nezakládá ani nemění
    if (doc0.kind !== "assembly") throw new Error(tr("výkres připojit díly je jen u sestavy"));
    const a = await attachParts(doc0, env.extras?.(doc0));
    return { doc: a.n ? { ...doc0, components: a.components } : doc0, log: a.log, changed: a.n > 0, open: false };
  }
  const doc: CadDoc = { ...doc0, drawings: doc0.drawings?.length ? [...doc0.drawings] : [newSheet(doc0)] };
  const created = !doc0.drawings?.length;
  if (created) syncDocTemplates(doc);
  let idx = activeSheetIndex(doc);
  const sheet = (): DrawingDoc => doc.drawings![idx];
  const put = (s: DrawingDoc) => (doc.drawings![idx] = s);
  const log: string[] = [];
  // vlna 25 kolo 14 (drw5): kóta smazané díry se už NEpřevazuje na novou díru (kolo 8, a21e) – je osiřelá ⚠ drawing.dim-detached
  // (cad/w25drw5/stale-feature.ts); rebindStaleHoleDims zůstává jen jako čistá funkce
  const issues: DrawingIssue[] = [];
  /** řádek „! …“ do protokolu konzole a týž nález strojově (`issues`; překryv / přesah rámečku = drawing.overlap) */
  const issue = (kind: DrawingIssue["kind"], text: string, ann?: DrawingAnnotation) => {
    log.push(text);
    issues.push({ level: "warn", code: kind === "overlap" || kind === "frame" ? "drawing.overlap" : "drawing.warning", kind, text: text.replace(/^! /, ""), sheetId: sheet().id, ...(ann ? { ann } : {}) });
  };
  if (created) log.push(tr("✓ nový list výkresu „{0}“ (Chytré kóty)", sheet().name));
  /** tečka za heslovitým řádkem se odebere sama, protokol to řekne */
  const undot = (text: string, max?: number): string => {
    const t = trimNoteDots(text, max);
    if (t !== text) log.push(tr("ℹ tečka na konci poznámky vynechána (na výkres se píše heslovitě): „{0}“", t));
    return t;
  };
  /**
   * poznámka u razítka z textové cesty (vlna 23): údaj razítka se přesune do razítka (R1), jinak heslovitý řádek jen na
   * listu 1 (R4, R5) s razítkem původu „agent“; dosavadní poznámka se nahradí a protokol to řekne (žádné tiché přepsání)
   */
  const agentNote = (m: Record<string, unknown>, value: string): string[] => {
    // N22-15: `výkres poznámka přidat "…"` = další řádek k dosavadní poznámce (bez „přidat“ ji nahradí)
    const add = /^(?:přidat|pridat|add|hinzufügen)\s+["„“]?(.+?)["“”]?$/iu.exec(value.trim());
    const v = undot((add ? add[1] : value).trim());
    if (!v) {
      delete m.note;
      delete m.noteBy;
      return [tr("✓ poznámka u razítka zrušena")];
    }
    const cls = classifyNote(v);
    if (cls) {
      const conflicts: string[] = [];
      const text = moveToTitle(doc, idx, m, cls, v, conflicts);
      issues.push({ level: "note", code: "drawing.note-to-title", kind: "other", text, sheetId: sheet().id }, ...conflictIssues(conflicts, sheet().id));
      return [`ℹ ${text}`, ...conflicts.map((c) => `⚠ ${c}`)];
    }
    checkFirstSheet(doc, idx, tr("poznámka „{0}“", v));
    checkStyle(doc, idx, v);
    const old = typeof m.note === "string" ? m.note.trim() : "";
    m.noteBy = "agent";
    if (add && old) {
      if (!old.split("\n").includes(v)) m.note = `${old}\n${v}`;
      return [tr("✓ poznámka přidána: {0} (řádků {1})", v, String(m.note).split("\n").length)];
    }
    m.note = v;
    if (!old || old === v) return [tr("✓ poznámka: {0}", v)];
    // AU28-25: přepsaný text musí vidět i asistent, který čte jen stručný protokol
    const line = tr("✓ poznámka: {0} (nahrazuje „{1}“; vrátit původní k nové: výkres poznámka přidat \"{2}\")", v, old.replace(/\n/g, " / "), old.replace(/\n/g, "\\n").replace(/"/g, "”"));
    issues.push({ level: "note", code: "drawing.note-replaced", kind: "other", text: line.slice(2), sheetId: sheet().id });
    return [line];
  };
  const extras = env.extras?.(doc);
  // vlna 27 (MG27-06): první list velké sestavy s podsestavami – kusovník a pozice po podsestavách (stejně jako list z okna výkresu)
  const big = created ? bomAuto(doc, sheetOptions(sheet()), extras) : null;
  if (big?.level) {
    doc.drawings = switchSheets(doc.drawings!, setSheets(doc, idx), big.level, extras?.level).list;
    log.push(...big.log);
  }
  /** výpočet listu (s kusovníkem a pozicemi) a sloučení dosud nevložených Chytrých kót – kóty a značky se váží na list */
  const computeSheet = async () => {
    const o = sheetOptions(sheet());
    const res = await compute(doc, sheetMeta(doc, sheet(), idx, extras), o);
    if (!doc.draft) noteViews(sheet().id, modelId(doc).sig, res.views); // MG27-17
    if (res.smart && o.dimensions === "smart") {
      const m = mergeSmart(sheet().annotations, o, res.smart, false, res.views);
      if (m) {
        const changes = sheetOutdated(doc, sheet()) ? addChanges(sheet().changes, diffAnns(res.views, sheet().annotations, m.annotations)) : sheet().changes;
        put({ ...sheet(), ...(changes ? { changes } : {}), options: { ...o, smartGen: m.gen } as unknown as Record<string, unknown>, annotations: m.annotations });
      }
    }
    return res;
  };
  // KT28-10: plochy volného tvaru délkovou kótou určit nejde – určuje je 3D model, který jde s výkresem (ISO 16792)
  const noteShape = (res: Awaited<ReturnType<typeof computeSheet>>): boolean => {
    const fr = sheetDimCheck(doc, withAnnotations(res, sheet().annotations), sheet().annotations, sheetOptions(sheet()));
    if (!fr || !freeformTexts(fr).length) return false;
    const m = (sheet().meta ?? {}) as { note?: string };
    put({ ...sheet(), meta: { ...m, note: [m.note?.trim(), tr("Tvar dle 3D modelu")].filter(Boolean).join(" · ") } } as DrawingDoc);
    log.push(tr("✓ poznámka „Tvar dle 3D modelu“ – plochy volného tvaru určuje 3D model předaný s výkresem"));
    return true;
  };
  /** vlna 27 (VM27-11): řady kót mezi pohledy (pohledy uhnou, nebo program řekne proč) a hodnoty mimo osu a obrys */
  const tidyDims = async (res0: DrawingResult, ids: readonly string[], keepText = false): Promise<DrawingResult> => {
    let res = res0;
    const o = sheetOptions(sheet());
    const r = await roomForRows((x) => compute(doc, sheetMeta(doc, sheet(), idx, extras), x), res, o, sheet().annotations, ids);
    if (r.next) {
      put({ ...sheet(), options: r.next.opts as unknown as Record<string, unknown> });
      res = await computeSheet();
      log.push(`ℹ ${roomText(r.back)}`);
    }
    for (const b of r.blocked) {
      const i = sheet().annotations.findIndex((a) => a.id === b.id);
      issue("other", `! ${blockedText(shortId(i, sheet().annotations), b.over)}`, sheet().annotations[i]);
    }
    if (!keepText) {
      const s = slideTexts(res, sheet().annotations, ids);
      if (s.moved.length) put({ ...sheet(), annotations: s.anns });
    }
    return res;
  };
  /** náhled, který dřív umístil `výkres auto`, uhne novému pohledu, řezu nebo rozvržení */
  const isoAway = async (): Promise<boolean> => {
    const o0 = sheetOptions(sheet());
    if (!o0.isoAt) return false;
    const r0 = await computeSheet();
    if (!shapeClashes(r0).some((k) => k.includes("iso")) && !dimsOverIso(withAnnotations(r0, sheet().annotations))) return false;
    put({ ...sheet(), options: { ...o0, isoAt: undefined } as unknown as Record<string, unknown> });
    log.push(tr("ℹ názorný pohled přesunut na volné místo"));
    return true;
  };
  /** vlna 27: značky, které nový pohled, formát nebo měřítko zakryly, na volné místo (ručně posunuté zůstanou) */
  const spread = async (): Promise<boolean> => {
    // náhled, který dřív umístil `výkres auto`, uhne novému pohledu nebo řezu (místa zadaná v příkazu zůstanou)
    await isoAway();
    if (!sheet().annotations.some((a) => ["note", "roughness", "gdt", "datum"].includes(a.type))) return false;
    const res = await computeSheet();
    const r = tidyMarks(res, sheet().annotations);
    if (!r.moved.length) return false;
    put({ ...sheet(), annotations: r.anns });
    log.push(tr("ℹ značky přesunuty na volné místo: {0}", r.moved.map((id) => shortId(r.anns.findIndex((a) => a.id === id), r.anns)).join(", ")));
    return true;
  };
  /** vlna 26: strojařskost listu ze zpětně čteného PDF do protokolu (řádky) i jako ℹ drawing.score */
  const rate = async (made = false) => {
    const [{ scoreLines }, { scoreSheet }, { afterAuto, autoMade }] = [await import("./w26vykres/score"), await import("./w26vykres/score-sheet"), await import("./w28vykresy2/after-auto")];
    let score = await scoreSheet(doc, idx, compute, extras, await env.brief?.());
    // MO28-64: list, který `výkres auto` právě vytvořil, tentýž příkaz znovu nezlepší
    if (autoMade(doc, sheet(), made) && score.losses.length) score = afterAuto(score, { res: await computeSheet(), anns: sheet().annotations, o: sheetOptions(sheet()), view: (k) => VIEW_NAME(k, sheetOptions(sheet())) });
    const l = scoreLines(score);
    log.push(...l);
    issues.push({ level: "note", code: "drawing.score", kind: "other", text: l.map((x) => x.trim()).join(" · "), sheetId: sheet().id });
  };
  /** BD28: tolerance, drsnost, geometrické tolerance a základny z modelu na list; list pak nese otisk nynějších tolerancí */
  const fromModel = async (mode: "fill" | "update", take?: SheetTake): Promise<{ n: number; open: number }> => {
    if (doc.kind === "assembly" || doc.kind === "draft") return { n: 0, open: 0 };
    const spec = tolSig(doc);
    let [n, open] = [0, 0];
    if (spec || (mode === "update" && sheet().basis?.spec)) {
      const { modelToSheet } = await import("./w28bezvykresu/sheet");
      const r = await modelToSheet({
        doc,
        mode,
        base: sheet().basis?.tols,
        take,
        anns: () => sheet().annotations,
        setAnns: (annotations) => void put({ ...sheet(), annotations }),
        compute: computeSheet,
        check: (res) => sheetDimCheck(doc, withAnnotations(res, sheet().annotations), sheet().annotations, sheetOptions(sheet())),
        apply: async (c) => void (doc.drawings = (await applyCmd(doc, c, compute, env)).doc.drawings),
      });
      for (const l of r.log) if (l.startsWith("! ")) issue("other", l); else log.push(l);
      [n, open] = [r.changed, r.open];
    }
    // co se na list nedostalo nebo o čem má rozhodnout člověk, nesmí list vydávat za nynější tolerance
    if (spec || sheet().basis?.spec) {
      const { sheetTols, stampTols } = await import("./w28provazani/sheet-tols");
      const res = await computeSheet();
      const st = sheetTols(doc, sheet(), res, sheetDimCheck(doc, withAnnotations(res, sheet().annotations), sheet().annotations, sheetOptions(sheet())));
      put(stampTols(doc, sheet(), st, { open: open > 0, take, basis: () => basisOf(modelId(doc)) }));
    }
    return { n, open };
  };
  const done = (r: Omit<DrawingCmdResult, "doc" | "log">): DrawingCmdResult => {
    // u více listů se k výsledku připíše list, se kterým příkaz pracoval
    if (setSheets(doc, idx).length > 1 && cmd.k !== "sheet" && cmd.k !== "status") {
      const k = log.findIndex((l) => l.startsWith("✓"));
      if (k >= 0) log[k] += tr(" · list {0}", sheetName(doc, idx));
    }
    const all = [...(r.issues ?? []), ...issues];
    return { doc, log, ...r, ...(all.length ? { issues: all } : {}) };
  };
  switch (cmd.k) {
    case "set": {
      let summary = cmd.summary;
      if (cmd.opts.overview && doc.kind !== "assembly") throw new Error(tr("přehledový list má jen sestava – výkres dílu musí být úplný"));
      if (cmd.opts.bomLevel) {
        // V26-11: úroveň platí pro všechny listy výkresu; ruční úpravy pozic patřily jiným číslům
        if (doc.kind !== "assembly") throw new Error(tr("kusovník po podsestavách – jen výkres sestavy"));
        if (cmd.opts.bomLevel === "subs" && !hasSubs(doc)) throw new Error(tr("sestava nemá podsestavy – kusovník je vždy po dílech"));
        const sw = switchSheets(doc.drawings!, setSheets(doc, idx), cmd.opts.bomLevel, extras?.level);
        doc.drawings = sw.list;
        if (sw.dropped) summary = [...summary, tr("ruční posuny, zámky a přiřazení pozic zrušeny ({0}) – čísla teď patří jiným položkám", sw.dropped)];
      }
      const hadSection = !!sheetOptions(sheet()).section;
      const o = relayout(sheetOptions(sheet()), cmd.opts);
      if (cmd.opts.section?.auto) {
        // Q26-14a: `řez ano` – rovina řezu z geometrie (osa rotačního prvku, jinak střed obálky); protokol řekne, kterou vzal
        const kind = cmd.opts.section.kind;
        put({ ...sheet(), options: { ...o, section: null } as unknown as Record<string, unknown> });
        // díl: obálka z výtahu tělesa; sestava výtah nemá – zkusí se rovina Y = 0 a když těleso mine, vezme se střed rozsahu
        const bbox = (await computeSheet()).brep?.bbox;
        const pick = bbox ? pickSection(doc.features, bbox) : null;
        let sec: DrawingOptions["section"] = pick ? sectionAt(pick.plane, pick.coord, kind) : bbox ? null : sectionAt("XZ", 0, kind);
        let by: "axis" | "center" = pick?.by ?? "axis";
        if (sec && !bbox) {
          put({ ...sheet(), options: { ...o, section: sec } as unknown as Record<string, unknown> });
          const range = ((await computeSheet()).issues ?? []).find((i) => i.kind === "section-miss")?.data?.offsetRange as [number, number] | undefined;
          if (range) {
            sec = range[1] - range[0] > 1e-6 ? { plane: "XZ", offset: Math.round(((range[0] + range[1]) / 2) * 1000) / 1000, normal: true, ...(kind ? { kind } : {}) } : null;
            by = "center";
          }
        }
        o.section = sec;
        const what = sec
          ? tr("řez {0} – {1}", sectionText(sec), by === "axis" ? tr("osou dílu (řez ano)") : tr("středem dílu (řez ano)"))
          : tr("bez řezu – „řez ano“ nenašel těleso; zadejte rovinu: výkres řez XZ odsazení 0");
        summary = summary.map((x) => (x.startsWith(tr("řez osou nebo středem dílu")) ? what + x.slice(tr("řez osou nebo středem dílu").length) : x));
      }
      // Q26-14b: `řez XZ Y=-7` – souřadnice zadaná výslovně; příznak je jen v příkazu (do listu se neukládá)
      const exact = !!cmd.opts.section?.exact;
      if (o.section?.exact) {
        const { exact: _e, ...rest } = o.section;
        void _e;
        o.section = rest;
      }
      const letter = o.section && !hadSection ? yieldSectionLetter(o, sheet().annotations) : null;
      put({ ...sheet(), options: { ...o, ...(letter?.patch ?? {}) } as unknown as Record<string, unknown>, ...(letter ? { annotations: letter.anns } : {}) });
      if (letter) log.push(tr("ℹ písmeno A má řez A–A – dosavadní A na listu je teď {0}", letter.to));
      log.push(tr("✓ výkres: {0}", summary.join(", ") || tr("beze změny voleb")));
      // výpočet listu: řez mimo těleso a „pohledy se nevejdou“ jdou do protokolu (✗ / ⚠) a do `issues`
      const res = await computeSheet();
      // Starší zápis (skripty před vlnou 15 psaly odsazení řezu jako souřadnici na ose: `řez XZ odsazení -57` = rovina Y = −57).
      // Číslo, které v dnešní konvenci (jako u skici) těleso mine, ale jako souřadnice ho protne, se vyloží postaru – řez
      // se uloží v dnešní konvenci a protokol to řekne řádkem ⚠ i s dnešním zápisem (žádná tichá změna vstupu).
      const sec = cmd.opts.section;
      const range = sec?.normal && !exact && !sec.auto ? ((res.issues ?? []).find((i) => i.kind === "section-miss")?.data?.offsetRange as [number, number] | undefined) : undefined;
      if (sec && range) {
        const legacy = sectionAt(sec.plane, sec.offset, sec.kind);
        if (legacy.offset > range[0] + 1e-9 && legacy.offset < range[1] - 1e-9) {
          put({ ...sheet(), options: { ...sheetOptions(sheet()), section: legacy } as unknown as Record<string, unknown> });
          log[log.length - 1] = log[log.length - 1].replace(sectionText(sec), sectionText(legacy));
          await computeSheet();
          await spread();
          const ax = (["X", "Y", "Z"] as const)[SECTION_AXIS[sec.plane]];
          const text = tr("řez {0} odsazení {1} – dnes pište: výkres řez {0} odsazení {4} (nebo souřadnicí: výkres řez {0} {2}={1}); rovina {2} = {3} těleso míjí, číslo vyloženo postaru jako souřadnice {2} = {1} (zápis před sjednocením znaménka se skicou)", sec.plane, fmtN3L(sec.offset), ax, fmtN3L(sectionCoord(sec)), fmtN3L(legacy.offset));
          return done({ changed: true, open: true, issues: [{ level: "warn", code: "drawing.warning", kind: "section-legacy", text, data: { plane: sec.plane, typed: sec.offset, offset: legacy.offset, coord: sectionCoord(legacy) } }] });
        }
      }
      await spread();
      return done({ changed: true, open: true });
    }
    case "auto": {
      // vlna 26 (V26-09, V26-10): strojařský list jedním příkazem – pohledy, formát, měřítko, řez, detaily, kóty, drsnost, razítko
      const { autoSheet } = await import("./w26vykres/auto");
      if (cmd.overview && doc.kind !== "assembly") throw new Error(tr("přehledový list má jen sestava – výkres dílu musí být úplný"));
      if (cmd.overview) put({ ...sheet(), options: { ...sheet().options, overview: true } });
      if (doc.kind === "assembly") {
        // N22-08: platné listy dílů rovnou u sestavy (stejně jako výkres připojit díly)
        const a = await attachParts(doc, extras);
        doc.components = a.components;
        log.push(...a.log);
        // vlna 27 (MG27-06): kusovník se stovkami řádků – pozice po podsestavách, dlouhý kusovník na samostatný list
        const b = bomAuto(doc, sheetOptions(sheet()), extras);
        if (b.level) doc.drawings = switchSheets(doc.drawings!, setSheets(doc, idx), b.level, extras?.level).list;
        if (b.sheet) {
          const s = await applyCmd(doc, { k: "views", cmd: { op: "bomsheet" } } as DrawingCmd, compute, env);
          doc.drawings = s.doc.drawings;
          log.push(...s.log.map((l) => l.replace(/^✓/, " ")));
        }
        log.push(...b.log);
      }
      const plan = () => autoSheet({ doc, idx, compute, ...(extras ? { extras } : {}) }, { ...(cmd.sheet ? { sheet: cmd.sheet } : {}), ...(cmd.step ? { step: true } : {}) });
      let r = await plan();
      // LT28-19: pozice dílu schovaného v podsestavě by ukazovala na cizí součást – podsestava dostane jednu pozici
      const buried = r.res.balloonInfo?.hidden;
      if (buried?.length && hasSubs(doc) && !sheetOptions(sheet()).bomLevel) {
        const was = doc.drawings!;
        doc.drawings = switchSheets(was, setSheets(doc, idx), "subs", extras?.level).list;
        const next = await plan();
        if ((next.res.balloonInfo?.hidden?.length ?? 0) < buried.length) {
          r = next;
          log.push(tr("  kusovník a pozice po podsestavách: {0} dílů je v pohledech schovaných, odkaz by ukazoval na cizí součást. Díly uvádějí výkresy podsestav; po dílech: výkres kusovník díly", buried.length));
        } else doc.drawings = was;
      }
      put(r.sheet);
      log.push(...r.log);
      // vlna 28 (AG28-02): co jediný průchod volby listu neokótoval (R rohů kapsy), dokreslí úplné dokótování; list se nezmění,
      // když tím kót neubude
      if (doc.kind !== "assembly") {
        const lack = async () => {
          const x = await computeSheet();
          const c = sheetDimCheck(doc, withAnnotations(x, sheet().annotations), sheet().annotations, sheetOptions(sheet()));
          return c ? missingItems(c).length : 0;
        };
        const n0 = await lack();
        if (n0) {
          const was = sheet();
          const f = await applyCmd(doc, { k: "dimfill", what: "all", full: true }, compute, env);
          doc.drawings = f.doc.drawings;
          if ((await lack()) < n0) log.push(...f.log.map((l) => l.replace(/^✓/, " ")));
          else put(was);
        }
        // MO28-74: list bez doplněných kót (lopatka) by jinak zůstal s otevřeným bodem, který umí vyřešit sám
        if (idx === 0) {
          const { fullOverlaps } = await import("./w26vykres/frame-gap");
          const count = async () => ((x) => ({ x, n: fullOverlaps(withAnnotations(x, sheet().annotations)).total }))(await computeSheet());
          const was = await count();
          // poznámka prodloužila řádek nad razítkem do kóty: rozmístit znovu, teď už s ní (podruhé se nepřidává)
          if (noteShape(was.x) && (await count()).n > was.n) {
            const again = await applyCmd(doc, cmd, compute, env);
            return { ...again, log: [...again.log, log[log.length - 1]] };
          }
        }
      }
      // tepelné zpracování, tvrdost a povrchová úprava doslova ze zadání do prázdných buněk razítka
      const brief = doc.kind === "assembly" ? undefined : await env.brief?.();
      if (brief?.length) {
        const t = (await import("./w26vykres/treatment")).fillTreatments(sheet().meta as Record<string, unknown>, brief);
        if (t.added.length) {
          put({ ...sheet(), meta: t.meta });
          log.push(tr("  razítko ze zadání: {0}", t.added.join(", ")));
        }
      }
      // tolerance předepsané v modelu (`funkční "Díra 1" H7`) na jejich kóty, pak návrh drsnosti lícovaných ploch
      const { modelTolerances, proposeSurface } = await import("./w26vykres/surface");
      for (const t of modelTolerances(r.dc, r.res, sheet().annotations)) {
        if (mixedGroup(doc, t).length) continue; // společný popis děr s různou tolerancí hlásí fromModel
        try {
          const i = sheet().annotations.findIndex((a) => a.id === t.ann);
          if (i < 0) continue;
          doc.drawings = (await applyCmd(doc, { k: "tol", target: shortId(i, sheet().annotations), tol: t.tol }, compute, env)).doc.drawings;
          log.push(tr("  tolerance z modelu: {0} {1}", t.label, t.tol));
        } catch (e) {
          log.push(tr("! tolerance z modelu {0} {1}: {2}", t.label, t.tol, e instanceof Error ? e.message : String(e)));
        }
      }
      const now = await computeSheet();
      const { planeNeeds } = await import("./w26vykres/plane-surface");
      const sf = proposeSurface(now, sheetOptions(sheet()), sheet().annotations, planeNeeds(doc, String((sheet().meta as Record<string, unknown> | undefined)?.roughness ?? "")), modelRaDias(doc));
      if (sf.added.length) {
        put({ ...sheet(), annotations: sf.anns });
        log.push(tr("  drsnost – návrh K POTVRZENÍ: {0} (platí po výkres drsnost potvrdit)", sf.added.join(", ")));
      }
      if (sf.noRoom.length) log.push(tr("  drsnost bez místa na listu – doplňte značku ručně: {0}", sf.noRoom.join(", ")));
      await fromModel("fill");
      const pc = posCheckLine(doc, sheetOptions(sheet()), now, extras);
      if (pc?.ok) log.push(pc.line);
      else if (pc) issue("other", pc.line);
      if (now.balloonInfo?.hidden?.length) issue("other", tr("⚠ pozice {0}: díl je ve všech pohledech schovaný za jinými, odkaz ukazuje na cizí součást – přidejte řez nebo pohled z druhé strany (výkres řez …, výkres pohledy …)", rangesText(now.balloonInfo.hidden)).replace(/^⚠ /, ""));
      await rate(true);
      return done({ changed: true, open: true });
    }
    case "score": {
      await rate();
      return done({ changed: created, open: false });
    }
    case "mbd": {
      if (doc.kind === "assembly" || doc.kind === "draft") throw new Error(tr("výkres aktualizovat tolerance: jen u výkresu dílu"));
      const cur = idx;
      const curId = activeId;
      for (const j of cmd.all ? doc.drawings!.map((_, k) => k) : [cmd.at ? Math.max(0, doc.drawings!.findIndex((s) => s.id === cmd.at)) : idx]) {
        idx = j;
        activeId = sheet().id;
        const { n, open } = await fromModel("update", cmd.take);
        if (!open) log.push(n ? tr("✓ list {0} nese nynější tolerance modelu – změn {1}", sheetName(doc, idx), n) : tr("✓ list {0} už nese nynější tolerance modelu", sheetName(doc, idx)));
      }
      idx = cur;
      activeId = curId;
      return done({ changed: true, open: false });
    }
    case "confirm": {
      const { confirmProposals } = await import("./w26vykres/proposals");
      const r = confirmProposals(sheet().annotations);
      if (!r.n) {
        log.push(tr("· list nemá navrženou drsnost k potvrzení"));
        return done({ changed: false, open: false });
      }
      put({ ...sheet(), annotations: r.anns });
      log.push(tr("✓ potvrzeno {0} navržených značek drsnosti", r.n));
      return done({ changed: true, open: false });
    }
    case "meta": {
      const m = { ...(sheet().meta as Record<string, unknown>) };
      if (cmd.field === "roughness") {
        // obecná drsnost = buňka razítka se značkou ISO 1302 (vlna 23, R1); starší dokumenty ji měly v poznámce – tam se odebere
        const base = String(m.note ?? "").replace(/\s*·?\s*Nepředepsaná drsnost [^·]*/u, "").trim();
        if (base !== String(m.note ?? "").trim()) m.note = base || undefined;
        m.roughness = /^\d/.test(cmd.value.trim()) ? `Ra ${cmd.value.trim()}` : cmd.value.trim();
        log.push(tr("✓ obecná drsnost {0} (razítko)", String(m.roughness)));
      } else if (cmd.field === "tolerance") {
        // ISO 2768 třída (mK, f H …), tabulka podle desetinných míst nebo text; „ne“ = zrušit (cad/title-block.ts)
        log.push(applyGeneralTol(m, cmd.value));
      } else if (cmd.field === "note") {
        log.push(...agentNote(m, cmd.value));
      } else {
        m[cmd.field] = cmd.value;
        log.push(tr("✓ hrany: {0}", cmd.value));
      }
      confirmTitleKeys(m, [cmd.field]);
      // rozpor v buňce (D3) vyřeší výslovná hodnota té buňky (`výkres drsnost`, `výkres nepředepsané`, `výkres hrany`)
      if (Array.isArray(m.titleConflicts)) {
        const left = (m.titleConflicts as TitleConflict[]).filter((c) => c.key !== cmd.field);
        if (left.length) m.titleConflicts = left;
        else delete m.titleConflicts;
      }
      put({ ...sheet(), meta: m });
      if (cmd.field === "note" && m.noteBy === "agent") checkNotesBudget(doc, idx, tr("poznámka „{0}“", cmd.value));
      return done({ changed: true, open: false });
    }
    case "dim": {
      // funkční rozměry a polohy děr se pamatují u listu (prázdné / auto = zrušit) – B8, B12
      let o: DrawingOptions = { ...sheetOptions(sheet()), dimensions: cmd.mode, ...(cmd.style ? { dimStyle: cmd.style } : {}), ...(cmd.functional ? { dimFunctional: cmd.functional.length ? cmd.functional : undefined } : {}), ...(cmd.holes ? { dimHoles: cmd.holes === "auto" ? undefined : cmd.holes } : {}) };
      if (cmd.mode !== "smart") {
        const keep = sheet().annotations.filter((a) => !a.auto);
        const removed = sheet().annotations.length - keep.length;
        put({ ...sheet(), options: { ...o, smartGen: undefined, smartOff: undefined } as unknown as Record<string, unknown>, annotations: keep });
        log.push(cmd.mode === "overall" ? tr("✓ kóty: jen celkové rozměry (odstraněno vygenerovaných: {0})", removed) : cmd.mode === "auto" ? tr("✓ kóty: Auto + Ø – základní kóty zapečené do pohledů (odstraněno vygenerovaných: {0})", removed) : tr("✓ kóty: žádné automatické (odstraněno vygenerovaných: {0})", removed));
        return done({ changed: true, open: true });
      }
      // polohy děr kótami (souřadnicově / od hran) = tabulka děr je na listu navíc (polohy dvakrát) → vypne se;
      // tabulkou = tabulka se zapne (pohled tabulky volí jádro – ten, kde jsou díry)
      let tableNote = "";
      if ((cmd.holes === "ordinate" || cmd.holes === "chain") && o.holeTable) {
        o = { ...o, holeTable: false };
        tableNote = tr(" · tabulka děr vypnuta – polohy děr jsou kótami (zpět: kótovat díry tabulka)");
      } else if (cmd.holes === "table") o = { ...o, holeTable: true };
      let res = await compute(doc, sheetMeta(doc, sheet(), idx, extras), o);
      if (!res.smart) throw new Error(tr("jádro nevrátilo Chytré kóty"));
      let m = mergeSmart(sheet().annotations, o, res.smart, true, res.views)!;
      // B8: pomocná kóta s tolerancí = řetěz přeurčený funkčními rozměry → pomocnou bude funkční rozměr bez tolerance
      const tolRef = m.annotations.find((a): a is DimA => isChainDim(a) && a.prefix === "(" && (!!a.tolerance || !!splitSuffix(a).user.trim()));
      let overNote = "";
      if (tolRef && o.dimFunctional?.length) {
        const value = dimValue(res.views, tolRef);
        const od = overdeterminedChain(chainMembers(res.views, m.annotations, tolRef.view), value, o.dimFunctional);
        if (od && "drop" in od) {
          o = { ...o, dimFunctional: o.dimFunctional.filter((v) => !sameSize(v, od.drop)) };
          const r2 = await compute(doc, sheetMeta(doc, sheet(), idx, extras), o);
          if (r2.smart) {
            res = r2;
            m = mergeSmart(sheet().annotations, o, r2.smart, true, r2.views)!;
            overNote = tr("! řetěz byl přeurčený (funkční byly všechny jeho rozměry) – pomocnou kótou je funkční rozměr bez tolerance {0}, tolerovaný {1} zůstává funkční", fmtN3(od.drop), fmtN3(value));
          }
        } else overNote = tr("! pomocná kóta {0} nese toleranci – řetěz je přeurčený (všechny jeho rozměry jsou funkční a tolerované); zrušte funkčnost jednoho rozměru (kótovat … funkční …)", annLabel(res.views, tolRef));
      }
      // popis přes čáru jiné kóty se odsune hned, ne až po `výkres dokótovat`
      put({ ...sheet(), options: { ...o, smartGen: m.gen, smartOff: [] } as unknown as Record<string, unknown>, annotations: clearHits(res, m.annotations) });
      const rep = res.smart!.report;
      const per = Object.entries(rep.perView).map(([k, n]) => `${VIEW_NAME(k, o)} ${n}`).join(", ");
      log.push(tr("✓ Chytré kóty ({0}): {1} kót a popisů – {2} · očekávaných rozměrů {3}", o.dimStyle === "baseline" ? tr("od základny") : tr("řetězově"), res.smart!.annotations.filter((a) => a.type !== "centerline").length, per || "—", rep.expected) + smartExtras(o, rep) + tableNote);
      if (overNote) issue("other", overNote);
      for (const v of o.dimFunctional ?? []) if (!rep.functional?.some((x) => x === v)) issue("other", tr("! funkční rozměr {0}: na listu není délková kóta s touto hodnotou (hodnoty kót: výkres stav)", fmtN3(v)));
      for (const s of rep.skipped) issue("dims-skipped", tr("! vynecháno: {0}", s));
      return done({ changed: true, open: true });
    }
    case "extra": {
      const r = await applyExtra({ sheet, put, compute: computeSheet, uid }, cmd);
      log.push(...r.log);
      if (r.rows?.length) await tidyDims(await computeSheet(), r.rows);
      if (r.ann?.type === "arclen") {
        const res = await computeSheet();
        const list = sheet().annotations;
        const over = overlappingTexts(res, list.slice(0, -1), r.ann);
        if (over.length) issue("overlap", tr("! text kóty se překrývá s „{0}“ – změňte odsazení: výkres upravit {1} odsazení=…", over.join("“, „"), shortId(list.length - 1, list)), r.ann);
        if (outsideFrame(res, r.ann)) issue("frame", tr("! kóta přesahuje rámeček listu – zmenšete odsazení: výkres upravit {0} odsazení=…", shortId(list.length - 1, list)), r.ann);
      }
      return done({ changed: r.changed, open: r.changed });
    }
    case "feedback": {
      const r = await applyFeedback({ doc, sheet, put, compute: computeSheet }, cmd);
      log.push(...r.log);
      return done({ changed: r.changed, open: false });
    }
    case "recompute": {
      // R15: přepočet výkresu po změně modelu – kóty dostanou nové hodnoty (tolerance a styl zůstanou), osiřelé kóty se
      // vypíšou (nesmažou), razítko přepočtu = nynější model; potom znovu kontrola úplnosti kót a překryvů (R15e). Nálezy
      // s kódem (neúplné kóty, osiřelé kóty, překryvy) dá vyhodnocení listu na konci bloku – tady jen přehled
      const id = modelId(doc);
      const list = cmd.all ? doc.drawings!.map((_, j) => j) : [idx];
      const cur = idx;
      let any = false;
      for (const j of list) {
        idx = j;
        const pre = sheet().annotations; // vlna 25 kolo 4: texty kót před přepočtem (drawing-recompute-values.ts)
        const res = await computeSheet();
        const s0 = sheet();
        const o = sheetOptions(s0);
        const r = recomputeSheet(s0, res.views, id, doc);
        if (r.changed) {
          const changes = addChanges(s0.changes, [...r.views, ...diffAnns(res.views, s0.annotations, r.sheet.annotations)]);
          put({ ...r.sheet, ...(changes ? { changes } : {}) });
          any = true;
        }
        const name = s0.name || tr("List {0}", j + 1);
        const head = r.outdated ? tr("✓ výkres přepočítán: list „{0}“ z modelu {1} → {2}", name, r.outdated.from, r.outdated.to) : tr("✓ list „{0}“ odpovídá modelu {1} – přepočet", name, id.rev);
        // Chytré kóty a popisy děr se přegenerují s novou hodnotou – i ty patří do výpisu (dřív „žádná nová hodnota“ u Ø40 → Ø42)
        const regen = valueChanges(res.views, pre, sheet().annotations, new Set(r.settled.map((x) => x.index)));
        const nNew = r.settled.length + regen.length;
        const vals = nNew ? tr(" · kóty s novou hodnotou {0}: {1} – tolerance, uložení, přípony, text a poloha popisku zůstaly", nNew, [...r.settled.slice(0, 8).map((x) => settledText(x, res.views)), ...regen].slice(0, 8).join(", ") + (nNew > 8 ? " …" : "")) : tr(" · kóty sedí na geometrii (žádná nová hodnota)");
        log.push(head + vals);
        if (r.views.length) log.push(tr("  změněné pohledy: {0}", r.views.map((c) => changeText(c)).join(", ")));
        const orph = orphanText(r.orphans, o, res.views);
        if (orph) log.push(`  ${orph}`);
        if (s0.issued && sheetState(doc, s0) === "stale") log.push(tr("  vydání: rev. {0} z modelu {1} se přepočtem nepřepisuje – list zůstává zastaralý, vydejte novou revizi (výkres vydat {2})", s0.issued.rev, s0.issued.modelRev, nextRevOf(s0.issued.rev)));
        // R15e: znovu kontrola úplnosti kót (stopa f) a překryvů listu – nový prvek bez kóty je hned vidět
        const anns = sheet().annotations;
        const out = withAnnotations(res, anns);
        const dc = sheetDimCheck(doc, out, anns, o);
        if (dc) log.push(`  ${dimCheckLine(dc)}`);
        log.push(`  ${tr("Překryvy na listu: {0}", fullOverlaps(out).total)}`);
      }
      idx = cur;
      return done({ changed: any, open: false });
    }
    case "dimcheck": {
      // kontrola kót pro výrobní úplnost po položkách (bod 18): ✓ / ◐ / ✗ / – (nezkontrolováno), čísla pro `výkres doplnit kóty 3 5`
      const res = await computeSheet();
      const anns = sheet().annotations;
      const dc = sheetDimCheck(doc, withAnnotations(res, anns), anns, sheetOptions(sheet()));
      if (!dc) {
        // GUI-B08 (K1-7): list sestavy – celkové / připojovací rozměry, kusovník, pozice a výkresy vyráběných dílů
        const wr = withAnnotations(res, anns);
        const asm = asmSheetCheck(doc, sheet(), wr, sheetOptions(sheet()), { agent: agentSheet(sheet()), partHasDrawing: partDrawingOf(extras) });
        if (asm) {
          log.push(...asm.lines);
          return done({ changed: created, open: false, issues: asm.issues });
        }
        log.push(tr("kontrola kót: list sestavy – rozměry dílů se kontrolují na výkresech dílů"));
        return done({ changed: created, open: false });
      }
      if (cmd.brief) {
        // K1-6: výkres kontrola úplnosti – n/n a seznam chybějících (entita, pohled), čísla pro `výkres doplnit kóty 3 5`
        const miss = missingItems(dc);
        // stav nese hlášení drawing.dims-incomplete (agent ✗, člověk ⚠) – řádky výpisu jsou jen údaje
        log.push(tr("Úplnost kót: velikosti {0}/{1} · polohy {2}/{3}{4}", dc.size.ok, dc.size.total, dc.pos.ok, dc.pos.total, miss.length ? tr(" – chybí {0}", miss.length) : ""));
        for (const q of miss) log.push(`  · ${dc.items.indexOf(q) + 1}. ${itemText(q)}`);
        if (dc.unchecked.length) log.push(tr("  · nezkontrolováno: {0}", dc.unchecked.join("; ")));
        if (dc.overridden?.length) log.push(tr("  · ručně přepsaný text kóty se nepočítá (R13): {0}", dc.overridden.map((o) => `„${o.text}“`).join(", ")));
        if (miss.length) log.push(tr("  → výkres dokótovat (doplní chybějící kóty), nebo výkres doplnit kóty {0}", miss.slice(0, 3).map((q) => dc.items.indexOf(q) + 1).join(" ")));
        return done({ changed: created, open: false, issues: dimCheckIssues(dc, { sheetId: sheet().id, withTol: true, agent: agentSheet(sheet()) && !isControlSheet(doc, sheet()) }) });
      }
      log.push(...dimCheckDetail(dc));
      const agentC = agentSheet(sheet()) && !isControlSheet(doc, sheet());
      return done({ changed: created, open: false, issues: [...dimCheckIssues(dc, { sheetId: sheet().id, withTol: true, agent: agentC }), ...tolRuleIssues(doc, sheet(), res, anns, dc, { agent: agentC })] });
    }
    case "dimfill": {
      // doplnit chybějící kóty podle kontroly (= GUI „Doplnit“): poloha od hrany dílu / základny, velikost mezi hranami prvku, Ø
      // díry; každá kóta se ověří kontrolou (Q-X6), `výkres dokótovat` opakuje, dokud přibývá (K1-6)
      let res = await computeSheet();
      let o = sheetOptions(sheet());
      let anns0 = sheet().annotations;
      let wr = withAnnotations(res, anns0);
      let dc = sheetDimCheck(doc, wr, anns0, o);
      if (!dc) throw new Error(cmd.full ? tr("výkres dokótovat: jen u výkresu dílu (list sestavy: výkres kontrola kót)") : tr("výkres doplnit kóty: jen u výkresu dílu"));
      // M1-18: Ø šikmé díry se kótuje jen v pohledu podél její osy – dokótovat ho založí sám (pomocný pohled ve směru proti
      // vrtání, jako by se do díry dívalo), pak kótu doplní; úhel osy patří do pohledu, kde osa leží v rovině pohledu
      let auxMade = false;
      if (cmd.full) {
        const { aux, made } = obliqueHoleAux(dc, res.views, o);
        for (const x of made) log.push(tr("✓ pomocný pohled {0} ve směru osy šikmé díry {1} (směr {2}) – Ø díry se kótuje v něm", x.label, x.name, x.dir.map(fmtN).join(" ")));
        if (made.length) {
          put({ ...sheet(), options: { ...sheet().options, aux } as Record<string, unknown> });
          res = await computeSheet();
          o = sheetOptions(sheet());
          anns0 = sheet().annotations;
          wr = withAnnotations(res, anns0);
          dc = sheetDimCheck(doc, wr, anns0, o) ?? dc;
          auxMade = true;
        }
      }
      const onlyOpt = cmd.only ? { only: (_q: DimReq, i: number) => cmd.only!.includes(i) } : {};
      let f = fillDims(doc, wr, anns0, o, { which: cmd.what, passes: cmd.full ? 4 : 1, base: res, ...onlyOpt });
      // kapsa / zaoblení / díra zespodu: v pohledech je jen jako skryté hrany (list bez skrytých hran ji neukazuje, R4 kapsy
      // nemá kružnici, ke které by se kóta přichytila) – dokótovat zkusí skryté hrany a ponechá je, jen když kóty přibydou
      // (souhra kol 4: kapsa R4 zespodu „nejde doplnit automaticky“)
      let hidMade = false;
      let viewMade = false;
      const refill = async (add: Record<string, unknown>, from: DrawingAnnotation[] = f.anns) => {
        const prev = sheet();
        put({ ...prev, options: { ...prev.options, ...add }, annotations: from });
        const r2 = await computeSheet();
        const a2 = sheet().annotations;
        const f2 = fillDims(doc, withAnnotations(r2, a2), a2, sheetOptions(sheet()), { which: cmd.what, passes: 4, base: r2, ...onlyOpt });
        const made = sheet();
        put(prev);
        return { made, r2, f2 };
      };
      const accept = ({ made, r2, f2 }: Awaited<ReturnType<typeof refill>>, fresh = false) => {
        put(made);
        res = r2;
        if (fresh) {
          f = f2;
          return;
        }
        const first = f.added.map((x) => ({ item: x.item, ann: f2.anns.find((a) => a.id === x.ann.id) ?? x.ann }));
        f = { ...f2, added: [...first, ...f2.added], moved: [...(f.moved ?? []), ...(f2.moved ?? [])], removed: [...(f.removed ?? []), ...(f2.removed ?? [])], off: [...(f.off ?? []), ...(f2.off ?? [])], aux: [...(f.aux ?? []), ...(f2.aux ?? [])] };
      };
      if (cmd.full && f.failed.length && !o.hidden) {
        const t = await refill({ hidden: true });
        if (t.f2.added.length && t.f2.failed.length < f.failed.length) {
          accept(t);
          hidMade = true;
          log.push(tr("✓ skryté hrany zapnuty – prvky viditelné jen skrytými hranami (kapsa, díra zespodu) se kótují na nich"));
        }
      }
      // rozměr, který v žádném pohledu listu vidět není (díry v přírubě hrdla ze strany, šířka výřezu v ose Y) – chybějící
      // průmět se přidá sám; vybere se pohled, se kterým ubude nejvíc chybějících kót
      const cutOk = (t: Awaited<ReturnType<typeof refill>>) => !!t.f2.after && !(t.r2.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost");
      if (cmd.full && !cmd.only && f.after) {
        const sc = shaftCut(o.hidden ? missingItems(f.after) : f.after.items, res.brep, res.views);
        if (sc) {
          const o1 = sheetOptions(sheet());
          const label = nextViewLetter(o1, true);
          const { item, d, behind, ...cut } = sc;
          const t = await refill({ hidden: o.hidden || behind, cuts: [...(o1.cuts ?? []), { ...cut, id: uid(), label }] }, anns0).catch((e) => quiet(e, "drawing-agent.addCut", null));
          if (t && cutOk(t) && missingItems(t.f2.after!).length <= missingItems(f.after).length - (isMissing(item) ? 1 : 0)) {
            accept(t, true);
            viewMade = true;
            hidMade = !o.hidden && behind;
            log.push(tr("✓ přidán vynesený průřez {0}–{0} osazením Ø{1} – {2} v podélných pohledech není vidět", label, fmtN(d), item.label));
          }
        }
      }
      if (cmd.full && !cmd.only)
        for (let g = 0; g < 2 && f.after && missingItems(f.after).length; g++) {
          const n0 = missingItems(f.after).length;
          const have = sheetOptions(sheet()).views;
          let best: { key: ViewKey; t: Awaited<ReturnType<typeof refill>>; n: number; away: number } | null = null;
          for (const key of ["front", "left", "top", "right", "bottom", "back"] as const) {
            if (have[key]) continue;
            // kóty se doplní znovu od začátku: díra patří do pohledu, kde je vidět, ne na skryté hrany ostatních
            const t = await refill({ views: { ...have, [key]: true } }, anns0).catch((e) => quiet(e, "drawing-agent.addView", null));
            if (!t || !cutOk(t)) continue;
            const n = missingItems(t.f2.after!).length;
            // stejně úplné pohledy: ten, ze kterého jsou díry vidět (bez „z pravé strany“ v popisu)
            const away = t.made.annotations.filter((a) => a.type === "callout" && a.lines.slice(1).some(isSideLine)).length;
            if (n < (best?.n ?? n0) || (best && n === best.n && away < best.away)) best = { key, t, n, away };
            if (!n && !away) break;
          }
          if (!best) break;
          const more = missingItems(f.after).filter((q) => !missingItems(best!.t.f2.after!).some((x) => x.id === q.id));
          accept(best.t, true);
          viewMade = true;
          log.push(tr("✓ přidán pohled {0} – v dosavadních pohledech nejde okótovat: {1}", VIEW_NAME(best.key), more.map((q) => q.label).join(", ")));
        }
      // ramena a body doplněných kót rovnou na geometrii pohledu – jinak by je export měl za kóty posunuté změnou modelu
      f.anns = f.anns.map((a) => {
        const x = f.added.find((y) => y.ann === a);
        if (!x || a.type !== "dim" || a.auto) return a;
        // konec u kraje (střed výřezu 1,5 mm od hrany) se nesmí usadit na sousední hranu – z 58,5 by bylo podruhé 60
        const b = settleDim(res.views, a as DimAnn);
        return Math.abs(dimValue(res.views, b) - dimValue(res.views, a)) > 0.02 ? a : (x.ann = b);
      });
      markFilled(f.added);
      const added = f.added.map((x) => `${shortId(f.anns.indexOf(x.ann), f.anns)} ${annLabel(res.views, x.ann)} (${x.item.label})`);
      // vd1: duplicitní kóty nahrazené informativnější (52 → Ø52, 165 × 165 → Ø165) – odebrané vygenerované se už negenerují
      const offKeys = f.off ?? [];
      const dropped = f.removed ?? [];
      if (added.length || dropped.length || f.aux?.length) {
        const prev = sheet();
        put({ ...prev, annotations: f.anns, ...(offKeys.length ? { options: { ...prev.options, smartOff: [...new Set([...((prev.options as { smartOff?: string[] }).smartOff ?? []), ...offKeys])] } as Record<string, unknown> } : {}) });
      }
      let laid: string | null = null;
      // KT28-10: překryv, který na listu zůstal po `výkres auto`, se uklidí i bez doplněné kóty
      let tidied = false;
      if (cmd.full && (added.length || overlapsAll(withAnnotations(res, sheet().annotations)))) {
        const o1 = sheetOptions(sheet());
        const l = await layoutRows((x) => compute(doc, sheetMeta(doc, sheet(), idx, extras), x), res, o1, sheet().annotations);
        const after = l && sheetDimCheck(doc, withAnnotations(l.res, l.anns), l.anns, l.opts);
        if (l && after && missingItems(after).length <= (f.after ? missingItems(f.after).length : 0)) {
          put({ ...sheet(), options: { ...l.opts } as Record<string, unknown>, annotations: l.anns });
          res = await computeSheet();
          f.anns = sheet().annotations;
          for (const x of f.added) x.ann = f.anns.find((a) => a.id === x.ann.id) ?? x.ann;
          laid = laidText(l);
          tidied = true;
        }
        // víc místa kolem pohledů: popis, který se předtím nevešel, vygenerovaly Chytré kóty samy – doplněná náhrada je druhá
        const twice = filledTwice(res.views, sheet().annotations, new Set(f.added.map((x) => x.ann.id)));
        if (twice.size) {
          const left = sheet().annotations.filter((a) => !twice.has(a.id));
          const chk = sheetDimCheck(doc, withAnnotations(res, left), left, sheetOptions(sheet()));
          if (chk && missingItems(chk).length <= (f.after ? missingItems(f.after).length : 0)) {
            put({ ...sheet(), annotations: left });
            f.anns = left;
            f.added = f.added.filter((x) => !twice.has(x.ann.id));
            if (f.moved) f.moved = f.moved.filter((x) => !twice.has(x.id));
          }
        }
      }
      // poslední překryvy: hodnota podél čáry, řada o rozestup, popis na volné místo (i po `výkres doplnit kóty`)
      if (cmd.full || added.length) {
        const clear = clearHits(res, sheet().annotations);
        if (clear.some((a, i) => a !== sheet().annotations[i])) {
          put({ ...sheet(), annotations: clear });
          tidied = true;
          res = await computeSheet();
          f.anns = sheet().annotations;
          for (const x of f.added) x.ann = f.anns.find((a) => a.id === x.ann.id) ?? x.ann;
        }
      }
      // odkaz na skrytou hranu, kterou jiný pohled ukazuje; nahuštěné drobné kóty do zvětšeného detailu
      let detailMade: Awaited<ReturnType<typeof crowdDetails>> = null;
      let shownIn: ReturnType<typeof revealCallouts>["moved"] = [];
      if (cmd.full && doc.kind !== "assembly") {
        const rv = revealCallouts(res, sheet().annotations);
        const chk = rv.moved.length ? sheetDimCheck(doc, withAnnotations(res, rv.anns), rv.anns, sheetOptions(sheet())) : null;
        if (chk && missingItems(chk).length <= (f.after ? missingItems(f.after).length : 0)) {
          const prev = sheet();
          put({ ...prev, annotations: rv.anns, ...(rv.off.length ? { options: { ...prev.options, smartOff: [...new Set([...(sheetOptions(prev).smartOff ?? []), ...rv.off])] } as Record<string, unknown> } : {}) });
          res = await computeSheet();
          shownIn = rv.moved;
        }
        detailMade = await crowdDetails(res, sheetOptions(sheet()), sheet().annotations, {
          compute: (x) => compute(doc, sheetMeta(doc, sheet(), idx, extras), sheetOptions({ ...sheet(), options: x as Record<string, unknown> })),
          check: (r, a, x) => sheetDimCheck(doc, withAnnotations(r, a), a, sheetOptions({ ...sheet(), options: x as Record<string, unknown> })),
          missing: (r) => missingItems(r).length,
          sync: (r: SmartResult, a, x) => {
            const o1 = sheetOptions({ ...sheet(), options: x as Record<string, unknown> });
            const m = r.smart && o1.dimensions === "smart" ? mergeSmart(a, o1, r.smart, false, r.views) : null;
            return m ? { anns: m.annotations, opts: { ...x, smartGen: m.gen } as Partial<DrawingOptions> } : { anns: a, opts: x };
          },
        });
        if (detailMade) {
          put({ ...sheet(), options: { ...detailMade.opts } as Record<string, unknown>, annotations: detailMade.anns });
          res = await computeSheet();
        }
        if (detailMade || shownIn.length) {
          f.anns = sheet().annotations;
          for (const x of f.added) x.ann = f.anns.find((a) => a.id === x.ann.id) ?? x.ann;
          if (f.moved) f.moved = f.moved.filter((m) => f.anns.some((a) => a.id === m.id && a.view !== "sheet"));
        }
      }
      // KT28-10: detail, který si program založil a kóta z něj po dokótování zmizela, nic neříká – odebere se
      if (cmd.full && sheetOptions(sheet()).details?.some((d) => d.auto)) {
        const gone = new Set(detailIssues(res, sheet().annotations).flatMap((q) => ((q.data as { details?: string[] } | undefined)?.details ?? [])));
        const o1 = sheetOptions(sheet());
        const left = (o1.details ?? []).filter((d) => !d.auto || !gone.has(d.label));
        if (left.length < (o1.details ?? []).length) {
          const lt = closeLetterGaps({ ...o1, details: left }, sheet().annotations); // MO28-65: písmena po sobě
          put({ ...sheet(), options: { ...o1, details: lt?.details ?? left } as unknown as Record<string, unknown>, ...(lt ? { annotations: lt.anns } : {}) });
          if (lt) f.anns = sheet().annotations;
          for (const x of f.added) x.ann = f.anns.find((a) => a.id === x.ann.id) ?? x.ann;
          tidied = true;
          res = await computeSheet();
        }
      }
      let shapeNoted = false;
      if (cmd.full && doc.kind !== "assembly" && idx === 0) {
        if (noteShape(res)) {
          shapeNoted = true;
          res = await computeSheet();
          if (f.after) f.after = sheetDimCheck(doc, withAnnotations(res, sheet().annotations), sheet().annotations, sheetOptions(sheet())) ?? f.after;
        }
      }
      if (added.length || tidied) {
        // KT28-10: zvětšený formát nebo nové řady posunou pohledy – náhled a hodnoty úhlů uhnou, ať list nezůstane s překryvy
        await isoAway();
        res = await computeSheet();
        const room = angleRoom(res, sheet().annotations);
        if (room.after < room.before) {
          put({ ...sheet(), annotations: room.anns });
          f.anns = sheet().annotations;
          res = await computeSheet();
        }
      }
      if (cmd.full && (added.length || tidied || shapeNoted)) {
        const c = await clearAfterNote(res, sheetOptions(sheet()), sheet().annotations, (x) => compute(doc, sheetMeta(doc, sheet(), idx, extras), sheetOptions({ ...sheet(), options: x as Record<string, unknown> })));
        if (c) {
          put({ ...sheet(), annotations: c.anns, ...(c.shift ? { options: { ...sheet().options, viewShift: c.shift } as Record<string, unknown> } : {}) });
          f.anns = sheet().annotations;
          for (const x of f.added) x.ann = f.anns.find((q) => q.id === x.ann.id) ?? x.ann;
          tidied = true;
          res = await computeSheet();
        }
      }
      log.push(added.length ? tr("✓ doplněno kót: {0} – {1}", added.length, added.join(" · ")) : tr("ℹ žádná kóta nedoplněna"));
      if (dropped.length) log.push(tr("  odebrány duplicitní kóty (týž rozměr list kótuje jinak): {0}", dropped.map((a) => annLabel(res.views, a)).join(" · ")));
      if (f.aux?.length) log.push(tr("  do závorky (rozměr určují i jiné kóty, R18b): {0}", f.aux.map((a) => annLabel(res.views, a)).join(" · ")));
      if (laid) log.push(laid);
      for (const m of shownIn) log.push(tr("  popis {0} přesunut do pohledu {1} – tam je hrana vidět", annLabel(res.views, f.anns.find((a) => a.id === m.id)!), VIEW_NAME(m.to)));
      for (const d of detailMade?.made ?? []) log.push(tr("  detail {0} ({1}): nahuštěné kóty přesunuty z pohledu {2} – {3}", d.label, scaleLabel(d.scale), VIEW_NAME(d.view), d.ids.map((id) => annLabel(res.views, f.anns.find((a) => a.id === id)!, res)).join(" · ")));
      // OPP1-23: kóty, jejichž text by překryl obrys / jiný text, jsou odsunuté do volné řady mimo obrys (Ø / R odkazem ven)
      if (f.moved?.length) log.push(tr("  rozmístěno bez překryvů: {0}", f.moved.map((m) => { const k = f.anns.findIndex((a) => a.id === m.id); return `${shortId(k, f.anns)} ${annLabel(res.views, f.anns[k])}`; }).join(" · ")));
      if (f.failed.length) issue("other", tr("! nejde doplnit automaticky: {0} – zadejte kótu sami (výkres kóta …)", f.failed.map((x) => `${x.item.label} – ${x.why}`).join("; ")));
      // kolo 18 (pravda, AG1-02): jeden seznam s kontrolou úplnosti (nic mlčky vynechaného) + neúčinné opakování dokótovat
      {
        const fr = (await import("./w25pravda18/fill-repeat")).fillRepeat((sheet().options as { fillTried?: string }).fillTried, f.failed.map((x) => x.item.label), (f.after?.items ?? []).filter((q) => isMissing(q)).map((q) => q.label), added.length > 0 || dropped.length > 0 || auxMade || hidMade || viewMade);
        if (fr.silent.length) issue("other", tr("! kontrola úplnosti chce i položky, které dokótovat nedoplnil: {0} – zadejte kótu sami (výkres kóta …)", fr.silent.join("; ")));
        if (fr.repeat) {
          const t = tr("dokótovat znovu beze změny – chybí tytéž položky jako po minulém dokótování ({0}); další opakování nic nezmění: kótu zadejte ručně (výkres kóta …), nebo předat blokováno \"důvod\" a nahlaste (mcad report)", fr.key);
          log.push(`! ${t}`);
          issues.push({ level: "warn", code: "drawing.fill-repeat", kind: "other", text: t, sheetId: sheet().id });
        }
        const prevTried = (sheet().options as { fillTried?: string }).fillTried;
        if ((fr.key || prevTried !== undefined) && prevTried !== fr.key) put({ ...sheet(), options: { ...sheet().options, fillTried: fr.key } as Record<string, unknown> });
      }
      if (cmd.full) await fromModel("fill");
      if (f.after) log.push(cmd.full ? tr("Úplnost kót po dokótování: velikosti {0}/{1} · polohy {2}/{3}", f.after.size.ok, f.after.size.total, f.after.pos.ok, f.after.pos.total) : dimCheckLine(f.after));
      return done({ changed: tidied || shapeNoted || added.length > 0 || dropped.length > 0 || auxMade || hidMade || viewMade || !!detailMade || shownIn.length > 0, open: tidied || shapeNoted || added.length > 0 || dropped.length > 0 || auxMade || hidMade || viewMade || !!detailMade || shownIn.length > 0 });
    }
    case "tolcheck": {
      const res = await computeSheet();
      const r = tolCheckLines(res.views, sheet().annotations, sheetOptions(sheet()), env.referenceDims ? env.referenceDims(doc) : null);
      log.push(...r.lines);
      return { ...done({ changed: created, open: false }), ...(r.issues.length ? { issues: r.issues } : {}) };
    }
    case "tol": {
      // desetinná čárka podle jazyka listu (skript s tečkami „-0.005“ → „-0,005“ na českém výkrese)
      const tolS = localDecimals(cmd.tol);
      const res = await computeSheet();
      let views = res.views;
      let anns = sheet().annotations;
      let so = sheetOptions(sheet());
      // kóta podle ČÍSELNÉ hodnoty modelu (±1e-6; B7), druhu (Ø, M, R), nebo id (a12); `pohled …` zúží výběr
      let hits = findDims(views, anns, cmd.target);
      if (/^a\d+$/i.test(cmd.target)) hits = resolveAnns(views, anns, cmd.target, true).map((i) => anns[i]);
      if (cmd.view) hits = hits.filter((a) => a.view === cmd.view);
      const dimList = () => annList(views, anns, so, (a) => a.type === "dim" || a.type === "callout") || "—";
      if (!hits.length) throw new Error(tr("kóta „{0}“{1} na výkrese není – kóty: {2}", cmd.target, cmd.view ? tr(" (pohled {0})", VIEW_NAME(cmd.view, so)) : "", dimList()));
      // pomocná kóta v závorce se netoleruje (ISO 129-1): shoduje-li se zadání i s jinou kótou, platí ta jiná
      const isRef = (a: DrawingAnnotation) => a.type === "dim" && a.prefix === "(";
      // starší dokument: ruční náhradní kóta (dřív se pomocná kóta tolerovat nedala) se stejnou hodnotou jako vygenerovaná
      // pomocná kóta řetězu → převede se vygenerovaná a ruční duplicita se odstraní (B8)
      const refHits = hits.filter(isRef);
      const manual = refHits.length && isChainDim(refHits[0]) ? hits.filter((a) => !isRef(a)) : [];
      const dupes = manual.length && manual.every((a) => !a.auto && a.type === "dim" && a.view === refHits[0].view && a.kind === (refHits[0] as DimA).kind) ? manual : [];
      if (dupes.length) hits = refHits;
      else if (refHits.length && refHits.length < hits.length) hits = hits.filter((a) => !isRef(a));
      let converted = "";
      if (hits.every(isRef) && so.dimensions === "smart" && isChainDim(hits[0])) {
        // B8: tolerance na pomocné kótě = rozměr je funkční → řetěz se přepočte (pomocnou kótou bude jiný článek); byly-li by
        // pak funkční všechny rozměry řetězu (přeurčený), pomocným bude funkční rozměr bez tolerance
        const ref = hits[0] as DimA;
        const value = dimValue(views, ref);
        const members = chainMembers(views, anns, ref.view);
        const od = overdeterminedChain(members, value, so.dimFunctional ?? []);
        if (od && "stuck" in od) throw new Error(tr("rozměr {0} nelze tolerovat: řetěz {1} by byl přeurčený – všechny jeho rozměry jsou funkční a ostatní mají toleranci, jeden musí zůstat pomocný (ISO 129-1); zrušte funkčnost jednoho z nich (kótovat … funkční …)", fmtN3(value), members.map((x) => fmtN3(x.value)).join(" · ")));
        const drop = od && "drop" in od ? od.drop : null;
        const o2: DrawingOptions = { ...so, dimFunctional: [...(so.dimFunctional ?? []).filter((v) => !sameSize(v, value) && !(drop !== null && sameSize(v, drop))), Math.round(value * 1000) / 1000] };
        const r2 = await compute(doc, sheetMeta(doc, sheet(), idx, extras), o2);
        const m2 = r2.smart ? mergeSmart(anns, o2, r2.smart, false, r2.views) : null;
        const same = m2?.annotations.find((a) => a.auto === ref.auto);
        if (m2 && same && !isRef(same)) {
          // ruční duplicity převedené kóty pryč
          const gone = new Set(dupes.map((a) => a.id));
          put({ ...sheet(), options: { ...o2, smartGen: m2.gen } as unknown as Record<string, unknown>, annotations: (gone.size ? freezeAnnNos(m2.annotations) : m2.annotations).filter((a) => !gone.has(a.id)) });
          const now = m2.annotations.find((a) => a.type === "dim" && a.prefix === "(" && a.view === ref.view);
          const nowL = now ? annLabel(r2.views, now) : tr("celková délka");
          converted = drop !== null ? tr(" – rozměr {0} je nyní funkční; řetěz by byl přeurčený, pomocnou kótou je proto funkční rozměr bez tolerance {1}", fmtN3(value), nowL) : tr(" – rozměr {0} je nyní funkční (pomocnou kótou řetězu je {1})", fmtN3(value), nowL);
          if (dupes.length) converted += tr(" · odstraněna ruční náhradní kóta {0}", dupes.map((a) => annLabel(views, a)).join(", "));
          hits = [same];
          views = r2.views;
          anns = sheet().annotations;
          so = sheetOptions(sheet());
        } else if (dupes.length) hits = dupes; // převod nevyšel: tolerance na ruční kótu jako dřív
      }
      if (hits.every(isRef)) {
        const ref = hits[0] as Extract<DrawingAnnotation, { type: "dim" }>;
        const chain = ref.auto?.startsWith("len:c:");
        const others = anns.filter((a) => a.type === "dim" && !isRef(a) && a.view === ref.view && a.kind === ref.kind && (!chain || !!a.auto?.startsWith("len:c:")));
        throw new Error(tr("kóta „{0}“ je pomocná (v závorce) – pomocná kóta se netoleruje (ISO 129-1); tolerujte jiný článek řetězu: {1}", annLabel(views, ref), others.map((a) => annLabel(views, a)).join(", ") || "—"));
      }
      if (hits.length > 1) throw new Error(tr("kóta „{0}“ není jednoznačná ({1}×: {2}) – upřesněte ji id (výkres tolerance a3 …) nebo pohledem (… pohled horní)", cmd.target, hits.length, hits.map((a) => `${shortId(anns.indexOf(a), anns)} ${annLabel(views, a)} (${VIEW_NAME(a.view, so)})`).join(", ")));
      const h = hits[0];
      // pole tolerance ISO 286 (H7, g6, H7/g6): úchylky podle jmenovitého rozměru kóty (výkres uložení je vyžaduje)
      const holeD = h.type === "callout" ? /Ø(\d+(?:[.,]\d+)?)/.exec(h.lines[0] ?? "") : null;
      const iso = parseFit(tolS) && ((h.type === "dim" && h.prefix !== "M") || holeD) ? tolS.replace(/\s+/g, "") : null;
      const nominal = !iso ? 0 : h.type === "dim" ? dimValue(views, h) : Number(holeD![1].replace(",", "."));
      if (cmd.fit) {
        if (!parseFit(tolS)) throw new Error(tr("„{0}“ není pole tolerance ISO 286 – např. H7, g6, js6, H7/g6", tolS));
        if (!iso) throw new Error(tr("uložení ISO 286 patří ke kótě rozměru nebo díry (Ø40, 25, Ø12 skrz) – u závitu použijte výkres tolerance M8 6H"));
        if (!(iso && (iso.includes("/") ? iso.split("/").every((z) => fitDeviations(nominal, z)) : fitDeviations(nominal, iso)))) throw new Error(tr("pole {0} není pro rozměr {1} mm v ISO 286 definováno (tabulky do 500 mm)", tolS, fmtN(nominal)));
      }
      // C8 / R13 (vlna 24): tolerance kóty je STRUKTUROVANÝ údaj (pole `tolerance` – uložení / úchylky / ± / mezní rozměry),
      // ne přípona textu; závit: toleranční třída ISO 965 v označení („M20×1,5-6g“ – R11)
      const structured = h.type === "dim" && h.prefix !== "M" ? parseTolArg(tolS, nominal || dimValue(views, h)) : null;
      if (h.type === "dim" && h.prefix === "M") {
        const cls = tolS.replace(/^-/, "");
        const internal = /^[3-9][GH]/.test(classInText(splitSuffix(h).head) ?? "") || /^[3-9][GH]/.test(cls);
        const err = threadClassError(cls, internal);
        if (err) throw new Error(tr("závit {0}: {1}", annLabel(views, h), err));
      }
      const next = anns.map((a) => {
        if (a.id !== h.id) return a;
        if (a.type === "dim") {
          // závit: „M20×1,5“ + „-6g“ (třída nahradí vygenerovanou); jinak strukturované pole a z přípony zmizí dřívější
          // ručně psaná tolerance (vygenerovaná část – „ (=90)“, závorka – zůstane)
          const p = splitSuffix(a);
          if (a.prefix === "M") {
            const pitch = p.head.replace(/-[3-9][A-Za-z](?:[3-9][A-Za-z])?$/, "");
            return { ...a, suffix: `${pitch}-${tolS.replace(/^-/, "")}${p.tail}` || undefined, ...(cmd.show ? { tolShow: cmd.show } : {}) };
          }
          const { tolerance: _old, ...rest } = a;
          void _old;
          const suffix = `${p.head}${r23KeepSuffix(p.user)}${p.tail}`; // kolo 12 (mcpx): značky R23 „?“ / „(poloha?)“ zůstávají
          return { ...rest, ...(structured!.tol ? { tolerance: structured!.tol } : {}), suffix: suffix || undefined, ...(cmd.show ? { tolShow: cmd.show } : {}) } as DrawingAnnotation;
        }
        // popis díry: tolerance ověřená stejně jako u kóty (žádná tichá oprava), zapsaná jednotně („±0,01“, „H7“); u závitové
        // díry toleranční třída ISO 965
        if (a.type === "callout") {
          const thread = /^(?:\d+×\s*)?M\d/.test(a.lines[0] ?? "");
          const t = thread ? null : holeD ? parseTolArg(tolS, Number(holeD[1].replace(",", "."))) : null;
          if (thread) {
            const cls = tolS.replace(/^-/, "");
            const err = threadClassError(cls, true);
            if (err) throw new Error(tr("závit {0}: {1}", a.lines[0], err));
            // třída patří do označení („M8-6H hl. 12“), ne za popis
            const l0 = a.lines[0];
            const line = classInText(l0) ? l0.replace(/-\s*[3-9][A-Za-z](?:[3-9][A-Za-z])?\b/, `-${cls}`) : l0.replace(/^((?:\d+×\s*)?M\d+(?:[.,]\d+)?(?:×\d+(?:[.,]\d+)?)?)/, `$1-${cls}`);
            return { ...a, lines: [line, ...a.lines.slice(1)] };
          }
          const tol = t ? (t.tol ? fmtDimTol(t.tol) : undefined) : tolS;
          return { ...a, tol, ...(cmd.show ? { tolShow: cmd.show } : {}) };
        }
        return a;
      });
      // OPP1-23: text kóty prodloužený o toleranci („Ø20 H7 (+0,021/0)“) by překryl obrys / jiný text → kóta se odsune do volné
      // řady mimo obrys (Ø odkazem ven); měřené body zůstanou, přesun se ohlásí (nic tichého)
      let laid = next;
      let movedTxt = "";
      if (h.type === "dim" || h.type === "callout") {
        const base = views === res.views ? res : await computeSheet();
        const cl = relayoutEdited(base, next, h.id, so);
        laid = cl.anns;
        if (cl.moved) {
          const m = cl.moved;
          movedTxt = m.to.ang !== undefined ? tr(" · odsunuto bez překryvu (odkaz {0}°, {1} mm)", fmtN(((-m.to.ang % 360) + 360) % 360), fmtN(m.to.offset)) : tr(" · odsunuto bez překryvu (odsazení {0})", fmtN(m.to.offset));
        }
        movedTxt += othersText(cl.others);
      }
      // N22-06: důvod výjimky patří k této toleranci – nová tolerance bez důvodu starý důvod zruší
      laid = laid.map((a) => (a.id === h.id ? (({ tolWhy: _w, ...q }) => ({ ...q, ...(cmd.why ? { tolWhy: cmd.why } : {}) }) as DrawingAnnotation)(a) : a));
      put({ ...sheet(), annotations: laid });
      const dev = iso ? fitSuffix(nominal, iso, cmd.show ?? h.tolShow ?? so.fitShow ?? "dev") : "";
      log.push(tr("✓ tolerance {0} → {1} ({2})", tolS, annLabel(views, laid.find((a) => a.id === h.id)!) + (dev ? ` ${dev}` : ""), VIEW_NAME(h.view, so)) + converted + movedTxt + (cmd.why ? " · " + whyText(cmd.why) : ""));
      return done({ changed: true, open: false });
    }
    case "qr": {
      // vlna 25 a15b: nativní QR kód odkazu na listu (cad/drawing-qr.ts); poloha a čitelnost z výpočtu listu
      const { qrMetaCmd } = await import("./drawing-qr");
      const { lastQrTarget } = await import("./share-file-verify");
      const t = lastQrTarget();
      const meta0 = sheet().meta;
      const r = qrMetaCmd(cmd, meta0, t ? { url: t.url, kind: t.kind, ...(t.view ? { view: t.view } : {}) } : null);
      put({ ...sheet(), meta: r.meta });
      if (!cmd.off) {
        const res = await computeSheet();
        // vlna 25 kolo 4: zvolený roh obsazený = ✗ hned (list zůstane beze změny), ne ⚠ až při vyhodnocení listu
        if (!res.qr && cmd.pos && cmd.pos !== "auto") {
          put({ ...sheet(), meta: meta0 });
          throw new Error((res.issues ?? []).find((x) => x.kind === "qr")?.text ?? tr("výkres qr: QR kód se na list nevešel"));
        }
        log.push(r.line);
        // souřadnice jako ve „výkres stav“: mm od levého DOLNÍHO rohu listu (dřív od horního – nesourodé); jen čtverec kódu, bez popisku
        const r1 = (v: number) => Math.round(v * 10) / 10;
        if (res.qr) log.push(tr("  QR {0} × {0} mm na listu v x {1}…{2}, y {3}…{4} (mm od levého dolního rohu listu, jako výkres stav)", fmtN(res.qr.mm), fmtN(r1(res.qr.x)), fmtN(r1(res.qr.x + res.qr.mm)), fmtN(r1(res.sheet.h - res.qr.y - res.qr.mm)), fmtN(r1(res.sheet.h - res.qr.y))));
      } else log.push(r.line);
      return done({ changed: true, open: true });
    }
    case "views": {
      if (cmd.cmd.op === "bomsheet") {
        // kusovník na samostatném listu (vlna 22, bod 17): tento list ho nekreslí, nový list téhož výkresu jen s kusovníkem
        if (doc.kind !== "assembly") throw new Error(tr("kusovník na samostatném listu – jen výkres sestavy"));
        const list = doc.drawings!;
        const set = setSheets(doc, idx);
        const has = set.find((k) => (list[k].options as Partial<DrawingOptions>).bomOnly && !(list[k].options as Partial<DrawingOptions>).techOnly);
        put({ ...sheet(), options: { ...sheet().options, bomPlace: "sheet", bomTable: true } });
        if (has === undefined) {
          const cur = sheet().meta as Partial<DrawingMeta>;
          const s = newSheet(doc, set.length + 1);
          list.push(inDrawing({ ...s, name: tr("Kusovník"), options: { ...s.options, bomOnly: true, dimensions: "none", ...(sheetOptions(sheet()).bomLevel ? { bomLevel: sheetOptions(sheet()).bomLevel } : {}) }, meta: { ...inheritTitle(cur), name: cur.name ?? doc.name, number: cur.number ?? "", author: cur.author ?? "", revision: cur.revision ?? "", date: cur.date ?? "", tolerance: cur.tolerance ?? "" } }, drawingKey(sheet())));
        }
        const bi = has ?? list.length - 1;
        log.push(tr("✓ kusovník na samostatném listu {0} – list {1} ho nekreslí (zpět: výkres kusovník nad | sloupce)", sheetName(doc, bi), sheetName(doc, idx)));
        return done({ changed: true, open: true });
      }
      if (cmd.cmd.op === "techsheet") {
        // kontrolní tabulka technických podmínek na samostatném listu (vlna 26, N19-19a) – stejně jako kusovník
        if (!techMarks(doc).length) throw new Error(tr("výkres podmínky list: model nemá technické podmínky – nejdřív podmínka \"text\""));
        const list = doc.drawings!;
        const has = setSheets(doc, idx).find((k) => (list[k].options as Partial<DrawingOptions>).techOnly);
        if ((sheet().options as Partial<DrawingOptions>).techOnly) throw new Error(tr("výkres podmínky list: aktivní je sám list podmínek – vyberte list s pohledy"));
        put({ ...sheet(), options: { ...sheet().options, techPlace: "sheet", techTable: true } });
        if (has === undefined) {
          const cur = sheet().meta as Partial<DrawingMeta>;
          const s = newSheet(doc, setSheets(doc, idx).length + 1);
          list.push(inDrawing({ ...s, name: tr("Technické podmínky"), options: { ...s.options, sheet: "auto", scale: "auto", bomOnly: true, techOnly: true, dimensions: "none" }, meta: { ...inheritTitle(cur), name: cur.name ?? doc.name, number: cur.number ?? "", author: cur.author ?? "", revision: cur.revision ?? "", date: cur.date ?? "", tolerance: cur.tolerance ?? "" } }, drawingKey(sheet())));
        }
        const bi = has ?? list.length - 1;
        log.push(tr("✓ technické podmínky na samostatném listu {0} s místem pro výsledek kontroly – zpět: výkres podmínky ano", sheetName(doc, bi)));
        return done({ changed: true, open: true });
      }
      if (cmd.cmd.op === "look") {
        const readFile = async (n: string) => {
          const f = await env.input?.(n);
          if (!f) throw new Error(tr("soubor „{0}“ nebyl nalezen – přetáhněte ho do okna CADu, nebo ho dejte do pracovní složky", n));
          return new TextDecoder().decode(f.bytes);
        };
        const r = await applyLook(cmd.cmd, { doc, sheet, put, readFile });
        log.push(...r.log);
        const res = await done({ changed: r.changed || created, open: r.open });
        return r.file ? { ...res, files: [r.file] } : res;
      }
      if (cmd.cmd.op === "tlayout") {
        const r = await applyLay(cmd.cmd, { doc, sheet, put, input: env.input });
        log.push(...r.log);
        const res = await done({ changed: r.changed || created, open: r.open });
        return r.file ? { ...res, files: [r.file] } : res;
      }
      if (cmd.cmd.op === "tpl") {
        // pojmenované šablony hlavičky s logem (vlna 22, bod 22j – cad/title-templates.ts)
        const c = cmd.cmd;
        const cur = sheet().meta as Partial<DrawingMeta>;
        switch (c.act) {
          case "list":
            log.push(templatesLine(doc, cur.titleTpl));
            return { doc, log, changed: created, open: false };
          case "save": {
            let rec: TitleTemplateRec;
            if (Object.keys(c.fields).length) {
              const m: Record<string, unknown> = {};
              const applied = await applyTitleFields(m, c.fields, env.input);
              for (const w of applied.warnings) issue("other", tr("! {0}", w));
              rec = templateFromMeta(c.name, m as Partial<DrawingMeta>);
            } else {
              rec = templateFromMeta(c.name, cur);
              put({ ...sheet(), meta: { ...sheet().meta, titleTpl: rec.name } });
            }
            doc.titleTemplates = saveTemplate(doc, rec, c.setDefault).titleTemplates;
            // CLI / bez úložiště prohlížeče: Nastavení platí jen pro tento běh – neříkat „uložena do Nastavení“ (bod 22j, kolo 6)
            log.push(settingsPersist() ? tr("✓ šablona hlavičky {0} uložena do dokumentu i do Nastavení{1}", templateText(rec), c.setDefault ? tr(" · výchozí pro nové listy") : "") : tr("✓ šablona hlavičky {0} uložena do dokumentu; v Nastavení jen pro tento běh{1}", templateText(rec), c.setDefault ? tr(" · výchozí pro nové listy") : ""));
            return done({ changed: true, open: false });
          }
          case "use": {
            const hit = findTemplate(doc, c.name);
            if (!hit) throw new Error(tr("šablona hlavičky „{0}“ neexistuje – {1}", c.name, templatesLine(doc)));
            const m = { ...(sheet().meta as Record<string, unknown>) };
            applyTemplate(m, hit.rec);
            put({ ...sheet(), meta: m });
            if (hit.from === "settings") doc.titleTemplates = withDocTemplate(doc, hit.rec).titleTemplates;
            log.push(tr("✓ razítko podle šablony hlavičky {0}", templateText(hit.rec)));
            return done({ changed: true, open: false });
          }
          case "none": {
            // vlna 24, kolo 7 (RES6-R4O2-2): list bez pojmenované šablony – skript tak nezdědí výchozí šablonu Nastavení čtenáře
            const n = cur.titleTpl;
            if (!n) {
              log.push(tr("ℹ list nemá šablonu hlavičky – razítko beze změny"));
              return done({ changed: created, open: false });
            }
            const hit = findTemplate(doc, n);
            const m = { ...(sheet().meta as Record<string, unknown>) };
            removeTemplate(m, hit?.rec ?? null, newSheetTitle(doc));
            put({ ...sheet(), meta: m });
            log.push(hit ? tr("✓ razítko bez šablony hlavičky „{0}“ – její pole, logo a druh razítka jako u nového listu bez šablony", n) : tr("⚠ šablona hlavičky „{0}“ už neexistuje – odebráno logo, druh razítka a název šablony, ostatní pole razítka zůstala", n));
            return done({ changed: true, open: false });
          }
          case "delete": {
            const r = deleteTemplate(doc, c.name);
            if (!r.found) throw new Error(tr("šablona hlavičky „{0}“ neexistuje – {1}", c.name, templatesLine(doc)));
            doc.titleTemplates = r.doc.titleTemplates;
            log.push(tr("✓ šablona hlavičky „{0}“ smazána z dokumentu i z Nastavení (razítka listů zůstávají)", c.name));
            return done({ changed: true, open: false });
          }
        }
      }
      const r = await applyViewsCmd({ doc, sheet, put, compute: computeSheet }, cmd.cmd);
      log.push(...r.log);
      if (r.changed) await spread();
      return done({ changed: r.changed, open: r.open });
    }
    case "status": {
      const st = await drawingStatus(doc, compute, { sheet: cmd.sheet, extras });
      if (st.doc) Object.assign(doc, { drawings: st.doc.drawings });
      log.push(st.text);
      // hlášení listů ve výpisu („Varování výkresu: …“, ✗ řez mimo těleso) i strojově – engine je zapíše s kódem na řádek `výkres stav`
      return { doc, log, changed: !!st.doc || created, open: false, ...(st.issues?.length ? { issues: st.issues } : {}) };
    }
    case "sheet": {
      const list = doc.drawings!;
      switch (cmd.op) {
        case "list":
          log.push(sheetsLine(doc, idx));
          return { doc, log, changed: created, open: false };
        case "select": {
          idx = resolveSheet(doc, cmd.ref);
          activeSheet.set(sheet().id);
          log.push(tr("✓ list {0} – další příkazy výkresu pracují s ním", sheetName(doc, idx)));
          break;
        }
        case "new": {
          // nový list patří do výkresu aktivního listu
          const cur = sheet().meta as Partial<DrawingMeta>;
          const set = setSheets(doc, idx);
          const n = set.length + 1;
          const s = newSheet(doc, n);
          const name = cmd.name?.trim() || s.name;
          if (set.some((k) => list[k].name.toLowerCase() === name.toLowerCase())) throw new Error(tr("list „{0}“ už existuje – {1}", name, sheetsLine(doc, idx)));
          // údaje razítka (šablona, logo, firma, zákazník …) převezme nový list z aktivního
          list.push(inDrawing({ ...s, name, meta: { ...inheritTitle(cur), name: cur.name ?? doc.name, number: cur.number ?? "", author: cur.author ?? "", revision: cur.revision ?? "", date: cur.date ?? "", tolerance: cur.tolerance ?? "" } }, drawingKey(sheet())));
          idx = list.length - 1;
          activeSheet.set(sheet().id);
          syncDocTemplates(doc);
          log.push(tr("✓ nový list {0} (Chytré kóty) – další příkazy výkresu pracují s ním", sheetName(doc, idx)));
          break;
        }
        case "rename": {
          const i = cmd.ref === undefined ? idx : resolveSheet(doc, cmd.ref);
          const name = cmd.name.trim();
          if (!name) throw new Error(tr("název listu nesmí být prázdný"));
          const old = list[i].name;
          list[i] = { ...list[i], name };
          log.push(tr("✓ list {0}: „{1}“ → „{2}“", sheetPos(doc, i).pos + 1, old, name));
          return { doc, log, changed: true, open: false };
        }
        case "delete": {
          const i = resolveSheet(doc, cmd.ref);
          const set = setSheets(doc, i);
          if (set.length <= 1) throw new Error(tr("výkres má jen jeden list – ten smazat nelze"));
          const at = set.indexOf(i);
          const keep = list[idx === i ? set[at + 1] ?? set[at - 1] : idx];
          const [gone] = list.splice(i, 1);
          idx = Math.max(0, list.indexOf(keep));
          activeSheet.set(sheet().id);
          log.push(tr("✓ list {0} „{1}“ smazán – aktivní list {2}", at + 1, gone.name, sheetName(doc, idx)));
          return { doc, log, changed: true, open: false };
        }
      }
      if (cmd.then) {
        const r = await applyDrawingCmd(doc, cmd.then, compute, env);
        return { doc: r.doc, log: [...log, ...r.log], changed: true, open: true };
      }
      return { doc, log, changed: true, open: true };
    }
    case "drawings": {
      // více výkresů dílu (cad/drawing-sets.ts): listy nesou název výkresu, příkazy pracují s výkresem aktivního listu
      const list = doc.drawings!;
      const sets = () => drawingSets(doc);
      switch (cmd.op) {
        case "list":
          // u více výkresů začíná přehled listů přehledem výkresů – nevypisovat ho dvakrát
          log.push(...(sets().length > 1 ? [] : [drawingsLine(doc, idx)]), sheetsLine(doc, idx));
          return { doc, log, changed: created, open: false };
        case "new": {
          // díl bez výkresu: první výkres vznikl právě teď (created) – jen dostane název; jinak další výkres s listem 1
          const name = cmd.name?.trim() || (created ? tr("Výkres 1") : nextDrawingName(doc));
          if (created) list[0] = inDrawing(list[0], name === tr("Výkres 1") ? "" : name);
          else list.push(addDrawing(doc, name).doc.drawings!.at(-1)!);
          idx = created ? 0 : list.length - 1;
          activeSheet.set(sheet().id);
          log.push(tr("✓ nový výkres „{0}“ – list 1 „{1}“ (Chytré kóty); další příkazy výkresu pracují s ním · výkresů {2}", name, sheet().name, sets().length));
          return { doc, log, changed: true, open: true };
        }
        case "select": {
          const set = resolveDrawing(doc, cmd.ref);
          idx = set.sheets[0];
          activeSheet.set(sheet().id);
          log.push(tr("✓ výkres „{0}“ ({1}) – další příkazy výkresu pracují s ním", set.name, sheetCount(set.sheets.length)));
          return { doc, log, changed: created, open: true };
        }
        case "rename": {
          const set = cmd.ref === undefined ? sets().find((x) => x.sheets.includes(idx))! : resolveDrawing(doc, cmd.ref);
          const name = cmd.name.trim();
          if (!name) throw new Error(tr("název výkresu nesmí být prázdný"));
          if (sets().some((x) => x !== set && x.name.toLowerCase() === name.toLowerCase())) throw new Error(tr("výkres „{0}“ už existuje – {1}", name, drawingsLine(doc, idx)));
          for (const i of set.sheets) list[i] = inDrawing(list[i], name);
          log.push(tr("✓ výkres „{0}“ → „{1}“", set.name, name));
          return { doc, log, changed: true, open: false };
        }
        case "delete": {
          const set = resolveDrawing(doc, cmd.ref);
          if (sets().length <= 1) throw new Error(tr("dokument má jen jeden výkres – ten smazat nelze (smažte jeho listy nebo kóty)"));
          const keep = set.sheets.includes(idx) ? null : list[idx];
          doc.drawings = list.filter((_, i) => !set.sheets.includes(i));
          idx = keep ? doc.drawings.indexOf(keep) : 0;
          activeSheet.set(sheet().id);
          log.push(tr("✓ výkres „{0}“ smazán ({1}) – aktivní výkres „{2}“", set.name, sheetCount(set.sheets.length), sets().find((x) => x.sheets.includes(idx))?.name ?? ""));
          return { doc, log, changed: true, open: false };
        }
      }
      break;
    }
    case "export": {
      // soubor výkresu jako window.mcad.exportDrawing – aplikace ho uloží (stáhne); bez listu = list se nezakládá
      const { exportDrawing } = await import("./drawing-export");
      const r = await exportDrawing(doc0, cmd.format, { sheet: cmd.sheet, ...(cmd.dwgVersion ? { dwgVersion: cmd.dwgVersion as never } : {}) }, compute, extras);
      log.push(tr("✓ výkres export {0}: {1} ({2} kB{3})", cmd.format.toUpperCase(), r.name, Math.max(1, Math.round(r.bytes / 1024)), r.sheets && r.sheets > 1 ? tr(", listů {0}", r.sheets) : ""));
      for (const w of r.warnings ?? []) {
        log.push(tr("! {0}", w));
        issues.push({ ...warningIssue(w), sheetId: sheet().id }); // varování exportovaných listů (řez mimo těleso = ✗)
      }
      return { doc: doc0, log, changed: false, open: false, file: r, ...(issues.length ? { issues } : {}) };
    }
    case "title": {
      const f = { ...cmd.fields };
      // šablona= pojmenovaná šablona hlavičky (dokument / Nastavení – vlna 22, bod 22j) má přednost před druhem razítka
      const named = f.template !== undefined ? findTemplate(doc, f.template) : null;
      if (named) delete f.template;
      const keys = Object.keys(f) as TitleCmdField[];
      if (!keys.length && !named) {
        log.push(...titleLines(doc, sheet()));
        return { doc, log, changed: created, open: false };
      }
      const m = { ...(sheet().meta as Record<string, unknown>) };
      // poznámka u razítka z textové cesty = poznámka agenta (vlna 23: údaj razítka → do razítka, heslovitě, limit řádků)
      const noteVal = f.note;
      if (noteVal !== undefined) delete f.note;
      if (named) {
        applyTemplate(m, named.rec);
        if (named.from === "settings") doc.titleTemplates = withDocTemplate(doc, named.rec).titleTemplates;
      } else if (f.template !== undefined || f.logo !== undefined) delete m.titleTpl; // ruční změna druhu / loga = už ne podle šablony
      // pole, šablona, logo (připojený soubor / data URL / vstup hostitele) a nepředepsané tolerance – cad/agent-title.ts
      const tkeys = keys.filter((k) => k !== "note");
      const applied = tkeys.length ? await applyTitleFields(m, Object.fromEntries(tkeys.map((k) => [k, f[k]])), env.input) : { parts: [] as string[], warnings: [] as string[] };
      confirmTitleKeys(m, tkeys);
      // rozpor v buňce (D3) vyřeší výslovná hodnota té buňky
      if (Array.isArray(m.titleConflicts)) {
        const left = (m.titleConflicts as TitleConflict[]).filter((c) => !(tkeys as string[]).includes(c.key));
        if (left.length) m.titleConflicts = left;
        else delete m.titleConflicts;
      }
      if (named) applied.parts.unshift(tr("šablona hlavičky {0}", templateText(named.rec)));
      const noteLines = noteVal !== undefined ? agentNote(m, noteVal) : [];
      put({ ...sheet(), meta: m });
      // číslo, autor a revize i do dokumentu (výchozí pro nové listy, sdílí se se souborem) – jako výkresové prostředí
      if (f.number !== undefined || f.author !== undefined || f.revision !== undefined) {
        doc.props = { ...(doc.props ?? {}), ...(f.number !== undefined ? { number: f.number } : {}), ...(f.author !== undefined ? { author: f.author } : {}), ...(f.revision !== undefined ? { revision: f.revision } : {}) };
      }
      if (f.material !== undefined) {
        // pole materiálu razítka = totéž pravidlo jako pole razítka v GUI a příkaz `materiál …` (material-designation.ts,
        // vlna 22 kolo 7, bod 22g): ČSN 11 523 → třída ocel; dřív jen text razítka a hustota zůstala podle dosavadní třídy bez ⚠
        const nd = withDesignation({ material: doc.material, ...(doc.materialName !== undefined ? { materialName: doc.materialName } : {}), ...(doc.density ? { density: doc.density } : {}) }, f.material);
        if (!nd.density) delete doc.density;
        doc.material = nd.material;
        if (nd.materialName) doc.materialName = nd.materialName;
        else delete doc.materialName;
      }
      // dosavadní pole se v protokolu jmenují jako dřív (TITLE_KEY), nová podle cad/agent-title.ts
      const off = named ? 1 : 0;
      if (applied.parts.length) log.push(tr("✓ razítko: {0}", applied.parts.map((p, i) => (i >= off && tkeys[i - off] in TITLE_KEY && !["tolerance", "logo", "template"].includes(tkeys[i - off]) ? `${tr(TITLE_KEY[tkeys[i - off] as TitleField])} „${f[tkeys[i - off]]}“` : p)).join(", ")));
      log.push(...noteLines);
      if (noteVal !== undefined && m.noteBy === "agent" && m.note) checkNotesBudget(doc, idx, tr("poznámka „{0}“", noteVal));
      for (const w of applied.warnings) issue("other", tr("! {0}", w));
      // revize mimo tabulku revizí se ohlásí hned (razítko a tabulka by si odporovaly)
      const rw = f.revision !== undefined ? titleRevisionCheck(m as Partial<DrawingMeta>).warning : undefined;
      if (rw) issue("other", tr("! {0}", rw));
      return done({ changed: true, open: false });
    }
    case "rev": {
      const m = { ...(sheet().meta as Partial<DrawingMeta>) };
      const revs: RevisionItem[] = [...(m.revisions ?? [])];
      if (cmd.op === "delete") {
        const i = revs.findIndex((r) => r.rev.toUpperCase() === cmd.rev);
        if (i < 0) throw new Error(tr("revize {0} v tabulce není – revize: {1}", cmd.rev, revs.map((r) => r.rev).join(", ") || "—"));
        revs.splice(i, 1);
        if (m.revision === cmd.rev) m.revision = revs[revs.length - 1]?.rev ?? "";
        log.push(tr("✓ revize {0} smazána", cmd.rev));
      } else {
        const i = revs.findIndex((r) => r.rev.toUpperCase() === cmd.rev);
        const prev = i >= 0 ? revs[i] : undefined;
        const row: RevisionItem = { rev: cmd.rev, date: cmd.date ?? prev?.date ?? today(), note: cmd.note || prev?.note || "", author: cmd.author ?? prev?.author ?? m.author ?? "" };
        if (i >= 0) revs[i] = row;
        else revs.push(row);
        m.revision = cmd.rev;
        log.push(tr("✓ revize {0} {1} „{2}“ – v razítku revize {0}", cmd.rev, row.date, row.note));
      }
      put({ ...sheet(), meta: { ...m, revisions: revs } as Record<string, unknown> });
      return done({ changed: true, open: false });
    }
    case "issue": {
      // vydání listu (vlna 22, bod 20): písmeno revize + revize modelu + datum; `vše` = všechny listy aktivního výkresu
      const which = cmd.all ? setSheets(doc, idx) : [idx];
      let changed = false;
      for (const i of which) {
        const s = doc.drawings![i];
        if (cmd.op === "withdraw") {
          if (!s.issued) {
            log.push(tr("→ list „{0}“ vydaný není – není co zrušit", s.name));
            continue;
          }
          doc.drawings![i] = withdrawIssue(s);
          changed = true;
          log.push(tr("✓ vydání listu „{0}“ (rev. {1} z modelu {2}) zrušeno – list je rozpracovaný", s.name, s.issued.rev, s.issued.modelRev));
          // písmeno revize zůstává v razítku a model se od vydání změnil → stopa (OPP2-11): ⚠ a výstup PRACOVNÍ do nové revize
          const w = withdrawnTrace(doc.drawings![i], modelId(doc));
          if (w) issues.push({ level: "warn", code: "drawing.stale", kind: "stale", text: withdrawnTraceText(s.name, w, modelId(doc)), sheetId: s.id });
          continue;
        }
        const r = issueSheet(doc, s, { ...(cmd.rev ? { rev: cmd.rev } : {}), ...(cmd.note ? { note: cmd.note } : {}), ...(cmd.date ? { date: cmd.date } : {}) });
        if (r.unchanged) {
          log.push(tr("→ list „{0}“ už je vydán jako rev. {1} z modelu {2} – beze změny", s.name, r.rev, r.id.rev));
          continue;
        }
        doc.drawings![i] = r.sheet;
        changed = true;
        const row = (r.sheet.meta as Partial<DrawingMeta>).revisions?.find((x) => x.rev.toUpperCase() === r.rev);
        log.push(tr("✓ list „{0}“ vydán jako rev. {1} z modelu {2} ({3}){4}", s.name, r.rev, r.id.rev, row?.date || today(), r.added ? tr(" · do tabulky revizí přidána revize {0} „{1}“", r.rev, row?.note ?? "") : ""));
        // totéž písmeno revize po změně modelu odmítne už issueSheet (R4O1-7) – papír rev. A a soubor rev. A by se lišily
      }
      return done({ changed, open: false });
    }
    case "mark": {
      // text na listu = volný text nad razítkem (R1 údaj razítka → razítko, R4 heslovitě a limit, R5 jen list 1)
      const mark = cmd.mark.type === "text" ? { ...cmd.mark, text: undot(cmd.mark.text) } : cmd.mark;
      if (mark.type === "text") {
        const v = mark.text.trim();
        const cls = classifyNote(v);
        if (cls) {
          const m = { ...(sheet().meta as Record<string, unknown>) };
          const conflicts: string[] = [];
          const text = moveToTitle(doc, idx, m, cls, v, conflicts);
          log.push(`ℹ ${text}`, ...conflicts.map((c) => `⚠ ${c}`));
          put({ ...sheet(), meta: m });
          issues.push({ level: "note", code: "drawing.note-to-title", kind: "other", text, sheetId: sheet().id }, ...conflictIssues(conflicts, sheet().id));
          return done({ changed: true, open: false });
        }
        checkFirstSheet(doc, idx, tr("text „{0}“", v));
        checkStyle(doc, idx, v);
      }
      const res = await computeSheet();
      const o = sheetOptions(sheet());
      const anns = sheet().annotations;
      const made = makeMark(res, o, anns, mark, cmd.target, cmd.shift);
      const where = made.where;
      let ann: DrawingAnnotation = { ...(cmd.shift ? made.ann : freeMark(res, anns, made.ann)), by: "agent" };
      if (mark.type === "note" && !mark.edge) {
        const v = mark.text.trim();
        // R2: místní popis = odkaz na geometrii (kóta / popis, bod, hrana, kružnice pohledu); volný bod ani místo na listu ne
        // odkaz na kótu není místní popis plochy – šipka míří na plochu nebo hranu (R2)
        if ("on" in cmd.target) throw new CodedError("drawing.note-free-leader", [sheetTitle(doc, idx), tr("„{0}“ → {1}: místní popis míří šipkou na plochu nebo hranu, ne na kótu – popis plochy zapište do modelu (poznámka F7 \"{0}\"; výkres ho převezme se šipkou), údaj ke kótě patří do kóty (výkres upravit <kóta> přípona=…)", v, where)]);
        if (!made.attached) throw new CodedError("drawing.note-free-leader", [sheetTitle(doc, idx), tr("„{0}“ → {1}: odkazová čára musí mířit na plochu nebo hranu – zapište popis do modelu k ploše (poznámka F7 \"{0}\"; výkres ho převezme se šipkou), nebo cílem zvolte hranu (pohled přední v x y na hraně)", v, where)]);
        const cls = classifyNote(v);
        const bad = cls?.parts.filter((p) => p.key !== "edges") ?? [];
        if (bad.length) throw new CodedError("drawing.note-title-data", [sheetTitle(doc, idx), tr("„{0}“: {1} u odkazu – údaje celého dílu patří do razítka ({2}), oblastní úprava plochy do modelu jako čerchovaná čára (úprava F7 tepelná \"58+2 HRC\" [od 0 do 25]), drsnost plochy značkou (výkres značka drsnost Ra 0,8 na …)", v, bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint(bad))]);
        checkStyle(doc, idx, v, LEADER_MAX_CHARS);
      }
      if (mark.type === "text") ann = { ...ann, by: "agent" };
      put({ ...sheet(), annotations: [...anns, ann] });
      if (mark.type === "text" || (ann.type === "note" && isFreeAnn(ann))) checkNotesBudget(doc, idx, tr("text „{0}“", (ann as { text: string }).text));
      log.push(tr("✓ značka {0} · {1}", where, shortId(anns.length, [...anns, {}])));
      const over = overlappingTexts(res, anns, ann);
      if (over.length) issue("overlap", tr("! popisek se překrývá s „{0}“ – posuňte ho: výkres upravit {1} posun=\"dx dy\" (mm listu)", over.join("“, „"), shortId(anns.length, [...anns, {}])), ann);
      if (outsideFrame(res, ann)) issue("frame", tr("! značka přesahuje rámeček listu – posuňte ji: výkres upravit {0} posun=\"dx dy\"", shortId(anns.length, [...anns, {}])), ann);
      return done({ changed: true, open: true });
    }
    case "mdim": {
      let res = await computeSheet();
      const o = sheetOptions(sheet());
      const anns = sheet().annotations;
      const { ann: made, where } = makeManualDim(res, o, cmd.dim, cmd.offset, cmd.text);
      let ann = made;
      if (cmd.replace) {
        // R15b: osiřelá kóta se připojí k nové geometrii – id, tolerance, text, předpona, revize zůstanou (= GUI „Připojit jinam“)
        const k = resolveOne(res.views, anns, cmd.replace, o);
        const old = anns[k];
        // kóta šikmé plochy, kterou list doplnil sám (w27vykres/slant-dims.ts), se nahradit smí: stane se vlastní a znovu se nevygeneruje
        const slant = old.type === "dim" && old.auto?.startsWith("slant:") ? old.auto : null;
        if (old.type !== "dim" || (old.auto && !slant)) throw new Error(tr("{0} není vlastní kóta – místo … nahrazuje jen vlastní kótu (výkres stav)", shortId(k, anns)));
        const nb = rebindDim(old as DimAnn, { ...(ann as DimAnn), id: old.id });
        if (slant) delete (nb as { auto?: string }).auto;
        put({ ...sheet(), annotations: anns.map((a, j) => (j === k ? nb : a)), ...(slant ? { options: { ...o, smartOff: [...new Set([...(o.smartOff ?? []), slant])] } as unknown as Record<string, unknown> } : {}) });
        log.push(tr("✓ kóta {0} připojena k nové geometrii: {1} → {2} ({3}) – tolerance, text a revize zůstaly", shortId(k, anns), annLabel(res.views, old), annLabel(res.views, nb), where));
        return done({ changed: true, open: true });
      }
      // vlna 27 (VM27-11): stejný rozměr, který list vygeneroval sám, nová kóta nahradí (rozměr jen jednou, ISO 129-1)
      const to = takeOver(res.views, anns, ann);
      ann = to.ann as typeof made;
      const gone = new Set(to.twins.map((t) => t.id));
      const twinIds = to.twins.map((t) => shortId(anns.indexOf(t), anns)).join(", ");
      const rest = gone.size ? freezeAnnNos(anns).filter((a) => !gone.has(a.id)) : anns;
      put({ ...sheet(), annotations: [...rest, ann], ...(gone.size ? { options: smartKeys(o, to.twins.map((t) => t.auto!), []) as unknown as Record<string, unknown> } : {}) });
      // kóta v detailu (vazba na list): hodnota v měřítku detailu (E1)
      log.push(tr("✓ kóta {0} ({1}) · {2}", annLabel(res.views, ann, res), where, shortId(rest.length, [...rest, {}])) + (gone.size ? tr(" – nahrazuje vygenerovanou kótu {0} téhož rozměru", twinIds) : ""));
      res = await tidyDims(res, [ann.id]);
      const at = sheet().annotations.findIndex((a) => a.id === ann.id);
      if (at >= 0) ann = sheet().annotations[at] as typeof made;
      const over = overlappingTexts(res, sheet().annotations.filter((a) => a.id !== ann.id), ann);
      if (over.length) issue("overlap", tr("! text kóty se překrývá s „{0}“ – změňte odsazení: výkres upravit {1} odsazení=…", over.join("“, „"), shortId(at, sheet().annotations)), ann);
      if (outsideFrame(res, ann)) issue("frame", tr("! kóta přesahuje rámeček listu – zmenšete odsazení: výkres upravit {0} odsazení=…", shortId(at, sheet().annotations)), ann);
      return done({ changed: true, open: true });
    }
    case "cmark": {
      // značka středu oblouku (R16): svázaná se středem a poloměrem oblouku pohledu
      const res = await computeSheet();
      const o = sheetOptions(sheet());
      const anns = sheet().annotations;
      const { ann, where } = makeCenterMark(res, o, cmd.view, cmd.c, cmd.r);
      if (anns.some((a) => a.type === "centerline" && a.mark && a.view === ann.view && Math.abs(a.mark.r - ann.mark.r) < 1e-3 && Math.hypot(a.mark.c[0] - ann.mark.c[0], a.mark.c[1] - ann.mark.c[1]) < 1e-3)) {
        log.push(tr("ℹ značka středu {0} už na listu je", where));
        return done({ changed: false, open: false });
      }
      put({ ...sheet(), annotations: [...anns, { ...ann, by: "agent" }] });
      log.push(tr("✓ značka středu {0} · {1}", where, shortId(anns.length, [...anns, {}])));
      return done({ changed: true, open: true });
    }
    case "edit": {
      // kolo 10 (msg2, T04-3): tabulka R23 „Kóty k potvrzení zákazníkem“ (id r23) – posun uložený ve volbách listu
      if ((await import("./w25msg2/legend-edit")).isLegendTarget(cmd.target)) return done((await import("./w25msg2/legend-edit")).legendEdit(sheet, put, cmd.patch, log, (await computeSheet()).tables));
      let res = await computeSheet();
      const o = sheetOptions(sheet());
      const anns = sheet().annotations;
      const i = resolveOne(res.views, anns, cmd.target, o);
      const before = annLabel(res.views, anns[i]);
      // úprava ruční kóty = potvrzení: kóta přichycená ke změněné geometrii se uloží s nynější geometrií (bod 20)
      const cur = anns[i].type === "dim" && !anns[i].auto ? settleDim(res.views, anns[i] as DimAnn) : anns[i];
      const patch = cmd.patch.text !== undefined && (anns[i].type === "text" || anns[i].type === "note") ? { ...cmd.patch, text: undot(cmd.patch.text, anns[i].type === "note" && !isFreeAnn(anns[i]) ? LEADER_MAX_CHARS : undefined) } : cmd.patch;
      let next = patchAnn(cur, patch, res.views.find((v) => v.key === anns[i].view)?.s ?? 1);
      // nový text poznámky / textu z textové cesty = text agenta: stejná pravidla jako při vložení (vlna 23, R1 / R4)
      if (patch.text !== undefined && (next.type === "text" || next.type === "note")) {
        const v = patch.text.trim();
        const cls = classifyNote(v);
        if (cls && (next.type === "text" || isFreeAnn(next) || cls.parts.some((p) => p.key !== "edges"))) throw new CodedError("drawing.note-title-data", [sheetTitle(doc, idx), tr("„{0}“ obsahuje údaj razítka ({1}) – zapište ho do razítka: {2} a poznámku smažte (výkres smazat {3})", v, cls.parts.map((p) => titleDataLabel(p.key)).join(", ") || "—", titleHint(cls.parts), shortId(i, anns))]);
        if (next.type === "text" || isFreeAnn(next)) checkFirstSheet(doc, idx, tr("text „{0}“", v));
        checkStyle(doc, idx, v, next.type === "note" && !isFreeAnn(next) ? LEADER_MAX_CHARS : undefined);
        next = { ...next, by: "agent" };
      }
      put({ ...sheet(), annotations: anns.map((a, k) => (k === i ? next : a)) });
      if (patch.text !== undefined && isFreeAnn(next)) checkNotesBudget(doc, idx, tr("úprava {0}", shortId(i, anns)));
      const off = patch.offset !== undefined ? tr(" (odsazení {0})", fmtN(patch.offset)) : patch.shift ? tr(" (posun {0} {1})", fmtN(patch.shift[0]), fmtN(patch.shift[1])) : "";
      log.push(tr("✓ upraveno {0}: {1} → {2}{3}", shortId(i, anns), before, annLabel(res.views, next), off));
      if (next.type === "dim") {
        res = await tidyDims(res, [next.id], patch.slide != null);
        next = sheet().annotations.find((a) => a.id === next.id) ?? next;
      }
      const over = overlappingTexts(res, sheet().annotations.filter((a) => a.id !== next.id), next);
      if (over.length) issue("overlap", next.type === "dim" ? tr("! text kóty se překrývá s „{0}“ – změňte odsazení: výkres upravit {1} odsazení=…", over.join("“, „"), shortId(i, anns)) : tr("! text se překrývá s „{0}“", over.join("“, „")), next);
      if (outsideFrame(res, next)) issue("frame", tr("! přesahuje rámeček listu"), next);
      return done({ changed: true, open: false });
    }
    case "del": {
      const res = await computeSheet();
      const o = sheetOptions(sheet());
      const anns = sheet().annotations;
      let gone: number[];
      if (cmd.targets === "all") gone = anns.map((_, i) => i);
      else if (cmd.targets === "proposals") {
        const { isProposal } = await import("./w26vykres/proposals");
        gone = anns.flatMap((a, i) => (isProposal(a) ? [i] : []));
      } else if (cmd.targets === "custom") gone = anns.flatMap((a, i) => (a.auto ? [] : [i]));
      else {
        const set = new Set<number>();
        for (const t of cmd.targets) {
          const hits = resolveAnns(res.views, anns, t);
          if (!hits.length) throw new Error(tr("„{0}“ na listu není – {1}", t, annList(res.views, anns, o)));
          hits.forEach((i) => set.add(i));
        }
        gone = [...set].sort((a, b) => a - b);
      }
      const drop = new Set(gone);
      // smazané vygenerované kóty se nevrátí při přegenerování (jako tlačítko × v seznamu kót)
      put({ ...sheet(), options: smartKeys(o, gone.flatMap((i) => (anns[i].auto ? [anns[i].auto!] : [])), cmd.targets === "all" ? [] : coveredBy(gone.map((i) => anns[i]))) as unknown as Record<string, unknown>, annotations: freezeAnnNos(anns).filter((_, i) => !drop.has(i)) }); // vlna 25 kolo 5: id ostatních se nemění
      const what = gone.slice(0, 12).map((i) => `${shortId(i, anns)} ${annLabel(res.views, anns[i])}`).join(", ") + (gone.length > 12 ? " …" : "");
      log.push(gone.length ? tr("✓ smazáno {0}: {1} – id ostatních poznámek se nemění", gone.length, what) : tr("✓ není co smazat"));
      if (gone.length && o.rowPads) await tidyDims(await computeSheet(), [], true); // pohledy, které uhnuly smazané řadě, zpět k sobě
      return done({ changed: gone.length > 0, open: false });
    }
    case "detail": {
      const o = sheetOptions(sheet());
      const details: DetailView[] = [...(o.details ?? [])];
      const setDetails = (d: DetailView[]) => put({ ...sheet(), options: { ...o, details: d } as unknown as Record<string, unknown> });
      if (cmd.op === "delete") {
        if (!details.some((d) => d.label === cmd.label)) throw new Error(tr("detail {0} na listu není – detaily: {1}", cmd.label, details.map((d) => d.label).join(", ") || "—"));
        setDetails(details.filter((d) => d.label !== cmd.label));
        log.push(tr("✓ detail {0} smazán", cmd.label));
        return done({ changed: true, open: false });
      }
      const res = await computeSheet();
      const H = res.sheet.h;
      // „umístit x y odshora“ = střed od levého horního rohu listu (nezávisí na výšce listu), jinak od levého dolního
      const placeAt = (scale: number, r: number, win?: Vec2) => (cmd.place ? (((p) => [p[0] - (win?.[0] ?? r) * scale, p[1] - (win?.[1] ?? r) * scale])(cmd.placeTop ? cmd.place : agentToSheet(H, cmd.place)) as [number, number]) : undefined);
      let label: string;
      if (cmd.op === "edit") {
        const i = details.findIndex((d) => d.label === cmd.label);
        if (i < 0) throw new Error(tr("detail {0} na listu není – detaily: {1}", cmd.label, details.map((d) => d.label).join(", ") || "—"));
        const d = details[i];
        const scale = cmd.scale ?? d.scale;
        details[i] = { ...d, scale, at: cmd.place ? placeAt(scale, d.r, d.win) : cmd.scale !== undefined ? undefined : d.at };
        label = d.label;
      } else {
        if (cmd.view.startsWith("detail:")) throw new Error(tr("detail se vytváří z pohledu, ne z jiného detailu"));
        const v = findView(res, o, cmd.view);
        const c = agentToView(cmd.at);
        const m = Math.max(2, 0.1 * Math.max(v.w, v.h));
        if (c[0] < v.x0 - m || c[0] > v.x0 + v.w + m || c[1] < v.y0 - m || c[1] > v.y0 + v.h + m) throw new Error(tr("střed detailu {0} je mimo pohled {1} – rozsahy ukáže výkres stav", `[${fmtN(cmd.at[0])}; ${fmtN(cmd.at[1])}]`, VIEW_NAME(v.key, o)));
        label = nextDetailLabel({ ...o, details });
        const scale = cmd.scale ?? STANDARD_SCALES.find((x) => x <= res.scaleValue * 2) ?? res.scaleValue * 2;
        details.push({ id: uid(), label, view: v.key, cx: c[0], cy: c[1], r: cmd.r, ...(cmd.win ? { win: cmd.win } : {}), scale, ...(cmd.place ? { at: placeAt(scale, cmd.r, cmd.win) } : {}) });
      }
      setDetails(details);
      // ověření: detail na listu (nebo varování, proč ne)
      const chk = await compute(doc, sheetMeta(doc, sheet(), idx, extras), sheetOptions(sheet()));
      const d = details.find((x) => x.label === label)!;
      const p = chk.details?.find((x) => x.label === label);
      const warn = chk.warnings.filter((w) => w.includes(` ${label}`));
      log.push(p ? tr("✓ detail {0} (pohled {1}, střed {2}, {3}, {4}) – na listu x {5}…{6}, y {7}…{8}", label, VIEW_NAME(d.view, o), `[${fmtN(viewToAgent([d.cx, d.cy])[0])}; ${fmtN(viewToAgent([d.cx, d.cy])[1])}]`, detailSize(d), scaleLabel(d.scale), fmtN(p.x), fmtN(p.x + p.w), fmtN(H - (p.y + p.h)), fmtN(H - p.y)) : tr("⚠ detail {0} uložen, ale na listu není: {1}", label, warn.join("; ") || "—"));
      await spread();
      return done({ changed: true, open: true });
    }
    case "model": {
      const o = sheetOptions(sheet());
      const models: ModelView[] = [...(o.models ?? [])];
      const setModels = (m: ModelView[]) => put({ ...sheet(), options: { ...o, models: m } as unknown as Record<string, unknown> });
      const key = cmd.name.toLowerCase();
      if (cmd.op === "delete") {
        if (!models.some((m) => m.name.toLowerCase() === key)) throw new Error(tr("model „{0}“ na listu není – modely: {1}", cmd.name, models.map((m) => m.name).join(", ") || "—"));
        setModels(models.filter((m) => m.name.toLowerCase() !== key));
        log.push(tr("✓ model „{0}“ odebrán z listu", cmd.name));
        return done({ changed: true, open: false });
      }
      const i = models.findIndex((m) => m.name.toLowerCase() === key);
      if (i >= 0) {
        models[i] = { ...models[i], ...(cmd.view ? { view: cmd.view } : {}), ...(cmd.scale !== undefined ? { scale: cmd.scale } : {}) };
      } else {
        const comp = doc.kind === "assembly" ? doc.components?.find((c) => c.name.toLowerCase() === key) : undefined;
        const tab = comp ? undefined : env.tabs?.().find((t) => t.title.toLowerCase() === key && t.doc !== doc0);
        if (!comp && !tab) {
          const avail = [...(doc.components ?? []).map((c) => c.name), ...(env.tabs?.() ?? []).map((t) => t.title)];
          throw new Error(tr("„{0}“ není komponenta sestavy ani otevřená záložka – k dispozici: {1}", cmd.name, [...new Set(avail)].join(", ") || "—"));
        }
        let source: ModelView["source"];
        if (comp) source = { kind: "component", compId: comp.id };
        else {
          // do výkresu se ukládá jen geometrie dokumentu (jeho vlastní výkresy ne) – jako „Vložit model ze souboru“
          const { drawings: _d, ...rest } = JSON.parse(JSON.stringify(tab!.doc)) as CadDoc;
          void _d;
          source = { kind: "doc", doc: rest };
        }
        models.push({ id: uid(), name: comp?.name ?? tab!.title, source, view: cmd.view ?? "front", scale: cmd.scale ?? "auto" });
      }
      setModels(models);
      const m = models[i >= 0 ? i : models.length - 1];
      const chk = await compute(doc, sheetMeta(doc, sheet(), idx, extras), sheetOptions(sheet()));
      const placed = chk.models?.find((x) => x.id === m.id);
      log.push(placed ? tr("✓ model „{0}“ na listu: pohled {1}, měřítko {2}", m.name, VIEW_NAME(m.view), placed.scale) : tr("⚠ model „{0}“ uložen, ale na listu není: {1}", m.name, chk.warnings.filter((w) => w.includes(m.name)).join("; ") || "—"));
      return done({ changed: true, open: true });
    }
  }
}

/**
 * Textový stav výkresu – zpětná vazba pro agenta: aktivní list (nebo `sheet`: číslo / název / "all"), přehled listů,
 * souřadnice pohledů, kóty a značky s id, razítko a revize. Chytré kóty, které ještě nejsou na listu (změna modelu),
 * se do stavu započítají a vrátí se i upravený dokument (`doc`) k uložení. `issues` = strukturovaná hlášení listů
 * (řez mimo těleso, pohledy se nevejdou … – cad/drawing-issues.ts; `data.sheetName` = název listu).
 */
export async function drawingStatus(doc0: CadDoc, compute: DrawingCompute, opts: { sheet?: SheetRef | "all"; extras?: DrawingExtras } = {}): Promise<{ text: string; doc?: CadDoc; issues?: DrawingIssue[] }> {
  if (!doc0.features.length && !doc0.components?.length) return { text: tr("Výkres: model je prázdný – nejdřív vymodelujte díl") };
  const has = !!doc0.drawings?.length;
  const doc: CadDoc = has ? { ...doc0, drawings: [...doc0.drawings!] } : { ...doc0, drawings: [newSheet(doc0)] };
  // „vše“ = všechny listy aktivního výkresu (cad/drawing-sets.ts)
  const which = opts.sheet === "all" ? setSheets(doc, activeSheetIndex(doc)) : [opts.sheet === undefined ? activeSheetIndex(doc) : resolveSheet(doc, opts.sheet)];
  let changed = false;
  const blocks: string[] = [];
  const issues: DrawingIssue[] = [];
  for (const i of which) {
    const r = await sheetStatus(doc, i, has, compute, opts.extras, blocks.length === 0);
    changed = changed || r.changed;
    blocks.push(r.text);
    issues.push(...r.issues.map((x) => ({ ...x, sheetId: doc.drawings![i].id, data: { ...(x.data ?? {}), sheetName: doc.drawings![i].name } })));
  }
  return { text: blocks.join("\n\n"), ...(changed ? { doc } : {}), ...(issues.length ? { issues } : {}) };
}

/** Stav jednoho listu (mění `doc.drawings[idx]`, když se doplnily Chytré kóty). */
async function sheetStatus(doc: CadDoc, idx: number, has: boolean, compute: DrawingCompute, extras: DrawingExtras | undefined, first: boolean): Promise<{ text: string; changed: boolean; issues: DrawingIssue[] }> {
  const s = doc.drawings![idx];
  const o = sheetOptions(s);
  let res = await compute(doc, sheetMeta(doc, s, idx, extras), o);
  let anns = s.annotations;
  let changed = false;
  if (o.dimensions === "smart" && res.smart) {
    const m = mergeSmart(anns, o, res.smart, false, res.views);
    if (m) {
      const changes = sheetOutdated(doc, s) ? addChanges(s.changes, diffAnns(res.views, anns, m.annotations)) : s.changes;
      anns = m.annotations;
      doc.drawings![idx] = { ...s, ...(changes ? { changes } : {}), options: { ...o, smartGen: m.gen } as unknown as Record<string, unknown>, annotations: anns };
      changed = true;
      if (m.userLost) res = { ...res, warnings: [...res.warnings, lostEditsText(m.userLost)] };
    }
  }
  const views = res.views;
  const { pos, count: n } = sheetPos(doc, idx);
  const L: string[] = [];
  const mode = o.dimensions === "smart" ? tr("Chytré kóty ({0})", o.dimStyle === "baseline" ? tr("od základny") : tr("řetězově")) : o.dimensions === "auto" ? tr("Auto + Ø (zapečené)") : o.dimensions === "overall" ? tr("jen celkové (zapečené)") : tr("bez automatických kót");
  const where = has ? (n > 1 ? tr(" (list {0}/{1})", pos + 1, n) : "") : tr(" (zatím neuložený – výchozí volby)");
  L.push(tr("Výkres „{0}“{1}: list {2} {3} · měřítko {4} · pohledy: {5} · kóty: {6}", s.name, where, res.sheet.name, o.orientation === "portrait" ? tr("na výšku") : tr("na šířku"), res.scale, [...views.map((v) => VIEW_NAME(v.key, o)), ...(o.views.iso ? [VIEW_NAME("iso")] : [])].join(", ") || "—", mode));
  const chg = doc.drawings![idx].changes;
  if (chg?.length) L.push(tr("Změna modelu na listu ({0}): {1} – výkres změny hotovo", chg.length, chg.slice(0, 8).map((c) => changeText(c)).join(", ") + (chg.length > 8 ? " …" : "")));
  if (first) L.push(sheetsLine(doc, activeSheetIndex(doc)));
  const extra = [o.rotation === 1000 ? tr("hlavní pohled z boku (osa Y vodorovně)") : o.rotation ? tr("otočení {0}°", o.rotation) : "", o.section ? sectionStatusText(o.section, o.section.kind === "half" ? tr("poloviční") : tr("celý")) : "", o.bomTable === false ? tr("bez kusovníku") : "", o.balloons === false ? tr("bez balónků") : "", hasDrawnSprings(doc) ? (o.springs === "full" ? tr("pružiny plně (šroubovice)") : tr("pružiny zjednodušeně (ISO 2162-1)")) : ""].filter(Boolean);
  if (extra.length) L.push(tr("Volby: {0}", extra.join(" · ")));
  const dims = anns.filter((a) => a.type === "dim" || a.type === "callout");
  L.push(tr("Kóty a popisy ({0}, z toho vygenerovaných {1}):", dims.length, dims.filter((a) => a.auto).length));
  // ruční kóty po změně modelu (bod 20): hodnota, která je na listu (přichycená geometrie), a značka ⚠ u kóty bez geometrie
  const attach = new Map(userDimAttach(views, anns).map((x) => [x.ann, x]));
  const dimText = (a: DrawingAnnotation) => {
    const x = attach.get(a as DimAnn);
    if (!x) return annLabel(views, a, res) + dimMark(a);
    return `${attachLabel(x)}${dimMark(a) || " *"} ⚠`;
  };
  const byView = new Map<string, string[]>();
  for (const a of dims) byView.set(a.view, [...(byView.get(a.view) ?? []), dimText(a)]);
  for (const [k, list] of byView) L.push(`  ${VIEW_NAME(k, o)}: ${list.join(" · ")}`);
  // R4O1-19 (kolo 6): kóta bez vazby od vložení (rameno úhlu mimo hranu / osu) není „po změně modelu“
  const unboundOnly = attach.size > 0 && [...attach.values()].every((x) => x.why === "unbound");
  // vlna 25 kolo 7 (qr): kóty z `výkres dokótovat` značí „+“, ne „* vlastní kóta uživatele“ (w25g/fill-mark.ts)
  const legend = marksLegend(dims, !attach.size ? "" : unboundOnly ? tr("⚠ = neleží na geometrii pohledu – viz hlášení níže") : tr("⚠ = po změně modelu neodpovídá geometrii – viz hlášení níže"));
  if (legend) L.push(legend);
  const others = anns.filter((a) => a.type !== "dim" && a.type !== "callout");
  if (others.length) L.push(tr("Poznámky a značky: {0}", others.map((a) => annLabel(views, a)).join(" · ")));
  if (anns.length) L.push(tr("Id (výkres upravit / smazat / značka na <id>): {0}", annList(views, anns, o, undefined, res)));
  const dup = dimDuplicates(views, dims);
  L.push(dup.length ? tr("Duplicity ({0}): {1}", dup.length, dup.map((g) => g.map((a) => `${annLabel(views, a)} (${VIEW_NAME(a.view, o)})`).join(" = ")).join("; ")) : tr("Duplicity: žádné"));
  const out = withAnnotations(res, anns);
  const bbox = docBbox(res);
  // kontrola kót pro výrobní úplnost (vlna 22, bod 18 – cad/dim-complete.ts): velikosti i polohy podle geometrie kót, pomocná
  // tělesa, funkční prvky; nikdy „všech N“ – sestava: jen celkové rozměry (rozměry dílů patří na výkresy dílů)
  const dc = sheetDimCheck(doc, out, anns, o);
  if (dc) L.push(dimCheckLine(dc));
  else if (o.techOnly) L.push(tr("List jen s technickými podmínkami – pohledy ani kóty nemá"));
  else if (o.bomOnly) L.push(tr("List jen s kusovníkem – pohledy ani kóty nemá"));
  else {
    // sestava: celkové rozměry po osách X / Y / Z jako kontrola listu sestavy (R4O1-15 – osa bez pravoúhlého pohledu chybí)
    const chk = doc.kind === "assembly" ? asmOverallCheck(out.views, out.texts, out.outerRing) : dimCheck(doc, bbox, out.texts);
    L.push(tr("Kontrola kót: celkové rozměry {0}/{1} (sestava – rozměry dílů se kontrolují na výkresech dílů)", chk.filter((x) => x.present).length, chk.length));
  }
  if (!dc) L.push(...(asmSheetCheck(doc, s, out, o, { partHasDrawing: partDrawingOf(extras) })?.lines ?? []));
  const pc = posCheckLine(doc, o, out, extras);
  if (pc) L.push(pc.ok ? pc.line.trim() : pc.line.replace(/^!/, "⚠"));
  // středy oblouků (R16, vlna 24 kolo 3): značka středu a poloha ve dvou osách u oříznutých / koncových oblouků
  const cc = dc ? centerCheck(out.views, anns, o) : null;
  const ccl = cc && centerLine(cc);
  if (ccl) L.push(ccl);
  // šikmá díra / kužel kryté listem (pomocný pohled, R8 bez chybějící položky – M1-18) se jako vynechané nevypisují
  const covSk = skipCovered(res.smart?.report, out.views, anns, dc);
  const skippedNow = (res.smart?.report.skipped ?? []).filter((t) => !covSk.has(t));
  if (skippedNow.length) L.push(tr("Vynecháno (nevešlo se nebo nejde okótovat automaticky): {0}", skippedNow.join("; ")));
  // tabulka děr: zapnutá volbou listu, nebo ji zapnuly Chytré kóty (polohy děr tabulkou – B12)
  if (o.holeTable || res.holes?.length) L.push(holeTableLine(res, o));
  if (res.techTable) L.push(res.techTable.mode === "sheet" ? tr("Technické podmínky: {0}, tabulka na samostatném listu", res.techTable.rows) : tr("Technické podmínky: {0} v tabulce na listu", res.techTable.rows));
  if (o.springTable) L.push(res.springTables ? tr("Tabulka pružiny: {0}× nad razítkem (EN ISO 2162-2)", res.springTables) : tr("Tabulka pružiny: v dílu není pružina z tabulky (pružina tlačná | tažná | zkrutná | talířová)"));
  // tabulka ozubení (drawing-geartable.ts): co je na listu, nebo proč tam není
  if (o.gearTable === true || (o.gearTable !== false && gearsOf(doc).length)) L.push(...(gearsOf(doc).length ? gearTableStatus(gearsOf(doc)) : [tr("Tabulka ozubení: v dílu není žádné kolo – tabulka se nekreslí")]));
  // funkční rozměry, polohy děr a kontrola tolerancí (B8, B12, 5.3)
  const hm = Object.entries(res.smart?.report.holeMode ?? {});
  // režim generátoru + kolik poloh děr je na listu doopravdy (smazané kóty generátor nevrátí – bod 18)
  const hp = dc?.items.filter((q) => q.kind === "pos" && q.id.startsWith("holepos:")) ?? [];
  if (o.dimensions === "smart" && hm.length) L.push(tr("Polohy děr: {0}", hm.map(([k, m]) => `${m === "ordinate" ? tr("souřadnicové kóty od levého dolního rohu") : m === "table" ? tr("tabulka děr") : tr("kóty od hran")} (${VIEW_NAME(k, o)})`).join(" · ")) + (hp.length ? tr(" – na listu {0}/{1}", hp.filter((q) => q.status === "ok").length, hp.length) : ""));
  if (o.dimFunctional?.length) L.push(tr("Funkční rozměry: {0} · {1}", o.dimFunctional.map(fmtN3).join(", "), tolCheckLines(views, anns, o).lines[0].replace(/^[✓⚠] /, "")));
  const m = s.meta as Partial<DrawingMeta>;
  L.push(tr("U razítka: nepředepsané tolerance {0} · hrany {1} · poznámka {2}", m.tolerance?.trim() || "—", m.edges?.trim() || "—", m.note?.trim() || "—"));
  L.push(...titleLines(doc, doc.drawings![idx]));
  // volný text nad razítkem celého výkresu (vlna 23, R4) a popisy / oblastní úpravy z modelu (R2 / R3)
  L.push(notesBudgetLine(doc, setSheets(doc, idx), generatedFreeText(doc)));
  // kolo 10 (msg2, T04-3): tabulka R23 „Kóty k potvrzení zákazníkem“ – kde je a jak ji posunout
  { const lt = res.tables?.find((t) => t.kind === "r23"); if (lt) L.push((await import("./w25msg2/legend-table")).legendInfo(lt, res.sheet.h)); }
  if (res.pmi?.length) L.push(tr("Z modelu: {0}", res.pmi.map((x) => `${x.kind === "treatment" ? `${x.ref ?? ""} ` : ""}F${x.face + 1} „${x.text}“ → ${x.state === "ok" ? `${VIEW_NAME(x.view ?? "", o)} (${x.how === "chain" ? tr("tlustá čerchovaná 04.2 + kóta rozsahu") : x.how === "dot" ? tr("odkaz s tečkou na ploše") : tr("odkaz se šipkou")})${x.range ? tr(" ⚠ rozsah {0}–{1} přesahuje plochu {2} mm", fmtN(x.range.from), fmtN(x.range.to), fmtN(x.range.len)) : ""}` : x.state === "lost" ? tr("⚠ plocha se změnila – nekreslí se") : tr("⚠ nevidět v žádném pohledu")}`).join(" · ")));
  // vydání listu a revize modelu, ze které list vznikl (vlna 22, bod 20 – cad/doc-outputs.ts)
  L.push(sheetIssueLine(doc, doc.drawings![idx]));
  // R15: list spočítaný ze starší revize modelu (nepřepočítaný) – řádek jen u zastaralého listu
  const od = sheetOutdated(doc, s);
  const pend = pendingOf(views, anns);
  if (od) L.push(outdatedLine(s, od, pend));
  if (o.models?.length) L.push(tr("Další modely: {0}", o.models.map((x) => `„${x.name}“ (${VIEW_NAME(x.view)}, ${x.scale === "auto" ? tr("auto") : scaleLabel(x.scale)})`).join(" · ")));
  L.push(...viewsStatusLines(res, o, anns, s.meta as Partial<DrawingMeta>));
  // pozice po pohledech, kusovník a překryvy celého listu (vlna 22, bod 17 – cad/drawing-overlaps.ts)
  const ov = fullOverlaps(out);
  L.push(...positionLines(res, o, ov));
  L.push(...viewRangeLines(res, o));
  if (res.warnings.length) L.push(tr("Varování výkresu: {0}", res.warnings.join("; ")));
  const issues = issuesOf(res);
  // řez mimo těleso: přesný důvod a rozsah odsazení (odznak ve výkresovém prostředí je stručný)
  for (const i of issues) if (i.level === "error") L.push(issueLine(i));
  // kontrolní výkres (R12): příloha protokolu 1 : 1 s kótami předlohy – úplnost kót R8, R16, R18 a pravidla výrobního výkresu
  // se na něj nevztahují (kolo 4, OPP2-18); jeho kóty porovná `předloha protokol`
  const ctl = isControlSheet(doc, s);
  const agentS = agentSheet(s) && !ctl;
  // neúplné kóty, funkční prvek bez tolerance, přetolerování (bod 18) → ⚠ / ℹ s kódem na řádku `výkres stav`
  if (!ctl) issues.push(...dimCheckIssues(dc, { sheetId: s.id, withTol: true, agent: agentS }));
  // R9–R11 (vlna 24): hlavička tolerancí, tolerance textem, funkční prvky, přednostní uložení, třída závitu
  issues.push(...tolRuleIssues(doc, s, res, anns, dc, { agent: agentS }));
  // detail bez kót (C1), Ø na soustředných kružnicích (C4), list sestavy (B08) – vlna 24, cad/drawing-sheetcheck.ts
  if (!ctl) issues.push(...sheetExtraIssues(doc, s, out, anns, o, { agent: agentS, partHasDrawing: partDrawingOf(extras) }));
  // výkres podle předlohy bez platného úplného protokolu 1 : 1 (vlna 24, R12) → ✗ agent / ⚠ člověk
  const ri = refIssue(doc, s, agentSheet(s), await refStateQuick(doc, compute as never, async () => extras));
  if (ri) issues.push(ri);
  // závorky a uzavřené řetězce kót (vlna 24, R18): ✗ list agenta / ⚠ list člověka na řádku `výkres stav`
  if (!ctl) issues.push(...dimRuleSheetIssues(views, anns, o, s, dimAuxGuard(doc, out, anns, o, dc)));
  // střed oblouku neurčen (R16) → ✗ list agenta / ⚠ člověk
  if (!ctl) issues.push(...centerIssues(cc, { sheetId: s.id, agent: agentS }));
  // vydaný list ze starší revize modelu → ⚠ drawing.stale na řádku `výkres stav` (bod 20)
  const sh = doc.drawings![idx];
  if (sheetState(doc, sh) === "stale") issues.push({ level: "warn", code: "drawing.stale", kind: "stale", text: staleSheetText(sh.name, sh.issued!, modelId(doc)) });
  else {
    // zrušené vydání téhož písmene se změněným modelem (OPP2-11)
    const w = withdrawnTrace(sh, modelId(doc));
    if (w) issues.push({ level: "warn", code: "drawing.stale", kind: "stale", text: withdrawnTraceText(sh.name, w, modelId(doc)) });
  }
  // nepřepočítaný list po změně modelu → ⚠ drawing.outdated (R15)
  if (od && pend.moved.length) issues.push(outdatedIssue(sh, od, pend.moved));
  // ruční kóty bez geometrie / přichycené ke změněné geometrii → ⚠ drawing.dim-detached (bod 20)
  const det = dimAttachIssue(views, anns, o, sh.id);
  if (det) issues.push(det);
  // pravidla poznámek (vlna 23, R1/R4/R5/R7) → ⚠ / ℹ na řádku `výkres stav`
  issues.push(...notesSheetIssues(doc, idx, res));
  // překryvy na listu → ⚠ drawing.overlap s počtem a radou na řádku `výkres stav` (bod 17)
  const ovText0 = await (await import("./w25drw6/overlap-fix")).overlapIssueWithFix(ov, res, anns, sh.annotations); // kolo 15 (drw6): id listu aN + ověřená oprava
  const ovText = await (await import("./w25k17z/overlap-layout-fix")).withLayoutFix(ovText0, doc, idx, compute, extras, ov.total); // kolo 17a: formát / měřítko jen ověřené zkouškou
  const ovPlaces = sheetPlaces((await (await import("./w25drw6/overlap-fix")).withSheetIds(ov, sh.annotations)).hits, res, sh); // ZV28-07
  if (ovText) issues.push({ level: "warn", code: "drawing.overlap", kind: "sheet-overlap", text: `${ovText}; ${sheetPlacesText(ovPlaces)}`, sheetId: sh.id, data: { places: ovPlaces, total: ov.total, byKind: ov.byKind, crossings: ov.crossings } });
  // BD28-15: tolerance v modelu se změnily – list zůstává, jen se to řekne
  if (!ctl && sheetBehind(doc, s)) {
    const text = tr("list {0}: tolerance v modelu se od výkresu liší – výkres aktualizovat tolerance", sheetName(doc, idx0(doc, s)));
    L.push(`ℹ ${text}`);
    issues.push({ level: "note", code: "drawing.tolerances-older", kind: "other", text, sheetId: s.id });
  }
  // odkazová čára přes jiný pohled / izometrii / přes půl listu (C2, vlna 24 kolo 3) → ⚠ drawing.overlap s radou
  const li = leaderIssue(out, anns, sh.id);
  if (li) issues.push(li);
  return { text: L.join("\n"), changed, issues };
}

const idx0 = (doc: CadDoc, s: DrawingDoc): number => Math.max(0, doc.drawings?.findIndex((x) => x.id === s.id) ?? 0);

/** obálka modelu z pohledů výkresu (přední + horní / boční) – pro Kontrolu kót bez další stavby */
function docBbox(res: DrawingResult): [Vec3, Vec3] | null {
  const f = res.views.find((v) => v.key === "front");
  const t = res.views.find((v) => v.key === "top");
  const l = res.views.find((v) => v.key === "left" || v.key === "right");
  if (!f) return null;
  // skutečný rozsah (přerušený pohled je na listu kratší)
  const size = (v: PlacedView) => {
    const e = viewExtent(v);
    return [e.x1 - e.x0, e.y1 - e.y0];
  };
  const W = t ? size(t)[1] : l ? size(l)[0] : 0;
  return [[0, 0, 0], [size(f)[0], W, size(f)[1]]];
}
