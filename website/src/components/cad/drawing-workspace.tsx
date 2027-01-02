"use client";

/**
 * Výkresové prostředí (jako list výkresu v ZW3D / Inventoru): vlevo nastavení listu, pohledů, řezu,
 * kót a razítka; uprostřed živý náhled listu (kolečko = zoom, tažení = posun); nahoře export PDF / DWG / DXF / SVG / tisk.
 */
import { permit } from "@/cad/w28omezeni/gate";
import { withGeneral } from "@/cad/w25g/title-general";
import { BarMore, BarTools, useBar } from "./w28mobil/phone-bar";
import { dimLegendLines } from "@/cad/dim-source";
import { asksTitle } from "@/cad/w26vykres/proposals";
import { NumField, formulaCommitProps, numText } from "./w25gui18/num-field"; // kolo 18 gui: vzorce v číselných polích
import { cadLocale, tr } from "@/cad/i18n";
import { guiAdvice } from "@/cad/gui-advice"; // B10d: upozornění listu radí tlačítka / panely místo textových příkazů
import { pickSaveTarget } from "@/lib/save-file";
import { queueOp } from "@/cad/w27oznameni/ops";
import { saveOp } from "./w27oznameni/save-op";
import { Toast } from "./w27oznameni/slot";
import { savedText } from "@/cad/save-text";
import { isAutomation } from "@/lib/automation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cad } from "@/cad/client";
import { internBlobs } from "@/cad/blobs";
import { stripModelRev } from "@/cad/engine/project-json";
import { freeTextLines, linesOf, NOTE_MAX_LINES, stampOrigin } from "@/cad/drawing-notes-rules";
import { portableOptions, rememberOptions, withoutSheetFit } from "@/cad/w26vykres/remember";
import { angleGeom, annotationGeometry, annotationStatus, annToSheet, defaultDrawingOptions, nextDetailLabel, dimFromPicks, dimLabel, GDT_LABEL, isRadialDim, LAYER_STYLE, pickViewEnt, scaleLabel, sheetToAnn, STANDARD_SCALES, VIEW_LABEL, viewAt, withAnnotations, type BalloonItem, type BomItem, type DetailView, type DimAnn, type DimPick, type DimSel, type DrawingMeta, type DrawingOptions, type DrawingResult, type ModelView, type NewDim, type PlacedView, type RevisionItem, type SheetName, type ViewKey, type ViewRotation } from "@/cad/drawing";
import { withDetailRef } from "@/cad/drawing"; // B07b (kolo 4)
import { defaultEdgeVariant, twoEdgeDim, twoEdgeVariants, type DimVariantKey } from "@/cad/drawing-dim-variants"; // B07c (kolo 4)
import { DimValueDialog } from "./w26rodina/dim-value"; // R26-03
import { sheetMemory } from "./w26rodina/view-memory"; // R26-01
import { sheetsSig } from "@/cad/w26rodina/sheet-sig";
import { reattachTo } from "@/cad/w28hlaseni/reattach";
import { attachRef, rebindDim, settleDim, userDimAttach } from "@/cad/drawing-dim-attach";
import { hasDrawnSprings, threadsOfDoc } from "@/cad/drawing-doc";
import { gearTablesOf } from "@/cad/gears/data";
import { isTubeF } from "@/cad/w28trubky/spec";
import { GEAR_TABLES_MAX } from "@/cad/drawing-geartable";
import { GearTablesAll } from "./gear-tables-all";
import { sectionAt, sectionText } from "@/cad/drawing-section";
import { yieldSectionLetter } from "@/cad/w27vykres/section-letter";
import { SmartDimsExtra, TolCheckBlock } from "./drawing-smart-extra";
import { DimCheckPanel } from "./dim-check-panel";
import { candLabel, pickCandidates, snapToOutline } from "@/cad/drawing-pick";
import { ReferencePanel } from "./reference-panel";
import { JobLinks } from "./w26menu/job-links"; // vlna 26 (AU26-06): zdroje kót, ověření výstupu, předání
import { refSource, refState } from "@/cad/reference/gate";
import { DimRulesBlock } from "./dim-rules-block";
import { makeManualDim, annLabel, dimValue, patchAnn, shortId } from "@/cad/drawing-marks";
import { freezeAnnNos } from "@/cad/w25e/ann-ids";
import { CenterCheckBlock } from "./center-check-block";
import { centerMarkAnn, pickArc } from "@/cad/drawing-centers-cmd";
import { leaderProblemText, leaderProblems, notesBlockAt } from "@/cad/drawing-notes-place";
import { firstSection, settleSection, takeFreshSheet } from "@/cad/w28klikani/first-section";
import { activeSheet, mergeSmart, NEW_DRAWING_OPTIONS, newSheetOptions, sheetPrefs } from "@/cad/drawing-agent";
import { drawingBase, drawingFile, drawingFileSheets, drawingSheetsOut, guiSheetPoints, renderSheet, type DrawingExportFormat } from "@/cad/drawing-export";
import { drawingKey, drawingSets, inDrawing, nextDrawingName } from "@/cad/drawing-sets";
import type { SmartDims } from "@/cad/drawing-dims";
import { DWG_VERSIONS, type DwgVersion } from "@/cad/formats/dwg-versions";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc, type MeshData, type PlaneName, type Vec2, type Vec3 } from "@/cad/types";
import { TechPanel } from "./tech-panel";
import { TolStrip } from "./w28bezvykresu/tol-strip";
import { techMarks } from "@/cad/w26vyroba/tech-table";
import { CadIcon, type CadIconName } from "./cad-icons";
import { cn } from "@/lib/cn";
import { ShareCta } from "./share-cta";
import { TipBox, microTipsEnabled, type TipSpec } from "./micro-tip";
import { AnnFitRev, FitsSection, useViewTools, VIEW_TOOLS, ViewToolActive, ViewToolsOverlay, ViewToolsSection, type ViewTool } from "./drawing-views-panel";
import { closeChains } from "@/cad/w28hlaseni/close-chains";
import { arrangeAnns, arrangeViews, layoutSig, settleAnn } from "@/cad/w27vykres/arrange";
import { blockedText, roomForRows, roomText, rowHits, slideTexts, smartKeys, takeOver } from "@/cad/w27vykres/neat";
import { DrawingBar, type BarItem } from "./w27vykres/bar"; // vlna 27 (VM27-09): pás výkresu a okna nastavení
import { useNarrow } from "./w27vykres/fields";
import { ViewWin } from "./w27vykres/view-win";
import { DimLookWin } from "./w27vykres/dim-look-win";
import { AnnWin } from "./w27vykres/ann-win";
import { DimsWin } from "./w27vykres/dims-win";
import { alignDims, isRowDim } from "@/cad/w27vykres/align-dims";
import { findArc } from "@/cad/w27vykres/arc-len";
import { lastRev } from "@/cad/w27vykres/extra-cmd";
import { rowScale } from "@/cad/w27vykres/rows-outside";
import { withIso } from "@/cad/w27vykres/view-cmd";
import { ChangeMarks, ChangesBar } from "./w27vykres/changes-bar";
import { annotationShapes, genEditCount } from "@/cad/drawing-boxsel";
import { addChanges, diffAnns } from "@/cad/w27vykres/changes";
import { noteViews } from "@/cad/w27vykres/view-changes";
import { annsOfEdges, placeOf, upOf, type Place } from "@/cad/w27vykres/in-model";
import { annsOfFeature, drivenBy } from "@/cad/w27vykres/feedback-cmd";
import { rectOf, useViewSel } from "./w27vykres/use-view-sel";
import { symbolData, symbolText } from "@/cad/ext/weld-symbol";
import { useDrawingSelection } from "./drawing-select";
import { NarrowExport, PanelOpenButton } from "./w25drwm16-narrow"; // kolo 16 (drwm, GUI16-02)
import { movedText, othersText, overlapNote, relayoutEdited } from "@/cad/w25drwm16/tol-relayout";
import { SheetAside } from "./bottom-sheet";
import { levelExtras, levelOf, switchLevel, switchSheets, type BomLevel, type LevelSet } from "@/cad/w26podsestavy/bom-level"; // V26-11
import { bomAuto } from "@/cad/w27velky/bom-auto"; // vlna 27: výkres velké sestavy
import { BIG_SOLIDS } from "@/cad/w27velky/progress";
import { readySheet } from "@/cad/w27ukazky/ready"; // vlna 27: hotové pohledy výkresu ukázky
import { DrawingAutoPanel } from "./w26-drawing-auto"; // vlna 26: strojařský list jedním tlačítkem
import { TitleBlockSection } from "./drawing-title-panel";
import { SheetSpots } from "./w28vazba/mista-lista";
import { useShownSpot } from "./w28vazba/misto-okna";
import { OverlapMarkers, overlapsOnce, PositionsPanel } from "./drawing-positions-panel";
import { inheritTitle } from "@/cad/title-block";
import { generalTolWarnings } from "@/cad/drawing-export";
import { registerFlush } from "./flush-barrier";
import { issueSheet, modelId, sameModel, staleExportText, withdrawIssue, type ExportInput } from "@/cad/doc-outputs";
import { IssueBadge, IssueSection, OrphanStrip, OutdatedBadge, OutdatedBanner, OutdatedMark, StaleSheetBanner } from "./drawing-issue";
import { orphanDims, recomputeSheet, sheetOutdated, stampBasis } from "@/cad/drawing-recompute";
import { annViewName } from "@/cad/drawing-marks";
import { loadSettings } from "@/cad/settings";
import { reportDrawingMessage, reportGuiAction } from "./gui-action-report-browser"; // vlna 25 kolo 3 (hook): ✗ výkresu a chyby exportu → hlášení path=gui
import { reportGuiError } from "./gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení
import { FieldSession, isTextField } from "@/cad/w25gui216/field-session";
import { readProjectText } from "@/cad/w28rychlost/pack-file";
import { titleRight } from "@/cad/w28razitko/right";
import { onBilling } from "@/cad/w28tarify/api";
import { noteBug } from "@/cad/w28hlaseni/quiet"; // kolo 16 GUI16-07: úprava pole razítka = jeden krok Zpět

type Props = {
  doc: CadDoc;
  massKg?: number;
  /** prvky historie, které se nepostavily – otevřený bod výstupu (R21, kolo 6 R4O1-17) */
  failed?: { name: string; error: string }[];
  /** otevřené body z ⚠ prvků (kolo 17 S17-11) */
  open?: string[];
  materialLabel: string;
  onClose: () => void;
  /** sdílení odkazem (dialog otevírá aplikace) */
  onShare?: () => void;
  /** změna označení materiálu v razítku – uloží se do dokumentu (sdílí se s odkazem i souborem) */
  onMaterialChange?: (name: string) => void;
  /** kusovník sestavy (volitelné) */
  bom?: BomItem[];
  /** obálka modelu – pro výchozí polohu řezu */
  bbox?: [Vec3, Vec3];
  /** uložení údajů razítka zpět do dokumentu */
  onPropsChange?: (p: NonNullable<CadDoc["props"]>, o?: { record?: boolean }) => void;
  /** pojmenované šablony hlavičky dokumentu (vlna 22, bod 22j) */
  onTitleTemplates?: (t: CadDoc["titleTemplates"]) => void;
  /** výkresy uložené v dokumentu (volby, razítko, kóty a poznámky) */
  drawings?: DrawingDoc[];
  /**
   * zápis listů do dokumentu (vlna 22, 22f): `key` = klíč dokumentu, ke kterému změna patří (aplikace ji nikdy nezapíše do
   * jiného dokumentu), `record: false` = bez kroku historie (první list nového výkresu); jinak je zápis krok Zpět
   */
  onDrawingsChange?: (d: DrawingDoc[], o?: { key?: string; record?: boolean }) => void;
  /** klíč dokumentu (id záložky), jehož výkres se upravuje – rozepsaná změna se zapíše vždy do něj */
  docKey?: string;
  /** zápis výkresů jako krok historie (založení výkresu – Ctrl+Z ho vrátí); bez zadání onDrawingsChange */
  onDrawingsCommit?: (d: DrawingDoc[]) => void;
  /** R26-03: změna rozměru modelu z kóty výkresu (jen po souhlasu v dialogu) */
  onModelEdit?: (fn: (d: CadDoc) => CadDoc) => void;
  /** komponenty sestavy pro pozice (balónky): světové obalové kvádry */
  balloons?: BalloonItem[];
  /** V26-11: úroveň `bom` / `balloons` (přepínač kusovníku) a obě úrovně na vyžádání (jen sestava s podsestavami) */
  bomLevel?: BomLevel;
  bomAt?: (l: BomLevel) => LevelSet;
  /** export listu do souboru proběhl – záznam exportu do dokumentu (revize modelu, čas; vlna 22, bod 20) */
  onExported?: (e: ExportInput) => void;
  /** „Přepočítat“ u zastaralého vydaného listu = text `přepočítat vše` (engine/outputs-ops.ts) */
  onRecomputeAll?: () => void;
  /** „Dohledat funkční plochy“ v kontrole kót = text `funkční dohledat` (označené plochy ze starší revize modelu – bod 18, kolo 7b) */
  onRefindMarks?: () => void;
  /** komponenty sestavy, jejichž kopie dílu je starší než díl v záložce (asm-refresh.ts) – kusovník a razítko listu ukazují údaje z vložení (22g) */
  staleCopies?: { name: string; why: string }[];
  /** starší kopie, jejíž díl v záložce výkres má – R22 listu sestavy ji nepočítá jako „bez výkresu“ (DrawingExtras.partDrawings) */
  partDrawings?: string[];
  /** vlna 27: směr pohledu 3D okna (od středu k pozorovateli) pro natočení ISO pohledu */
  camera3d?: () => Vec3 | null;
  /** vlna 27 (VM27-08): ukázat místo kóty / značky v 3D modelu; `labels` = rozměry modelu, které kótu řídí */
  onShowInModel?: (p: { place: Place; labels: string[]; title: string }) => void;
  /** opačně: najít na listu kóty a značky vybraných hran modelu nebo prvku historie */
  find?: { mesh: MeshData; edges: number[]; features: string[] } | null;
  onFound?: () => void;
  /** textový příkaz přes běh aplikace (panel Kontrola podle předlohy – vlna 24, R12) */
  onRunText?: (text: string) => Promise<string>;
};

type AnnTool = "dim" | "note" | "roughness" | "gdt" | "datum" | "text" | "detail" | "cmark" | "weld" | "edge" | "arclen" | "cloud";
type DimKind = "auto" | "aligned" | "horizontal" | "vertical";
/** kóta kružnice / oblouku: auto = kružnice průměrem, oblouk poloměrem */
type CircKind = "auto" | "diameter" | "radius";
const ANN_TOOLS: { id: AnnTool; icon: CadIconName; label: string; kbd: string; hint: string }[] = [
  { id: "dim", icon: "dimension", label: tr("Kóta"), kbd: "D", hint: `${tr("kružnice → Ø / R, hrana → délka, 2 hrany → úhel")} · ${tr("2 body + umístění kótovací čáry")}` },
  { id: "note", icon: "leader", label: tr("Poznámka"), kbd: "N", hint: tr("odkazová čára + text") },
  { id: "roughness", icon: "roughness", label: tr("Drsnost"), kbd: "R", hint: tr("značka ISO 1302 na povrch") },
  { id: "gdt", icon: "gdt", label: tr("Geom. tolerance"), kbd: "G", hint: tr("rámeček ISO 1101 s odkazem") },
  { id: "datum", icon: "datumFeature", label: tr("Základna"), kbd: "B", hint: tr("A, B, C…") },
  { id: "text", icon: "text-line", label: tr("Text"), kbd: "T", hint: tr("volný text na listu") },
  { id: "detail", icon: "detail", label: tr("Detail"), kbd: "L", hint: tr("detailní pohled: střed, poloměr, umístění") },
  { id: "cmark", icon: "center-mark", label: tr("Značka středu"), kbd: "M", hint: tr("klik na oblouk nebo kružnici – kříž os svázaný se středem (R16)") },
  { id: "weld", icon: "weld-symbol", label: tr("Svar"), kbd: "W", hint: tr("značka svaru ISO 2553: klik na spoj, pak umístění – ostatní se nastaví v okně") },
  { id: "edge", icon: "dw-edge", label: tr("Stav hrany"), kbd: "H", hint: tr("značka ISO 13715 (otřep, úběr): klik na hranu, pak umístění") },
  { id: "arclen", icon: "dim-arc", label: tr("Délka oblouku"), kbd: "O", hint: tr("klik na oblouk – rozvinutá délka se značkou oblouku") },
  { id: "cloud", icon: "revcloud", label: tr("Revizní obláček"), kbd: "J", hint: tr("dva rohy kolem změněného místa, písmeno poslední revize") },
];
/** UI26-02: každá volba druhu kóty má vlastní kresbu */
const DIM_ICON: Record<DimKind, CadIconName> = { auto: "dimAuto", aligned: "dim-aligned", horizontal: "dim-h", vertical: "dim-v" };
const CIRC_ICON: Record<CircKind, CadIconName> = { auto: "dimAuto", diameter: "dim-diameter", radius: "dim-radius" };
/** nástroje, které se po jednom vložení vypnou (kóty a detaily zůstávají aktivní pro sérii) */
const ONE_SHOT = new Set<DrawingAnnotation["type"]>(["text", "note", "roughness", "gdt", "datum", "arclen", "cloud"]);
const ANN_LABEL: Record<DrawingAnnotation["type"], string> = { dim: tr("Kóta"), note: tr("Poznámka"), roughness: tr("Drsnost"), gdt: tr("Tolerance"), datum: tr("Základna"), text: tr("Text"), callout: tr("Popis"), centerline: tr("Osa"), arclen: tr("Oblouk"), cloud: tr("Obláček") };

/** naposledy použité volby listu (pro nový výkres); v2 = skryté hrany už nejsou výchozí – z v1 se nepřebírají */
const OPTS_KEY = "mn-cad-drawing-opts-v3";
const OPTS_KEY_V2 = "mn-cad-drawing-opts-v2";
const OPTS_KEY_V1 = "mn-cad-drawing-opts-v1";

// ---------- kóty: čísla a odsazení ----------
/** výpočty jádra, které patří k exportu výkresu (jeden řádek průběhu) */
const KERNEL = ["drawing", "build", "asmParts", "clearance"];
const MIMES: Partial<Record<DrawingExportFormat, string>> = { pdf: "application/pdf", dwg: "application/acad", dxf: "application/dxf", svg: "image/svg+xml", csv: "text/csv;charset=utf-8" };
const fmtN = (n: number) => (Math.round(n * 100) / 100).toLocaleString(cadLocale());
// kolo 18 gui: i vzorec (15-5, 2*12,5, (40-2)/2, proměnné modelu)
const parseNum = (t: string): number | null => {
  const n = numText(t);
  return Number.isFinite(n) ? n : null;
};
const fmtOffset = (n: number) => (Math.round(n * 10) / 10).toLocaleString(cadLocale(), { useGrouping: false });
/** odsazení kóty, jak se zadává: délková = vzdálenost kótovací čáry od geometrie, Ø / R = délka odkazu od kružnice, úhel = poloměr oblouku [mm listu] */
const shownOffset = (a: DimAnn) => (isRadialDim(a) || a.kind === "angle" ? a.offset : Math.abs(a.offset));
const withOffset = (a: DimAnn, n: number): DimAnn => ({ ...a, offset: isRadialDim(a) ? n : a.kind === "angle" ? Math.max(1, Math.abs(n)) : (a.offset < 0 ? -1 : 1) * n });
const offsetLabel = (a: DimAnn) => (isRadialDim(a) ? tr("Délka odkazu od kružnice [mm]") : a.kind === "angle" ? tr("Poloměr kótovacího oblouku [mm]") : tr("Odsazení kótovací čáry [mm]"));
const dimSymbol = (a: DimAnn) => (a.kind === "horizontal" ? "↔" : a.kind === "vertical" ? "↕" : a.kind === "diameter" ? "Ø" : a.kind === "radius" ? "R" : a.kind === "angle" ? "∠" : "⤢");
/** vybraná / nabízená geometrie kóty v mm listu (pro zvýraznění) */
type SheetPick = { kind: "point"; p: Vec2 } | { kind: "line"; a: Vec2; b: Vec2 } | { kind: "circle"; c: Vec2; r: number };
const samePick = (a: DimPick, b: DimPick) => a.kind === "line" && b.kind === "line" && ((a.a === b.a && a.b === b.b) || (Math.hypot(a.a[0] - b.a[0], a.a[1] - b.a[1]) < 1e-6 && Math.hypot(a.b[0] - b.b[0], a.b[1] - b.b[1]) < 1e-6));

function printSvg(svg: string, w: number, h: number) {
  if (!permit("print")) return; // omezený odkaz (SO28)
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const d = iframe.contentDocument!;
  d.open();
  d.write(`<!doctype html><html><head><title>${tr("Výkres")}</title><style>@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0}svg{width:${w}mm;height:${h}mm;display:block}</style></head><body>${svg}</body></html>`);
  d.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 300);
}

/** Tisk více listů: každý list jedna stránka ve svém formátu (pojmenované stránky CSS @page). */
function printSheets(pages: { svg: string; w: number; h: number }[]) {
  if (!permit("print")) return; // omezený odkaz (SO28)
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const d = iframe.contentDocument!;
  const sizes = [...new Set(pages.map((p) => `${p.w}x${p.h}`))];
  const css = sizes.map((k, i) => `@page s${i}{size:${k.split("x")[0]}mm ${k.split("x")[1]}mm;margin:0}`).join("");
  const body = pages.map((p) => `<div class="pg" style="page:s${sizes.indexOf(`${p.w}x${p.h}`)};width:${p.w}mm;height:${p.h}mm">${p.svg}</div>`).join("");
  d.open();
  d.write(`<!doctype html><html><head><title>${tr("Výkres")}</title><style>${css}html,body{margin:0}.pg{break-after:page;overflow:hidden}.pg:last-child{break-after:auto}.pg svg{width:100%;height:100%;display:block}</style></head><body data-print-pages="${pages.length}">${body}</body></html>`);
  d.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 300);
}

/** Volby prvního listu dílu bez výkresu: zapamatované volby posledního výkresu (i pro tlačítko Nový výkres v aplikaci). */
export const firstSheetOptions = (): DrawingOptions => loadOpts();

function loadOpts(): DrawingOptions {
  try {
    const raw = localStorage.getItem(OPTS_KEY);
    const v2 = raw ? null : localStorage.getItem(OPTS_KEY_V2);
    const old = raw || v2 ? null : localStorage.getItem(OPTS_KEY_V1);
    if (raw || v2 || old) {
      const o0 = portableOptions(JSON.parse((raw ?? v2 ?? old)!) as Partial<DrawingOptions>);
      const o = raw ? o0 : withoutSheetFit(o0);
      // v1 ukládala i dřívější výchozí „skryté hrany zapnuté“ – nový výkres je má vypnuté
      if (old) delete o.hidden;
      // řez, otočení a další modely patří ke konkrétnímu modelu – nový výkres začíná bez nich
      return { ...defaultDrawingOptions, ...o, views: { ...defaultDrawingOptions.views, ...(o.views ?? {}) }, section: null, rotation: 0, models: [], dimensions: NEW_DRAWING_OPTIONS.dimensions, smartGen: undefined, smartOff: undefined, genEdit: undefined , ...sheetPrefs().options };
    }
  } catch (bug0) {
    noteBug(bug0, "drawing-workspace.loadOpts");
    /* nedostupné úložiště */
  }
  return newSheetOptions(); // předvolby z Nastavení → Výkres (formát, promítání) mají přednost i před naposledy použitými
}

/** list ukázky z hotových pohledů, dokud se její model nezměnil; jinak ho spočítá jádro */
const drawSheet = async (d: CadDoc, m: DrawingMeta, o: Partial<DrawingOptions>) => (await readySheet(d, m, o)) ?? cad.drawing(d, m, o);

