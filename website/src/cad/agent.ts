/**
 * Textové rozhraní CADu – pro AI agenty, automatizaci i lidi, kteří raději píší než klikají.
 *
 * Vstup je buď JSON (celý dokument `.mcad`, pole prvků nebo jeden prvek), nebo řádkové příkazy
 * (česky i anglicky, např. `kvádr 100 60 20`, `díra 8,5 skrz v 20 30`, `zaoblit 2 hrany svislé`).
 * Výstupem je program operací (`AgentOp`), který aplikace provede nad dokumentem a vrátí textový protokol
 * (co se podařilo, co ne a proč) + textový stav dokumentu, aby agent měl zpětnou vazbu bez obrázku.
 *
 * Čisté funkce bez prohlížeče (testovatelné v Node). Operace, které potřebují topologii tělesa
 * (výběr hran/ploch pravidlem, poloha díry „na horní ploše“), nechávají doplnění na aplikaci.
 */
import { assumedNames } from "./w26vykres/asm-mass";
import { rollText } from "./rollback";
import { sheetAllEdges } from "./w25shdx17/sheet-all";
import { hugeNumber, hugeNumberText } from "./w25cli16/huge-number";
import { featureState, geometryText, levelsText } from "./feature-levels";
import type { MotionVideoApi } from "./motion-video";
import { getLang, tr } from "./i18n";
import { MATERIALS } from "@/lib/mesh-metrics";
import { threadByName, threadLabel } from "./defaults";
import { rectRadiusError } from "./sketch";
import { mergeThreadText, mergeThreadTokens } from "./thread-spec";
import { allExt, getExt } from "./ext/registry";
import { parseDimension, parseDrawing, type DrawingCmd } from "./agent-drawing";
import { asmStatusLines, parseAsmText, type AsmCmd } from "./agent-asm";
import { parseMotionText } from "./agent-motion";
import type { MateStatus } from "./mates";
import type { DrawingExportFormat, DrawingExportOptions, DrawingExportResult } from "./drawing-export";
import type { RunSnapshot } from "./engine/run-queue";
import { parseConstraints, parseDims, sketchStatusLines, type SketchOnOp, type SketchOp, type SketchTarget } from "./agent-sketch";
import { parseMeasure, type MeasureApiResult, type MeasureCmd } from "./agent-measure";
import { parseClashText, type ClashCmd } from "./agent-clash";
import type { ClashCounts } from "./clash-class";
import { parseSheetLine, sheetSummary, SHEET_COMMANDS } from "./agent-sheet";
import { parseWeldLine, weldSummary, WELD_COMMANDS } from "./agent-welds";
import { parseSpringLine, SPRING_COMMANDS } from "./agent-springs";
import { springSummary } from "./springs";
import { GEAR_COMMANDS, parseGearLine } from "./agent-gears";
import { gearSummary } from "./gears/data";
import { paramStatusLines, parseEditLine, type EditOp } from "./agent-edit";
import { entityVariant, setSketchEntityParser } from "./agent-sketch-tools";
import { toAxisDef, toDirection } from "./ext/place";
import { emptyDoc, uid, type Axis, type BuildResult, type CadDoc, type Feature, type PlaneName, type SketchEntity, type SupplyInfo, type Vec2, type Vec3 } from "./types";
import { parseApiCommand, type ApiOp, type McadApiExt } from "./agent-api";
import { parseSettingsCommand } from "./agent-settings";
import { parseShapesLine, shapesSummary } from "./agent-shapes";
import { polarHoleTokens } from "./agent-hole-polar";
import { plainHole } from "./w28vety/hole-line";
import { holeBottomText, holeDirText, holeDrillText, holeFieldRules, holeHeadText, holePointsText, holePositions, holeTextExtras, holeThreadDrill, holeThreadLenText } from "./agent-hole";
import { applySplineTangents, parseSurfaceLine, splitSplineTangents, type SurfCmd } from "./agent-surfaces";
import { draftDocStatusText, draftLine, draftUndoLine } from "./draft/prefix";
import type { DraftApiResult } from "./draft/agent";
import type { DraftStatus } from "./draft/status";
import { isJoinLine, takeCurves } from "./w28profil/text";
import { extrudeFromText, extrudeOptTokens, extrudeSummary } from "./agent-extr";
import { parsePrimLine, primSummary } from "./agent-prim";
import { parseSolidLine } from "./w27tvary/text";
import { parseBodiesLine, patternExtras, takeClearance } from "./w27tvary/text-bodies";
import { parseFeatureHelp, type HelpRequest } from "./agent-help";
import { COMMON_FIELDS, fieldsOf } from "./feature-fields";
import { gapSummary, parseGapLine } from "./agent-gaps";
import { OUT_COMMANDS, outTokens, parseOutLine, type McadOutApi, type OutOp } from "./agent-out";
import { DRAFT_OUT_RE } from "./w26vyroba/draft-origin";
import { TECH_COMMAND } from "./w26vyroba/tech-parse";
import { techLine, techMarks } from "./w26vyroba/tech-table";
import { MBD_COMMANDS } from "./w28bezvykresu/parse";
import { FUNCTIONAL_COMMAND, parseFunctionalLine, PMI_COMMAND, type FunctionalCmd } from "./agent-functional";
import { stripLineComment } from "./agent-comment";
import { newDocTail, type NewDocMode } from "./agent-runs";
import type { RunApiOptions } from "./engine/run-protocol";
import { parseReferenceLine, REFERENCE_COMMANDS, type RefCmd } from "./reference/parse";
import { openAsSketch, parseOpenLine, type OpenOp } from "./agent-open";
import { parseCloudLine, type CloudOp } from "./agent-cloud";
import { parseIssueLine, type IssueOp } from "./agent-issue";
import { CHECK_COMMANDS, parseCheckLine, type CheckOp } from "./agent-check";
import { DFM_COMMANDS, parseDfmLine } from "./w26vyroba/dfm-parse";
import { CALCS_COMMANDS, parseCalcsLine } from "./w28ulohy/parse";
import { parseStrengthLine, STRENGTH_COMMANDS } from "./w28pevnost/parse";
import { MATERIAL_COMMANDS, parseMaterialLine } from "./w28material/parse";
import { FLOW_COMMANDS, parseFlowLine } from "./w28potrubi/parse";
import { BELT_COMMANDS, parseBeltLine } from "./w28remen/parse";
import { HEAT_COMMANDS, parseHeatLine } from "./w28teplo/parse";
import { parseShowLine, SHOW_COMMANDS } from "./w28vazba/ukazat-zapis";
import { CHANNEL_COMMANDS, parseChannelLine } from "./w28kanaly/parse";
import { HYDRO_COMMANDS, parseHydroLine } from "./w28hydro/parse";
import { parsePneuLine, PNEU_COMMANDS } from "./w28pneu/parse";
import { parsePneuPartLine, PNEU_PART_COMMANDS } from "./w28pneudily/parse";
import { parseSystemLine, SYSTEM_COMMANDS } from "./w28soustava/parse";
import { FLIGHT_COMMANDS, parseFlightLine } from "./w28let/parse";
import { AERO_COMMANDS, parseAeroLine } from "./w28drak/aero-parse";
import { LOAD_COMMANDS, parseLoadLine } from "./w28zatizeni/parse";
import { AIRFRAME_COMMANDS, parseAirframeLine } from "./w28drak/parse";
import { COCKPIT_COMMANDS, parseCockpitLine } from "./w28kabina/parse";
import { parsePrintLine, PRINT_COMMANDS } from "./w28tisk/parse";
import { parseTurboLine, TURBO_COMMANDS } from "./w28stroje/parse";
import { CIRCUIT_COMMANDS, parseCircuitLine } from "./w28obvody/parse";
import { parseTunnelLine, TUNNEL_COMMANDS } from "./w28tunel/parse";
import { COUPLE_COMMANDS, parseCoupleLine } from "./w28soubeh/parse";
import { DEVELOP_COMMANDS, parseDevelopLine } from "./w27rozvin/parse";
import { shapeSummary } from "./w27rozvin/source";
import { polylineClose, takeCloseWords } from "./poly-close";
import { CodedParseError, parseStrictLine, trackOpts } from "./agent-strict";
import { ambiguousPairs } from "./w26pohyb/decimal-text"; // vlna 26 AU26-15
import { splitEntities, unreadOnce } from "./w26pohyb/unread"; // vlna 26 AU26-02
import { parseJobLine } from "./job";
import { HANDOVER_COMMANDS, parseHandoverLine } from "./handover-parse";
import { densityInfo } from "./mass-model";
import { parseMassValue } from "./agent-mass";
import { designationPatch } from "./material-designation";
import { literalTokens } from "./agent-quoted";
import { isQuotedMark, maskQuoted, type QuotedLine } from "./w27slova/quoted-text";
import { parseSupplyTokens } from "./bom-model";
import { outputsStatusLines } from "./doc-outputs";
import { plainNumbers } from "./w28hlaseni/plain-number";
import { HUMAN_HEADS, humanTokens, swapPatternHead, typoMessage, typoOf } from "./agent-human";
import { parseXformLine } from "./agent-xform";
import { splitCutFeature } from "./w25a18/split-cut";
import { textOddWords } from "./w25a18/text-words";
import { loftSweepLine, curvePatternLine } from "./agent-loft";
import { bentTubeLine } from "./w28trubky/text";
import { noteBug } from "./w28hlaseni/quiet";

export const AGENT_API_VERSION = 1;

/** Všechny typy prvků dokumentu (hlídá test proti `types.ts`). */
export const FEATURE_TYPES = [
  "sketch", "extrude", "revolve", "box", "cylinder", "sphere", "cone", "tube", "hole", "fillet", "chamfer", "shell", "pattern", "mirror", "import", "sweep", "loft", "draft", "split", "transform", "datum", "text", "pushPull", "deleteFace", "offsetFace", "rib", "spring", "thicken", "thread", "ext", "combine", "splitBodies", "copyBody", "datumAxis", "datumPoint", "csys",
] as const;

export const FEATURE_LABEL: Record<string, string> = {
  sketch: "Skica", extrude: "Vysunutí", revolve: "Rotace", box: "Kvádr", cylinder: "Válec", sphere: "Koule", cone: "Kužel", tube: "Trubka", hole: "Díra", fillet: "Zaoblení", chamfer: "Sražení", shell: "Skořepina", pattern: "Pole", mirror: "Zrcadlení", import: "Import", sweep: "Tažení", loft: "Šablonování", draft: "Úkos", split: "Rozříznutí", transform: "Přesun", datum: "Rovina", text: tr("Text"), pushPull: "Vytáhnout", deleteFace: "Odstranit plochu", offsetFace: "Odsadit plochu", rib: "Žebro", spring: "Pružina", thicken: "Zesílení", thread: "Závit", ext: "Prvek", combine: "Sloučení", splitBodies: "Rozdělení", copyBody: "Kopie tělesa", datumAxis: "Osa", datumPoint: "Bod", csys: "Souřadný systém",
};

/* ───────────────────────── operace ───────────────────────── */
/** příkazy z tabulky příkazů v jazyce rozhraní – pro hlášku o neznámém příkazu (stejný seznam jako v nápovědě) */
function commandWords(): string[] {
  const lang = getLang();
  const out: string[] = [];
  const add = (w?: string) => {
    // číslo za lomítkem v ukázce zápisu („číslicový w 0.5 / 1 -0.5“) není příkaz
    if (w && w !== "JSON" && !/^[-+\d]/.test(w) && !out.includes(w)) out.push(w);
  };
  // čárky uvnitř ukázek v uvozovkách („souhlas: kdo, kdy“) nejsou oddělovače příkazů
  const unq = (s: string) => s.replace(/"[^"]*"/g, '""');
  for (const c of AGENT_COMMANDS) {
    if (lang !== "cs") {
      for (const w of unq(lang === "en" ? c.en : c.de).split(/ · |, | \/ /)) add(w.trim());
      continue;
    }
    for (const part of unq(c.cmd).split(/ · | \/ |, /)) add(part.trim().match(/^(nov[ýá] (díl|sestava)|smazat poslední|pole kruhové|přepočítat vše|výkresy dílů|[^\s[<|{(,]+)/)?.[0]);
  }
  return out;
}

export type Rule = string[];
export type AgentOp =
  | { k: "doc"; doc: CadDoc; line: number }
  | { k: "features"; features: Feature[]; line: number }
  /** řez, styl zobrazení, barva plochy, akce rozšíření, analýzy a formařské nástroje (agent-api.ts, provedení agent-api-host.ts) */
  | ApiOp
  /** výstupy: uložit, export, výkres export, skica export, sdílet, odkaz (agent-out.ts, provedení agent-out-host.ts) */
  | OutOp
  /** otevřít "soubor" – dokument ze vstupních souborů hostitele (agent-open.ts, provedení engine/ops/open.ts) */
  | OpenOp
  /** kontrola (tabulka dílu / sestavy) a porovnat (se souborem reference) – agent-check.ts, provedení engine/check.ts, compare-text.ts */
  | CheckOp
  | { k: "new"; name: string; assembly: boolean; line: number; /** `znovu` / `nový` za názvem (agent-runs.ts) */ reuse?: NewDocMode }
  | { k: "meta"; patch: { name?: string; /** číslo výkresu dílu nebo sestavy; null = zrušit */ number?: string | null; material?: string; materialName?: string; /** vlastní hustota [g/cm³] a hmotnost kusu [kg]; null = zrušit (MG27-04) */ density?: number | null; massEach?: number | null; color?: string; /** druh položky kusovníku dílu ({} = výchozí) – bod 19 */ supply?: SupplyInfo }; line: number }
  /**
   * prvek; `fillTop` = souřadnice v ose prvku doplnit na horní plochu tělesa (díra „v x y“ bez z, text); `fillPoints` = u díry
   * s více polohami, které body `points` se doplní (fillHoleTops, agent-hole.ts); `note` = poznámka do protokolu
   */
  | { k: "feature"; feature: Feature; line: number; fillTop?: boolean; fillPoints?: boolean[]; note?: string }
  /** entity, vazby a kóty do skici bloku (skica z tohoto vstupu, jinak poslední skica); skica na ploše / pomocné rovině – agent-sketch.ts */
  | SketchOp
  | SketchOnOp
  /**
   * prvek, jehož hrany/plochy vybere aplikace podle pravidla (zaoblení, sražení, skořepina); `into` = obecný prvek:
   * cesta v prvku, kam se indexy uloží (např. „data.faces“), a druh entit
   */
  | { k: "select"; feature: Feature; rule: Rule; line: number; into?: { path: string; kind: "faces" | "edges" }; /** referenční plocha pravidlem (`srazit 2 úhel 30 plocha horní` – RPL-68) */ faceRule?: Rule }
  /** další prvky pracují s tímto tělesem dílu (více těles) */
  | { k: "body"; name: string; /** těleso aktualizovat = vložené díly podle otevřených (TV27-02) */ refresh?: true; line: number }
  /** normálie z knihovny podle textu („M8x30“, „ložisko 6204“): v dílu nová záložka, v sestavě komponenta */
  | { k: "library"; query: string; at?: Vec3; line: number }
  /** sestava: vloží komponentu z otevřené záložky (díl podle názvu) */
  | { k: "insert"; tab: string; at: Vec3; rotation: Vec3; fixed: boolean; alias?: string; line: number }
  /** otevře výkres otevřeného dokumentu */
  | { k: "drawing"; line: number }
  /** výkres: volby listu, Chytré kóty, tolerance, údaje u razítka, stav (cad/agent-drawing.ts, provedení cad/drawing-agent.ts) */
  | { k: "drawingCmd"; cmd: DrawingCmd; line: number }
  | { k: "pop"; line: number }
  | { k: "view"; view: string; line: number }
  | { k: "status"; line: number }
  /** měření (agent-measure.ts): údaje o F/E/V, vzdálenost a úhel dvou entit, těleso, díry, válce – výsledek do protokolu */
  | { k: "measure"; cmd: MeasureCmd; line: number }
  /** sestava: kontrola kolizí komponent, výsledek do protokolu; `cmd` = výpis po třídách, pravidla, tolerance dotyku (agent-clash.ts) */
  | { k: "clash"; line: number; cmd?: ClashCmd }
  /** úpravy existujícího modelu a skici, proměnné, konfigurace, zpět / znovu (agent-edit.ts) */
  | EditOp
  /** sestava textem (plochy, vazby, komponenty, pole, šroub, podsestavy, kusovník, rám formy, záložky) – cad/agent-asm.ts, provedení cad/asm-agent.ts */
  | { k: "asm"; cmd: AsmCmd; line: number }
  /** plochy: analýza návaznosti hran, hřebeny křivosti, seznam řídicích bodů (agent-surfaces.ts, provedení surf-a-host.ts) */
  | { k: "surf"; cmd: SurfCmd; line: number }
  /** 2D výkres: řádek za předponou `2d` (cad/draft/agent.ts) */
  | { k: "draft"; text: string; line: number; /** řádek skriptu každého řádku `text` (dávka navazujících `2d …` – TXT-04) */ lines?: number[] }
  /** jen text do protokolu (nápověda polí prvku – agent-help.ts); `help` = hledání v nápovědě / tahák, vypíše engine (help/answer.ts) */
  | { k: "info"; lines: string[]; line: number; help?: HelpRequest }
  /** předloha DWG / DXF / PDF: připojení, stav, výtah, porovnání s modelem, kontrola kót (cad/reference) */
  | { k: "reference"; cmd: RefCmd; line: number }
  /** funkční prvky a základny v modelu: funkční F7 H7, základna A F3 (vlna 22, bod 18 – agent-functional.ts) */
  | { k: "functional"; cmd: FunctionalCmd; line: number }
  /** přísný režim od tohoto řádku: `přísně [vyp] [kromě kód,…]` (agent-strict.ts, engine/strict.ts) */
  | { k: "strict"; on: boolean; except?: string[]; line: number }
  /** zádrhel od agenta a řízení automatického hlášení: nahlásit "…" / nahlásit vyp (agent-issue.ts, vlna 25 hl) */
  | IssueOp
  /** rychlé znovuotevření velké sestavy: mezipaměť uložit cloud … (agent-cloud.ts, vlna 26 C1) */
  | CloudOp
  /** zakázka agenta: zakázka začít [druh] ["název"] · zakázka stav · zakázka konec (vlna 25 – cad/job.ts, engine/ops/job.ts) */
  | { k: "job"; cmd: import("./job").JobCmd; line: number }
  /** přesnost a předání: překreslit, vymodelovat podle, výkres z modelu, předat, kóta aN … (vlna 25 r23 – cad/handover-parse.ts) */
  | { k: "handover"; cmd: import("./handover-parse").HandoverCmd; line: number }
  /** kontrola vyrobitelnosti dílu: vyrobitelnost [technologie] [mez=hodnota] (vlna 26, AU26-11 – cad/w26vyroba) */
  | { k: "dfm"; cmd: import("./w26vyroba/dfm-parse").DfmCmd; line: number }
  /** vlna 28 (MO28-08): výpočet pevnosti, únavy a vlastních kmitů dílu (w28pevnost/) */
  | { k: "strength"; cmd: import("./w28pevnost/parse").StrengthCmd; line: number }
  /** úlohy výpočtů uložené s modelem: výpočty [přepočítat | smazat] (vlna 28, AU28-15 – w28ulohy/) */
  | { k: "calcs"; cmd: import("./w28ulohy/parse").CalcsCmd; line: number }
  /** vlna 28 (SI28-02): tlaková ztráta potrubí, čerpadlo a hydraulický válec (w28potrubi/) */
  | { k: "flow"; cmd: import("./w28potrubi/parse").FlowCmd; line: number }
  /** vlna 28 (RE28-04): řemenový pohon – počet řemenů nebo šířka, předpětí, síla na hřídel (w28remen/) */
  | { k: "belt"; cmd: import("./w28remen/belt").BeltIn; line: number }
  | { k: "material"; cmd: import("./w28material/parse").MaterialCmd; line: number }
  /** vlna 28 (SI28-03): vedení tepla v dílu, ohřev v čase a tepelné napětí (w28teplo/) */
  | { k: "heat"; cmd: import("./w28teplo/parse").HeatCmd; line: number }
  /** vlna 28 (ZV28-08): místa chyb běhu a obrázek s kroužky (w28vazba/) */
  | { k: "showError"; cmd: import("./w28vazba/ukazat-zapis").ShowCmd; line: number }
  | { k: "couple"; cmd: import("./w28soubeh/parse").CoupleCmd; line: number }
  | { k: "tunnel"; cmd: import("./w28tunel/parse").TunnelCmd; line: number }
  | { k: "channel"; cmd: import("./w28kanaly/parse").ChannelCmd; line: number }
  /** vlna 28 (LT28-02): hydraulika v čase – válec, servo, akumulátor, tlakový ráz, sled kroků (w28hydro/) */
  | { k: "hydro"; cmd: import("./w28hydro/parse").HydroCmd; line: number }
  | { k: "pneu"; cmd: import("./w28pneu/parse").PneuCmd; line: number }
  | { k: "pneuPart"; cmd: import("./w28pneudily/parse").PneuPartCmd; line: number }
  /** vlna 28 (LT28-07): drak letadla z parametrů (w28drak/) */
  | { k: "wingload"; cmd: import("./w28zatizeni/parse").LoadCmd; line: number }
  | { k: "aero"; cmd: import("./w28drak/aero-parse").AeroCmd; line: number }
  | { k: "airframe"; cmd: import("./w28drak/parse").AirframeCmd; line: number }
  /** vlna 28 (LT28-04): elektrický obvod (w28obvody/) */
  | { k: "circuit"; cmd: import("./w28obvody/parse").CircuitCmd; line: number }
  /** vlna 28 (LT28-09): let letadla (w28let/) */
  | { k: "flight"; cmd: import("./w28let/parse").FlightCmd; line: number }
  /** vlna 28 (LT28-11): řízený let a přístroje (w28kabina/) */
  | { k: "cockpit"; cmd: import("./w28kabina/parse").CockpitCmd; line: number }
  /** vlna 28 (LT28-06): systémová simulace (w28soustava/) */
  | { k: "system"; cmd: import("./w28soustava/parse").SystemCmd; line: number }
  /** vlna 28 (SI28-08): točivé stroje (w28stroje/) */
  | { k: "print"; cmd: import("./w28tisk/parse").PrintCmd; line: number }
  | { k: "turbo"; cmd: import("./w28stroje/parse").TurboCmd; line: number }
  /** rozviny stáčených tvarů a ploch modelu: rozvin stav | export | výkres | plocha F3 (vlna 27 – cad/w27rozvin) */
  | { k: "develop"; cmd: import("./w27rozvin/parse").DevelopCmd; line: number };
/** chyba rozboru řádku; `code` = kód protokolu (engine/codes.ts), jinak `parse.error` */
export type AgentError = { line: number; text: string; message: string; code?: string };
/** varování rozboru řádku (tichá změna zápisu – CAD-HEADLESS-NAVRH.md 5.2): kód protokolu a argumenty jeho textu */
export type AgentDiag = { line: number; code: string; args?: unknown[] };
export type AgentProgram = { ops: AgentOp[]; errors: AgentError[]; warnings?: AgentDiag[] };
/** varování právě čteného řádku (parseAgentText je po řádku převezme a doplní číslo řádku) */
let lineDiags: Omit<AgentDiag, "line">[] | null = null;
const diag = (code: string, ...args: unknown[]) => void lineDiags?.push({ code, args });

/* ───────────────────────── pomocné ───────────────────────── */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** slova příkazů pro návrh opravy překlepu – jedna množina na běh modulu, ať drží mezipaměť `typoOf` */
let synSet: Set<string> | null = null;
const synWords = () => (synSet ??= new Set(Object.keys(SYN)));
const isNum = (t: string) => /^[+-]?ø?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(t.replace(/^[øØ]/, ""));
export const num = (t: string): number => {
  const m = /^[+-]?(\d+[.,]?\d*|[.,]\d+)/.exec(t.replace(/^[øØ]/, ""));
  if (!m) return NaN;
  const sign = t.startsWith("-") ? -1 : 1;
  return sign * parseFloat(m[1].replace(",", "."));
};
export function tokenize(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return out;
}
/** synonyma → kanonický název příkazu / volby */
const SYN: Record<string, string> = {};
const syn = (canon: string, ...alts: string[]) => {
  for (const a of [canon, ...alts]) SYN[fold(a)] = canon;
};
syn("new", "nový", "nova", "nová", "novy");
syn("part", "díl", "dil", "součást", "soucast");
syn("assembly", "sestava");
syn("name", "název", "nazev", "pojmenovat");
syn("material", "materiál", "material");
syn("partno", "číslo", "cislo", "number", "nummer", "part-number", "teilenummer"); // číslo výkresu dílu bez založeného listu (MO28-70)
syn("color", "barva", "colour");
syn("density", "hustota", "rho", "dichte", "měrná-hmotnost"); // vlna 27 (MG27-04)
syn("piecemass", "hmotnost", "váha", "vaha", "weight", "piece-mass", "masse", "gewicht", "stückgewicht"); // „mass“ je už kóta (Maß)
// druh položky kusovníku dílu: vyráběný / normálie / nakupovaný (vlna 22, bod 19 – cad/bom-model.ts)
syn("supply", "druh", "beschaffung");
syn("box", "kvádr", "kvadr", "hranol", "deska");
syn("cylinder", "válec", "valec");
syn("sphere", "koule", "ball");
syn("cone", "kužel", "kuzel");
syn("tube", "trubka", "pipe");
syn("sketch", "skica", "náčrt", "nacrt");
syn("rect", "obdélník", "obdelnik", "rectangle", "čtverec", "ctverec", "square");
syn("circle", "kružnice", "kruznice", "kruh");
syn("polygon", "mnohoúhelník", "mnohouhelnik", "šestihran", "sestihran", "hex");
syn("slot", "drážka", "drazka");
syn("line", "úsečka", "usecka", "přímka", "primka");
syn("polyline", "čára", "cara", "lomená", "lomena", "obrys", "polyčára");
syn("point", "bod");
syn("ellipse", "elipsa");
syn("extrude", "vysunout", "vysunutí", "vysunuti", "vytáhnout", "vytahnout");
syn("revolve", "rotovat", "rotace", "orotovat");
syn("hole", "díra", "dira", "otvor", "vrtat");
syn("fillet", "zaoblit", "zaoblení", "zaobleni", "rádius", "radius", "round");
syn("chamfer", "srazit", "sražení", "srazeni", "zkosit", "zkosení");
syn("shell", "skořepina", "skorepina", "vydlabat");
syn("pattern", "pole", "opakovat", "array");
syn("mirror", "zrcadlit", "zrcadlení", "zrcadleni");
syn("text", "nápis", "napis");
syn("undo", "smazat", "zpět", "zpet", "odstranit");
syn("status", "stav", "info", "report");
syn("view", "zobraz", "pohled", "zobrazit");
// volby
syn("center", "střed", "stred", "centered", "vystředit");
syn("at", "v", "na", "poloha", "position", "pos");
syn("through", "skrz", "průchozí", "pruchozi", "throughall");
syn("bothways", "obousměrně", "obousmerne", "oboustranně", "oboustranne", "both", "bidirectional");
syn("depth", "hloubka", "hloubku", "deep");
syn("symmetric", "symetricky", "symetrický", "symetricke", "oboustranně", "midplane");
syn("reverse", "obráceně", "obracene", "opačně", "opacne", "flip", "otočit");
syn("cut", "odebrat", "odečíst", "odecist", "vyříznout", "subtract", "minus");
syn("add", "přidat", "pridat", "sloučit", "union", "plus");
syn("intersect", "průnik", "prunik");
syn("newbody", "nové", "nove", "samostatně", "newbody");
syn("axis", "osa", "kolem");
syn("angle", "úhel", "uhel", "deg");
syn("draft", "úkos", "ukos");
syn("offset", "odsazení", "odsazeni", "posun");
syn("spacing", "rozteč", "roztec", "krok", "step", "pitch");
syn("count", "počet", "pocet", "ks");
syn("direction", "směr", "smer", "podél", "podel");
syn("thread", "závit", "zavit");
syn("counterbore", "zahloubení", "zahloubeni", "cbore");
syn("countersink", "kuželové", "kuzelove", "csink", "zapuštění", "zapusteni");
syn("edges", "hrany", "hrana", "edge");
syn("open", "otevřít", "otevrit", "bez", "remove");
syn("height", "výška", "vyska", "h");
syn("engrave", "gravírovat", "gravirovat", "vyrýt", "vyryt");
syn("construction", "pomocná", "pomocna", "pomocný", "konstrukční");
syn("arcs", "oblouky", "arcs", "bögen", "boegen"); // spline z oblouků jako do 12/2026 (starší projekty, MO28-13)
syn("closed", "uzavřít", "uzavrit", "uzavřený", "uzavreny", "close");
syn("keep", "ponechat", "zachovat");
syn("radius", "poloměr", "polomer", "r");
syn("diameter", "průměr", "prumer", "d");
syn("sides", "stran", "strany", "n");
syn("corner", "roh", "rohy");
syn("rect-r", "zaoblení-rohů", "rr");
syn("length", "délka", "delka", "dlouhé", "l");
syn("width", "šířka", "sirka", "široké", "w");
syn("longer", "delší", "delsi");
syn("shorter", "kratší", "kratsi");
syn("linear", "lineární", "linearni", "řada", "rada", "mřížka", "mrizka");
syn("circular", "kruhové", "kruhove", "kruhový", "kruhovy", "dokola", "polar");
syn("internal", "vnitřní", "vnitrni", "inner");
syn("clash", "kolize", "kolizní", "kolizni", "collisions", "interference");
syn("modeled", "modelovat", "modelovaný", "modelovany", "modeled", "modelled");
// závit skutečnou šroubovicí z označení (vlna 22, bod 22d) – „modelovat“ = soustružené drážky
syn("helix", "šroubovice", "sroubovice", "šroubovicí", "sroubovici", "šroubovicový", "sroubovicovy", "helical");
// německá synonyma (rozhraní /de/cad) – kanonická jména jsou anglická, takže anglické příkazy fungují vždy
syn("new", "neu", "neues", "neuer", "neue");
syn("part", "teil", "bauteil");
syn("assembly", "baugruppe");
syn("name", "benennen", "bezeichnung");
syn("material", "werkstoff");
syn("color", "farbe");
syn("box", "quader", "block", "platte");
syn("cylinder", "zylinder");
syn("sphere", "kugel");
syn("cone", "kegel");
syn("tube", "rohr");
syn("sketch", "skizze");
syn("rect", "rechteck", "quadrat");
syn("circle", "kreis");
syn("polygon", "vieleck", "sechskant", "sechseck");
syn("slot", "langloch", "nut");
syn("line", "linie", "strecke");
syn("polyline", "polylinie", "linienzug", "kontur");
syn("point", "punkt");
syn("extrude", "extrudieren", "extrusion", "austragen", "ausziehen");
syn("revolve", "drehen", "rotieren", "rotation");
syn("hole", "bohrung", "bohren", "loch");
syn("fillet", "verrunden", "verrundung", "abrunden", "rundung");
syn("chamfer", "fase", "fasen", "anfasen");
syn("shell", "schale", "aushöhlen", "wandung");
syn("pattern", "muster", "wiederholen", "anordnung");
syn("mirror", "spiegeln", "spiegelung");
syn("text", "schrift", "beschriftung");
syn("undo", "rückgängig", "löschen", "entfernen", "zurück");
syn("status", "zustand", "bericht");
syn("view", "ansicht", "anzeigen", "zeige");
syn("clash", "kollision", "kollisionen", "durchdringung");
// německé volby
syn("center", "mitte", "zentriert", "zentrieren");
syn("at", "bei", "an");
syn("through", "durch", "durchgehend", "durchgangs");
syn("bothways", "beidseits", "beiderseits", "beidrichtung"); // „beidseitig“ = symmetric (u díry znamená totéž)
syn("depth", "tiefe", "tief");
syn("symmetric", "symmetrisch", "beidseitig", "mittig");
syn("reverse", "umkehren", "umgekehrt", "entgegen", "gegenrichtung");
syn("cut", "abziehen", "ausschneiden", "subtrahieren");
syn("add", "hinzufügen", "vereinigen", "vereinigung");
syn("intersect", "schnittmenge");
syn("newbody", "neukörper", "separat", "eigenständig");
syn("axis", "achse", "um");
syn("angle", "winkel", "grad");
syn("draft", "schräge", "formschräge", "entformungsschräge");
syn("offset", "versatz", "versetzt");
syn("spacing", "teilung", "abstand", "schritt");
syn("count", "anzahl", "stück", "stk");
syn("direction", "richtung", "entlang");
syn("thread", "gewinde");
syn("counterbore", "senkung", "zylindersenkung");
syn("countersink", "kegelsenkung", "versenkt");
syn("edges", "kanten", "kante");
syn("open", "öffnen", "offen", "ohne");
syn("height", "höhe", "hoch");
syn("engrave", "gravieren", "graviert");
syn("construction", "hilfs", "hilfslinie", "konstruktion", "konstruktions");
syn("closed", "schließen", "schliessen", "geschlossen");
syn("keep", "behalten", "beibehalten");
syn("radius", "halbmesser");
syn("diameter", "durchmesser", "dm");
syn("sides", "seiten", "ecken");
syn("corner", "ecke");
syn("rect-r", "eckenradius");
syn("length", "länge", "lang");
syn("width", "breite", "breit");
syn("longer", "länger");
syn("shorter", "kürzer");
syn("linear", "reihe", "raster", "gitter");
syn("circular", "kreisförmig", "kreismuster", "rundum");
syn("internal", "innen", "innengewinde");
syn("modeled", "modellieren", "modelliert");
syn("helix", "schraubenlinie", "wendel", "gewindewendel");
// ── skica: oblouk, spline; díra: sklon; tělesa; obecný prvek; knihovna; sestava ──
syn("arc", "oblouk", "bogen", "kreisbogen");
syn("spline", "křivka", "krivka", "kurve");
syn("tilt", "sklon", "naklonit", "neigung", "geneigt");
syn("origin", "počátek", "pocatek", "ursprung");
syn("normal", "normála", "normala", "normale");
syn("xdir", "osax", "směrx", "smerx", "xrichtung");
syn("splitbodies", "rozdělit", "rozdelit", "teilen", "aufteilen");
syn("splitcut", "rozříznout", "rozriznout", "rozřízni", "rozrizni", "split", "trennen", "abtrennen"); // Rozříznout = tlačítko Split / Trennen (vlna 25 kolo 9, a18b – w25a18/split-cut.ts)
syn("copybody", "kopie", "kopírovat", "kopirovat", "copy", "kopieren");
syn("combine", "spojit", "kombinovat", "kombinieren");
syn("body", "těleso", "teleso", "tělesa", "telesa", "bodies", "körper", "koerper");
syn("as", "jako", "als");
syn("feature", "prvek", "element");
syn("library", "normálie", "normalie", "knihovna", "normteil", "normteile", "bibliothek");
syn("insert", "vložit", "vlozit", "einfügen", "einfuegen");
syn("fixed", "ukotvit", "ukotvená", "ukotvena", "fixieren", "fest");
syn("rotation", "otočení", "otoceni", "natočení", "natoceni", "drehung");
syn("drawing", "výkres", "vykres", "zeichnung");
syn("dimension", "kótovat", "kotovat", "okótovat", "okotovat", "bemaßen", "bemassen", "dimensionieren");
syn("threaddepth", "hloubka-závitu", "hloubka-zavitu", "thread-depth", "gewindetiefe");
// ── skica: vazby, kóty, rovina na ploše / pomocné rovině (agent-sketch.ts) ──
syn("constraint", "vazba", "vazby", "constraints", "bedingung", "bedingungen", "dopojit", "joinprofile", "profilschliessen", "profilschließen"); // dopojit = w28profil/text.ts
syn("dim", "kóta", "kota", "kóty", "koty", "dims", "bemaßung", "bemassung", "maß", "mass");
syn("face", "plocha", "fläche", "flaeche");
syn("plane", "rovina", "ebene", "datum", "bezugsebene", "hilfsebene");
syn("measure", "měřit", "merit", "změřit", "zmerit", "measurement", "messen", "vermessen", "ausmessen");
// ── sestava textem, kusovník, rám formy, záložky dokumentů (agent-asm.ts) ──
syn("bom", "kusovník", "kusovnik", "stückliste", "stueckliste", "stuckliste");
syn("moldbase", "rám", "ram", "formaufbau", "mold-base", "moldbase");
syn("tabs", "záložky", "zalozky", "registerkarten");
syn("tab", "záložka", "zalozka", "registerkarte");
syn("closetab", "zavřít", "zavrit");
// ── pohybová studie sestavy (agent-motion.ts) ──
syn("motion", "pohyb", "pohybová", "simulace", "bewegung", "bewegungsstudie", "kinematik");
syn("axis", "around"); // „circular pattern 6 around Z“ (vlna 25)
// lidské tvary hlav příkazů (rotuj, zrcadli, vysuň… – vlna 25, agent-human.ts)
for (const [c, ...alts] of HUMAN_HEADS) syn(c, ...alts);
export const canon = (t: string) => SYN[fold(t)] ?? fold(t);
/** všechna slova (bez diakritiky), která znamenají totéž kanonické slovo – matice lidských variant (vlna 25, w25mat) */
export const synonymsOf = (c: string): string[] => Object.keys(SYN).filter((k) => SYN[k] === c);
/* názvy tříd materiálu (EN / DE) → id: material-designation.ts `knownMaterialId` (jedno pravidlo s komponentou a GUI) */

const PLANES: Record<string, PlaneName> = { xy: "XY", xz: "XZ", yz: "YZ", "pudorys": "XY", "narys": "XZ", "bokorys": "YZ", top: "XY", front: "XZ", right: "YZ", oben: "XY", draufsicht: "XY", vorne: "XZ", vorderansicht: "XZ", seite: "YZ", seitenansicht: "YZ" };
/** výplňová slova u `rozdělit` (rozdělit tělesa podle YZ) – vše ostatní bez roviny je ✗ (vlna 25 kolo 8, a18) */
const SPLIT_FILL = new Set(["telesa", "teleso", "bodies", "body", "korper", "koerper", "podle", "dle", "rovinou", "by", "along", "nach", "entlang"]);
const AXES: Record<string, Axis> = { x: "X", y: "Y", z: "Z" };
const DIRS: Record<string, Vec3> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0], "+z": [0, 0, 1], "-z": [0, 0, -1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const VIEWS: Record<string, string> = { iso: "iso", izo: "iso", izometrie: "iso", front: "front", predni: "front", zadni: "back", back: "back", top: "top", horni: "top", shora: "top", bottom: "bottom", spodni: "bottom", left: "left", levy: "left", zleva: "left", right: "right", pravy: "right", zprava: "right", isometrisch: "iso", vorne: "front", vorder: "front", hinten: "back", oben: "top", unten: "bottom", links: "left", rechts: "right" };

/** volby za příkazem: `{klíč: čísla | slova}` + příznaky */
/** `groups` = čísla číselné volby po jednotlivých výskytech klíčového slova (`v 1 2 v 3 4 5` → at: [[1, 2], [3, 4, 5]]) */
type Opts = { flags: Set<string>; nums: Record<string, number[]>; words: Record<string, string[]>; free: number[]; strings: string[]; groups?: Record<string, number[][]> };
const FLAGS = new Set(["fixed", "center", "through", "bothways", "symmetric", "reverse", "cut", "add", "intersect", "newbody", "engrave", "construction", "closed", "arcs", "keep", "linear", "circular", "internal", "modeled", "helix"]);
const NUM_OPTS = new Set(["threaddepth", "tilt", "origin", "normal", "xdir", "rotation", "at", "depth", "angle", "draft", "offset", "spacing", "count", "counterbore", "countersink", "height", "radius", "diameter", "sides", "rect-r", "length", "width", "longer", "shorter", "corner"]);
const WORD_OPTS = new Set(["axis", "direction", "thread", "edges", "open", "name", "material", "color", "body", "as"]);
function parseOpts(tokens: string[]): Opts {
  const o: Opts = { flags: new Set(), nums: {}, words: {}, free: [], strings: [] };
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const c = canon(t);
    if (FLAGS.has(c)) {
      o.flags.add(c);
      i++;
      continue;
    }
    if (NUM_OPTS.has(c)) {
      const vals: number[] = [];
      i++;
      while (i < tokens.length && isNum(tokens[i])) vals.push(num(tokens[i++]));
      o.nums[c] = [...(o.nums[c] ?? []), ...vals];
      ((o.groups ??= {})[c] ??= []).push(vals);
      continue;
    }
    if (WORD_OPTS.has(c)) {
      const vals: string[] = [];
      const ruleWords = c === "edges" || c === "open"; // pravidla smí obsahovat i slova, která jsou jinde příznaky (kruhové…)
      const single = c === "axis" || c === "direction" || c === "thread"; // jedno slovo (směr i jako 3 čísla)
      i++;
      if (single) {
        if (i < tokens.length && isNum(tokens[i])) while (i < tokens.length && isNum(tokens[i]) && vals.length < 3) vals.push(tokens[i++]);
        else if (i < tokens.length && !NUM_OPTS.has(canon(tokens[i])) && !WORD_OPTS.has(canon(tokens[i])) && !FLAGS.has(canon(tokens[i]))) vals.push(tokens[i++]);
      } else while (i < tokens.length && (ruleWords || !FLAGS.has(canon(tokens[i]))) && !NUM_OPTS.has(canon(tokens[i])) && !WORD_OPTS.has(canon(tokens[i]))) vals.push(tokens[i++]);
      o.words[c] = [...(o.words[c] ?? []), ...vals];
      continue;
    }
    if (isNum(t)) o.free.push(num(t));
    else o.strings.push(t);
    i++;
  }
  return o;
}
/** `skica plocha F3 [odsazení N] [obráceně]` · `skica rovina <název pomocné roviny> [odsazení N]` (null = jiná rovina) */
function sketchOnSpec(tk: string[], o: Opts): Pick<SketchOnOp, "on" | "offset" | "flip"> | null {
  // slova za volbou (název „Horní plocha“, materiál…) nejsou umístění skici – přeskočí se jako v parseOpts
  const isKey = (t: string) => NUM_OPTS.has(canon(t)) || WORD_OPTS.has(canon(t)) || FLAGS.has(canon(t));
  let i = -1;
  for (let j = 0; j < tk.length && i < 0; j++) {
    const c = canon(tk[j]);
    if (c === "face" || c === "plane") i = j;
    else if (c === "axis" || c === "direction" || c === "thread") {
      // jedno slovo, nebo směr třemi čísly
      if (j + 1 < tk.length && isNum(tk[j + 1])) for (let n = 0; n < 3 && j + 1 < tk.length && isNum(tk[j + 1]); n++) j++;
      else if (j + 1 < tk.length && !isKey(tk[j + 1])) j++;
    } else if (WORD_OPTS.has(c)) while (j + 1 < tk.length && !isKey(tk[j + 1])) j++;
  }
  if (i < 0) return null;
  const rest: string[] = [];
  for (const t of tk.slice(i + 1)) {
    const c = canon(t);
    if (NUM_OPTS.has(c) || FLAGS.has(c) || WORD_OPTS.has(c)) break;
    rest.push(t);
  }
  const placed = { offset: o.nums.offset?.[0] ?? 0, flip: o.flags.has("reverse") };
  if (canon(tk[i]) === "face") {
    // číslo F jako popisky pro výběr (F1 = první plocha), nebo pravidlo jako u skořepiny: horní, spodní, +X, boční -Y…
    const m = /^f?(\d+)$/i.exec(rest[0] ?? "");
    if (m && rest.length === 1 && Number(m[1]) >= 1) return { on: { face: Number(m[1]) }, ...placed };
    if (!rest.length || /^f?\d+$/i.test(rest[0])) throw new Error(tr("skica na ploše potřebuje číslo plochy nebo pravidlo: skica plocha F3 | horní | +X [odsazení 5] [obráceně] – čísla ploch F1, F2… ukazují popisky pro výběr (Ctrl+Shift+L, window.mcad.hints())"));
    return { on: { faceRule: rest.map(fold) }, ...placed };
  }
  const name = rest.join(" ").trim();
  if (!name) throw new Error(tr("skica na pomocné rovině potřebuje její název: skica rovina \"Rovina 1\" [odsazení 5]"));
  return PLANES[fold(name)] ? null : { on: { datum: name }, ...placed }; // „skica rovina XY“ = základní rovina
}
const axisOf = (o: Opts, dflt: Axis = "Z"): Axis => {
  const w = o.words.axis?.length ? o.words.axis.join(" ") : "";
  if (!w) return dflt;
  const a = AXES[fold(w)];
  if (!a) throw new CodedParseError("parse.axis", tr("neznámá osa „{0}“ – osa X, Y nebo Z (šikmý směr: směr vx vy vz)", w));
  return a;
};
const modeOf = (o: Opts): "new" | "add" | "cut" | "intersect" => (o.flags.has("cut") ? "cut" : o.flags.has("intersect") ? "intersect" : o.flags.has("newbody") ? "new" : "add");
const posOf = (o: Opts): Vec3 | null => {
  const p = o.nums.at;
  if (!p?.length) return null;
  if (p.length < 3) diag("parse.coord-missing", `v ${p.join(" ")} → [${[p[0] ?? 0, p[1] ?? 0, p[2] ?? 0].join("; ")}]`);
  else if (p.length > 3) diag("parse.unused", p.slice(3).join(" "));
  return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0];
};
const dirOf = (words: string[] | undefined, nums?: number[]): Vec3 | null => {
  const w = fold(words?.[0] ?? "");
  if (DIRS[w]) return DIRS[w];
  if (words && words.length >= 3 && words.slice(0, 3).every(isNum)) return [num(words[0]), num(words[1]), num(words[2])];
  if (nums && nums.length >= 3) return [nums[0], nums[1], nums[2]];
  return null;
};

/** název tělesa z tokenů: samotné číslo = „Těleso N“ (výchozí názvy), jinak text tak, jak je */
const bodyName = (tokens: string[] | undefined): string => {
  const t = (tokens ?? []).join(" ").trim();
  return /^\d+$/.test(t) ? `Těleso ${t}` : t;
};
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (!(l > 1e-12)) throw new Error(tr("směr nesmí být nulový vektor"));
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** hodnota za `klíč=` v obecném příkazu „prvek“: číslo, ano/ne, seznam `a;b;c`, JSON `[…]` / `{…}`, jinak text */
function parseValue(raw: string): unknown {
  const t = raw.trim();
  if (/^[[{]/.test(t)) {
    try {
      return JSON.parse(t);
    } catch {
      throw new Error(tr("hodnotu „{0}“ nelze přečíst jako JSON", t));
    }
  }
  const f = fold(t);
  if (["ano", "true", "yes", "ja", "on"].includes(f)) return true;
  if (["ne", "false", "no", "nein", "off"].includes(f)) return false;
  if (t.includes(";")) return t.split(";").map((x) => parseValue(x));
  if (isNum(t)) return num(t);
  return t;
}
/** nastaví hodnotu na cestě `a.b.0` (vytvoří chybějící objekty) */
function setAt(obj: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split(".");
  let o: Record<string, unknown> = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (typeof o[keys[i]] !== "object" || o[keys[i]] === null) o[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[keys[i]] as Record<string, unknown>;
  }
  o[keys[keys.length - 1]] = value;
}
/** rozdělí `klíč=hodnota klíč="text s mezerami" klíč=[1, 2, 3]` na dvojice */
function keyValues(text: string): [string, string][] {
  const out: [string, string][] = [];
  // JSON hodnota smí mít vnořené objekty (směr / rovina odkazem: {"kind":"edge","ref":{"kind":"edge","index":3}}) – do 4 úrovní
  const re = /([^\s=]+)=("[^"]*"|„[^“]*“|\[(?:[^[\]]|\[[^[\]]*\])*\]|\{(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}|\S*)/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(text))) {
    const gap = text.slice(last, m.index).trim();
    if (gap) throw new Error(tr("„{0}“ není ve tvaru klíč=hodnota", gap));
    out.push([m[1], m[2].replace(/^["„]|["“]$/g, "")]);
    last = re.lastIndex;
  }
  const rest = text.slice(last).trim();
  if (rest) throw new Error(tr("„{0}“ není ve tvaru klíč=hodnota", rest));
  return out;
}

/** prvky, které bez odkazu na skicu, hranu nebo bod postavit nejde – ukázka zápisu do chyby */
const NEEDS_REF: Partial<Record<(typeof FEATURE_TYPES)[number], string>> = {
  rib: 'prvek rib sketchId="Skica 2" thickness=3',
  datumAxis: 'prvek datumAxis def={"kind":"global","axis":"Z"} length=100',
  datumPoint: 'prvek datumPoint ref={"kind":"xyz","p":[30,20,40]}',
  csys: 'prvek csys origin={"kind":"xyz","p":[0,0,40]} xDir={"kind":"axis","axis":"X"} zDir={"kind":"axis","axis":"Z"} size=20',
};
/**
 * Obecný příkaz `prvek <typ> klíč=hodnota …` – přístup ke všem typům prvků i prvkům rozšíření bez JSON.
 * Typ = název typu (sweep, loft, draft…), id rozšíření (sheet.bend) nebo jeho popisek („Ohyb plechu“).
 * Klíče: názvy polí prvku (u rozšíření klíč nebo popisek parametru); skici a prvky lze zadat názvem nebo `$last`;
 * plochy / hrany čísly `1;2;5` nebo pravidlem (`plochy=horní`, `hrany=svislé;kruhové`).
 */
function parseGenericFeature(rest: string, named: (type: Feature["type"], name?: string) => string, no: number): AgentOp {
  const m = /^\s*("([^"]*)"|„([^“]*)“|(\S+))\s*(.*)$/.exec(rest);
  if (!m) throw new Error(tr("prvek potřebuje typ: prvek <typ> klíč=hodnota … (typy: {0})", FEATURE_TYPES.join(", ")));
  const word = m[2] ?? m[3] ?? m[4];
  const pairs = keyValues(mergeThreadText(m[5] ?? "")); // thread=M18 x 1,5 → jedno slovo (thread-spec.ts)
  const fw = fold(word);
  const base = FEATURE_TYPES.find((t) => fold(t) === fw) ?? (Object.entries(FEATURE_LABEL).find(([, l]) => fold(l) === fw)?.[0] as (typeof FEATURE_TYPES)[number] | undefined);
  const ext = base ? undefined : allExt().find((d) => fold(d.ext) === fw || fold(d.label) === fw || fold(d.labelSrc ?? "") === fw);
  if (!base && !ext) throw new Error(tr("neznámý typ prvku „{0}“ – typy: {1}; rozšíření: {2}", word, FEATURE_TYPES.join(", "), allExt().map((d) => d.ext).join(", ")));
  if (ext?.action) throw new Error(tr("„{0}“ není prvek, ale akce (bez prvku v historii) – spusťte ji příkazem: akce {1}", ext.label, ext.ext));
  const bare = base && !pairs.length ? NEEDS_REF[base] : undefined; // vlna 26 (A18): dřív jen obecná chyba stavby bez ukázky
  if (bare) throw new Error(tr("prvek {0} potřebuje, na čem stojí – např. {1}", base, bare));
  const nameAt = pairs.findIndex(([k]) => ["name", "nazev"].includes(fold(k)));
  const name = nameAt >= 0 ? pairs.splice(nameAt, 1)[0][1] : undefined;
  let into: { path: string; kind: "faces" | "edges" } | undefined;
  let rule: Rule = [];
  const pick = (path: string, kind: "faces" | "edges", v: unknown): unknown => {
    const list = Array.isArray(v) ? v : [v];
    if (list.every((x) => typeof x === "number")) return list;
    if (into) throw new Error(tr("pravidlem lze v jednom prvku vybrat jen jednu skupinu ploch nebo hran – ostatní zadejte čísly"));
    into = { path, kind };
    rule = list.map((x) => fold(String(x)));
    return [];
  };
  if (ext) {
    const data: Record<string, unknown> = { ...ext.make({ ...emptyDoc(""), features: [] }) };
    const params = ext.params ?? [];
    for (const [k, raw] of pairs) {
      const fk = fold(k);
      const prm = params.find((x) => fold(x.key) === fk || fold(x.label) === fk);
      const key = prm?.key ?? (k in data || k.includes(".") ? k : undefined);
      if (!key) throw new Error(tr("prvek {0}: neznámý parametr „{1}“ – parametry: {2}", ext.ext, k, [...new Set([...params.map((x) => x.key), ...Object.keys(data)])].join(", ")));
      // textový parametr se středníky zůstává textem (dráha trubky „0 0 0; 0 0 200“), jinak by z něj byl seznam
      let v = prm?.kind === "text" && /[^\d;.,+\-\s]|\d\s+[+-]?[\d.]/.test(raw) && raw.includes(";") ? raw.trim() : parseValue(raw);
      if (prm?.kind === "edges") v = sheetAllEdges(ext.ext, key, v); // kolo 17 (S17-09): all u ohybu = hrany obrysu horní plochy
      if ((prm?.kind === "faces" || prm?.kind === "edges") && !(Array.isArray(v) && !v.length)) v = pick(`data.${key}`, prm.kind, v);
      else if (prm?.kind === "enum" && typeof v === "string") {
        const opt = prm.options.find((x) => fold(x.v) === fold(v as string) || fold(x.l) === fold(v as string));
        if (!opt) throw new Error(tr("prvek {0}: parametr „{1}“ má hodnoty {2}", ext.ext, key, prm.options.map((x) => x.v).join(" | ")));
        v = opt.v;
      } else if (prm?.kind === "direction" || prm?.kind === "axis") {
        // směr / osa: X | Y | Z | -Z | vektor 1;0;1 | JSON (osa i x | y = osa skici); uloží se nový tvar
        const d = prm.kind === "direction" ? toDirection(v) : toAxisDef(v);
        if (!d) throw new Error(tr("prvek {0}: parametr „{1}“ je {2} – X | Y | Z | -Z | vektor 1;0;1 | JSON", ext.ext, key, prm.kind === "direction" ? tr("směr") : tr("osa")));
        v = d;
      } else if ((prm?.kind === "sketches" || prm?.kind === "features") && !Array.isArray(v)) v = [v];
      else if (prm?.kind === "mode" && typeof v === "string") v = canon(v) === "cut" ? "cut" : canon(v) === "intersect" ? "intersect" : canon(v) === "newbody" ? "new" : "add";
      setAt(data, key, v);
    }
    const n = name ?? tr(ext.label); // název v jazyce běhu (EN kontrola kót dřív psala „Tažení po šroubovici“)
    const feature = { id: uid(), name: n, type: "ext", ext: ext.ext, data } as unknown as Feature;
    return into ? { k: "select", feature, rule, line: no, into } : { k: "feature", feature, line: no };
  }
  const obj: Record<string, unknown> = { type: base, ...(name ? { name } : {}) };
  // klíč mimo pole typu (tabulka feature-fields.ts svázaná s types.ts) = chyba, ne tiché pole navíc; velikost písmen se opraví
  const keys = [...COMMON_FIELDS.filter((x) => x !== "rolled"), ...fieldsOf(base!).map(([k]) => k)]; // rolled = stav posuvníku stromu, ne zadávané pole
  for (const pr of pairs) {
    const [top, ...sub] = pr[0].split(".");
    const key = keys.find((x) => x === top) ?? keys.find((x) => x.toLowerCase() === top.toLowerCase());
    if (!key) throw new Error(tr("prvek {0}: neznámý klíč „{1}“ – pole: {2} (popis: prvek nápověda {0})", base!, top, keys.filter((x) => x !== "type" && x !== "id").join(", ")));
    pr[0] = [key, ...sub].join(".");
  }
  for (const [k, raw] of pairs) {
    let v = parseValue(raw);
    if ((k === "faces" || k === "edges") && v !== "all") v = pick(k, k, v);
    if (k === "mode" && typeof v === "string") v = canon(v) === "cut" ? "cut" : canon(v) === "intersect" ? "intersect" : canon(v) === "newbody" ? "new" : "add";
    setAt(obj, k, v);
  }
  const { features, errors } = normalizeFeatures([obj]);
  if (errors.length || !features.length) throw new Error(errors[0] ?? tr("prvek se nepodařilo vytvořit"));
  const feature = features[0];
  if (!name) feature.name = named(feature.type);
  // díra: vrták závitové díry a dno jako text `díra` (zadaný diameter má přednost, tapDrill / tipAngle ověřené) – agent-hole.ts
  const has = (k: string) => pairs.some(([x]) => x.split(".")[0] === k);
  const note = feature.type === "hole" ? holeFieldRules(feature, { diameter: has("diameter"), thread: has("thread"), tapDrill: has("tapDrill"), tipAngle: has("tipAngle"), kind: has("kind"), head: has("head"), cb: has("cbDiameter") || has("cbDepth"), cs: has("csDiameter") || has("csAngle") }).join(" ") : "";
  return into ? { k: "select", feature, rule, line: no, into } : { k: "feature", feature, line: no, ...(note ? { note } : {}) };
}

/* ───────────────────────── parser ───────────────────────── */
export function parseAgentText(text: string, o: { /** false = bez společné kontroly nepřečteného zbytku (vnořené čtení z ní samé) */ unread?: boolean } = {}): AgentProgram {
  const trimmed = text.trim();
  if (!trimmed) return { ops: [], errors: [{ line: 0, text: "", message: tr("Prázdný vstup.") }] };
  // Celý vstup je JSON jen tehdy, když jde jako celek přečíst (dokument, pole prvků, víceřádkový prvek). JSON na PRVNÍM řádku,
  // za kterým následují textové příkazy (`{"type":"sketch",…}` + `vysunout 5`), se zpracuje po řádcích jako každý jiný řádek.
  // Rozepsaný (víceřádkový) JSON s chybou se dál hlásí jako nečitelný JSON – první řádek pak nekončí závorkou.
  if (/^[[{]/.test(trimmed) && cmdJsonLine(trimmed) === null && (isJson(trimmed) || !/[}\]]$/.test(trimmed.split(/\r?\n/)[0].trim()))) {
    // celý vstup JSON: varování rozboru (duplicitní id…) patří řádku 1
    const outer = lineDiags;
    const mine: Omit<AgentDiag, "line">[] = [];
    lineDiags = mine;
    try {
      const p = parseJson(trimmed);
      return mine.length ? { ...p, warnings: mine.map((d) => ({ line: 1, ...d })) } : p;
    } finally {
      lineDiags = outer;
    }
  }
  const ops: AgentOp[] = [];
  const errors: AgentError[] = [];
  const counts: Record<string, number> = {}; // čítače názvů podle typu prvku
  const lines = text.trimEnd().split(/\r?\n/); // prázdné řádky na začátku se počítají: číslo řádku v protokolu = číslo řádku v souboru
  const named = (type: Feature["type"], name?: string) => name ?? `${tr(FEATURE_LABEL[type] ?? type)} ${(counts[type] = (counts[type] ?? 0) + 1)}`;
  /** blok skici (řádek skica + entity, vazby, kóty): jeho řádky patří ke skice bloku; skončí-li blok entitami, skica se pak vyřeší (`end`) */
  let block: { sketch?: SketchTarget; last?: Extract<AgentOp, { k: "entities" }> } | null = null;
  const endBlock = () => {
    if (block?.last) block.last.end = true;
    block = null;
  };
  const warnings: AgentDiag[] = [];
  const outerDiags = lineDiags; // vnořený rozbor (2d zpět, JSON na řádku) vrátí sběr varování volajícímu
  lines.forEach((raw, idx) => {
    // komentář „# …“ / „// …“ na konci řádku; „#e03930“ (barva), „#2“ (pořadí komponenty) a „#“ / „//“ v uvozovkách komentář nejsou
    let line = plainNumbers(stripLineComment(raw).trim());
    if (!line || line.startsWith("#") || line.startsWith("//")) return;
    const no = idx + 1;
    const mine: Omit<AgentDiag, "line">[] = [];
    let failed = false;
    let quoted: QuotedLine | null = null; // nápis a názvy v uvozovkách (MG27-11)
    const opsBefore = ops.length;
    const inBlock = block !== null;
    lineDiags = mine;
    try {
      // R4O2-3 (vlna 24, kolo 6): JSON řádek {"cmd": "…"} = tentýž textový řádek (návod ho uvádí vedle konzole, CLI a HTTP);
      // dál se čte jako každý jiný řádek (blok skici, přísný režim, chyby s číslem řádku)
      const jsonCmd = line.startsWith("{") ? cmdJsonLine(line) : null;
      if (jsonCmd !== null) {
        if (/[\r\n]/.test(jsonCmd) || !stripLineComment(jsonCmd).trim()) throw new Error(tr("JSON řádek {\"cmd\": \"…\"} nese jeden neprázdný řádek příkazu – víc příkazů pište jako víc řádků (text nebo {\"cmd\": …})"));
        line = stripLineComment(jsonCmd).trim();
      }
      // kolo 16 (CLI16-09): nereálně velké číslo (≥ 1e9 mm) se tiše nezaokrouhlí – ✗ parse.error (w25cli16/huge-number.ts)
      const huge = /^[[{]/.test(line) ? null : hugeNumber(line);
      if (huge) throw new Error(hugeNumberText(huge));
      // JSON na jednom řádku (jeden prvek, pole prvků) lze míchat s textovými příkazy – např. prvek rozšíření bez textového příkazu
      if (/^[[{]/.test(line)) {
        endBlock();
        const sub = parseJson(line);
        for (const op of sub.ops) ops.push({ ...op, line: no });
        for (const e of sub.errors) errors.push({ line: no, text: line.slice(0, 80), message: e.message });
        return;
      }
      // 2D výkres: `2d čára 0,0 100,0` (en `draft …`, de `zeichnen …`) – celý řádek patří 2D výkresu (cad/draft); `2d zpět` = historie
      const dl = draftLine(line);
      if (dl !== null) {
        endBlock();
        const undo = draftUndoLine(dl);
        const prev = ops[ops.length - 1];
        if (undo) for (const op of parseAgentText(undo).ops) ops.push({ ...op, line: no });
        else if (prev?.k === "draft" && !/^(nový|novy|nová|nova|new|neu)(\s|$)/i.test(dl) && !DRAFT_OUT_RE.test(dl) && !DRAFT_OUT_RE.test(prev.text)) {
          // navazující 2D řádky = jeden běh (rychlost); protokol ale ukazuje skutečný řádek každého členu dávky (TXT-04)
          prev.text += `\n${dl}`;
          (prev.lines ??= [prev.line]).push(no);
        } else ops.push({ k: "draft", text: dl, line: no });
        return;
      }
      // zádrhel a automatické hlášení: nahlásit "…" · nahlásit vyp|zap|stav · nastavení hlášení vyp (agent-issue.ts, vlna 25 hl)
      const issue = parseIssueLine(line);
      if (issue) {
        endBlock();
        ops.push({ k: "issue", cmd: issue, line: no });
        return;
      }
      const cloud = parseCloudLine(line);
      if (cloud) {
        endBlock();
        ops.push({ k: "cloud", cmd: cloud, line: no });
        return;
      }
      // přísný režim od tohoto řádku: přísně [vyp] [kromě kód,…] (EN strict, DE streng) – agent-strict.ts, engine/strict.ts
      const strictCmd = parseStrictLine(line);
      if (strictCmd) {
        endBlock();
        ops.push({ k: "strict", ...strictCmd, line: no });
        return;
      }
      // zakázka agenta (vlna 25): zakázka začít model "Příruba" · zakázka stav · zakázka konec (EN job, DE auftrag) – cad/job.ts
      const jobCmd = parseJobLine(line);
      if (jobCmd) {
        endBlock();
        ops.push({ k: "job", cmd: jobCmd, line: no });
        return;
      }
      // přesnost a předání (vlna 25, R23 / R24): překreslit "x", výkres z modelu, předat "…", kóta aN odhad … – handover-parse.ts
      const hand = parseHandoverLine(line);
      if (hand) {
        endBlock();
        ops.push({ k: "handover", cmd: hand, line: no });
        return;
      }
      // otevřít "a.mcad" / open "a.step" / öffnen …: dokument ze vstupních souborů hostitele (engine/ops/open.ts)
      const opened = parseOpenLine(line);
      if (opened) {
        endBlock();
        ops.push({ k: "open", name: opened, line: no, ...(openAsSketch(line) ? { as: "sketch" as const } : {}) });
        return;
      }
      // kontrola [díl "A"|sestava|vše] [díry] [polohy] · porovnat "ref.step" … (agent-check.ts) – null = jiný příkaz
      const chk = parseCheckLine(line);
      if (chk) {
        endBlock();
        ops.push({ ...chk, line: no } as CheckOp);
        return;
      }
      // kontrola vyrobitelnosti (vlna 26, AU26-11) – null = jiný příkaz
      const dfm = parseDfmLine(line);
      if (dfm) {
        endBlock();
        ops.push({ k: "dfm", cmd: dfm, line: no });
        return;
      }
      // výpočet pevnosti (vlna 28, MO28-08) – null = jiný příkaz
      const strength = parseStrengthLine(line);
      if (strength) {
        endBlock();
        ops.push({ k: "strength", cmd: strength, line: no });
        return;
      }
      // uložené úlohy výpočtů (vlna 28, AU28-15) – null = jiný příkaz
      const calcs = parseCalcsLine(line);
      if (calcs) {
        endBlock();
        ops.push({ k: "calcs", cmd: calcs, line: no });
        return;
      }
      // let letadla (vlna 28, LT28-09) – null = jiný příkaz
      const flight = parseFlightLine(line);
      if (flight) {
        endBlock();
        ops.push({ k: "flight", cmd: flight, line: no });
        return;
      }
      // řízený let a přístroje (vlna 28, LT28-11) – null = jiný příkaz
      const cockpit = parseCockpitLine(line);
      if (cockpit) {
        endBlock();
        ops.push({ k: "cockpit", cmd: cockpit, line: no });
        return;
      }
      // příprava 3D tisku (vlna 28, 3T28-01) – null = jiný příkaz
      const print = parsePrintLine(line);
      if (print) {
        endBlock();
        ops.push({ k: "print", cmd: print, line: no });
        return;
      }
      // točivé stroje (vlna 28, SI28-08) – null = jiný příkaz
      const turbo = parseTurboLine(line);
      if (turbo) {
        endBlock();
        ops.push({ k: "turbo", cmd: turbo, line: no });
        return;
      }
      // systémová simulace (vlna 28, LT28-06) – null = jiný příkaz
      const system = parseSystemLine(line);
      if (system) {
        endBlock();
        ops.push({ k: "system", cmd: system, line: no });
        return;
      }
      // hydraulika v čase (vlna 28, LT28-02) – null = jiný příkaz, i ustálený válec SI28-02 (o řádek níž)
      const hydro = parseHydroLine(line);
      if (hydro) {
        endBlock();
        ops.push({ k: "hydro", cmd: hydro, line: no });
        return;
      }
      // materiálová knihovna a převody (vlna 28, NM28) – null = jiný příkaz, i `materiál <označení>` do razítka
      const material = parseMaterialLine(line);
      if (material) {
        endBlock();
        ops.push({ k: "material", cmd: material, line: no });
        return;
      }
      // potrubí a hydraulika (vlna 28, SI28-02) – null = jiný příkaz
      const flow = parseFlowLine(line);
      if (flow) {
        endBlock();
        ops.push({ k: "flow", cmd: flow, line: no });
        return;
      }
      // řemenový pohon (vlna 28, RE28-04) – null = jiný příkaz
      const belt = parseBeltLine(line);
      if (belt) {
        endBlock();
        ops.push({ k: "belt", cmd: belt, line: no });
        return;
      }
      // místa chyb (vlna 28, ZV28-08) – null = jiný příkaz
      const showErr = parseShowLine(line);
      if (showErr) {
        endBlock();
        ops.push({ k: "showError", cmd: showErr, line: no });
        return;
      }
      // teplo v dílu (vlna 28, SI28-03) – null = jiný příkaz
      const heat = parseHeatLine(line);
      if (heat) {
        endBlock();
        ops.push({ k: "heat", cmd: heat, line: no });
        return;
      }
      // souběh proudění a pevnosti (vlna 28, SI28-10) – null = jiný příkaz
      const both = parseCoupleLine(line);
      if (both) {
        endBlock();
        ops.push({ k: "couple", cmd: both, line: no });
        return;
      }
      // aerodynamický tunel (vlna 28, SI28-04) – null = jiný příkaz
      const air = parseTunnelLine(line);
      if (air) {
        endBlock();
        ops.push({ k: "tunnel", cmd: air, line: no });
        return;
      }
      // proudění uvnitř dílu (vlna 28, SI28-05) – null = jiný příkaz
      const inner = parseChannelLine(line);
      if (inner) {
        endBlock();
        ops.push({ k: "channel", cmd: inner, line: no });
        return;
      }
      // přípojky, spojení a hadice dílů pneumatiky (vlna 28, PN28-04) – null = jiný příkaz
      const fit = parsePneuPartLine(line);
      if (fit) {
        endBlock();
        ops.push({ k: "pneuPart", cmd: fit, line: no });
        return;
      }
      // pneumatika v čase a návrh válce (vlna 28, LT28-03, PN28-05) – null = jiný příkaz
      const pneu = parsePneuLine(line);
      if (pneu) {
        endBlock();
        ops.push({ k: "pneu", cmd: pneu, line: no });
        return;
      }
      // drak letadla (vlna 28, LT28-07) – null = jiný příkaz
      const craft = parseAirframeLine(line);
      if (craft) {
        endBlock();
        ops.push({ k: "airframe", cmd: craft, line: no });
        return;
      }
      // součinitele letounu (vlna 28, LT28-08) – null = jiný příkaz
      // zatížení křídla z letu (vlna 28, LT28-13) – null = jiný příkaz
      const load = parseLoadLine(line);
      if (load) {
        endBlock();
        ops.push({ k: "wingload", cmd: load, line: no });
        return;
      }
      const aero = parseAeroLine(line);
      if (aero) {
        endBlock();
        ops.push({ k: "aero", cmd: aero, line: no });
        return;
      }
      // elektrický obvod (vlna 28, LT28-04) – null = jiný příkaz
      const circuit = parseCircuitLine(line);
      if (circuit) {
        endBlock();
        ops.push({ k: "circuit", cmd: circuit, line: no });
        return;
      }
      // rozvin (vlna 27): tvar = prvek historie, stav / export / výkres / plocha = operace – null = jiný příkaz
      const dev = parseDevelopLine(line, no, (l) => `${l} ${(counts[`ext:${l}`] = (counts[`ext:${l}`] ?? 0) + 1)}`);
      if (dev) {
        endBlock();
        ops.push(dev);
        return;
      }
      // funkční prvky a základny: funkční F7 H7 · základna A F3 (vlna 22, bod 18 – agent-functional.ts) – null = jiný příkaz
      const fn = parseFunctionalLine(line);
      if (fn) {
        endBlock();
        ops.push({ k: "functional", cmd: fn, line: no });
        return;
      }
      // výstupy bez dialogu: uložit, export step…, výkres export pdf…, skica export dxf, sdílet, odkaz (agent-out.ts) – null = jiný příkaz
      const out = parseOutLine(...outTokens(line)); // slovo v uvozovkách = název souboru, ne „base64“ / „odkaz“
      if (out) {
        endBlock();
        ops.push({ k: "out", cmd: out, line: no });
        return;
      }
      // předloha: předloha "výkres.dwg" / stav / výtah …, porovnat předloha pohled …, kontrola kót (cad/reference) – null = jiný příkaz
      const ref = parseReferenceLine(line);
      if (ref) {
        endBlock();
        ops.push({ k: "reference", cmd: ref, line: no });
        return;
      }
      // text v uvozovkách je vždy text: nápis „L“, název „D“ (w27slova/quoted-text.ts)
      quoted = maskQuoted(line, canon);
      if (quoted) line = quoted.line;
      // úpravy existujícího modelu a skici (agent-edit.ts): upravit, potlačit / zapnout, smazat <prvek>, přejmenovat, přesunout,
      // duplikovat, zpět / znovu, proměnná, konfigurace; skica "Skica 1" (cíl bloku), entita e3, smazat e3 / v1 / k1, kóta k1 65, odsadit, promítnout
      // „kruhové pole 6“ / „circular pattern 6“ = „pole kruhové 6“ (vlna 25, agent-human.ts)
      {
        const hm = /^(\S+)(\s+)(\S+)/.exec(line);
        if (hm && swapPatternHead([hm[1], hm[3]], canon)) line = hm[3] + hm[2] + hm[1] + line.slice(hm[0].length);
      }
      // šablonovat "A" "B" / tažení "Profil" po "Dráha" = prvek loft / sweep (vlna 25, agent-loft.ts)
      {
        const ls = loftSweepLine(line, canon, (w) => (SYN[fold(w)] ? null : typoOf(w, synWords())));
        if (ls) line = ls;
      }
      // trubka ohýbaná D d r R body x y z; … = prvek tube.bent (TR28-01, w28trubky/text.ts)
      line = bentTubeLine(line) ?? line;
      // pole po křivce "Skica 1" 5 [rozteč P] [pevně] = prvek pattern kind=curve (vlna 25, agent-loft.ts)
      {
        const cp = curvePatternLine(line, canon);
        if (cp) line = cp;
      }
      // otočit / posunout TĚLESO: otoč o 90 kolem X, posunout o 10 0 0 (vlna 25, agent-xform.ts) – entity skici zůstávají nástrojům skici
      const xf = parseXformLine(tokenize(line), canon);
      if (xf) {
        endBlock();
        const f = { ...xf.feature, name: named("transform") } as Feature;
        if (xf.body) f.body = bodyName([xf.body]);
        ops.push({ k: "feature", feature: f, line: no });
        return;
      }
      // TV27: umístit k, odečíst, smazat těleso, těleso aktualizovat (w27tvary/text-bodies.ts) – null = jiný příkaz
      const bl = parseBodiesLine(tokenize(line), (label) => `${label} ${(counts[label] = (counts[label] ?? 0) + 1)}`);
      if (bl) {
        endBlock();
        ops.push("refresh" in bl ? { k: "body", name: "", refresh: true, line: no } : { k: "feature", feature: bl.feature, line: no });
        return;
      }
      const ed = parseEditLine(line, block !== null, no);
      if (ed) {
        if ("pop" in ed) {
          endBlock();
          ops.push({ k: "pop", line: no });
          return;
        }
        if (ed.block !== "keep" && ed.block !== "close") endBlock();
        if (ed.block === "open" && ed.cmd.kind === "openSketch") block = { sketch: ed.cmd.target };
        const blk = ed.block === "end" ? null : (block ??= {});
        if (blk) blk.last = undefined;
        ops.push({ k: "edit", cmd: ed.cmd, line: no, ...(blk?.sketch ? { sketch: blk.sketch } : {}) });
        if (blk && ed.entities) {
          const op: Extract<AgentOp, { k: "entities" }> = { k: "entities", entities: splitEntities(ed.entities, isEntityWord).flatMap((s) => parseEntities(tokenize(s))), line: no, ...(blk.sketch ? { sketch: blk.sketch } : {}) };
          ops.push(op);
          blk.last = op;
        }
        if (ed.block === "close") endBlock(); // skica dokončit / zavřít: cílem je ještě skica bloku, další řádky už ne
        return;
      }
      // skica: `skica XY [odsazení 5]: kružnice 165; obdélník 60 40`
      const colon = line.indexOf(":");
      const headTokens = tokenize(colon >= 0 ? line.slice(0, colon) : line);
      const cmd = canon(headTokens[0] ?? "");
      const isEntity = ENTITY.has(cmd) || (cmd === "construction" && ENTITY.has(canon(headTokens[1] ?? "")));
      if (cmd === "sketch" || (cmd !== "constraint" && cmd !== "dim" && !isEntity)) endBlock();
      // plech: tvářecí nástroje a křížový zlom (agent-sheet.ts) – null = jiný příkaz
      const sheetOp = parseSheetLine(line, no, (l) => `${l} ${(counts[`ext:${l}`] = (counts[`ext:${l}`] ?? 0) + 1)}`);
      if (sheetOp) {
        ops.push(sheetOp);
        return;
      }
      // svary (agent-welds.ts): svar koutový / tupý V… / děrový / bodový / tabulka – null = jiný příkaz
      const weldOp = parseWeldLine(line, no, (l) => `${l} ${(counts[`ext:${l}`] = (counts[`ext:${l}`] ?? 0) + 1)}`);
      if (weldOp) {
        ops.push(weldOp);
        return;
      }
      // pružiny z tabulky (agent-springs.ts): pružina tlačná / tažná / zkrutná / talířová / tabulka / nápověda – null = jiný příkaz
      const springOp = parseSpringLine(line, no, (l) => `${l} ${(counts[`ext:${l}`] = (counts[`ext:${l}`] ?? 0) + 1)}`);
      if (springOp) {
        ops.push(springOp);
        return;
      }
      // kola a ozubení (agent-gears.ts): kolo <druh> … / soukolí … / kolo tabulka / kolo nápověda – null = jiný příkaz
      // `akce gear.wizard <druh> …` = `kolo <druh> …`, `akce gear.pair <druh> …` = `soukolí <druh> …` (akce s parametry provede, AKCE-gear.*)
      const gearAct = /^(?:akce|action|aktion)\s+gear\.(wizard|pair)\s+(\S.*)$/i.exec(line);
      const gearOps = parseGearLine(gearAct ? `${gearAct[1].toLowerCase() === "pair" ? "soukolí" : "kolo"} ${gearAct[2]}` : line, no, { sub: parseAgentText });
      if (gearOps) {
        ops.push(...gearOps);
        return;
      }
      if (cmd === "sketch") {
        // RPL-N-SKICA-STAV (kolo 6): neznámé slovo v hlavičce skici se dřív tiše zahodilo („skica stav“ založila prázdnou
        // Skica 2) – `skica stav` = výpis stavu (skici s entitami, vazbami a profilem), jiné slovo = chyba zápisu
        // vlna 25 A18b: „skica XY odsazení 20 mm:“ – mm za číslem je jen jednotka (dřív ✗ neznámé slovo „mm“)
        for (let k = headTokens.length - 1; k > 1; k--) if (fold(headTokens[k]) === "mm" && isNum(headTokens[k - 1])) headTokens.splice(k, 1);
        {
          const o0 = parseOpts(headTokens.slice(1));
          const extra = sketchOnSpec(headTokens.slice(1), o0) ? [] : o0.strings.filter((w) => !PLANES[fold(w)] && canon(w) !== "plane"); // „skica rovina XZ“ = základní rovina
          if (extra.length === 1 && colon < 0 && canon(extra[0]) === "status" && !o0.free.length && !Object.keys(o0.nums).length && !Object.keys(o0.words).length) {
            ops.push({ k: "status", line: no });
            return;
          }
          if (extra.length) throw new Error(tr("skica: neznámé slovo „{0}“ – skica XY|XZ|YZ [odsazení N] [název \"…\"]: entity …; skica plocha F3 | rovina \"…\"; výpis skic: skica stav", extra.join(" ")));
          // číslo hned za základní rovinou („skica XY 30:“) je její odsazení jako u `rozdělit XY 30`; dřív se tiše zahodilo
          const planeNums = o0.strings.some((w) => PLANES[fold(w)]) ? [...(o0.nums.offset ?? []), ...o0.free] : [];
          if (planeNums.length > 1) throw new Error(tr("skica: číslo „{0}“ navíc – odsazení roviny se píše skica XY odsazení 30", planeNums[1]));
        }
        // id doplní založená skica; nepovede-li se řádek přečíst, entity bloku ohlásí, že skica nevznikla (nepřidají se do jiné skici)
        const blk: NonNullable<typeof block> & { sketch: SketchTarget } = (block = { sketch: { id: "", line: no } });
        // REG-2-4: entity za dvojtečkou se přečtou PŘED založením skici (i před číslem názvu) – odmítnutý řádek (✗ parse.error) nesmí nechat prázdnou skicu
        const ents =
          colon >= 0
            ? splitEntities(line.slice(colon + 1), isEntityWord).flatMap((s) => parseEntities(tokenize(s)))
            : [];
        const o = parseOpts(headTokens.slice(1));
        const on = sketchOnSpec(headTokens.slice(1), o);
        const planeWord = o.strings.map(fold).find((w) => PLANES[w]);
        const plane: PlaneName = planeWord ? PLANES[planeWord] : "XY";
        const f: Feature = { id: uid(), name: named("sketch", o.words.name?.join(" ")), type: "sketch", plane: { kind: "base", name: plane, offset: o.nums.offset?.[0] ?? (planeWord ? o.free[0] : undefined) ?? 0 }, entities: [] };
        // obecná rovina: `skica počátek x y z normála nx ny nz [osax ux uy uz]` – osa X skici se bez zadání zvolí kolmo na normálu
        if (o.nums.normal?.length) {
          if (o.nums.normal.length < 3) throw new Error(tr("skica v obecné rovině potřebuje normálu třemi čísly: skica počátek x y z normála nx ny nz [osax ux uy uz]"));
          const n = unit([o.nums.normal[0], o.nums.normal[1], o.nums.normal[2]]);
          const og = o.nums.origin ?? [];
          const xr = o.nums.xdir && o.nums.xdir.length >= 3 ? ([o.nums.xdir[0], o.nums.xdir[1], o.nums.xdir[2]] as Vec3) : Math.abs(n[0]) < 0.9 ? ([1, 0, 0] as Vec3) : ([0, 1, 0] as Vec3);
          const d = xr[0] * n[0] + xr[1] * n[1] + xr[2] * n[2];
          const x = unit([xr[0] - d * n[0], xr[1] - d * n[1], xr[2] - d * n[2]]);
          f.plane = { kind: "custom", origin: [og[0] ?? 0, og[1] ?? 0, og[2] ?? 0], normal: n.map(r6) as Vec3, xDir: x.map(r6) as Vec3 };
        }
        blk.sketch.id = f.id;
        ops.push(on ? { k: "sketchOn", feature: f, ...on, line: no } : { k: "feature", feature: f, line: no });
        if (colon >= 0) {
          const op: Extract<AgentOp, { k: "entities" }> = { k: "entities", entities: ents, line: no, sketch: blk.sketch };
          ops.push(op);
          blk.last = op;
        }
        return;
      }
      if (isEntity) {
        const blk = (block ??= {});
        const ents = splitEntities(line, isEntityWord).flatMap((s) => parseEntities(tokenize(s)));
        const op: Extract<AgentOp, { k: "entities" }> = { k: "entities", entities: ents, line: no, ...(blk.sketch ? { sketch: blk.sketch } : {}) };
        ops.push(op);
        blk.last = op;
        return;
      }
      // vazby a kóty ve skice bloku (jinak v poslední skice): `vazba kolmo e1 e2; …`, `kóta délka e1 50; …` – po řádku se skica vyřeší
      if (cmd === "constraint" || cmd === "dim") {
        const blk = (block ??= {});
        const rest = line.replace(/^\s*\S+/, "");
        const target = blk.sketch ? { sketch: blk.sketch } : {};
        if (isJoinLine(line)) ops.push({ k: "constraints", items: [], join: true, line: no, ...target });
        else ops.push(cmd === "constraint" ? { k: "constraints", items: parseConstraints(rest), line: no, ...target } : { k: "dims", items: parseDims(rest), line: no, ...target });
        blk.last = undefined;
        return;
      }
      // nápověda polí: prvek nápověda <typ> · nápověda <typ> · help · hilfe; hledání a tahák: nápověda hledat … · nápověda tahák (agent-help.ts)
      const help = parseFeatureHelp(cmd, line.replace(/^\s*\S+/, ""), { types: FEATURE_TYPES, labels: FEATURE_LABEL, canon, defaults: featureDefaults });
      if (help) {
        ops.push(Array.isArray(help) ? { k: "info", lines: help, line: no } : { k: "info", lines: [], help, line: no });
        return;
      }
      if (cmd === "feature") {
        ops.push(parseGenericFeature(line.replace(/^\s*\S+/, ""), named, no));
        return;
      }
      // plochy třídy A: výplň, přechod, prodloužení, CV body; analýza návaznosti / hřebenů (agent-surfaces.ts) – null = jiný příkaz
      const sl = parseSurfaceLine(tokenize(line));
      if (sl) {
        ops.push(sl.op === "feature" ? { k: "feature", feature: sl.feature, line: no } : { k: "surf", cmd: sl.cmd, line: no });
        return;
      }
      // řez, styl zobrazení, barva plochy, akce, analýzy, formařské nástroje (agent-api.ts) – null = jiný příkaz
      // nastavení <klíč> <hodnota> · výpis · výchozí · export · import · zkratka (agent-settings.ts, vlna 24 r4 – SET*, KSET)
      const api = parseSettingsCommand(tokenize(line)) ?? parseApiCommand(tokenize(line));
      if (api) {
        ops.push({ k: "api", cmd: api, line: no });
        return;
      }
      // označení závitu s mezerami („m18 x 1,5“, „M18 ×1.5“) = jedno slovo u závitu a díry (vlna 22, bod 22d – thread-spec.ts)
      // lidské zápisy (kolem osy Z, 90°, 1,5 rad, 4x, R2, 1x45° – vlna 25, agent-human.ts)
      const px = patternExtras(cmd, humanTokens(cmd, cmd === "thread" || cmd === "hole" ? mergeThreadTokens(tokenize(line).slice(1)) : tokenize(line).slice(1), canon)); // pole: „celé“, „vynechat 2 3“ (w27tvary)
      const picked = cmd === "extrude" || cmd === "revolve" ? takeCurves(px.tokens) : { rest: px.tokens }; // křivky e1 e2 (w28profil/text.ts)
      // „díra 10H7 skrz“, „zahloubení 6 do hloubky 4“ (w28vety/hole-line.ts)
      const plain = cmd === "hole" ? plainHole(picked.rest, canon) : null;
      const tokens = plain?.tokens ?? picked.rest;
      // díra: dno ploché, hrot N, jádro / vrták [N], M8 (agent-hole.ts); hodnota názvu / materiálu… zůstane obecnému parseru
      // díra polárně Ø216 11,25 = poloha na roztečné kružnici ze zadaného průměru (vlna 25 kolo 4, agent-hole-polar.ts)
      const hx = cmd === "hole" ? holeTextExtras(polarHoleTokens(tokens) ?? tokens, (t) => (WORD_OPTS.has(canon(t)) && !["axis", "direction", "thread"].includes(canon(t)) ? "words" : FLAGS.has(canon(t)) || NUM_OPTS.has(canon(t)) || WORD_OPTS.has(canon(t)) ? "key" : null)) : null;
      // sledované volby: co obsluha příkazu nepřečte, je ⚠ parse.unused (5.2 č. 1; jen příkazy čtené z těchto voleb – UNUSED_CHECK)
      const tracked = trackOpts(parseOpts(hx ? hx.rest : cmd === "extrude" ? extrudeOptTokens(tokens) : tokens), (k) => tokens.find((t) => canon(t) === k) ?? k); // vysunout: bez „směr body V1 V5“ / „k tělesu“ (agent-extr.ts)
      const o = tracked.opts;
      let switched = false;
      const nm = o.words.name?.join(" ");
      // `… těleso 2` za prvkem = cílové těleso prvku; s „nové“ je to název nově založeného tělesa
      const targetBody = cmd !== "body" && cmd !== "copybody" && cmd !== "combine" && cmd !== "add" && o.words.body?.length ? bodyName(o.words.body) : "";
      const before = ops.length;
      let ownBody = false; // primitiva a odkazy (agent-prim / agent-gaps) čtou těleso samy – CS „osa body V1 V5“ ≠ EN „body“ = těleso
      try {
      // tvary 7. vlny: zaoblit … setback / eliptické, úkos … [dělicí "Skica"] [stupňovitý] (agent-shapes.ts); null = běžný zápis
      const shp = parseShapesLine(cmd, tokens, (t, given) => named(t, given ?? nm), no);
      if (shp) {
        ops.push(shp);
        return;
      }
      // primitiva (kvádr, válec, koule, kužel, trubka, pružina, závit): poloha odkazem, osa směrem, operace (agent-prim.ts);
      // osa / směr / rovina odkazem u rotace, pole, zrcadlení a sražení s úhlem (agent-gaps.ts) – null = běžný zápis níže
      const po = { parse: parseOpts, canon, isKey: (t: string) => FLAGS.has(canon(t)) || NUM_OPTS.has(canon(t)) || WORD_OPTS.has(canon(t)) };
      const prim = parseSolidLine(tokenize(line)[0] ?? "", tokens, po, (x, given) => given ?? nm ?? `${tr(getExt(x)?.label ?? x)} ${(counts[x] = (counts[x] ?? 0) + 1)}`, no) ?? parsePrimLine(cmd, tokens, po, (t, given) => named(t, given ?? nm), no) ?? parseGapLine(cmd, tokens, po, (t) => named(t, nm), no);
      if (prim) {
        ops.push(prim);
        ownBody = true;
        return;
      }
      switched = true;
      switch (cmd) {
        case "new": {
          const what = /^\s*\S+\s+["„']/.test(line) ? "part" : canon(tokens[0] ?? "part"); // `nový "Kostka"` = díl
          const { name, mode } = newDocTail(line); // opakovaný běh: `nový díl "A" znovu|nový` (agent-runs.ts)
          ops.push({ k: "new", name: name || (what === "assembly" ? tr("Nová sestava") : tr("Nový díl")), assembly: what === "assembly", line: no, ...(mode ? { reuse: mode } : {}) });
          return;
        }
        case "name":
          ops.push({ k: "meta", patch: { name: tokens.join(" ") }, line: no });
          return;
        case "material": {
          // známá třída (hustota) → material; cokoli jiného (ČSN 11 423, 1.0503, EN AW-6082) = označení do razítka
          // označení s rozpoznanou třídou (EN AW-6082 → hliník, 1.4301 → nerez…) nastaví i hustotu (ℹ material.class, 5.2 č. 37);
          // totéž pravidlo jako komponenta sestavy a pole označení v GUI (material-designation.ts, vlna 22 kolo 6)
          // LT28-29: „materiál PUR pěna hustota 0,06“ – dřív šlo celé do označení a hustota zůstala neznámá (⚠ nešlo odstranit)
          const at = tokens.findIndex((t, i) => i > 0 && i < tokens.length - 1 && /^(hustota|density|dichte|rho|měrná-hmotnost)$/i.test(t));
          const own = at > 0 ? { k: "meta" as const, patch: { density: parseMassValue("density", tokens.slice(at + 1)) }, line: no } : null;
          const patch = designationPatch((at > 0 ? tokens.slice(0, at) : tokens).join(" ").trim());
          const mat = { k: "meta" as const, patch, line: no };
          // neznámé označení: hustota napřed (bez ⚠); známá třída vlastní hustotu ruší, proto až za ní
          ops.push(...(!own ? [mat] : patch.material === undefined ? [own, mat] : [mat, own]));
          return;
        }
        case "density":
          ops.push({ k: "meta", patch: { density: parseMassValue("density", tokens) }, line: no });
          return;
        case "piecemass":
          ops.push({ k: "meta", patch: { massEach: parseMassValue("massEach", tokens) }, line: no });
          return;
        case "partno": {
          // číslo "MD-001" · číslo auto = bez čísla; zapisuje se do údajů dílu a do razítka listů, které už jsou
          const v = tokens.join(" ").trim();
          if (!v) throw new Error(tr("číslo: zadejte číslo výkresu dílu, např. číslo \"MD-001\" (zrušit: číslo auto)"));
          ops.push({ k: "meta", patch: { number: /^auto$/i.test(v) ? null : v }, line: no });
          return;
        }
        case "color":
          ops.push({ k: "meta", patch: { color: tokens[0] }, line: no });
          return;
        case "supply": {
          // druh nakupovaný [katalog "…"] [výrobce "…"] [rozměr "…"] [třída "…"] · druh auto = výchozí podle původu dílu
          ops.push({ k: "meta", patch: { supply: parseSupplyTokens(tokens) }, line: no });
          return;
        }
        case "extrude": {
          // šikmý směr / sklon, výška kolmo, úkos dovnitř / ven s břitem, ukončení k tělesu / ploše… (agent-extr.ts)
          ops.push({ k: "feature", feature: { ...extrudeFromText(tokens, parseOpts, () => ({ id: uid(), name: named("extrude", nm) })), ...(picked.curves ? { curves: picked.curves } : {}) }, line: no });
          return;
        }
        case "revolve": {
          const ang = o.free[0] ?? o.nums.angle?.[0] ?? 360;
          // osa kladným jednotkovým vektorem (osa 1 0 0) = globální osa; cokoli jiného neznámého = ✗ parse.axis (5.2 č. 4 – dřív tiše osa Y skici)
          const UNIT: Record<string, string> = { "1 0 0": "x", "0 1 0": "y", "0 0 1": "z" };
          const ax = UNIT[(o.words.axis ?? []).map((w) => (isNum(w) ? String(num(w)) : w)).join(" ")] ?? fold(o.words.axis?.join(" ") ?? "");
          if (ax && !["x", "y", "z", "sketchx", "sketchy"].includes(ax)) throw new CodedParseError("parse.axis", tr("neznámá osa rotace „{0}“ – osa X | Y | Z (osa skici Y je výchozí; odkazem: osa body V1 V5, osa hrana E3)", o.words.axis!.join(" ")));
          const f: Feature = { id: uid(), name: named("revolve", nm), type: "revolve", sketchId: "$last", angle: ang, axis: ax === "x" || ax === "sketchx" ? "x" : "y", mode: o.flags.has("cut") || o.flags.has("intersect") || o.flags.has("newbody") || o.flags.has("add") ? modeOf(o) : "$auto" as unknown as "add", ...(picked.curves ? { curves: picked.curves } : {}) };
          if (ax === "x" || ax === "y" || ax === "z") f.axisDef = { kind: "global", axis: AXES[ax] };
          // záporný úhel = opačný smysl (vlna 25, A18): u globální osy = osa opačně (dvěma body), jinak ✗ s radou (jádro bere 0–360°)
          if (ang < 0) {
            if (!(ax === "x" || ax === "y" || ax === "z")) throw new Error(tr("rotovat {0}: záporný úhel = opačný smysl – zadejte osu: rotovat {0} osa X|Y|Z (nebo rotovat {1} osa body V5 V1)", ang, -ang));
            const d: Vec3 = ax === "x" ? [-1, 0, 0] : ax === "y" ? [0, -1, 0] : [0, 0, -1];
            f.angle = -ang;
            f.axisDef = { kind: "twoPoints", a: { kind: "xyz", p: [0, 0, 0] }, b: { kind: "xyz", p: d } };
          }
          ops.push({ k: "feature", feature: f, line: no });
          return;
        }
        case "hole": {
          // závitová díra nepotřebuje průměr (tabulkový vrták); zadaný průměr má přednost – holeThreadDrill (agent-hole.ts)
          const thr = o.words.thread?.[0] ?? hx?.thread;
          if (!thr && (hx?.drill || hx?.drillD)) throw new Error(tr("díra: „jádro“ a „vrták“ platí jen pro závitovou díru: díra závit M8 hloubka 20 jádro"));
          const dIn = o.free[0] ?? o.nums.diameter?.[0];
          if (!((dIn ?? 0) > 0) && !(thr && dIn === undefined)) throw new Error(tr("díra potřebuje průměr: díra 8,5 [hloubka 20 | skrz] v X Y [Z]"));
          const d = dIn ?? 0;
          const axis = axisOf(o);
          // polohy po skupinách: každé „v“ = jedna díra, 2 čísla (na povrchu tělesa v ose vrtání) nebo 3 (x y z) – agent-hole.ts
          const pos = holePositions(o.groups?.at ?? [], axis);
          // „k tělesu“ (EN „to body“, DE „bis Körper“) = po první stěnu stávajícího tělesa ve směru vrtání (jako u vysunutí)
          const toBody = hasPhrase(tokens, TO_BODY);
          const f: Feature = { id: uid(), name: named("hole", nm), type: "hole", position: pos.position, axis, flip: o.flags.has("reverse"), diameter: d, depth: o.flags.has("through") || toBody ? 0 : (o.nums.depth?.[0] ?? 0), cbDiameter: o.nums.counterbore?.[0] ?? 0, cbDepth: o.nums.counterbore?.[1] ?? 0 };
          if (toBody) f.end = { kind: "toBody" };
          // „skrz“ vrtá od zadaného bodu jen ve směru vrtání; „obousměrně“ = skrz celé těleso na obě strany od bodu
          else if (o.flags.has("bothways") || o.flags.has("symmetric")) f.bothWays = true;
          if (pos.points) f.points = pos.points.map((p) => ({ kind: "xyz", p }));
          // šikmá díra: `směr vx vy vz` = směr vrtání; `sklon úhel [směr +X]` = odklon od osy díry (výchozí k další ose: Z→X, X→Y, Y→Z)
          const dv = dirOf(o.words.direction);
          const tiltDeg = o.nums.tilt?.[0];
          if (tiltDeg !== undefined) {
            const ax: Vec3 = axis === "X" ? [1, 0, 0] : axis === "Y" ? [0, 1, 0] : [0, 0, 1];
            const toward = unit(dv ?? (axis === "X" ? [0, 1, 0] : axis === "Y" ? [0, 0, 1] : [1, 0, 0]));
            const a = (tiltDeg * Math.PI) / 180;
            const down = o.flags.has("reverse") ? 1 : -1; // výchozí vrtání proti ose (shora dolů)
            f.dirDef = { kind: "vector", v: [0, 1, 2].map((i) => r6(down * ax[i] * Math.cos(a) + toward[i] * Math.sin(a))) as Vec3 };
            f.flip = true;
          } else if (dv) {
            f.dirDef = { kind: "vector", v: unit(dv).map(r6) as Vec3 };
            f.flip = !o.flags.has("reverse");
          }
          if (o.nums.counterbore?.length && o.nums.countersink?.length) throw new Error(tr("díra: „zahloubení“ a „kuželové“ najednou nejde – zadejte jedno: zahloubení D2 H2 (válcové) nebo kuželové D2 [úhel]"));
          if (o.nums.counterbore?.length) f.kind = "counterbore";
          if (o.nums.countersink?.length) {
            f.kind = "countersink";
            f.csDiameter = o.nums.countersink[0];
            f.csAngle = o.nums.countersink[1] ?? 90;
          }
          let note: string | undefined;
          if (thr) {
            const t = threadByName(thr);
            if (!t) throw new Error(tr("neznámý závit „{0}“ – M2 až M100, hrubé nebo jemné stoupání (M18×1,5)", thr));
            // zahloubení + závit = zahloubení + vrták + závit (B4: dřív se zahloubení tiše zahodilo)
            if (f.kind === "counterbore" || f.kind === "countersink") f.head = f.kind;
            f.kind = "tapped";
            f.thread = t.name;
            const td = holeThreadDrill(dIn, t, hx ?? {});
            f.diameter = td.diameter;
            if (td.tapDrill) f.tapDrill = td.tapDrill;
            note = td.note;
            if (o.nums.threaddepth?.[0]) f.threadDepth = o.nums.threaddepth[0];
          }
          // dno slepé díry: hrot vrtáku (tipAngle) nebo ploché (180)
          if (hx?.tip !== undefined) {
            if (f.end || !(f.depth > 0)) throw new Error(tr("díra: „dno ploché“ / „hrot“ platí jen pro slepou díru s hloubkou: díra 10 hloubka 12 dno ploché"));
            f.tipAngle = hx.tip;
          }
          const fillTop = pos.fill.some(Boolean);
          ops.push({ k: "feature", feature: f, line: no, fillTop, ...(fillTop && pos.points ? { fillPoints: pos.fill } : {}), ...(note ? { note } : {}) });
          if (plain?.fit) {
            if (thr) throw new Error(tr("díra: uložení {0} patří hladké díře – závit má toleranci u označení: díra závit M8-6H skrz v X Y", plain.fit));
            endBlock();
            ops.push({ k: "functional", cmd: { kind: "mark", target: [f.name, plain.fit], sizeOnly: true }, line: no });
          }
          return;
        }
        case "fillet":
        case "chamfer": {
          const v = o.free[0] ?? o.nums.radius?.[0];
          if (!(v > 0)) throw new Error(cmd === "fillet" ? tr("zaoblit potřebuje poloměr: zaoblit 2 [hrany svislé]") : tr("srazit potřebuje velikost: srazit 1 [hrany horní]"));
          const rule = (o.words.edges ?? []).map(fold).concat(numRule(o));
          const feature: Feature = cmd === "fillet" ? { id: uid(), name: named("fillet", nm), type: "fillet", radius: v, edges: "all" } : { id: uid(), name: named("chamfer", nm), type: "chamfer", distance: v, edges: "all" };
          // vlna 25 A18b: „vše“ + neznámé slovo (zaoblit 3 hrany vše setbak 5) dřív tiše všechny hrany – pravidlo se ověří předem
          if (rule.some((w) => w === "vse" || w === "all")) selectEdges(rule.filter((w) => !NUMBERED.e.test(w)), [], [[0, 0, 0], [1, 1, 1]]);
          if (!rule.length || rule.includes("vse") || rule.includes("all")) ops.push({ k: "feature", feature, line: no });
          else ops.push({ k: "select", feature, rule, line: no });
          return;
        }
        case "shell": {
          const t = o.free[0];
          if (!(t > 0)) throw new Error(tr("skořepina potřebuje tloušťku: skořepina 2 [otevřít +Z]"));
          const rule = (o.words.open ?? []).map(fold);
          const feature: Feature = { id: uid(), name: named("shell", nm), type: "shell", thickness: t, faces: [] };
          if (rule.length) ops.push({ k: "select", feature, rule, line: no });
          else ops.push({ k: "feature", feature, line: no });
          return;
        }
        case "pattern": {
          const isCirc = o.flags.has("circular");
          if (isCirc) {
            const count = o.free[0] ?? o.nums.count?.[0];
            if (!(count >= 2)) throw new Error(tr("pole kruhové potřebuje počet: pole kruhové 6 [úhel 360] [osa Z]"));
            const c = o.nums.at ?? [0, 0, 0];
            ops.push({ k: "feature", feature: { id: uid(), name: named("pattern", nm), type: "pattern", featureId: "$last", kind: "circular", count, angle: o.nums.angle?.[0] ?? 360, axis: axisOf(o), center: [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0] }, line: no });
            return;
          }
          const counts = o.nums.count ?? [];
          const count = o.free[0] ?? counts[0];
          // rozteč má jednu hodnotu na směr; záporná rozteč = opačný směr (vlna 25, A18 – dřív „pole 3 rozteč 20 2 rozteč 15“ tiše jen 3 kusy)
          if ((o.groups?.spacing ?? []).some((g) => g.length > 1)) throw new Error(tr("pole: rozteč má jednu hodnotu – druhý směr pište za směr prvního: pole 3 rozteč 20 směr X 2 rozteč 15 směr Y"));
          const spRaw = o.nums.spacing ?? [];
          const sp = spRaw.map(Math.abs);
          if (!(count >= 2) || !(sp[0] > 0)) throw new Error(tr("pole potřebuje počet a rozteč: pole 4 rozteč 25 [směr X] [počet 3 rozteč 20 směr Y]"));
          const dirs = o.words.direction ?? [];
          const dirList: Vec3[] = [];
          for (let j = 0; j < dirs.length; ) {
            if (isNum(dirs[j]) && j + 2 < dirs.length) {
              dirList.push([num(dirs[j]), num(dirs[j + 1]), num(dirs[j + 2])]);
              j += 3;
            } else {
              const v = dirOf([dirs[j]]);
              if (v) dirList.push(v);
              j++;
            }
          }
          const neg = (v: Vec3, s: number | undefined): Vec3 => ((s ?? 0) < 0 ? (v.map((x) => (x ? -x : 0)) as Vec3) : v);
          const f: Feature = { id: uid(), name: named("pattern", nm), type: "pattern", featureId: "$last", kind: "linear", count, spacing: sp[0], direction: neg(dirList[0] ?? [1, 0, 0], spRaw[0]) };
          const count2 = o.free[1] ?? counts[1];
          if (count2 >= 2 && sp[1] > 0) {
            f.count2 = count2;
            f.spacing2 = sp[1];
            f.direction2 = neg(dirList[1] ?? [0, 1, 0], spRaw[1]);
          }
          ops.push({ k: "feature", feature: f, line: no });
          return;
        }
        case "mirror": {
          const planeWord = o.strings.map(fold).find((w) => PLANES[w]);
          // neznámé slovo (zrcadlit QQ) dřív tiše = YZ (vlna 25, A18)
          const MIRROR_FILL = new Set(["podle", "dle", "pres", "kolem", "about", "across", "over", "by", "an", "um", "entlang", "nach"]);
          const odd = o.strings.find((w) => !PLANES[fold(w)] && !MIRROR_FILL.has(fold(w)));
          if (odd !== undefined) throw new Error(tr("zrcadlit: neznámá rovina „{0}“ – zrcadlit XY|XZ|YZ [odsazení N] · zrcadlit plocha F3 · zrcadlit rovina \"Rovina 1\"", odd));
          ops.push({ k: "feature", feature: { id: uid(), name: named("mirror", nm), type: "mirror", plane: planeWord ? PLANES[planeWord] : "YZ", offset: o.nums.offset?.[0] ?? 0, keepOriginal: true }, line: no });
          return;
        }
        case "text": {
          const str = o.strings.find(isQuotedMark) ?? o.strings[0]; // nápis v uvozovkách smí stát i za rovinou
          if (!str) throw new Error(tr("text potřebuje nápis v uvozovkách: text \"ABC\" výška 10 hloubka 1 v X Y [Z]"));
          const at = o.nums.at ?? [];
          const rest = o.strings.filter((_, i) => i !== o.strings.indexOf(str));
          const planeWord = rest.map(fold).find((w) => PLANES[w]);
          // vlna 25 A18b: neznámé slovo (překlep „hlubka“) dřív tiše výchozí hloubka – ✗ s radou (w25a18/text-words.ts)
          textOddWords(rest, fold, PLANES, headTokens[0]);
          ops.push({ k: "feature", feature: { id: uid(), name: named("text", nm), type: "text", text: str, height: o.nums.height?.[0] ?? o.free[0] ?? 10, depth: o.nums.depth?.[0] ?? o.free[1] ?? 1, plane: { kind: "base", name: planeWord ? PLANES[planeWord] : "XY", offset: at[2] ?? 0 }, position: [at[0] ?? 0, at[1] ?? 0], angle: o.nums.angle?.[0] ?? 0, mode: o.flags.has("engrave") || o.flags.has("cut") ? "cut" : "add" }, line: no, fillTop: at.length < 3 });
          return;
        }
        case "body": {
          const name = bodyName(tokens.filter((t) => canon(t) !== "body"));
          if (!name) throw new Error(tr("těleso potřebuje název nebo číslo: těleso 2 (= „Těleso 2“) – další prvky pak pracují s ním"));
          ops.push({ k: "body", name, line: no });
          return;
        }
        case "splitbodies": {
          // rozdělit [tělesa] XY|XZ|YZ [odsazení N] [těleso Zdroj] [jako Název]
          const planeWord = o.strings.map(fold).find((w) => PLANES[w]);
          // vlna 25 kolo 8 (a18): neznámá rovina (rozdělit ZY) dřív jen ⚠ parse.unused a tiše rovina XY
          const oddPlane = o.strings.find((w) => !PLANES[fold(w)] && !SPLIT_FILL.has(fold(w)));
          if (oddPlane !== undefined) throw new Error(tr("rozdělit: neznámá rovina „{0}“ – rozdělit XY|XZ|YZ [odsazení N] [jako Název]", oddPlane));
          const f: Feature = { id: uid(), name: named("splitBodies", nm), type: "splitBodies", plane: planeWord ? PLANES[planeWord] : "XY", offset: o.nums.offset?.[0] ?? o.free[0] ?? 0 };
          if (o.words.as?.length) f.nameB = bodyName(o.words.as);
          ops.push({ k: "feature", feature: f, line: no });
          return;
        }
        case "splitcut":
          // rozříznout XY|XZ|YZ [odsazení N] [obráceně] – prvek Rozříznout (w25a18/split-cut.ts)
          ops.push({ k: "feature", feature: splitCutFeature(o, fold, PLANES, { id: uid(), name: named("split", nm) }), line: no });
          return;
        case "copybody": {
          // kopie [těleso Zdroj] [posun dx dy dz] [jako Název]
          const t = o.nums.offset ?? o.nums.at ?? [];
          const f: Feature = { id: uid(), name: named("copyBody", nm), type: "copyBody", source: o.words.body?.length ? bodyName(o.words.body) : "", translate: [t[0] ?? 0, t[1] ?? 0, t[2] ?? 0] };
          if (o.words.as?.length) f.newName = bodyName(o.words.as);
          ops.push({ k: "feature", feature: f, line: no });
          return;
        }
        case "add":
        case "combine": {
          // sloučit <cíl> <nástroj> [odebrat|průnik] [ponechat] – tělesa číslem (2 = „Těleso 2“) nebo názvem v uvozovkách
          const names: string[] = [];
          const flags = new Set<string>();
          const cl = takeClearance(tokens);
          for (const t of cl.tokens) {
            const c = canon(t);
            if (c === "body") continue;
            if (c === "cut" || c === "intersect" || c === "add" || c === "keep") flags.add(c);
            else names.push(bodyName([t]));
          }
          if (names.length !== 2) throw new Error(tr("sloučit potřebuje dvě tělesa: sloučit <cíl> <nástroj> [odebrat|průnik] [ponechat] – např. sloučit 1 2 odebrat"));
          ops.push({ k: "feature", feature: { id: uid(), name: named("combine", nm), type: "combine", target: names[0], tool: names[1], op: flags.has("cut") ? "cut" : flags.has("intersect") ? "intersect" : "add", keepTool: flags.has("keep"), ...(cl.clearance && flags.has("cut") ? { clearance: cl.clearance } : {}) }, line: no });
          return;
        }
        case "library": {
          // normálie M8x30 [v x y z] – text za příkazem jde do hledání knihovny
          // „na“ bez čísla patří do označení (vidlice na pístnici M16x1,5)
          const i = tokens.findIndex((t, k) => canon(t) === "at" && /^[+-]?[\d.,]+$/.test(tokens[k + 1] ?? ""));
          if (i < 0) void o.words.at;
          const query = (i >= 0 ? tokens.slice(0, i) : tokens).join(" ").trim();
          if (!query) throw new Error(tr("normálie potřebuje označení: normálie M8x30 · normálie ložisko 6204 · normálie pero 8x7x40"));
          const p = posOf(o);
          ops.push({ k: "library", query, ...(p ? { at: p } : {}), line: no });
          return;
        }
        case "insert": {
          // sestava: vložit "Název záložky" [v x y z] [otočení rx ry rz] [ukotvit] [jako "K48"] – přezdívka instance pro vazby místo #k
          // text v uvozovkách je doslovný (záložka „D“, přezdívka „H“ – jinak by se četly jako volby průměr / výška): agent-quoted.ts
          const lit = literalTokens(line);
          const oi = parseOpts(lit.tokens.slice(1));
          const name = oi.strings.map(lit.restore).join(" ").trim();
          if (!name) throw new Error(tr("vložit potřebuje název otevřené záložky s dílem: vložit \"Hřídel\" v 0 0 10 [otočení 0 90 0] [ukotvit]"));
          const rt = oi.nums.rotation ?? [];
          const as = oi.words.as?.map(lit.restore);
          if (as && !as.join(" ").trim()) throw new Error(tr("vložit … jako: chybí přezdívka – např. vložit \"Šroub\" jako \"K48\""));
          const alias = as?.join(" ").trim();
          ops.push({ k: "insert", tab: name, at: posOf(oi) ?? [0, 0, 0], rotation: [rt[0] ?? 0, rt[1] ?? 0, rt[2] ?? 0], fixed: oi.flags.has("fixed"), ...(alias ? { alias } : {}), line: no });
          return;
        }
        case "drawing": {
          const cmd = parseDrawing(tokens, line.replace(/^\s*\S+/, ""));
          ops.push(cmd ? { k: "drawingCmd", cmd, line: no } : { k: "drawing", line: no });
          return;
        }
        case "dimension":
          ops.push({ k: "drawingCmd", cmd: parseDimension(tokens), line: no });
          return;
        case "undo":
          ops.push({ k: "pop", line: no });
          return;
        case "status":
          ops.push({ k: "status", line: no });
          return;
        case "measure":
          ops.push({ k: "measure", cmd: parseMeasure(tokens), line: no });
          return;
        case "clash":
          ops.push({ k: "clash", line: no, ...(tokens.length ? { cmd: parseClashText(line.replace(/^\s*\S+/, "")) } : {}) });
          return;
        case "assembly":
        case "bom":
        case "moldbase":
        case "tabs":
        case "tab":
        case "closetab":
        case "closed":
          ops.push({ k: "asm", cmd: parseAsmText(cmd, line), line: no });
          return;
        case "motion":
          ops.push({ k: "asm", cmd: { k: "motion", cmd: parseMotionText(line) }, line: no });
          return;
        case "view": {
          const v = VIEWS[fold(tokens[0] ?? "iso")];
          if (!v) throw new Error(tr("pohled: iso, přední, zadní, horní, spodní, levý, pravý"));
          ops.push({ k: "view", view: v, line: no });
          return;
        }
        default:
          {
            const hint = typoOf(headTokens[0], synWords());
            if (hint) throw new Error(tr("neznámý příkaz „{0}“ – myslíte „{1}“? Příkazy: {2}", headTokens[0], hint, commandWords().join(", ")));
          }
          throw new Error(tr("neznámý příkaz „{0}“ – příkazy: {1}", headTokens[0], commandWords().join(", ")));
      }
      } finally {
        // „nové“ bez názvu = nové těleso s dalším volným názvem (doplní aplikace); u prvního tělesa dílu se nic nemění
        if (px.apply) for (const op of ops.slice(before)) if (op.k === "feature") px.apply(op.feature);
        const body = ownBody ? "" : targetBody || (o.flags.has("newbody") ? "$new" : "");
        if (body) for (const op of ops.slice(before)) if ((op.k === "feature" || op.k === "select") && !op.feature.body) op.feature.body = body;
        if (switched && ops.length > before && UNUSED_CHECK[cmd]) {
          const skip = new Set([...UNUSED_CHECK[cmd], ...(cmd === "hole" && hasPhrase(tokens, TO_BODY) ? TO_BODY.flat() : [])]);
          const left = tracked.unused().filter((w) => !skip.has(canon(w)) && !skip.has(fold(w)));
          // překlep klíčového slova (hlubka, kolm, roztc) = ✗ s radou, žádný tiše jiný výsledek (vlna 25, A18)
          const typo = left.flatMap((w) => w.split(/\s+/)).map((w) => [w, SYN[fold(w)] ? null : typoOf(w, synWords())] as const).find(([, t]) => t);
          if (typo) {
            ops.length = before;
            // eslint-disable-next-line no-unsafe-finally
            throw new Error(typoMessage(typo[0], typo[1]!, headTokens[0]));
          }
          if (left.length) diag("parse.unused", left.join(" "));
        }
      }
    } catch (e) {
      failed = true;
      if (quoted) line = quoted.restore(line);
      errors.push({ line: no, text: line, message: quoted ? quoted.restore((e as Error).message) : (e as Error).message, ...(e instanceof CodedParseError ? { code: e.code } : {}) });
    } finally {
      lineDiags = outerDiags;
      if (quoted) {
        line = quoted.restore(line);
        for (const op of ops.slice(opsBefore)) quoted.restoreOp(op);
        for (const d of mine) d.args = d.args?.map((x) => (typeof x === "string" ? quoted!.restore(x) : x));
      }
      // AU26-02: co příkaz nepřečetl a ani neohlásil, je ⚠ parse.unused – platí pro každý příkaz (w26pohyb/unread.ts)
      if (!failed && !mine.length && o.unread !== false && !/^[[{]/.test(line) && (draftLine(line) === null || draftUndoLine(draftLine(line)!))) {
        const left = unreadOnce(line, inBlock, (l) => parseAgentText(inBlock ? `skica XY\n${l}` : l, { unread: false }));
        if (left.length) mine.push({ code: "parse.unused", args: [left.join(" ")] } as Omit<AgentDiag, "line">);
      }
      // varování řádku jen u přečteného řádku (chybný řádek hlásí svou chybu)
      if (!failed) for (const d of mine) warnings.push({ line: no, ...d });
    }
  });
  endBlock();
  return warnings.length ? { ops, errors, warnings } : { ops, errors };
}

/**
 * Příkazy, jejichž obsluha čte jen sledované volby (`trackOpts`) – u nich je nepřečtené slovo nebo číslo ⚠ parse.unused;
 * hodnota = slova bez účinku, která jsou v pořádku (pole „lineární“ je výchozí druh). Ostatní příkazy čtou slova samy
 * (nový díl, normálie, vložit…) nebo mají vlastní kontrolu (primitiva, vysunout – agent-prim.ts, agent-extr.ts).
 */
const UNUSED_CHECK: Record<string, string[] | undefined> = { revolve: [], hole: [], fillet: [], chamfer: [], shell: [], pattern: ["linear"], mirror: [], text: [], splitbodies: [], splitcut: [], copybody: [] };
/** víceslovná volba ukončení díry „k tělesu“ (slova se jinak čtou jednotlivě – „body“ / „Körper“ je volba tělesa) */
const TO_BODY = [["k", "telesu"], ["ke", "telesu"], ["to", "body"], ["tobody"], ["bis", "korper"], ["bis", "koerper"], ["bis", "zum", "korper"], ["bis", "zum", "koerper"]];
const hasPhrase = (tokens: string[], phrases: string[][]) => {
  const w = tokens.map(fold);
  return phrases.some((p) => w.some((_, i) => p.every((x, k) => w[i + k] === x)));
};

const numRule = (o: Opts): string[] => {
  const r: string[] = [];
  if (o.nums.radius?.length) r.push(`r=${o.nums.radius[0]}`);
  if (o.nums.longer?.length) r.push(`len>${o.nums.longer[0]}`);
  if (o.nums.shorter?.length) r.push(`len<${o.nums.shorter[0]}`);
  return r;
};

const isEntityWord = (w: string) => ENTITY.has(canon(w)) || canon(w) === "construction";
const ENTITY = new Set(["rect", "circle", "polygon", "slot", "line", "polyline", "point", "ellipse", "arc", "spline"]);

/**
 * Entity skici z jednoho zápisu. Většinou jedna; lomená čára se zaoblenými rohy (`čára 0 0 50 0 r 5 50 30 0 30 uzavřít` –
 * „r N“ za bodem zaoblí tento roh) se rozloží na úsečky a oblouky.
 */
export function parseEntities(tokens: string[]): SketchEntity[] {
  let construction = false;
  let tk = tokens;
  if (canon(tk[0] ?? "") === "construction") {
    construction = true;
    tk = tk.slice(1);
  }
  if (canon(tk[0] ?? "") !== "polyline" || !tk.some((t) => canon(t) === "radius" || canon(t) === "fillet")) return [parseEntity(tokens)];
  const pc = takeCloseWords(tk); // uzavřít / otevřená – stejná pravidla jako u čáry bez zaoblení (poly-close.ts)
  tk = pc.rest;
  const pts: Vec2[] = [];
  const radii: number[] = [];
  let closed = pc.close === "closed";
  const nums: number[] = [];
  const flush = () => {
    if (nums.length % 2) throw new Error(tr("čára potřebuje body po dvojicích: čára x1 y1 x2 y2 x3 y3 … [uzavřít]"));
    for (let i = 0; i < nums.length; i += 2) {
      pts.push([nums[i], nums[i + 1]]);
      radii.push(0);
    }
    nums.length = 0;
  };
  for (let i = 1; i < tk.length; i++) {
    const c = canon(tk[i]);
    if (c === "radius" || c === "fillet") {
      flush();
      const v = tk[i + 1];
      if (!pts.length || v === undefined || !isNum(v) || !(num(v) > 0)) throw new Error(tr("zaoblení rohu se píše za bod: čára 0 0 50 0 r 5 50 30 … (r 5 zaoblí roh v bodě 50 0)"));
      radii[pts.length - 1] = num(v);
      i++;
    } else if (isNum(tk[i])) nums.push(num(tk[i]));
    else throw new Error(tr("čára: neznámé slovo „{0}“ – body po dvojicích, „r N“ za bodem zaoblí roh, „uzavřít“ spojí konec se začátkem", tk[i]));
  }
  flush();
  if (pts.length >= 3 && !closed && pc.close !== "open" && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9) {
    pts.pop();
    radii.pop();
    closed = true;
  }
  if (pts.length < 3) throw new Error(tr("zaoblení rohu potřebuje aspoň tři body čáry"));
  const n = pts.length;
  const base = () => ({ id: uid(), ...(construction ? { construction: true } : {}) });
  // tečné body a střed oblouku pro každý zaoblený roh
  const cut: ({ a: Vec2; m: Vec2; b: Vec2; t: number } | null)[] = pts.map((p, i) => {
    const rad = radii[i];
    if (!rad) return null;
    if (!closed && (i === 0 || i === n - 1)) throw new Error(tr("krajní bod otevřené čáry zaoblit nelze (bod {0})", i + 1));
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const u1: Vec2 = [prev[0] - p[0], prev[1] - p[1]];
    const u2: Vec2 = [next[0] - p[0], next[1] - p[1]];
    const l1 = Math.hypot(u1[0], u1[1]);
    const l2 = Math.hypot(u2[0], u2[1]);
    const cos = (u1[0] * u2[0] + u1[1] * u2[1]) / (l1 * l2);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (!(ang > 1e-6 && ang < Math.PI - 1e-6)) throw new Error(tr("roh v bodě {0} je přímý – není co zaoblit", i + 1));
    const t = rad / Math.tan(ang / 2);
    const a: Vec2 = [p[0] + (u1[0] / l1) * t, p[1] + (u1[1] / l1) * t];
    const b: Vec2 = [p[0] + (u2[0] / l2) * t, p[1] + (u2[1] / l2) * t];
    const bis: Vec2 = [u1[0] / l1 + u2[0] / l2, u1[1] / l1 + u2[1] / l2];
    const bl = Math.hypot(bis[0], bis[1]);
    const dist = rad / Math.sin(ang / 2) - rad; // vzdálenost vrcholu od středu oblouku na ose úhlu
    return { a, b, m: [p[0] + (bis[0] / bl) * dist, p[1] + (bis[1] / bl) * dist], t };
  });
  const out: SketchEntity[] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
    const need = (cut[i]?.t ?? 0) + (cut[j]?.t ?? 0);
    if (need > len + 1e-9) {
      // MT28-07: rovnou největší poloměry, které se na úsek vejdou (stejným poměrem zmenšené oba konce), dolů na 0,01
      const fit = [i, j].filter((k) => cut[k]).map((k) => tr("bod {0} nejvýš r {1}", k + 1, Math.floor((radii[k]! * len * 100) / need + 1e-6) / 100));
      throw new Error(tr("zaoblení se nevejde na úsek mezi body {0} a {1} (délka {2}) – zmenšete poloměr: {3}", i + 1, j + 1, r6(len), fit.join(", ")));
    }
    const from = cut[i]?.b ?? pts[i];
    const to = cut[j]?.a ?? pts[j];
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 1e-9) out.push({ ...base(), type: "line", a: [r6(from[0]), r6(from[1])], b: [r6(to[0]), r6(to[1])] });
    const c = cut[j];
    if (c && (closed || j < n - 1)) out.push({ ...base(), type: "arc", a: [r6(c.a[0]), r6(c.a[1])], b: [r6(c.m[0]), r6(c.m[1])], c: [r6(c.b[0]), r6(c.b[1])] });
  }
  // bez „uzavřít“ / „otevřená“: o uzavření rozhodne celá skica – prozatím uzavírací úsečka se značkou (resolveAutoClose)
  if (!closed && !pc.close) out.push({ ...base(), type: "line", a: pts[n - 1], b: pts[0], autoClose: true });
  return out;
}
/** entita skici z tokenů: `kružnice 165 [v 10 20]`, `obdélník 60 40 [střed] [v x y] [r 3]`, `čára x1 y1 x2 y2 … [uzavřít]` */
export function parseEntity(tokens: string[]): SketchEntity {
  let construction = false;
  if (canon(tokens[0]) === "construction") {
    construction = true;
    tokens = tokens.slice(1);
  }
  const t = canon(tokens[0] ?? "");
  // kružnice / obdélník body, oblouk středem – ruční nástroje skicáře textem (agent-sketch-tools.ts, vlna 24 kolo 4)
  const variant = t === "circle" || t === "rect" || t === "arc" ? entityVariant(t, tokens.slice(1), construction) : null;
  if (variant) return variant;
  const tg = t === "spline" ? splitSplineTangents(tokens.slice(1)) : null; // tečny splinu (agent-surfaces.ts)
  const pc = t === "polyline" ? takeCloseWords(tokens.slice(1)) : null; // uzavřít / otevřená (poly-close.ts)
  const tr0 = trackOpts(parseOpts(tg ? tg.rest : pc ? pc.rest : tokens.slice(1)), (k) => tokens.find((x) => canon(x) === k) ?? k);
  const amb = ambiguousPairs(t, tokens.slice(1), tr0.opts.nums.at); // AU26-15: „10,10“ jako dvojice souřadnic = ✗, ne 10,1
  if (amb) throw new Error(`${tokens[0]}: ${amb}`);
  const ent = entityOf(t, tokens[0], tr0.opts, construction, pc?.close ?? null, tg?.specs ?? []);
  // AU26-02: co entita nepřečte, je ✗ – dřív se zbytek řádku tiše zahodil a díl vyšel bez díry
  // „střed“ u tvaru kladeného středem jen opakuje výchozí chování (čtverec 50 střed) – je přečtený, s „roh“ si odporuje
  const centred = /^(?:rect|circle|polygon|slot|ellipse)$/.test(t) && !tr0.opts.nums.corner;
  const left = tr0.unused().filter((w) => !/^(?:mm|=|-|–)$/i.test(w) && !(centred && canon(w) === "center"));
  if (left.length && left.every((w) => /^[+-]?\d+(?:[.,]\d+)?$/.test(w))) throw new Error(tr("{0}: nepřečtená čísla „{1}“ – polohu napište slovem v: obdélník 40 20 v 30 20; další entitu oddělte středníkem", tokens[0], left.join(" ")));
  if (left.length) throw new Error(tr("{0}: nepřečtený zbytek „{1}“ – další entitu skici oddělte středníkem: obdélník 40 20; kružnice 8 v 5 5", tokens[0], left.join(" ")));
  return ent;
}
/** entita z přečtených voleb (`t` = kanonické slovo, `said` = napsané) */
function entityOf(t: string, said: string, o: Opts, construction: boolean, close: Parameters<typeof polylineClose>[1], specs: Parameters<typeof applySplineTangents>[1]): SketchEntity {
  const at = o.nums.at ?? [];
  const cx = at[0] ?? 0;
  const cy = at[1] ?? 0;
  const base = { id: uid(), ...(construction ? { construction: true } : {}) };
  switch (t) {
    case "rect": {
      const [w, h = w] = o.free;
      if (!(w > 0 && h > 0)) throw new Error(tr("obdélník potřebuje šířku a výšku: obdélník 60 40 [v x y] (střed) nebo roh x y"));
      const corner = o.nums.corner;
      const rr = o.nums["rect-r"]?.[0] ?? 0;
      const rErr = rectRadiusError(w, h, rr); // QA2-08: nic tiše nezmenšovat
      if (rErr) throw new Error(rErr);
      return { ...base, type: "rect", cx: corner ? corner[0] + w / 2 : cx, cy: corner ? corner[1] + h / 2 : cy, w, h, r: rr, angle: o.nums.angle?.[0] ?? 0 };
    }
    case "circle": {
      const d = o.free[0] ?? o.nums.diameter?.[0];
      const r = o.nums.radius?.[0] ?? (d > 0 ? d / 2 : NaN);
      if (!(r > 0)) throw new Error(tr("kružnice potřebuje průměr: kružnice 165 [v x y] (nebo poloměr 82,5)"));
      return { ...base, type: "circle", cx, cy, r };
    }
    case "polygon": {
      const sides = o.nums.sides?.[0] ?? o.free[0];
      const d = o.free[1] ?? o.nums.diameter?.[0];
      const r = o.nums.radius?.[0] ?? (d > 0 ? d / 2 : NaN);
      if (!(sides >= 3 && r > 0)) throw new Error(tr("mnohoúhelník potřebuje počet stran a průměr opsané kružnice: mnohoúhelník 6 30 [v x y]"));
      return { ...base, type: "polygon", cx, cy, r, sides, angle: o.nums.angle?.[0] ?? 0 };
    }
    case "slot": {
      const [length, width] = o.free;
      if (!(length > 0 && width > 0)) throw new Error(tr("drážka potřebuje délku a šířku: drážka 40 10 [v x y] [úhel 0]"));
      return { ...base, type: "slot", cx, cy, length, width, angle: o.nums.angle?.[0] ?? 0 };
    }
    case "line": {
      const [x1, y1, x2, y2] = o.free;
      if (o.free.length < 4) throw new Error(tr("úsečka potřebuje dva body: úsečka x1 y1 x2 y2"));
      return { ...base, type: "line", a: [x1, y1], b: [x2, y2] };
    }
    case "polyline": {
      if (o.free.length < 4 || o.free.length % 2) throw new Error(tr("čára potřebuje body po dvojicích: čára x1 y1 x2 y2 x3 y3 … [uzavřít]"));
      const points: [number, number][] = [];
      for (let i = 0; i < o.free.length; i += 2) points.push([o.free[i], o.free[i + 1]]);
      return { ...base, type: "polyline", ...polylineClose(points, close) };
    }
    case "arc": {
      // oblouk třemi body: začátek, bod na oblouku, konec
      if (o.free.length !== 6) throw new Error(tr("oblouk potřebuje tři body (začátek, bod na oblouku, konec): oblouk x1 y1 xm ym x2 y2"));
      const [x1, y1, xm, ym, x2, y2] = o.free;
      if (Math.abs((xm - x1) * (y2 - y1) - (ym - y1) * (x2 - x1)) < 1e-9) throw new Error(tr("tři body oblouku leží v přímce – použijte úsečku"));
      return { ...base, type: "arc", a: [x1, y1], b: [xm, ym], c: [x2, y2] };
    }
    case "spline": {
      if (o.free.length < 4 || o.free.length % 2) throw new Error(tr("spline potřebuje aspoň dva body po dvojicích: spline x1 y1 x2 y2 x3 y3 … [uzavřít]"));
      const points: [number, number][] = [];
      for (let i = 0; i < o.free.length; i += 2) points.push([o.free[i], o.free[i + 1]]);
      return applySplineTangents({ ...base, type: "spline", points, closed: o.flags.has("closed"), ...(o.flags.has("arcs") ? {} : { smooth: true as const }) }, specs);
    }
    case "point":
      return { ...base, type: "point", p: [o.free[0] ?? cx, o.free[1] ?? cy] };
    case "ellipse": {
      const [rx, ry] = o.free;
      if (!(rx > 0 && ry > 0)) throw new Error(tr("elipsa potřebuje dvě poloosy: elipsa 30 20 [v x y]"));
      return { ...base, type: "ellipse", cx, cy, rx, ry, angle: o.nums.angle?.[0] ?? 0 };
    }
    default:
      throw new Error(tr("neznámá entita skici „{0}“ – obdélník, kružnice, mnohoúhelník, drážka, úsečka, čára, oblouk, spline, bod, elipsa", said));
  }
}

// kreslení s odkazy na body (úsečka e1.b 50 0 …): agent-sketch-tools.ts dosadí body a entity přečte tímto parserem
setSketchEntityParser({
  entities: (line) => parseEntities(tokenize(line)),
  isEntity: (word) => ENTITY.has(canon(word)),
});

/* ───────────────────────── JSON ───────────────────────── */
function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch (bug0) {
    noteBug(bug0, "agent.isJson");
    return false;
  }
}

/**
 * JSON řádek `{"cmd": "kvádr 10 10 10"}` (jediný klíč cmd, text) – vrátí text příkazu, jinak null. Vlna 24, kolo 6 (R4O2-3):
 * návod ho uvádí vedle konzole, CLI a HTTP jako cestu textu; dřív skončil chybou „Prvek 1: neznámý typ „““.
 */
export function cmdJsonLine(line: string): string | null {
  if (!/^\{\s*"cmd"/.test(line.trim())) return null;
  try {
    const v = JSON.parse(line) as Record<string, unknown>;
    return v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.cmd === "string" ? v.cmd : null;
  } catch (bug0) {
    noteBug(bug0, "agent.cmdJsonLine");
    return null;
  }
}

function parseJson(text: string): AgentProgram {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    return { ops: [], errors: [{ line: 1, text: text.slice(0, 60), message: tr("JSON nelze přečíst: {0}", (e as Error).message) }] };
  }
  if (v && typeof v === "object" && !Array.isArray(v) && (v as { app?: string }).app === "mnastrojarna-cad") {
    const d = v as CadDoc;
    const { features, errors } = normalizeFeatures(Array.isArray(d.features) ? d.features : []);
    const doc: CadDoc = { ...emptyDoc(d.name || tr("Díl z JSON")), ...d, app: "mnastrojarna-cad", version: 2, features };
    return { ops: [{ k: "doc", doc, line: 1 }], errors: errors.map((m) => ({ line: 1, text: "", message: m })) };
  }
  const arr = Array.isArray(v) ? v : [v];
  const { features, errors } = normalizeFeatures(arr);
  // objekt bez „type“ (např. {"příkaz": …} nebo {"cmd": …, "x": …}): JSON řádek je dokument nebo prvek – příkaz jako text / {"cmd": "…"}
  const noType = arr.some((x) => x && typeof x === "object" && !Array.isArray(x) && !("type" in (x as object)));
  const hint = noType ? tr(" – JSON řádek je dokument nebo prvek ({\"type\": \"box\", …}); příkaz pište jako text nebo jako {\"cmd\": \"kvádr 10 10 10\"}") : "";
  return { ops: features.length ? [{ k: "features", features, line: 1 }] : [], errors: errors.map((m) => ({ line: 1, text: "", message: m + hint })) };
}

/** Výchozí hodnoty polí, které doplní `prvek <typ>` (normalizeFeatures); díra nemá výchozí polohu (povinné pole) – nápověda polí. */
export function featureDefaults(type: string): Record<string, unknown> | null {
  const f = normalizeFeatures([{ type, ...(type === "hole" ? { position: [0, 0, 0] } : {}) }]).features[0] as unknown as Record<string, unknown> | undefined;
  if (!f) return null;
  if (type === "hole") delete f.position;
  return f;
}

/** Doplní id/název, ověří typ a základní povinná pole; vrací chyby pro neznámé/nevalidní prvky. */
export function normalizeFeatures(input: unknown[]): { features: Feature[]; errors: string[] } {
  const features: Feature[] = [];
  const errors: string[] = [];
  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  input.forEach((raw, i) => {
    if (!raw || typeof raw !== "object") return void errors.push(tr("Prvek {0}: není objekt.", i + 1));
    const f = { ...(raw as Record<string, unknown>) };
    const type = String(f.type ?? "");
    if (!(FEATURE_TYPES as readonly string[]).includes(type)) return void errors.push(tr("Prvek {0}: neznámý typ „{1}“. Povolené: {2}.", i + 1, type, FEATURE_TYPES.join(", ")));
    if (typeof f.id !== "string" || !f.id || ids.has(f.id)) {
      if (typeof f.id === "string" && f.id) diag("json.id-renewed", f.id); // duplicitní id → nové (ℹ, 5.2 č. 17)
      f.id = uid();
    }
    ids.add(f.id as string);
    counts[type] = (counts[type] ?? 0) + 1;
    if (typeof f.name !== "string" || !f.name) f.name = `${tr(FEATURE_LABEL[type])} ${counts[type]}`;
    const dflt: Record<string, Record<string, unknown>> = {
      box: { position: [0, 0, 0], centered: false, mode: "add" },
      cylinder: { position: [0, 0, 0], axis: "Z", mode: "add" },
      sphere: { position: [0, 0, 0], mode: "add" },
      cone: { position: [0, 0, 0], axis: "Z", mode: "add" },
      tube: { position: [0, 0, 0], axis: "Z", mode: "add" },
      hole: { axis: "Z", flip: false, depth: 0, cbDiameter: 0, cbDepth: 0 },
      extrude: { symmetric: false, reverse: false, mode: "add" },
      revolve: { angle: 360, axis: "y", mode: "add" },
      fillet: { edges: "all" },
      chamfer: { edges: "all" },
      shell: { faces: [] },
      mirror: { offset: 0, keepOriginal: true, plane: "YZ" },
      sketch: { plane: { kind: "base", name: "XY", offset: 0 }, entities: [] },
      text: { angle: 0, mode: "add", position: [0, 0], depth: 1, height: 10, plane: { kind: "base", name: "XY", offset: 0 } },
      pattern: { kind: "linear" },
      datum: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 100 }, // jen planeDef (prvek datum planeDef=…) – rovinu doplní stavba
    };
    for (const [k, v] of Object.entries(dflt[type] ?? {})) if (f[k] === undefined) f[k] = v;
    if (type === "hole" && !Array.isArray(f.position) && !(Array.isArray(f.points) && f.points.length)) return void errors.push(tr("Prvek {0} (díra): chybí poloha – position=x;y;z (nebo points)", i + 1));
    if (type === "sketch" && Array.isArray(f.entities)) f.entities = (f.entities as Record<string, unknown>[]).map((e, j) => ({ ...e, id: typeof e.id === "string" && e.id ? e.id : `e${i + 1}_${j + 1}` }));
    features.push(f as unknown as Feature);
  });
  return { features, errors };
}

/* ───────────────────────── výběr hran / ploch pravidlem ───────────────────────── */
export type EdgeLite = { index: number; curve?: string; dir?: Vec3; center?: Vec3; radius?: number; length?: number };
export type FaceLite = { index: number; planar: boolean; normal?: Vec3; center?: Vec3; area?: number; surface?: string } & import("./w28bezvykresu/face-shape").FaceShape;
export type Bbox = [Vec3, Vec3];
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const fail = (msg: string): never => {
  throw new Error(msg);
};
const tolOf = (b: Bbox) => Math.max(0.01, 1e-3 * Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]));
const unitDot = (a: Vec3 | undefined, b: Vec3) => (a ? Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) || 1) : 0);
const signedDot = (a: Vec3, b: Vec3) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) || 1);
const sideWord = (w: string): { ax: 0 | 1 | 2; max: boolean } | null => {
  const m: Record<string, { ax: 0 | 1 | 2; max: boolean }> = { "+x": { ax: 0, max: true }, "-x": { ax: 0, max: false }, "+y": { ax: 1, max: true }, "-y": { ax: 1, max: false }, "+z": { ax: 2, max: true }, "-z": { ax: 2, max: false }, horni: { ax: 2, max: true }, top: { ax: 2, max: true }, spodni: { ax: 2, max: false }, dolni: { ax: 2, max: false }, bottom: { ax: 2, max: false }, dole: { ax: 2, max: false }, nahore: { ax: 2, max: true }, oben: { ax: 2, max: true }, unten: { ax: 2, max: false }, upper: { ax: 2, max: true }, lower: { ax: 2, max: false } };
  return m[w] ?? null;
};
/** čísla entit v pravidle (E2;E5 / F3,F4 – jako popisky pro výběr a `vyber`) */
const NUMBERED = { e: /^e\d+(?:[;,]e\d+)*$/, f: /^f\d+(?:[;,]f\d+)*$/ };
/** Entity zadané čísly (sjednocení všech slov s čísly; ostatní slova pravidla je dál zužují); null = žádná čísla. */
function numberedRule(rule: Rule, letter: "e" | "f", have: number[]): Set<number> | null {
  const out = new Set<number>();
  for (const w0 of rule) {
    const w = fold(w0);
    if (!NUMBERED[letter].test(w)) continue;
    for (const part of w.split(/[;,]/)) {
      const i = Number(part.slice(1)) - 1;
      const L = letter.toUpperCase();
      if (i < 0) throw new Error(tr("čísla ploch, hran a vrcholů začínají 1 (F1, E1, V1) – „{0}“", w0));
      if (!have.includes(i)) throw new Error(tr("{0}{1} v tělese není – {2}1 až {3}{4}", L, i + 1, L, L, have.length));
      out.add(i);
    }
  }
  return out.size ? out : null;
}
export function selectEdges(rule: Rule, edges: EdgeLite[], bbox: Bbox): number[] {
  const tol = tolOf(bbox);
  let list = edges;
  const picked = numberedRule(rule, "e", edges.map((e) => e.index));
  for (const w0 of rule) {
    const w = fold(w0);
    if (NUMBERED.e.test(w)) continue;
    const side = sideWord(w);
    if (side) list = list.filter((e) => e.center && near(e.center[side.ax], bbox[side.max ? 1 : 0][side.ax], tol));
    else if (["svisle", "vertical", "svisla", "senkrecht", "vertikal"].includes(w)) list = list.filter((e) => !!e.dir && unitDot(e.dir, [0, 0, 1]) > 0.999);
    else if (["vodorovne", "horizontal", "vodorovna", "waagerecht", "waagrecht"].includes(w)) list = list.filter((e) => e.dir && unitDot(e.dir, [0, 0, 1]) < 0.001);
    else if (["kruhove", "circular", "kruznice", "oblouky", "oble", "round", "rund", "kreisformig", "kreis", "bogen"].includes(w)) list = list.filter((e) => /circ|kru[zž]|arc|obl/i.test(e.curve ?? "") || (e.radius ?? 0) > 0);
    else if (["rovne", "straight", "prime", "linear", "gerade", "geradlinig"].includes(w)) list = list.filter((e) => /line|[uú]se[cč]|p[rř][ií]m/i.test(e.curve ?? "") || (!!e.dir && !e.radius));
    else if (w.startsWith("r=")) list = list.filter((e) => e.radius !== undefined && near(e.radius, num(w.slice(2)), Math.max(tol, 0.05)));
    else if (w.startsWith("len>")) list = list.filter((e) => (e.length ?? 0) > num(w.slice(4)));
    else if (w.startsWith("len<")) list = list.filter((e) => (e.length ?? Infinity) < num(w.slice(4)));
    else if (["vse", "all", "vsechny", "alle", "alles"].includes(w)) list = edges;
    else throw new Error(tr("neznámé pravidlo pro hrany „{0}“ – vše, horní, spodní, +Z/-Z/+X/-X/+Y/-Y, svislé, vodorovné, kruhové, rovné, poloměr N, delší N, kratší N, čísla E2;E5", w0));
  }
  return (picked ? list.filter((e) => picked.has(e.index)) : list).map((e) => e.index);
}
/** `onFallback(slovo)`: strana bez rovinné plochy na obálce – vybrána nejkrajnější rovnoběžná plocha (⚠ select.fallback, 5.2 č. 12) */
export function selectFaces(rule: Rule, faces: FaceLite[], bbox: Bbox, onFallback?: (word: string) => void): number[] {
  const tol = tolOf(bbox);
  let list = faces;
  const picked = numberedRule(rule, "f", faces.map((f) => f.index));
  for (const w0 of rule) {
    const w = fold(w0);
    if (NUMBERED.f.test(w)) continue;
    const side = sideWord(w);
    if (side) {
      const n: Vec3 = [0, 0, 0];
      n[side.ax] = side.max ? 1 : -1;
      const cands = list.filter((f) => f.planar && f.normal && unitDot(f.normal, n) > 0.999 && f.center && near(f.center[side.ax], bbox[side.max ? 1 : 0][side.ax], tol));
      // PL-017: náhradní výběr jen z ploch s normálou ve SMĚRU strany (horní = +Z) – dřív |n·Z| a „horní“ u střechy se šikmými čely vybralo spodní základnu (−Z);
      // nic takového = prázdný výběr (volající ohlásí „žádná plocha neodpovídá pravidlu“), ⚠ select.fallback jen když náhrada opravdu něco vybrala
      const alt = cands.length ? [] : list.filter((f) => f.planar && f.normal && signedDot(f.normal, n) > 0.999 && f.center).sort((a, b) => (side.max ? b.center![side.ax] - a.center![side.ax] : a.center![side.ax] - b.center![side.ax])).slice(0, 1);
      if (!cands.length && alt.length) onFallback?.(w0);
      list = cands.length ? cands : alt;
    } else if (["valcove", "cylindrical", "valec", "oble", "zylindrisch", "zylinder", "rund"].includes(w)) list = list.filter((f) => /cyl|v[aá]l/i.test(f.surface ?? "") || (!f.planar && !!f.surface));
    else if (["rovinne", "planar", "rovne", "ploche", "flat", "eben", "ebene", "flach", "plan"].includes(w)) list = list.filter((f) => f.planar);
    else if (["bocni", "side", "sides", "seitlich", "seite", "seiten"].includes(w)) list = list.filter((f) => f.planar && f.normal && unitDot(f.normal, [0, 0, 1]) < 0.001);
    else if (["nejvetsi", "largest", "max", "biggest", "grosste", "groesste", "maximal"].includes(w)) list = [...list].sort((a, b) => (b.area ?? 0) - (a.area ?? 0)).slice(0, 1);
    else if (["vse", "all", "vsechny", "alle", "alles"].includes(w)) list = faces;
    else throw new Error(tr("neznámé pravidlo pro plochy „{0}“ – +Z/-Z/+X/-X/+Y/-Y, horní, spodní, boční, válcové, rovinné, největší, čísla F3;F5", w0));
  }
  return (picked ? list.filter((f) => picked.has(f.index)) : list).map((f) => f.index);
}

/* ───────────────────────── stav dokumentu jako text ───────────────────────── */
const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d).replace(/\.0+$/, "").replace(/^-0$/, "0").replace(".", getLang() === "en" ? "." : ",") : "–");
export function featureSummary(f: Feature, doc?: CadDoc): string {
  const shp = shapesSummary(f, (id) => doc?.features.find((x) => x.id === id)?.name ?? id);
  if (shp) return shp;
  const nameOf = (id: string) => doc?.features.find((x) => x.id === id)?.name ?? id;
  const prim = primSummary(f, fmt, nameOf) ?? gapSummary(f, fmt, nameOf); // poloha a osa primitiv, odkazy u rotace / pole / zrcadlení / sražení
  if (prim) return prim;
  switch (f.type) {
    case "sketch":
      return tr("rovina {0}, {1} entit", f.plane.kind === "base" ? f.plane.name + (f.plane.offset ? ` +${fmt(f.plane.offset)}` : "") : f.plane.label ?? tr("vlastní"), f.entities.length) + (f.entities.length ? ": " + f.entities.map((e) => e.type === "circle" ? tr("kružnice Ø{0}", fmt(2 * e.r)) : e.type === "rect" ? tr("obdélník {0}×{1}", fmt(e.w), fmt(e.h)) : e.type === "polygon" ? tr("{0}-úhelník", e.sides) : e.type === "slot" ? tr("drážka {0}×{1}", fmt(e.length), fmt(e.width)) : e.type === "polyline" ? tr("čára {0} b.", e.points.length) : e.type).slice(0, 6).join(", ") : "");
    case "extrude":
      return extrudeSummary(f, fmt, (id) => doc?.features.find((x) => x.id === id)?.name ?? id);
    case "revolve":
      return `${fmt(f.angle)}°, ${f.mode}`;
    case "hole":
      return tr("{0}{1}{2} v [{3}], osa {4}", (f.kind === "tapped" && f.thread ? tr("{0}{1} ({2})", threadLabel(f.thread), f.end?.kind === "toBody" ? tr(" k tělesu") : f.depth > 0 ? tr(" hl. {0}", fmt(f.depth)) : tr(" skrz"), holeDrillText(f)) : `Ø${fmt(f.diameter, 2)}${f.end?.kind === "toBody" ? tr(" k tělesu") : f.depth > 0 ? tr(" hloubka {0}", fmt(f.depth)) : f.bothWays ? tr(" skrz oběma směry") : tr(" skrz")}`) + holeBottomText(f), holeHeadText(f, fmt, "cb"), holeHeadText(f, fmt, "cs") + holeThreadLenText(f, fmt), f.position.map((v) => fmt(v)).join("; "), f.axis) + holeDirText(f) + holePointsText(f, fmt);
    case "fillet":
      return tr("R{0}, hrany {1}", fmt(f.radius, 2), f.edges === "all" ? tr("vše") : f.edges.length);
    case "chamfer":
      return tr("{0} mm, hrany {1}", fmt(f.distance, 2), f.edges === "all" ? tr("vše") : f.edges.length);
    case "shell":
      return tr("{0} mm, otevřených ploch {1}", fmt(f.thickness, 2), f.faces.length);
    case "pattern":
      return f.kind === "circular" ? tr("kruhové {0}× / {1}°", f.count, fmt(f.angle)) : f.kind === "linear" ? tr("lineární {0}× po {1}{2}", f.count, fmt(f.spacing), f.count2 ? tr(" × {0}× po {1}", f.count2, fmt(f.spacing2 ?? 0)) : "") : f.kind;
    case "mirror":
      return tr("rovina {0}{1}", f.plane, f.offset ? ` +${fmt(f.offset)}` : "");
    case "text":
      return tr("„{0}“ {1} mm, {2}", f.text, fmt(f.height), f.mode);
    case "import":
      return `${f.fileName} (${f.format})`;
    case "splitBodies":
      return tr("rovina {0}{1} → nové těleso {2}", f.plane, f.offset ? ` +${fmt(f.offset)}` : "", f.nameB ? `„${f.nameB}“` : tr("(další volný název)"));
    case "copyBody":
      return tr("kopie tělesa {0}, posun [{1}]", f.source ? `„${f.source}“` : tr("(aktivní)"), f.translate.map((v) => fmt(v)).join("; "));
    case "combine":
      return tr("{0} „{1}“ {2} „{3}“{4}", f.op === "cut" ? tr("odebrat od") : f.op === "intersect" ? tr("průnik") : tr("sjednotit"), f.target || tr("aktivní"), f.op === "cut" ? "−" : f.op === "intersect" ? "∩" : "+", f.tool, (f.clearance && f.op === "cut" ? tr(", vůle {0} mm", fmt(f.clearance)) : "") + (f.keepTool ? tr(", nástroj ponechán") : ""));
    default:
      return sheetSummary(f) || shapeSummary(f) || weldSummary(f) || springSummary(f) || gearSummary(f);
  }
}
/** Stav sestavy pro textový stav (počítá aplikace z načtených komponent). */
export type AsmStatus = {
  components: number;
  parts: number;
  bbox?: [Vec3, Vec3];
  /** kolik listů má obálku ze sítě (velké importy) – jinak je obálka přesná z těles */
  bboxApprox?: number;
  /** vlna 26 (A2): díly jen v odlehčeném zobrazení (síť) a díly s přesným tělesem v jádře; chybí = všechny přesné */
  detail?: { lightweight: number; exact: number };
  volume?: number;
  massKg?: number;
  /** výskyty bez známé hmotnosti – `massKg` je pak jen součet známých (MG27-04) */
  massUnknown?: number;
  /** výskyty s předpokládanou hustotou – součet je odhad (MG27-16) */
  massAssumed?: number;
  /** null = kolize zatím nekontrolovány */
  clash?: { count: number; pairs: string[]; at: string; /** dvojice bez výsledku – kontrola není hotová (AU28-16) */ open?: number; /** sestava se od kontroly změnila – výsledek neplatí */ stale?: boolean; /** třídy po pravidlech dokumentu (vlna 22, bod 5) – `clash=5(thread=3,real=2)` */ classes?: ClashCounts } | null;
  /** stav vazeb z posledního přepočtu (řádek „Vazby:“) */
  mates?: Record<string, MateStatus>;
  /** stav vazeb nepatří nynějšímu stavu sestavy (polohy v dokumentu jsou jiné než po přepočtu) – nesmí se číst jako „splněno“ */
  matesStale?: boolean;
  /** vazby v konfliktu s důvodem (VER6-SLOT-NACTENI – stejně jako výpis `sestava vazby`): číslo, text vazby, důvod */
  mateConflicts?: { no: number; mate: string; why: string }[];
  /** výsledek pohybové studie pro nynější stav sestavy (řádek „Pohyb:“, `motion=` / `motion.stale=1`); bez studie chybí */
  motion?: { state: "ok" | "mates-ok" | "warn" | "conflict" | "clash" | "stale" | "unchecked"; line: string };
  /** pružiny ověřené proti dosedacím plochám (vlna 22, bod 7): odvozená délka / rozpor ⚠ / nezkontrolováno */
  springs?: import("./asm-spring").SpringCheck;
};

/** uložený výsledek (měření, porovnání s referencí), který vznikl pro jinou revizi dokumentu – `stav` ho označí „NEPLATÍ“ */
export type StaleNote = { kind: string; rev: string; line?: number; at?: string };
const STALE_NOTE_TEXT: Record<string, () => string> = {
  measure: () => tr("Měření"),
  compare: () => tr("Porovnání s referencí"),
};

/** materiál do stavu: označení, podle čeho je hustota (třída / vlastní / neznámá) a ruční hmotnost kusu (MG27-04) */
export function materialText(doc: CadDoc): string {
  const rho = densityInfo(doc);
  const cls = MATERIALS.find((x) => x.id === rho.cls);
  const name = doc.materialName?.trim();
  const by = rho.value === null ? tr("hustota neznámá") : rho.by === "own" ? tr("vlastní hustota {0} g/cm³", String(rho.value).replace(".", ",")) : "";
  const base = name ? (by ? `${name} (${by})` : tr("{0} (hustota podle: {1})", name, cls?.label ?? doc.material)) : cls ? (by ? `${cls.label} (${by})` : `${cls.label} (${cls.density} g/cm³)`) : doc.material || "–";
  return doc.massEach ? tr("{0}, hmotnost kusu {1} kg zadaná ručně", base, fmt(doc.massEach, 6)) : base;
}

/** Textový stav dokumentu – zpětná vazba pro agenta bez obrázku. */
export function docStatusText(doc: CadDoc, res: BuildResult | null, asm?: AsmStatus, stale: readonly StaleNote[] = []): string {
  if (doc.kind === "draft") return draftDocStatusText(doc);
  const st = new Map((res?.status ?? []).map((s) => [s.id, s]));
  const okCount = doc.features.filter((f) => st.get(f.id)?.ok !== false).length;
  const warnCount = doc.features.filter((f) => st.get(f.id)?.ok !== false && st.get(f.id)?.warning).length;
  // prvky, po kterých se platnost tělesa nekontrolovala (velké těleso) – nejsou ✓, ale ℹ (feature-levels.ts)
  const uncheckedCount = doc.features.filter((f) => featureState(st.get(f.id)) === "unchecked").length;
  // potlačené prvky (přímo i konfigurací) se nestavěly – nejsou ✓, ale ℹ potlačeno
  const offCount = doc.features.filter((f) => featureState(st.get(f.id)) === "off").length;
  // posuvník stromu (kolo 18, rollback.ts): vrácené prvky pod posuvníkem – ℹ vrácen (počítají se mezi „off“, text zvlášť)
  const rolledCount = doc.features.filter((f) => st.get(f.id)?.rolled || (!st.get(f.id) && f.rolled)).length;
  const lines: string[] = [];
  const matText = materialText(doc);
  lines.push(tr("Dokument: „{0}“ · {1} · materiál {2} · prvků {3} ({4} ✓{5}, {6} ✗){7}", doc.name, doc.kind === "assembly" ? tr("sestava") : tr("díl"), matText, doc.features.length, okCount - warnCount - uncheckedCount - offCount, `${uncheckedCount ? `, ${uncheckedCount} ℹ ${tr("nezkontrolováno")}` : ""}${offCount - rolledCount > 0 ? `, ${offCount - rolledCount} ℹ ${tr("potlačeno")}` : ""}${rolledCount ? `, ${rolledCount} ℹ ${tr("vráceno")}` : ""}${warnCount ? `, ${warnCount} ⚠` : ""}`, doc.features.length - okCount, res?.bodies && res.bodies.length > 1 ? tr(" · těles {0}", res.bodies.length) : ""));
  const roll = doc.kind === "assembly" ? null : rollText(doc);
  if (roll) lines.push(tr("Posuvník stromu: vrácen {0} – model je stav v čase posuvníku, prvky pod ním se nestaví; výstupy a předání: nejdřív strom na konec", roll));
  if (res?.bodies && res.bodies.length > 1) lines.push(tr("Tělesa: {0}", res.bodies.map((b) => `${b.name}${b.active ? tr(" (aktivní)") : ""} ${fmt(b.volume / 1000, 2)} cm³`).join(" · ")));
  // popisy a oblastní úpravy ploch v modelu (vlna 23, R2 / D7 – jeden zdroj s výkresem, jako ve stromu prvků)
  const pmi = doc.kind === "assembly" ? [] : (doc.functional ?? []).filter((m) => (m.kind === "note" || m.kind === "treatment") && m.text);
  const tech = techMarks(doc);
  if (tech.length) lines.push(tr("Technické podmínky ({0}): {1}", tech.length, tech.map((m, i) => techLine(doc, m, i + 1)).join("; ")));
  if (pmi.length) lines.push(tr("Popisy ploch ({0}): {1}", pmi.length, pmi.map((m) => `${m.face?.index !== undefined ? `F${m.face.index + 1}` : "F?"} ${m.kind === "note" ? `„${m.text}“` : tr("úprava {0} „{1}“", m.what === "surface" ? tr("povrchová") : tr("tepelná"), m.text ?? "")}`).join(" · ")));
  if (res?.metrics) {
    const [a, b] = res.metrics.bbox;
    // bez objemového tělesa (jen plochy / skořepina – 22c) objem není: „–“, ne pseudoobjem ploch
    if (res.metrics.solids === 0) lines.push(tr("Rozměry: {0} × {1} × {2} mm (X {3}…{4}, Y {5}…{6}, Z {7}…{8}) · objem – (žádné těleso) · ploch {9} · hran {10}", fmt(b[0] - a[0]), fmt(b[1] - a[1]), fmt(b[2] - a[2]), fmt(a[0]), fmt(b[0]), fmt(a[1]), fmt(b[1]), fmt(a[2]), fmt(b[2]), res.metrics.faces, res.metrics.edges));
    else lines.push(tr("Rozměry: {0} × {1} × {2} mm (X {3}…{4}, Y {5}…{6}, Z {7}…{8}) · objem {9} cm³ · ploch {10} · hran {11}", fmt(b[0] - a[0]), fmt(b[1] - a[1]), fmt(b[2] - a[2]), fmt(a[0]), fmt(b[0]), fmt(a[1]), fmt(b[1]), fmt(a[2]), fmt(b[2]), fmt(res.metrics.volume / 1000, 2), res.metrics.faces, res.metrics.edges));
    const m = res.metrics;
    // kontrola, která se neprovedla (velké těleso), se vypíše jako „nezkontrolováno“ s důvodem – nikdy tiše jako platná
    if (m.valid !== undefined || m.solids !== undefined) lines.push(tr("Geometrie: {0}{1}", geometryText(m), ""));
  } else if (res && doc.kind !== "assembly") lines.push(tr("Rozměry: žádné těleso (jen skici / pomocná geometrie)"));
  if (doc.kind === "assembly") {
    lines.push(...asmStatusLines(doc, asm?.mates, asm?.matesStale, asm?.springs, asm?.mateConflicts)); // komponenty s polohou (⚓ = ukotvená), souhrn vazeb, pružiny
    if (asm) {
      const [a, b] = asm.bbox ?? [null, null];
      lines.push(tr("Sestava: {0} komponent ({1} dílů po rozložení podsestav){2}{3}{4}", asm.components, asm.parts, a && b ? tr(" · obálka {0} × {1} × {2} mm", fmt(b[0] - a[0]), fmt(b[1] - a[1]), fmt(b[2] - a[2])) + (asm.bboxApprox ? tr(" (u {0} velkých importů ze sítě)", asm.bboxApprox) : "") : "", asm.volume != null ? tr(" · objem Σ {0} cm³", fmt(asm.volume / 1000, 2)) : "", asm.massKg != null ? tr(" · hmotnost Σ {0} kg", fmt(asm.massKg, 3)) + (asm.massUnknown ? tr(" – NEÚPLNÁ: {0} výskytů bez známé hmotnosti", asm.massUnknown) : "") + (asm.massAssumed ? tr(" – Z PŘEDPOKLADŮ: {0} výskytů má jen předpokládanou hustotu ({1})", asm.massAssumed, assumedNames(doc)) : "") : ""));
      lines.push(
        asm.clash
          ? `${tr("Kolize: {0} (zkontrolováno {1})", asm.clash.count ? `${asm.clash.count} – ${asm.clash.pairs.join("; ")}` : tr("žádný průnik · vůle nekontrolována"), asm.clash.at)}${asm.clash.open ? ` – ${tr("NEÚPLNÉ: {0} dvojic bez výsledku, pokračuj příkazem kolize pokračovat", asm.clash.open)}` : ""}${asm.clash.stale ? ` – ${tr("NEPLATÍ: sestava se od kontroly změnila, spusťte „kolize“ znovu")}` : ""}`
          : tr("Kolize: nezkontrolováno – příkaz „kolize“ nebo tlačítko Kolize na kartě Sestava"),
      );
      if (asm.detail) lines.push(tr("Odlehčený režim: {0} dílů jen ze sítě, {1} přesně – přesné těleso se načte samo při měření, vazbě, kolizi nebo exportu [lightweight={0} exact={1}]", asm.detail.lightweight, asm.detail.exact));
      if (asm.motion) lines.push(asm.motion.line);
    } else lines.push(tr("Sestava: tělesa komponent se stavějí zvlášť (objem a hmotnost viz kusovník)"));
  }
  // uložené výsledky z dřívější revize dokumentu (měření, porovnání s referencí): nikdy mlčky jako platné
  for (const n of stale) {
    const what = STALE_NOTE_TEXT[n.kind]?.() ?? n.kind;
    lines.push(tr("{0}: výsledek{1} je pro revizi {2} – NEPLATÍ: dokument se od té doby změnil, zopakujte příkaz", what, n.line ? ` L${n.line}` : n.at ? ` (${n.at})` : "", n.rev));
  }
  lines.push(...outputsStatusLines(doc)); // vydané listy a exporty s revizí modelu – jen u dokumentu s výstupy (bod 20)
  if (doc.features.length) {
    lines.push(tr("Prvky:"));
    doc.features.forEach((f, i) => {
      const s = st.get(f.id);
      lines.push(tr(" {0}. {1} [{2}, id {3}] {4}{5} – {6}", i + 1, f.name, f.type, f.id, s?.ok === false ? "✗ " + (s.error ?? tr("chyba")) : s?.warning ? "⚠ " + s.warning : [featureState(s) === "unchecked" || featureState(s) === "off" ? "ℹ" : "✓", featureState(s) === "off" ? "" : levelsText(s)].filter(Boolean).join(" "), s?.rolled || f.rolled ? ` ${tr("(vrácen – pod posuvníkem stromu)")}` : f.suppressed || featureState(s) === "off" ? " (potlačen)" : "", featureSummary(f, doc)));
      if (s?.ok !== false && s?.info) lines.push(`    → ${s.info}`); // výsledek prvku (svarový kov…)
      if (f.type === "sketch") lines.push(...sketchStatusLines(f)); // entity s id (e1, e2…) pro vazby a kóty textem, stav určenosti
    });
  }
  if (res?.paramErrors?.length) lines.push(tr("Chyby proměnných: {0}", res.paramErrors.join("; ")));
  if (doc.variables?.length) lines.push(tr("Proměnné: {0}", doc.variables.map((v) => `${v.name} = ${v.expr}`).join("; ")));
  lines.push(...paramStatusLines(doc)); // vazby parametrů na proměnné s hodnotami, konfigurace (agent-edit.ts)
  return lines.join("\n");
}

/** Seznam příkazů (pro nápovědu v konzoli a paletu). */
export const AGENT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  { cmd: "nový díl [název] [znovu|nový] / nová sestava [název] [znovu|nový]", en: "new part / new assembly", de: "neu teil / neu baugruppe", desc: tr("nový dokument v nové záložce; opakovaný běh téhož skriptu použije záložku stejného názvu, kterou založil dřívější běh (ℹ doc.reused, obsah nahrazen; platí i pro normálie, otevřít a JSON) – „nový“ = vždy nová záložka, „znovu“ = i otevřený soubor nebo ruční záložka téhož názvu") },
  { cmd: "název …, číslo \"…\", materiál …, barva #hex", en: "name, number, material, color", de: "name, nummer, werkstoff, farbe", desc: tr("materiál = třída hustoty (ocel, nerez, hliník, mosaz, měď, plast, titan, litina, bronz) nebo libovolné označení do razítka (ČSN 11 423, 1.0503)") },
  { cmd: "kvádr X Y Z [střed] [v x y z | na …] [osa …] [přidat|odebrat|průnik|nové] [těleso \"Název\"]", en: "box", de: "quader", desc: tr("kvádr; výchozí roh v poloze (počátek); „střed“ = poloha je střed kvádru („střed F1“ / „střed V3“ = střed v odkazu, „na střed plochy F1“ = roh); „osa“ = rozměr Z po ose, nejkratší otočení kolem polohy (osa -Z: Y a Z záporně; osa X: X 0…Z, Z −X…0; osa Y: Y 0…Z, Z −Y…0)") },
  { cmd: "válec D H [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "cylinder", de: "zylinder", desc: tr("válec průměr × výška; poloha = střed podstavy, válec roste ve směru osy (výchozí +Z); „odebrat“ = válcový otvor po libovolné ose (na výkrese popis díry Ø ↧ hloubka / skrz)") },
  { cmd: "koule D [v x y z | na …] [přidat|odebrat|průnik|nové]", en: "sphere", de: "kugel", desc: tr("koule průměr; poloha = střed koule") },
  { cmd: "kužel D1 D2 H [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "cone", de: "kegel", desc: tr("kužel / komolý kužel: D1 = průměr podstavy v poloze, D2 = průměr ve výšce H po ose (0 = špička); „odebrat“ = kuželový otvor, zahloubení, sedlo hrotu (v ústí díry na výkrese ⌵ Ø × úhel)") },
  { cmd: "trubka D d H [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "tube", de: "rohr", desc: tr("trubka vnější / vnitřní průměr × délka; poloha = střed podstavy") },
  { cmd: "trubka ohýbaná [čtverec|obdélník|ovál|profil \"Skica\"] D d r R body x y z; … | lra L R A; … | dráha \"Skica\" [začátek|konec šikmo 45|sedlo 60 pod 90|rozšířit|lem|drážka|zploštit|víčko …] [díry …] [přidat|odebrat|průnik|nové] [název …]", en: "bent-tube", de: "biegerohr", desc: tr("trubka s ohyby podle bodů ve 3D (průsečíky os), z tabulky ohybů (posuv, natočení, úhel) nebo ze skici, R = poloměr ohybu na ose, d 0 = plná tyč; hranatý průřez = šířka výška stěna; konec: sedlo Ø hlavní trubky pod úhlem os; díry průměr vzdálenost úhel") },
  { cmd: "nhranol N S H [klíč|rohy|strana] [natočení A] [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "prism", de: "prisma", desc: tr("hranol s N hranami (3–100): S = rozměr přes plochy (otvor klíče; „rohy“ = přes rohy, „strana“ = délka strany), H = výška – hlava šroubu M12: nhranol 6 18 7,5; totéž „hranol 6 hran 18 7,5“ („hranol X Y Z“ bez slova „hran“ = kvádr)") },
  { cmd: "jehlan N S H [nahoře T] [klíč|rohy|strana] [natočení A] [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "pyramid", de: "pyramide", desc: tr("jehlan s N hranami; „nahoře T“ = komolý jehlan s horním rozměrem T (0 = špička)") },
  { cmd: "klín X Y Z [nahoře T] [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "wedge", de: "keil", desc: tr("klín: délka × šířka × výška, šikmá plocha padá k +X; „nahoře T“ = délka horní plochy (0 = ostrá hrana)") },
  { cmd: "prstenec D d [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "torus", de: "torus", desc: tr("prstenec: D = vnější průměr, d = průměr průřezu; poloha = střed prstence") },
  { cmd: "pružina D stoupání P závity N|délka L drát d [v x y z | na …] [osa …] [obráceně] [přidat|odebrat|průnik|nové]", en: "spring", de: "feder", desc: tr("šroubovitá pružina: D = střední průměr (osa drátu), stoupání a počet závitů nebo volná délka, průměr drátu; poloha = začátek osy; EN spring D pitch P turns N wire d, DE feder D steigung P windungen N draht d") },
  { cmd: "kvádr|válec|koule|kužel|trubka|pružina|závit … [v x y z | na V3 | na střed hrany E2 | na střed kružnice E5 | na střed plochy F3 | na začátek|konec hrany E2 | na bod \"Bod 1\" | na mezi V1 V5 | na počátek] [osa X|Y|Z|-Z | osa 1 0 1 | osa hrana E3 | osa plocha F2 | osa \"Osa 1\" | osa body V1 V5] [obráceně]", en: "box, cylinder, sphere, cone, tube, spring, thread", de: "quader, zylinder, kugel, kegel, rohr, feder, gewinde", desc: tr("poloha a osa primitiv jako ve formuláři: poloha čísly nebo odkazem na vrchol / hranu / kružnici / plochu (F, E, V jako popisky pro výběr) / pomocný bod; osa X|Y|Z, vektor, podél hrany nebo osy kružnice, normála plochy nebo osa válcové plochy, pomocná osa, dva body; „směr“ = „osa“; EN at V3 / at mid edge E2 / at center circle E5 / axis edge E3, DE bei V3 / bei mitte kante E2 / achse kante E3; odkaz je asociativní (počítá se na tělese před prvkem)") },
  { cmd: "skica XY|XZ|YZ [odsazení N]: entita; entita… · skica počátek x y z normála nx ny nz [osax ux uy uz]: …", en: "sketch", de: "skizze", desc: tr("nová skica na základní nebo obecné rovině (osa X skici se bez zadání zvolí kolmo na normálu); entity i na dalších řádcích") },
  { cmd: "obdélník W H [v x y] | roh x y [zaoblení-rohů r]", en: "rect", de: "rechteck", desc: tr("obdélník se středem (výchozí počátek) nebo rohem") },
  { cmd: "kružnice D [v x y]", en: "circle", de: "kreis", desc: tr("kružnice průměrem (poloměr r: „poloměr 10“)") },
  { cmd: "mnohoúhelník N D [v x y]", en: "polygon", de: "vieleck", desc: tr("pravidelný N-úhelník (D = opsaná kružnice)") },
  { cmd: "drážka L W [v x y] [úhel a]", en: "slot", de: "langloch", desc: tr("drážka") },
  { cmd: "úsečka x1 y1 x2 y2 · čára x1 y1 x2 y2 [r N] x3 y3 … [uzavřít] · oblouk x1 y1 xm ym x2 y2 · spline x1 y1 x2 y2 … [uzavřít] · bod x y · elipsa rx ry", en: "line, polyline, arc, spline, point, ellipse", de: "linie, polylinie, bogen, spline, punkt, ellipse", desc: tr("další entity; „r N“ za bodem čáry zaoblí tento roh; oblouk = začátek, bod na oblouku, konec; předpona „pomocná“ = konstrukční") },
  { cmd: "čára x1 y1 x2 y2 x3 y3 … [uzavřít|otevřená]", en: "polyline … [close|open]", de: "polylinie … [schließen|offen]", desc: tr("uzavření lomené čáry (i se zaoblenými rohy): „uzavřít“ / „otevřená“ platí vždy, první bod = poslední → uzavřená; jinak rozhodne skica – tvoří-li čára s dalšími entitami uzavřený obrys (oba konce propojené přes jiné entity), je otevřená, jinak se uzavře a protokol to ohlásí (ne, kdyby ji uzavírací úsek křížil); vznikne-li obrys později, čára se otevře; jako dráha (tažení, žebro, dělicí čára, pole podél křivky) se automatické uzavření nepoužije") },
  { cmd: "skica plocha F3|horní|+X [odsazení N] [obráceně]: … · skica rovina <název pomocné roviny | souř. systému (XY)> [odsazení N]: …", en: "sketch face, sketch plane", de: "skizze fläche, skizze ebene", desc: tr("skica na rovinné ploše modelu – číslem (F1, F2… jako popisky pro výběr / window.mcad.hints()) nebo pravidlem jako u skořepiny (horní, +X…) – nebo na pomocné rovině podle názvu; rovina je asociativní – přepočítá se se změnou modelu, protokol vypíše její počátek a osy") },
  { cmd: "vazba <druh> <odkaz> [<odkaz> …]; <druh> …", en: "constraint", de: "bedingung", desc: tr("vazba ve skice: vodorovně, svisle, shodně, rovnoběžně, kolmo, tečně, stejně, pevně, soustředně, středem, na křivce, symetricky, kolineárně; odkaz = e3 (celá entita; id entit ukazuje stav), e3.a / e3.b / e3.c / e3.střed / e3.p0 (bod), e3.s0 (strana obdélníku) nebo počátek; po řádku se skica vyřeší a protokol napíše Plně určeno / Nedourčeno (N st. volnosti) / Přeurčeno") },
  { cmd: "kóta <druh> <odkaz> [<odkaz>] <hodnota> [referenční]; <druh> …", en: "dim", de: "bemaßung, maß", desc: tr("kóta ve skice: délka, vzdálenost, vodorovně, svisle, poloměr, průměr, úhel, délka oblouku; hodnota i s desetinnou čárkou, Ø20 / R10; řídicí kóta změní geometrii, „referenční“ jen měří") },
  {
    cmd: "vysunout H|výška H [směr x y z|směr +X|směr hrana E3|směr osa \"Osa 1\"|směr plocha F2|směr body V1 V2] [sklon a [k +X|k x y z]] [symetricky] [skrz|k tělesu|k dalšímu|k ploše F3 [odsazení N]|k rovině \"Rovina 1\"|k vrcholu V3] [odebrat|přidat|průnik|nové] [obráceně] [úkos a [dovnitř|ven] [břit N] [ostré rohy|zaoblené rohy]] [křivky e1 e2]",
    en: "extrude H|height H [direction x y z|direction +X|direction edge E3|direction axis \"Axis 1\"|direction face F2|direction points V1 V2] [tilt a [toward +X]] [symmetric] [through|to body|to next|to face F3 [offset N]|to plane \"Plane 1\"|to vertex V3] [cut|add|intersect|newbody] [reverse] [draft a [in|out] [land N] [sharp corners|round corners]] [curves e1 e2]",
    de: "extrudieren H|höhe H [richtung x y z|richtung +X|richtung kante E3|richtung achse \"Achse 1\"|richtung fläche F2|richtung punkte V1 V2] [neigung a [nach +X]] [symmetrisch] [durch|bis körper|bis nächste|bis fläche F3 [versatz N]|bis ebene \"Ebene 1\"|bis punkt V3] [abziehen|hinzufügen|schnittmenge|neukörper] [umkehren] [schräge a [innen|außen] [steg N] [scharfe ecken|runde ecken]] [kurven e1 e2]",
    desc: tr("vysune poslední skicu; H = délka podél směru, „výška H“ = kolmo na skicu; „sklon 25 k +X“ = šikmý hranol (propad); úkos + / dovnitř = obrys se od skici zužuje, − / ven = rozšiřuje (u odebrání otvor do hloubky – odlehčení střižnice), břit N = rovná část před úkosem"),
  },
  { cmd: "dopojit", en: "joinprofile", de: "profilschließen", desc: tr("dopojí neuzavřená místa poslední skici (mezery, přesahy čar), aby z ní šlo udělat těleso; vypíše, co se kde spojilo") },
  { cmd: "rotovat [úhel] [osa X|Y|Z] [odebrat|přidat|průnik|nové] [křivky e1 e2]", en: "revolve", de: "rotieren", desc: tr("orotuje poslední skicu (výchozí osa Y skici, 360°); „odebrat“ = vysoustružit z tělesa") },
  { cmd: "díra D [hloubka H [dno ploché | hrot 118]|skrz [obousměrně]|k tělesu] v x y [z] [v x2 y2 [z2] …] [osa Z] [směr vx vy vz | sklon úhel] [zahloubení D2 H2 | kuželové D2] [závit M8 [hloubka-závitu T] [jádro | vrták [N]]]", en: "hole … at x y [z] at x2 y2 [z2]", de: "bohrung … bei x y [z] bei x2 y2 [z2]", desc: tr("bez z = začíná na povrchu tělesa v daném místě (podle sítě) a vrtá dolů; „skrz“ vrtá od bodu jen ve směru vrtání, „obousměrně“ na obě strany; šikmá díra: „směr“ = směr vrtání, „sklon“ = odklon od osy; více poloh = více děr – každé „v“ je jedna poloha: 2 čísla = na povrchu tělesa (u osy X jsou to y z, u osy Y x z), 3 čísla = x y z, jiný počet = chyba řádku; závit i s jemným stoupáním (M18×1,5) – jako u příkazu závit") },
  { cmd: "díra 8 skrz polárně Ø216 11,25 · díra 8 skrz polárně R108 úhel 11,25", en: "hole 8 through polar Ø216 11.25", de: "bohrung 8 durch polar Ø216 11,25", desc: tr("poloha díry na roztečné kružnici: průměr (Ø216) nebo poloměr (R108) a úhel od osy X ve stupních; střed kružnice je počátek; s kruhovým polem pak výkres kótuje roztečnou kružnici přesně zadanou hodnotou (Ø216, ne Ø216,002 ze zaokrouhlených souřadnic)") },
  { cmd: "díra 6,8 skrz v x y zahloubení 20 7 závit M8 · díra závit M8 hloubka 20 kuželové 10 v x y", en: "hole … counterbore 20 7 thread M8", de: "bohrung … senkung 20 7 gewinde M8", desc: tr("závitová díra se zahloubením = zahloubení + vrták + závit (JSON kind tapped + head counterbore | countersink); výkres „M8 skrz“ + „Ø6,8 skrz“ + „⌴ Ø20 ↧7“, stav „M8 skrz (vrták Ø6,8) zahl. Ø20×7“; zahloubení menší než závit = ⚠ ve výsledku stavby; zahloubení i kuželové najednou = chyba; upravit kind=tapped thread=M8 u zahloubené díry zahloubení ponechá (bez něj head=none); starší díra bez head s uloženým zahloubením = ⚠ a poznámka ve stavu") },
  { cmd: "díra závit M8 hloubka 20 [jádro | vrták | vrták 6,7] · díra 6,647 závit M8 … · díra 10 hloubka 12 dno ploché · díra … hrot 120", en: "hole", de: "bohrung", desc: tr("závitová díra: bez průměru = tabulkový vrták (M8 → 6,8, M18×1,5 → 16,5); zadaný průměr má přednost (protokol: vrták zadán ručně); jmenovitý průměr (díra 8 závit M8) = tabulkový vrták s poznámkou; „jádro“ (EN core, DE Kern) = malý průměr D1 podle ISO 965-1 (M8 → 6,647); „vrták N“ (EN drill N, DE Bohrer N) = vlastní vrták. Dno slepé díry: „dno ploché“ (EN flat bottom, DE flacher Grund) – sedlo pružiny, frézované dno – nebo „hrot 118|120|90“ (EN tip, DE Spitze; 60–170°, „hrot 180“ = ploché; také „ploché“, „bez hrotu“, „dno kužel 120“); platí i pro závitovou a zahloubenou díru; volby díry pište před „název“") },
  { cmd: "závit M18×1,5 délka L [v x y z] [osa Z] [vnitřní] [modelovat]", en: "thread", de: "gewinde", desc: tr("závit na válci (vnější) nebo v díře (vnitřní); kosmetický = jen ve výkrese, „modelovat“ = drážky v geometrii") },
  { cmd: "závit M18×1,5 délka 20 [vnitřní] šroubovice · prvek surf.helixSweep profile=thread60 thread=M18×1,5 side=internal turns=12 mode=cut", en: "thread M18x1.5 length 20 helix", de: "gewinde M18x1,5 länge 20 schraubenlinie", desc: tr("skutečná šroubovice z označení – jedna cesta k závitu: příkaz závit i Tažení po šroubovici s thread= berou poloměr, stoupání a hloubku z téhož katalogu (vnější: válec Ø d, hloubka 0,6134·P; vnitřní: povrch D1/2, špička na d/2); označení i s mezerami (m18 x 1,5, M18 X 1.5); stoupání mimo ISO 261 (M18×3) = ⚠ thread.pitch-nonstandard; drážka, která povrch neřeže, = ⚠ thread.tip-tangent / thread.no-reach / thread.wrong-side") },
  { cmd: "zaoblit R [hrany vše|horní|spodní|svislé|vodorovné|kruhové|rovné|+Z…|E2;E5] [poloměr N] [delší N]", en: "fillet", de: "verrunden", desc: tr("pravidla lze kombinovat (horní kruhové)") },
  { cmd: "zaoblit R hrany <pravidlo> setback S [vrchol V3 S2 | vrchol x y z S2]", en: "fillet R edges … setback S [vertex V3 S2]", de: "verrunden R kanten … rückversatz S [ecke V3 S2]", desc: tr("zaoblení se setbackem: zaoblení skončí S od vrcholu se 3+ hranami, roh uzavře hladká záplata G1 (výchozí S = R)") },
  { cmd: "zaoblit eliptické D1 D2 hrany <pravidlo> [rho 0,5]", en: "fillet elliptical D1 D2 edges … [rho 0.5]", de: "verrunden elliptisch D1 D2 kanten … [rho 0,5]", desc: tr("eliptické / kuželosečkové zaoblení: D1 na horní (první) ploše, D2 na druhé; rho = kuželosečka (0,5 parabola)") },
  { cmd: "úkos A plochy <pravidlo|F1 F2…> [dělicí \"Skica\"] [stupňovitý] [směr +Z] [rovina XY odsazení N]", en: "draft A faces … [parting \"Sketch\"] [stepped] [direction +Z]", de: "schräge A flächen … [trennlinie \"Skizze\"] [gestuft] [richtung +Z]", desc: tr("úkos ploch; s dělicí křivkou se části nad ní a pod ní zkosí od ní na obě strany, stupňovitý = každý úsek od vlastní roviny") },
  { cmd: "srazit C [hrany …|E2;E5]", en: "chamfer", de: "fase", desc: tr("sražení hran") },
  { cmd: "skořepina T [otevřít +Z|horní|boční…|F3;F5]", en: "shell", de: "schale", desc: tr("vydlabání, otevřené plochy pravidlem") },
  { cmd: "pole N rozteč P [směr X] [N2 rozteč P2 směr Y] · pole kruhové N [úhel 360] [osa Z] [v cx cy cz]", en: "pattern", de: "muster", desc: tr("pole posledního prvku") },
  { cmd: "zrcadlit XY|XZ|YZ [odsazení N]", en: "mirror", de: "spiegeln", desc: tr("zrcadlení tělesa") },
  { cmd: "otočit [těleso N] o A [kolem X|Y|Z] · posunout [těleso N] o dx dy dz · posunout o 10 směr X", en: "rotate, move", de: "verdrehen, verschieben", desc: tr("otočení / posun celého tělesa (prvek Přesun): střed otočení = počátek, výchozí osa Z; úhel i 90°, 1,5 rad; záporný úhel = opačný smysl; „otoč o 90“, „kolem osy X“ (vlna 25)") },
  { cmd: "pole po křivce \"Skica 1\" N [rozteč P] [pevně] [prvek \"Válec 1\"]", en: "pattern along curve", de: "muster entlang kurve", desc: tr("pole posledního prvku po křivce skici (úsečka, oblouk, spline, kružnice); bez rozteče rovnoměrně po celé délce, pevně = kopie se nenatáčejí podle tečny; leží-li skica až za opakovaným prvkem, pojmenujte ho (vlna 25)") },
  { cmd: "šablonovat \"Skica 1\" \"Skica 2\" [\"Skica 3\" …] [uzavřené] [přímkové] [odebrat|nové] · tažení \"Profil\" po \"Dráha\" [odebrat|nové]", en: "loft, sweep", de: "ausformen, ziehen", desc: tr("šablonování průřezů a tažení profilu po dráze = prvek loft / sweep; názvy skic v uvozovkách (vlna 25)") },
  { cmd: "pole kruhové 6 90° kolem osy Z · pole 4x rozteč 25 mm · zaoblit R2 · srazit 1x45° · rotuj · zrcadli · vysuň · zaobli · sraz", en: "circular pattern, fillet R2, chamfer 1x45", de: "verrunden R2, fase 1x45", desc: tr("lidské zadání se převede na kanonický zápis; překlep klíčového slova (hlubka, kolm) = ✗ s radou, nikdy tiše jiný výsledek; záporný úhel kruhového pole / rotace s osou = opačný smysl (vlna 25, A18)") },
  { cmd: "text \"ABC\" výška H hloubka D v x y [z] [gravírovat]", en: "text", de: "text", desc: tr("nápis vystouplý / gravírovaný") },
  { cmd: "těleso N · rozdělit XY|XZ|YZ [odsazení N] [jako Název] · kopie [těleso N] [posun dx dy dz] [jako Název] · sloučit <cíl> <nástroj> [odebrat|průnik] [ponechat] [vůle N]", en: "body, splitbodies, copybody, combine", de: "körper, teilen, kopieren, kombinieren", desc: tr("více těles v dílu: „těleso 2“ přepne další prvky na Těleso 2; rozdělit = dvě tělesa rovinou; kopie = další těleso; sloučit = sjednotit / odebrat / průnik dvou těles. U prvků: „… nové [těleso Název]“ založí nové těleso, „… těleso 2“ pracuje se zvoleným") },
  { cmd: "umístit <těleso> <F|E na něm> k <F|E jinde> [další dvojice] [odsazení N] [obráceně] [natočit A]", en: "place <body> F3 at F12 [offset N] [flip] [turn A]", de: "platzieren <körper> F3 an F12 [abstand N] [umgekehrt] [drehen A]", desc: tr("posadí těleso na jiné: rovina k rovině dosedne, čep a díra se srovnají do osy; drží i po změně rozměru. Víc dvojic: umístit \"Čep\" F3 k F12 F1 k F6") },
  { cmd: "odečíst <od čeho> <co> [vůle N] [ponechat]", en: "subtract 1 2 [clearance N] [keep]", de: "abziehen 1 2 [spiel N] [behalten]", desc: tr("odečte těleso od tělesa, vůle = mezera na každou stranu; stejné jako sloučit 1 2 odebrat vůle N") },
  { cmd: "smazat těleso N", en: "delete body N", de: "löschen körper N", desc: tr("odstraní celé těleso z dílu, ostatní zůstanou (krok v historii)") },
  { cmd: "těleso aktualizovat", en: "body update", de: "körper aktualisieren", desc: tr("převezme změny otevřených dílů, které jsou v dílu vložené jako tělesa (vložit \"Díl\" v otevřeném dílu); samo se nikdy neaktualizuje") },
  { cmd: "pole celé N rozteč P [směr X] [vynechat 2 3]", en: "pattern whole N spacing P [skip 2 3]", de: "muster ganz N abstand P [auslassen 2 3]", desc: tr("pole z celého aktivního tělesa (i načteného); kruhové: pole celé kruhové 6 osa Z") },
  { cmd: "rozříznout XY|XZ|YZ [odsazení N] [obráceně]", en: "split YZ offset 15 [reverse]", de: "trennen YZ versatz 15 [umkehren]", desc: tr("prvek Rozříznout (tlačítko Split / Trennen): rovina řízne těleso a ponechá stranu −osy, „obráceně“ stranu +osy; na dvě tělesa = rozdělit (EN splitbodies)") },
  ...SHEET_COMMANDS,
  ...DEVELOP_COMMANDS,
  ...WELD_COMMANDS,
  ...SPRING_COMMANDS,
  ...GEAR_COMMANDS,
  { cmd: "prvek <typ|rozšíření> klíč=hodnota …", en: "feature", de: "element", desc: tr("kterýkoli typ prvku i prvek rozšíření bez JSON: prvek sweep profileId=\"Skica 1\" pathId=$last · prvek draft angle=3 faces=boční · prvek \"Ohyb plechu\" úhel=90; hodnoty: číslo, ano/ne, seznam a;b;c, text v uvozovkách; skici a prvky názvem nebo $last; plochy a hrany čísly nebo pravidlem") },
  { cmd: "rotovat [úhel] osa hrana E3|plocha F7|\"Osa 1\"|body V1 V5 [symetricky] · pole N rozteč P směr hrana E3|body V1 V5 · pole kruhové N osa hrana E3|plocha F7|\"Osa 1\" · zrcadlit plocha F3|rovina \"Rovina 1\" [odsazení N] · srazit D úhel A plocha F3 [hrany …] · srazit D1 D2 plocha F3 · zaoblit R hrany E3 E7 · skořepina T otevřít F3 F5", en: "revolve, pattern, mirror, chamfer, fillet, shell", de: "rotieren, muster, spiegeln, fase, verrunden, schale", desc: tr("odkazy místo čísel: osa rotace a kruhového pole hranou, osou válcové plochy, pomocnou osou nebo dvěma body; směr řady pole hranou / dvěma body; rovina zrcadlení plochou nebo pomocnou rovinou; sražení vzdálenost + úhel nebo dvě vzdálenosti od referenční plochy; hrany a plochy čísly (E, F jako popisky pro výběr) místo pravidla") },
  { cmd: "prvek nápověda <typ|rozšíření> · nápověda <typ> · prvek nápověda", en: "feature help, help", de: "element hilfe, hilfe", desc: tr("všechna pole typu prvku pro „prvek <typ> klíč=hodnota“ a „upravit“: název, druh hodnoty, jednotka, povolené hodnoty, výchozí / povinné, význam a zápis vlastním textovým příkazem (typ i slovem příkazu: díra, kužel, pružina; u rozšíření jeho parametry); bez typu = přehled typů a polí, která jdou zadat jen přes prvek") },
  { cmd: "nápověda hledat <slova> · nápověda <slova> · nápověda tahák", en: "help search, help cheatsheet", de: "hilfe suchen, hilfe spickzettel", desc: tr("hledání v návodu pro AI, v tabulce příkazů a v příručce (bez diakritiky, začátek slova i překlep, česky / anglicky / německy): 5–8 nejlepších oddílů s příkazy a větou, ≤ 1,5 kB, výpis „= L3 help hits=6 q=…“; „nápověda <slova>“ hledá, když slovo není typ prvku; tahák = nejčastější příkazy (≤ 5 kB, /cad/tahak.md, mcad help cheat); v CLI také mcad help search <slova>") },
  { cmd: "normálie <označení> [v x y z]", en: "library", de: "normteil", desc: tr("díl z knihovny podle textu (M8x30, ložisko 6204, pero 8x7x40): v dílu nová záložka, v sestavě komponenta") },
  { cmd: "otevřít \"díl.mcad\" · otevřít \"sestava.step\"", en: "open \"part.mcad\"", de: "öffnen \"teil.mcad\"", desc: tr("otevře dokument ze vstupních souborů v nové záložce (CLI: --files a složka skriptu, HTTP: files, v prohlížeči přiložené soubory): .mcad / JSON, STEP (velká sestava se rozdělí na díly), BREP, STL, OBJ, 3MF, DXF jako skica; chybějící soubor = ✗ file.missing se seznamem dostupných") },
  { cmd: "vložit \"název záložky\" [v x y z] [otočení rx ry rz] [ukotvit] [jako \"přezdívka\"]", en: "insert … as", de: "einfügen … als", desc: tr("sestava: vloží díl z otevřené záložky jako komponentu (vazby textem: sestava vazba …, viz níže); „jako \"K48\"“ = přezdívka instance – odkaz ve vazbách místo #k, ve stromu v [ ], kusovník ji nepoužívá · otevřená sestava se vloží jako podsestava (kopie) · v otevřeném dílu: vloží otevřený díl nebo normálii (vložit \"šroub M8x30\") jako další těleso") },
  { cmd: "výkres", en: "drawing", de: "zeichnung", desc: tr("otevře výkres otevřeného dokumentu v záložce") },
  { cmd: "výkres [A4|A3|A2|A1|A0] [na šířku|na výšku] [měřítko 1:2|auto] [pohledy přední,horní,levý,pravý,zadní,spodní,iso] [řez XZ|YZ|XY [odsazení N|Y=N]|ano|ne] [skryté ano|ne] [osy ano|ne] [tabulka děr ano|ne] [promítání E|A]", en: "drawing A3 landscape scale 1:2 views front,top,iso section XZ offset 0 hidden no axes yes holetable no projection E", de: "zeichnung A3 quer maßstab 1:2 ansichten vorne,oben,iso schnitt XZ versatz 0 verdeckt nein achsen ja bohrungstabelle nein projektion E", desc: tr("volby listu výkresu (aktivní list – výkres list N; jinak první) a otevření výkresu; nové výkresy mají Chytré kóty") },
  { cmd: "kótovat [chytře|celkově|nic] [řetězově|od základny]", en: "dimension smart chain / dimension smart baseline / dimension overall / dimension none", de: "bemaßen intelligent kette / bemaßen intelligent basis / bemaßen gesamt / bemaßen keine", desc: tr("(pře)generuje Chytré kóty podle prvků modelu – nahradí jen vygenerované, vlastní kóty zůstanou; vypíše počet kót podle pohledů a co se nevešlo") },
  { cmd: "výkres tolerance <kóta> <tolerance> · výkres poznámka \"…\" · výkres poznámka přidat \"…\" · výkres nepředepsané ISO 2768-mK · výkres razítko geometrie=\"ISO 2768-2 K\" · výkres hrany ISO 13715 … · výkres drsnost Ra 3,2", en: "drawing tolerance Ø40 h6, drawing note, drawing general ISO 2768-mK, drawing edges ISO 13715, drawing roughness Ra 3.2", de: "zeichnung toleranz Ø40 h6, zeichnung notiz, zeichnung allgemein ISO 2768-mK, zeichnung kanten ISO 13715, zeichnung rauheit Ra 3,2", desc: tr("tolerance ke kótě podle číselné hodnoty modelu nebo id (Ø40 h6, 74,175 -0,005, M8 6H, a12 ±0,1); nepředepsané tolerance, obecné geometrické tolerance, hrany a obecná drsnost do buněk razítka (u dílu povinné – R9a: chybí-li u agenta, ✗ drawing.title-tolerances-missing a export se odmítne; nový list je má z Nastavení firmy); poznámka = jeden krátký heslovitý řádek (údaj razítka v ní se přesune do razítka, věta = ✗)") },
  { cmd: TECH_COMMAND.cmd + " · výkres podmínky ano|ne|list", en: TECH_COMMAND.en + " / drawing conditions yes|no|sheet", de: TECH_COMMAND.de + " / zeichnung vorschriften ja|nein|blatt", desc: tr("technické podmínky dílu nebo sestavy (povrch plochy, vyvážení, NDT, měření, protokol, odkaz na výkres sestavy): každá má číslo, místo nebo operaci a způsob kontroly; výkres je kreslí v tabulce a k ploše dá odkaz TP n; list = kontrolní tabulka na samostatném listu") },
  { cmd: PMI_COMMAND.cmd, en: PMI_COMMAND.en, de: PMI_COMMAND.de, desc: tr("popis plochy a oblastní tepelná / povrchová úprava v modelu (vlna 23): výkres je přebírá – popis jako odkaz se šipkou na plochu, úpravu jako tlustou čerchovanou čáru 04.2 s kótou rozsahu a značkou Z1; text krátce (≤ 40 znaků, heslovitě); vysvětlivka úpravy se počítá do 5 řádků nad razítkem") },
  { cmd: "výkres list <N|\"název\"> · výkres list nový [\"název\"] · výkres list přejmenovat [N] \"název\" · výkres list smazat N · výkres listy", en: "drawing sheet 2 / drawing sheet new \"Detail\" / drawing sheet rename 2 \"Main\" / drawing sheet delete 2 / drawing sheets", de: "zeichnung blatt 2 / zeichnung blatt neu \"Detail\" / zeichnung blatt umbenennen 2 \"Haupt\" / zeichnung blatt löschen 2 / zeichnung blätter", desc: tr("listy výkresu: další příkazy výkresu pracují s vybraným listem a výkres se otevře na něm; „výkres list A3“ dál znamená formát") },
  { cmd: "výkres razítko název=\"…\" číslo=\"…\" kreslil=\"…\" revize=\"…\" datum=\"…\" materiál=\"…\" · výkres revize <znak> \"popis\" [datum …] · výkres revize smazat <znak>", en: "drawing titleblock name=\"Flange\" number=\"MN-1\" author=\"AI\" revision=A date=2026-11-13 material=\"1.0503\" / drawing revision B \"new hole\" date 2026-11-13 / drawing revision delete B", de: "zeichnung schriftfeld benennung=\"Flansch\" nummer=\"MN-1\" ersteller=\"AI\" revision=A datum=13.11.2026 werkstoff=\"1.0503\" / zeichnung änderung B \"Bohrung\" datum 13.11.2026 / zeichnung änderung löschen B", desc: tr("razítko listu (číslo, kreslil a revize i do vlastností dokumentu, materiál do označení materiálu) a tabulka revizí") },
  { cmd: "výkres vydat [B] [\"popis změny\"] [vše] · výkres vydat zrušit", en: "drawing issue [B] [\"change\"] [all] / drawing issue cancel", de: "zeichnung freigeben [B] [\"Änderung\"] [alle] / zeichnung freigeben aufheben", desc: tr("vydání listu: písmeno revize + revize modelu r·… + datum (chybí-li revize v tabulce, přidá se); po změně modelu je vydaný list zastaralý – ⚠ drawing.stale ve výkres stav, stav, na konci běhu, při exportu se stejným písmenem (přísně ✗), řádek D stale=drawing; vydejte novou revizi") },
  { cmd: "nápověda hledat pravidla výkresu (R8–R22)", en: "help search drawing rules (R8–R22)", de: "hilfe suchen zeichnungsregeln (R8–R22)", desc: tr("pravidla výkresu pro každého agenta (vynucuje je nástroj – list agenta s porušením = ✗ a export odmítnut, člověk v GUI ⚠): R8 kóty z geometrie 100 % (výkres dokótovat), R9 hlavička s obecnými tolerancemi, drsností a hranami + tolerance kóty strukturovaně, R10 přednostní uložení ISO 286, R11 třída závitu ISO 965, R12 překreslení podle předlohy jen s protokolem 1 : 1, R13 přepsaný text kóty není shoda, R14 pravidla v návodu, taháku a nápovědě CLI, R15 výkres přepočítat po změně modelu, R16 střed každého oblouku určen, R17 čáry podle ISO 128, R18 funkční kóta nikdy v závorce a žádný uzavřený řetězec, R19 soubor přečten zpět a porovnán, R20 sdílený odkaz = poslední stav, R21 HOTOVO jen bez otevřených bodů (jinak PRACOVNÍ), R22 normové tabulky (ozubení vpravo nahoře, kusovník sestavy); přehled s kódy hlášek v návodu pro AI (mcad help guide)") },
  { cmd: "výkres ověřit výstup [pdf|dxf|dwg|svg] [list N|vše|dokument] [\"soubor\"]", en: "drawing verify output", de: "zeichnung prüfen ausgabe", desc: tr("R19 / R21 na požádání: soubor výkresu (zapsaný během, přiložený v CLI --files, nebo vyexportovaný do paměti) se přečte zpět a porovná s listem – kóty, šipky, popisy, značky, texty, tabulky a čáry; rozdíl = ✗ drawing.output-mismatch, shoda = ℹ drawing.output-verified a stav HOTOVO (ℹ drawing.output-ready), nebo PRACOVNÍ s otevřenými body (⚠ drawing.output-working); každý export výkresu to dělá sám") },
  { cmd: "předloha soupis [list N] [výpis] · předloha položka kóta \"40\" [tolerance H7] [pohled X] [nečitelné] · předloha kontrolní výkres · předloha protokol [csv|pdf] [vše]", en: "reference inventory / reference item / reference control drawing / reference protocol [csv|pdf]", de: "vorlage verzeichnis / vorlage eintrag / vorlage kontrollzeichnung / vorlage protokoll [csv|pdf]", desc: tr("překreslení výkresu zákazníka 1 : 1 (R12, R13): soupis předlohy s ID P1… (kóty, tolerance, drsnosti, texty, razítko, kusovník, hmotnost; z fotografie ručně, nečitelné se nevymýšlí), kontrolní výkres s týmiž kótami na týchž entitách a hodnotou z modelu, protokol SHODA / NESHODA / CHYBÍ / NEČITELNÉ (CSV, PDF); bez úplné shody je výkres pracovní – export listu agenta ✗ drawing.ref-unverified") },
  { cmd: "výkres dokótovat · výkres kontrola úplnosti", en: "drawing autodimension / drawing check completeness", de: "zeichnung vollbemaßen / zeichnung prüfen vollständigkeit", desc: tr("dokótování (K1-6, R8): doplní všechny chybějící kóty svázané s entitami (polohy rovin, Ø, R s počtem, popisy sražení; Ø válce z boku), každou ověří kontrolou a co doplnit nejde, vypíše s důvodem; nahuštěné drobné kóty přesune do zvětšeného detailu; kontrola úplnosti = Úplnost kót: velikosti n/n · polohy n/n a číslovaný seznam chybějících (plocha F…, pohled); list sestavy: celkové rozměry, kusovník, pozice a výkresy vyráběných dílů (drawing.asm-incomplete)") },
  { cmd: "výkres přepočítat [vše] · výkres kóta průměr pohled horní střed 85 45 místo a4", en: "drawing recompute [all] / drawing dim diameter view top center 85 45 replace a4", de: "zeichnung aktualisieren [alle] / zeichnung maß durchmesser ansicht oben mitte 85 45 statt a4", desc: tr("přepočet výkresu po změně modelu (R15): kóty dostanou nové hodnoty, tolerance, uložení, přípony a poloha popisku zůstanou; kóta, jejíž hrana / kružnice zanikla, se nesmaže – je osiřelá (výpis, místo aN ji připojí k nové geometrii se zachovaným id a tolerancí); vydaný list se nepřepisuje; znovu kontrola kót a překryvů. Zastaralý list (razítko přepočtu ≠ revize modelu) ukáže výkres stav; list agenta se zasaženými kótami = ✗ drawing.outdated / drawing.dim-detached a export odmítnut") },
  { ...MBD_COMMANDS[0], desc: tr("údaj výroby přímo u plochy modelu (bezvýkresová dokumentace): uložení, úchylka, drsnost, geometrická tolerance se základnami, závit (nese ho prvek díry, příkaz mu mění jen třídu), dosedací plocha a základna; víc údajů i ploch najednou. Údaj na díře platí pro celý prvek. Přežije změnu modelu – posunutá plocha se dohledá podle prvku, jinak ⚠ functional.lost. Stejný údaj bere výkres i STEP") },
  { ...MBD_COMMANDS[1], desc: tr("barva každé plochy podle jejího údaje a barevné tabulky, legenda s počtem ploch; barvy i legenda jdou do STEP. barvy navrhnout vypíše návrhy (H7, čep, dosedací plocha) – platí až po barvy potvrdit. Po změně tolerance v modelu se starší výkres jen označí (drawing.tolerances-older), přepíše ho až výkres aktualizovat tolerance [vše]") },
  { ...MBD_COMMANDS[2], desc: tr("kontrola dílu, který jde do výroby bez výkresu: co není určeno, rozpor barvy a údaje, chybějící základna, barva mimo tabulku; ✗ = bez opravy se předat nedá (⚠ mbd.incomplete). S „step“ po ní rovnou vznikne soubor pro dílnu. Obecná tolerance platí pro plochy bez vlastního údaje a jde i do STEP") },
  { ...MBD_COMMANDS[3], desc: tr("firemní tabulka „význam = barva“: šablona (není to norma), vlastní řádky, uložení do firmy, do dokumentu a do souboru JSON") },
  { ...MBD_COMMANDS[4], desc: tr("model od zákazníka bez výkresu: barvy soubor vypíše barvy ploch a co pokrývají, význam barvy určí zákazník (neodhaduj ho) a tabulka se zapamatuje pod jeho jménem; převzít zapíše údaje k plochám. tolerance soubor převzít načte tolerance uložené ve STEP AP242 – hned po otevření souboru, než přibudou další prvky") },
  { ...MBD_COMMANDS[5], desc: tr("měření hotového dílu: seznam znaků k měření z údajů u ploch, čísla sedí s legendou z „bez výkresu balíček“; naměřeno zapíše hodnotu a hned ji vyhodnotí podle mezí. Hodnoty dodá ten, kdo díl měřil – nikdy je nevymýšlej. Bez hodnot vznikne prázdný protokol k vyplnění") },
  { cmd: "výkres kontrola kót · výkres doplnit kóty [polohy|velikosti|vše|1 3 …] · " + FUNCTIONAL_COMMAND.cmd, en: "drawing check dims / drawing complete dims [positions|sizes|all] / " + FUNCTIONAL_COMMAND.en, de: "zeichnung prüfen maße / zeichnung maße ergänzen [lagen|größen|alle] / " + FUNCTIONAL_COMMAND.de, desc: tr("kontrola kót pro výrobu (bod 18, R8): velikosti i polohy prvků výsledného tělesa podle geometrie kót – zaoblení, sražení, Ø, polohy ploch F… a díry po skupinách s počtem n× (pomocná tělesa sloučit … odebrat se nekótují; přepsaný text kóty se nepočítá), funkční prvky a základny vyznačené v modelu (velikost, poloha od základny, tolerance; přesná tolerance na nefunkčním rozměru = ℹ drawing.tol-nonfunctional); chybějící = drawing.dims-incomplete ve výkres stav, na konci běhu a při exportu – list agenta ✗ a export odmítnut, list člověka ⚠; nikdy „kompletní“ – výkres doplnit kóty přidá navržené kóty i popisy sražení (jako tlačítko Přidat kótu)") },
  { cmd: "kótovat … funkční 26,5 74,175 · kótovat funkční ne", en: "dimension smart functional 26.5 74.175 / dimension functional no", de: "bemaßen intelligent funktional 26,5 74,175 / bemaßen funktional nein", desc: tr("funkční rozměry (mm modelu, oddělené mezerou nebo středníkem): nikdy nebudou pomocnou kótou v závorce – uzavřený řetěz rozbije jiný článek (jsou-li funkční všechny, celková délka; jsou-li funkční i ta, funkční rozměr bez tolerance); pamatují se u listu, „ne“ je zruší") },
  { cmd: "kótovat … díry tabulka|souřadnicově|řetězově|auto", en: "dimension holes table / dimension holes ordinate / dimension holes chain / dimension holes auto", de: "bemaßen bohrungen tabelle / bemaßen bohrungen koordinaten / bemaßen bohrungen kette / bemaßen bohrungen auto", desc: tr("polohy děr: tabulka děr (X, Y od levého dolního rohu obrysu; v pohledu s dírami – i levém, pravém, zadním; jedna na list), souřadnicové kóty od základny (0 v rohu, hodnoty v jedné řadě, více druhů děr = značky A, B … u děr i v popisu), nebo od hran; auto = od hran, od 12 poloh nebo když se nevejdou souřadnicově, pak tabulka; souřadnicově / řetězově tabulku děr listu vypne, tabulka ji zapne") },
  { cmd: "výkres tolerance <hodnota|id> H7|±0,1|úchylky +0,1 -0,05|mezní 20,1 19,95|ne [pohled <p>] · výkres tolerance <závit> 6H", en: "drawing tolerance 74.175 -0.005 / drawing tolerance a12 h7 / drawing tolerance a5 deviations +0.1 -0.05 / drawing tolerance a5 limits 20.1 19.95 / drawing tolerance 40 ±0.1 view top", de: "zeichnung toleranz 74,175 -0,005 / zeichnung toleranz a12 h7 / zeichnung toleranz a5 abmaße +0,1 -0,05 / zeichnung toleranz a5 grenzmaße 20,1 19,95 / zeichnung toleranz 40 ±0,1 ansicht oben", desc: tr("tolerance se uloží strukturovaně (vlna 24, C8): uložení ISO 286 (H7, g6, H7/g6), souměrná ±, úchylky, mezní rozměry, „ne“ = volný rozměr podle hlavičky; u závitu toleranční třída ISO 965 (6H vnitřní, 6g vnější – R11); číselná ± na lícovaném Ø = ⚠ drawing.fit-nonstandard s nejbližším přednostním uložením (R10); kóta se najde číselnou hodnotou modelu (±0,000001; popisky mají až 3 desetinná místa), druhem (Ø40, M8) nebo id (a12 z výkres stav); pohled zúží výběr; desetinná tečka tolerance se na českém listu zapíše čárkou; tolerance na pomocné kótě „(50)“ udělá rozměr funkčním a pomocnou kótou se stane jiný článek (přeurčený řetěz: funkční rozměr bez tolerance; ruční náhradní kóta se odstraní)") },
  { cmd: "výkres kontrola tolerancí", en: "drawing check tolerances", de: "zeichnung prüfen toleranzen", desc: tr("funkční rozměry (kótovat … funkční), které na listu nemají toleranci (⚠ s id kót a radou); tolerované kóty předlohy až po připojení předlohy (balík předlohy) – bez ní protokol řekne „předloha není připojena“") },
  { cmd: "výkres otočení 0|90|180|270 · výkres řez XZ [odsazení N] poloviční|celý · výkres kusovník ano|ne · výkres balónky ano|ne · kótovat základní", en: "drawing rotation 90 / drawing section XZ offset 0 half / drawing bom yes / drawing balloons no / dimension basic", de: "zeichnung drehung 90 / zeichnung schnitt XZ versatz 0 halb / zeichnung stückliste ja / zeichnung positionsnummern nein / bemaßen einfach", desc: tr("další volby listu: otočení hlavního pohledu, poloviční řez, kusovník nad razítkem, pozice komponent; kóty „Auto + Ø“ zapečené do pohledů") },
  { cmd: "výkres řez ano · výkres řez XZ Y=-7", en: "drawing section yes · drawing section XZ Y=-7", de: "zeichnung schnitt ja · zeichnung schnitt XZ Y=-7", desc: tr("řez ano = řez osou rotačního prvku, jinak středem dílu (protokol řekne rovinu); řez XZ Y=N / YZ X=N / XY Z=N = rovina zadaná souřadnicí na ose kolmé k rovině (bez znaménkové konvence skici)") },
  { cmd: "výkres řez XZ|YZ|XY odsazení N", en: "drawing section XZ offset 57", de: "zeichnung schnitt XZ versatz 57", desc: tr("odsazení roviny řezu se měří podél normály roviny jako u skici (skica XZ odsazení 57 = rovina Y = −57): XY → Z = N, XZ → Y = −N, YZ → X = N; rovina mimo těleso = ✗ s rozsahem odsazení, které těleso protne") },
  { cmd: "výkres pružiny zjednodušeně|plně", en: "drawing springs simplified / drawing springs full", de: "zeichnung federn vereinfacht / zeichnung federn vollständig", desc: tr("pružiny na listu (prvek Pružina, normálie, komponenty sestavy): zjednodušeně podle ISO 2162-1 = obrys vinutí, osa a čerchované osy drátu (výchozí, list se spočítá rychle), plně = skutečná šroubovice (skrytí hran trvá u každé pružiny desítky sekund)") },
  { cmd: "výkres značka poznámka \"…\" | drsnost Ra 1,6 | tolerance kolmost 0,02 A | základna A <cíl> [posun dx dy] · výkres značka text \"…\" v x y [výška 5]", en: "drawing mark roughness Ra 1.6 on Ø40 / drawing mark gdt perpendicularity 0.02 A on Ø40 / drawing mark note \"Lap\" on Ø40 shift 5 5 / drawing mark datum A view top at -50 0 / drawing mark text \"Note\" at 20 30 height 5", de: "zeichnung symbol rauheit Ra 1,6 an Ø40 / zeichnung symbol form rechtwinkligkeit 0,02 A an Ø40 / zeichnung symbol hinweis \"Läppen\" an Ø40 / zeichnung symbol bezug A ansicht oben bei -50 0 / zeichnung symbol text \"Hinweis\" bei 20 30 höhe 5", desc: tr("značky jako nástroje výkresu: cíl „na <kóta>“ (popisek nebo id a3) nebo „pohled přední v x y“ (mm modelu v rovině pohledu, přichytí se ke geometrii); text v mm listu od levého dolního rohu") },
  { cmd: "výkres značka středu pohled <p> střed x y [r R] · výkres skryté v řezech ano|ne", en: "drawing mark center view top center 40 -216.78 / drawing hidden in sections yes", de: "zeichnung symbol mittelpunkt ansicht oben mitte 40 -216,78 / zeichnung verdeckt in schnitten ja", desc: tr("značka středu oblouku / kružnice (R16): střed v mm modelu v rovině pohledu jako u kóty poloměru, svázaná s obloukem; bez oblouku v bodě ✗ se seznamem oblouků. Střed každého oblouku musí být označen a u oříznutého oblouku určen ve dvou osách – jinak list agenta ✗ drawing.arc-center a export odmítnut. Skryté hrany se v pohledu s částečným / lomeným řezem nekreslí, „skryté v řezech ano“ je vrátí") },
  { cmd: "výkres kóta vodorovně|svisle|šikmo pohled <p> x1 y1 x2 y2 · výkres kóta průměr|poloměr pohled <p> střed x y [r R] [úhel 45] · výkres kóta úhel pohled <p> x1 y1 x2 y2 x3 y3 x4 y4 – [odsazení 10] [text \"…\"]", en: "drawing dim horizontal view front -50 20 50 20 offset 10 / drawing dim diameter view top center 0 0 r 20 angle 45 / drawing dim angle view front -50 20 50 20 50 20 50 0", de: "zeichnung maß waagerecht ansicht vorne -50 20 50 20 versatz 10 / zeichnung maß durchmesser ansicht oben mitte 0 0 r 20 winkel 45 / zeichnung maß winkel ansicht vorne -50 20 50 20 50 20 50 0", desc: tr("ruční kóta (nástroj Kóta): body v mm modelu v rovině pohledu, přichytí se ke koncům hran a kružnicím; konce jedné hrany = kóta hrany") },
  { cmd: "výkres upravit <id|popisek> odsazení=8 text=\"…\" přípona=\"…\" · výkres smazat <id|popisek>…|vlastní|vše", en: "drawing edit a3 offset=8 suffix=\"H7\" / drawing delete a3 / drawing delete custom / drawing delete all", de: "zeichnung bearbeiten a3 versatz=8 suffix=\"H7\" / zeichnung löschen a3 / zeichnung löschen eigene / zeichnung löschen alle", desc: tr("úprava a mazání kót a značek podle id z výkres stav (a1, a2…) nebo popisku; smazané vygenerované kóty se při přegenerování nevrátí") },
  { cmd: "výkres upravit <id> pomocná=ano|ne", en: "drawing edit a3 aux=yes|no", de: "zeichnung bearbeiten a3 hilfsmass=ja|nein", desc: tr("kóta v závorce (100) = pomocná odvozená kóta (ISO 129-1, vlna 24 R18): funkční / tolerovaná kóta v závorce = ✗ drawing.dim-aux-functional (list agenta, export odmítnut), uzavřený řetězec kót bez pomocné kóty = ⚠ drawing.dim-chain-closed s návrhem, součet dílčích ≠ celková = ✗ drawing.dim-chain-conflict; „ne“ závorku odebere") },
  { cmd: "výkres smazat <id> (duplicitní kóta)", en: "drawing delete a3", de: "zeichnung löschen a3", desc: tr("týž rozměr okótovaný dvakrát i v jiném pohledu nebo druhem kóty (52 přes obrys a Ø52, 165 × 165 a Ø165, popis díry Ø16 a R8) = ⚠ drawing.dim-duplicate (ISO 129-1, vlna 24 kolo 6) – nadbytečnou kótu smažte nebo ji dejte do závorky (výkres upravit aN pomocná=ano); dokótovat duplicitu nevytvoří") },
  { cmd: "výkres vygenerované · výkres vygenerované skrýt|zobrazit dim:<pohled>:t|l pos:<číslo> · výkres vygenerované posun <klíč> dx dy · výkres vygenerované obnovit [<klíč>]", en: "drawing generated / drawing generated hide dim:front:t pos:3 / drawing generated move pos:1 5 -3 / drawing generated restore", de: "zeichnung generiert / zeichnung generiert ausblenden dim:front:t pos:3 / zeichnung generiert verschieben pos:1 5 -3 / zeichnung generiert wiederherstellen", desc: tr("vygenerované kóty celkových rozměrů (dim:<pohled>:t nahoře, :l vlevo) a pozice sestavy (pos:<číslo>) – skrýt, zobrazit, posunout (mm listu, y nahoru; kóta jen kolmo k sobě), obnovit; totéž jako výběr a Delete / tažení ve výkresu (volba listu genEdit)") },
  { cmd: "výkres pozice · výkres pozice pohled horní 1-12,15 · výkres pozice pohled auto [1-12] · výkres pozice zamknout|odemknout 7 8 · výkres vygenerované zamknout pos:7 [x y odshora] · výkres kusovník nad|sloupce|auto|list|podsestavy|díly", en: "drawing positions / drawing positions view top 1-12,15 / drawing positions lock 7 / drawing generated lock pos:7 / drawing bom columns|sheet|subassemblies|parts", de: "zeichnung positionen / zeichnung positionen ansicht oben 1-12,15 / zeichnung positionen sperren 7 / zeichnung generiert sperren pos:7 / zeichnung stückliste spalten|blatt|baugruppen|teile", desc: tr("pozice (balónky) výkresu sestavy po pohledech (ručně, jinak automaticky – co se k hlavnímu pohledu nevejde, přejde k dalšímu), zámek pozice na místě (přežije přepočet), kusovník nad razítkem / ve sloupcích / na samostatném listu; výpis = pozice po pohledech, překryvy a křížení odkazů (kontrola celého listu, ⚠ drawing.overlap)") },
  { cmd: "výkres hlavička · výkres hlavička uložit \"Firma\" [výchozí] [šablona=… logo=\"logo.svg\" firma=\"…\" …] · výkres hlavička použít \"Firma\" · výkres hlavička smazat \"Firma\" · výkres razítko šablona=\"Firma\"", en: "drawing title-template / drawing title-template save \"Firma\" default / drawing title-template use \"Firma\"", de: "zeichnung kopfvorlage / zeichnung kopfvorlage speichern \"Firma\" standard / zeichnung kopfvorlage verwenden \"Firma\"", desc: tr("pojmenovaná šablona hlavičky (druh razítka, logo PNG nebo SVG jako vektor, firma, kreslil / kontroloval / schválil, nepředepsané tolerance) – v Nastavení i v dokumentu (jde do .mcad, sdílení a skriptu); výchozí šablonu převezmou nové listy; logo názvem souboru i z CLI --files") },
  { cmd: "výkres hlavička žádná", en: "drawing title-template none", de: "zeichnung kopfvorlage keine", desc: tr("list bez šablony hlavičky – pole, logo a druh razítka, které šablona listu nastavila, jako u nového listu bez šablony; skript ho píše u prvního listu výkresu (přehrání nezdědí výchozí šablonu Nastavení čtenáře)") },
  { cmd: "výkres vzhled-razítka · výkres vzhled-razítka začít iso7200|kompaktní|nástrojářská|prázdné [šířka=170 výška=52 sloupců=5 řádků=5] · výkres vzhled-razítka políčko B2 údaj=číslo|text=\"…\"|vlastní=\"…\"|obrázek=\"logo.svg\" [popisek= písmo= tučně= zarovnání= druh= barva= výplň= rámeček= vlevo= nahoře= vpravo= dole=] · výkres vzhled-razítka sloučit A1:B2 · výkres vzhled-razítka rozdělit A1 · výkres vzhled-razítka sloupec B 25 · výkres vzhled-razítka řádek přidat 2 8 · výkres vzhled-razítka všechny listy · výkres vzhled-razítka vývoz · výkres vzhled-razítka dovoz \"firma.razitko.json\" · výkres vzhled-razítka zrušit", en: "drawing title-layout / drawing title-layout start blank width=170 height=52 columns=5 rows=5 / drawing title-layout cell B2 data=number size=5 bold=yes / drawing title-layout merge A1:B2 / drawing title-layout export", de: "zeichnung schriftfeld-layout / zeichnung schriftfeld-layout start leer breite=170 höhe=52 spalten=5 zeilen=5 / zeichnung schriftfeld-layout feld B2 angabe=nummer schrift=5 fett=ja / zeichnung schriftfeld-layout verbinden A1:B2 / zeichnung schriftfeld-layout export", desc: tr("vlastní razítko firmy: políčka v mm, rámečky, texty, písma, barvy, obrázky a vlastní údaje; uloží se jako šablona (výkres hlavička uložit \"Firma\" výchozí), do souboru, a platí i pro 2D výkresy a legendu bez výkresu") },
  { cmd: "výkres styl kót [písmo 5 šipka plná|otevřená|čárka|tečka velikost 4 mezera 1 přesah 2 čára 0,35 místa 2 nuly ano oddělovač tečka] [všechny listy] · výkres styl kót uložit \"Firma\" [výchozí] · výkres styl kót použít \"Firma\" · výkres styl kót norma · výkres styl kót export · výkres styl kót import \"firma.kotstyl.json\"", en: "drawing dimension style text 5 arrow slash decimals 2 / drawing dimension style save \"Company\" default / drawing dimension style export", de: "zeichnung maßstil schrift 5 pfeil strich stellen 2 / zeichnung maßstil speichern \"Firma\" standard / zeichnung maßstil export", desc: tr("vzhled kót listu a firemní styl: uložit, výchozí pro nové listy, soubor pro kolegy") },
  { cmd: "výkres detail <pohled> v x y poloměr r [měřítko 2:1] [umístit x y [odshora]] · výkres detail A měřítko 4:1 · výkres detail smazat A · výkres model \"<komponenta|záložka>\" [pohled horní] [měřítko 1:2] · výkres model smazat \"…\"", en: "drawing detail front at 45 10 radius 5 scale 2:1 place 330 200 / drawing detail front at 45 10 radius 5 place 330 97 from-top / drawing detail A scale 4:1 / drawing detail delete A / drawing model \"Shaft\" view top scale 1:2 / drawing model delete \"Shaft\"", de: "zeichnung einzelheit vorne bei 45 10 radius 5 maßstab 2:1 platzieren 330 200 / zeichnung einzelheit vorne bei 45 10 radius 5 platzieren 330 97 von-oben / zeichnung einzelheit A maßstab 4:1 / zeichnung einzelheit löschen A / zeichnung modell \"Welle\" ansicht oben maßstab 1:2 / zeichnung modell löschen \"Welle\"", desc: tr("detailní pohled (střed v mm modelu, umístění středu v mm listu) a další modely na listu (komponenta sestavy nebo otevřená záložka)") },
  { cmd: "výkres pohled pomocný <rodič> hrana x1 y1 x2 y2 [podél] [otočit] [umístit x y [odshora]] · výkres pohled pomocný [<rodič>] plocha F7 | směr dx dy dz · výkres pohled pomocný smazat B", en: "drawing view auxiliary front edge 40 50 100 15.36 place 330 120 from-top / drawing view auxiliary front edge 40 50 100 15.36 / drawing view auxiliary face F7 / drawing view auxiliary direction 0.5 0 0.87 / drawing view auxiliary delete B", de: "zeichnung ansicht hilfsansicht vorne kante 40 50 100 15,36 platzieren 330 120 von-oben / zeichnung ansicht hilfsansicht vorne kante 40 50 100 15,36 / zeichnung ansicht hilfsansicht fläche F7 / zeichnung ansicht hilfsansicht richtung 0,5 0 0,87 / zeichnung ansicht hilfsansicht löschen B", desc: tr("pomocný pohled (POHLED B, metoda šipky): kolmo na šikmou plochu viděnou jako hrana v rodičovském pohledu (skutečný tvar), podél hrany, podle rovinné plochy F… nebo směru; zarovnaně s rodičem, šipka s písmenem") },
  { cmd: "výkres pohled <pohled> [měřítko 1:5|auto] [posun dx dy] [výřez x1 y1 x2 y2|ne] · výkres pohled řez|B otočit · výkres pohled promítnout <pohled> vpravo|vlevo|nahoru|dolů", en: "drawing view front scale 1:5 / drawing view front crop 0 0 40 30 / drawing view project front right", de: "zeichnung ansicht vorne massstab 1:5 / zeichnung ansicht vorne ausschnitt 0 0 40 30 / zeichnung ansicht projizieren vorne rechts", desc: tr("vlastní měřítko, posun a částečný pohled (výřez), pohled na řez z druhé strany a promítnutí dalšího pohledu podle metody listu – totéž co okno po kliknutí na pohled") },
  { cmd: "výkres pohled iso [směr přední-levý-horní|dx dy dz] [otočit 90] [styl hrany|skryté|stínovaný] [měřítko 1:2]", en: "drawing view iso direction front-left-top rotate 90 style shaded scale 1:2", de: "zeichnung ansicht iso richtung vorne-links-oben drehen 90 stil schattiert massstab 1:2", desc: tr("ISO pohled: odkud se díváme, otočení na listu, vzhled (jen hrany, i skryté, stínovaný) a vlastní měřítko") },
  { cmd: "výkres detail <pohled> v x y okno š v [měřítko 2:1]", en: "drawing detail front at 45 10 window 30 20 scale 2:1", de: "zeichnung detail vorne bei 45 10 fenster 30 20 massstab 2:1", desc: tr("detail obdélníkovou oblastí (okno š × v v mm modelu)") },
  { cmd: "výkres značka svar koutový a5 [délka 50] [počet 3 rozteč 100] [kolem] [montážní] [metoda 135] pohled <p> v x y · výkres značka hrana -0.3 pohled <p> v x y", en: "drawing symbol weld fillet a5 all-around view front at 40 0 / drawing symbol edge -0.3 view front at 40 0", de: "zeichnung symbol schweißnaht kehlnaht a5 umlaufend ansicht vorne bei 40 0 / zeichnung symbol kante -0.3 ansicht vorne bei 40 0", desc: tr("značka svaru ISO 2553 a stav hrany ISO 13715 (− úběr, + otřep, ± ostrá)") },
  { cmd: "výkres upravit <id> druh=teoretická|kontrolní|pomocná|ne místa=2|auto předpona=\"4× \" · výkres upravit <id> úběr=ano|ne směr== způsob=\"broušeno\" dokola=ano", en: "drawing edit a3 kind=basic places=2 / drawing edit a4 removal=yes process=\"ground\"", de: "zeichnung bearbeiten a3 art=theoretisch stellen=2 / zeichnung bearbeiten a4 abtrag=ja verfahren=\"geschliffen\"", desc: tr("druh kóty (teoretická v rámečku, kontrolní v oválu, pomocná v závorce), počet desetinných míst, předpona a údaje značky drsnosti") },
  { cmd: "výkres značka svar pájený|šikmý [metoda 912] [pájka \"Ag 156\"] [kolem] pohled <p> v x y", en: "drawing symbol weld brazed process 912 filler \"Ag 156\" view front at 40 0", de: "zeichnung symbol schweißnaht gelötet verfahren 912 lot \"Ag 156\" ansicht vorne bei 40 0", desc: tr("pájený (lepený) spoj podle ISO 2553: plošný nebo šikmý, metoda ISO 4063 (912 plamenem, 916 indukčně, 921 v peci, 942 naměkko) a pájka ve vidličce; velikost není povinná") },
  { cmd: "výkres rozmístění vyvážené|nahoře", en: "drawing placement balanced / drawing placement top", de: "zeichnung anordnung ausgewogen / zeichnung anordnung oben", desc: tr("pohledy vyváženě po ploše listu (nové listy samy), nebo namačkané vlevo nahoře jako dřív; měřítko se nemění") },
  { cmd: "výkres upravit <id> posun-textu=12|auto", en: "drawing edit a3 text-shift=12", de: "zeichnung bearbeiten a3 textversatz=12", desc: tr("hodnota délkové kóty podél kótovací čáry [mm listu, kladně vpravo nebo nahoru]; auto = nejbližší místo mimo osu, obrys a cizí text") },
  { cmd: "výkres uspořádat", en: "drawing arrange", de: "zeichnung anordnen", desc: tr("pohledy, kóty a značky, které na listu leží přes sebe, postaví na volná místa (i ručně umístěné); co se nevejde, řekne s radou na větší formát nebo menší měřítko") },
  { cmd: "výkres změny [hotovo] · výkres ukázat <id> · výkres najít \"<prvek>\"", en: "drawing changes / drawing changes done / drawing show a3 / drawing find \"Hole 1\"", de: "zeichnung modelländerungen / zeichnung modelländerungen fertig / zeichnung zeigen a3 / zeichnung finden \"Bohrung 1\"", desc: tr("vazba listu na model: co se na listu po přepočtu liší (jiná hodnota kóty, přidaná nebo zaniklá kóta), místo kóty v modelu a řídicí parametr, kóty daného prvku") },
  { cmd: "výkres řez zalomený|natočený <rodič> body x1 y1 x2 y2 … [otočit] [umístit x y [odshora]] · výkres řez smazat B · výkres řez částečný <pohled> body … hloubka 12 [křivka] · výkres řez částečný smazat [N|vše]", en: "drawing section stepped top points -70 10 -20 10 -20 -10 70 -10 / drawing section aligned top points 60 0 0 0 -30 52 / drawing section partial front points -25 5 25 5 25 45 -25 45 depth 30 spline", de: "zeichnung schnitt abgesetzt oben punkte -70 10 -20 10 -20 -10 70 -10 / zeichnung schnitt gedreht oben punkte 60 0 0 0 -30 52 / zeichnung schnitt teilschnitt vorne punkte -25 5 25 5 25 45 -25 45 tiefe 30 kurve", desc: tr("řez lomenou čarou (ŘEZ B–B): zalomený (rovnoběžné úseky se skoky), natočený (rameno otočené do roviny); částečný řez oblastí pohledu do hloubky se šrafováním a hranicí od ruky") },
  { cmd: "výkres řez vynesený|sklopený <pohled> x 50 | y 20 | body x1 y1 x2 y2 [umístit x y] · výkres řez smazat S1", en: "drawing section removed front x 50 / drawing section revolved front x 50 / drawing section delete S1", de: "zeichnung schnitt herausgezogen vorne x 50 / zeichnung schnitt umgeklappt vorne x 50 / zeichnung schnitt löschen S1", desc: tr("průřez v jednom místě (jen řezná plocha, ISO 128-3): vynesený vedle pohledu, sklopený přímo v pohledu tenkou čarou") },
  { cmd: "výkres pohled <pohled|vše> skryté ano|ne|auto tečné tence|ne|plně", en: "drawing view front hidden yes / drawing view all tangent thin", de: "zeichnung ansicht vorne verdeckt ja / zeichnung ansicht alle tangential dünn", desc: tr("skryté hrany (čárkovaně) a tečné hrany zaoblení zvlášť pro každý pohled") },
  { cmd: "výkres kóta oblouk pohled <p> střed x y [r R] [úhel 45] [odsazení 8] · výkres kóta poloměr zalomený pohled <p> střed x y r R · výkres upravit <id> zalomení=ano|ne", en: "drawing dimension arc view front center 80 -110 offset 8 / drawing dimension radius jogged view front center 80 -110 r 170 / drawing edit a4 jog=yes", de: "zeichnung maß bogen ansicht vorne mitte 80 -110 abstand 8 / zeichnung maß radius geknickt ansicht vorne mitte 80 -110 r 170 / zeichnung bearbeiten a4 knick=ja", desc: tr("délka oblouku se značkou oblouku a poloměr se zalomenou čárou, když je střed daleko mimo list (ISO 129-1)") },
  { cmd: "výkres pohled iso rozložit [100] [osa X|Y|Z|auto] · výkres pohled iso složit", en: "drawing view iso explode 100 axis Z / drawing view iso collapse", de: "zeichnung ansicht iso explodieren 100 achse Z / zeichnung ansicht iso zusammensetzen", desc: tr("rozložený pohled sestavy na listu: díly odsunuté po ose montáže s osami a pozicemi; ostatní pohledy zůstanou složené") },
  { cmd: "výkres kóty zarovnat a1 a2 a3 · výkres kóty rozestoupit a1 a2 a3 [po 7]", en: "drawing dimensions align a1 a2 a3 / drawing dimensions space a1 a2 a3 by 7", de: "zeichnung maße ausrichten a1 a2 a3 / zeichnung maße verteilen a1 a2 a3 um 7", desc: tr("vybrané délkové kóty jedné strany do jedné řady, nebo do řad nad sebou po stejném rozestupu (menší blíž k dílu)") },
  { cmd: "výkres obláček pohled <p> x1 y1 x2 y2 [revize B] · výkres obláček x1 y1 x2 y2 · výkres obláček na a3", en: "drawing cloud view front 100 5 140 35 revision B / drawing cloud on a3", de: "zeichnung revisionswolke ansicht vorne 100 5 140 35 revision B / zeichnung revisionswolke auf a3", desc: tr("revizní obláček kolem změněného místa s trojúhelníkem revize; bez písmene poslední revize listu") },
  { cmd: "výkres pohled <řez|detail> šrafy úhel 30 rozteč 4 | šrafy auto", en: "drawing view section hatch angle 30 spacing 4 / drawing view section hatch auto", de: "zeichnung ansicht schnitt schraffur winkel 30 abstand 4 / zeichnung ansicht schnitt schraffur auto", desc: tr("úhel a rozteč šrafování zvlášť pro řez, průřez nebo detail (rozteč 0,7–20 mm na listu)") },
  { cmd: "výkres značka tolerance poloha Ø0,2 A B na Ø10 · výkres upravit <id> řádky=\"Ø0,05 A\"", en: "drawing symbol gdt position Ø0.2 A B on Ø10 / drawing edit a5 rows=\"Ø0.05 A\"", de: "zeichnung symbol toleranz position Ø0,2 A B auf Ø10 / zeichnung bearbeiten a5 zeilen=\"Ø0,05 A\"", desc: tr("složený rámeček geometrické tolerance až tří řádků: řádek bez charakteristiky má společnou značku, řádek s charakteristikou je rámeček pod sebou; víc řádků najednou oddělte lomítkem: Ø0,2 A B / Ø0,05 A") },
  { cmd: "výkres přerušení <pohled> x|y od a do b [mezera 8] [vlnovka|cikcak] · výkres přerušení smazat [N|vše]", en: "drawing break front x from 50 to 250 gap 8 wave / drawing break delete all", de: "zeichnung unterbrechung vorne x von 50 bis 250 lücke 8 welle / zeichnung unterbrechung löschen alle", desc: tr("přerušený pohled: dlouhý díl se zkrátí (i v pohledech ve stejné promítací čáře), kóty přes přerušení drží skutečnou délku") },
  { cmd: "výkres qr [odkaz \"https://…\"] · výkres qr smazat", en: "drawing qr [link \"https://…\"] / drawing qr delete", de: "zeichnung qr [link \"https://…\"] / zeichnung qr löschen", desc: tr("nativní QR kód odkazu na aktivním listu (vlastní kodér, úroveň M, vektorově – jde do PDF, SVG i tisku): bez adresy poslední odkaz běhu (krátký „sdílet výkres úložiště“ nebo PDF „výkres export pdf odkaz“); místo vlevo od razítka mimo pohledy a tabulky, popisek „QR · K POTVRZENÍ“, má-li list kóty „?“; dlouhý odkaz s dokumentem v adrese se nevejde = ✗ s radou") },
  { cmd: "výkres qr vpravo dole · výkres qr odkaz \"https://…\" vlevo nahoře · výkres qr automaticky", en: "drawing qr bottom right / drawing qr top left", de: "zeichnung qr rechts unten / zeichnung qr links oben", desc: tr("QR do zvoleného rohu listu (vpravo dole = nad razítkem a tabulkami u pravého okraje, vlevo dole, vpravo nahoře, vlevo nahoře; „v pravém dolním rohu“ i „roh“ jde také); obsazený roh = ✗ s radou a QR zůstane, kde byl; „automaticky“ = zpět vlevo od razítka; bez odkazu jen přesune stávající QR") },
  { cmd: "výkres uložení <kóta> H7 [zobrazení odchylky|mezní|značka] · výkres uložení tabulka ano|ne · výkres uložení zobrazení … · výkres uložení dotaz 40 H7/g6", en: "drawing fit Ø40 H7 / drawing fit table yes / drawing fit show limits / drawing fit query 40 H7/g6", de: "zeichnung passung Ø40 H7 / zeichnung passung tabelle ja / zeichnung passung anzeige grenzmaße / zeichnung passung abfrage 40 H7/g6", desc: tr("tolerance uložení ISO 286 (díry A…ZC, hřídele a…zc, IT1…IT18 do 500 mm): úchylky „(+0,025/0)“ nebo mezní rozměry u kóty, Tabulka uložení na listu, dotaz na vůli / přesah") },
  { cmd: "výkres revize značka <znak> na <kóta>[, <kóta>…] · výkres revize značka smazat na <kóta> · výkres revize <znak> značky ano|ne · výkres zóny ano|ne", en: "drawing revision mark B on Ø40 / drawing revision mark delete on Ø40 / drawing revision B marks no / drawing zones yes", de: "zeichnung änderung zeichen B auf Ø40 / zeichnung änderung zeichen löschen auf Ø40 / zeichnung änderung B dreiecke nein / zeichnung zonen ja", desc: tr("trojúhelník revize u změněné kóty (volitelně pro každou revizi), zóny listu ISO 5457 a sloupec Zóna v tabulce revizí") },
  { cmd: "výkres nový [\"název\"] · výkres výkresy [N|přejmenovat|smazat] · výkres export pdf|dxf|dwg|svg|csv|png [vše|list N]", en: "drawing new / drawing drawings 2 / drawing export pdf all", de: "zeichnung neu / zeichnung zeichnungen 2 / zeichnung export pdf alle", desc: tr("další výkres téhož dílu s vlastními listy (Výkres 2…), přepnutí a správa výkresů; export do souboru – vše = všechny listy aktivního výkresu (PDF vícestránkové, jinak ZIP), také window.mcad.exportDrawing(\"pdf\", { sheet: \"all\" })") },
  { cmd: "výkres zavřít", en: "drawing close", de: "zeichnung schließen", desc: tr("zavře výkresové prostředí jako tlačítko „Zavřít výkres“ – zpět v modelu, výkres zůstává v dokumentu (v CLI jen ℹ)") },
  { cmd: "výkres auto [A4|A3|A2] [lomený řez] · výkres hodnocení · výkres drsnost potvrdit", en: "drawing auto [A3] [stepped section] / drawing score / drawing roughness confirm", de: "zeichnung auto [A3] [abgesetzt schnitt] / zeichnung bewertung / zeichnung rauheit bestätigen", desc: tr("celý strojařský list jedním příkazem (formát, měřítko, pohledy, řez, detaily, 3D náhled, kóty, drsnost jako návrh); „lomený řez“ vede řez přes všechny druhy děr; hodnocení = skóre 0–100 ze zpětně čteného PDF s příkazem opravy u každé ztráty") },
  { cmd: "výkres připojit díly · výkres náhled kontrolní [\"název\"]", en: "drawing attach parts / drawing preview check", de: "zeichnung anhängen teile / zeichnung vorschau prüfung", desc: tr("u sestavy: připojí ke kopiím dílů (i v podsestavách) platné výkresy ze záložek, jen když geometrie dílu souhlasí – ostatní vypíše s příkazem opravy (výkres auto sestavy to dělá sám); kontrolní náhled = PDF „jen pro kontrolu“ u sestavy i u dílu: na konci seznam dílů bez platného výkresu, u dílu všechno, co výkresu chybí; výrobní export neúplného výkresu zůstává zakázaný") },
  { cmd: "výkres náhled auto|1:2 v 250 20 · výkres skupina 10 0 · výkres řez XZ odsazení -30 místo předního", en: "drawing preview auto|1:2 at 250 20 / drawing group 10 0 / drawing section XZ offset -30 instead of front", de: "zeichnung vorschau auto|1:2 bei 250 20 / zeichnung gruppe 10 0 / zeichnung schnitt XZ versatz -30 statt vorne", desc: tr("menší 3D náhled s vlastním měřítkem, posun všech pohledů (mm listu, y dolů) a řez kreslený na místě pohledu") },
  { cmd: "výkres stav [list N|vše]", en: "drawing status sheet 2 / drawing status all", de: "zeichnung status blatt 2 / zeichnung status alle", desc: tr("stav vybraného nebo všech listů: přehled listů, souřadnice pohledů pro značky a kóty, id kót a značek (a1…), razítko a revize; také window.mcad.drawingStatus({ sheet }) a export bez dialogu window.mcad.exportDrawing(\"pdf\"|\"dxf\"|\"dwg\"|\"svg\"|\"csv\"|\"png\")") },
  { cmd: "výkres razítko šablona=iso7200|kompaktní|nástrojářská logo=\"firma.png\" firma=\"…\" zákazník=\"…\" projekt=\"…\" kontroloval=\"…\" schválil=\"…\" polotovar=\"…\" počet=4 tepelné=\"…\" tvrdost=\"58–60 HRC\" povrch=\"…\" drsnost=\"Ra 3,2\" úhly=\"…\" sražení=\"…\" · výkres nepředepsané ISO 2768-mK|desetinná [±0,1 ±0,1 ±0,01 ±0,005]|ne", en: "drawing titleblock template=toolmaker logo=\"logo.png\" company=\"…\" customer=\"…\" project=\"…\" checked=\"…\" approved=\"…\" stock=\"…\" quantity=4 heat=\"…\" hardness=\"58-60 HRC\" surface=\"…\" roughness=\"Ra 3.2\" angles=\"…\" chamfers=\"…\" / drawing general ISO 2768-fH / drawing general decimals", de: "zeichnung schriftfeld vorlage=werkzeugbau logo=\"logo.png\" firma=\"…\" kunde=\"…\" projekt=\"…\" geprüft=\"…\" genehmigt=\"…\" rohteil=\"…\" menge=4 wärmebehandlung=\"…\" härte=\"58–60 HRC\" oberflächenbehandlung=\"…\" rauheit=\"Ra 3,2\" winkel=\"…\" fasen=\"…\" / zeichnung allgemein ISO 2768-mK / zeichnung allgemein dezimal", desc: tr("šablona razítka (ISO 7200, kompaktní, nástrojářská se všemi poli), logo z připojeného souboru (konzole → Připojit soubor…) nebo data URL, další pole a nepředepsané tolerance ISO 2768 nebo tabulkou podle desetinných míst; dlouhé texty se zmenší / zalomí, nic se nezkracuje; export dílu bez nepředepsaných tolerancí = ⚠") },
  { cmd: "měřit F3|E5|V2 [F7|E9|V8|x y z] · měřit těleso · měřit díry · měřit válce · měřit plocha|hrany <pravidlo> · měřit pomocné", en: "measure", de: "messen", desc: tr("měření pro kontrolu modelu: údaje o ploše / hraně / vrcholu (čísla jako popisky pro výběr), vzdálenost, úhel a rovnoběžnost dvou entit, rozteč os děr, těleso (obálka, objem, hmotnost, těžiště), seznam děr (Ø, hloubka, osa, střed, po průměrech) a vnějších válců; v sestavě Komponenta:F3; také window.mcad.measure()") },
  { cmd: "smazat poslední · stav · zobraz iso|přední|horní…", en: "delete last, status, view", de: "löschen letzte, status, ansicht", desc: tr("správa") },
  // ── úpravy existujícího modelu (agent-edit.ts) ──
  { cmd: "upravit <prvek> klíč=hodnota … · upravit <prvek> {JSON} · upravit <prvek> klíč==výraz", en: "edit, modify", de: "bearbeiten, ändern", desc: tr("změní parametry existujícího prvku na místě (prvek = název v uvozovkách, id, $last nebo @3 = 3. prvek historie); klíče jako u příkazu prvek, u rozšíření i popisek; plochy / hrany čísly, E7 / F3 nebo pravidlem nad tělesem před prvkem; „==výraz“ naváže parametr na proměnné, číslo vazbu zruší; bez klíčů vypíše parametry") },
  { cmd: "potlačit <prvek> [<prvek> …] · zapnout <prvek> […]", en: "suppress, unsuppress", de: "unterdrücken, aktivieren", desc: tr("potlačí / zapne prvky historie (potlačený prvek se nestaví)") },
  { cmd: "smazat <prvek> [<prvek> …]", en: "delete, remove", de: "löschen, entfernen", desc: tr("smaže konkrétní prvky; protokol vypíše prvky, které na ně odkazovaly (po výpočtu jejich ✗); „smazat“ bez prvku = poslední prvek") },
  { cmd: "přejmenovat <prvek> na <nový název>", en: "rename … to …", de: "umbenennen … zu|in …", desc: tr("přejmenuje prvek historie") },
  { cmd: "přesunout <prvek> před|za <prvek> · přesunout <prvek> nahoru|dolů [N] · přesunout <prvek> na začátek|konec", en: "move … before|after … / move … up|down [N]", de: "verschieben … vor|nach … / verschieben … hoch|runter [N]", desc: tr("změní pořadí v historii; skica (použitý prvek) musí zůstat před prvky, které ji používají – jinak ✗ s důvodem") },
  { cmd: "strom · strom vrátit za|před <prvek> · strom vrátit na začátek · strom na konec", en: "tree, tree rollback after|before …, tree rollback start, tree end", de: "baum, baum zurück nach|vor …, baum zurück an den anfang, baum ans ende", desc: tr("posuvník stromu (vzor ZW3D): model se staví jen po posuvník, prvky pod ním jsou vrácené (nesmazané, nepotlačené); nový prvek se vloží na místo posuvníku; strom na konec dopočítá zbytek – export s vráceným posuvníkem ⚠ out.rolled-back, předat BLOKOVÁNO") },
  { cmd: "duplikovat <prvek> [jako \"Název\"]", en: "duplicate … as …", de: "duplizieren … als …", desc: tr("kopie prvku hned za originálem") },
  { cmd: "zpět [N] · znovu [N]", en: "undo [N], redo [N]", de: "rückgängig [N], wiederherstellen [N]", desc: tr("kroky historie dokumentu jako Ctrl+Z / Ctrl+Y (jeden běh příkazů = jeden krok); také window.mcad.undo(n) / redo(n) / history()") },
  { cmd: "proměnná <název> = <výraz> [poznámka \"…\"] · proměnná smazat <název> · proměnná přejmenovat <starý> <nový> · proměnná odvázat \"<prvek>\" <parametr> · proměnné", en: "variable, var, variables", de: "variable, variablen", desc: tr("proměnné dílu (rovnice): přidat / změnit výraz, smazat, výpis s hodnotami a chybami; parametr na ni navážete: upravit \"Vysunutí 1\" distance==h*2") },
  { cmd: "konfigurace \"<název>\" [proměnná=hodnota …] [potlačit <prvek>;<prvek>] · konfigurace aktivní \"<název>\"|žádná · konfigurace smazat \"<název>\" · konfigurace", en: "config, config active, config delete", de: "konfiguration, konfiguration aktiv, konfiguration löschen", desc: tr("stavy dílu (varianty): hodnoty proměnných a potlačené prvky; založí / přepíše, aktivuje, smaže, vypíše") },
  { cmd: "skica \"<název skici>\"[: entity…]", en: "sketch \"<name>\"", de: "skizze \"<name>\"", desc: tr("znovu otevře existující skicu jako cíl dalších řádků (entity, vazby, kóty, entita, smazat e3, kóta k1)") },
  { cmd: "skica stav", en: "sketch status", de: "skizze status", desc: tr("výpis stavu dílu se skicami (entity, vazby, stupně volnosti, profil) – skicu nezakládá; jiné neznámé slovo za „skica“ = chyba zápisu") },
  { cmd: "entita e3 klíč=hodnota … · smazat e3 [v1 k2 …] · kóta k1 65 | referenční | řídicí", en: "entity, delete e3, dim k1", de: "objekt, löschen e3, bemaßung k1", desc: tr("úprava skici: souřadnice / rozměry / pomocná entity (cx, cy, r, průměr, a=x;y, b=…, w, h, úhel, pomocná=ano), smazání entit (i s jejich vazbami a kótami), vazeb v1… a kót k1… (čísla vypíše stav), hodnota kóty a řídicí ↔ referenční; po řádku se skica vyřeší") },
  { cmd: "odsadit e1 [e2 …] <vzdálenost> [ven|dovnitř|vlevo|vpravo] [řetězec] · promítnout hrany E3;E7|vše|rovina [pomocné]", en: "offset … out|in chain, project edges … construction", de: "versetzen … außen|innen kette, projizieren kanten … hilfs", desc: tr("odsazení entity nebo navazujícího řetězce úseček a oblouků; průmět hran modelu (tělesa před skicou) do roviny skici – E čísla jako popisky pro výběr") },
  { cmd: "oříznout e2 [u x y] · prodloužit e1.b · rozdělit e1 v x y · zaoblit roh e1 e2 5 · srazit roh e1 e2 5 · rozložit e1", en: "trim e2 at x y, extend e1.b, split e1 at x y, fillet corner e1 e2 5, chamfer corner e1 e2 5, explode e1", de: "stutzen e2 bei x y, dehnen e1.b, teilen e1 bei x y, abrunden ecke e1 e2 5, fase ecke e1 e2 5, ursprung e1", desc: tr("ruční nástroje skicáře textem (názvy jako 2D CAD): oříznutí úseku mezi průsečíky, prodloužení konce k nejbližší entitě, rozdělení v bodě, zaoblení / sražení rohu dvou úseček s vazbami, rozložení obdélníku / drážky / lomené čáry") },
  { cmd: "přesunout e1 o 5 -2 · kopírovat e1 o 10 0 počet 3 · otočit e1 o 90 kolem 0 0 · měřítko e1 2 kolem 0 0 · zrcadlit e1 osa e2 · pole e1 3 krok 10 0 · pole e1 kruhové 6 kolem 0 0", en: "move e1 by dx dy, copy e1 by dx dy count 3, rotate e1 by 90 around 0 0, scale e1 2 around 0 0, mirror e1 axis e2, pattern e1 3 step 10 0, pattern e1 circular 6 around 0 0", de: "verschieben e1 um dx dy, kopieren e1 um dx dy anzahl 3, drehen e1 um 90 bei 0 0, skalieren e1 2 bei 0 0, spiegeln e1 achse e2, muster e1 3 schritt 10 0, muster e1 kreis 6 bei 0 0", desc: tr("přesun, kopie, otočení, měřítko, zrcadlení a pole entit skici (i z bodu do bodu: přesunout e1 z e1.b do e2.p); bez „kolem“ je střed počátek; počet pole včetně originálu") },
  { cmd: "kružnice body 0 0 20 0 10 10 · obdélník body 0 0 40 0 10 20 · oblouk středem 0 0 10 0 0 10 · oblouk tečně e1.b 30 10 · drážka oblouk 0 0 20 0 0 20 šířka 8 · body ze seznamu 0 0 10 5 20 0", en: "circle points …, rect points …, arc center …, arc tangent e1.b x y, slot arc … width 8, points from list …", de: "kreis punkte …, rechteck punkte …, bogen mittelpunkt …, bogen tangential e1.b x y, nut bogen … breite 8, punkte aus liste …", desc: tr("kreslicí nástroje skicáře: kružnice 3 nebo 2 body, obdélník 3 body (i natočený), oblouk středem, tečný oblouk z konce úsečky / oblouku, drážka obloukem, seznam souřadnic jako dialog Body ze seznamu ([čára|spline|úsečky] [volně])") },
  { cmd: "měřit skica e1 [e2] · měřit e1.a e2.b · skica import \"obrys.dxf\" [posun x y] [hladiny A;B] · skica import \"plan.png\" šířka 100 · skica dokončit · skica zavřít", en: "measure sketch e1 e2, sketch import \"file\", sketch finish, sketch close", de: "messen skizze e1 e2, skizze import \"datei\", skizze fertig, skizze schließen", desc: tr("měření ve skice (tytéž řádky jako panel Měřit), DXF do entit skici a obrázek PNG / JPEG jako podklad skici (vstupní soubor), dokončení a zavření skici (prázdná se při zavření smaže)") },
  { cmd: "uchopení [konec|střed|kvadrant|průsečík|na křivce|kolmo|tečně|počátek|vodítka|vazby|kóty|mřížka|vše] [zap|vyp] · úsečka e1.b x(e1,e3) · úsečka 10 25 kolmo(e1) · kružnice 6 v e2.střed", en: "snap …, line e1.b x(e1,e3), line 10 25 perp(e1)", de: "fang …, linie e1.b x(e1,e3), linie 10 25 lot(e1)", desc: tr("uchopení skicáře: přepínače pro kliknutí v okně (v CLI bez okna: mřížka / vazby zapíší klíč Nastavení snapGrid / autoConstraints, výpis ukáže jejich stav, ostatní ℹ); v textu se bod zadá odkazem – e1.b konec, e1.střed, e2.q1 kvadrant, x(e1,e3) průsečík, na(e3,x,y) na křivce, kolmo(e1), tečně(e5[,1]), počátek; vazby jako při kliknutí se zapnutými AV, „bez vazeb“ je vypne") },
  { cmd: "zobraz stínovaný|hrany|drátový|skryté|průhledný|přizpůsobit", en: "view shaded / view edges / view wireframe / view hidden / view xray / view fit", de: "ansicht schattiert / ansicht kanten / ansicht drahtmodell / ansicht verdeckt / ansicht röntgen / ansicht einpassen", desc: tr("styl 3D okna (trvale, jako Zobrazení ▸ styl) a přizpůsobení pohledu; snímek pro agenta: window.mcad.screenshot()") },
  { cmd: "nastavení [výpis] · nastavení <klíč> <hodnota>|výchozí · nastavení výchozí · nastavení export · nastavení import \"soubor.json\" · nastavení zkratky · nastavení zkratka <příkaz> <klávesa>|výchozí|žádná [přeřadit]", en: "settings list / settings units inch / settings reset / settings export / settings import / settings shortcut feature.fillet Ctrl+Shift+B", de: "einstellungen liste / einstellungen einheiten zoll / einstellungen zurücksetzen / einstellungen export / einstellungen import / einstellungen kürzel feature.fillet Strg+Umschalt+B", desc: tr("každá volba okna Nastavení textem (jednotky, desetinná místa, materiál nového dílu, formát, promítání, autor a tolerance nového listu, druh razítka, kvalita sítě, myš, kolečko, mřížka, mikronávody, úvodní obrazovka, dotaz při ukládání…): klíč jako u window.mcad.setSettings nebo česky (nastavení jednotky palce); výchozí = Obnovit výchozí, export / import = soubor nastavení, zkratka = vlastní klávesa příkazu (konflikt jen s „přeřadit“); neplatná hodnota = chyba s možnostmi; v CLI platí do konce procesu") },
  { cmd: "vyber F3 E2 V5 [přidat] · vyber Čep:F3|#2:F3|comp:Čep · vyber nic · vyber", en: "select F3 E2 / select F4 add / select none", de: "auswählen F3 E2 / auswählen F4 hinzufügen / auswählen nichts", desc: tr("výběr entit textem stejně jako klik do modelu (i v náhledu bez WebGL): čísla jako popisky pro výběr a měřit; přidat = Ctrl + klik; nic = Esc; bez id vypíše výběr; v sestavě se stejnými komponentami #2:F3. Výběr převezmou tlačítka Zaoblit / Sražení / Skica na pásu karet a „+ aktuální výběr“ ve formulářích – textové příkazy ne: zaoblit 3 bez hran zaoblí všechny hrany, vybrané zadejte čísly (zaoblit 3 hrany E2;E5, skica plocha F3); také window.mcad.select()") },
  { cmd: "řez X|Y|Z [poloha] [obráceně] · řez vyp", en: "section x 25 flip / section off", de: "schnitt x 25 umkehren / schnitt aus", desc: tr("řez modelem rovinou kolmou na osu v poloze (mm, bez polohy střed modelu); obráceně = druhá strana; protokol vypíše rozsah modelu v ose; v sestavě má každá komponenta s objemem čelo řezu v rovině řezu (barva komponenty a šrafy – sousední díly se liší; kolize červeně), i bez WebGL, při přehrávání studie a ve snímcích / videu; čelo se nevybírá; v drátovém zobrazení čela nejsou") },
  { cmd: "materiál PUR pěna hustota 0,06 | hustota 0,6 | hustota 600 kg/m3 | hmotnost 3,25 | hmotnost 850 g | … auto", en: "density, weight", de: "dichte, gewicht", desc: tr("vlastní hustota materiálu (g/cm³) nebo hmotnost jednoho kusu (kg) u dílu; v sestavě: sestava komponenta „X“ hustota … / hmotnost …; auto = zpět podle třídy a objemu") },
  { cmd: "barva plochy F3 [F5 …]|<pravidlo> #rrggbb|výchozí", en: "color face F3 #e03930 / color face top default", de: "farbe fläche F3 #e03930 / farbe fläche oben standard", desc: tr("barva ploch číslem (F1… jako popisky pro výběr) nebo pravidlem jako u skořepiny (horní, +X, válcové…); výchozí = barva tělesa") },
  // a2 (kolo 4): volby karty Zobrazení, filtr výběru, Smazat nad výběrem, katalog normálií, podklad skici
  { cmd: "zobraz pravoúhlá|perspektiva · zobraz pozadí motiv|modré|světlé|grafit|bílé · zobraz myš zw3d|solidworks|touchpad", en: "view orthographic / view perspective / view background white / view mouse touchpad", de: "ansicht orthogonal / ansicht perspektive / ansicht hintergrund weiß / ansicht maus einfach", desc: tr("volby karty Zobrazení jako tlačítka pásu (uloží se do Nastavení a platí i pro další dokumenty): promítání, pozadí 3D okna, ovládání myši (touchpad = levé tažení otáčí); protokol vypíše stav pohledu view=webgl|soft projection=persp|ortho; v CLI bez okna zapíše tentýž klíč jako nastavení (ortho, bg, mouse) s ℹ ui.no-view – platí do konce běhu") },
  { cmd: "zobraz odlehčit [pohyb|normálie|jen \"Podsestava\"|vyp]", en: "view lighten motion / view lighten fasteners / view lighten only \"Sub\" / view lighten off", de: "ansicht entlasten bewegung / ansicht entlasten normteile / ansicht entlasten nur \"Sub\" / ansicht entlasten aus", desc: tr("odlehčené zobrazení velké sestavy (Zobrazení ▸ Odlehčit), mění jen 3D okno: při otáčení jen největší díly, bez normálií, jen jedna komponenta nejvyšší úrovně; vyp = vše zpět; bez volby vypíše stav; model, kusovník a export zůstávají celé") },
  { cmd: "filtr [výběru] vše|prvek|plocha|hrana|bod|těleso|komponenta|podsestava · filtr skryté zap|vyp · filtr", en: "filter face / filter hidden on / filter", de: "filter fläche / filter verdeckte ein / filter", desc: tr("filtr výběru 3D okna (Nástroje ▸ Filtr) a „Okno vybírá i skryté“; bez volby vypíše stav; prvek jen v dílu, komponenta a podsestava jen v sestavě; v CLI ℹ ui.no-view") },
  { cmd: "smazat výběr", en: "delete selection", de: "löschen auswahl", desc: tr("tlačítko Smazat / klávesa Delete nad výběrem 3D okna: vyber F3 → nový prvek Odstranit plochu, vyber \"feature:Díra 1\" → smaže prvek, v sestavě odebere vybrané komponenty, těleso → celá historie dílu; prázdný výběr nebo samotná hrana = ✗ s návodem; bez aplikace ✗ host.app-only – textem přímo smazat <prvek> nebo prvek deleteFace faces=F3") },
  { cmd: "katalog hledat <text> · katalog kategorie [<skupina>] · katalog oblíbené [přidat|odebrat <rodina>] · katalog nedávné", en: "catalog search m8x30 / catalog category / catalog favorites add ISO 4762 / catalog recent", de: "katalog suchen m8x30 / katalog kategorie / katalog favoriten hinzufügen ISO 4762 / katalog zuletzt", desc: tr("katalog normálií (okno Normálie) textem: vyhledání podle názvu, normy a rozměru, kategorie s počty rodin, oblíbené rodiny (výslovně přidat / odebrat; rodina názvem, normou nebo id, nejednoznačná = ✗ se seznamem id), nedávno použité (i z normálie …); vložení dílu: normálie <označení>; v CLI platí oblíbené a nedávné jen po dobu běhu") },
  { cmd: "podklad · podklad kalibrovat x1 y1 x2 y2 délka L · podklad posun dx dy · podklad střed x y · podklad šířka W · podklad natočení A · podklad krytí P · podklad skrýt|zobrazit · podklad odebrat · podklad převést [pomocné] · podklad strana N", en: "underlay / underlay calibrate 0 0 100 0 length 120 / underlay move 10 0 / underlay remove / underlay convert", de: "unterlage / unterlage kalibrieren 0 0 100 0 länge 120 / unterlage verschieben 10 0 / unterlage entfernen / unterlage umwandeln", desc: tr("podklad skici (panel Podklad skici) textem: výpis, kalibrace měřítka dvěma body (x y v mm skici, px x y = pixel obrázku, e3.a = bod entity) a skutečnou vzdáleností, posun / střed, šířka, natočení, krytí 5–100 %, skrýt, odebrat; převod vektorových čar PDF na entity skici (e…, pomocné) a jiná strana PDF jen v aplikaci (čtečka PDF a původní soubor relace); cíl jako u úprav skici (skica bloku, otevřená ve skicáři, jinak poslední); podklad se vkládá tlačítkem Podklad ve skicáři") },
  { cmd: "akce <id|popisek>", en: "action", de: "aktion", desc: tr("akce rozšíření bez prvku v historii: akce sheet.dxf (Rozvin → DXF), sheet.svg, tabulka ohybů, kusovník řezů, tabulka svarů, tloušťka stěn, skica dxf; text okna jde do protokolu, soubory vrací window.mcad.action()") },
  { cmd: "ukázka [převodovka|svařenec|kryt|drážkovaná|přechod|čep|trubka|1–7] · program dokumentace|příručka|paleta [hledat …]|úvodní obrazovka", en: "example [tool|gearbox|weldment|cover|gearshaft|transition|bolt|tube|1–8], program docs|manual|palette|start", de: "beispiel [werkzeug|getriebe|schweißteil|haube|keilwelle|übergang|bolzen|1–7], programm dokumentation|handbuch|palette|start", desc: tr("karta Data textem: ukázkový díl jako nový dokument v nové záložce (bez názvu výpis ukázek, i v CLI); dokumentace a příručka PDF = adresa v protokolu a v aplikaci nová záložka prohlížeče; paleta příkazů (s hledaným textem) a úvodní obrazovka jen v aplikaci – v CLI ℹ ui.no-view") },
  { cmd: "výplň E3 E4 E5 [G0|G1|G2] [sešít] · přechod E3 E7 [G1|G2] [G1|G2] [napětí 1 1,5] [obrátit] · prodloužit plochu E5 10 [G1|G2]", en: "fill, blend, extend surface", de: "füllen, übergang, verlängern fläche", desc: tr("plochy třídy A: N-stranná výplň otvoru s návazností na sousední plochy, přechodová plocha mezi dvěma hranami (napětí 1 = přirozené), prodloužení plochy přes hranu (G1 tečně, G2 s křivostí)") },
  { cmd: "plocha F3 cv · plocha F3 cv [síť 4 4] 2 3 posun 0 0 1,5 · plocha F3 cv řada u 2 posun 0 0 1", en: "face F3 cv", de: "fläche F3 cv", desc: tr("řídicí body (CV) B-spline plochy: seznam, posun bodu [u v] nebo celé řady o vektor; síť = přesné zjemnění (stupeň 3)") },
  { cmd: "analýza návaznosti [E3 E5 …] [zobrazit] · analýza hřebenu [E3 …] [měřítko 50] [zobrazit]", en: "analyze continuity / analyze comb", de: "analyse stetigkeit / analyse kamm", desc: tr("návaznost ploch napříč hranami: G0 mezera (mm), G1 úhel normál (°), G2 rozdíl křivostí (1/mm) a třída G0/G1/G2; hřebeny křivosti hran; „zobrazit“ obarví hrany / ukáže hřebeny v 3D okně") },
  { cmd: "analýza skrýt", en: "analyze hide", de: "analyse ausblenden", desc: tr("jako tlačítko Skrýt barvy a hřebeny v panelu Návaznost a křivost hran: skryje obarvení hran a hřebeny křivosti, mapa ploch zůstává (vypne ji analýza vyp)") },
  { cmd: "analýza úkosů [směr +Z] [min 1] [zobrazit] · analýza tloušťky [limit 2] [zobrazit] · analýza křivosti [zobrazit] · analýza zebra · analýza vyp", en: "analyze draft / analyze thickness / analyze curvature / analyze zebra / analyze off", de: "analyse formschräge / analyse wandstärke / analyse krümmung / analyse zebra / analyse aus", desc: tr("formařské analýzy jako text: podíly úkosů a podkosy, nejtenčí stěna a místo, křivost; „zobrazit“ = barevná mapa v 3D okně (pro screenshot)") },
  { cmd: "dělicí rovina [směr +Z] · vyhazovače [Ø 6] [rozteč 60] [směr +Z] [díry|sestava] · chlazení [Ø8] [hloubka 15] [větve 4] [přesah 10] [díl|sestava] · smrštění 0,5|ABS", en: "parting plane / ejectors / cooling / shrinkage", de: "trennebene / auswerfer / kühlung / schwindung", desc: tr("formařské nástroje: návrh dělicí roviny (nastaví řez), polohy vyhazovačů (díry do dílu / sestava s vyhazovači), chladicí okruh (vrty do dílu / sestava), smrštění jako měřítko") },
  { cmd: "kolize limit 120 · kolize pokračovat 120 · kolize export \"kolize.csv\"", en: "clash limit 120 · clash continue 120 · clash export \"clashes.csv\"", de: "kollision limit 120 · kollision fortsetzen 120 · kollision export \"kollisionen.csv\"", desc: tr("velká sestava: kontrola po částech – časový limit [s] s pokrytím, dopočet zbylých dvojic, tabulka CSV; neúplná kontrola není „bez kolizí“ (⚠ clash.incomplete)") },
  { cmd: "pohyb skupina \"A\" \"B\" · pohyb skupina vše · pohyb pokračovat 120 · pohyb diagram kanály [\"A Z\" …] [rozbalit]", en: "motion group \"A\" \"B\" · motion group all · motion continue 120 · motion diagram channels [\"A Z\" …] [unwrap]", de: "bewegung gruppe \"A\" \"B\" · bewegung gruppe alle · bewegung fortsetzen 120 · bewegung kanaldiagramm kanäle [\"A Z\" …] [abwickeln]", desc: tr("pohybová studie: kolize jen ve skupině dílů, dopočet nepotvrzených úseků mezi polohami, diagram kanálů do SVG (bez jmen = výpis kanálů)") },
  { cmd: "kolize", en: "clash", de: "kollision", desc: tr("sestava: kontrola průniků komponent; výsledek zůstane v protokolu i ve stavu (řádek „Kolize:“)") },
  { cmd: "kolize seznam [skutečné|nevyhodnotitelné|závit|pod hlavou|dotyk|pracovní|závady|vše]", en: "clash list [real|undetermined|thread|underhead|touch|work|faults|all]", de: "kollision liste [echte|unbestimmt|gewinde|unterkopf|berührung|arbeit|fehler|alle]", desc: tr("výpis poslední kontroly kolizí po třídách a skupinách (opakované nálezy jednou s počtem a instancemi [S2] / #4, místo průniku a obálka) s filtrem třídy; pravidla dokumentu se uplatní hned") },
  { cmd: "kolize pravidlo pracovní \"A\" [\"B\"] [kroky 10..20 | pohyb \"ZDVIH\" 30..27] [pozn …] · kolize pravidlo závit \"A\" [\"B\"] · kolize pravidla · kolize pravidlo N smazat", en: "clash rule work \"A\" [\"B\"] [steps 10..20 | motion \"STROKE\" 30..27] · clash rule thread · clash rules · clash rule N delete", de: "kollision regel arbeit \"A\" [\"B\"] [schritte 10..20 | bewegung \"HUB\" 30..27] · kollision regel gewinde · kollision regeln · kollision regel N löschen", desc: tr("pravidla kolizí sestavy: pracovní kontakt nástroj × plech v okně operace (kroky studie / hodnota motoru vazby) = ℹ clash.work, mimo okno ⚠ skutečná kolize; závit = šroub v hladké jádrové díře bez prvku závitu je závitový záběr; díl v podsestavě cestou \"Skupina/Díl\"") },
  { cmd: "kolize tolerance 0,01", en: "clash tolerance 0.01", de: "kollision toleranz 0,01", desc: tr("tolerance dotyku [mm]: průnik tenčí než tolerance (přesah 0,0001 mm) = ℹ clash.touch, ne kolize") },
  { cmd: "zakázka začít [model|výkres|sestava|překreslení] [\"název\"] · zakázka stav · zakázka konec", en: "job start [model|drawing|assembly|redraw] [\"name\"] · job status · job end", de: "auftrag beginnen [modell|zeichnung|baugruppe|nachzeichnen] [\"name\"] · auftrag status · auftrag ende", desc: tr("zakázka agenta: vrátí ID, závazná pravidla, otisk dokumentace a text kapitol návodu povinných pro druh úlohy; zapíše se do dokumentu a vede deník příkazů; každá odpověď pak končí hlavičkou J / P") },
  { cmd: "zakázka ověřit [\"výstup\" \"deník\"] · zakázka deník [\"soubor\"]", en: "job verify [\"output\" \"journal\"] · job journal [\"file\"]", de: "auftrag prüfen [\"ausgabe\" \"protokoll\"] · auftrag protokoll [\"datei\"]", desc: tr("doklad původu: deník zakázky se přehraje v čisté relaci a porovná (geometrie, kóty listu) – štítek NATIVNÍ / S IMPORTEM / NEOVĚŘENO; s výstupem a deníkem ověří hotový STEP / PDF / DXF (jako mcad overit); deník = skript zakázky do souboru") },
  { cmd: "přísně [vyp] [kromě kód,kód]", en: "strict [off] [except code,code]", de: "streng [aus] [außer Code,Code]", desc: tr("přísný režim od tohoto řádku: chyba nebo varování rozboru = nic se neprovede, za běhu první ⚠ / ✗ zastaví (model se staví po každé operaci, list výkresu po bloku příkazů výkres); výjimky kódem nebo předponou (hole.); ℹ nezastaví nikdy") },
  { cmd: "sestava · sestava plochy \"<komponenta>\" [rovinné|válcové]", en: "assembly, assembly faces", de: "baugruppe, baugruppe flächen", desc: tr("sestava: výpis komponent (poloha, natočení, ukotvení, viditelnost, vazby); plochy komponenty pro vazby – F-číslo, druh, normála / osa a Ø, střed v souřadnicích sestavy, plocha / délka") },
  { cmd: "sestava vazba kontakt|zarovnat|vystředit|souosost|vzdálenost|úhel|rovnoběžně \"<A>\" <plocha A> \"<B>\" <plocha B> [hodnota N] [obráceně] [název \"…\"] · sestava vazba ukotvit \"<A>\"", en: "assembly mate", de: "baugruppe verknüpfung", desc: tr("trvalá vazba jako v panelu sestavy: plocha = F12 (sestava plochy) nebo pravidlo +Z|-X|horní|dolní|přední|zadní|levá|pravá|největší|nejmenší|válcová|rovinná|Ø8|R4; bez hodnoty se u Vzdálenosti / Úhlu vezme naměřená; po vazbě se sestava přepočítá a protokol napíše stav vazby a novou polohu komponenty") },
  { cmd: "sestava vazby · sestava vazba <č.|\"název\"> hodnota=N|obráceně|potlačit|zapnout|smazat", en: "assembly mates", de: "baugruppe verknüpfungen", desc: tr("výpis vazeb (číslo, druh, komponenty a plochy, hodnota, stav ok / konflikt) a úprava vazby podle čísla nebo názvu; po změně se vazby přepočítají") },
  { cmd: "sestava řetěz [vazba <N> | \"kolo 1\" \"kolo 2\"] [článků X] [napínák \"kolo\" [zvenku|zevnitř]] [držet fáze] · sestava řetěz smazat [N]", en: "assembly chain [mate <N> | \"wheel 1\" \"wheel 2\"] [links X] [tensioner \"wheel\" [outside|inside]] [keep phase], assembly chain delete [N]", de: "baugruppe kette [verknüpfung <N> | \"rad 1\" \"rad 2\"] [glieder X] [spanner \"rad\" [außen|innen]] [phase halten], baugruppe kette löschen [N]", desc: tr("řetěz nebo ozubený řemen po dráze kolem kol z tabulky ozubení (řetězové kolo, řemenice): spočítá počet článků, srovná zuby, vloží články jako díly a v pohybové studii jdou s koly; vypíše přebytek délky a o kolik napnout; bez voleb výpis; = Řetěz po dráze u vazby") },
  { cmd: "sestava smysl · sestava vazba <N|\"název\"> druh vnější|vnitřní|řetěz|řemen|jiný", en: "assembly sense, assembly mate <N|\"name\"> type external|internal|chain|belt|other", de: "baugruppe drehsinn, baugruppe verknüpfung <N|\"name\"> art außen|innen|kette|riemen|andere", desc: tr("smysl otáčení soukolí: kterým směrem se kola u vazeb Ozubení skutečně točí a jestli to odpovídá druhu (vnější proti sobě, vnitřní, řetěz a řemen souhlasně, kuželové a šnekové podle záběru); druh zároveň nastaví orientaci vazby podle skutečných os; jiný = nekontrolovat; = výběr Druh soukolí, Šipky otáčení a Opravit smysl u vazby") },
  { cmd: "sestava volnosti", en: "assembly freedom", de: "baugruppe freiheitsgrade", desc: tr("stupně volnosti sestavy podle vazeb: kolik a jakých pohybů každé komponentě zbývá (posuv / natočení po osách, spřažený pohyb), co je omezené mezí a co pohání motor; = tlačítko Volnosti u seznamu vazeb. Dokument se nemění") },
  { cmd: "sestava vazby přepočítat", en: "assembly mates resolve", de: "baugruppe verknüpfungen neuberechnen", desc: tr("= tlačítko Přepočítat vazby: polohy komponent podle vazeb se zapíší do dokumentu (po ⚠ „polohy v dokumentu vazbám neodpovídají“, např. u ručně psaného JSON); konflikt = polohy beze změny") },
  { cmd: "sestava rozložit [N %] · sestava složit", en: "assembly explode [N], assembly collapse", de: "baugruppe explodieren [N], baugruppe zusammenfügen", desc: tr("= posuvník Rozložený pohled ve 3D okně: bez čísla 120 %, rozsah 0–300 %, složit = 0 %; mění jen pohled, ne polohy v dokumentu; bez aplikace ℹ ui.no-view") },
  { cmd: "sestava vazba <č.> plocha [a|b] <plocha>", en: "assembly mate face", de: "baugruppe verknüpfung fläche", desc: tr("nová plocha strany vazby – oprava ztracené reference: po úpravě dílu v kontextu (sestava hotovo, Zpět do sestavy) se plochy vazeb ověří podle geometrie; plocha, která zmizela nebo jde na víc míst, je ✗ mate.lost a vazba je mimo řešení (komponenta stojí); plocha = F-číslo nebo pravidlo jako u nové vazby, bez strany = ztracená strana") },
  { cmd: "sestava vazba kolmo|tečně|shodně|symetricky|šířka|dráha|drážka|závěs|zámek|mez vzdálenosti|mez úhlu \"<A>\" <F|E|V> [2. plocha] \"<B>\" <F|E|V> [2. plocha] [rovina \"<C>\" F] [min N max N] [obráceně]", en: "assembly mate perpendicular, assembly mate tangent, assembly mate coincident, assembly mate symmetric, assembly mate width, assembly mate path, assembly mate slot, assembly mate hinge, assembly mate lock, assembly mate limit distance, assembly mate limit angle", de: "baugruppe verknüpfung senkrecht, baugruppe verknüpfung tangential, baugruppe verknüpfung koinzident, baugruppe verknüpfung symmetrisch, baugruppe verknüpfung breite, baugruppe verknüpfung pfad, baugruppe verknüpfung langloch, baugruppe verknüpfung scharnier, baugruppe verknüpfung sperren, baugruppe verknüpfung abstandsgrenze, baugruppe verknüpfung winkelgrenze", desc: tr("pokročilé vazby jako v panelu sestavy: entita = F12 (plocha), E5 (hrana), V3 (vrchol) nebo pravidlo (+Z, válcová Ø8, koule, kružnice Ø40); Šířka a Závěs berou dvě plochy na straně, Drážka dva konce; meze min / max") },
  { cmd: "sestava vazba ozubení|hřeben|šroub|vačka|kardan \"<A>\" [plocha] \"<B>\" [plocha] [poměr N | zuby z1 z2 | stoupání P | dráha mm/ot | modul m zuby z] [obráceně|levý|vnitřní]", en: "assembly mate gear, assembly mate rack, assembly mate screw, assembly mate cam, assembly mate universal", de: "baugruppe verknüpfung zahnrad, baugruppe verknüpfung zahnstange, baugruppe verknüpfung schraube, baugruppe verknüpfung nocken, baugruppe verknüpfung kardangelenk", desc: tr("mechanické vazby: vztah stupňů volnosti (otáčení A ↔ otáčení / posuv B); bez plochy se vezme osa z vazby Závěs / Souosost komponenty nebo největší válec, bez hodnoty poměr poloměrů / stoupání ISO / 2π·r") },
  { cmd: "pohyb motor rotační|lineární \"<komponenta>\"|vazba <N> <od>..<do> | [od <A>] zdvih <Δ> [krok S | kroky N] [čas T] [ot/min R | rychlost V] [kolize] [stopa \"<X>\" [bod x y z]] · pohyb [stav] · pohyb spustit|přehrát|zastavit|krok N|export csv|png|webm|smazat", en: "motion motor rotary, motion motor linear, motion motor … stroke, motion status, motion run, motion play, motion stop, motion step, motion export", de: "bewegung antrieb dreh, bewegung antrieb linear, bewegung antrieb … hub, bewegung status, bewegung starten, bewegung abspielen, bewegung stop, bewegung schritt, bewegung export", desc: tr("pohybová studie sestavy: motor na vazbě Závěs / Souosost / Šroub (°) nebo Vzdálenost / Drážka / Dráha (mm), řešič spočítá polohy všech komponent v každém kroku (mechanické vazby, meze), volitelně kolize a stopa bodu; tabulka poloh CSV, přehrání v 3D okně; window.mcad.motion()") },
  { cmd: "pohyb motor … <od>..<do> rychlost V | ot/min R · pohyb motor … [od <A>] zdvih <Δ> [rychlost V] · pohyb motor … [od <A>] rychlost ±V", en: "motion motor … <from>..<to> speed V | rpm R, motion motor … [from <A>] stroke <Δ>, motion motor … [from <A>] speed ±V", de: "bewegung antrieb … <von>..<bis> geschwindigkeit V | u/min R, bewegung antrieb … [von <A>] hub <Δ>, bewegung antrieb … [von <A>] geschwindigkeit ±V", desc: tr("motor pohybové studie – význam zadání: u vazby Vzdálenost (a Drážky s polohou) jsou hodnoty hodnotou vazby, jinak posuv / natočení od výchozí polohy; zdvih Δ = konec o Δ od začátku (bez „od“ od aktuální hodnoty vazby); rozsah nebo zdvih + rychlost = dojede na konec a stojí, doba = zdvih / rychlost (kratší zadaný čas je chyba); jen rychlost = od začátku bez konce. Protokol vždy uvádí začátek → konec, zdvih, směr a dobu; ⚠ motion.start-jump, když začátek neodpovídá aktuální hodnotě. Výsledek studie platí jen pro stav sestavy, pro který vznikl: po změně dílu, polohy, vazby nebo studie stav hlásí motion.stale a pohyb spustit přepočítá") },
  { cmd: "pohyb kritérium \"<díl>\" zdvih <mm> [±T] | natočení <°> [±T] · pohyb kritérium [smazat [N]] · pohyb ověřit", en: "motion criterion \"<part>\" stroke <mm> [tol T] | rotation <°> [tol T], motion criterion [delete [N]], motion verify", de: "bewegung kriterium \"<Teil>\" hub <mm> [tol T] | drehung <°> [tol T], bewegung kriterium [löschen [N]], bewegung prüfen", desc: tr("ověření pohybu: kritérium říká, co má z pohybu vyjít (zdvih = vzdálenost krajních poloh dílu, natočení = součet natočení); ověřit studii přepočítá i s polovičním krokem a vypíše dosažené hodnoty, největší chybu vazeb, rozdíl obou výpočtů a změnu energie. Bez kritéria nebo po změně sestavy zůstává pohyb neověřený: J physics=unchecked a verified=0; strojově = … motion.proof physics= got= mate.err= step.diff=") },
  { cmd: "stav → motion=ok|mates-ok|warn|conflict|clash|stale|-; = … motion … m<i>=<průběh>:<začátek>><konec>:<směr> · pohyb motor … od <A> rychlost V", en: "status → motion=…; = … motion … m1=…, motion motor … from <A> speed V", de: "status → motion=…; = … motion … m1=…, bewegung antrieb … von <A> geschwindigkeit V", desc: tr("strojové výstupy pohybové studie: motion=ok jen po kontrole kolizí v krocích bez průniku a bez upozornění k motorům (mates-ok = vazby splněny, kolize nekontrolovány; warn = ⚠ k motorům); na konci řádku motion každý motor jako m1=ranged:57.5>27.15:- (průběh range | back | ranged | open, začátek > konec, směr + / -). Starší zápis A..B rychlost V (dřív jízda od A bez konce) dnes znamená rozsah × rychlost – dřívější význam zapíšete od A rychlost V; uložený nepoužitý konec starého dokumentu hlásí ⚠ motion.end-unused") },
  { cmd: "pohyb kinematika | kvazistatika | dynamika | automaticky · pohyb motor … na mezi stop|chyba · sestava vazba <N> preferovat min|max|ne", en: "motion kinematics | quasistatic | dynamics | auto, motion motor … at limit stop|error, assembly mate N prefer min|max|no", de: "bewegung kinematik | quasistatisch | dynamik | automatisch, bewegung antrieb … an grenze stopp|fehler, baugruppe verknüpfung N bevorzugen min|max|nein", desc: tr("režim a úroveň pohybové studie (vlna 22): kinematika = polohy jen z vazeb (díl volný v mezi zůstává, kde byl – ⚠ motion.undetermined), kvazistatika = v každém kroku rovnováha pružin a kontaktů (meze, Ln pružiny jako doraz) nezávisle na předchozím kroku a směru, dynamika; automaticky = kvazistatika s pružinou na pohyblivém dílu; úroveň v protokolu (Úroveň simulace: …) a na konci řádku motion (level=kin|quasi|dyn). Tvrdé podmínky (ukotvení, vazby, meze, Ln) mají přednost před motorem: motor na mezi stojí (⚠ motion.motor-limit s blokujícími vazbami a odchylkami) nebo s „na mezi chyba“ jsou kroky neplatné a zůstane poslední platná poloha (⚠ motion.invalid); žádný kompromis s ujetím a naklopením. Preferovaná strana meze drží díl u meze, když ho vazby neurčují (nikdy proti pevné vazbě či motoru); statický přepočet při úpravě dá díly volné v mezi do rovnováhy pružin, konflikt nezapíše kompromis (⚠ mate.conflict s nejbližší dosažitelnou hodnotou)") },
  { cmd: "pohyb proces střih|ražení \"<nástroj>\" \"<obrobek>\" [hloubka H] [při vazba \"X\" <= v | při motor N <= v | od T s | fáze \"F\"] [odpad padá|s nástrojem|zůstane] · pohyb proces [seznam] · pohyb proces [N] smazat", en: "motion process cut|punch|imprint|stamp \"<tool>\" \"<workpiece>\" [depth H] [when mate \"X\" <= v | when motor N <= v | from T s | phase \"F\"] [scrap fall|tool|stay], motion process list, motion process [N] delete", de: "bewegung prozess schnitt|stanzen|prägen \"<Werkzeug>\" \"<Werkstück>\" [tiefe H] [wenn verknüpfung \"X\" <= v | wenn antrieb N <= v | ab T s | phase \"F\"] [abfall fällt|werkzeug|bleibt], bewegung prozess liste, bewegung prozess [N] löschen", desc: tr("procesní vrstva pohybové studie: postupný střih / děrování a otisk s řízenou hloubkou jako geometrická aproximace (booleovské odebrání, ne simulace materiálu), oddělený odpad, stav výrobku po krocích (plný → v záběru → děrovaný / označený), pracovní záběr = ℹ clash.work; strojová pole level=kin+geo proc= removed= scrap= through=") },
  { cmd: "pohyb vůle \"A\" \"B\" [min 0,05] [zjemnit | bez zjemnění] · pohyb vůle pohyblivé [min 0,1] · pohyb vůle [seznam | smazat] · pohyb vůle \"A\" \"B\" smazat · pohyb vůle zjemnit [hloubka 6] [mezipolohy 200] · pohyb kolize spojitě | diskrétně", en: "motion clearance \"A\" \"B\" [min 0.05] [refine | no-refine], motion clearance moving, motion clearance list, motion clearance delete, motion clearance refine [depth 6] [budget 200], motion collisions continuous | discrete", de: "bewegung spiel \"A\" \"B\" [min 0,05] [verfeinern | ohne verfeinerung], bewegung spiel bewegliche, bewegung spiel liste, bewegung spiel löschen, bewegung spiel verfeinern [tiefe 6] [zwischenlagen 200], bewegung kollision stetig | diskret", desc: tr("vůle v pohybové studii: nejmenší vzdálenost sledovaných dvojic (nebo pohyblivých dílů vůči ostatním) v každé poloze se zjemněním mezi polohami, limit → ⚠ clash.clearance s místem a kroky; kolize se kontrolují i mezi kroky (mez posunu, přesná dráha posuvu, půlení) – kontakt mezi kroky ⚠ clash.real „mezi kroky 17 a 18“; diskrétně = jen v polohách, výslovně „mezi polohami nekontrolováno“; strojová pole clash.mode= clear.min= clear.below=") },
  { cmd: "pohyb vůle zjemnit auto", en: "motion clearance refine auto", de: "bewegung spiel verfeinern automatisch", desc: tr("spojitá kontrola kolizí zjemňuje automaticky (výchozí; smaže pevnou mez hloubka / mezipolohy): úsek se dělí podle meze posunu z vrcholů sítí dílů, do hloubky 20, nejvýš 20000 mezipoloh a 40 s za studii; co nejde dokázat, zůstane ⚠ clash.uncertain s důvodem (časový limit, díly téměř v dotyku)") },
  { cmd: "pohyb panel ukotvit|plovoucí|sbalit|rozbalit|zavřít · pohyb zavřít · pohyb graf [poloha|rychlost|zrychlení|síla|vůle] · pohyb export zrušit · pohyb přejít kolize [N] | minimum", en: "motion panel dock|float|collapse|expand|close, motion close, motion chart [position|velocity|acceleration|force|clearance], motion export cancel, motion goto clash [N] | minimum", de: "bewegung panel andocken|schwebend|einklappen|ausklappen|schließen, bewegung schließen, bewegung diagramm [lage|geschwindigkeit|beschleunigung|kraft|spiel], bewegung export abbrechen, bewegung springe kollision [N] | minimum", desc: tr("panel pohybové studie textem (= tlačítka panelu): ukotvit vpravo / plovoucí, sbalit na lištu, zavřít; graf = hodnoty veličiny v protokolu (min / max s časem, řada hodnot) a graf v panelu; export zrušit = Zrušit běžícího exportu snímků / videa; přejít kolize / minimum = mezipoloha kolize mezi kroky nebo minima vůle (čas, motory, polohy komponent) ve 3D okně; bez aplikace text stejný, okno ℹ ui.no-view") },
  { cmd: "pohyb motor … A..B..C [rychlost V] [pak B čas T | rychlost V] [prodleva T] [klíče t:v …] [okno T0..T1] [fáze \"<název>\"] [navázat] · pohyb fáze \"<název>\" [při vazba N <=|>= v | při motor N >= v | od T s] [zapnout|potlačit vazba N] [kinematika|kvazistatika] · pohyb fáze N upravit|smazat|nahoru|dolů", en: "motion motor … [then] [dwell] [keys] [window] [phase] [append], motion phase \"Clamp\" when mate N <= v enable mate N suppress mate N, motion phase N edit|delete|up|down", de: "bewegung antrieb … [dann] [verweilen] [schlüssel] [fenster] [phase] [anhängen], bewegung phase \"Klemmen\" wenn verknüpfung N <= v aktivieren verknüpfung N unterdrücken verknüpfung N, bewegung phase N bearbeiten|löschen|hoch|runter", desc: tr("jedna pohybová studie s fázemi (vlna 22): úseky a klíčové polohy motoru, časové okno, motor začínající s fází, navázání úseků na motor téže vazby (nahrazení motoru jen s ℹ motion.motor-replaced); fáze v pořadí s podmínkou začátku (čas, hodnota vazby / motoru – okamžik zpřesněný mezi kroky), zapnutím / potlačením vazeb (zapnutá vazba zachytí polohu v tom okamžiku) a režimem; protokol po fázích (kroky, čas, úroveň, nesplněné vazby), ⚠ motion.phase-unreached, strojově phases=N/M") },
  { cmd: "pohyb detail · pohyb stav detail → = … motion … groups=<n>:<osy±Δ>:<kořen> · pohyb motor … → pohání: … nebo ⚠ motion.motor-conflict", en: "motion detail, motion status detail → = … motion … groups=…, motion motor … → drives: … or ⚠ motion.motor-conflict", de: "bewegung detail, bewegung zustand detail → = … motion … groups=…, bewegung antrieb … → treibt: … oder ⚠ motion.motor-conflict", desc: tr("souhrn pohybu po tuhých skupinách (díly se stále stejnou vzájemnou polohou, tolerance místo zaokrouhlení – jedna skupina se nerozpadne): „Horní deska“ + 20 dílů (tuhá skupina): ΔZ −30 mm, stojí N, nesplněné vazby; detail po dílech pohyb detail; strojově groups=21:z-30:Horní%20deska (počet dílů:osy:jméno kořene, mezera = %20). Při zadání motoru řádek pohání (řízený díl + díly spojené zámkem, směr osy) a ⚠ motion.motor-conflict, když jiný motor pohání tentýž stupeň volnosti od stejného okamžiku") },
  { cmd: "pohyb dynamika [čas T] [krok dt] [gravitace -Z|+Y|vyp] [tlumení c] [odraz e] [snímky N] [kolize [vyp]] · pohyb kinematika · pohyb hmotnost \"<komponenta>\" <kg>|auto · pohyb síla|moment vazba <N> <N | N·m>|smazat · pohyb motor … tam a zpět", en: "motion dynamics time … step … gravity … damping … restitution … collisions, motion kinematics, motion mass, motion force mate, motion torque mate, motion motor … there and back", de: "bewegung dynamik zeit … schritt … schwerkraft … dämpfung … stoßzahl … kollision, bewegung kinematik, bewegung masse, bewegung kraft verknüpfung, bewegung moment, bewegung antrieb … hin und zurück", desc: tr("dynamická pohybová studie: síly pružin (s tlumičem), gravitace a zadané síly / momenty hýbou díly po stupních volnosti vazeb, motory pohánějí jako v kinematice; meze vazeb a Ln pružin jsou dorazy s odrazem; hmotnosti z objemu × hustoty (ručně přepsatelné); protokol s největší silou pružiny, dotyky a nárazy na dorazech a kontrolou energie, CSV s polohou / rychlostí / zrychlením, graf v panelu; window.mcad.motion({ mode: \"dynamic\" })") },
  { cmd: "pohyb pohled uložit \"<název>\" [kamera přední|horní|…] [směr dx dy dz] [cíl x y z] [výška H] [řez X|Y|Z <poloha> [obráceně] | řez normála nx ny nz | bez řezu] · pohyb pohled \"<název>\"|N|okno · pohyb pohled smazat N · pohyb pohledy · pohyb video [rychlost 0,5 | 0,25×] [fps 30] [délka 5] [pohled \"<A>\" \"<B>\" | pohledy vše] [anotace vyp] · pohyb export webm|png [volby videa] [kroky] · pohyb anotace zap|vyp", en: "motion view save … section … camera …, motion view, motion views, motion video speed … fps … length …, motion export webm speed …, motion annotations on|off", de: "bewegung ansicht speichern … schnitt … kamera …, bewegung ansicht, bewegung ansichten, bewegung video geschwindigkeit … fps … länge …, bewegung export webm …, bewegung anmerkungen ein|aus", desc: tr("pracovní prostředí pohybové studie: uložené pohledy (kamera + rovina řezu) jsou součástí studie a použijí se při přehrávání i exportu; video a snímky PNG s pevným časováním – délka videa = délka studie / rychlost (± 1 snímek), FPS a ruční délka zvlášť, protokol uvádí délku videa a poměr ke studii; víc pohledů = synchronní dlaždice vedle sebe; anotace polohy (čas, krok, motory, vůle z kontroly vůle) v okně i v obrázku; v CLI ✗ host.app-only s časovým plánem; window.mcad.motion().video") },
  { cmd: "sestava komponenta \"<X>\" [v x y z] [otočení rx ry rz] [posun dx dy dz] [pootočit X 90] [ukotvit|uvolnit] [skrýt|zobrazit] [řez ano|ne|auto] [barva #hex] [název \"…\"] [číslo \"…\"] [skupina \"…\"] [materiál …] [přezdívka \"…\"] · sestava odebrat|duplikovat|izolovat|skrýt|zobrazit|ukotvit|uvolnit \"<X>\" · sestava zobrazit vše", en: "assembly component, assembly remove, assembly duplicate, assembly isolate, assembly show all", de: "baugruppe komponente, baugruppe entfernen, baugruppe duplizieren, baugruppe isolieren, baugruppe alle einblenden", desc: tr("vlastnosti komponenty jako v panelu (poloha, natočení, ukotvení, viditelnost, popis, materiál do kusovníku); komponenta = název, pořadí #3 nebo přezdívka (vložit … jako \"K48\", sestava komponenta #3 přezdívka \"K48\"; EN alias, DE als); po přesunu se vazby přepočítají; kusovník sčítá komponenty podle zdroje (dílu) – přejmenování instance řádek nerozdělí") },
  { cmd: "sestava pružina \"<P>\" mezi \"<A>\" [plocha] \"<B>\" [plocha] [volná L0] [blok Ln] [tuhost c] [vedená ano|ne] · sestava pružina \"<P>\" odebrat · sestava pružiny", en: "assembly spring … between … free … solid … rate … guided yes|no, assembly springs", de: "baugruppe feder … zwischen … frei … block … steifigkeit … geführt ja|nein, baugruppe federn", desc: tr("pružina mezi dvěma komponentami: díl s prvkem Pružina (normálie pružina …, pružina D stoupání …) nebo trubkou; délka = vzdálenost dosedacích ploch A a B po ose pružiny (bez plochy nejbližší kolmá rovinná plocha obrácená k pružině), mění se při přepočtu vazeb i v pohybové studii; síla F = c·(L0 − L), ✗ pod délkou na doraz Ln (výchozí (závity + 1)·drát), ⚠ nedosedá nad L0; plocha, kterou pružina prochází otvorem, se přeskočí; blok 0 / tuhost 0 = zrušit; export STEP s tvarem v aktuální délce; stejný název = všechny instance") },
  { cmd: "stav → Pružiny: … – délka odvozená z dosedacích ploch; po načtení ℹ spring.stale", en: "status → Springs: … length derived from the seat faces; after loading ℹ spring.stale", de: "status → Federn: … Länge aus den Auflageflächen; nach dem Laden ℹ spring.stale", desc: tr("délka pružiny v sestavě je odvozená (vlna 22, bod 7): řídí polohy komponent a dosedací plochy, spring.length/offset/seat je jen mezipaměť; po načtení dokumentu (JSON, .mcad, --open, otevřít, aplikace) se délka odvodí z ploch a rozpor s uloženou délkou se srovná a řekne jednou ℹ spring.stale (uložená → z ploch); stav píše „délka odvozená z dosedacích ploch“, rozpor ⚠ nebo „nezkontrolováno“") },
  { cmd: "sestava pružina nová [d 2] [De 20] [L0 35] [n 6] [materiál SH] [tuhost c] [blok Ln] mezi \"<A>\" <díra|plocha> \"<B>\" <plocha> [v x y z] [do děr vzoru] [název \"P\"] · sestava pružina \"<P>\" mezi \"<A>\" \"<B>\" do děr vzoru · sestava pružina nápověda", en: "assembly spring new … between … all holes, assembly spring … pattern, assembly spring help", de: "baugruppe feder neu … zwischen … alle bohrungen, baugruppe feder hilfe", desc: tr("nová pružina z tabulky mezi díly (Sestava › Pružina mezi díly): osa z díry / kapsy nebo roviny, změřená vzdálenost dosedacích ploch, rozměry předvyplněné podle díry (De s vůlí, d ≈ De/10, L0 = 1,15 × vzdálenost), tuhost R = G·d⁴/(8·D³·n) a Ln = (n + 2)·d podle EN 13906-1, kontrola nejmenší pracovní délky Ln + Sa, napětí τ vůči τzul = 0,5·Rm (statická kontrola EN 13906-1, korigované τk = k·τ jako přísnější rada) a vzpěru (v díře vedená; ✗ L0 ≤ Ln); komponenta se zámkem k A a definicí pružiny; do děr vzoru = do všech děr stejného Ø a osy (i kopie existující pružiny); nápověda = přehled příkazů") },
  { cmd: "sestava pole \"<X>\" N rozteč P [směr X|dx dy dz] · sestava pole \"<X>\" kruhové N [úhel 360] [osa Z|dx dy dz] [v cx cy cz] · sestava zrcadlit \"<X>\" XY|XZ|YZ [odsazení N] [tvar|poloha]", en: "assembly pattern, assembly mirror … [geometry]", de: "baugruppe muster, baugruppe spiegeln … [geometrisch]", desc: tr("pole komponenty (kopie „X (2)“…) a zrcadlení komponenty: „tvar“ = zrcadlový díl (přesný zrcadlový obraz, Q-U07), bez volby jen poloha a natočení; protokol vypíše rozsah kopie") },
  { cmd: "sestava odvozený díl [jako \"<Název>\"] [oddělené] · sestava odvozený obnovit", en: "assembly derived part [as \"Name\"] [separate] · assembly derived refresh", de: "baugruppe abgeleitet teil [als \"Name\"] [getrennt] · baugruppe abgeleitet aktualisieren", desc: tr("svařenec / odvozený díl ze sestavy (GUI-B09): nový díl v záložce s komponentami na svých místech, sloučenými do jednoho tělesa (oddělené = více objemů); vazba na sestavu – v odvozeném dílu „sestava odvozený obnovit“ převezme změněnou sestavu") },
  { cmd: "sestava stejné díly [sjednotit]", en: "assembly same parts [unify]", de: "baugruppe gleiche teile [vereinheitlichen]", desc: tr("stejný díl ve více polohách (N22-09): najde díly totožné po otočení, zrcadlové vypíše zvlášť; sjednotit = jeden díl v místní orientaci, jeden řádek kusovníku a jeden výkres, polohy v sestavě beze změny") },
  { cmd: "sestava svar \"<A>\" \"<B>\" [hrana E7|plocha F3|vrchol V2] [koutový|I|V|Y|X|½V|½Y|K|U|2U|J|2J|lemový|děrový|bodový] [a5|z7|s8|Ø6] [délka N] [rozteč N] [počet N] [úhel N] [mezera N] [otupení N] [podložka] [kolem] [montážní] [druhá strana] [oboustranně] [metoda 135] [poznámka \"…\"] [název \"…\"] · sestava svar N <volby>|smazat · sestava svary", en: "assembly weld \"A\" \"B\" [edge E7] [fillet|V|…] [a5] [length N] [all around] [field] [process 135] · assembly weld N <options>|delete · assembly welds", de: "baugruppe naht \"A\" \"B\" [kante E7] [kehlnaht|V|…] [a5] [länge N] [ringsum] [baustelle] [prozess 135] · baugruppe naht N <optionen>|löschen · baugruppe nähte", desc: tr("značka svaru ISO 2553 mezi dvěma dotýkajícími se komponentami (U12): dotyk ověří jádro (≤ 3 mm), hrana spoje komponenty A musí ležet u B; výkres sestavy značku nakreslí šipkou ke spoji; v aplikaci tlačítko Značka svaru (karta Sestava)") },
  { cmd: "sestava šroub \"<X>\" <plocha díry> [matice] [bez podložky] [obráceně]", en: "assembly bolt", de: "baugruppe schraube", desc: tr("šroubový spoj do válcové plochy díry (F12 nebo Ø9): šroub ISO 4762 podle průměru díry, délka podle sevřené tloušťky, podložka (výchozí) a matice, vazba Souosost; hlava nahoře, „obráceně“ = na druhém konci díry") },
  { cmd: "sestava podsestava \"<A>\" \"<B>\" … [jako \"název\"] · sestava rozpustit \"<P>\" · sestava upravit \"<X>\" … sestava hotovo · sestava otevřít \"<X>\"", en: "assembly subassembly, assembly dissolve, assembly edit, assembly done, assembly open", de: "baugruppe unterbaugruppe, baugruppe auflösen, baugruppe bearbeiten, baugruppe fertig, baugruppe öffnen", desc: tr("podsestavy (vazby se převedou), úprava dílu v kontextu sestavy – příkazy mezi upravit a hotovo pracují s dílem a změna se propíše do všech stejných komponent; otevřít = vlastní karta propojená se sestavou, změny pak převezme sestava obnovit vše") },
  { cmd: "sestava komponenta \"<X>\" druh vyráběný|normálie|nakupovaný|auto [katalog \"…\"] [výrobce \"…\"] [rozměr \"…\"] [třída \"…\"] [revize \"…\"] [odkaz \"…\"] · druh nakupovaný [katalog \"…\"] [výrobce \"…\"] [revize \"…\"] [odkaz \"…\"] (v dílu)", en: "assembly component … kind make|standard|buy|auto catalog vendor size class · supply buy catalog … (part)", de: "baugruppe komponente … art fertigung|norm|kauf|auto katalog hersteller größe klasse · beschaffung kauf katalog … (Teil)", desc: tr("druh položky kusovníku: vyráběný díl (výkres, číslo, označení materiálu), normálie (norma, rozměr, pevnostní třída) nebo nakupovaný díl (katalogové číslo, výrobce); výchozí: normálie z knihovny = normálie, importovaný STEP bez prvků = nakupovaný, vlastní díl = vyráběný; kusovník je v oddílech podle druhu a výkresy se přibalují jen u vyráběných dílů") },
  { cmd: "sestava obnovit \"<X>\" [\"<Y>\" …] | vše [údaje] · sestava obnovit samo ano|ne", en: "assembly refresh \"X\" | all [props] | auto yes|no", de: "baugruppe aktualisieren \"X\" | alle [daten] | automatisch ja|nein", desc: tr("komponenta je kopie dílu: převezme díl ze záložky (geometrie, číslo, materiál, druh, výkresy), poloha, vazby a přezdívka zůstanou; „údaje“ = jen číslo, materiál a druh; kusovník, list sestavy a stav hlásí ⚠ asm.stale-copy, dokud je kopie starší než díl") },
  { cmd: "kusovník [strukturovaně] [csv]", en: "bom", de: "stückliste", desc: tr("kusovník otevřené sestavy jako tabulka do protokolu (poz., název, číslo / norma, ks, materiál, hmotnost); strukturovaně = podsestavy s díly; také window.mcad.bom()") },
  { cmd: "rám formy [šířka délka] [deska-a N] [deska-b N] [upínací N] [opěrná N] [rozpěrky N] [šířka-rozpěrek N] [vyhazovací N] [kotevní N] [sloupky Ø] [dutina X Y H | bez dutiny] [materiál …]", en: "moldbase", de: "formaufbau", desc: tr("rám vstřikovací formy jako průvodce (výchozí 296 × 346 mm) – nová záložka se sestavou desek, vedení, šroubů a vyhazovačů") },
  { cmd: "záložky · záložka \"název\"|N · zavřít záložku [\"název\"|N]", en: "tabs, tab, close tab", de: "registerkarten, registerkarte, registerkarte schließen", desc: tr("otevřené dokumenty: výpis, přepnutí (další příkazy pracují s vybranou záložkou), zavření; také window.mcad.tabs(), activateTab(), closeTab()") },
  { cmd: "2d účel [skica|schéma|předloha|jiné \"<důvod>\" | zrušit]", en: "2d purpose [sketch|schematic|reference|other \"<why>\" | clear]", de: "2d zweck [skizze|schema|vorlage|andere \"<Grund>\" | entfernen]", desc: tr("ručně kreslený list, který není výkresem modelu (MG27-13): účel se vytiskne na okraj listu a nahlásí se; výkres dílu nebo sestavy dělá výkres auto") },
  { cmd: "2d zdroj [\"<díl nebo sestava>\" | potvrdit | zrušit]", en: "2d source [\"<part or assembly>\" | confirm | clear]", de: "2d quelle [\"<Teil oder Baugruppe>\" | bestätigen | entfernen]", desc: tr("zdrojový model samostatného 2D listu (N20-10): list si pamatuje revizi modelu; po změně modelu 2d stav, tisk a export hlásí ⚠ draft.outdated s oběma revizemi, list se sám nemění; potvrdit = zkontrolováno podle nynějšího modelu") },
  { cmd: "2d <příkaz 2D výkresu> · 2d nový [název] [mm] · 2d čára 0,0 100,0 @0,50 · 2d hladina nová OSY barva 1 · 2d stav", en: "2d, draft", de: "2d, zeichnen", desc: tr("2D výkres (jako AutoCAD): kreslení, hladiny, typy čar, vlastnosti, výběr, dotazy, export DXF / DWG – stejné příkazy jako příkazový řádek 2D výkresu; také window.mcad.draft()") },
  ...OUT_COMMANDS,
  ...REFERENCE_COMMANDS,
  ...HANDOVER_COMMANDS,
  ...CHECK_COMMANDS,
  ...DFM_COMMANDS,
  ...STRENGTH_COMMANDS,
  ...CALCS_COMMANDS,
  ...FLOW_COMMANDS,
  ...BELT_COMMANDS,
  ...MATERIAL_COMMANDS,
  ...HEAT_COMMANDS,
  ...SHOW_COMMANDS,
  ...TUNNEL_COMMANDS,
  ...COUPLE_COMMANDS,
  ...CHANNEL_COMMANDS,
  ...HYDRO_COMMANDS,
  ...PNEU_COMMANDS,
  ...PNEU_PART_COMMANDS,
  ...CIRCUIT_COMMANDS,
  ...SYSTEM_COMMANDS,
  ...FLIGHT_COMMANDS,
  ...AIRFRAME_COMMANDS,
  ...AERO_COMMANDS,
  ...LOAD_COMMANDS,
  ...COCKPIT_COMMANDS,
  ...PRINT_COMMANDS,
  ...TURBO_COMMANDS,
  { cmd: "{ … } nebo [ … ] (JSON)", en: "JSON", de: "JSON", desc: tr("celý dokument .mcad, pole prvků nebo jeden prvek – přístup ke všem 36 typům prvků; jeden prvek na jednom řádku lze míchat s textovými příkazy") },
  { cmd: "mezipaměť [stav] · mezipaměť uložit cloud [dní 10] · mezipaměť uložit počítač · mezipaměť odkaz · mezipaměť smazat [vše|počítač]", en: "cache [status] / cache save cloud [days 10] / cache save local / cache link / cache delete [all|local]", de: "zwischenspeicher [status] / zwischenspeicher speichern cloud [tage 10] / zwischenspeicher speichern lokal / zwischenspeicher link / zwischenspeicher löschen [alle|lokal]", desc: tr("rychlé znovuotevření velké sestavy: uloží zašifrované zobrazení dílů (bez názvů a původního souboru) do cloudu na 1–30 dní nebo jen do počítače; odkaz otevře sestavu na jiném zařízení; v okně se na cloud nejdřív zeptá, v CLI jen s --cloud") },
  { cmd: "nahlásit \"popis\" · nahlásit stav", en: "issue \"…\" / issue status", de: "melden \"…\" / melden status", desc: tr("zádrhel při obsluze odešle MCAD jako hlášení se stavem relace (text beze změny, bez tajemství a kontaktů); stav vypíše odesláno a ve frontě; každé ✗, ⚠, STOP a pád hlásí MCAD sám a vypnout to nejde") },
];

/** JavaScript API v prohlížeči (`window.mcad`) – pro automatizaci a agenty, kteří umí spustit skript. */
/**
 * `window.mcad.motion({...})` – nastavení studie objektem (vlna 21, cad/asm-agent-dyn.ts motionApiLines): `mode: "dynamic"` zapne
 * dynamiku (`duration` s, `dt` s, `gravity` "-Z" | [x,y,z] | "off", `damping` N·s/mm, `restitution` 0–1, `frames`), hmotnosti
 * komponent `masses` {název: kg | null = z objemu}, síly / momenty na vazbách `forces` / `torques` [{mate: číslo | název, value}],
 * `run` = další příkaz „pohyb …“ (např. 'motor lineární vazba "LIS" 60..30 tam a zpět').
 */
export type MotionApiOpts = { mode?: "dynamic" | "kinematic"; duration?: number; dt?: number; gravity?: Vec3 | "off" | null | string; damping?: number; restitution?: number; frames?: number; masses?: Record<string, number | null>; forces?: { mate: string | number; value: number | null }[]; torques?: { mate: string | number; value: number | null }[]; run?: string };
/** výsledek dynamiky v `window.mcad.motion`: tělesa (hmotnost), největší síla pružiny, dotyky na dorazech, energie */
export type MotionApiDynamic = { bodies: { name: string; mass: number; source: string }[]; springMax: { name: string; force: number; t: number } | null; contacts: { label: string; bound: string; limit: number; intervals: [number, number][]; impacts: { t: number; v: number }[] }[]; energy: { e0: number; end: number; drift: number | null; damping: number; contacts: number } };
export type McadApi = McadApiExt & McadOutApi & {
  version: number;
  /** jazyk rozhraní (cs / en / de) – podle adresy /cad, /en/cad, /de/cad */
  lang: "cs" | "en" | "de";
  /** klíče rozhraní, pro které v aktuálním jazyce chyběl překlad (prázdné = vše přeloženo) */
  missing: () => string[];
  /** návod pro AI (Markdown) */
  guide: () => string;
  /**
   * pravidla pro agenty (vlna 25 – agent-strict-policy.ts): krátká závazná verze, odkaz na úplná pravidla, otisk a jak začít
   * zakázku – popis agentního API začíná tímto polem
   */
  policy: { short: string; url: string; stamp: string; start: string };
  /** začátek zakázky (`zakázka začít <druh> "<název>"`): vrátí pravidla, otisk dokumentace a kapitoly návodu pro druh úlohy */
  start: (kind?: "model" | "drawing" | "assembly" | "redraw", title?: string, o?: unknown) => Promise<string>;
  /** seznam textových příkazů */
  commands: () => string[];
  /**
   * provede textové příkazy nebo JSON; vrátí protokol + stav dokumentu (výchozí text konzole); `protocol: "short"` = stručný
   * protokol MCAD/1 jako `mcad run` (řádky D, F, Σ; `budget` B, `notes` = i ℹ), `"full"` = plný protokol, `"json"` = RunReport;
   * místo objektu stačí název protokolu (`run(text, "short")`); neznámá volba nebo hodnota = chyba (engine/run-protocol.ts)
   */
  run: (text: string, opts?: RunApiOptions | NonNullable<RunApiOptions["protocol"]>) => Promise<string>;
  /** kopie otevřeného dokumentu (formát .mcad) */
  getDocument: () => CadDoc;
  /**
   * otevře dokument (objekt nebo JSON text) v nové záložce; `inPlace: true` = nahradí dokument aktivní záložky jako jeden krok
   * historie (zpět ho vrátí); vrátí protokol + stav
   */
  setDocument: (doc: CadDoc | string, opts?: { inPlace?: boolean }) => Promise<string>;
  /** N kroků historie zpět (jako Ctrl+Z, výchozí 1); vrátí protokol + stav dokumentu */
  undo: (n?: number) => Promise<string>;
  /** N kroků historie znovu (jako Ctrl+Y, výchozí 1); vrátí protokol + stav dokumentu */
  redo: (n?: number) => Promise<string>;
  /** počet kroků historie aktivního dokumentu, které jdou vrátit (undo) a obnovit (redo) */
  history: () => { undo: number; redo: number };
  /** textový stav dokumentu (rozměry, prvky, chyby) */
  status: () => Promise<string>;
  /** textový stav výkresu (list, měřítko, pohledy, kóty po pohledech, duplicity, chybějící rozměry, co se nevešlo) – jako „výkres stav“; `sheet` = číslo / název listu nebo "all" */
  drawingStatus: (opts?: { sheet?: number | string }) => Promise<string>;
  /** výkres jako soubor bez dialogu (PDF, DXF R12, DWG R2000–R2018, SVG, kusovník CSV, PNG náhled listu) – list číslem / názvem, jinak aktivní */
  exportDrawing: (format: DrawingExportFormat, opts?: DrawingExportOptions) => Promise<DrawingExportResult>;
  /**
   * měření jako příkaz „měřit“: a / b = "F3", "E5", "V2", [x, y, z], "těleso", "díry", "válce", "plocha horní", "Hřídel:F3";
   * vrátí řádky protokolu, hlavní čísla (distance, angle, radius, diameter, area, length, volume, points) a celý výsledek (report)
   */
  measure: (a: string | number[], b?: string | number[]) => Promise<MeasureApiResult>;
  /**
   * pohybová studie otevřené sestavy: volitelně nejdřív příkaz „pohyb …“ (např. 'motor rotační "Klika" 0..360 krok 5'), pak výpočet;
   * vrátí tabulku kroků (čas, motory, poloha a natočení komponent podle názvu, stopa, kolize), souhrn, první kolizi a CSV
   */
  motion?: (cmd?: string | MotionApiOpts) => Promise<{ steps: { step: number; t: number; motors: number[]; comps: Record<string, { position: Vec3; rotation: Vec3 }>; trace?: Vec3; clashes?: string[]; /** dvojice kroku s třídou a místem (vlna 22, bod 5) */ clashList?: { a: string; b: string; cls: string; volume: number; at?: Vec3 }[]; conflicts: number; dyn?: Record<string, { p: Vec3; v: Vec3; a: Vec3 }> }[]; summary: string[]; /** první SKUTEČNÁ kolize (šroub v závitu, dotyk ani pracovní kontakt ne) s popisem instance */ collision: { step: number; t: number; a: string; b: string; volume: number; cls?: string; at?: Vec3 } | null; /** kroky se skutečnou kolizí, šrouby v závitu, dotyk, pracovní kontakt */ collisions?: { steps: number; of: number; thread: number; real: number; firstReal: number | null; touch?: number; work?: number; between?: number; firstBetween?: number }; csv: string; dynamic?: MotionApiDynamic; /** časový plán videa s uloženými volbami studie (vlna 22, bod 13) */ video?: MotionVideoApi; /** vůle sledovaných dvojic: limit, nejmenší (dvojice, poloha, body), řada po krocích (vlna 22, bod 6) */ clearance?: { limit: number | null; moving: boolean; min: (Record<string, unknown> & { d: number; a: string; b: string }) | null; pairs: { a: string; b: string; min: unknown; below: number[]; series: (number | null)[]; unproven: number }[]; poses: number; refined: number }; /** jak se kolize kontrolovaly: continuous / partial / discrete, polohy, zjemnění, největší posun mezi polohami */ sweep?: { mode: "continuous" | "partial" | "discrete"; poses: number; refined: number; unproven: number; maxStep: number; maxTurn: number }; /** kolize nalezené mezi kroky (zjemnění) */ between?: { k0: number; k1: number; pos: number; t: number; motors: number[]; a: string; b: string; at?: Vec3; clashes: number }[]; /** procesní vrstva: operace (střih / otisk), stav výrobku po krocích, úroveň „geometric-approximation“ (vlna 22, bod 4) */ process?: NonNullable<ReturnType<typeof import("./motion-process").processApi>>; /** poslední export snímků PNG / videa WebM (i z textu `pohyb export …`): soubor, velikost, SHA-256, snímky (POH-media) */ lastExport?: { ok: boolean; kind: "png" | "webm"; file: string | null; bytes: number; sha256: string | null; frames: number; seconds: number | null; fps: number | null; encoder: string; text: string } }>;
  /** kusovník otevřené sestavy (plochý / strukturovaný) – řádky, textová tabulka a CSV (jako „kusovník“ a Export CSV) */
  bom: (opts?: { structured?: boolean }) => Promise<{ rows: { pos: number; name: string; number?: string; qty: number; material?: string; massKg?: number; level?: number }[]; text: string; csv: string }>;
  /** otevřené záložky dokumentů (pořadí jako v titulní liště) */
  tabs: () => { id: string; title: string; kind: "part" | "assembly" | "drawing" | "draft"; active: boolean }[];
  /** přepne záložku podle názvu, id nebo pořadí (1 = první); false = taková záložka není */
  activateTab: (nameOrId: string | number) => boolean;
  /** zavře záložku (bez argumentu aktivní); false = taková záložka není */
  closeTab: (nameOrId?: string | number) => boolean;
  /** otevře konzoli Textové příkazy */
  openConsole: () => void;
  /** průběh běžícího výpočtu jádra (prvek index+1 z total, uplynulý čas) – null, když nic dlouhého neběží */
  progress: () => { label: string; op: string; phase: "feature" | "mesh" | "start"; index: number; total: number; name?: string; seconds: number; percent?: number | null; elapsed_s?: number; remaining_s?: number | null; since_progress_s?: number; wait?: "yes" | "later" | "unsure"; ask_again_s?: number } | null;
  /** zruší běžící výpočet (jako tlačítko Zrušit); vrací false, když nic neběželo */
  cancel: () => boolean;
  /**
   * běhy stránky (vlna 22, bod 12 – engine/run-queue.ts): textové příkazy a úlohy exportu – id (`r12`), stav (queued | running |
   * done | cancelled | error | superseded), revize vstupu, fáze, čas, výsledek; `kind` = jen jeden druh
   */
  runs?: (kind?: "script" | "export") => RunSnapshot[];
  /** výpočty aplikace s id a revizí vstupu (vlna 22, bod 12): stavba modelu, přepočet vazeb, kontrola kolizí, měření – `v12`, stav queued / running / done / superseded / cancelled / error */
  computes?: (kind?: "build" | "mates" | "clash" | "measure") => RunSnapshot[];
  /** zruší běh `id` (bez id: běžící, jinak nejstarší čekající) – čekající se neprovede, běžící skončí ✗ run.cancelled */
  cancelRun?: (id?: string) => boolean;
  /** počká, až doběhnou všechny běhy a stavba modelu (dokončený stav – uložit / export / sdílet čekají samy) */
  idle?: () => Promise<void>;
  /** úlohy exportu této relace (= `runs("export")`): fáze, čas, soubor, velikost, kontrola, revize modelu */
  exports?: () => RunSnapshot[];
  /** počet rozepsaných změn (pole < 450 ms bez opuštění, list výkresu před uložením) – každé volání API je nejdřív zapíše */
  pending?: () => number;
  /**
   * popisky entit v 3D okně (F1 plocha, E2 hrana, V3 vrchol): zapne/vypne a vrátí seznam se souřadnicemi na obrazovce (vůči 3D oknu);
   * při otevřené skice vrací štítky bodů skici (O = počátek, P1… = body entit; kind "origin" / "point") se souřadnicemi vůči plátnu skici
   */
  hints: (on?: boolean) => { id: string; kind: "face" | "edge" | "vertex" | "origin" | "point"; index: number; x: number; y: number; title: string }[];
  /** klikne na entitu podle popisku stejnou cestou jako myš (additive = přidat k výběru) */
  clickHint: (id: string, additive?: boolean) => boolean;
  /** export bez dialogu: STEP, STL, BREP, OBJ, GLB, 3MF, WRL, projekt .mcad nebo skica DXF (`sketch` = název skici, výchozí otevřená / poslední) – vrátí název, MIME, velikost a base64 */
  exportFile: (
    format: "step" | "stl" | "brep" | "obj" | "glb" | "3mf" | "wrl" | "mcad" | "dxf",
    opts?: { sketch?: string },
  ) => Promise<{
    name: string;
    mime: string;
    bytes: number;
    base64: string;
    /** .mcad bez dat některých importů (nejsou v paměti) */ warning?: string;
    /** revize modelu souboru (`r·a1b2c3`) – vlna 22, bod 12 */ modelRev?: string;
    /** kontrola STEP / BREP zpětným načtením (jako textové `export step`) */ check?: { ok: boolean; text: string };
    /** úloha exportu (id, stav, fáze s časy) – vlna 22, bod 22h; zrušení `cancelRun(job.id)` */ job?: RunSnapshot;
  }>;
  /**
   * 2D výkres: provede 2D příkazy (řádky / „;“, předpona `2d` se doplní) nad otevřeným 2D výkresem (`nový …` založí nový)
   * a vrátí protokol, strukturované výsledky příkazů (vytvořené / změněné / smazané id, data dotazů, soubor exportu) a stav výkresu
   */
  draft?: (text: string) => Promise<DraftApiResult>;
  /** otevře DXF / DWG (base64 nebo text) jako nový 2D výkres v nové záložce */
  draftImport?: (file: { name: string; base64?: string; text?: string }) => Promise<{ ok: boolean; note: string; status: DraftStatus }>;
  /** změřené kroky otevření / výpočtu / zobrazení (čtení souboru, jádro, síť, WebGL…) s pamětí – diagnostika velkých souborů */
  perf?: () => { stage: string; ms: number; at: number; info?: Record<string, number | string> }[];
};
declare global {
  interface Window {
    mcad?: McadApi;
    /** jméno před přejmenováním programu – totéž API */
    mncad?: McadApi;
  }
}

/**
 * Souřadnice povrchu tělesa v daném místě podle sítě modelu: nejvyšší bod sítě (podél osy) nad bodem (u, v)
 * v rovině kolmé na osu. Díra „v x y“ bez z tak začíná na skutečném povrchu (deska i vedle vyššího náboje),
 * ne na obálce celého tělesa. Vrací null, když nad bodem žádná plocha není.
 */
export function topAt(mesh: { vertices: Float32Array | number[]; triangles: Uint32Array | number[] } | null | undefined, axis: "X" | "Y" | "Z", u: number, v: number): number | null {
  if (!mesh) return null;
  const V = mesh.vertices;
  const T = mesh.triangles;
  const ai = axis === "X" ? 0 : axis === "Y" ? 1 : 2;
  const ui = axis === "X" ? 1 : 0;
  const vi = axis === "Z" ? 1 : 2;
  let best: number | null = null;
  for (let t = 0; t + 2 < T.length; t += 3) {
    const a = T[t] * 3;
    const b = T[t + 1] * 3;
    const c = T[t + 2] * 3;
    const ax = V[a + ui] - u;
    const ay = V[a + vi] - v;
    const bx = V[b + ui] - u;
    const by = V[b + vi] - v;
    const cx = V[c + ui] - u;
    const cy = V[c + vi] - v;
    // barycentrické souřadnice bodu (0,0) v promítnutém trojúhelníku
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-12) continue;
    const l1 = ((bx - 0) * (cy - 0) - (cx - 0) * (by - 0)) / det;
    const l2 = ((cx - 0) * (ay - 0) - (ax - 0) * (cy - 0)) / det;
    const l3 = 1 - l1 - l2;
    const eps = -1e-6;
    if (l1 < eps || l2 < eps || l3 < eps) continue;
    const h = l1 * V[a + ai] + l2 * V[b + ai] + l3 * V[c + ai];
    if (best === null || h > best) best = h;
  }
  return best;
}