export function DrawingWorkspace({ doc, massKg, failed, open, materialLabel, onClose, onShare, onMaterialChange, bom: bom0, bbox, onPropsChange, onTitleTemplates, drawings, onDrawingsChange, onDrawingsCommit, balloons: balloons0, bomLevel, bomAt, docKey, onExported, onRecomputeAll, onRefindMarks, staleCopies, partDrawings, onRunText, onModelEdit, camera3d, onShowInModel, find, onFound }: Props) {
  /** revize modelu, ze které se list počítá (patička razítka, odznak vydání – cad/doc-outputs.ts) */
  const bar = useBar();
  const mid = useMemo(() => (doc.kind !== "draft" ? modelId(doc) : null), [doc]);
  const [opts, setOpts] = useState<DrawingOptions>(NEW_DRAWING_OPTIONS);
  /** V26-11: kusovník a pozice na úrovni zvolené listem; `bothLevels` = doplňky pro výpočet všech listů (každý má svou volbu) */
  const bothLevels = useMemo(() => ({ bom: bom0, balloons: balloons0, ...(bomAt ? { level: bomLevel ?? ("parts" as const), atLevel: bomAt } : {}) }), [bom0, balloons0, bomAt, bomLevel]);
  const { bom, balloons } = useMemo(() => levelExtras(bothLevels, { bomLevel: opts.bomLevel }), [bothLevels, opts.bomLevel]);
  /** nový list velké sestavy: kusovník a pozice po podsestavách, když by se díly na list čitelně nevešly (vlna 27, w27velky/bom-auto.ts) */
  const largeBom = (o: DrawingOptions): DrawingOptions => {
    const level = bomAuto(doc, o, bothLevels).level;
    return level ? { ...o, bomLevel: level } : o;
  };
  /** `isNew` = nový list: autor a nepředepsané tolerance z Nastavení → Výkres (B55); uložený list má své */
  const freshMeta = (isNew = false): DrawingMeta => (isNew ? (x: DrawingMeta) => withGeneral(x as DrawingMeta & Record<string, unknown>, doc) : (x: DrawingMeta) => x)({
    name: doc.name,
    material: materialLabel,
    massKg,
    number: doc.props?.number ?? "",
    author: doc.props?.author || (isNew ? sheetPrefs().meta.author : "") || "",
    revision: doc.props?.revision ?? "",
    date: new Date().toLocaleDateString(cadLocale()),
    tolerance: (isNew ? sheetPrefs().meta.tolerance : "") ?? "", // výrobní požadavky se nedoplňují automaticky – jen zadané (v Nastavení nebo na listu)
  });
  const [meta, setMeta] = useState<DrawingMeta>(() => freshMeta(true));
  /** závity: kružnice válce / jádra se kótuje označením („M6 hl. 12“, „M18×1,5 dl. 18“) – modelované šroubovice se na výkrese nekreslí (ISO 6410) */
  const threads = useMemo(() => threadsOfDoc(doc), [doc.features]);
  /** pružiny (i v komponentách sestavy) se kreslí zjednodušeně podle ISO 2162-1 – volba „plným tvarem“ je jen u výkresu s pružinou */
  const hasSprings = useMemo(() => hasDrawnSprings(doc), [doc]);
  // kola a ozubení v dílu → přepínač „Tabulka ozubení“ (drawing-geartable.ts)
  const gearCount = useMemo(() => (doc.kind !== "assembly" ? gearTablesOf(doc).length : 0), [doc]);
  const hasGears = gearCount > 0;
  const [repeatTool, setRepeatTool] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  /** telefon (kolo 16, GUI16-02): panel listu jako spodní list – zavřený = list výkresu přes celou plochu */
  const [panelOpen, setPanelOpen] = useState(false);
  // panel Kontrola podle předlohy (R12): klik na řádek protokolu vybere kótu kontrolního výkresu (i po přepnutí listu)
  const [refOpen, setRefOpen] = useState(false);
  const refPick = useRef<string | null>(null);
  const [dwgVer, setDwgVer] = useState<DwgVersion>(() => {
    try {
      const v = localStorage.getItem("mn-cad-dwg-version") as DwgVersion | null;
      return v && DWG_VERSIONS.some((x) => x.id === v) ? v : "R2018";
    } catch (bug0) {
      noteBug(bug0, "drawing-workspace.DrawingWorkspace");
      return "R2018";
    }
  });
  const [res, setRes] = useState<DrawingResult | null>(null);
  // značky překryvů přes list (panel Pozice a překryvy – vlna 22, bod 17)
  const [showOv, setShowOv] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ms, setMs] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  /** panel „Co chybí“ (vlna 24, K1-6): zvýrazněná chybějící položka v pohledu (obdélník v mm listu) */
  const [dimFocus, setDimFocus] = useState<{ id: string; view: string; box: [Vec2, Vec2] } | null>(null);
  /** nástroj Kóta: přepínání kandidátů pod kurzorem (Tab / Alt + kolečko – vlna 24, B07a); `at` = místo listu, kde platí */
  const [cand, setCand] = useState<{ i: number; at: Vec2 } | null>(null);
  const cycleRef = useRef<(dir: number) => boolean>(() => false);
  const seq = useRef(0);
  // ---------- uživatelské kóty a poznámky (uložené v dokumentu) ----------
  // ---------- listy (každý list = DrawingDoc v doc.drawings) ----------
  // více výkresů dílu (cad/drawing-sets.ts): pracovní plocha ukazuje listy jednoho výkresu (`group` = jeho klíč)
  const all = useMemo(() => drawings ?? [], [drawings]);
  const [group, setGroup] = useState(() => {
    const a = all.find((s) => s.id === activeSheet.get()) ?? all.find((s) => s.id === sheetMemory.last(all.map((x) => x.id))) ?? all[0];
    return a ? drawingKey(a) : "";
  });
  const sets = useMemo(() => drawingSets({ drawings: all } as CadDoc), [all]);
  const sheets = useMemo(() => all.filter((s) => drawingKey(s) === group), [all, group]);
  /** listy aktivního výkresu → celý seznam doc.drawings (ostatní výkresy beze změny, pořadí výkresů zachováno) */
  const withGroup = (next: DrawingDoc[], base: DrawingDoc[] = all, key = group): DrawingDoc[] => {
    const tagged = next.map((x) => inDrawing(x, key));
    const out: DrawingDoc[] = [];
    let placed = false;
    for (const x of base) {
      if (drawingKey(x) !== key) out.push(x);
      else if (!placed) {
        out.push(...tagged);
        placed = true;
      }
    }
    if (!placed) out.push(...tagged);
    return out;
  };
  /** zápis listů aktivního výkresu do dokumentu – do dokumentu, ve kterém změna vznikla (`dirtyKey`), jako krok Zpět */
  /** R15: list bez razítka přepočtu (nový list) je spočítaný z nynějšího modelu */
  const fin = (l: DrawingDoc[]) => {
    if (mid && res && saved && fresh.current) noteViews(saved.id, mid.sig, res.views); // MG27-17: rozměry pohledů do razítka přepočtu
    return mid ? stampBasis(doc, l, mid) : l;
  };
  const emit = (next: DrawingDoc[], record = true) => {
    const out = fin(withGroup(next));
    wrote.current = JSON.stringify(out);
    const key = dirtyKey.current ?? docKeyRef.current;
    dirtyKey.current = null;
    onDrawingsChange?.(out, { ...(key ? { key } : {}), record });
    return out;
  };
  // aktivní list sdílí výkres s textovými příkazy („výkres list 2“ → výkres se otevře / přepne na list 2)
  const [sheetIdx, setSheetIdxRaw] = useState(() => {
    const at = sheets.findIndex((s) => s.id === activeSheet.get());
    return Math.max(0, at >= 0 ? at : sheets.findIndex((s) => s.id === sheetMemory.last(sheets.map((x) => x.id))));
  });
  const setSheetIdx = (i: number, id = sheets[i]?.id) => {
    setSheetIdxRaw(i);
    activeSheet.set(id ?? null, false);
  };
  const saved = sheets[sheetIdx];
  /** kusovník nad razítkem (sestava) – volba listu (výchozí zobrazit) */
  const showBom = opts.bomTable ?? !!bom?.length;
  const [sheetName, setSheetName] = useState(saved?.name ?? tr("List 1"));
  const [ann, setAnn] = useState<DrawingAnnotation[]>(() => saved?.annotations ?? []);
  const [annTool, setAnnTool] = useState<AnnTool | null>(null);
  const [dimKind, setDimKind] = useState<DimKind>("auto");
  const [annPts, setAnnPts] = useState<Vec2[]>([]);
  const [hover, setHover] = useState<Vec2 | null>(null);
  const [prompt, setPrompt] = useState<null | { id: string; kind: AnnTool; x: number; y: number; done: (v: Record<string, string>) => void }>(null);
  // ---------- nástroj Kóta: výběr geometrie (bod / hrana / kružnice), kurzor a pole u kurzoru po vložení ----------
  const [circKind, setCircKind] = useState<CircKind>("auto");
  /** vybraná geometrie rozpracované kóty; `inv` = kružnice vybraná se Shiftem (průměr ↔ poloměr) */
  const [dimSel, setDimSel] = useState<(DimSel & { inv?: boolean })[]>([]);
  // B07c (kolo 4): zvolená varianta kóty dvou hran (úhel / vzdálenost / hloubka / délka hrany) – platí pro tentýž výběr
  const [dimVar, setDimVar] = useState<{ sel: string; v: DimVariantKey } | null>(null);
  /** ztracená kóta (⚠ geometrie v pohledu není), které uživatel vybírá novou geometrii – další kóta nástroje ji nahradí (kolo 4/6) */
  const [repickDim, setRepickDim] = useState<string | null>(null);
  /** kurzor nad listem: poloha v mm listu, v px náhledu a stav klávesy Shift */
  const [cursor, setCursor] = useState<{ q: Vec2; x: number; y: number; shift: boolean } | null>(null);
  /** pole u kurzoru po vložení kóty (tolerance / přípona, odsazení); `orig` = kóta tak, jak byla vložena (Esc ji vrátí) */
  const [dimBox, setDimBox] = useState<null | { id: string; x: number; y: number; suffix: string; offset: string; orig: DimAnn }>(null);
  /** přejmenování listu přímo na záložce (ref = platný stav i pro ztrátu fokusu, která přijde až po Enter / Esc) */
  const [rename, setRename] = useState<null | { i: number; v: string }>(null);
  const renameRef = useRef<null | { i: number; v: string }>(null);
  const editRename = (r: null | { i: number; v: string }) => {
    renameRef.current = r;
    setRename(r);
  };
  /** vlna 27 (VM27-08): co na listu změnila změna modelu, dokud to člověk nevezme na vědomí */
  const [chg, setChg] = useState<DrawingDoc["changes"]>(undefined);
  const dirty = useRef(false);
  // rozepsaná změna listu (vlna 22, 22f): dokument, ve kterém vznikla, a registrace v bariéře (flush-barrier.ts) – přepnutí
  // záložky, otevření jiného dokumentu, uložení, export, sdílení i window.mcad ji nejdřív zapíšou
  const docKeyRef = useRef(docKey);
  docKeyRef.current = docKey;
  const dirtyKey = useRef<string | null>(null);
  const barrierOff = useRef<(() => void) | null>(null);
  /** GUI16-07: relace textového pole razítka (první zápis = krok, další zápisy téže úpravy ho jen upraví) */
  const fieldSess = useRef(new FieldSession()).current;
  /** GUI16-07: vlastnosti dokumentu (číslo, autor, revize) se zapíšou při opuštění pole do kroku téže úpravy */
  const propsPending = useRef(false);
  const unregister = () => {
    barrierOff.current?.();
    barrierOff.current = null;
  };

  // načtení listu (při otevření a při přepnutí listu; po změně listu zvenku – textové příkazy „výkres …“, „kótovat“)
  const wrote = useRef(JSON.stringify(drawings ?? null));
  const drawingsRef = useRef(drawings);
  drawingsRef.current = drawings;
  /** dokument výkres neměl, tohle je jeho první list (MO28-96) */
  const firstOfDoc = useRef(false);
  /** volby listu, jak se načetl – rozdíl proti nim je to, co v okně zvolil člověk (remember.ts) */
  const loadedOpts = useRef<DrawingOptions | null>(null);
  const loadSheet = () => {
    const sv = sheets[sheetIdx];
    dirty.current = false;
    setChg(sv?.changes);
    if (sv?.options) {
      const o: DrawingOptions = { ...defaultDrawingOptions, ...(sv.options as Partial<DrawingOptions>), views: { ...defaultDrawingOptions.views, ...((sv.options as Partial<DrawingOptions>).views ?? {}) } };
      loadedOpts.current = o;
      setOpts(o);
    } else {
      const o = largeBom(loadOpts());
      loadedOpts.current = o;
      setOpts(o);
      firstOfDoc.current = !all.length;
      // dokument bez výkresu: první list se uloží hned – výkres existuje, jakmile je otevřený (Otevřít výkres ▼, další
      // Nový výkres = „Výkres 2“), i když se na něm nic nezmění (sestava bez Chytrých kót); bez kroku historie (Zpět by ho
      // jen smazal a výkres by ho hned založil znovu)
      if (!all.length && onDrawingsChange) emit([{ ...sheetDoc(), options: o as unknown as Record<string, unknown> }], false);
    }
    unregister();
    dirtyKey.current = null;
    // údaje razítka listu od výchozích – pole předchozího listu (logo, šablona, zákazník …) se do jiného listu nepřenesou
    if (sv?.meta) setMeta(() => ({ ...freshMeta(), ...(sv.meta as Partial<DrawingMeta>), material: materialLabel, massKg }));
    setAnn(sv?.annotations ?? []);
    setSheetName(sv?.name ?? tr("List {0}", sheetIdx + 1));
    setAnnTool(null);
    setAnnPts([]);
    setDimSel([]);
    setDimBox(null);
  };
  /** další spočítaný list se zobrazí celý (ne v posunu a zvětšení předchozího) */
  const refit = useRef(false);
  const loadRef = useRef(loadSheet);
  loadRef.current = loadSheet;
  useEffect(() => loadRef.current(), [sheetIdx, group]);
  useEffect(() => {
    const now = JSON.stringify(drawings ?? null);
    if (now === wrote.current) return;
    wrote.current = now;
    // list jiného výkresu (výkres nový / výkres výkresy 2) nebo smazaný výkres → přepnout výkres
    const act = all.find((x) => x.id === activeSheet.get());
    const key = act ? drawingKey(act) : sets.some((x) => x.key === group) ? group : (sets[0]?.key ?? "");
    if (key !== group) {
      dirty.current = false;
      setGroup(key);
      setSheetIdxRaw(Math.max(0, all.filter((x) => drawingKey(x) === key).findIndex((x) => x.id === act?.id)));
      return;
    }
    // list zvolený textovým příkazem (výkres list N / nový list) nebo smazaný list → přepnout (načte efekt listu)
    const want = sheets.findIndex((x) => x.id === activeSheet.get());
    const i = want >= 0 ? want : Math.min(sheetIdx, Math.max(0, sheets.length - 1));
    if (i !== sheetIdx) {
      dirty.current = false;
      setSheetIdxRaw(i);
      return;
    }
    // vlna 27 (MG27-06): příkaz (`výkres auto`) změnil formát, měřítko nebo pohledy → nový list se přizpůsobí oknu
    const o = (sheets[sheetIdx]?.options ?? {}) as Partial<DrawingOptions>;
    const look = (x: Partial<DrawingOptions>) => JSON.stringify([x.sheet, x.scale, x.orientation, x.views, x.section, x.bomLevel, x.bomPlace]);
    if (saved && look({ ...opts, ...o }) !== look(opts)) refit.current = true;
    loadRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawings]);
  // přepnutí listu textovým příkazem bez změny dokumentu (výkres list 2): přepnout, jakmile list v dokumentu je
  const [wantSheet, setWantSheet] = useState<string | null>(null);
  useEffect(() => activeSheet.subscribe(setWantSheet), []);
  useEffect(() => {
    if (!wantSheet) return;
    const i = sheets.findIndex((x) => x.id === wantSheet);
    if (i < 0) {
      // list jiného výkresu (Otevřít výkres ▼, výkres výkresy 2): přepnout výkres, jakmile list v dokumentu je
      const o = all.find((x) => x.id === wantSheet);
      if (o) {
        setWantSheet(null);
        switchDrawing(drawingKey(o), o.id);
      }
      return;
    }
    setWantSheet(null);
    if (i !== sheetIdx) switchSheet(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantSheet, sheets]);
  // rozpracovaný výběr kóty patří jen nástroji Kóta
  useEffect(() => {
    if (annTool === "dim") return;
    setDimSel([]);
    setCursor(null);
    setRepickDim(null); // nový výběr ztracené kóty končí s nástrojem Kóta (Esc, jiný nástroj)
  }, [annTool]);
  // pole u kurzoru patří existující kótě (po smazání kóty v seznamu zmizí)
  useEffect(() => {
    if (dimBox && !ann.some((a) => a.id === dimBox.id)) setDimBox(null);
  }, [ann, dimBox]);
  /** aktuální stav listu jako DrawingDoc */
  const sheetDoc = (): DrawingDoc => {
    const { bom: _b, massKg: _m, material: _mat, components: _c, sheetIndex: _si, sheetCount: _sc, ...metaRest } = meta;
    void _b;
    void _m;
    void _mat;
    void _c;
    void _si;
    void _sc;
    return inDrawing({ ...(chg?.length ? { changes: chg } : {}), id: saved?.id ?? uid(), name: sheetName, options: { ...opts, section: opts.section } as unknown as Record<string, unknown>, meta: metaRest as unknown as Record<string, unknown>, annotations: ann, ...(saved?.issued ? { issued: saved.issued } : {}), ...(saved?.withdrawn ? { withdrawn: saved.withdrawn } : {}), ...(saved?.basis ? { basis: saved.basis } : {}) }, group);
  };
  /** vydání aktivního listu (`výkres vydat`): písmeno revize + revize modelu + datum, krok historie */
  const issueNow = (rev?: string) => {
    // stejné písmeno revize po změně modelu jádro odmítne (R4O1-7) – hláška místo tichého vydání
    let r: ReturnType<typeof issueSheet>;
    try {
      r = issueSheet(doc, stampOrigin(saved, sheetDoc(), "user"), rev ? { rev } : {});
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
      reportGuiAction({ action: "drawing", phase: "vydat" });
      return;
    }
    const next = sheets.length ? [...sheets] : [];
    next[sheetIdx] = r.sheet;
    const m = r.sheet.meta as Partial<DrawingMeta>;
    setMeta((x) => ({ ...x, revisions: m.revisions, revision: m.revision }));
    dirty.current = false;
    const out = fin(withGroup(next));
    wrote.current = JSON.stringify(out);
    (onDrawingsCommit ?? onDrawingsChange)?.(out);
    flash(r.unchanged ? tr("List už je vydán jako rev. {0} z modelu {1}", r.rev, r.id.rev) : tr("List vydán jako rev. {0} z modelu {1}", r.rev, r.id.rev));
  };
  const withdrawNow = () => {
    const next = sheets.length ? [...sheets] : [];
    next[sheetIdx] = withdrawIssue(stampOrigin(saved, sheetDoc(), "user"));
    dirty.current = false;
    const out = fin(withGroup(next));
    wrote.current = JSON.stringify(out);
    (onDrawingsCommit ?? onDrawingsChange)?.(out);
    flash(tr("Vydání listu zrušeno – list je rozpracovaný"));
  };
  const persistNow = () => {
    if (!onDrawingsChange) return;
    const next = sheets.length ? [...sheets] : [];
    // co člověk v GUI zapsal nebo změnil, nese razítko původu „user“ (vlna 23, R6 – pravidla textu pro agenty ho neomezují);
    // text, který GUI jen přepočítalo / uložilo beze změny, si původ nechá (agent ho tím „člověkem“ neudělá)
    next[sheetIdx] = stampOrigin(saved, sheetDoc(), "user");
    // krok Zpět jen za změnu uživatele; uložení nezměněného listu a samotné sloučení Chytrých kót po výpočtu listu (odvozená
    // data, ne úprava) se zapíšou bez kroku – jinak by Ctrl+Z hned po „+ Výkres“ vrátil jen sloučení kót, ne nový výkres
    const record = fieldSess.record(dirty.current && !autoOnly.current);
    dirty.current = false;
    autoOnly.current = false;
    unregister();
    return emit(next, record);
  };
  const persistRef = useRef(persistNow);
  persistRef.current = persistNow;
  /** zavření výkresu: rozpracované změny (formát, razítko, kóty) se uloží hned – i když ještě běží odložené uložení nebo přepočet */
  const close = useCallback(() => {
    // uložení se musí do dokumentu propsat dřív, než aplikace záložku výkresu zavře – zavření bere stav dokumentu
    // z posledního vykreslení a čekající změnu by přepsalo (ztratil by se např. formát změněný těsně před Esc)
    if (dirty.current) flushSync(() => persistRef.current());
    onClose();
  }, [onClose]);
  useEffect(() => () => {
    if (dirty.current) persistRef.current();
  }, []);
  // uložení do dokumentu (po změně kót, voleb nebo razítka)
  useEffect(() => {
    if (!dirty.current || !onDrawingsChange) return;
    let t: ReturnType<typeof setTimeout>;
    const save = (left: number) => {
      if (!dirty.current) return;
      // výkres se právě změnil zvenku a list ho ještě nenačetl: uložení starého stavu by změnu přepsalo → chvíli počkat
      // (po načtení je dirty = false a není co ukládat)
      if (left > 0 && JSON.stringify(drawingsRef.current ?? null) !== wrote.current) t = setTimeout(() => save(left - 1), 60);
      else persistRef.current();
    };
    t = setTimeout(() => save(10), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ann, opts, meta, sheetName, chg]);
  /** rozepsaná změna je jen odvozená (sloučení Chytrých kót po výpočtu listu) – žádná úprava uživatele */
  const autoOnly = useRef(false);
  const markDirty = (auto = false) => {
    if (!auto) autoOnly.current = false;
    else if (!dirty.current) autoOnly.current = true;
    dirty.current = true;
    dirtyKey.current ??= docKeyRef.current ?? null;
    // bariéra: rozepsaný list se zapíše dřív, než se přepne záložka / uloží / exportuje (zápis do `dirtyKey`, nikdy jinam)
    barrierOff.current ??= registerFlush(
      () => {
        barrierOff.current = null;
        if (dirty.current) persistRef.current(); // bariéra sama běží ve flushSync
        fieldSess.cut(); // GUI16-07: po Zpět / přepnutí je další změna téhož pole nový krok
      },
      dirtyKey.current,
      "drawing",
    );
  };
  /** V26-11: úroveň kusovníku a pozic platí pro všechny listy výkresu (i list „Kusovník“); ruční úpravy pozic zaniknou */
  const setLevel = (l: BomLevel) => {
    const cur = sheets.length ? [...sheets] : [];
    cur[sheetIdx] = stampOrigin(saved, sheetDoc(), "user");
    const r = switchSheets(cur, cur.map((_, i) => i), l, bomLevel);
    setOpts(switchLevel(opts, l, bomLevel).options);
    if (onDrawingsChange) {
      dirty.current = false;
      autoOnly.current = false;
      unregister();
      emit(r.list, true);
    }
    if (r.dropped) flash(tr("Ruční posuny, zámky a přiřazení pozic zrušeny ({0}) – čísla teď patří jiným položkám", r.dropped));
  };
  const addSheet = () => {
    if (!onDrawingsChange) return;
    const cur = sheets.length ? [...sheets] : [];
    cur[sheetIdx] = stampOrigin(saved, sheetDoc(), "user");
    const n = cur.length + 1;
    cur.push({ id: uid(), name: tr("List {0}", n), options: largeBom(newSheetOptions()) as unknown as Record<string, unknown>, meta: { ...inheritTitle(meta), name: meta.name, number: meta.number, author: meta.author || sheetPrefs().meta.author || "", revision: meta.revision, date: meta.date, tolerance: meta.tolerance || sheetPrefs().meta.tolerance || "", roughness: meta.roughness || sheetPrefs().meta.roughness, edges: meta.edges || sheetPrefs().meta.edges } as Record<string, unknown>, annotations: [] });
    dirty.current = false;
    emit(cur);
    setSheetIdx(n - 1, cur[n - 1].id);
  };
  /** přepnutí výkresu dílu (rozpracovaný list se nejdřív uloží) */
  const switchDrawing = (key: string, sheetId?: string) => {
    if (key === group && !sheetId) return;
    const base = dirty.current ? persistNow() ?? all : all;
    const list = base.filter((x) => drawingKey(x) === key);
    const i = Math.max(0, sheetId ? list.findIndex((x) => x.id === sheetId) : 0);
    dirty.current = false;
    setGroup(key);
    setSheetIdxRaw(i);
    activeSheet.set(list[i]?.id ?? null, false);
  };
  /** další výkres dílu („Výkres 2“…) s jedním listem – jako tlačítko Nový výkres na kartě Výkres */
  const addDrawing = () => {
    if (!onDrawingsChange) return;
    // rozpracovaný list se uloží zvlášť (persistNow: úprava uživatele = vlastní krok Zpět, nezměněný list a samotné sloučení
    // Chytrých kót bez kroku); založení výkresu je další, samostatný krok – Ctrl+Z hned potom vrátí jen nový výkres
    const base = persistNow() ?? all;
    const name = nextDrawingName({ drawings: base } as CadDoc);
    const first: DrawingDoc = inDrawing({ id: uid(), name: tr("List {0}", 1), options: largeBom(newSheetOptions()) as unknown as Record<string, unknown>, meta: { ...inheritTitle(meta), name: meta.name, number: meta.number, author: meta.author || sheetPrefs().meta.author || "", revision: meta.revision, date: meta.date, tolerance: meta.tolerance || sheetPrefs().meta.tolerance || "", roughness: meta.roughness || sheetPrefs().meta.roughness, edges: meta.edges || sheetPrefs().meta.edges } as Record<string, unknown>, annotations: [] }, name);
    const out = fin([...base, first]);
    dirty.current = false;
    wrote.current = JSON.stringify(out);
    (onDrawingsCommit ?? onDrawingsChange)(out);
    setGroup(name);
    setSheetIdxRaw(0);
    activeSheet.set(first.id, false);
    flash(tr("Nový výkres „{0}“", name));
  };
  const removeSheet = (i: number) => {
    if (!onDrawingsChange || sheets.length <= 1) return;
    const cur = sheets.filter((_, k) => k !== i);
    dirty.current = false;
    emit(cur);
    const k = Math.max(0, Math.min(i, cur.length - 1));
    setSheetIdx(k, cur[k]?.id);
  };
  const switchSheet = (i: number) => {
    if (i === sheetIdx) return;
    if (dirty.current) persistNow();
    setSheetIdx(i);
  };
  /** konec přejmenování listu na záložce: Enter / opuštění pole potvrdí (prázdný název se nepřijme), Esc zruší */
  const commitRename = (apply: boolean) => {
    const r = renameRef.current;
    if (!r) return; // už ukončeno (Enter / Esc následované ztrátou fokusu při zániku pole)
    editRename(null);
    const n = r.v.trim();
    if (!apply || !n) return;
    if (r.i === sheetIdx) {
      if (n === sheetName) return;
      setSheetName(n);
      markDirty();
    } else {
      emit(sheets.map((x, k) => (k === r.i ? { ...x, name: n } : x)));
    }
  };
  useEffect(() => {
    if (!dirty.current || autoOnly.current || !loadedOpts.current) return; // list načtený nebo přizpůsobený programem není volba člověka
    try {
      const r = rememberOptions(loadOpts(), loadedOpts.current, opts);
      if (r) localStorage.setItem(OPTS_KEY, JSON.stringify(portableOptions(r)));
    } catch (bug0) {
      noteBug(bug0, "drawing-workspace.DrawingWorkspace.2");
      /* nedostupné úložiště */
    }
  }, [opts]);
  useEffect(() => setMeta((m) => ({ ...m, material: materialLabel, massKg })), [materialLabel, massKg]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((t) => (t === m ? null : t)), 2800);
    reportDrawingMessage(m);
  };

  // přepočet výkresu (s krátkou prodlevou při psaní)
  /** výpočet listu z aktuálních polí (náhled i okamžitý export – B37/B128/B130: export nesmí vzít starší náhled) */
  // vlna 26: „?“ v prázdných buňkách razítka listu z `výkres auto` (V26-06) a legenda kót k potvrzení (R23) stejně jako v listu z příkazu
  const sheetId = sheets[sheetIdx]?.id ?? "";
  const legend = dimLegendLines(doc, sheetId);
  const [again, setAgain] = useState(0); // promítnout znovu po Zrušit (vlna 27)
  // vlastní razítko podle tarifu (vlna 28): po změně oprávnění se list překreslí
  useEffect(() => {
    let was = titleRight();
    return onBilling(() => {
      const now = titleRight();
      if (now !== was) setAgain((n) => n + 1);
      was = now;
    });
  }, []);
  const sheetMetaNow = () => ({ ...meta, ...(asksTitle({ options: opts as unknown as Record<string, unknown> }) ? { ask: true as const } : {}), ...(legend.length ? { dimLegend: legend } : {}), threads, bom: showBom ? bom : undefined, components: balloons, sheetIndex: sheetIdx + 1, sheetCount: Math.max(1, sheets.length), ...(mid ? { modelRev: mid.rev } : {}) });
  const computeSheet = (o: DrawingOptions = opts) => drawSheet(doc, sheetMetaNow(), o);
  /** číslo výpočtu, ze kterého je `res` */
  const resSeq = useRef(0);
  /** náhled odpovídá aktuálním polím (false = přepočet ještě běží nebo čeká na prodlevu) */
  const fresh = useRef(false);
  useEffect(() => {
    const id = ++seq.current;
    fresh.current = false;
    setBusy(true);
    const t = setTimeout(async () => {
      const t0 = performance.now();
      try {
        // vlna 27: první list velké sestavy hned s nárysem a půdorysem, další pohledy a 3D náhled se doplní
        // hotové pohledy ukázky dají celý list rovnou (UK27-08)
        const ready = res ? null : await readySheet(doc, sheetMetaNow(), opts);
        if (id !== seq.current) return;
        if (!res && !ready && (bom0 ?? []).reduce((n, b) => n + b.qty, 0) >= BIG_SOLIDS) {
          const d0 = await computeSheet({ ...opts, views: { front: true, top: opts.views.top, left: false, right: false, back: false, bottom: false, iso: false } });
          if (id !== seq.current) return;
          setRes(d0);
        }
        const d = ready ?? (await computeSheet());
        if (id !== seq.current) return;
        fresh.current = true;
        resSeq.current = id;
        setRes(d);
        setError(null);
        setMs(Math.round(performance.now() - t0));
      } catch (e) {
        if (id === seq.current) (setError((e as Error).message), reportGuiError("drawing.compute", e));
      } finally {
        if (id === seq.current) setBusy(false);
      }
    }, 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, mid, meta, threads, opts, bom, showBom, balloons, sheetIdx, sheets.length, again]);

  const set = <K extends keyof DrawingOptions>(k: K, v: DrawingOptions[K]) => {
    markDirty();
    // řez A–A zapnutý po průřezu / detailu A: ten dostane další volné písmeno
    const letter = k === "section" && v && !opts.section ? yieldSectionLetter(opts, ann) : null;
    if (letter) setAnn(letter.anns);
    setOpts((o) => ({ ...o, ...(letter?.patch ?? {}), ...(k === "section" && !v ? { sectionIn: undefined } : {}), [k]: v })); // vypnutý řez nezůstane potají na místě pohledu
    if (letter) flash(tr("Písmeno A má řez A–A – dosavadní A na listu je teď {0}.", letter.to));
  };
  // zaškrtnutí pohledu je změna listu jako formát (dřív bez markDirty – u listu bez Chytrých kót se neuložilo vůbec; 22f)
  const setView = (k: ViewKey | "iso", v: boolean) => {
    markDirty();
    setOpts((o) => ({ ...o, views: { ...o.views, [k]: v } }));
  };
  const setM = (patch: Partial<DrawingMeta>) => {
    markDirty();
    setMeta((m) => ({ ...m, ...patch }));
  };
  // GUI16-07: vlastnosti dokumentu se nezapisují samostatným (prázdným) krokem – až při opuštění pole do kroku téže úpravy
  const persistProps = () => {
    propsPending.current = true;
  };
  const endField = () => {
    if (!fieldSess.active) return;
    if (dirty.current) persistNow();
    const stepped = fieldSess.end();
    if (propsPending.current) {
      propsPending.current = false;
      onPropsChange?.({ number: meta.number, author: meta.author, revision: meta.revision }, { record: !stepped });
    }
  };

  const centerOf = (plane: PlaneName) => {
    const k = plane === "YZ" ? 0 : plane === "XZ" ? 1 : 2;
    if (!bbox) {
      // sestava: rozsah z pohledů listu (osa pohledu rovnoběžná s normálou roviny)
      for (const v of res?.views ?? []) {
        if (!v.cam || v.brk?.length) continue;
        const [x, y] = [v.cam.x[k], upOf(v.cam)[k]];
        if (Math.abs(x) > 0.999) return Math.round(x * (v.x0 + v.w / 2) * 100) / 100;
        if (Math.abs(y) > 0.999) return Math.round(-y * (v.y0 + v.h / 2) * 100) / 100;
      }
      return 0;
    }
    return Math.round(((bbox[0][k] + bbox[1][k]) / 2) * 100) / 100;
  };

  // Chytré kóty: vygenerované poznámky (auto) se po výpočtu sloučí s vlastními (cad/drawing-agent.ts)
  const smart = (res as (DrawingResult & { smart?: SmartDims }) | null)?.smart;
  /** rozvržení, pro které jsou značky srovnané (list, podpis voleb) */
  const laid = useRef<{ id: string; sig: string } | null>(null);
  /** MO28-96: nový list – po prvním výpočtu řez dutého dílu nebo sestavy se schovaným dílem (`before` = list bez řezu) */
  const autoCut = useRef<{ id: string; before?: DrawingResult } | null>(null);
  useEffect(() => {
    if (!res) return;
    // výsledek dopočítaný ve chvíli, kdy se list mezitím změnil zvenku (textový příkaz „výkres auto“): nový výpočet už běží.
    // Sloučení starého výsledku by právě načtené poznámky přepsalo předchozími (zmizely návrhy „Ra 1,6?“ i tlačítko Potvrdit návrhy)
    if (resSeq.current !== seq.current) return;
    if (takeFreshSheet(sheetId) || (firstOfDoc.current && sheetIdx === 0)) autoCut.current = { id: sheetId };
    firstOfDoc.current = false;
    const cut = autoCut.current;
    autoCut.current = null;
    if (cut?.id === sheetId) {
      const pick = cut.before ? settleSection(cut.before, res, opts) : firstSection(res, opts, doc.kind === "assembly");
      if (pick) {
        if (!cut.before) autoCut.current = { id: sheetId, before: res };
        markDirty(true);
        setOpts((cur) => ({ ...cur, ...pick }));
        if (!cut.before) flash(doc.kind === "assembly" ? tr("Řez A–A přidán, aby byly vidět díly uvnitř sestavy. Vypnete ho v panelu Řez.") : pick.cuts ? tr("Průřez A–A listem přidán. Smažete ho v sekci Pomocné pohledy a řezy.") : tr("Řez A–A přidán, aby byla vidět dutina dílu. Vypnete ho v panelu Řez."));
        return;
      }
    }
    // vlna 27 (kolo 2): nový pohled, jiný formát nebo měřítko – pohledy a značky, které by ležely přes sebe, na volná místa.
    // Otevření listu ani změna modelu nic nepřesouvá.
    const sig = layoutSig(opts);
    const relaid = laid.current?.id === sheetId && laid.current.sig !== sig;
    laid.current = { id: sheetId, sig };
    if (relaid) {
      const o = arrangeViews(res, opts);
      if (o) {
        markDirty(true);
        laid.current.sig = ""; // po novém výpočtu ještě značky
        setOpts((cur) => ({ ...cur, ...o }));
        flash(tr("Pohledy by ležely přes sebe – postaveny na volné místo. Tažením je posunete jinam."));
        return;
      }
    }
    const settle = (list: DrawingAnnotation[], op: DrawingOptions) => {
      if (!relaid) return list;
      const r = arrangeAnns(res, list, op);
      return r.moved.length ? r.anns : list;
    };
    if (opts.dimensions === "smart" && smart) {
      const m = mergeSmart(ann, opts, smart, false, res.views);
      if (m) m.annotations = settle(m.annotations, { ...opts, smartGen: m.gen });
      if (!m) {
        const l = settle(ann, opts);
        if (l !== ann) (setAnn(l), markDirty(true));
        return;
      }
      if (saved && sheetOutdated(doc, saved)) setChg((c) => addChanges(c, diffAnns(res.views, ann, m.annotations)));
      setAnn(m.annotations);
      setOpts((o) => ({ ...o, smartGen: m.gen }));
      markDirty(true);
    } else if (opts.dimensions !== "smart" && ann.some((a) => a.auto)) {
      setAnn((l) => l.filter((a) => !a.auto));
      setOpts((o) => ({ ...o, smartGen: undefined, smartOff: undefined }));
      markDirty(true);
    } else {
      const l = settle(ann, opts);
      if (l !== ann) (setAnn(l), markDirty(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res]);
  const regenSmart = () => {
    if (!smart) return;
    const m = mergeSmart(ann, opts, smart, true, res?.views)!;
    setAnn(m.annotations);
    setOpts((o) => ({ ...o, smartGen: m.gen, smartOff: [] }));
    markDirty();
    flash(tr("Chytré kóty přegenerovány: {0}{1}", smart.annotations.filter((a) => a.type !== "centerline").length, smart.report.skipped.length ? tr(" · vynecháno {0}", smart.report.skipped.length) : ""));
  };
  // výsledek včetně uživatelských kót a poznámek
  const out = useMemo(() => (res ? withAnnotations(res, ann) : null), [res, ann]);
  /** překryvy listu (kolo 16, GUI16-01): stejná kontrola jako `výkres stav` / konec bloku – ⚠ v panelu, stavovém řádku a u exportu */
  const ovNote = useMemo(() => (out ? overlapNote(overlapsOnce(out)) : null), [out]);
  /** tlačítko Uspořádat = `výkres uspořádat`: pohledy, kóty a značky přes sebe na volná místa */
  const arrangeAll = () => {
    if (!res) return;
    const o = arrangeViews(res, opts);
    if (o) {
      markDirty();
      if (laid.current) laid.current.sig = "";
      setOpts((cur) => ({ ...cur, ...o }));
      return flash(tr("Pohledy by ležely přes sebe – postaveny na volné místo. Tažením je posunete jinam."));
    }
    const r = arrangeAnns(res, ann, opts, true);
    const ch = closeChains(doc, res, r.anns, opts); // uzavřený řetězec: nadbytečná kóta do závorky
    if (r.moved.length || ch.made.length) (setAnn(ch.anns), markDirty());
    flash(!r.before ? tr("Na listu se nic nepřekrývá.") : r.after ? tr("Zbývá překryvů: {0}. Zvolte větší formát nebo menší měřítko.", r.after) : tr("Hotovo, na listu se nic nepřekrývá (přesunuto {0}).", r.moved.length));
  };
  /** stav kót a poznámek vůči aktuální geometrii (ztracená hrana / kružnice, pohled mimo list) */
  const annState = useMemo(() => (res ? annotationStatus(res, ann) : {}), [res, ann]);
  /** ruční kóty přichycené ke změněné geometrii (jiná hodnota, než uživatel zadal – vlna 22, bod 20): ⚠ s potvrzením kliknutím */
  const annMoved = useMemo(() => new Map(res ? userDimAttach(res.views, ann).filter((x) => x.state === "moved").map((x) => [x.ann.id, x] as const) : []), [res, ann]);
  const flagged = ann.filter((a) => (annState[a.id] ?? "ok") !== "ok" || annMoved.has(a.id)).length;
  /** kóty, jejichž hrana / kružnice v pohledu není – na obrazovce se zvýrazní oranžově (do exportu se zvýraznění nepromítá) */
  const lostGeom = useMemo(() => {
    const lost = ann.filter((a) => annState[a.id] === "lost");
    return res && lost.length ? annotationGeometry(res, lost) : null;
  }, [res, ann, annState]);
  // ---------- přepočet výkresu po změně modelu (vlna 24, R15 – cad/drawing-recompute.ts) ----------
  /** list spočítaný ze starší revize modelu (razítko přepočtu) – výrazný pruh „Přepočítat výkres“ a zešedlý list */
  const od = useMemo(() => (mid && saved ? sheetOutdated(doc, saved, mid) : null), [doc, mid, saved]);
  /** osiřelé kóty: geometrie po změně modelu zanikla – červeně a v seznamu s „Připojit jinam“ */
  const orphans = useMemo(() => (res ? orphanDims(res.views, ann) : []), [res, ann]);
  /** AU28-09: tlačítko „Připojit k …“ – totéž, co radí text příkazem `výkres kóta … místo aN` */
  const orphanOffer = (x: (typeof orphans)[number]) => {
    const r = res ? reattachTo(res.views.find((v) => v.key === x.ann.view), x.ann, attachRef(x), 1)[0] : undefined;
    if (!res || !r) return undefined;
    return {
      label: r.label,
      apply: () => {
        try {
          const nb = rebindDim(x.ann, { ...(makeManualDim(res, opts, r.dim).ann as DimAnn), id: x.ann.id });
          setAnn((l) => l.map((a) => (a.id === x.ann.id ? nb : a)));
          markDirty();
        } catch (e) {
          reportGuiError("drawing.reattach", e);
          flash(e instanceof Error ? e.message : String(e));
        }
      },
    };
  };
  const recomputeNow = (how: "user" | "auto" = "user") => {
    if (!res || !mid || !fresh.current || !onDrawingsChange) return;
    const r = recomputeSheet(sheetDoc(), res.views, mid, doc);
    setAnn(r.sheet.annotations);
    const changes = addChanges(chg, [...r.views, ...diffAnns(res.views, ann, r.sheet.annotations)]);
    setChg(changes);
    const next = sheets.length ? [...sheets] : [];
    next[sheetIdx] = stampOrigin(saved, { ...r.sheet, changes }, "user");
    dirty.current = false;
    autoOnly.current = false;
    unregister();
    emit(next, how === "user");
    // R15e: po přepočtu znovu kontrola úplnosti kót – panel „Co chybí“ se otevře (nový prvek bez kóty je hned vidět)
    setCheckOpen(true);
    flash(
      tr("Výkres přepočítán z modelu {0}: kóty s novou hodnotou {1}{2}", mid.rev, r.settled.length, r.orphans.length ? tr(" · osiřelé kóty {0} (červeně – připojte jinam nebo smažte)", r.orphans.length) : "") + (how === "auto" ? tr(" · automaticky (Nastavení → Výkres)") : ""),
    );
  };
  /** osiřelá / ztracená kóta: výběr nové geometrie nástrojem Kóta – další kóta ji nahradí (id, tolerance a text zůstanou) */
  const startRepick = (id: string, ref: string) => {
    if (repickDim === id) {
      setRepickDim(null);
      setAnnTool(null);
      return;
    }
    setRepickDim(id);
    setAnnTool("dim");
    setAnnPts([]);
    setDimSel([]);
    flash(tr("Vyberte novou geometrii kóty {0} v pohledu (hranu, kružnici nebo dva body) a umístěte ji · Esc zruší", ref));
  };
  // Nastavení → Výkres „Přepočítávat výkres automaticky“: zastaralý list se přepočítá sám, jakmile je spočítaný z nynějšího modelu
  const autoRc = loadSettings().autoRecompute === true;
  useEffect(() => {
    if (autoRc && od && res && !busy && fresh.current) recomputeNow("auto");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRc, od, res, busy]);
  /** umístění pohledů na listu (pro automatizované testy a agenty: přepočet mm modelu → list) */
  const viewsAttr = useMemo(() => (res ? JSON.stringify(res.views.map((v) => ({ key: v.key, px: v.px, py: v.py, s: v.s, x0: v.x0, y0: v.y0, w: v.w, h: v.h }))) : undefined), [res]);

  // ---------- export ----------
  const base = drawingBase(meta.name || doc.name, { drawings: all }, group); // u víc výkresů s názvem výkresu (soubory se nepřepíší)
  /** export všech listů výkresu (výchozí, má-li výkres víc listů) nebo jen aktivního listu; volba se pamatuje */
  const [allSheets, setAllSheets] = useState(() => {
    try {
      return localStorage.getItem("mn-cad-drawing-export-range") !== "active";
    } catch (bug0) {
      noteBug(bug0, "drawing-workspace.DrawingWorkspace.3");
      return true;
    }
  });
  const exportAll = allSheets && sheets.length > 1;
  /**
   * soubor výkresu (stejný výpočet jako window.mcad.exportDrawing – cad/drawing-export.ts); všechny listy = rozpracovaný list
   * se uloží a listy výkresu se spočítají v jádře (PDF vícestránkové, DXF / DWG / SVG ZIP s jedním souborem na list)
   */
  const fileOf = async (f: DrawingExportFormat) => {
    const revs = { ...(mid ? { modelRev: mid.rev } : {}), ...(meta.revision ? { rev: meta.revision } : {}) };
    // náhled ještě není přepočtený (změna hlavičky / zobrazení těsně před exportem) → list se spočítá z aktuálních polí
    const cur = fresh.current || f === "csv" ? out! : withAnnotations(await computeSheet(), ann);
    // výstupní brána (vlna 24, R19 / R21 – cad/drawing-outgate.ts): soubor přečtený zpět a porovnaný s listem; člověku jen
    // hláška u exportu (soubor se zapíše vždy, bez razítka „PRACOVNÍ“)
    const { gateOutput } = await import("@/cad/drawing-outgate");
    const fo = { base, title: meta.name, dwgVersion: dwgVer, bom, ...revs };
    // R22 (kolo 4, INT2-R22-ASM): list sestavy bez výkresů dílů / kusovníku / pozic, díl bez tabulky ozubení = otevřený bod
    // (export agenta tentýž list odmítne); všechny listy je nesou z renderSheet, aktivní list také (kolo 6, VER4-vp-R21 –
    // activeSheetWarnings); `guiSheetPoints` je záloha, když se list přepočítat nepodaří
    const r22 = f === "csv" ? [] : guiSheetPoints({ ...doc, drawings: all }, sheetDoc(), sheetName, cur, opts, { partDrawings });
    const list = !exportAll || f === "csv" ? [{ out: cur, name: sheetName, warnings: f === "csv" ? cur.warnings : await activeSheetWarnings(cur, r22) }] : (await allSheetsOut()).map((x) => ({ out: x.out, name: x.name, warnings: x.warnings, lost: x.lost }));
    const tol = tolNote() ? [tr("výkres nemá nepředepsané tolerance")] : [];
    // otevřené body dokumentu (kolo 4, R21): materiál jiné třídy, neověřená předloha (R12), prvky, které se nepostavily
    // (kolo 6, R4O1-17) – stav výstupu „pracovní“; značky svarů sestavy: pravidla dat + dotyk komponent spoje v jádře (vlna 24,
    // kolo 6 – R4O2-5, R4O2-6); zastaralé kopie dílů v sestavě (údaje z vložení) – jako textová cesta (int3)
    const docOpen = [...(await (await import("@/cad/drawing-openpoints")).docOpenPoints({ ...doc, drawings: all }, { extras: { ...(failed?.length ? { failed } : {}), ...(open?.length ? { open } : {}) } }, { clearance: (req) => cad.clearance(req), sheets: exportedIds() })), ...(staleCopies ?? []).map((c) => c.why)];
    // štítek původu (vlna 25, 4a.3): dokument se zakázkou nebo importem – razítko NATIVNÍ / S IMPORTEM / NEOVĚŘENO
    const origin = (await import("@/cad/engine/provenance-replay")).exportOriginFor(doc);
    const r = await gateOutput(list, f, (ss) => (!exportAll || f === "csv" ? drawingFile(ss[0].out, f, fo) : drawingFileSheets([...ss], f, fo)), { agent: false, extra: [...tol, ...docOpen], ...(bom?.length ? { bomRows: bom.length } : {}), ...(origin ? { origin } : {}) });
    lastGate.current = r.gate;
    return r.file;
  };
  /** výsledek výstupní brány posledního exportu (hláška u uložení souboru) */
  const lastGate = useRef<import("@/cad/drawing-outgate").OutGate | null>(null);
  /** kolo 16 (drwm, GUI16-01): překryv na listu i u uloženého souboru – ne tichý export */
  const ovExportNote = () => (ovNote ? ` · ⚠ ${ovNote}` : "");
  const gateNote = () => {
    const g = lastGate.current;
    if (!g) return "";
    const head = g.check.state === "ok" ? `✓ ${g.check.line}` : g.check.state === "mismatch" ? `✗ ${tr("soubor neodpovídá listu: {0}", g.check.errors.slice(0, 2).join("; "))}` : `ℹ ${g.check.line}`;
    const st = g.state.state === "hotovo" ? tr("HOTOVO pro výrobu") : tr("PRACOVNÍ – otevřené body {0}: {1}", g.state.open.length, g.state.open.slice(0, 2).join("; "));
    return ` · ${head} · ${st}`;
  };
  /** listy exportu (id) */
  const exportedIds = () => (exportAll ? sheets.map((x) => x.id) : [saved?.id ?? ""]).filter(Boolean);
  /** záznam exportu do dokumentu (revize modelu, čas) – vlna 22, bod 20 */
  const noteExport = (format: DrawingExportFormat, file: string) => {
    // rozepsané úpravy listu patří k souboru: zapsat před záznamem, jinak by soubor hned vypadal zastarale (R26)
    const list = persistNow() ?? all;
    const revStale = !!mid && (exportAll ? sheets : saved ? [saved] : []).some((x) => x.issued && !sameModel(x.issued, mid));
    onExported?.({ what: "drawing", format, file, sheets: exportedIds(), sheetSig: sheetsSig({ ...doc, drawings: list }, exportedIds()), ...(meta.revision ? { rev: meta.revision } : {}), ...(revStale ? { revStale } : {}) });
  };
  /** vydaný list ze starší revize modelu: soubor by nesl staré písmeno revize s jiným obsahem → upozornění u exportu */
  const staleNote = () => {
    if (!mid) return "";
    const st = (exportAll ? sheets : saved ? [saved] : []).filter((x) => x.issued && !sameModel(x.issued, mid));
    return st.length ? ` · ⚠ ${staleExportText(st[0].name, st[0].issued!, mid)}` : "";
  };
  /**
   * varování aktivního listu pro výstupní bránu (R21, kolo 6 – VER4-vp-R21): stejný výpočet listu jako export textem a export
   * všech listů (renderSheet – neúplné kóty, detail bez kóty, Ø na soustředných kružnicích, R16, R18 …), ne jen varování jádra
   */
  const activeSheetWarnings = async (cur: DrawingResult, fallback: string[] = []): Promise<string[]> => {
    try {
      const list = withGroup(sheets.map((x, k) => (k === sheetIdx ? sheetDoc() : x)));
      const i = list.findIndex((x) => x.id === sheetDoc().id);
      if (i < 0) return [...cur.warnings, ...fallback];
      return (await renderSheet({ ...doc, drawings: list }, i, (d, m, o) => drawSheet(d, m, o), { massKg, ...bothLevels, partDrawings })).warnings;
    } catch {
      return [...cur.warnings, ...fallback];
    }
  };
  /** hotové listy aktivního výkresu (aktivní list s rozpracovanými změnami) */
  const allSheetsOut = async () => {
    const list = persistNow() ?? withGroup(sheets.map((x, k) => (k === sheetIdx ? sheetDoc() : x)));
    activeSheet.set(sheetDoc().id, false);
    return drawingSheetsOut({ ...doc, drawings: list }, "all", (d, m, o) => drawSheet(d, m, o), { massKg, ...bothLevels, partDrawings });
  };
  const sheetsLabel = exportAll ? tr(" – všechny listy ({0})", sheets.length) : "";
  const printAll = async () => {
    if (!exportAll) return out && printSvg(out.svg, out.sheet.w, out.sheet.h);
    await queueOp("drawing", { title: tr("Tisk (listů: {0})", sheets.length), kernel: KERNEL }, async (_h, alive) => {
      const list = await live.current.allSheetsOut();
      alive();
      printSheets(list.map((x) => ({ svg: x.out.svg, w: x.out.sheet.w, h: x.out.sheet.h })));
    }).catch((e) => reportGuiError("print.sheets", e));
  };
  /**
   * Soubor výkresu (OK27-08): cíl se vybere hned, výroba čeká ve frontě a má svůj řádek. Čekající export bere list a funkce
   * z okamžiku, kdy na něj přijde řada – ne staré z kliknutí (`live`).
   */
  const exportFile = async (f: DrawingExportFormat) => {
    if (!out && f !== "csv") return;
    const many = exportAll && f !== "pdf" && f !== "csv";
    const mime = many ? "application/zip" : (MIMES[f] ?? "application/octet-stream");
    const what = f === "dwg" ? `DWG ${dwgVer}` : f.toUpperCase();
    let written = false;
    try {
      const target = await pickSaveTarget(f === "csv" ? `${base}_kusovnik.csv` : many ? `${base}_vykres_${f}_listy.zip` : `${base}_vykres.${f}`, mime);
      if (!target) return;
      await saveOp(
        { lane: "drawing", what, target, mime, kernel: KERNEL },
        async () => (await live.current.fileOf(f)).data as BlobPart,
        () => {
          written = true;
          const n = live.current;
          const note = (f === "csv" ? "" : n.tolNote() + n.staleNote() + n.ovExportNote()) + n.gateNote();
          n.noteExport(f, target.name);
          reportDrawingMessage(savedText(what, target) + note);
          return { text: note.replace(/^ · /, "") || savedText(what, target), warn: note.includes("✗") };
        },
      );
    } catch (e) {
      if (!written) reportGuiAction({ action: "drawing", phase: "export", format: f });
      reportDrawingMessage((e as Error).message);
    }
  };
  const exportPdf = () => exportFile("pdf");
  const exportDwg = () => exportFile("dwg");
  const exportText = (f: DrawingExportFormat) => void exportFile(f);
  /** export dílu bez nepředepsaných tolerancí – upozornění jako u window.mcad.exportDrawing (drawing-export.ts) */
  const tolNote = () => (generalTolWarnings(doc, (exportAll ? sheets.map((x, k) => ({ name: x.name, meta: (k === sheetIdx ? meta : x.meta) as unknown as DrawingMeta })) : [{ name: sheetName, meta }])).length ? tr(" · ⚠ výkres nemá nepředepsané tolerance") : "");
  const live = useRef({ fileOf, allSheetsOut, noteExport, tolNote, staleNote, ovExportNote, gateNote });
  live.current = { fileOf, allSheetsOut, noteExport, tolNote, staleNote, ovExportNote, gateNote };

  // ---------- náhled: zoom & posun ----------
  const canvas = useRef<HTMLDivElement>(null);
  const [view, setViewTf] = useState({ x: 0, y: 0, z: 2 });
  // pomocné pohledy, řezy lomenou čarou, částečné řezy a přerušení (nástroje na listu – drawing-views-panel.tsx)
  const vt = useViewTools({ res, opts, set, flash, zoom: view.z, onStart: () => (setAnnTool(null), setAnnPts([])), onMade: (k) => setTimeout(() => vselRef.current(k), 0) });
  const vselRef = useRef<(k: string) => void>(() => undefined);
  useEffect(() => {
    if (annTool) vt.setTool(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annTool]);
  const fitted = useRef<string | null>(null);
  const fit = useCallback(() => {
    const el = canvas.current;
    if (!el || !res) return;
    const { w, h } = res.sheet;
    // na telefonu leží nahoře stav listu a dole tlačítka „Panel listu“ a lupa – list se vejde mezi ně, ať nezakrývají razítko
    const [top, bottom] = el.clientWidth < 640 ? [44, 60] : [24, 24];
    const z = Math.min((el.clientWidth - 48) / w, (el.clientHeight - top - bottom) / h);
    setViewTf({ z, x: (el.clientWidth - w * z) / 2, y: top + (el.clientHeight - top - bottom - h * z) / 2 });
  }, [res]);
  useLayoutEffect(() => {
    if (!res) return;
    const key = `${saved?.id ?? ""}|${res.sheet.name}-${res.sheet.w}`;
    if (fitted.current !== key || refit.current) {
      const again = refit.current || (fitted.current?.startsWith(`${saved?.id ?? ""}|`) ?? false); // týž list jiné velikosti: starý posun neplatí
      fitted.current = key;
      refit.current = false;
      // R26-01: zpět na listu je člověk tam, kde byl (posun a zvětšení), je-li plátno stejně velké
      const el = canvas.current;
      const m = sheetMemory.get(saved?.id);
      if (!again && m && el && m.w === el.clientWidth && m.h === el.clientHeight) setViewTf({ x: m.x, y: m.y, z: m.z });
      else fit();
    }
  }, [res, fit, saved?.id]);
  useEffect(() => {
    if (saved?.id) sheetMemory.shown(saved.id);
  }, [saved?.id]);
  useEffect(() => {
    const el = canvas.current;
    if (el && saved?.id && fitted.current?.startsWith(`${saved.id}|`)) sheetMemory.set(saved.id, { ...view, w: el.clientWidth, h: el.clientHeight });
  }, [view, saved?.id]);
  // ZV28-08: místo chyby z hlášky doprostřed plátna (až když je vidět jeho list)
  const spotNow = useShownSpot();
  const spotSeen = useRef(0);
  useEffect(() => {
    const el = canvas.current;
    const p = spotNow?.spot.sheet?.[0];
    if (!el || !res || !p || spotSeen.current === spotNow!.seq || (p.sheetId && p.sheetId !== saved?.id)) return;
    spotSeen.current = spotNow!.seq;
    const z = Math.min(8, Math.max(1, el.clientWidth / 150));
    setViewTf({ z, x: el.clientWidth / 2 - p.x * z, y: el.clientHeight / 2 - p.y * z });
  }, [spotNow, res, saved?.id]);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Alt + kolečko v nástroji Kóta: další / předchozí kandidát pod kurzorem (B07a)
      if (e.altKey && cycleRef.current(e.deltaY > 0 ? 1 : -1)) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setViewTf((v) => {
        const z = Math.min(40, Math.max(0.3, v.z * Math.exp(-e.deltaY * 0.0015)));
        return { z, x: mx - ((mx - v.x) * z) / v.z, y: my - ((my - v.y) * z) / v.z };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    let was = `${el.clientWidth}×${el.clientHeight}`;
    const ro = new ResizeObserver(() => {
      const now = `${el.clientWidth}×${el.clientHeight}`;
      if (now === was) return; // první hlášení po připojení není změna velikosti (zapomnělo by uložený pohled)
      was = now;
      fitRef.current();
    });
    ro.observe(el);
    return () => {
      el.removeEventListener("wheel", onWheel);
      ro.disconnect();
    };
  }, []);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  /**
   * Po vložení, posunu nebo zarovnání kót (= tidyDims v cad/drawing-agent.ts): hodnota uhne ose a obrysu hned; když řada leží
   * přes jiný pohled nebo rám, pohledy se rozestoupí, a když na to list nemá místo, hláška řekne proč.
   */
  const rowSeq = useRef(0);
  const tidyDims = (list: DrawingAnnotation[], ids: readonly string[], keepText = false): DrawingAnnotation[] => {
    const n = ++rowSeq.current;
    if (!res) return list;
    const out = keepText ? list : slideTexts(res, list, ids).anns;
    if (opts.rowPads || rowHits(res, out, new Set(ids)).length)
      setTimeout(async () => {
        if (n !== rowSeq.current || resSeq.current !== seq.current) return;
        const r = await roomForRows((o) => computeSheet(o as DrawingOptions), res, opts, out, ids).catch((e) => (reportGuiError("drawing.rows", e), null));
        if (!r || n !== rowSeq.current) return;
        if (r.next) {
          const rowPads = r.next.opts.rowPads;
          setOpts((o) => ({ ...o, rowPads }));
          if (!r.back) flash(tr("Pohledy se rozestoupily, aby se řada kót vešla mezi ně."));
        } else if (r.blocked.length) {
          const i = out.findIndex((a) => a.id === r.blocked[0].id);
          flash(blockedText(shortId(i, out), r.blocked[0].over));
        }
      }, 250);
    return out;
  };
  // smazaná řada kót: pohledy, které jí uhnuly, se vrátí k sobě
  const annWas = useRef({ sheet: sheetIdx, n: ann.length });
  useEffect(() => {
    const was = annWas.current;
    annWas.current = { sheet: sheetIdx, n: ann.length };
    if (opts.rowPads && was.sheet === sheetIdx && ann.length < was.n) tidyDims(ann, [], true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ann.length, sheetIdx]);
  // výběr poznámek a kót kliknutím / oknem, posun a smazání více najednou (drawing-select.tsx)
  const bsel = useDrawingSelection({
    res,
    ann,
    setAnn,
    onSmartOff: (keys, back) => setOpts((o) => smartKeys(o, keys, back) as DrawingOptions),
    onMoved: (list, ids) => setAnn(tidyDims(list, ids)),
    onGenEdit: (f) => setOpts((o) => ({ ...o, genEdit: f(o.genEdit) })),
    markDirty,
    view,
    host: canvas,
    enabled: !annTool && !vt.tool && !prompt,
    cancelPan: () => {
      const d = drag.current;
      drag.current = null;
      if (d) setViewTf((v) => ({ ...v, x: d.vx, y: d.vy }));
    },
  });
  // vlna 27: klik na pohled = jeho nastavení, tažení vybraného pohledu = přesun
  const narrow = useNarrow();
  const patchOpts = (p: Partial<DrawingOptions>) => {
    markDirty();
    setOpts((o) => ({ ...o, ...p }));
  };
  const [lookOpen, setLookOpen] = useState(false);
  /** vzhled kót listu na všechny listy výkresu */
  const lookToAll = () => {
    if (!onDrawingsChange) return;
    const cur = sheets.map((s, i) => {
      const { dimLook: _l, ...o } = (i === sheetIdx ? sheetDoc() : s).options as Partial<DrawingOptions>;
      void _l;
      return { ...(i === sheetIdx ? sheetDoc() : s), options: { ...o, ...(opts.dimLook ? { dimLook: opts.dimLook } : {}) } as unknown as Record<string, unknown> };
    });
    dirty.current = false;
    emit(cur);
    flash(tr("Vzhled kót mají všechny listy výkresu ({0}).", cur.length));
  };
  const vsel = useViewSel({ res, opts, patch: patchOpts, enabled: !annTool && !vt.tool && !prompt, zoom: view.z, hitAt: bsel.hitAt, onTapAnn: (id) => bsel.setSel([id]) });
  const pickView = (k: string) => {
    bsel.setSel([]);
    vsel.setSel(k);
  };
  vselRef.current = pickView;
  // „Ukázat na výkrese“ z 3D okna: vybrat kóty a značky, které k výběru patří
  useEffect(() => {
    if (!find || !res || busy) return;
    const ids = new Set([...annsOfEdges(find.mesh, find.edges, res.views, ann), ...find.features.flatMap((f) => annsOfFeature(doc, res.views, ann, f).map((a) => a.id))]);
    bsel.setSel([...ids]);
    flash(ids.size ? tr("Na listu k výběru patří: {0}", ids.size) : tr("Vybrané místo modelu na tomto listu žádnou kótu ani značku nemá."));
    onFound?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, res, busy, ann]);
  const selAnn = bsel.sel.length === 1 ? ann.find((a) => a.id === bsel.sel[0]) : undefined;
  /** přepsaná poznámka; delší text okolní kóty odsune bez překryvu jako `výkres tolerance` */
  const replaceAnn = (next: DrawingAnnotation) => {
    const list = ann.map((x) => (x.id === next.id ? next : x));
    if (res && next.type !== "dim" && next.type !== "callout") {
      setAnn(settleAnn(res, list, next.id, opts).anns);
      return markDirty();
    }
    const r = res ? relayoutEdited(res, list, next.id, opts) : { anns: list, moved: null };
    const was = ann.find((x) => x.id === next.id) as { jog?: number } | undefined;
    setAnn(next.type === "dim" ? tidyDims(r.anns, [next.id], (next as { jog?: number }).jog !== undefined && (next as { jog?: number }).jog !== was?.jog) : r.anns);
    if (res && (r.moved || r.others)) flash(((r.moved ? movedText(r.moved) : "") + othersText(r.others)).replace(/^ · /, ""));
    markDirty();
  };
  // kóta vybraná v panelu Kontrola podle předlohy na jiném listu: vybrat, jakmile se list načte
  useEffect(() => {
    const id = refPick.current;
    if (id && ann.some((a) => a.id === id)) {
      refPick.current = null;
      bsel.setSel([id]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ann]);

  // Klávesy: posluchač se registruje jednou a aktuální stav čte přes ref. Kdyby se při každé změně stavu registroval znovu,
  // ztratil by se stisk klávesy, během jehož zpracování se výkres překreslí (překreslení vyvolá posluchač kláves aplikace,
  // který běží před ním) – typicky druhý Esc hned po zavření pole kóty nebo formuláře poznámky.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onKeyRef.current = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
    if (prompt) {
      if (e.key === "Escape") setPrompt(null);
      return; // při otevřeném formuláři poznámky nepřepínat nástroje
    }
    if (vt.tool && (e.key === "Escape" ? vt.cancel() : e.key === "Enter" && vt.finish())) return;
    // nástroj Kóta: Tab / Shift+Tab = další / předchozí kandidát pod kurzorem (soustředné kružnice, hrana × vrchol – B07a)
    if (e.key === "Tab" && annTool === "dim" && cycleRef.current(e.shiftKey ? -1 : 1)) {
      e.preventDefault();
      return;
    }
    if (vsel.sel && e.key === "Escape") {
      vsel.cancel();
      return vsel.setSel(null);
    }
    if (bsel.key(e)) return; // výběr poznámek: Esc, Delete, Ctrl+A, šipky
    if (e.key === "Escape") {
      if (dimBox) {
        // pole kóty zavřít, kóta zůstane s výchozími hodnotami
        setAnn((l) => l.map((x) => (x.id === dimBox.id ? dimBox.orig : x)));
        return setDimBox(null);
      }
      if (dimSel.length) return setDimSel([]); // rozpracovaný výběr kóty zrušit, nástroj zůstává
      if (annTool) {
        setAnnTool(null);
        setAnnPts([]);
        return;
      }
      return close();
    }
    const k = e.key.toLowerCase();
    if (k === "f") fit();
    const t = ANN_TOOLS.find((x) => x.kbd.toLowerCase() === k);
    if (t && !e.ctrlKey && !e.metaKey) {
      setAnnTool((cur) => (cur === t.id ? null : t.id));
      setAnnPts([]);
    }
    // bez výběru Delete nic nesmaže (dřív mazal poslední poznámku) – výběr: klik, Ctrl+klik, okno (drawing-select.tsx)
    if ((e.key === "Delete" || e.key === "Backspace") && ann.length && !annTool) flash(tr("Smazat: nejdřív vyberte poznámky nebo kóty – klik, Ctrl+klik nebo okno"));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---------- umisťování kót a poznámek ----------
  const toSheet = (e: { clientX: number; clientY: number }): Vec2 | null => {
    const el = canvas.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [(e.clientX - r.left - view.x) / view.z, (e.clientY - r.top - view.y) / view.z];
  };
  /** přichycení k nejbližšímu vrcholu geometrie výkresu (do 10 px) */
  const snap = (q: Vec2): Vec2 => {
    if (!res) return q;
    const tol = 10 / view.z;
    let best = q;
    let bd = tol;
    for (const p of res.polys) {
      if (p.layer === "frame" || p.layer === "title" || p.layer === "hatch") continue;
      for (const pt of p.pts) {
        const d = Math.hypot(pt[0] - q[0], pt[1] - q[1]);
        if (d < bd) {
          bd = d;
          best = pt;
        }
      }
    }
    return best;
  };
  const addAnn = (a0: DrawingAnnotation) => {
    // poznámka / text z GUI = ruční (vlna 23, R6): pravidla poznámek pro agenty člověka neomezují, jen nenápadně radí
    const a1: DrawingAnnotation = a0.type === "note" || a0.type === "text" ? { ...a0, by: "user" } : a0;
    // B07b (kolo 4): kóta naklikaná v detailu = vazba na model (souřadnice pohledu, ze kterého je detail)
    const to = res ? takeOver(res.views, ann, withDetailRef(res, a1)) : { ann: a1, twins: [] };
    const a = to.ann;
    if (res && a.type === "dim") {
      // vlna 27 (VM27-11): vygenerovaná kóta téhož rozměru zmizí (rozměr jen jednou), hodnota mimo osu, řada mezi pohledy
      const rest = ann.filter((x) => !to.twins.includes(x));
      setAnn(tidyDims(settleAnn(res, [...rest, a], a.id, opts).anns, [a.id]));
      if (to.twins.length) {
        setOpts((o) => smartKeys(o, to.twins.map((t) => t.auto!), []) as DrawingOptions);
        flash(tr("Vlastní kóta nahradila vygenerovanou kótu téhož rozměru."));
      }
      markDirty();
      setAnnPts([]);
      if (ONE_SHOT.has(a.type) && !repeatTool) setAnnTool(null);
      return;
    }
    // vlna 27 (kolo 2): obsazené místo → nejbližší volné; kóty a popisy, které rozmístil program, uhnou
    const put = res && a.type !== "centerline" && a.type !== "arclen" && a.type !== "cloud" ? settleAnn(res, [...ann, a], a.id, opts) : null;
    if (put && (put.moved || put.others)) {
      const by = new Map(put.anns.map((x) => [x.id, x]));
      setAnn((list) => [...list.map((x) => by.get(x.id) ?? x), by.get(a.id) ?? a]);
      if (put.moved) flash(tr("Místo bylo obsazené – značka stojí vedle. Tažením ji posunete."));
    } else setAnn((list) => [...list, a]);
    markDirty();
    setAnnPts([]);
    if (ONE_SHOT.has(a.type) && !repeatTool) {
      setAnnTool(null); // jednorázové vložení – nástroj se po vložení vypne
      // značka se po vložení rovnou vybere: okno s nastavením se otevře bez hledání
      if (a.type === "roughness" || a.type === "gdt" || a.type === "arclen" || a.type === "cloud" || (a.type === "note" && (a.weld || a.edge))) setTimeout(() => bsel.setSel([a.id]), 0);
    }
  };
  /** převod bodů listu do souřadnic pohledu (asociativní) – podle prvního bodu */
  const localize = (pts: Vec2[]): { view: string; pts: Vec2[] } => {
    const v = res ? viewAt(res.views, pts[0]) : null;
    if (!v) return { view: "sheet", pts };
    return { view: v.key, pts: pts.map((p) => sheetToAnn(v, p)) };
  };
  const nextDatum = () => {
    const used = new Set(ann.filter((a): a is Extract<DrawingAnnotation, { type: "datum" }> => a.type === "datum").map((a) => a.label));
    return "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((c) => !used.has(c)) ?? "A";
  };
  const ask = (kind: AnnTool, e: { clientX: number; clientY: number }) => new Promise<Record<string, string> | null>((resolve) => setPrompt({ id: uid(), kind, x: e.clientX, y: e.clientY, done: (v) => { setPrompt(null); resolve(v); } }));

  // ---------- přepis rozměru kóty: „Změnit i model?“ (R26-03) ----------
  const [valueOf, setValueOf] = useState<string | null>(null);
  const editValue = (id: string): boolean => {
    const a = ann.find((x) => x.id === id);
    if (!onModelEdit || a?.type !== "dim" || a.view === "sheet") return false;
    setValueOf(id);
    return true;
  };
  const valueAnn = valueOf ? ann.find((x): x is DimAnn => x.id === valueOf && x.type === "dim") : undefined;
  const valueNow = valueAnn && res ? dimValue(res.views, settleDim(res.views, valueAnn)) : 0;

  // ---------- nástroj Kóta: co je pod kurzorem ----------
  /** pohled s rozpoznanou geometrií, ve kterém leží bod listu (s okrajem dosahu výběru) */
  const entViewAt = (q: Vec2, m: number): PlacedView | null => res?.views.find((v) => v.ents?.length && q[0] >= v.px - m && q[0] <= v.px + v.w * v.s + m && q[1] >= v.py - m && q[1] <= v.py + v.h * v.s + m) ?? null;
  /**
   * Co by se kliknutím vybralo: v pohledu hrana, kružnice / oblouk nebo bod (konec hrany, střed kružnice), jinak volný bod pohledu;
   * mimo pohledy (izometrie, detail) vrchol geometrie jako dosud. `want`: jen body (druhý bod kóty) / jen hrany (druhá hrana úhlu).
   * `hit` = pod kurzorem opravdu leží geometrie (ne volný bod).
   */
  const dimTarget = (q: Vec2, want: "any" | "point" | "line", inView?: string): { sel: DimSel; hit: boolean } | null => {
    if (!res) return null;
    const tol = 10 / view.z;
    const v = entViewAt(q, tol);
    if (v && (!inView || v.key === inView)) {
      // přepnutý kandidát (Tab / Alt + kolečko) platí, dokud se kurzor nepohne o víc než 2 px
      if (cand && cand.i !== 0 && Math.hypot(q[0] - cand.at[0], q[1] - cand.at[1]) <= 2 / view.z) {
        const cs = pickCandidates(v.ents ?? [], sheetToAnn(v, q), tol / v.s, want);
        if (cs.length) return { sel: { view: v.key, pick: cs[((cand.i % cs.length) + cs.length) % cs.length].pick }, hit: true };
      }
      const pick = pickViewEnt(v.ents ?? [], sheetToAnn(v, q), tol / v.s, want);
      // B07b: střed kružnice u kurzoru má přednost před vrcholem / hranou (vlastní značka v náhledu)
      if (pick && want !== "line") {
        const c0 = pickCandidates(v.ents ?? [], sheetToAnn(v, q), tol / v.s, want)[0];
        if (c0?.what === "center" && c0.pick.kind === "point" && !(pick.kind === "point" && pick.p[0] === c0.pick.p[0] && pick.p[1] === c0.pick.p[1])) return { sel: { view: v.key, pick: c0.pick }, hit: true };
      }
      if (pick) return { sel: { view: v.key, pick }, hit: true };
      return want === "line" ? null : { sel: { view: v.key, pick: { kind: "point", p: sheetToAnn(v, q) } }, hit: false };
    }
    if (want === "line") return null;
    const p = snap(q);
    const loc = localize([p]);
    return { sel: { view: loc.view, pick: { kind: "point", p: loc.pts[0] } }, hit: p !== q };
  };
  const dimModes = (shift: boolean) => ({ linear: dimKind, circle: circKind, invert: shift || !!dimSel[0]?.inv });
  // B07c: varianty kóty dvou hran a nynější volba (výchozí: u kolmé skryté hrany díry hloubka, jinak úhel / vzdálenost)
  const edgeVars = twoEdgeVariants(dimSel);
  const edgeVar: DimVariantKey | null = !edgeVars.length || !res ? null : dimVar && dimVar.sel === JSON.stringify(dimSel) && edgeVars.some((x) => x.key === dimVar.v) ? dimVar.v : defaultEdgeVariant(res, dimSel);
  /** co se stane v místě kurzoru: další výběr (`next`), nebo vložení kóty (`place`) */
  const dimStep = (q: Vec2, shift: boolean): { next?: { sel: DimSel; hit: boolean }; place?: NewDim | null } => {
    const first = dimSel[0];
    if (!first) return { next: dimTarget(q, "any") ?? undefined };
    if (first.pick.kind === "point" && dimSel.length === 1) return { next: dimTarget(q, "point") ?? undefined };
    if (first.pick.kind === "line" && dimSel.length === 1) {
      const t = dimTarget(q, "line", first.view);
      if (t && !samePick(t.sel.pick, first.pick)) return { next: t };
    }
    if (res && edgeVar) return { place: twoEdgeDim(res, dimSel, q, dimModes(shift), edgeVar) };
    return { place: res ? dimFromPicks(res, dimSel, q, dimModes(shift)) : null };
  };
  const onDimClick = (e: React.PointerEvent, raw: Vec2) => {
    setDimBox(null); // rozepsané pole předchozí kóty: hodnoty už jsou zapsané
    setCand(null); // přepnutý kandidát platí jen pro tento klik
    const st = dimStep(raw, e.shiftKey);
    if (st.next) return setDimSel([...dimSel, st.next.sel.pick.kind === "circle" && e.shiftKey ? { ...st.next.sel, inv: true } : st.next.sel]);
    if (!st.place) {
      if (dimSel.length > 1) flash(tr("Tuto kombinaci nelze okótovat."));
      return setDimSel([]);
    }
    // znovu vybraná geometrie ztracené kóty: nahradí ji (stejné id a údaje uživatele), nástroj se vypne
    const old = repickDim ? ann.find((x): x is DimAnn => x.id === repickDim && x.type === "dim") : undefined;
    if (old) {
      const nb = rebindDim(old, { ...st.place, id: old.id } as DimAnn);
      setAnn((l) => l.map((x) => (x.id === old.id ? nb : x)));
      markDirty();
      setDimSel([]);
      setRepickDim(null);
      setAnnTool(null);
      flash(tr("Kóta {0} znovu přichycena ke geometrii pohledu", shortId(ann.indexOf(old), ann)));
      return;
    }
    const a = { ...st.place, id: uid() } as DimAnn;
    addAnn(a);
    setDimSel([]);
    // Q-U12b (vlna 24): pole kóty v levém horním rohu plátna, ne u kurzoru – nepřekryje další výběr; další klik do výkresu
    // pokračuje bez Enteru (hodnoty z pole zůstanou)
    const cr = canvas.current?.getBoundingClientRect();
    setDimBox({ id: a.id, x: cr ? cr.left + 12 - 14 : e.clientX, y: cr ? cr.top + 12 - 14 : e.clientY, suffix: "", offset: fmtOffset(shownOffset(a)), orig: a });
  };
  /** zápis hodnot z pole u kurzoru do kóty (průběžně při psaní); prázdné / neplatné odsazení = původní */
  const editDimBox = (patch: { suffix?: string; offset?: string }) => {
    if (!dimBox) return;
    const box = { ...dimBox, ...patch };
    setDimBox(box);
    const n = parseNum(box.offset);
    const base = n == null || box.offset === fmtOffset(shownOffset(box.orig)) ? box.orig : withOffset(box.orig, n);
    const next: DimAnn = { ...base, suffix: box.suffix.trim() ? box.suffix : undefined };
    setAnn((l) => l.map((x) => (x.id === box.id ? next : x)));
    markDirty();
  };
  const cancelDimBox = () => {
    if (!dimBox) return;
    setAnn((l) => l.map((x) => (x.id === dimBox.id ? dimBox.orig : x)));
    setDimBox(null);
  };

  const onCanvasClick = async (e: React.PointerEvent) => {
    if (!annTool || !res) return;
    const raw = toSheet(e);
    if (!raw) return;
    if (annTool === "dim") return onDimClick(e, raw);
    const q = snap(raw);
    const pts = [...annPts, q];
    switch (annTool) {
      case "note": {
        if (pts.length < 2) return setAnnPts(pts);
        const v = await ask("note", e);
        if (!v?.text) return setAnnPts([]);
        const loc = localize([pts[1], pts[0]]);
        const note: DrawingAnnotation = { id: uid(), view: loc.view, type: "note", at: loc.pts[0], leader: loc.pts[1], text: v.text };
        // C2: odkaz přes jiný pohled / izometrii / přes půl listu – rada, nástroj nic nezakazuje
        const bad = leaderProblems(res, [note]);
        if (bad.length) flash(tr("Pozor: {0} – popisek dejte blíž k ploše.", bad.map(leaderProblemText).join("; ")));
        return addAnn(note);
      }
      case "weld":
      case "edge": {
        if (!pts.length || annPts.length === 0) {
          const on = snapToOutline(res.polys, raw, 14 / view.z);
          if (!on) return flash(annTool === "weld" ? tr("Klikněte na hranu, kde se díly svařují.") : tr("Klikněte na hranu, které se údaj týká."));
          return setAnnPts([on]);
        }
        const loc = localize([annPts[0], raw]);
        const base = { id: uid(), view: loc.view, type: "note" as const, at: loc.pts[1], leader: loc.pts[0] };
        const w = symbolData({ kind: "fillet", size: 4 });
        return addAnn(annTool === "weld" ? { ...base, text: symbolText(w), weld: w } : { ...base, text: tr("hrana {0}", "−0,3"), edge: "−0,3" });
      }
      case "roughness": {
        // C11 (vlna 24): značka na obrys nebo odkaz, ne do volné plochy (uvnitř díry)
        const on = snapToOutline(res.polys, raw, 14 / view.z);
        if (!on) {
          flash(tr("Značku drsnosti klikněte na obrys plochy nebo na odkaz – ne do volné plochy"));
          return setAnnPts([]);
        }
        const loc = localize([on]);
        // vlna 27: značka se vloží s naposledy použitou hodnotou a hned se otevře její okno (hodnota, úběr, směr stop …)
        const last = ann.findLast((a) => a.type === "roughness" && /^R[az] [\d,.]+$/.test(a.ra)) as { ra: string } | undefined;
        return addAnn({ id: uid(), view: loc.view, type: "roughness", at: loc.pts[0], ra: last?.ra ?? "Ra 1,6" });
      }
      case "gdt": {
        // šipka na hranu v místě kliknutí (dřív na nejbližší vrchol, i osy)
        if (pts.length < 2) return setAnnPts([snapToOutline(res.polys, raw, 14 / view.z) ?? pts[0]]);
        const loc = localize([pts[0], pts[1]]); // pohled určuje šipka, ne místo rámečku
        return addAnn({ id: uid(), view: loc.view, type: "gdt", at: loc.pts[1], leader: loc.pts[0], symbol: "flat", value: "0,1" });
      }
      case "datum": {
        const loc = localize([snapToOutline(res.polys, raw, 14 / view.z) ?? q]);
        return addAnn({ id: uid(), view: loc.view, type: "datum", at: loc.pts[0], label: nextDatum() });
      }
      case "text": {
        const v = await ask("text", e);
        if (!v?.text) return setAnnPts([]);
        const sz = numText(v.size ?? ""); // kolo 18 gui: i vzorec; neplatné zadání se tiše nenahradí výchozí výškou
        if (v.size?.trim() && !(sz > 0)) {
          flash(tr("Výška písma „{0}“ není kladné číslo ani platný vzorec – text nevložen.", v.size));
          return setAnnPts([]);
        }
        const size = sz > 0 ? sz : 3.5;
        // C2: volný text patří do bloku nad razítkem (R4) – výchozí umístění; „kam jsem klikl“ jen na výslovné přání
        const at = v.here === "1" ? raw : notesBlockAt(res, ann, size);
        if (v.here !== "1") flash(tr("Text vložen do bloku nad razítkem (výchozí umístění poznámek) – posunout ho můžete výběrem a tažením."));
        return addAnn({ id: uid(), view: "sheet", type: "text", at, text: v.text, size });
      }
      case "cmark": {
        // značka středu oblouku / kružnice (R16): svázaná se středem a poloměrem oblouku pohledu
        const v = entViewAt(raw, 10 / view.z);
        const arc = v ? pickArc(v, sheetToAnn(v, raw), 10 / view.z / v.s) : null;
        if (!v || !arc) {
          flash(tr("Klikněte na oblouk nebo kružnici v pohledu."));
          return setAnnPts([]);
        }
        if (ann.some((a) => a.type === "centerline" && a.mark && a.view === v.key && Math.abs(a.mark.r - arc.r) < 1e-3 && Math.hypot(a.mark.c[0] - arc.c[0], a.mark.c[1] - arc.c[1]) < 1e-3)) {
          flash(tr("Značka středu tohoto oblouku už na listu je."));
          return setAnnPts([]);
        }
        return addAnn(centerMarkAnn(v, arc));
      }
      case "arclen": {
        const v = entViewAt(raw, 10 / view.z);
        const at = v ? sheetToAnn(v, raw) : null;
        const hit = v && at ? pickArc(v, at, 10 / view.z / v.s) : null;
        const arc = v && at && hit ? findArc(v.ents, hit.c, hit.r, Math.atan2(at[1] - hit.c[1], at[0] - hit.c[0])) : null;
        if (!v || !arc) {
          flash(tr("Klikněte na oblouk v pohledu – celá kružnice délku oblouku nemá, okótujte ji průměrem."));
          return setAnnPts([]);
        }
        return addAnn({ id: uid(), view: v.key, type: "arclen", c: arc.c, r: arc.r, a0: arc.a0, da: arc.da, offset: 8 * rowScale() });
      }
      case "cloud": {
        if (!annPts.length) return setAnnPts([raw]);
        if (Math.abs(raw[0] - annPts[0][0]) < 4 || Math.abs(raw[1] - annPts[0][1]) < 4) return flash(tr("Druhý roh dejte dál – obláček obepíná obdélník."));
        const loc = localize([annPts[0], raw]);
        const rev = lastRev(meta as unknown as Record<string, unknown>);
        if (!rev) flash(tr("List nemá revizi – písmeno doplňte v okně obláčku nebo v tabulce revizí."));
        return addAnn({ id: uid(), view: loc.view, type: "cloud", a: loc.pts[0], b: loc.pts[1], ...(rev ? { rev } : {}) });
      }
      case "detail": {
        if (pts.length < 3) return setAnnPts(pts);
        const [C, Rp, At] = pts;
        const v = viewAt(res.views, C);
        if (!v) {
          flash(tr("Střed detailu musí ležet v některém pohledu."));
          return setAnnPts([]);
        }
        const c = sheetToAnn(v, C);
        const r = Math.max(1, Math.hypot(Rp[0] - C[0], Rp[1] - C[1]) / v.s);
        const label = nextDetailLabel(opts);
        const sc = STANDARD_SCALES.find((x) => x <= res.scaleValue * 2) ?? res.scaleValue * 2;
        const size = 2 * r * sc;
        const d: DetailView = { id: uid(), label, view: v.key, cx: c[0], cy: c[1], r, scale: sc, at: [At[0] - size / 2, At[1] - size / 2] };
        set("details", [...(opts.details ?? []), d]);
        setAnnPts([]);
        if (!repeatTool) {
          setAnnTool(null);
          setTimeout(() => vselRef.current(`detail:${d.id}`), 0);
        }
        return;
      }
    }
  };

  /** nápověda nástroje Kóta podle toho, co je vybráno */
  const dimHint = () => {
    const k = dimSel[0]?.pick.kind;
    if (!k) return tr("Klikněte na kružnici nebo oblouk (Ø / R), na hranu (délka; druhá hrana = úhel) nebo na dva body. Shift = průměr ↔ poloměr.");
    if (k === "circle") return tr("Kružnice vybrána – klikněte na místo kóty (Shift = průměr ↔ poloměr).");
    if (k === "line") return dimSel.length === 1 ? tr("Hrana vybrána – klikněte na místo kóty délky, nebo na druhou hranu (úhel, u rovnoběžných vzdálenost).") : tr("Dvě hrany vybrány – klikněte na místo kóty (úhel se bere v sektoru, kde je kurzor).");
    return tr("Klikněte na 2 body geometrie (přichytávání k vrcholům) a pak na místo kótovací čáry. Vybráno {0}/3.", dimSel.length);
  };

  // ---------- nástroj Kóta: zvýraznění pod kurzorem a náhled kóty ----------
  const pickSheet = (sel: DimSel): SheetPick => {
    const S = (q: Vec2) => annToSheet(res?.views ?? [], sel.view, q);
    const k = sel.pick;
    if (k.kind === "point") return { kind: "point", p: S(k.p) };
    if (k.kind === "line") return { kind: "line", a: S(k.a), b: S(k.b) };
    return { kind: "circle", c: S(k.c), r: k.r * (res?.views.find((v) => v.key === sel.view)?.s ?? 1) };
  };
  /** vybraný bod je střed kružnice / oblouku pohledu (B07b – vlastní značka) */
  const isCenter = (sel: DimSel) => {
    if (sel.pick.kind !== "point") return false;
    const p = sel.pick.p;
    return !!res?.views.find((v) => v.key === sel.view)?.ents?.some((e) => e.t === "arc" && Math.abs(e.c[0] - p[0]) < 1e-6 && Math.abs(e.c[1] - p[1]) < 1e-6);
  };
  /** kandidáti pod kurzorem pro první / další výběr nástroje Kóta (B07a) */
  const candsAt = (q: Vec2) => {
    if (!res) return null;
    const tol = 10 / view.z;
    const v = entViewAt(q, tol);
    if (!v) return null;
    const first = dimSel[0];
    const want = !first ? "any" : first.pick.kind === "point" && dimSel.length === 1 ? "point" : first.pick.kind === "line" && dimSel.length === 1 ? "line" : null;
    if (!want || (want === "line" && v.key !== first!.view)) return null;
    return { v, list: pickCandidates(v.ents ?? [], sheetToAnn(v, q), tol / v.s, want) };
  };
  cycleRef.current = (dir: number) => {
    if (annTool !== "dim" || !cursor) return false;
    const c = candsAt(cursor.q);
    if (!c || c.list.length < 2) return false;
    // výchozí kandidát (pickViewEnt) = index, od kterého se přepíná
    const cur = dimTarget(cursor.q, "any");
    const base = cand && cand.i !== 0 && Math.hypot(cursor.q[0] - cand.at[0], cursor.q[1] - cand.at[1]) <= 2 / view.z ? cand.i : Math.max(0, c.list.findIndex((x) => cur && JSON.stringify(x.pick) === JSON.stringify(cur.sel.pick)));
    const n = c.list.length;
    let i = (((base + dir) % n) + n) % n;
    if (i === 0) i = n; // 0 = „bez přepnutí“ – stejný kandidát jako index n
    setCand({ i, at: cursor.q });
    return true;
  };
  const dimHover = (() => {
    if (annTool !== "dim" || !cursor || !res) return null;
    const st = dimStep(cursor.q, cursor.shift);
    const first = dimSel[0];
    let label = "";
    if (st.next?.hit) {
      const k = st.next.sel.pick;
      if (k.kind === "circle") {
        const base = circKind === "auto" ? (k.full ? "diameter" : "radius") : circKind;
        const dia = (base === "diameter") !== cursor.shift;
        const [main, alt] = dia ? [`Ø${fmtN(2 * k.r)}`, `R${fmtN(k.r)}`] : [`R${fmtN(k.r)}`, `Ø${fmtN(2 * k.r)}`];
        label = k.full ? tr("Kružnice: {0} · Shift = {1}", main, alt) : tr("Oblouk: {0} · Shift = {1}", main, alt);
      } else if (k.kind === "line") {
        const len = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]);
        if (first?.pick.kind === "line") {
          const g = angleGeom(first.pick.a, first.pick.b, k.a, k.b, 0);
          if (g) label = tr("Druhá hrana: úhel {0}° / {1}°", fmtN(g.angle), fmtN(180 - g.angle));
          else {
            const f = first.pick;
            const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1;
            label = tr("Druhá hrana: vzdálenost {0}", fmtN(Math.abs(((k.a[0] - f.a[0]) * (f.b[1] - f.a[1]) - (k.a[1] - f.a[1]) * (f.b[0] - f.a[0])) / l)));
          }
        } else label = tr("Hrana: délka {0}", fmtN(len));
      } else label = isCenter(st.next.sel) ? tr("Střed kružnice") : tr("Bod");
    }
    // B07a: popis kandidáta a počet kandidátů pod kurzorem (Tab / Alt + kolečko = další)
    let candInfo = "";
    if (st.next?.hit) {
      const c = candsAt(cursor.q);
      if (c && c.list.length > 1) {
        const k = JSON.stringify(st.next.sel.pick);
        const i = c.list.findIndex((x) => JSON.stringify(x.pick) === k);
        candInfo = tr(" · {0} ({1}/{2}) – Tab další", i >= 0 ? candLabel(c.list[i]) : "", Math.max(1, i + 1), c.list.length);
      }
    }
    label += candInfo;
    const preview = st.place ? annotationGeometry(res, [{ ...st.place, id: "preview" } as DimAnn]) : null;
    if (preview) label = preview.texts[0]?.s ? tr("Klikněte na místo kóty {0}", preview.texts[0].s) : "";
    const target = st.next?.hit ? pickSheet(st.next.sel) : null;
    // první bod vybrán → pomocná čára k druhému bodu
    const from = first?.pick.kind === "point" && dimSel.length === 1 ? annToSheet(res.views, first.view, first.pick.p) : null;
    const rubber: [Vec2, Vec2] | null = from ? [from, target?.kind === "point" ? target.p : cursor.q] : null;
    return { target, preview, label, rubber, center: !!st.next?.hit && isCenter(st.next.sel) };
  })();

  const scaleValue = opts.scale === "auto" ? "auto" : String(opts.scale);
  // mikronávody u tlačítek (Nastavení → Mikronávody u ikon); bez nich nativní title
  const tipsOn = microTipsEnabled();
  const WHY_RES = tr("Výkres se ještě počítá – počkejte na pohledy.");
  // telefon (kolo 16, GUI16-02): DWG / DXF / SVG / kusovník / Tisk z jednoho výběru v hlavičce (tlačítka se nepřekrývají)
  const narrowExports = [
    { id: "dwg", label: `DWG (${DWG_VERSIONS.find((v) => v.id === dwgVer)?.label ?? dwgVer})`, disabled: !res, run: () => void exportDwg() },
    { id: "dxf", label: "DXF", disabled: !res, run: () => void exportText("dxf") },
    { id: "svg", label: "SVG", disabled: !res, run: () => void exportText("svg") },
    ...(bom?.length ? [{ id: "csv", label: tr("Kusovník CSV"), run: () => void exportText("csv") }] : []),
    { id: "print", label: tr("Tisk"), disabled: !res, run: () => (isAutomation() ? void exportPdf() : void printAll()) },
  ];

  // vlna 27: pás výkresu – jen přepínače nástrojů, které výkres už má, a pohledy / řezy jedním klikem
  const annItem = (id: AnnTool): BarItem => {
    const t = ANN_TOOLS.find((x) => x.id === id)!;
    return { id: `ann-${id}`, tip: `ann-${id}`, icon: t.icon, label: t.label, hint: t.hint, kbd: t.kbd, on: annTool === id, data: { "data-ann-tool": id }, run: () => (setAnnTool((cur) => (cur === id ? null : id)), setAnnPts([])) };
  };
  const VT_ICON: Partial<Record<ViewTool, CadIconName>> = { project: "dw-project", crop: "dw-crop", dwin: "dw-detail-win" };
  const vtItem = (id: ViewTool): BarItem => {
    const t = VIEW_TOOLS.find((x) => x.id === id)!;
    return { id: `vt-${id}`, tip: `vt-${id}`, icon: VT_ICON[id] ?? (`vt-${id}` as CadIconName), label: id === "bo1" ? tr("Vytržení 1 klikem") : t.label(), hint: t.hint(), on: vt.tool === id, data: { "data-view-tool": id }, run: () => vt.setTool(vt.tool === id ? null : id) };
  };
  const addSection = (kind: "full" | "half") => {
    setAnnTool(null);
    vt.setTool(null);
    if (!opts.section) set("section", sectionAt("XZ", centerOf("XZ"), kind));
    else if ((opts.section.kind ?? "full") !== kind) set("section", { ...opts.section, kind });
    pickView("section");
  };
  // telefon: okno nastavení zakrývá spodek listu – vybraný pohled nebo značka se posune do volné části nad ním
  const selKey = narrow ? (bsel.sel.length === 1 ? bsel.sel[0] : bsel.sel.length ? null : vsel.sel) : null;
  const lifted = useRef<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (!selKey) {
      // okno zavřené: list zpět na své místo, pokud ho mezitím uživatel neposunul
      const l = lifted.current;
      lifted.current = null;
      if (l) setViewTf((v) => (Math.abs(v.y - l.to) < 0.5 ? { ...v, y: l.from } : v));
      return;
    }
    const t = setTimeout(() => {
      const el = document.querySelector("[data-dw-telefon]")?.firstElementChild?.getBoundingClientRect();
      const c = canvas.current?.getBoundingClientRect();
      const a = res && ann.find((x) => x.id === selKey);
      const s = a ? annotationShapes(res, [a])[0]?.rects?.[0] : null;
      const r = s ? { y: s.y0, h: s.y1 - s.y0 } : res && rectOf(res, selKey);
      if (!el || !c || !r) return;
      const free = el.top - c.top;
      setViewTf((v) => {
        if (v.y + (r.y + r.h) * v.z <= free - 12 && v.y + r.y * v.z >= 12) return v;
        const y = free / 2 - (r.y + r.h / 2) * v.z;
        lifted.current = { from: lifted.current && Math.abs(lifted.current.to - v.y) < 0.5 ? lifted.current.from : v.y, to: y };
        return { ...v, y };
      });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey]);
  const barGroups = [
    {
      label: tr("Pohledy"),
      big: 3,
      items: [
        vtItem("project"),
        { id: "iso", tip: "dw-iso", icon: "iso", label: tr("ISO pohled"), hint: tr("vloží prostorový pohled a otevře volbu natočení, vzhledu a měřítka"), on: vsel.sel === "iso", run: () => { setAnnTool(null); vt.setTool(null); if (!opts.views.iso) setView("iso", true); pickView("iso"); } } as BarItem,
        ...((res?.asmParts ?? 0) > 1 ? [{ id: "explode", tip: "dw-explode", icon: "explodeAsm", label: tr("Rozložený pohled"), hint: tr("sestava rozebraná po ose montáže s pozicemi dílů"), on: !!opts.views.iso && !!opts.isoView?.explode, data: { "data-dw": "explode" }, run: () => { setAnnTool(null); vt.setTool(null); setOpts((o) => ({ ...o, views: { ...o.views, iso: true }, balloons: true, ...(o.isoView?.explode ? {} : withIso(o, { explode: { pct: 100 } })) })); markDirty(); pickView("iso"); } } as BarItem] : []),
        vtItem("aux"),
        vtItem("crop"),
        vtItem("break"),
      ],
    },
    {
      label: tr("Řezy a detaily"),
      big: 4,
      items: [
        { id: "section", tip: "dw-section", icon: "section", label: tr("Řez"), hint: tr("celý řez A–A středem dílu; rovinu, polohu a stranu nastavíte v okně"), on: vsel.sel === "section" && opts.section?.kind !== "half", run: () => addSection("full") } as BarItem,
        { id: "half", tip: "dw-half", icon: "dw-half", label: tr("Poloviční řez"), hint: tr("polovina pohled, polovina řez – jedním klikem"), on: opts.section?.kind === "half" && vsel.sel === "section", data: { "data-half-section": "" }, run: () => addSection("half") } as BarItem,
        annItem("detail"),
        vtItem("dwin"),
        vtItem("stepped"),
        vtItem("aligned"),
        vtItem("removed"),
        vtItem("revolved"),
        vtItem("bo"),
        vtItem("bo1"),
      ],
    },
    { label: tr("Kóty a značky"), big: 5, items: (["dim", "roughness", "gdt", "datum", "weld", "arclen", "cmark", "edge", "note", "text", "cloud"] as AnnTool[]).map(annItem) },
    {
      label: tr("Rozložení"),
      big: 1,
      items: [{ id: "arrange", tip: "dw-arrange", icon: "dw-arrange", label: tr("Uspořádat"), hint: tr("pohledy, kóty a značky, které leží přes sebe, postaví na volná místa"), run: arrangeAll } as BarItem, { id: "dimlook", tip: "dw-dimlook", icon: "dw-dimlook", label: tr("Vzhled kót"), hint: tr("písmo, šipky, vynášecí čáry, desetinná místa a firemní styl"), on: lookOpen, run: () => { bsel.setSel([]); vsel.setSel(null); setAnnTool(null); vt.setTool(null); setLookOpen(!lookOpen); } } as BarItem],
    },
  ];
  const selRows = bsel.sel.filter((id) => ann.some((a) => a.id === id && isRowDim(a)));
  const selWin =
    res && !annTool && !vt.tool ? (
      selAnn ? (
        <AnnWin
          key={selAnn.id}
          a={selAnn}
          id={shortId(ann.indexOf(selAnn), ann)}
          narrow={narrow}
          res={res}
          onChange={replaceAnn}
          onDelete={() => void bsel.removeSel()}
          onClose={() => bsel.setSel([])}
          onShow3d={(() => {
            const place = onShowInModel ? placeOf(selAnn, res.views) : null;
            return place ? () => onShowInModel!({ place, labels: drivenBy(doc, res.views, selAnn).map((m) => m.label), title: annLabel(res.views, selAnn).replace(/\n/g, " ") }) : undefined;
          })()}
          onValue={onModelEdit && selAnn.type === "dim" && selAnn.view !== "sheet" ? () => void editValue(selAnn.id) : undefined}
        />
      ) : bsel.sel.length > 1 ? (
        <DimsWin
          n={bsel.sel.length}
          dims={selRows.length}
          narrow={narrow}
          align={(mode, step) => {
            try {
              const r = alignDims(res.views, ann, selRows, mode, (a) => shortId(ann.indexOf(a), ann), step);
              if (!r.moved.length) return flash(tr("Kóty už zarovnané jsou."));
              setAnn(tidyDims(r.anns, r.moved));
              markDirty();
            } catch (e) {
              flash((e as Error).message); // zarovnání: jiný výběr
            }
          }}
          onDelete={() => void bsel.removeSel()}
          onClose={() => bsel.setSel([])}
        />
      ) : vsel.sel && !bsel.sel.length ? (
        <ViewWin
          key={vsel.sel}
          k={vsel.sel}
          narrow={narrow}
          opts={opts}
          res={res}
          patch={patchOpts}
          onClose={() => vsel.setSel(null)}
          onTool={(t) => vt.setTool(t)}
          onSelect={(k) => setTimeout(() => pickView(k), 0)}
          camera3d={() => camera3d?.() ?? null}
          flash={flash}
        />
      ) : lookOpen ? (
        <DimLookWin narrow={narrow} look={opts.dimLook} set={(l) => set("dimLook", l)} onAll={sheets.length > 1 ? lookToAll : undefined} onClose={() => setLookOpen(false)} flash={flash} />
      ) : null
    ) : null;

  return (
    <div data-drawing-workspace className="fixed inset-x-0 bottom-0 top-[var(--cad-top,76px)] z-30 flex flex-col bg-[#565354] text-[12.5px] text-ink-700">
      {/* horní lišta */}
      <header className={cn("flex h-11 shrink-0 items-center gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-black/10 bg-white px-3 [scrollbar-width:none] [touch-action:pan-x] max-sm:gap-1.5 max-sm:px-2", !bar.files && "hidden")}>
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-brand max-sm:hidden" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <rect x="3" y="4" width="18" height="16" rx="1" />
          <path d="M3 15h18M13 15v5M6 8h6M6 11h4" />
        </svg>
        <p className="min-w-0 truncate text-[13px] font-semibold">
          {tr("Výkres")}{" "}<span className="font-normal text-ink-700/50">· {doc.name}</span>
        </p>
        {res && (
          <span className="hidden rounded-md bg-steel-100 px-2 py-0.5 font-mono text-[11px] text-ink-700/70 sm:inline">
            {res.sheet.name} · {res.scale} {tr("· ISO")}{" "}{opts.projection}
          </span>
        )}
        <div className="flex-1" />
        {sheets.length > 1 && (
          <TipBox tip={dwTip({ id: "exportSheets", label: tr("Listy k exportu") }, tr("PDF, DWG, DXF, SVG a Tisk: všechny listy výkresu, nebo jen aktivní list"))} className="flex shrink-0">
            <select
              data-export-sheets
              value={allSheets ? "all" : "active"}
              onChange={(e) => {
                const v = e.target.value === "all";
                setAllSheets(v);
                try {
                  localStorage.setItem("mn-cad-drawing-export-range", v ? "all" : "active");
                } catch (bug0) {
                  noteBug(bug0, "drawing-workspace.DrawingWorkspace.4");
                  /* nedostupné úložiště */
                }
              }}
              aria-label={tr("Listy k exportu")}
              title={tipsOn ? undefined : tr("Listy k exportu")}
              className="rounded-md border border-ink-700/15 bg-steel-100 px-1.5 py-1.5 text-[11.5px] text-ink-700/80 outline-none"
            >
              <option value="all">{tr("Všechny listy ({0})", sheets.length)}</option>
              <option value="active">{tr("Aktivní list")}</option>
            </select>
          </TipBox>
        )}
        <Btn primary onClick={exportPdf} disabled={!res} title={tr("PDF{0}", sheetsLabel)} tip={{ id: "pdf", label: tr("Export PDF") + sheetsLabel, why: WHY_RES }}>
          PDF
        </Btn>
        <NarrowExport items={narrowExports} />
        <span className="inline-flex shrink-0 items-stretch overflow-hidden rounded-md border border-ink-700/15 bg-white max-sm:hidden">
          <TipBox tip={dwTip({ id: "dwg", label: tr("Export DWG"), why: WHY_RES }, tr("DWG {0} – přímo do AutoCADu, ZWCADu, BricsCADu", DWG_VERSIONS.find((v) => v.id === dwgVer)?.hint ?? ""), !res)} className="flex">
            <button type="button" onClick={exportDwg} disabled={!res} title={tipsOn ? undefined : tr("DWG {0} – přímo do AutoCADu, ZWCADu, BricsCADu", DWG_VERSIONS.find((v) => v.id === dwgVer)?.hint ?? "")} className="px-3 py-1.5 text-[12.5px] font-medium hover:bg-steel-100 disabled:pointer-events-none disabled:opacity-40">
              DWG
            </button>
          </TipBox>
          <select
            value={dwgVer}
            onChange={(e) => {
              const v = e.target.value as DwgVersion;
              setDwgVer(v);
              try {
                localStorage.setItem("mn-cad-dwg-version", v);
              } catch (bug0) {
                noteBug(bug0, "drawing-workspace.DrawingWorkspace.5");
                /* ignore */
              }
            }}
            aria-label={tr("Verze DWG")}
            title={tr("Verze souboru DWG")}
            className="border-l border-ink-700/15 bg-steel-100 px-1.5 text-[11px] text-ink-700/80 outline-none"
          >
            {DWG_VERSIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </span>
        <Btn onClick={() => exportText("dxf")} disabled={!res} title={tr("DXF (AutoCAD R12, kóty jako objekty DIMENSION – po otevření je jde upravit) – otevře AutoCAD, ZWCAD, DraftSight, LibreCAD")} tip={{ id: "dxf", label: tr("Export DXF"), why: WHY_RES }} wide>
          DXF
        </Btn>
        <Btn onClick={() => exportText("svg")} disabled={!res} tip={{ id: "svg", label: tr("Export SVG"), why: WHY_RES }} wide>
          SVG
        </Btn>
        {bom?.length ? (
          <Btn onClick={() => exportText("csv")} tip={{ id: "bomCsv", label: tr("Kusovník CSV") }} wide>
            {tr("Kusovník CSV")}
          </Btn>
        ) : null}
        {/* automatizace / AI agent: systémový dialog tisku by ji zablokoval → stejné listy jako PDF bez dialogu */}
        <Btn onClick={() => (isAutomation() ? void exportPdf() : void printAll())} disabled={!res} tip={{ id: "print", label: tr("Tisk") + sheetsLabel, why: WHY_RES }} wide>
          {tr("Tisk")}
        </Btn>
        {onShare && (
          <>
            <div className="mx-1 h-6 w-px bg-ink-700/10 max-sm:hidden" />
            <TipBox tip={dwTip({ id: "share", label: tr("Sdílet odkazem") }, tr("Sdílet odkazem (WhatsApp, e-mail, Teams…) – příjemci se otevře rovnou výkres"))} className="flex shrink-0">
              <ShareCta
                compact
                onClick={() => {
                  if (dirty.current) persistNow(); // rozpracované razítko / poznámky do dokumentu ještě před vytvořením odkazu
                  onShare?.();
                }}
                title={tipsOn ? "" : tr("Sdílet odkazem (WhatsApp, e-mail, Teams…) – příjemci se otevře rovnou výkres")}
              />
            </TipBox>
          </>
        )}
        <div className="mx-1 h-6 w-px bg-ink-700/10 max-sm:hidden" />
        <Btn onClick={close} title={tr("Zpět do 3D (Esc)")} tip={{ id: "close", label: tr("Zavřít"), kbd: "Esc" }}>
          {tr("Zavřít")}
        </Btn>
      </header>
      {/* listy výkresu */}
      <div className={cn("flex h-8 shrink-0 items-end gap-1 max-sm:h-11 overflow-x-auto overflow-y-hidden border-b border-black/10 bg-[#dfe5eb] px-3 [scrollbar-width:none] [touch-action:pan-x]", !bar.tabs && "hidden")}>
        {sets.length > 1 && (
          <TipBox tip={dwTip({ id: "drawingSel", label: tr("Výkres dílu") }, tr("přepnutí mezi výkresy tohoto dílu / sestavy"))} className="mb-0.5 mr-1 flex shrink-0">
            <select data-drawing-select value={group} onChange={(e) => switchDrawing(e.target.value)} aria-label={tr("Výkres dílu")} title={tipsOn ? undefined : tr("Výkres dílu")} className="rounded border border-black/10 bg-white px-1.5 py-0.5 text-[12px] font-semibold text-ink-700 outline-none">
              {sets.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.name}
                </option>
              ))}
            </select>
          </TipBox>
        )}
        {(sheets.length ? sheets : [{ id: "main", name: sheetName }]).map((sh, i) => (
          <div key={sh.id} className={cn("group flex items-center gap-1 rounded-t-md border-x border-t px-3 py-1 text-[12px]", i === sheetIdx ? "relative top-px border-black/10 bg-white font-semibold" : "border-transparent text-ink-700/60 hover:bg-white/60")}>
            {rename?.i === i ? (
              <input
                data-sheet-rename
                autoFocus
                aria-label={tr("Název listu")}
                value={rename.v}
                onChange={(e) => editRename({ i, v: e.target.value })}
                onFocus={(e) => e.target.select()}
                onBlur={() => commitRename(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitRename(true);
                  if (e.key === "Escape") commitRename(false);
                }}
                className="w-28 rounded border border-brand bg-white px-1 py-0 text-[12px] font-normal outline-none ring-2 ring-brand/15"
              />
            ) : (
              <button type="button" onClick={() => switchSheet(i)} onDoubleClick={() => editRename({ i, v: i === sheetIdx ? sheetName : sh.name })} title={tr("Dvojklik = přejmenovat")}>
                {i === sheetIdx ? sheetName : sh.name}
              </button>
            )}
            <IssueBadge doc={doc} sheet={"issued" in sh ? sh : undefined} mid={mid} />
            {mid && "options" in sh && <OutdatedBadge od={sheetOutdated(doc, sh, mid)} />}
            {sheets.length > 1 && (
              <button type="button" title={tr("Odstranit list")} onClick={() => removeSheet(i)} data-tap="wide" className="hidden text-ink-700/40 hover:text-brand group-hover:inline">
                ×
              </button>
            )}
          </div>
        ))}
        <TipBox tip={dwTip({ id: "sheetAdd", label: tr("Přidat list"), why: tr("Výkres bez dokumentu výkresu nemá další listy.") }, undefined, !onDrawingsChange)} className="mb-0.5 shrink-0">
          <button type="button" onClick={addSheet} disabled={!onDrawingsChange} className="rounded px-2 py-0.5 text-[12px] text-ink-700/80 hover:bg-white/60 hover:text-brand disabled:pointer-events-none disabled:opacity-40" title={tipsOn ? undefined : tr("Přidat list")}>
            {tr("+ List")}
          </button>
        </TipBox>
        <TipBox tip={dwTip({ id: "drawingAdd", label: tr("Nový výkres"), why: tr("Výkres bez dokumentu výkresu nemá další listy.") }, tr("další výkres tohoto dílu se samostatnými listy („Výkres 2“…)"), !onDrawingsChange)} className="mb-0.5 shrink-0">
          <button type="button" data-drawing-add onClick={addDrawing} disabled={!onDrawingsChange} className="rounded px-2 py-0.5 text-[12px] text-ink-700/80 hover:bg-white/60 hover:text-brand disabled:pointer-events-none disabled:opacity-40" title={tipsOn ? undefined : tr("Nový výkres")}>
            {tr("+ Výkres")}
          </button>
        </TipBox>
        <span className="ml-auto pb-1 text-[11px] text-ink-700/80">
          {tr("List")}{" "}{sheetIdx + 1}/{Math.max(1, sheets.length)}
          {mid ? <span data-model-rev={mid.rev}>{" · "}{tr("model {0}", mid.rev)}</span> : null}
        </span>
        <BarMore bar={bar} close={close} />
      </div>
      {/* vydaný list ze starší revize modelu (vlna 22, bod 20) */}
      <StaleSheetBanner doc={doc} sheet={saved} mid={mid} onIssue={onDrawingsChange ? issueNow : undefined} onRecompute={onRecomputeAll} />
      {/* R15a na telefonu: plocha listu je úzká – pruh „Model se změnil“ přes celou šířku okna (na větší obrazovce je přes list) */}
      <TolStrip doc={doc} sheet={saved} out={out} anns={ann} run={onRunText} />
      {!autoRc && <OutdatedBanner strip od={od} busy={busy} onRecompute={onDrawingsChange ? () => recomputeNow("user") : undefined} />}
      {/* R15b: osiřelé kóty (geometrie po změně modelu zanikla) – červeně, „Připojit jinam“ / „Smazat“ */}
      <OrphanStrip
        items={orphans.map((x) => ({ id: x.ann.id, ref: attachRef(x), label: dimLabel(x.ann, x.was), view: annViewName(x.ann.view, opts), offer: orphanOffer(x) }))}
        picking={repickDim}
        onAttach={startRepick}
        onDelete={(id) => {
          setAnn((l) => freezeAnnNos(l).filter((x) => x.id !== id)); // vlna 25 kolo 5: id ostatních kót se nemění
          markDirty();
        }}
      />
      <ChangesBar items={chg ?? []} ann={ann} onPick={(id) => (id.startsWith("view:") ? (bsel.setSel([]), vsel.setSel(id.slice(5))) : (vsel.setSel(null), bsel.setSel([id])))} onDone={() => (setChg(undefined), markDirty())} />
      {/* list sestavy z kopie dílu starší než díl v záložce (22g, kolo 3) – kusovník a razítko ukazují údaje z vložení */}
      {staleCopies?.length ? (
        <div data-drawing-stale-copy={staleCopies.length} className="border-b border-[#f0c36d] bg-[#fff8e6] px-3 py-1.5 text-[11.5px] leading-snug text-[#7a5300]">
          ⚠ {tr("Kusovník listu ukazuje údaje z vložení – kopie dílů je starší než díl v záložce ({0}): {1}", staleCopies.length, staleCopies.map((c) => c.name).join(", "))}
          {onRecomputeAll ? (
            <button type="button" data-drawing-stale-copy-refresh className="ml-2 rounded border border-[#e0b050] bg-white px-2 py-0.5 text-[11px] hover:bg-[#fff1cc]" title={staleCopies.map((c) => c.why).join("\n")} onClick={onRecomputeAll}>
              {tr("Přepočítat vše")}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* vlna 27 (VM27-09): pás výkresu – pohledy, řezy, kóty, značky a list; pod ním co se má kliknout a volby nástroje */}
      <BarTools bar={bar}>
        <DrawingBar groups={barGroups} opts={opts} set={set} />
      </BarTools>
      <div data-tool-strip data-bezi={vt.tool || annTool ? "" : undefined} className="cad-okno-telo cad-dw-strip">
        {vt.tool ? (
          <ViewToolActive vt={vt} />
        ) : (
          <>
            {annTool === "dim" && (
              <>
                <div className="flex rounded-md bg-steel-100 p-0.5" title={tr("Druh délkové kóty (2 body, hrana)")}>
                  {(["auto", "aligned", "horizontal", "vertical"] as DimKind[]).map((k) => (
                    <button key={k} type="button" onClick={() => setDimKind(k)} className={cn("flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px]", dimKind === k ? "bg-white shadow-sm" : "text-ink-700/60")}>
                      <CadIcon name={DIM_ICON[k]} className="h-5 w-5" />
                      {k === "auto" ? tr("Auto") : k === "aligned" ? tr("Šikmá") : k === "horizontal" ? tr("Vodor.") : tr("Svislá")}
                    </button>
                  ))}
                </div>
                <div data-circ-kind className="flex items-center gap-1.5">
                  <span className="shrink-0 text-[11px] text-ink-700/55">{tr("Kružnice")}</span>
                  <div className="flex flex-1 rounded-md bg-steel-100 p-0.5" title={tr("Kóta kružnice / oblouku: Auto = kružnice průměrem Ø, oblouk poloměrem R; Shift při kliknutí volbu obrátí")}>
                    {(["auto", "diameter", "radius"] as CircKind[]).map((k) => (
                      <button key={k} type="button" onClick={() => setCircKind(k)} className={cn("flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px]", circKind === k ? "bg-white shadow-sm" : "text-ink-700/60")}>
                        <CadIcon name={CIRC_ICON[k]} className="h-5 w-5" />
                        {k === "auto" ? tr("Auto") : k === "diameter" ? tr("Ø průměr") : tr("R poloměr")}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            {annTool && (
              <div data-active-tool className="flex items-center gap-2">
                <span>
                  <strong className="text-brand">{tr("Aktivní nástroj:")}{" "}{ANN_TOOLS.find((t) => t.id === annTool)?.label ?? annTool}</strong> {tr("· Esc ukončí")}
                </span>
                <label className="flex shrink-0 items-center gap-1 text-ink-700/70" title={tr("Po vložení zůstat v nástroji (jinak se po jednom vložení vypne)")}>
                  <input type="checkbox" checked={repeatTool} onChange={(e) => setRepeatTool(e.target.checked)} /> {tr("opakovat")}
                </label>
              </div>
            )}
            <p data-tool-hint>
              {annTool ? (annTool === "detail" ? tr("Detail: 1. klik = střed, 2. klik = poloměr, 3. klik = umístění na listu ({0}/3).", annPts.length) : annTool === "dim" ? dimHint() : annTool === "note" || annTool === "gdt" || annTool === "weld" || annTool === "edge" ? tr("1. klik = kam šipka ukazuje, 2. klik = umístění. ({0}/2)", annPts.length) : annTool === "arclen" ? tr("Klikněte na oblouk v pohledu.") : annTool === "cloud" ? tr("1. klik = jeden roh, 2. klik = protější roh obláčku. ({0}/2)", annPts.length) : annTool === "cmark" ? tr("Klikněte na oblouk nebo kružnici v pohledu.") : annTool === "text" ? tr("Klikněte kamkoli na list – text se vloží do bloku nad razítkem.") : tr("Klikněte na místo ve výkresu.")) : tr("Klikněte na pohled, kótu nebo značku – otevře se nastavení. Vybraný pohled jde táhnout.")}
            </p>
            {annTool === "dim" && edgeVars.length > 1 && (
              <div className="flex items-center gap-1" data-dim-variants="">
                <span className="text-[11px] text-ink-700/60">{tr("Kóta dvou hran:")}</span>
                {edgeVars.map((x) => (
                  <button key={x.key} type="button" data-dim-variant={x.key} aria-pressed={edgeVar === x.key} onClick={() => setDimVar({ sel: JSON.stringify(dimSel), v: x.key })} className={`rounded border px-1.5 py-0.5 text-[11px] ${edgeVar === x.key ? "border-brand bg-brand/10 text-brand" : "border-ink-700/15 hover:bg-steel-100"}`}>
                    {x.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1">
        <div className="flex w-[296px] shrink-0 flex-col max-sm:contents">
        {!narrow && selWin}
        {/* nastavení (kolo 16, GUI16-02: na telefonu spodní list přes celou šířku, list výkresu pod ním přes celou šířku) */}
        <SheetAside onClose={() => setPanelOpen(false)} active={panelOpen} data-drawing-panel className={cn("min-h-0 flex-1 overflow-y-auto border-r border-black/10 bg-white", "max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:max-h-[58vh] max-sm:w-auto max-sm:rounded-t-2xl max-sm:border-r-0 max-sm:border-t max-sm:shadow-xl", !panelOpen && "max-sm:hidden")}>
          {onRunText && (
            <DrawingAutoPanel
              run={onRunText}
              // na telefonu panel zakrývá list – po dokončení se zavře a výsledek řekne hláška
              onSheet={(head) => {
                if (window.innerWidth >= 640) return;
                setPanelOpen(false);
                flash(head);
              }}
              assembly={doc.kind === "assembly"}
              ann={ann}
              generalRa={meta.roughness ?? ""}
              hasSheetEdits={ann.some((a) => !a.auto)}
              onTitle={() => document.querySelector("[data-title-block]")?.scrollIntoView({ block: "center" })}
            />
          )}
          <Section title={tr("Kóty a poznámky")}>
            <div className="mt-2">
              <button type="button" onClick={() => setCheckOpen((v) => !v)} className="w-full rounded-md border border-ink-700/15 px-2 py-1 text-[11.5px] hover:bg-steel-100">
                {checkOpen ? tr("Skrýt kontrolu kót") : tr("Kontrola kót – co chybí")}
              </button>
              {onRunText && (
                <button type="button" data-ref-open onClick={() => setRefOpen((v) => !v)} className={cn("mt-1 w-full rounded-md border px-2 py-1 text-[11.5px]", refSource(doc) && !refState(doc).ok ? "border-brand/50 bg-brand/5 font-semibold text-brand hover:bg-brand/10" : "border-ink-700/15 hover:bg-steel-100")}>
                  {refOpen ? tr("Skrýt kontrolu podle předlohy") : refSource(doc) && !refState(doc).ok ? tr("Kontrola podle předlohy – pracovní, neověřeno") : tr("Kontrola podle předlohy")}
                </button>
              )}
              {onRunText && <JobLinks />}
              {refOpen && onRunText && (
                <ReferencePanel
                  doc={doc}
                  run={onRunText}
                  onClose={() => setRefOpen(false)}
                  onShowAnn={(sheetId, annId) => {
                    refPick.current = annId;
                    if (saved?.id === sheetId) bsel.setSel([annId]);
                    else activeSheet.set(sheetId);
                  }}
                />
              )}
              {checkOpen && (
                // kontrola kót pro výrobu (vlna 22, bod 18): velikosti / polohy, „Přidat kótu“, funkční prvky – cad/dim-complete.ts
                <DimCheckPanel
                  doc={doc}
                  out={out}
                  base={res}
                  overlap={ovNote}
                  ann={ann}
                  opts={opts}
                  flash={flash}
                  focusId={dimFocus?.id ?? null}
                  onFocus={setDimFocus}
                  onRefind={onRefindMarks}
                  // v aktivní zakázce „Doplnit vše“ = přesně textový příkaz `výkres dokótovat` (zapíše se do deníku a přehrání dá
                  // tytéž kóty – A15 myší → NATIVNÍ; vlna 25 kolo 3)
                  addAll={onRunText && doc.job && !doc.job.ended ? () => void onRunText("výkres dokótovat").then((t) => flash(t.split("\n").find((l) => /^\s*(✓|✗|ℹ)/.test(l)) ?? tr("Kóty doplněny"))) : undefined}
                  onAdd={(made, all, off) => {
                    // vd1: celé poznámky po doplnění (i odebrané duplicitní kóty), odebrané vygenerované kóty do smartOff
                    setAnn((l) => (all ? all : [...l, ...made]));
                    if (off?.length) setOpts((o) => ({ ...o, smartOff: [...new Set([...(o.smartOff ?? []), ...off])] }));
                    markDirty();
                  }}
                  onAux={(aux) => set("aux", aux)}
                  onOverview={doc.kind === "assembly" ? (on) => set("overview", on || undefined) : undefined}
                >
                  <TolCheckBlock views={out?.views ?? []} ann={ann} opts={opts} />
                  <DimRulesBlock
                    doc={doc}
                    out={out}
                    ann={ann}
                    opts={opts}
                    onAux={(id, aux) => {
                      setAnn((l) => l.map((a) => (a.id === id ? patchAnn(a, { aux }) : a)));
                      markDirty();
                      flash(aux ? tr("Kóta dána do závorky – pomocná (R18b)") : tr("Závorka odebrána – kóta je funkční (R18a)"));
                    }}
                    onDrop={(id) => {
                      // vygenerovaná kóta nebo popis: klíč do smartOff, jinak by ji další přepočet vrátil
                      const auto = ann.find((a) => a.id === id)?.auto;
                      setAnn((l) => l.filter((a) => a.id !== id));
                      if (auto) setOpts((o) => ({ ...o, smartOff: [...new Set([...(o.smartOff ?? []), auto])] }));
                      markDirty();
                    }}
                  />
                  <CenterCheckBlock
                    views={out?.views ?? []}
                    ann={ann}
                    opts={opts}
                    onAdd={(made) => {
                      setAnn((l) => [...l, ...made]);
                      markDirty();
                      flash(tr("Přidáno značek středu: {0}", made.length));
                    }}
                  />
                </DimCheckPanel>
              )}
            </div>
            {ann.length > 0 && (
              <ul className="mt-2 max-h-44 space-y-0.5 overflow-y-auto">
                {ann.map((a, i) => (
                  <li key={a.id} data-ann-row={a.id} data-ann-selected={bsel.sel.includes(a.id) ? "1" : undefined} className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded px-1.5 py-0.5 text-[11.5px] hover:bg-steel-100", bsel.sel.includes(a.id) && "bg-blue-50 ring-1 ring-blue-300")}>
                    {/* řádek se zalomí: s tlačítkem „Tol.“ (vlna 24, C8) se pole do úzkého panelu nevešla – text kóty měl šířku 0
                        a seznam přetékal do strany (na mobilu vodorovný posuv v seznamu) */}
                    <span className="w-16 shrink-0 cursor-pointer text-ink-700/50" onClick={(e) => bsel.rowClick(a.id, e)} title={tr("Vybrat (Ctrl+klik přidá)")}>{tr(ANN_LABEL[a.type])}</span>
                    <span className="min-w-[3.5rem] flex-1 cursor-pointer truncate" onClick={(e) => bsel.rowClick(a.id, e)}>{a.type === "dim" ? `${dimSymbol(a)} ${a.view}` : a.type === "note" || a.type === "text" ? a.text : a.type === "roughness" ? a.ra : a.type === "gdt" ? `${GDT_LABEL[a.symbol]} ${a.value}${a.datum ? " " + a.datum : ""}` : a.type === "callout" ? a.lines.join(" · ") : a.type === "centerline" ? (a.mark ? tr("značka středu R{0}", String(Math.round(a.mark.r * 100) / 100).replace(".", ",")) : tr("osa souměrnosti")) : a.type === "datum" ? a.label : res ? annLabel(res.views, a) : ""}</span>
                    {(annState[a.id] ?? "ok") === "ok" && annMoved.has(a.id) && res && (
                      <button
                        type="button"
                        data-ann-flag="moved"
                        className="shrink-0 cursor-pointer text-amber-600"
                        title={tr("Kóta se po změně modelu přichytila ke změněné geometrii: zadáno {0}, na listu {1}. Kliknutím ji potvrdíte (uloží se nynější geometrie).", dimLabel(annMoved.get(a.id)!.ann, annMoved.get(a.id)!.was), dimLabel(annMoved.get(a.id)!.ann, annMoved.get(a.id)!.now))}
                        onClick={() => {
                          setAnn((l) => l.map((x) => (x.id === a.id && x.type === "dim" ? settleDim(res.views, x) : x)));
                          markDirty();
                        }}
                      >
                        ⚠
                      </button>
                    )}
                    {(annState[a.id] ?? "ok") !== "ok" && !(a.type === "dim" && annState[a.id] === "lost") && (
                      <span data-ann-flag={annState[a.id]} className="shrink-0 cursor-help text-amber-600" title={annState[a.id] === "noView" ? (a.type === "dim" ? tr("Pohled kóty není na listu – kóta se nekreslí.") : tr("Pohled, ke kterému se poznámka váže, není na listu.")) : tr("Hrana nebo kružnice, ke které se kóta váže, v pohledu není (model se změnil) – kreslí se podle uložených údajů. Zkontrolujte ji nebo ji vložte znovu.")}>
                        ⚠
                      </span>
                    )}
                    {a.type === "dim" && annState[a.id] === "lost" && (
                      // ztracená kóta: jedním klikem výběr nové geometrie (nástroj Kóta; další kóta tuto nahradí – id, tolerance a
                      // text zůstanou), jako „Vybrat plochu znovu“ u ztracené vazby sestavy (kolo 4 / 6)
                      <button
                        type="button"
                        data-ann-flag="lost"
                        data-dim-repick={a.id}
                        data-dim-repicking={repickDim === a.id ? "1" : undefined}
                        className={cn("shrink-0 cursor-pointer rounded border border-red-300 bg-white px-1 text-[10.5px] font-semibold text-red-700 hover:bg-red-50", repickDim === a.id && "ring-1 ring-blue-400")}
                        title={tr("Hrana nebo kružnice, ke které se kóta váže, v pohledu není (model se změnil). Kliknutím vyberete novou geometrii – kóta si ponechá id, toleranci i text.")}
                        onClick={() => startRepick(a.id, shortId(i, ann))}
                      >
                        {repickDim === a.id ? tr("⚠ vybírám…") : tr("⚠ Vybrat znovu")}
                      </button>
                    )}
                    {a.type === "dim" && (
                      <>
                        {(annState[a.id] ?? "ok") === "ok" && a.view !== "sheet" && onModelEdit && (
                          <button type="button" data-dim-value-open={a.id} onClick={() => editValue(a.id)} title={tr("Změnit rozměr – program se zeptá, jestli změnit i model (na listu dvojklik na kótu)")} aria-label={tr("Změnit rozměr")} className="shrink-0 rounded border border-ink-700/15 bg-white px-1 text-[11px] hover:border-brand/60 max-sm:min-h-8 max-sm:min-w-8">
                            ✎
                          </button>
                        )}
                        <input
                          value={a.suffix ?? ""}
                          placeholder={tr("H8 / ±0,1")}
                          title={tr("Tolerance nebo přípona kóty (zobrazí se za hodnotou)")}
                          aria-label={tr("Přípona kóty")}
                          onChange={(e) => {
                            const v = e.target.value;
                            setAnn((l) => l.map((x) => (x.id === a.id && x.type === "dim" ? { ...x, suffix: v } : x)));
                            markDirty();
                          }}
                          className="w-14 shrink-0 rounded border border-ink-700/15 px-1 py-0.5 font-mono text-[10.5px]"
                        />
                        <OffsetInput
                          value={shownOffset(a)}
                          title={offsetLabel(a)}
                          onCommit={(n) => {
                            setAnn((l) => l.map((x) => (x.id === a.id && x.type === "dim" ? withOffset(x, n) : x)));
                            markDirty();
                          }}
                        />
                      </>
                    )}
                    <AnnFitRev
                      a={a}
                      res={res}
                      revisions={meta.revisions ?? []}
                      onChange={(next) => {
                        // kolo 16 (drwm, GUI16-01): delší text (tolerance) se odsune bez překryvu – jako `výkres tolerance`
                        const r = relayoutEdited(res, ann.map((x) => (x.id === a.id ? next : x)), a.id, opts);
                        setAnn(r.anns);
                        if (r.moved || r.others) flash(((r.moved ? movedText(r.moved) : "") + othersText(r.others)).replace(/^ · /, ""));
                        markDirty();
                      }}
                    />
                    <button
                      type="button"
                      title={tr("Smazat")}
                      onClick={() => {
                        setAnn((l) => freezeAnnNos(l).filter((_, k) => k !== i)); // vlna 25 kolo 5: id ostatních kót se nemění
                        if (a.auto || a.covers) setOpts((o) => smartKeys(o, a.auto ? [a.auto] : [], a.covers ?? []) as DrawingOptions);
                        markDirty();
                      }}
                      className="text-ink-700/40 hover:text-brand"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {ann.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAnn([]);
                  if (ann.some((a) => a.auto)) setOpts((o) => ({ ...o, smartOff: ann.flatMap((a) => (a.auto ? [a.auto] : [])) }));
                  markDirty();
                }}
                className="mt-1 text-[11px] text-ink-700/50 hover:text-brand"
              >
                {tr("Smazat vše (")}{ann.length})
              </button>
            )}
          </Section>
          <Section title={tr("List")}>
            <Row label={tr("Formát")}>
              <select className={inputCls} aria-label={tr("Formát listu")} value={opts.sheet} onChange={(e) => set("sheet", e.target.value as DrawingOptions["sheet"])}>
                <option value="auto">{tr("Automaticky")}</option>
                {(["A4", "A3", "A2", "A1", "A0"] as SheetName[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Row>
            <Seg value={opts.orientation} onChange={(v) => set("orientation", v)} options={[{ v: "landscape", l: tr("Na šířku") }, { v: "portrait", l: tr("Na výšku") }]} />
            <Check checked={!!opts.balance} onChange={(v) => set("balance", v || undefined)}>
              <span data-balance>{tr("Pohledy vyváženě po ploše listu")}</span>
            </Check>
            <Row label={tr("Měřítko")}>
              <select className={inputCls} value={scaleValue} onChange={(e) => set("scale", e.target.value === "auto" ? "auto" : Number(e.target.value))}>
                <option value="auto">{tr("Automaticky")}</option>
                {STANDARD_SCALES.map((s) => (
                  <option key={s} value={String(s)}>
                    {scaleLabel(s)}
                  </option>
                ))}
              </select>
            </Row>
            <Row label={tr("Promítání")}>
              <Seg value={opts.projection} onChange={(v) => set("projection", v)} options={[{ v: "E", l: tr("ISO E (EU)") }, { v: "A", l: tr("ISO A (US)") }]} />
            </Row>
          </Section>

          <Section title={tr("Pohledy")}>
            <div className="grid grid-cols-2 gap-1">
              {(["front", "top", "left", "right", "back", "bottom", "iso"] as (ViewKey | "iso")[]).map((k) => (
                <Check key={k} checked={opts.views[k]} onChange={(v) => setView(k, v)} disabled={k === "front"} data={k}>
                  {tr(VIEW_LABEL[k])}
                </Check>
              ))}
            </div>
            {onRunText && (
              // vlna 26 (AU26-12): menší 3D náhled s měřítkem do volného místa listu – týž příkaz jako agent
              <button type="button" data-w26-iso onClick={() => void onRunText("výkres náhled auto").then((t) => flash(t.split("\n").find((l) => /^\s*(✓|✗|→)/.test(l))?.trim() ?? tr("3D náhled umístěn")))} className="w-full rounded-md border border-ink-700/15 px-2 py-1 text-[11.5px] hover:bg-steel-100 max-sm:min-h-[40px]">
                {tr("Menší 3D náhled do volného místa")}
              </button>
            )}
            {onRunText && (
              // vlna 26 (V26-01): posun všech pohledů naráz – týž příkaz `výkres skupina dx dy`, který počítá Výkres auto
              <Row label={tr("Posun všech pohledů")}>
                <span className="flex gap-1">
                  {([["←", -5, 0, tr("Posunout pohledy vlevo o 5 mm")], ["→", 5, 0, tr("Posunout pohledy vpravo o 5 mm")], ["↑", 0, -5, tr("Posunout pohledy nahoru o 5 mm")], ["↓", 0, 5, tr("Posunout pohledy dolů o 5 mm")]] as const).map(([t, dx, dy, tip]) => (
                    <button
                      key={t}
                      type="button"
                      data-w26-shift={`${dx} ${dy}`}
                      title={tip}
                      aria-label={tip}
                      onClick={() => void onRunText(`výkres skupina ${(opts.viewShift?.[0] ?? 0) + dx} ${(opts.viewShift?.[1] ?? 0) + dy}`).then((r) => flash(r.split("\n").find((l) => /^\s*(✗|⚠|→)/.test(l))?.trim() ?? tr("Pohledy posunuté")))}
                      className="min-h-8 min-w-8 rounded-md border border-ink-700/15 text-[13px] hover:bg-steel-100"
                    >
                      {t}
                    </button>
                  ))}
                </span>
              </Row>
            )}
            <Row label={tr("Otočení hlavního pohledu")}>
              <Seg
                value={String(opts.rotation ?? 0) as `${ViewRotation}`}
                onChange={(v) => set("rotation", Number(v) as ViewRotation)}
                options={(["0", "90", "180", "270", "1000"] as const).map((v) => ({ v, l: v === "1000" ? tr("Bokem") : `${v}°` }))}
              />
            </Row>
            <p className="-mt-1 text-[10.5px] leading-snug text-ink-700/50">{tr("Otočí hlavní pohled po směru hodin a s ním celé promítání – soustružený díl tak může ležet osou vodorovně.")}</p>
          </Section>

          <Section title={tr("Řez A–A")}>
            <Check
              checked={!!opts.section}
              onChange={(v) => set("section", v ? sectionAt("XZ", centerOf("XZ")) : null)}
            >
              {tr("Zobrazit řez se šrafováním")}
            </Check>
            {opts.section && (
              <>
                <Seg
                  value={opts.section.plane}
                  onChange={(p) => set("section", sectionAt(p, centerOf(p), opts.section!.kind))}
                  options={[
                    { v: "XZ", l: tr("XZ (čelní)") },
                    { v: "YZ", l: tr("YZ (boční)") },
                    { v: "XY", l: tr("XY (vodor.)") },
                  ]}
                />
                <Seg
                  value={opts.section.kind ?? "full"}
                  onChange={(k) => set("section", { ...opts.section!, kind: k })}
                  options={[
                    { v: "full", l: tr("Celý řez") },
                    { v: "half", l: tr("Poloviční řez") },
                  ]}
                />
                <Check checked={!!opts.sectionIn} onChange={(v) => set("sectionIn", v ? ({ XZ: "front", YZ: "left", XY: "top" } as const)[opts.section!.plane as "XZ" | "YZ" | "XY"] : undefined)}>
                  <span data-w26-section-in>{tr("Kreslit řez místo pohledu ze stejného směru")}</span>
                </Check>
                <Row label={tr("Poloha roviny")}>
                  <NumInput value={opts.section.offset} onChange={(n) => set("section", { ...opts.section!, offset: n })} suffix="mm" />
                </Row>
                <p data-section-pos className="-mt-1 text-[10.5px] leading-snug text-ink-700/50">
                  {opts.section.normal ? tr("Odsazení podél normály roviny jako u skici: {0}", sectionText(opts.section)) : tr("Starší řez – odsazení je souřadnice na ose: {0}", sectionText(opts.section))}
                </p>
                {opts.section.kind === "half" && <p className="text-[10.5px] leading-snug text-ink-700/50">{tr("Polovina pohled, polovina řez – dělí je osa souměrnosti (u soustružených dílů osa rotace).")}</p>}
              </>
            )}
          </Section>

          <ViewToolsSection opts={opts} set={set} />

          <Section title={tr("Zobrazení a kóty")}>
            <Check checked={opts.hidden} onChange={(v) => set("hidden", v)}>
              {tr("Skryté hrany (čárkovaně)")}
            </Check>
            {opts.hidden && (
              <Check checked={!!opts.hiddenInSections} onChange={(v) => set("hiddenInSections", v)}>
                <span data-hidden-sections>{tr("Skryté hrany i v pohledech s řezem (jinak se tam nekreslí)")}</span>
              </Check>
            )}
            <Check checked={opts.centerLines} onChange={(v) => set("centerLines", v)}>
              {tr("Osy děr a válců")}
            </Check>
            {hasSprings && (
              <Check checked={opts.springs === "full"} onChange={(v) => set("springs", v ? "full" : "simple")}>
                <span data-springs-full>{tr("Pružiny plným tvarem (pomalé – jinak zjednodušeně podle ISO 2162-1)")}</span>
              </Check>
            )}
            <Row label={tr("Kóty")}>
              <Seg value={opts.dimensions} onChange={(v) => set("dimensions", v)} options={[{ v: "smart", l: tr("Chytré kóty") }, { v: "none", l: tr("Žádné") }, { v: "overall", l: tr("Celkové") }, { v: "auto", l: tr("Auto + Ø") }]} />
            </Row>
            {opts.dimensions === "smart" && (
              <div data-smart-dims className="-mt-0.5 mb-1.5 flex items-center gap-1.5">
                <Seg value={opts.dimStyle ?? "chain"} onChange={(v) => set("dimStyle", v)} options={[{ v: "chain", l: tr("řetězově") }, { v: "baseline", l: tr("od základny") }]} />
                <button type="button" onClick={regenSmart} disabled={!smart} title={tr("Nahradí jen vygenerované kóty – vlastní kóty a poznámky zůstanou")} className="shrink-0 rounded-md border border-ink-700/15 px-2 py-1 text-[11px] hover:bg-steel-100 disabled:opacity-40">
                  {tr("Přegenerovat kóty")}
                </button>
              </div>
            )}
            {opts.dimensions === "smart" && <SmartDimsExtra opts={opts} set={set} />}
            <p className="-mt-1 mb-1.5 text-[10.5px] leading-snug text-ink-700/50">{tr("Auto + Ø je jen pomocný základ: funkční kóty, tolerance (H8, ±0,1) a drsnosti doplňte ručně. „Kontrola kót“ v sekci Kóty a poznámky ukáže, co chybí.")}</p>
            {bom?.length ? (
              <Check checked={showBom} onChange={(v) => set("bomTable", v)}>
                {tr("Kusovník nad razítkem (")}{bom.length} {tr("pol.)")}
              </Check>
            ) : null}
            {balloons?.length ? (
              <Check checked={opts.balloons !== false} onChange={(v) => set("balloons", v)}>
                {tr("Pozice komponent – balónky (")}{balloons.length})
              </Check>
            ) : null}
            {/* pozice po pohledech, zámek, umístění kusovníku, překryvy listu (vlna 22, bod 17) */}
            {balloons?.length || bom?.length ? <PositionsPanel res={res} out={out} opts={opts} set={set} showMarkers={showOv} onShowMarkers={setShowOv} hasBom={!!bom?.length && showBom} level={bomAt ? levelOf(opts, bomLevel) : undefined} onLevel={setLevel} /> : null}
            {genEditCount(opts.genEdit) > 0 && (
              // vygenerované kóty celkových rozměrů a pozice skryté (Delete) nebo posunuté výběrem na listu
              <button type="button" data-gen-restore onClick={() => set("genEdit", undefined)} title={tr("Vrátí vygenerované kóty celkových rozměrů a pozice na výchozí místo – i skryté klávesou Delete")} className="mb-1.5 rounded-md border border-ink-700/15 px-2 py-1 text-[11px] hover:bg-steel-100">
                {tr("Obnovit vygenerované kóty a pozice ({0})", genEditCount(opts.genEdit))}
              </button>
            )}
            <Check checked={!!opts.holeTable} onChange={(v) => set("holeTable", v)}>
              {tr("Tabulka děr (X, Y, Ø v půdorysu)")}
            </Check>
            <Check checked={!!opts.springTable} onChange={(v) => set("springTable", v)}>
              {tr("Tabulka údajů pružiny (EN ISO 2162-2)")}
            </Check>
            {doc.features.some(isTubeF) && (
              <Check checked={opts.tubeTable !== false} onChange={(v) => set("tubeTable", v)}>
                {tr("Tabulka trubky (ohyby, délka, konce)")}
              </Check>
            )}
            {hasGears && (
              <Check checked={opts.gearTable !== false} onChange={(v) => set("gearTable", v)}>
                {tr("Tabulka ozubení (modul, z, průměry, W, M)")}
              </Check>
            )}
            {/* U7 (w24r4-ux2): na list se vejdou tabulky prvních kol – ostatní vypíše tlačítko (hláška listu na ně odkazuje) */}
            {gearCount > GEAR_TABLES_MAX && <GearTablesAll doc={doc} n={gearCount} />}
          </Section>

          {onRunText && (
            // vlna 26 (N19-19a): technické podmínky dílu / sestavy – zápis do modelu, tabulka na listu
            <Section title={tr("Technické podmínky")}>
              <TechPanel doc={doc} run={onRunText} />
              {techMarks(doc).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {!opts.techOnly && (
                    <Check checked={opts.techTable !== false && opts.techPlace !== "sheet" && !!(res?.techTable || opts.techTable)} onChange={(v) => void onRunText(`výkres podmínky ${v ? "ano" : "ne"}`)}>
                      {tr("Tabulka na tomto listu")}
                    </Check>
                  )}
                  {!opts.techOnly && opts.techPlace !== "sheet" && (
                    <button type="button" data-tech-sheet title={tr("Kontrolní tabulka na vlastním listu, i s místem pro výsledek a podpis")} onClick={() => void onRunText("výkres podmínky list").then((t) => flash(t.split("\n").find((l) => /^\s*(✓|✗|→)/.test(l))?.trim() ?? tr("List přidán")))} className="flex min-h-8 items-center gap-1.5 rounded-md border border-ink-700/15 px-2 py-1 text-[12px] hover:bg-steel-100">
                      <CadIcon name="techCond" className="h-5 w-5" />
                      {tr("Na samostatný list")}
                    </button>
                  )}
                </div>
              )}
            </Section>
          )}
          <Section title={tr("Detailní pohledy")}>
            {(opts.details ?? []).length === 0 && <p className="text-[11px] text-ink-700/50">{tr("Nástroj „Detail“ (L): střed, poloměr, umístění.")}</p>}
            {(opts.details ?? []).map((d) => (
              <div key={d.id} className="flex items-center gap-2 py-0.5 text-[12px]">
                <span className="w-6 font-semibold">{d.label}</span>
                <span className="text-ink-700/55">{tr(VIEW_LABEL[d.view as ViewKey] ?? d.view)}</span>
                <select
                  className="ml-auto rounded border border-ink-700/15 bg-white px-1 py-0.5 text-[11.5px]"
                  value={String(d.scale)}
                  onChange={(e) => set("details", (opts.details ?? []).map((x) => (x.id === d.id ? { ...x, scale: Number(e.target.value), at: undefined } : x)))}
                >
                  {STANDARD_SCALES.filter((x) => x >= 1).map((x) => (
                    <option key={x} value={String(x)}>
                      {scaleLabel(x)}
                    </option>
                  ))}
                </select>
                <button type="button" title={tr("Smazat detail")} onClick={() => set("details", (opts.details ?? []).filter((x) => x.id !== d.id))} className="text-ink-700/40 hover:text-brand">
                  ×
                </button>
              </div>
            ))}
          </Section>

          <ModelsSection doc={doc} models={opts.models ?? []} onChange={(m) => set("models", m)} flash={flash} />

          <Section title={tr("Razítko")}>
            <span data-title-block />
            {/* šablona, logo, firma, všechna pole a nepředepsané tolerance (drawing-title-panel.tsx – jako výkres razítko …) */}
            <div className="contents" onFocus={(e) => isTextField(e.target) && fieldSess.begin()} onBlur={(e) => isTextField(e.target) && endField()}>
            <TitleBlockSection meta={meta} setM={setM} persistProps={persistProps} onMaterialChange={onMaterialChange} materialDoc={onMaterialChange && doc.kind !== "assembly" && doc.kind !== "draft" ? doc : undefined} assembly={doc.kind === "assembly"} flash={flash} sheetKey={saved?.id ?? String(sheetIdx)} docTemplates={doc.titleTemplates} onDocTemplates={onTitleTemplates} />
            </div>
            <Row label={tr("Opracování hran")}>
              <TextInput value={meta.edges ?? ""} onChange={(v) => setM({ edges: v })} placeholder={tr("např. srazit 0,5×45°")} />
            </Row>
            <Row label={tr("Poznámka v patičce")}>
              <TextInput value={meta.note ?? ""} onChange={(v) => setM({ note: v, noteBy: "user" })} placeholder={tr("např. Nekótované rozměry dle 3D modelu (STEP)")} />
            </Row>
            {(() => {
              // nenápadná rada (vlna 23, R6): člověk smí víc, agent ne – nad razítkem strojařsky nejvýš 5 krátkých řádků
              const lines = linesOf(freeTextLines({ drawings: [{ id: "", name: "", options: {}, meta: meta as unknown as Record<string, unknown>, annotations: ann }] }, [0]));
              return lines > NOTE_MAX_LINES ? (
                <p className="-mt-0.5 mb-1 text-[10.5px] leading-snug text-ink-700/45" data-notes-hint={lines}>
                  {tr("Rada: nad razítkem je {0} řádků textu – strojařsky stačí {1} krátkých; údaje (tepelné zpracování, tvrdost, povrch, hrany, tolerance, drsnost) patří do razítka, popis plochy k ploše odkazem.", lines, NOTE_MAX_LINES)}
                </p>
              ) : null;
            })()}
            <p className="-mt-0.5 mb-1.5 text-[10.5px] leading-snug text-ink-700/50">
              {tr("Výrobní požadavky ani poznámky se na výkres nedoplňují automaticky – uvedou se jen vyplněné.")}{" "}
              {!meta.tolerance && !meta.edges && !meta.note && (
                <button type="button" className="text-brand underline-offset-2 hover:underline" onClick={() => setM({ tolerance: "ISO 2768-mK", edges: "srazit 0,5×45°", note: tr("Nekótované rozměry dle 3D modelu (STEP)") })}>
                  {tr("Doplnit obvyklé (ISO 2768-mK, hrany 0,5×45°, poznámka k modelu)")}
                </button>
              )}
            </p>
          </Section>

          <Section title={tr("Tabulka revizí")}>
            {(meta.revisions ?? []).map((r, i) => (
              <div key={i} className="mb-1.5 rounded border border-ink-700/10 p-1.5">
                <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-1">
                  <TextInput value={r.rev} placeholder="A" onChange={(v) => setM({ revisions: (meta.revisions ?? []).map((x, k) => (k === i ? { ...x, rev: v } : x)), ...(meta.revision === r.rev ? { revision: v } : {}) })} />
                  <TextInput value={r.date} placeholder="datum" onChange={(v) => setM({ revisions: (meta.revisions ?? []).map((x, k) => (k === i ? { ...x, date: v } : x)) })} />
                  <TextInput value={r.author ?? ""} placeholder="kreslil" onChange={(v) => setM({ revisions: (meta.revisions ?? []).map((x, k) => (k === i ? { ...x, author: v } : x)) })} />
                </div>
                <div className="mt-1 flex gap-1">
                  <TextInput value={r.note} placeholder={tr("popis změny")} onChange={(v) => setM({ revisions: (meta.revisions ?? []).map((x, k) => (k === i ? { ...x, note: v } : x)) })} />
                  <button type="button" title={tr("Smazat revizi")} onClick={() => { const rest = (meta.revisions ?? []).filter((_, k) => k !== i); setM({ revisions: rest, ...(meta.revision === r.rev ? { revision: rest[rest.length - 1]?.rev ?? "" } : {}) }); }} className="px-1 text-ink-700/40 hover:text-brand">
                    ×
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                const list: RevisionItem[] = meta.revisions ?? [];
                const next = String.fromCharCode(65 + Math.min(25, list.length));
                setM({ revisions: [...list, { rev: next, date: new Date().toLocaleDateString(cadLocale()), note: "", author: meta.author ?? "" }], revision: next });
              }}
              className="w-full rounded border border-dashed border-ink-700/25 py-1 text-[12px] hover:border-brand hover:text-brand"
            >
              {tr("+ Přidat revizi")}
            </button>
            {/* vydání listu: písmeno revize + revize modelu (text `výkres vydat`) */}
            <IssueSection doc={doc} sheet={sheetDoc()} mid={mid} onIssue={onDrawingsChange ? issueNow : undefined} onWithdraw={onDrawingsChange ? withdrawNow : undefined} />
          </Section>
          <FitsSection opts={opts} set={set} meta={meta} setMeta={setM} />
          <p className="px-4 pb-5 text-[11px] leading-relaxed text-ink-700/45">
            {tr("DWG se ukládá přímo v prohlížeči (vrstvy OBRYS/SKRYTE/OSY/KOTY, typy a tloušťky čar, verze AutoCAD 2000–2018+). DXF je ve formátu AutoCAD R12 pro starší a open-source programy (LibreCAD, QCAD).")}
          </p>
        </SheetAside>
        </div>

        {/* náhled listu */}
        <main
          ref={canvas}
          data-sheet
          data-views={viewsAttr}
          data-sheet-format={res ? `${res.sheet.name} ${res.scale}` : undefined}
          data-stacks={res?.stacks ? JSON.stringify(res.stacks) : undefined}
          className={cn("relative min-w-0 flex-1 touch-none select-none overflow-hidden", annTool || vt.tool ? "cursor-crosshair" : "cursor-default")}
          onPointerDown={(e) => {
            if (vt.tool && e.button === 0) {
              e.preventDefault();
              const q = toSheet(e);
              if (q) vt.click(q);
              return;
            }
            if (annTool && e.button === 0) {
              e.preventDefault(); // nebrat fokus formuláři poznámky, který se při kliku otevře
              void onCanvasClick(e);
              return;
            }
            if (vsel.down(e, toSheet(e))) return; // vlna 27: tažení vybraného pohledu
            if (bsel.down(e)) return; // levé tlačítko na papíře: výběr / okno / posun poznámek
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
          }}
          onPointerMove={(e) => {
            if (vsel.move(e, toSheet(e))) return;
            if (bsel.move(e)) return;
            const d = drag.current;
            if (d) setViewTf((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
            if (vt.tool) vt.move(toSheet(e));
            if (annTool === "dim") {
              const q = toSheet(e);
              const r = canvas.current?.getBoundingClientRect();
              setCursor(q && r ? { q, x: e.clientX - r.left, y: e.clientY - r.top, shift: e.shiftKey } : null);
            } else if (annTool) {
              const q = toSheet(e);
              setHover(q ? snap(q) : null);
            }
          }}
          onPointerLeave={() => {
            setHover(null);
            setCursor(null);
          }}
          onPointerUp={(e) => {
            drag.current = null;
            if (vt.tool) vt.release(toSheet(e));
            if (vsel.up(e)) return;
            bsel.up(e);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onDoubleClick={annTool || vt.tool ? undefined : () => (bsel.sel.length === 1 && editValue(bsel.sel[0]) ? undefined : fit())}
        >
          <div className="absolute inset-0 opacity-[0.18]" style={{ backgroundImage: "radial-gradient(circle,#fff 1px,transparent 1px)", backgroundSize: "22px 22px" }} />
          {res && (
            <div
              data-sheet-grey={od && !autoRc ? "1" : undefined}
              className={cn("absolute left-0 top-0 origin-top-left bg-white shadow-[0_18px_60px_rgba(0,0,0,.45)] [&>svg]:block [&>svg]:h-full [&>svg]:w-full", od && !autoRc && "opacity-60 grayscale")}
              style={{ width: res.sheet.w * view.z, height: res.sheet.h * view.z, transform: `translate(${view.x}px,${view.y}px)` }}
              dangerouslySetInnerHTML={{ __html: (out ?? res).svg }}
            />
          )}
          {/* R15a: model se změnil – výrazný pruh přes horní okraj listu a zešedlý, označený list */}
          {!autoRc && <OutdatedMark od={od} />}
          {!autoRc && <OutdatedBanner od={od} busy={busy} onRecompute={onDrawingsChange ? () => recomputeNow("user") : undefined} />}
          {/* překryv: rozpracovaná kóta/poznámka a přichycený bod */}
          {res && annTool && annTool !== "dim" && (
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`}>
              {annPts.map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r={1.6 / Math.max(0.3, view.z / 3)} fill="#E03930" />
              ))}
              {hover && <circle cx={hover[0]} cy={hover[1]} r={1.4 / Math.max(0.3, view.z / 3)} fill="none" stroke="#f59e0b" strokeWidth={0.5 / Math.max(0.3, view.z / 3)} />}
              {annPts.length > 0 && hover && <polyline points={[...annPts, hover].map((p) => p.join(",")).join(" ")} fill="none" stroke="#E03930" strokeWidth={0.35 / Math.max(0.3, view.z / 3)} strokeDasharray="1.2 0.8" />}
            </svg>
          )}
          {res && <ViewToolsOverlay vt={vt} res={res} tf={view} />}
          {showOv && <OverlapMarkers out={out} tf={view} />}
          {spotNow && res && <SheetSpots spot={spotNow.spot} sheetId={saved?.id} tf={view} w={res.sheet.w} h={res.sheet.h} />}
          {res && checkOpen && dimFocus && (
            // panel „Co chybí“: zvýrazněná entita chybějící položky (vlna 24, K1-6)
            <svg data-dim-focus={dimFocus.id} data-dim-focus-view={dimFocus.view} className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`}>
              <rect x={dimFocus.box[0][0]} y={dimFocus.box[0][1]} width={Math.max(1, dimFocus.box[1][0] - dimFocus.box[0][0])} height={Math.max(1, dimFocus.box[1][1] - dimFocus.box[0][1])} fill="rgba(245,158,11,.18)" stroke="#f59e0b" strokeWidth={Math.max(0.35, 2 / view.z)} strokeDasharray={`${4 / view.z} ${2 / view.z}`} />
            </svg>
          )}
          {bsel.overlay}
          {res && !!chg?.length && (
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`}>
              <ChangeMarks items={chg} res={res} ann={ann} px={1 / view.z} />
            </svg>
          )}
          {res && vsel.overlay && (
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`}>
              {vsel.overlay}
            </svg>
          )}
          {bsel.hint}
          {res && lostGeom && (
            <svg data-dim-lost className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`} fontFamily="Roboto, Arial, Helvetica, sans-serif">
              <GeomOverlay g={lostGeom} color="#dc2626" width={Math.max(0.35, 1.5 / view.z)} />
            </svg>
          )}
          {/* nástroj Kóta: vybraná geometrie (červeně), co by se vybralo pod kurzorem (oranžově) a náhled kóty */}
          {res && annTool === "dim" && (
            <svg data-dim-overlay className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * view.z} height={res.sheet.h * view.z} style={{ transform: `translate(${view.x}px,${view.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`} fontFamily="Roboto, Arial, Helvetica, sans-serif">
              {dimSel.map((x, i) => (
                <PickMark key={i} pick={pickSheet(x)} color="#E03930" px={1 / view.z} />
              ))}
              {dimHover?.target && <PickMark pick={dimHover.target} color="#f59e0b" px={1 / view.z} hover />}
              {dimHover?.center && dimHover.target?.kind === "point" && (
                // B07b: uchopení středu – vlastní značka (kříž v kroužku)
                <g data-dim-center stroke="#0ea5e9" strokeWidth={1.4 / view.z} fill="none">
                  <circle cx={dimHover.target.p[0]} cy={dimHover.target.p[1]} r={7 / view.z} />
                  <path d={`M${dimHover.target.p[0] - 10 / view.z} ${dimHover.target.p[1]}H${dimHover.target.p[0] + 10 / view.z}M${dimHover.target.p[0]} ${dimHover.target.p[1] - 10 / view.z}V${dimHover.target.p[1] + 10 / view.z}`} />
                </g>
              )}
              {dimHover?.rubber && <polyline points={dimHover.rubber.map((q) => q.join(",")).join(" ")} fill="none" stroke="#E03930" strokeWidth={1 / view.z} strokeDasharray={`${4 / view.z} ${3 / view.z}`} />}
              {dimHover?.preview && (
                <g data-dim-preview opacity={0.85}>
                  <GeomOverlay g={dimHover.preview} color="#E03930" width={Math.max(LAYER_STYLE.dim.w, 1 / view.z)} />
                </g>
              )}
            </svg>
          )}
          {annTool === "dim" && cursor && dimHover?.label && (
            <div data-dim-hover className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11.5px] text-white shadow-lg" style={{ left: cursor.x + 16, top: cursor.y + 18 }}>
              {dimHover.label}
            </div>
          )}
          {!res && !error && (
            <div className="absolute inset-0 grid place-items-center text-white/80">
              <div className="text-center">
                <span className="mx-auto block h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                <p className="mt-3 text-[13px]">{tr("Promítám pohledy…")}</p>
              </div>
            </div>
          )}
          {error && (
            <div className="absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-lg bg-brand px-4 py-2 text-[13px] text-white shadow-lg">
              {error}
              {!busy && (
                <button type="button" data-drawing-again className="ml-3 rounded border border-white/60 px-2 py-0.5 font-semibold hover:bg-white/15" onPointerDown={(e) => e.stopPropagation()} onClick={() => (setError(null), setAgain((n) => n + 1))}>
                  {tr("Promítnout znovu")}
                </button>
              )}
            </div>
          )}
          {res?.issues?.some((i) => i.kind === "sheet-fit") && opts.scale !== "auto" && (
            // Q-U12d (vlna 24): ruční měřítko, ve kterém se pohledy nevejdou (překryjí razítko / kóty) – přeskládat jedním klikem
            <div data-fit-warning className="absolute left-1/2 top-4 z-10 flex max-w-[92%] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-[12px] text-amber-900 shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
              <span>{tr("Pohledy se v měřítku {0} nevejdou – překryly by razítko nebo kóty.", scaleLabel(opts.scale))}</span>
              <button type="button" data-fit-fix="scale" onClick={() => set("scale", "auto")} className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700">
                {tr("Měřítko podle listu")}
              </button>
              {opts.sheet !== "auto" && (
                <button type="button" data-fit-fix="sheet" onClick={() => set("sheet", "auto")} className="rounded-md border border-amber-600 bg-white px-2 py-1 font-semibold text-amber-800 hover:bg-amber-50">
                  {tr("Větší formát")}
                </button>
              )}
            </div>
          )}
          <Toast text={toast} />

          {narrow && selWin && (
            <div
              className="contents"
              data-dw-telefon
              // klepnutí v okně nesmí dojít až k listu (vybralo by jiné místo a okno zavřelo)
              onPointerDown={(e) => e.stopPropagation()}
              onPointerMove={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onPointerCancel={(e) => e.stopPropagation()}
            >
              {selWin}
            </div>
          )}
          <PanelOpenButton open={panelOpen} onOpen={() => setPanelOpen(true)} />
          {/* zoom */}
          <div data-drawing-zoom className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-white/95 p-1 text-ink-700 shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
            <ZoomBtn tip={dwTip({ id: "zoomOut", label: tr("Oddálit") })} onClick={() => setViewTf((v) => zoomAt(v, 1 / 1.25, canvas.current))}>−</ZoomBtn>
            <span className="w-12 text-center text-[11.5px] tabular-nums text-ink-700/70">{Math.round((view.z / 3.78) * 100)} %</span>
            <ZoomBtn tip={dwTip({ id: "zoomIn", label: tr("Přiblížit") })} onClick={() => setViewTf((v) => zoomAt(v, 1.25, canvas.current))}>+</ZoomBtn>
            <TipBox tip={dwTip({ id: "fitSheet", label: tr("Celý list"), kbd: "F" }, tr("Přizpůsobit (F)"))} className="flex">
              <button type="button" className="rounded-md px-2 py-1 text-[11.5px] font-medium hover:bg-steel-100" onClick={fit} title={tipsOn ? undefined : tr("Přizpůsobit (F)")}>
                {tr("Celý list")}
              </button>
            </TipBox>
          </div>

          {/* stavový řádek */}
          <div data-drawing-status className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2 text-[11.5px] tabular-nums max-sm:bottom-auto max-sm:right-3 max-sm:top-2">
            <span className="rounded-full bg-white/90 px-3 py-1 text-ink-700/70">{busy ? tr("Přepočítávám…") : res ? tr("{0} {1}×{2} mm · {3} · {4} ms", res.sheet.name, res.sheet.w, res.sheet.h, res.scale, ms) : "—"}</span>
            {res?.warnings.map((w) => (
              <span key={w} className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                {guiAdvice(w)}
              </span>
            ))}
            {(res?.issues ?? [])
              .filter((i) => i.kind === "sheet-fit" && Array.isArray(i.data?.suggest))
              .flatMap((i) => i.data!.suggest as { sheet: SheetName; scale: number }[])
              .map((x) => (
                // B10f: návrh formátu / měřítka při přetečení jedním klikem
                <button key={`${x.sheet}:${x.scale}`} type="button" data-fit-suggest={`${x.sheet} ${scaleLabel(x.scale)}`} onClick={() => {
                    markDirty();
                    setOpts((o) => ({ ...o, sheet: x.sheet, scale: x.scale }));
                  }} className="pointer-events-auto rounded-full border-2 border-brand bg-white px-3 py-1 font-semibold text-brand hover:bg-brand/5">
                  {tr("Použít {0} {1}", x.sheet, scaleLabel(x.scale))}
                </button>
              ))}
            {ovNote && (
              <span className="pointer-events-auto flex max-w-full items-center gap-1">
                <span data-drawing-overlap title={ovNote} className="max-w-[60ch] truncate rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                  ⚠ {ovNote}
                </span>
                <button type="button" data-drawing-arrange onClick={arrangeAll} className="shrink-0 rounded-full border-2 border-brand bg-white px-3 py-1 font-semibold text-brand hover:bg-brand/5 max-sm:min-h-[44px]">
                  {tr("Uspořádat")}
                </button>
              </span>
            )}
            {flagged > 0 && (
              <span data-ann-flagged className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                {tr("Kóty a poznámky bez geometrie: {0} (⚠ v seznamu)", flagged)}
              </span>
            )}
          </div>
        </main>
      </div>
      {prompt && <AnnPrompt key={prompt.id} kind={prompt.kind} x={prompt.x} y={prompt.y} onDone={prompt.done} onCancel={() => prompt.done({})} />}
      {valueAnn && res && (
        <DimValueDialog
          doc={doc}
          kind={valueAnn.kind}
          value={Math.round(valueNow * 1e4) / 1e4}
          label={dimLabel({ ...valueAnn, text: undefined }, valueNow)}
          issued={saved?.issued ? String(saved.issued.rev) : undefined}
          onModel={(fn, v) => {
            if (valueAnn.text != null) {
              setAnn((l) => l.map((x) => (x.id === valueAnn.id && x.type === "dim" ? { ...x, text: undefined } : x)));
              markDirty();
            }
            persistNow();
            onModelEdit?.(fn);
            flash(tr("Model změněn: {0} → {1}. Výkres se přepočítává, Zpět (Ctrl+Z) změnu vrátí.", dimLabel({ kind: valueAnn.kind }, valueNow), dimLabel({ kind: valueAnn.kind }, v)));
          }}
          onText={(v) => {
            const text = dimLabel({ ...valueAnn, text: undefined }, v);
            setAnn((l) => l.map((x) => (x.id === valueAnn.id && x.type === "dim" ? { ...x, text } : x)));
            markDirty();
            flash(tr("Změněn jen text kóty na {0}, model má dál {1}.", text, dimLabel({ kind: valueAnn.kind }, valueNow)));
          }}
          onClose={() => setValueOf(null)}
        />
      )}
      {dimBox &&
        (() => {
          const cur = ann.find((x): x is DimAnn => x.id === dimBox.id && x.type === "dim");
          if (!cur || !res) return null;
          return <DimBox key={dimBox.id} x={dimBox.x} y={dimBox.y} title={annotationGeometry(res, [cur]).texts[0]?.s ?? ""} suffix={dimBox.suffix} offset={dimBox.offset} offsetLabel={offsetLabel(cur)} onChange={editDimBox} onOk={() => setDimBox(null)} onCancel={cancelDimBox} />;
        })()}
    </div>
  );
}

/** Geometrie kót (čáry, šipky, texty v mm listu) jednou barvou – náhled vkládané kóty a zvýraznění kót bez geometrie. */
function GeomOverlay({ g, color, width }: { g: ReturnType<typeof annotationGeometry>; color: string; width: number }) {
  return (
    <>
      {g.polys.map((pl, i) => (pl.fill ? <polygon key={`p${i}`} points={pl.pts.map((q) => q.join(",")).join(" ")} fill={color} /> : <polyline key={`p${i}`} points={pl.pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={width} />))}
      {g.texts.map((t, i) => (
        <text key={`t${i}`} x={t.x} y={t.y} fontSize={t.size} textAnchor={t.anchor ?? "start"} transform={t.rotate ? `rotate(${t.rotate} ${t.x} ${t.y})` : undefined} fill={color}>
          {t.s}
        </text>
      ))}
    </>
  );
}

/** Zvýraznění vybrané / nabízené geometrie kóty v souřadnicích listu (`px` = 1 px náhledu v mm listu). */
function PickMark({ pick, color, px, hover }: { pick: SheetPick; color: string; px: number; hover?: boolean }) {
  const w = (hover ? 3 : 2.2) * px;
  if (pick.kind === "line") return <line data-pick="line" x1={pick.a[0]} y1={pick.a[1]} x2={pick.b[0]} y2={pick.b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" opacity={0.85} />;
  if (pick.kind === "circle") return <circle data-pick="circle" cx={pick.c[0]} cy={pick.c[1]} r={pick.r} fill="none" stroke={color} strokeWidth={w} opacity={0.85} />;
  return <circle data-pick="point" cx={pick.p[0]} cy={pick.p[1]} r={(hover ? 5 : 3.5) * px} fill={hover ? "none" : color} stroke={color} strokeWidth={1.5 * px} />;
}

/** Malé pole u kurzoru po vložení kóty: tolerance / přípona a odsazení. Hodnoty se propisují do kóty hned; Enter potvrdí, Esc vrátí výchozí. */
function DimBox({ x, y, title, suffix, offset, offsetLabel, onChange, onOk, onCancel }: { x: number; y: number; title: string; suffix: string; offset: string; offsetLabel: string; onChange: (p: { suffix?: string; offset?: string }) => void; onOk: () => void; onCancel: () => void }) {
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    const t = setTimeout(() => first.current?.focus(), 60); // po případném přesunu fokusu výchozí akcí kliknutí
    return () => clearTimeout(t);
  }, []);
  const left = Math.max(8, Math.min(x + 14, window.innerWidth - 250));
  const top = Math.max(8, Math.min(y + 14, window.innerHeight - 190));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onOk();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };
  const cap = "mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wider text-ink-700/50";
  return (
    <div data-dim-box data-dim-box-state="placed" className="cad-okno-telo cad-male fixed z-[60] w-60 space-y-1.5 rounded-lg border border-emerald-600/40 bg-white p-2.5 shadow-2xl" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      <p className="text-[11px] font-semibold text-emerald-700">{tr("✓ Kóta vložena")}</p>
      <p data-dim-box-title className="truncate font-mono text-[13px] font-semibold text-brand">
        {title}
      </p>
      <label className="block">
        <span className={cap}>{tr("Tolerance / přípona")}</span>
        <input ref={first} data-dim-suffix autoFocus value={suffix} placeholder={tr("H8 / ±0,1")} onChange={(e) => onChange({ suffix: e.target.value })} onKeyDown={onKey} className={inputCls} />
      </label>
      <label className="block">
        <span className={cap}>{offsetLabel}</span>
        <input data-dim-offset value={offset} inputMode="decimal" onChange={(e) => onChange({ offset: e.target.value })} onBlur={formulaCommitProps(offset, (t) => onChange({ offset: t })).onBlur} onKeyDown={onKey} className={cn(inputCls, "font-mono")} />
      </label>
      <p className="text-[10.5px] leading-snug text-ink-700/50">{tr("Další klik do výkresu pokračuje (hodnoty zůstanou) · Enter potvrdí · Esc ponechá výchozí · později lze upravit v seznamu")}</p>
    </div>
  );
}

/** Odsazení kóty v seznamu (potvrzení Enterem nebo opuštěním pole). */
function OffsetInput({ value, title, onCommit }: { value: number; title: string; onCommit: (n: number) => void }) {
  const shown = fmtOffset(value);
  const [t, setT] = useState(shown);
  useEffect(() => setT(shown), [shown]);
  const commit = () => {
    const n = parseNum(t);
    if (n != null && t !== shown) {
      onCommit(n);
      setT(fmtOffset(n));
    } else setT(shown);
  };
  return <input data-dim-list-offset value={t} inputMode="decimal" title={title} aria-label={tr("Odsazení kóty")} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} className="w-10 shrink-0 rounded border border-ink-700/15 px-1 py-0.5 text-right font-mono text-[10.5px]" />;
}

/** Malý formulář u kurzoru pro text poznámky a volný text. */
function AnnPrompt({ kind, x, y, onDone, onCancel }: { kind: AnnTool; x: number; y: number; onDone: (v: Record<string, string>) => void; onCancel: () => void }) {
  const [v, setV] = useState<Record<string, string>>((): Record<string, string> => (kind === "text" ? { text: "", size: "3.5" } : { text: "" }));
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    const t = setTimeout(() => first.current?.focus(), 60); // po případném přesunu fokusu výchozí akcí kliknutí
    return () => clearTimeout(t);
  }, []);
  const left = Math.min(x + 8, window.innerWidth - 300);
  const top = Math.min(y + 8, window.innerHeight - 200);
  const submit = () => onDone(v);
  const field = (k: string, label: string, placeholder = "") => (
    <label className="block">
      <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wider text-ink-700/50">{label}</span>
      <input ref={k === "text" ? first : undefined} autoFocus={k === "text"} value={v[k] ?? ""} placeholder={placeholder} onChange={(e) => setV({ ...v, [k]: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") onCancel(); }} className={inputCls} />
    </label>
  );
  return (
    <div className="cad-okno-telo cad-male fixed z-[60] w-72 space-y-2 rounded-lg border border-ink-700/15 bg-white p-3 shadow-2xl" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      {kind === "note" && field("text", tr("Text poznámky"), tr("např. Brousit (krátký popis u plochy)"))}
      {kind === "text" && (
        <>
          {field("text", tr("Text"), tr("např. Odmastit"))}
          {field("size", tr("Výška písma [mm]"))}
          <label className="flex items-center gap-1.5 text-[11px] text-ink-700/70">
            <input type="checkbox" data-text-here checked={v.here === "1"} onChange={(e) => setV({ ...v, here: e.target.checked ? "1" : "" })} />
            {tr("Umístit kam jsem klikl (jinak do bloku nad razítkem)")}
          </label>
        </>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Btn onClick={onCancel}>{tr("Storno")}</Btn>
        <Btn primary onClick={submit}>
          OK
        </Btn>
      </div>
    </div>
  );
}

function zoomAt(v: { x: number; y: number; z: number }, k: number, el: HTMLDivElement | null) {
  const cx = (el?.clientWidth ?? 0) / 2;
  const cy = (el?.clientHeight ?? 0) / 2;
  const z = Math.min(40, Math.max(0.3, v.z * k));
  return { z, x: cx - ((cx - v.x) * z) / v.z, y: cy - ((cy - v.y) * z) / v.z };
}

// ---------- další modely na listu ----------

const MODEL_VIEWS: (ViewKey | "iso")[] = ["front", "top", "left", "right", "back", "bottom", "iso"];

/**
 * Pohledy dalších modelů na listu: komponenty sestavy (podle id – sledují změny dílu) a dokumenty vložené ze souboru
 * (kopie uložená v definici výkresu). Každý model má vlastní pohled a měřítko s popiskem pod pohledem.
 */
function ModelsSection({ doc, models, onChange, flash }: { doc: CadDoc; models: ModelView[]; onChange: (m: ModelView[]) => void; flash: (m: string) => void }) {
  const comps = doc.kind === "assembly" ? (doc.components ?? []) : [];
  const [pick, setPick] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const upd = (id: string, patch: Partial<ModelView>) => onChange(models.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const add = (m: Omit<ModelView, "id" | "view" | "scale">) => onChange([...models, { id: uid(), view: "front", scale: "auto", ...m }]);
  const addComp = () => {
    const c = comps.find((x) => x.id === (pick || comps[0]?.id));
    if (c) add({ name: c.name, source: { kind: "component", compId: c.id } });
  };
  const addFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      // .mcad této verze má data importů v mapě `blobs` – do úložiště (odkazy mnblob:), jinak by model nešel postavit
      const d = internBlobs(stripModelRev(JSON.parse(await readProjectText(f)) as CadDoc));
      if (d.app !== "mnastrojarna-cad" || !Array.isArray(d.features)) throw new Error();
      // do výkresu se ukládá jen geometrie dokumentu (jeho vlastní výkresy ne)
      const { drawings: _d, ...rest } = d;
      void _d;
      add({ name: d.name || f.name, source: { kind: "doc", doc: rest } });
      flash(tr("Model {0} přidán na list.", d.name || f.name));
    } catch {
      flash(tr("Soubor není platný projekt Mnástrojárna CAD."));
    }
  };
  const sel = "min-w-0 flex-1 rounded border border-ink-700/15 bg-white px-1 py-0.5 text-[11.5px]";
  return (
    <Section title={tr("Další modely na listu")}>
      {models.map((m) => (
        <div key={m.id} data-model-row={m.id} className="space-y-1 rounded-md bg-steel-100/60 px-2 py-1.5 text-[12px]">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-medium" title={m.name}>
              {m.name}
            </span>
            <span className="shrink-0 text-[10.5px] text-ink-700/45">{m.source.kind === "component" ? tr("komponenta") : tr("ze souboru")}</span>
            <button type="button" title={tr("Odebrat model z listu")} onClick={() => onChange(models.filter((x) => x.id !== m.id))} className="text-ink-700/40 hover:text-brand">
              ×
            </button>
          </div>
          <div className="flex gap-1">
            <select className={sel} aria-label={tr("Pohled modelu")} value={m.view} onChange={(e) => upd(m.id, { view: e.target.value as ModelView["view"] })}>
              {MODEL_VIEWS.map((k) => (
                <option key={k} value={k}>
                  {tr(VIEW_LABEL[k])}
                </option>
              ))}
            </select>
            <select className={sel} aria-label={tr("Měřítko modelu")} value={String(m.scale)} onChange={(e) => upd(m.id, { scale: e.target.value === "auto" ? "auto" : Number(e.target.value) })}>
              <option value="auto">{tr("Automaticky")}</option>
              {STANDARD_SCALES.map((x) => (
                <option key={x} value={String(x)}>
                  {scaleLabel(x)}
                </option>
              ))}
            </select>
          </div>
        </div>
      ))}
      {comps.length > 0 && (
        <div className="flex items-center gap-1">
          <select className={sel} aria-label={tr("Komponenta sestavy")} value={pick || comps[0].id} onChange={(e) => setPick(e.target.value)}>
            {comps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Btn onClick={addComp} title={tr("Přidat pohled komponenty na list")}>
            {tr("Přidat")}
          </Btn>
        </div>
      )}
      <Btn onClick={() => file.current?.click()} title={tr("Kopie dokumentu se uloží do výkresu")}>
        {tr("Vložit model ze souboru (.mcad)…")}
      </Btn>
      <input
        ref={file}
        type="file"
        accept=".mcad,.mncad,.json"
        className="hidden"
        data-model-file
        onChange={(e) => {
          void addFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <p className="text-[10.5px] leading-snug text-ink-700/50">{tr("Pohled komponenty sestavy nebo jiného dílu ze souboru na tomtéž listu – každý ve vlastním měřítku uvedeném pod pohledem.")}</p>
    </Section>
  );
}

// ---------- drobné ovládací prvky ----------

const inputCls = "w-full rounded-md border border-ink-700/15 bg-white px-2 py-1 text-[12.5px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-b border-ink-700/10 px-4 py-3">
      <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-700/45">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="block">
      <span className="mb-0.5 block text-[11px] text-ink-700/55">{label}</span>
      {children}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md bg-steel-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={cn("flex-1 rounded px-1.5 py-1 text-[11.5px] transition", value === o.v ? "bg-white font-semibold text-ink-700 shadow-sm" : "text-ink-700/60 hover:text-ink-700")}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function Check({ checked, onChange, children, disabled, data }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; disabled?: boolean; /** `data-view-toggle` (e2e) */ data?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-steel-100", disabled && "cursor-default opacity-60 hover:bg-transparent")}>
      <input type="checkbox" className="h-3.5 w-3.5 accent-[#E03930]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} {...(data ? { "data-view-toggle": data } : {})} />
      <span className="text-[12px]">{children}</span>
    </label>
  );
}

function TextInput({ value, onChange, onBlur, placeholder }: { value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string }) {
  return <input className={inputCls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />;
}

// kolo 18 gui: společné pole NumField – vzorce, chyba u pole (dřív se neplatné zadání tiše vrátilo)
function NumInput({ value, onChange, suffix }: { value: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <span className="flex items-center rounded-md border border-ink-700/15 focus-within:border-brand">
      <NumField className="w-full min-w-0 bg-transparent px-2 py-1 font-mono text-[12.5px] outline-none" value={value} live={false} onValue={onChange} />
      {suffix && <span className="pr-2 font-mono text-[11px] text-ink-700/40">{suffix}</span>}
    </span>
  );
}

/** Mikronávod tlačítka pracovní plochy výkresu (kontext „drawing-ws“, klíč návodu „drawing-ws/<id>“). */
type DwTip = { id: string; label: string; kbd?: string; why?: string };
const dwTip = (t: DwTip, hint?: string, disabled?: boolean): TipSpec => ({ ...t, ctx: "drawing-ws", hint, disabled });

function Btn({ children, onClick, primary, disabled, title, tip, wide }: { children: React.ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean; title?: string; tip?: DwTip; /** jen na širokém displeji (telefon: výběr Export…) */ wide?: boolean }) {
  const on = !!tip && microTipsEnabled();
  const b = (
    <button
      type="button"
      title={on ? undefined : title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition disabled:opacity-40",
        on && "disabled:pointer-events-none",
        wide && "max-sm:hidden",
        primary ? "bg-brand text-white hover:bg-brand-600" : "border border-ink-700/12 bg-white text-ink-700 hover:bg-steel-100",
      )}
    >
      {children}
    </button>
  );
  if (!tip) return b;
  return (
    <TipBox tip={dwTip(tip, title, disabled)} className={cn("flex shrink-0", wide && "max-sm:hidden")}>
      {b}
    </TipBox>
  );
}

function ZoomBtn({ children, onClick, tip }: { children: React.ReactNode; onClick: () => void; tip: TipSpec }) {
  return (
    <TipBox tip={tip} className="flex">
      <button type="button" onClick={onClick} aria-label={tip.label} title={microTipsEnabled() ? undefined : tip.label} className="grid h-7 w-7 place-items-center rounded-md text-[15px] font-semibold hover:bg-steel-100">
        {children}
      </button>
    </TipBox>
  );
}
