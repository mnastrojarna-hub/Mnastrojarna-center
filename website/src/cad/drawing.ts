/**
 * Výkresová dokumentace z 3D modelu (jako výkresové prostředí ZW3D / Inventoru):
 * pravoúhlé promítání ISO E (evropské) nebo ISO A (americké), volitelné pohledy, izometrie,
 * řez A-A se šrafováním, osy děr a válců, kóty (celkové + průměry), rohové razítko Mnástrojárny.
 * Čáry dle ISO 128: obrys 0,5 · skryté 0,25 čárkovaně · osy a kóty 0,18 · šrafy 0,18.
 * Výstup: geometrie listu (polys/texts) → SVG, DXF (R12, LTYPE/vrstvy) a PDF (src/cad/pdf.ts).
 */
import { virtualArm } from "./w25pravda18/angle-fallback";
import { hatchGaps } from "./w28hlaseni/hatch-gap";
import { markBodies, type MarkBody } from "./w27vykres/spread";
import { cadLocale, tr } from "./i18n";
import { bomCsvText, isStrengthClass, kindsIn, supplySection, type BomLine } from "./bom-model";
import * as r from "replicad";
import { TITLE_FONTS } from "./w28razitko/fonts";
import { drawTitleBlock, fmtMass, imageRects, nearestAci, titleBlockSize, textWidth as blockTextWidth, type SheetImage, type TitleBlockInfo, type TitleLogo, type TitleTemplate } from "./title-block";
import type { CadDoc, PlaneName, Vec2, Vec3 } from "./types";
import { auxView, booleanEach, brkInView, breakDir, breakLines, brokenOut, clipBreaks, compress1, compressQ, cutSection, decompress1, decompressQ, normBrks, pickParent, type AuxViewOpt, type Brk, type BrokenOutOpt, type CutSectionOpt, type ExtraViewData, type FaceLoops, type ProjectFn, type ViewBreakOpt } from "./drawing-views";
import { crossesViewLines } from "./w28sedadlo/dev-geometry";
import { fitOfSuffix, fitRows, fitSuffix, type FitShow } from "./drawing-fits";
import { fmtDimTol, type DimTol } from "./dim-tol";
import { clipPolyRect, cropEdges, isoCam, type IsoOpt, type Rect4, type TangentMode, type ViewOpt } from "./w27vykres/view-geom";
import { shadedPng, visibleRuns } from "./w27vykres/shade";
import { arcLenGeom, resolveArcLen } from "./w27vykres/arc-len";
import { cloudLine, cloudMark } from "./w27vykres/cloud";
import { dimFrame, edgeMark, gdtFrame, roughMark, type Marks, gdtHeight, gdtLeaderFrom } from "./w27znacky/kresba";
import { weldSymbolGeometry } from "./ext/weld-symbol";
import { weldSymbolsOnSheet, type WeldMark } from "./drawing-welds";
import { zoneLegendOf } from "./pmi-marks";
import { ownerMap, type OwnerMap } from "./w26vykres/owner";
import { ribSection, type Ribs } from "./w26vykres/ribs";
import { fitColumns } from "./w28vykresy2/bom-widths";
import { dimDigits } from "./w28vykresy2/computed-size";
import { axisRuns, radialCentre } from "./w28vykresy2/radial-axes";
import { ringOutline } from "./w28vykresy2/round-outline";
import { facing } from "./w28rychlost/facing";
import { asmStruts, partRibs, strutsInAsm } from "./w28vykresy2/strut-bodies";
import { absoluteSection, sectionCoord, sectionMiss, sectionOffsetRange } from "./drawing-section";
import type { DrawingIssue } from "./drawing-issues";
import type { PartGeom } from "./drawing-dims-geom";
import { placeLegendTable } from "./w25msg2/legend-table";
import { cutLetterAt } from "./w25drw/cut-letter"; // vlna 25 kolo 11 (drw): písmeno řezu mimo vynášecí čáry
import { placeSheetQr } from "./drawing-qr";
import { partGeom } from "./drawing-dims-geom";
import { outline } from "./w28vykresy2/profile-points";
import { drawProfileTable, onSheet, type ProfileOnSheet, type ProfileTable } from "./w28vykresy2/profile-table";
import { HOLE_SPLIT, holeKinds, holeTableColumns, holeTableCounts, holeTableKey, holeTableLines, holeTablePlan, holeTableRows, kindLetter, type HoleTablePlan, type HoleText } from "./drawing-holetable";
import { drawTechTable, techTableHeight, type TechRow } from "./w26vyroba/tech-table";
import { drawTubeTables, tubeTableHeight, type TubeDrawTable } from "./w28trubky/table";
import { drawGearTables, gearTableHeight, gearTableWidth } from "./drawing-geartable";
import type { GearTable } from "./gears/data";
import type { SpringMark } from "./drawing-doc";
import { inSpringEnvelope, springWireLines } from "./drawing-springs";
import { drawSpringTables, springTableHeight, type SpringDrawTable } from "./drawing-springtable";
import { layoutBalloons, type BView } from "./drawing-balloons";
import { tagUnit } from "./drawing-units";
import { arcSamples, arcStep, cadArcAngles, mapArc, polyArcOk, subArc, svgArcPath, type PolyArc } from "./drawing-arcs";
import { centerMarkLines, markedArcs, symmetricAbout } from "./drawing-centers";
import { fastBounds } from "./fastbox";
import { curveArcs2d, dropSeams } from "./w27vykres/curve-seams";
import { edgePaths, splitPaths } from "./w27velky/edge-paths";
import { partHlr, type PartHlr } from "./w28pamet/one-hlr";
import { allowMeshError, kernelMissesOutline, meshHide, wantsMeshHide } from "./w28motor/mesh-hide";
import { explodeShape, type ExplodedShape } from "./w27vykres/explode-shape";
import { uniqueLines } from "./w27vykres/explode";
import { balancedShift } from "./w27vykres/balance";
import { shapeBox, occsOf, perTurn, toLocal, type Occ } from "./w27velky/parts";
import { edgePoints, edgeSteps } from "./w28motor/edge-points";
import { drawStep } from "./w27velky/progress";
import { short, taped, tapeLacks, tapeReplay } from "./w27ukazky/tape";
import { plainMesh } from "./w28rychlost/plain-mesh";
import { BIG_SHEET, LAZY_DXF } from "./w28rychlost/big-sheet";
import { bigView, dropScene, sceneOf, type Geo, type PartView } from "./w27velky/view";
import { breatheNow } from "./kernel-breathe";
import { thinLine } from "./w28vykresy2/whole-edges";
import { uncutOf, type Uncut } from "./w26vykres/uncut";
import { axisSeen, threadGeos, withThreads, faceMarks, type ThreadMark } from "./w26vykres/threads";
import { freeLetters } from "./w26vykres/free-letters";
import type { SheetThread } from "./w26vykres/norm";

export { arcStep, cadArcAngles, mapArc, polyArcOk, subArc, svgArcPath, type PolyArc } from "./drawing-arcs";
import { sectionHatch, sectionHatchPlan, solidComponentKeys } from "./drawing-section-hatch";

// ---------------------------------------------------------------- typy

/** `chain` = tlustá čerchovaná čára ISO 128-2 typ 04.2 (oblastní tepelná / povrchová úprava – vlna 23, R3) */
export type Layer = "visible" | "hidden" | "center" | "cut" | "dim" | "hatch" | "frame" | "thin" | "title" | "chain";
/** `img` = obrázek na listu (logo v razítku): `pts` je jeho obdélník; SVG / PDF vloží bitmapu, DXF / DWG obrys (title-block.ts) */
export type Poly = { pts: Vec2[]; layer: Layer; fill?: boolean; width?: number; /** šrafy a obrys průřezu sklopeného do pohledu – text kóty přes ně je překryv */ rev?: true; img?: SheetImage; /** barva výplně políčka vlastního razítka (vlna 28) */ color?: string; /** rámeček vlastního razítka s tloušťkou, kterou nese i DXF */ thick?: true; /** jednotka obsahu listu (R19 – cad/drawing-units.ts); zapisovače ho nečtou */ u?: string; /** značka kreslená čarami (↧ ⌴ ⌵ …) – cad/drawing-symbols.ts */ sym?: string; /** čára je přesný kruhový oblouk (A3, E5) – `pts` je jeho hustá náhrada pro výpočty listu */ arc?: PolyArc; /** tečná hrana: konce (začátek, konec), které na listu nesmějí dosahovat k obrysu (ISO 128-3) */ tan?: [boolean, boolean] };
export type DText = {
  x: number;
  y: number;
  s: string;
  size: number;
  anchor?: "start" | "middle" | "end";
  /** stupně, po směru hodinových ručiček (SVG) */
  rotate?: number;
  bold?: boolean;
  layer?: "dim" | "text";
  brand?: boolean;
  /** barva a písmo políčka vlastního razítka (vlna 28) */
  color?: string;
  font?: import("./w28razitko/layout").TitleFont;
  /** jednotka obsahu listu (R19 – cad/drawing-units.ts); zapisovače ho nečtou */
  u?: string;
  /** definice kóty pro DXF (TXT-08): popisek kóty nese body, ze kterých toDxf zapíše entitu DIMENSION */
  dd?: DxfDimDef;
};

/**
 * Kóta pro DXF DIMENSION (TXT-08, kolo 4) v mm listu (y dolů): `lin` = otočená lineární (úhel `rot` 0 / 90°), `aligned`
 * = zarovnaná, `dia` / `rad` = průměr / poloměr; `p1`/`p2` = počátky vynášecích čar (u `dia` protilehlý bod a bod
 * kružnice, u `rad` střed a bod kružnice), `line` = bod kótovací čáry, `at` = střed textu, `text` = popisek.
 */
export type DxfDimDef = { kind: "lin" | "aligned" | "dia" | "rad"; p1: Vec2; p2: Vec2; line: Vec2; at: Vec2; text: string; lfac: number; rot?: number };

export type DrawingMeta = {
  name: string;
  material: string;
  massKg?: number;
  author?: string;
  date?: string;
  number?: string;
  /** vlna 26 (V26-06): prázdné číslo výkresu, kreslil a materiál tisknout jako „?“ – jen list z `výkres auto`, doplní sheetMeta */
  ask?: true;
  revision?: string;
  /** nepředepsané tolerance (např. „ISO 2768-mK“); prázdné = na výkrese se neuvádí – výrobní požadavek musí zadat uživatel */
  tolerance?: string;
  /** poznámka v patičce (např. „Nekótované rozměry dle 3D modelu (STEP)“); prázdné = nic – nedoplňuje se automaticky */
  note?: string;
  /** kdo poznámku zapsal (vlna 23, R6): agent = textová cesta, user = GUI; chybí = starší dokument (ručně) */
  noteBy?: "agent" | "user" | "loaded";
  /** tvrdost (např. „58–60 HRC“) – buňka razítka (R1) */
  hardness?: string;
  /** obecná drsnost (např. „Ra 3,2“) – buňka razítka se značkou ISO 1302 (R1) */
  roughness?: string;
  /** popisy ploch a oblastní úpravy z modelu (PMI – `doc.functional` druhu note / treatment, vlna 23 R2, R3); doplní jádro */
  pmi?: PmiMark[];
  /** legenda oblastních úprav („Z1 tepelná: 58+2 HRC“) v patičce – řádky se počítají do limitu poznámek (R4) */
  zoneLegend?: string[];
  /** R23 (vlna 25): legenda „? = rozměr nedodán, nutno potvrdit“ a tabulka kót k potvrzení zákazníkem – cad/dim-source.ts */
  dimLegend?: string[];
  /** nativní QR kód odkazu na listu (vlna 25 a15b – `výkres qr`, cad/drawing-qr.ts) */
  qr?: import("./drawing-qr").SheetQr;
  /** opracování hran (např. „srazit 0,5×45°“); prázdné = neuvádí se */
  edges?: string;
  /** závitové díry: poloměr jádrového vrtání → popis (např. „M6 hl. 12“) – místo Ø jádra se kótuje označení závitu */
  threads?: { r: number; label: string }[];
  /** úplný popis každé díry („Ø3,2 skrz ⌴ Ø6 ↧4“) pro tabulku děr velké desky – makeSmartDrawing */
  holeTexts?: HoleText[];
  /** závity pro kreslení podle ISO 6410-1 – doplní jádro (w26vykres/thread-marks.ts) */
  threadMarks?: ThreadMark[];
  /** poznámky k plechu (křížový zlom) – v patičce nad razítkem */
  formNotes?: string[];
  /** kusovník (sestava) – vykreslí se nad razítkem dle ISO 7573 */
  bom?: BomItem[];
  /** komponenty sestavy pro pozice (balónky) – světový obalový kvádr každé komponenty */
  components?: BalloonItem[];
  /** tabulka revizí (vpravo nahoře) */
  revisions?: RevisionItem[];
  /** revize modelu, ze které se list počítá (`r·a1b2c3` – cad/doc-outputs.ts `modelId`): patička razítka „Model r·…“, metadata PDF / DXF */
  modelRev?: string;
  /** přehledový list sestavy – věta v patičce razítka */
  overview?: boolean;
  /** číslo listu / počet listů (razítko „List i/n“) */
  sheetIndex?: number;
  sheetCount?: number;
  /** značky svarů ISO 2553 z 3D svarů dílu (drawing-welds.ts – `weldMarksOf`) */
  welds?: WeldMark[];
  /**
   * válcové plochy svarového kovu (převýšení housenky, zaoblený kořen): osa a poloměr – oblouky pohledu z nich nedostanou
   * značku středu ani nejsou položkou kontroly R16 (svar určuje značka ISO 2553, ne kóty ke středu převýšení)
   */
  weldArcs?: { p: Vec3; dir: Vec3; r: number }[];
  /** díl s pružinou (prvky spring.*, REG4-2-2): oblouky oček / háků určuje tabulka pružiny EN ISO 2162-2 – kontrola R16 je nebere */
  springPart?: boolean;
  /** údaje pružin z tabulky (drawing-springtable.ts – `springDrawTables`), kreslí se při volbě springTable
   *  (pole `springs` níže jsou osy drátu zjednodušených pružin ISO 2162-1 – jiná věc) */
  springData?: SpringDrawTable[];
  /** údaje ohýbaných trubek dílu (w28trubky/table.ts), kreslí se, dokud je nevypne volba tubeTable */
  tubes?: TubeDrawTable[];
  /** technické podmínky dílu / sestavy (vlna 26, N19-19a) – řádky tabulky doplní jádro z modelu (w26vyroba/tech-table.ts) */
  tech?: TechRow[];
  /** tabulky ozubení kol dílu (`gearTablesOf`, worker je doplní při volbě `gearTable`) – drawing-geartable.ts */
  gears?: GearTable[];
  // ---- razítko (cad/title-block.ts): šablona, logo a další pole – vše volitelné, prázdné = na výkrese se neuvádí
  /** šablona razítka: iso7200 (výchozí, 180 × 38), compact (180 × 27), toolmaker (nástrojářská, 180 × 64 – všechna pole) */
  template?: TitleTemplate;
  /** vlastní razítko firmy (vlna 28, w28razitko/layout.ts) – má přednost před `template` */
  layout?: import("./w28razitko/layout").TitleLayout;
  /** hodnoty vlastních údajů razítka podle názvu políčka („Číslo zakázky“) */
  own?: Record<string, string>;
  /** pevné razítko „MCAD software“ verze zdarma – doplní w28razitko/right.ts, do dokumentu se neukládá */
  fixedTitle?: true;
  /** logo firmy v razítku (data URL PNG / JPEG, rozměr v px, obrys pro DXF / DWG) */
  logo?: TitleLogo;
  /** název pojmenované šablony hlavičky, ze které list vzal razítko (vlna 22, bod 22j – cad/title-templates.ts) */
  titleTpl?: string;
  company?: string;
  customer?: string;
  project?: string;
  checkedBy?: string;
  approvedBy?: string;
  /** počet kusů */
  quantity?: string;
  /** polotovar (např. „plech 40×160×185“, „Ø14×20“) */
  stock?: string;
  heatTreatment?: string;
  surfaceTreatment?: string;
  /** tolerance úhlů a sražení zvlášť (prázdné + ISO 2768 = podle třídy) */
  angleTol?: string;
  chamferTol?: string;
  /** obecné geometrické tolerance zvlášť (R9a, vlna 24): „ISO 2768-2 K“, „ISO 22081“ – u tabulky podle desetinných míst nutné */
  geoTol?: string;
  /** nepředepsané tolerance jako tabulka podle počtu desetinných míst: [X., X.X, X.XX, X.XXX] (např. ±0,1 / ±0,1 / ±0,01 / ±0,005) */
  tolTable?: string[];
  /** zjednodušené pružiny (ISO 2162-1) – osy drátu v pohledech (drawing-doc.ts `springMarksOf`, doplní jádro) */
  springs?: SpringMark[];
};

/**
 * Popis plochy / oblastní úprava z modelu pro výkres (vlna 23, R2 / R3): plocha `face` (index od 0), snímek geometrie
 * z doby označení (kontrola, že index pořád ukazuje na tutéž plochu), text, u úpravy druh, rozsah a značka „Z1“.
 */
export type PmiMark = { id: string; kind: "note" | "treatment"; face: number; text: string; geom?: { t: "plane"; n: Vec3; c: Vec3 } | { t: "cyl"; axis: Vec3; c: Vec3; r: number } | { t: "other"; c: Vec3 }; what?: "heat" | "surface"; from?: number; to?: number; ref?: string };

/** pozice sestavy: číslo, název, obálka všech výskytů a (vlna 22, bod 17) obálky jednotlivých výskytů – kotva odkazu na prvním */
export type BalloonItem = { pos: number; name: string; bbox: [Vec3, Vec3]; boxes?: [Vec3, Vec3][]; /** ruční volba řezu komponenty: řezat / neřezat podélně (w26vykres/uncut.ts) */ section?: "cut" | "whole"; /** podsestava, do které všechny výskyty patří (N22-08) */ group?: string };
/**
 * úpravy vygenerovaných objektů listu (DrawingOptions.genEdit): skryté, posunuté (relativně k automatické poloze) a zamčené
 * pozice (`lock` – absolutní střed balónku na listu, přežije přepočet i nové rozmístění ostatních; vlna 22, bod 17)
 */
export type GenEdit = { off?: string[]; move?: Record<string, Vec2>; lock?: Record<string, Vec2> };
/** vygenerovaný objekt listu (DrawingResult.generated): klíč, druh, čáry a obdélníky textů [x0, y0, x1, y1] na listu */
export type GenItem = { id: string; kind: "dim" | "balloon"; polys: Vec2[][]; rects: [number, number, number, number][] };
/** čáry a texty přidané od indexů `np` / `nt` jako jeden vygenerovaný objekt */
function genCapture(out: GenItem[], id: string, kind: GenItem["kind"], polys: Poly[], texts: DText[], np: number, nt: number) {
  tagUnit(`gen:${id}`, polys, np, texts, nt);
  out.push({ id, kind, polys: polys.slice(np).filter((p) => !p.fill).map((p) => p.pts), rects: texts.slice(nt).map(textBox) });
}
export type RevisionItem = { rev: string; date: string; note: string; author?: string; /** false = trojúhelníky revize u změněných kót se nekreslí */ marks?: boolean };
/** Detailní pohled: kruh v pohledu `view` (střed a poloměr v souřadnicích pohledu = mm modelu), měřítko detailu a umístění na listu. */
export type DetailView = { id: string; label: string; view: string; cx: number; cy: number; r: number; scale: number; at?: Vec2; /** detail platí pro tolik stejných míst („9×“ u nadpisu, MO28-59) */ times?: number; /** jen ukazuje místo ve větším měřítku, kóty v něm nejsou (převod v sestavě, MO28-62) */ show?: true; /** založil `výkres auto` (vlna 26) – místo se po změně rozvržení hledá znovu */ auto?: true; /** přidán na hotový vyvážený list – rozmístění pohledů ani kót se kvůli němu nemění */ after?: true; /** kam kvůli němu uhnula izometrie: levý horní roh a násobek její velikosti */ iso?: { x: number; y: number; f: number }; /** detail oknem (vlna 27): poloviční šířka a výška okna v mm modelu; `r` = větší z nich */ win?: Vec2 };
export type HoleRow = {
  tag: string;
  x: number;
  y: number;
  /** nejmenší průměr díry v místě (vrták, průchozí díra) */
  d: number;
  /** střed v souřadnicích pohledu */
  c: Vec2;
  view: string;
  /** větší souosé průměry v témž místě (zahloubení, osazení díry) – jedna díra = jeden řádek */
  steps?: number[];
  /** závit (podle `meta.threads`: jádrový vrták) – „M8“ */
  thread?: string;
  /** popis do tabulky („Ø8 ⌴Ø14“, „M8 ⌴Ø20“) – cad/drawing-holetable.ts */
  label?: string;
  /** úplný popis díry i s hloubkami („Ø3,2 skrz ⌴ Ø6 ↧4“) */
  text?: string;
};

/** položka kusovníku na listu; druh a údaje normálie / nákupu z cad/bom-model.ts (oddíly a sloupce – vlna 22, bod 19) */
export type BomItem = { pos: number; name: string; number?: string; qty: number; material?: string; massKg?: number; note?: string } & Pick<BomLine, "kind" | "standard" | "size" | "grade" | "catalog" | "vendor" | "noDesignation">;

export type SheetName = "A4" | "A3" | "A2" | "A1" | "A0";
export type ViewKey = "front" | "top" | "left" | "right" | "back" | "bottom";
/** otočení hlavního pohledu na listu [°] po směru hodin (s ním se otočí celé promítání – soustružený díl tak může ležet osou vodorovně) */
/** 1000 (vlna 26, `otočení bokem`): hlavní pohled ze strany −X – délka dílu podél osy Y leží na listu vodorovně */
export type ViewRotation = 0 | 90 | 180 | 270 | 1000;
/**
 * řez rovinou: `full` = celý řez, `half` = polovina pohled / polovina řez podél osy souměrnosti (vpravo od svislé osy, pod vodorovnou).
 * `normal: true` = `offset` se měří podél normály roviny jako u skici (`skica XZ odsazení N`: XY → z = N, XZ → y = −N,
 * YZ → x = N); bez příznaku (starší dokumenty) je `offset` souřadnice na ose kolmé k rovině – cad/drawing-section.ts
 */
/**
 * `auto` (Q26-14a, `řez ano`) a `exact` (Q26-14b, `řez XZ Y=-7` – souřadnice zadaná výslovně, nikdy se nevykládá postaru)
 * jsou jen v příkazu: rovinu dosadí `výkres …` a do listu se neukládají.
 */
export type SectionOpt = { plane: PlaneName; offset: number; kind?: "full" | "half"; normal?: boolean; auto?: boolean; exact?: boolean; /** pohled z druhé strany roviny (šipky A–A obráceně), vlna 27 */ flip?: boolean };
/** zdroj dalšího modelu na listu: komponenta sestavy (podle id), nebo dokument vložený do definice výkresu (kopie) */
export type ModelSource = { kind: "component"; compId: string } | { kind: "doc"; doc: CadDoc };
/** pohled jiného modelu na témže listu – vlastní měřítko s popiskem pod pohledem; klíč pohledu pro kóty = `m:<id>` */
export type ModelView = { id: string; name: string; source: ModelSource; view: ViewKey | "iso"; scale: "auto" | number };
export const modelViewKey = (id: string) => `m:${id}`;

export type DrawingOptions = {
  sheet: "auto" | SheetName;
  orientation: "landscape" | "portrait";
  /** "auto" nebo měřítko jako číslo (0.5 = 1:2, 2 = 2:1) */
  scale: "auto" | number;
  projection: "E" | "A";
  views: Record<ViewKey | "iso", boolean>;
  hidden: boolean;
  /**
   * skryté hrany i v pohledech s řezem (částečný řez v pohledu, řez lomenou čarou) – výchozí ne: kde je řez, skryté hrany se
   * nekreslí (vlna 24 kolo 3, C3 – řez tvar vysvětluje, skryté hrany by ho zaplnily)
   */
  hiddenInSections?: boolean;
  section: null | SectionOpt;
  /**
   * vlna 26 (V26-04, `výkres auto`): řez na místě pohledu – hlavní (nebo jiný) pohled se kreslí rovnou v řezu, zarovnaný
   * v průmětu s ostatními pohledy (řez místo skrytých hran, žádný pohled navíc). Platí, jen když rovina řezu leží ve směru
   * tohoto pohledu; jinak se řez kreslí vedle jako dosud.
   */
  sectionIn?: ViewKey;
  /** vlna 26 (V26-03): izometrie v normalizovaném měřítku (nejvýš polovina měřítka listu) s popisem měřítka pod obrazem */
  isoNote?: boolean;
  /** vlna 26 (V26-06): `false` = prázdné buňky razítka se netisknou „?“ ani nejsou bodem K POTVRZENÍ (`výkres z modelu`) */
  askTitle?: false;
  /** vlna 26 (V26-01): posun celé skupiny pohledů (mm listu, y dolů), který `výkres auto` spočítal z hotových kót */
  viewShift?: [number, number];
  /** vlna 27 (VM27-11): vyvážené rozmístění pohledů po ploše listu (nové listy); bez volby zůstávají vlevo nahoře */
  balance?: boolean;
  /** vlna 26: místo a měřítko izometrie, které vybral `výkres auto` podle hotového listu (levý horní roh obrazu, mm) */
  isoAt?: { x: number; y: number; scale: number };
  /** vlna 27 (VM27-03): natočení, otočení na listu a styl ISO pohledu (w27vykres/view-geom.ts) */
  isoView?: IsoOpt;
  /** vlna 27 (VM27-02, VM27-05): vlastní měřítko, posun a výřez jednotlivých pohledů – klíč front, top…, iso, section, aux:B, cut:C */
  viewOpts?: Record<string, ViewOpt>;
  centerLines: boolean;
  /** "smart" = Chytré kóty (cad/drawing-dims.ts): kóty podle prvků modelu jako upravitelné poznámky (`auto`) */
  dimensions: "none" | "overall" | "auto" | "smart";
  /** Chytré kóty: délky řetězově (výchozí) nebo od základny; `smartGen` = otisk modelu posledního generování, `smartOff` = smazané vygenerované kóty */
  dimStyle?: "chain" | "baseline";
  /** vzhled kót: písmo, šipky, vynášecí čáry, desetinná místa (firemní styl – w27vykres/dim-look.ts) */
  dimLook?: DimLook;
  smartGen?: string;
  smartOff?: string[];
  /** místo navíc pro kóty mezi pohledy a kolem nich [mm] (Chytré kóty) */
  dimRoom?: number;
  /**
   * volné místo pro kóty (Chytré kóty): když se list s celým `dimRoom` nevejde, místo mezi pohledy a kolem nich se zmenší
   * až na `dimRoomMin` a pohledy smí sahat i vedle razítka – formát ani měřítko se kvůli místu pro kóty nemění. Záporná
   * hodnota (jen s `dimPads`, kde je místo pro kóty vyhrazené zvlášť) zmenší i výchozí okraj 14 mm a mezeru 24 mm.
   */
  dimRoomMin?: number;
  /** místo pro kóty vedle jednotlivých pohledů [mm listu] (Chytré kóty: podle jejich skutečného rozmístění v předchozím průchodu) */
  dimPads?: Record<string, Partial<Record<"l" | "t" | "r" | "b", number>>>;
  /** vlna 27 (VM27-11): místo pro ručně odsazené řady kót po stranách pohledů [mm listu] – w27vykres/neat.ts */
  rowPads?: Record<string, Partial<Record<"l" | "t" | "r" | "b", number>>>;
  /** pozice komponent (balónky) – jen sestavy s meta.components */
  balloons?: boolean;
  /**
   * přiřazení pozic pohledům (vlna 22, bod 17): číslo pozice → pohled (front, top, left, right, back, bottom, iso); pozice
   * bez záznamu dostane hlavní pohled a když se k němu nevejde, další pohled, kde je komponenta vidět
   */
  balloonViews?: Record<string, string>;
  /**
   * umístění kusovníku (vlna 22, bod 17): auto (nad razítkem, dlouhý ve sloupcích vlevo od razítka), above (nad razítkem),
   * columns (sloupce vlevo od razítka), sheet (na samostatném listu – tento list ho nekreslí)
   */
  bomPlace?: "auto" | "above" | "columns" | "sheet";
  /**
   * úroveň kusovníku a pozic sestavy (vlna 26, V26-11): parts = všechny díly, subs = podsestavy jako jeden řádek a jedna pozice;
   * bez hodnoty podle přepínače okna (výchozí díly) – w26podsestavy/bom-level.ts
   */
  bomLevel?: "parts" | "subs";
  /**
   * přehledový list sestavy (vlna 27, MG27-12): dispozice celku bez požadavku na výkresy dílů – na listu je to napsané
   * (`meta.overview`) a výstup nese otevřený bod `drawing.overview`; `výkres přehled ano`
   */
  overview?: boolean;
  /** list jen s kusovníkem (sloupce přes celý list, razítko; pohledy se nekreslí) – `výkres kusovník list` */
  bomOnly?: boolean;
  /**
   * vygenerované objekty listu upravené výběrem ve výkresu (klik / okno, Delete, posun – cad/drawing-boxsel.ts): skryté (`off`)
   * a posunuté (`move`, mm listu) kóty celkových rozměrů `dim:<pohled>:<t|l>` a pozice (balónky) `pos:<číslo>`
   */
  genEdit?: GenEdit;
  /** kusovník nad razítkem (sestava; bez hodnoty = zobrazit, když je kusovník) – kusovník sám přichází v meta.bom */
  bomTable?: boolean;
  /** tabulka děr (souřadnice a průměry děr v půdorysu) */
  holeTable?: boolean;
  /** tabulka bodů obrysu rotačního dílu místo kót v řezu (`výkres auto`, w28vykresy2/profile-table.ts) */
  profileTable?: ProfileTable;
  /** tabulka technických podmínek nad razítkem (meta.tech): bez hodnoty = na 1. listu výkresu, má-li model podmínky */
  techTable?: boolean;
  /** `sheet` = tabulka je na samostatném listu, tady jen odkaz (výkres podmínky list) */
  techPlace?: "sheet";
  /** list jen s kontrolní tabulkou technických podmínek (spolu s `bomOnly` – list bez pohledů) */
  techOnly?: boolean;
  /** tabulka ozubení kol dílu nad razítkem (meta.gears; drawing-geartable.ts) */
  gearTable?: boolean;
  /** pohled tabulky děr (výchozí horní, jinak přední) – Chytré kóty s polohami děr v tabulce (kótovat … díry tabulka) */
  holeTableView?: ViewKey;
  /** tabulka údajů pružiny EN ISO 2162-2 nad razítkem (meta.springData – prvky spring.* dílu, cad/drawing-springtable.ts) */
  springTable?: boolean;
  /** tabulka ohýbané trubky nad razítkem (výchozí ano) */
  tubeTable?: boolean;
  /** Chytré kóty: funkční rozměry (hodnoty v mm modelu) – nikdy pomocná kóta „(…)“ (kótovat … funkční 26,5 74,175) */
  dimFunctional?: number[];
  /** Chytré kóty: polohy děr – auto (souřadnicově od 12 poloh / když se nevejdou, pak tabulka), souřadnicově, tabulkou, od hran */
  dimHoles?: "auto" | "ordinate" | "table" | "chain";
  /** detailní pohledy */
  details?: DetailView[];
  /** otočení hlavního pohledu (a s ním celého promítání) */
  rotation?: ViewRotation;
  /** pohledy dalších modelů na témže listu */
  models?: ModelView[];
  /** pomocné pohledy (POHLED B – kolmo na šikmou plochu / podél hrany) */
  aux?: AuxViewOpt[];
  /** řezy lomenou čarou: zalomený a natočený (ŘEZ B–B) */
  cuts?: CutSectionOpt[];
  /** částečné řezy v pohledech */
  brokenOut?: BrokenOutOpt[];
  /** přerušené pohledy (zkrácení dlouhého dílu) */
  breaks?: ViewBreakOpt[];
  /** kóty s polem tolerance ISO 286 (H7, g6): jen značka, + úchylky „(+0,025/0)“, + mezní rozměry (výchozí úchylky) */
  fitShow?: FitShow;
  /** Tabulka uložení na listu (kóty s polem tolerance, úchylky a mezní rozměry) */
  fitTable?: boolean;
  /** zóny listu (ISO 5457): síť písmen a čísel na okraji rámu, sloupec Zóna v tabulce revizí */
  zones?: boolean;
  /** (vnitřní) měřítko pro mezeru přerušení při automatickém měřítku – z prvního průchodu; 0 = odhad */
  breakScale?: number;
  /** značky svarů z 3D svarů (meta.welds); false = nekreslit */
  weldSymbols?: boolean;
  /** pružiny: zjednodušeně podle ISO 2162-1 (obrys + osy; výchozí), nebo plným tvarem šroubovice (pomalé) – drawing-doc.ts */
  springs?: "simple" | "full";
};

export const defaultDrawingOptions: DrawingOptions = {
  sheet: "auto",
  orientation: "landscape",
  scale: "auto",
  projection: "E",
  views: { front: true, top: true, left: true, right: false, back: false, bottom: false, iso: true },
  // skryté hrany jsou u nových výkresů vypnuté (uložené výkresy si drží své nastavení)
  hidden: false,
  section: null,
  centerLines: true,
  dimensions: "auto",
  balloons: true,
  holeTable: false,
  details: [],
  rotation: 0,
  models: [],
};

/** Umístění pohledu na listu (pro mapování kliknutí → souřadnice pohledu a zpět). */
export type PlacedView = { key: string; /** řez na místě tohoto pohledu (vlna 26, `sectionIn`) */ sec?: boolean; px: number; py: number; s: number; x0: number; y0: number; w: number; h: number; /** hrany a kružnice pohledu (souřadnice pohledu) – výběr při kótování a dohledání geometrie kót */ ents?: ViewEnt[]; /** kamera pohledu (promítnutí bodu modelu: `proj`) */ cam?: Cam; /** přerušení pohledu: souřadnice pohledu zůstávají skutečné, zobrazení je zkrácené (x0…w, h = zobrazený rozsah) */ brk?: Brk[]; /** díl s ozubeným kolem: oblouky proložené obrysem jsou boky zubů – značky středu a kontrola R16 je neberou */ teeth?: true; /** osy válců a kuželů ležící v rovině pohledu (souřadnice pohledu, čerchované osy listu): rameno úhlové kóty – úhel osy šikmé díry / kužele (M1-18) */ axes?: [Vec2, Vec2][]; /** šipky pomocných pohledů v tomto pohledu (hrot → písmeno, souřadnice pohledu) – úhlová kóta se jim vyhne */ arrows?: [Vec2, Vec2][]; /** oblouky svarového kovu v pohledu (střed, poloměr – souřadnice pohledu): určuje je značka svaru, značky středu a kontrola R16 je neberou */ weld?: { c: Vec2; r: number }[]; /** díl s pružinou: oblouky oček / háků určuje tabulka pružiny – kontrola R16 je nebere (REG4-2-2) */ spring?: true };

export type DrawingResult = {
  /** řez sestavy: kolik směrů šraf list potřebuje, aby se sousední díly odlišily (chybí = stačí jeden) */
  hatchDirs?: number;
  sheet: { name: SheetName; w: number; h: number };
  /** umístěné pohledy (bez izometrie) */
  views: PlacedView[];
  scale: string;
  scaleValue: number;
  polys: Poly[];
  texts: DText[];
  svg: string;
  dxf: string;
  warnings: string[];
  /** strukturovaná hlášení (kód, úroveň, data) k varováním, která to potřebují – řez mimo těleso, nevejde se (cad/drawing-issues.ts) */
  issues?: DrawingIssue[];
  /** krátká id poznámek listu (vnitřní id → „a4“) – hlášky kontroly výstupu jimi jmenují kótu tak, jak ji přijme `výkres upravit` (Q26-08) */
  annRefs?: Record<string, string>;
  /** řádky tabulky děr (je-li zapnutá) */
  holes?: HoleRow[];
  /**
   * výtah VÝSLEDNÉHO tělesa hlavního modelu listu (plochy B-repu: roviny, válce, kužely, anuloidy s osou, poloměrem, obálkou
   * a indexem plochy) – kontrola úplnosti kót (cad/dim-brep.ts, R8) z něj ví, co na dílu je; jen díl (sestava ne)
   */
  brep?: PartGeom;
  /**
   * popisy ploch a oblastní úpravy z modelu na listu (vlna 23, R2 / R3): `ok` = nakresleno v pohledu `view` (šipka na hranu,
   * tečka na ploše, tlustá čerchovaná čára), `lost` = plocha modelu se změnila (index neukazuje na tutéž plochu – nekreslí
   * se), `unplaced` = žádný pohled plochu neukazuje vhodně (úprava potřebuje plochu z boku)
   */
  pmi?: { id: string; kind: "note" | "treatment"; state: "ok" | "lost" | "unplaced"; view?: string; how?: "arrow" | "dot" | "chain"; ref?: string; text: string; face: number; /** rozsah úpravy přesahuje plochu (délka plochy v pohledu) – na listu oříznut */ range?: { len: number; from: number; to: number } }[];
  /** tabulka děr: pohled, ze kterého jsou díry (s osou ve směru pohledu), a díry s jinou osou, které v ní nejsou (průměr, osa) */
  holeTableInfo?: { view: string; other: { d: number; axis: string }[] };
  /** počet tabulek údajů pružin na listu (volba springTable) */
  springTables?: number;
  /** technické podmínky na listu: počet a kde je tabulka */
  techTable?: { rows: number; mode: "above" | "sheet" | "only" };
  /** umístěné detailní pohledy (list: levý horní roh, velikost) */
  details?: { show?: true; id: string; label: string; x: number; y: number; w: number; h: number; /** měřítko detailu (mm listu na mm modelu) */ scale?: number; /** B07b: pohled a kruh detailu v souřadnicích pohledu */ src?: { view: string; cx: number; cy: number; r: number; win?: Vec2 }; /** písmeno u kružnice: místo a náhradní místa [mm listu] */ tag?: { at: Vec2; alts: Vec2[]; c: Vec2; r: number } }[];
  /**
   * pozice (balónky) – střed kroužku na listu; vlna 22, bod 17: pohled, kotva odkazové čáry `a`, poloměr, způsob umístění
   * (auto / posunutá / zamčená), přiřazení pohledu (ručně / auto) a `lost` = nenašlo se volné místo
   */
  balloons?: { pos: number; x: number; y: number; id?: string; view?: string; a?: Vec2; r?: number; mode?: "auto" | "moved" | "locked"; assigned?: "user" | "auto"; lost?: boolean }[];
  /** souhrn pozic: nevešlé, křížení odkazových čar, pozice přiřazené pohledu, který na listu není */
  balloonInfo?: { lost: number; crossings: number; missingView: number[]; /** odkaz vede přes jiný díl (N22-08) */ through?: number[]; /** díl v žádném pohledu není vidět – chybí řez (MO28-96) */ hidden?: number[]; /** díl celý uvnitř obrysu jiného dílu – zvenku nejvýš škvírou */ inside?: number[] };
  /** tabulky listu (razítko, kusovník – i jeho další sloupce, tabulka děr, pružin, revizí) – obdélníky pro kontrolu překryvů */
  tables?: { kind: "title" | "bom" | "holes" | "springs" | "tubes" | "tech" | "revisions" | "r23" | "points"; x: number; y: number; w: number; h: number }[];
  /** body obrysu vypsané v tabulce (w28vykresy2/profile-table.ts) */
  profile?: ProfileOnSheet;
  /** vnitřní obdélník rámu listu */
  frameRect?: { x: number; y: number; w: number; h: number };
  /** obdélník izometrie na listu (odkazové čáry poznámek ji nesmí křížit – C2) */
  isoRect?: { x: number; y: number; w: number; h: number };
  /** počet výskytů dílů sestavy na listu (rozložit jde aspoň dva) */
  asmParts?: number;
  /** těla značek a pohledy kót (doplní `withAnnotations`) – kontrola překryvů pohledů a značek (w27vykres/spread.ts) */
  marks?: MarkBody[];
  dimView?: Record<string, string>;
  /** QR kód odkazu na listu (vlna 25 a15b – cad/drawing-qr.ts): obdélník i s popiskem, verze, moduly, strana kódu [mm] */
  qr?: { x: number; y: number; w: number; h: number; version: number; modules: number; mm: number };
  /**
   * měřítko listu je menší, než by dovolil list bez pásu razítka a tabulek (vysoké razítko – nástrojářská šablona): Chytré
   * kóty pak zkusí ještě rozvržení s místem pro kóty jen tam, kde kóty jsou (vlna 22, bod 19, kolo 6)
   */
  tbLimited?: boolean;
  /** rozvržení kusovníku: režim, počet sloupců, řádků celkem a nevykreslených (nevešly se) */
  bomLayout?: { mode: "above" | "columns" | "sheet" | "only"; cols: number; rows: number; hidden: number };
  /** vygenerované objekty listu, které jdou vybrat a upravit (`genEdit`): kóty celkových rozměrů a pozice – čáry a texty (mm listu) */
  generated?: GenItem[];
  /** pohledy dalších modelů: klíč pohledu, měřítko a obdélník na listu */
  models?: { id: string; key: string; scale: string; scaleValue: number; x: number; y: number; w: number; h: number }[];
  /** automatické kóty průměrů v řadě vedle pohledu (soustružené díly): pohled a strana, na které řada leží */
  stacks?: { view: string; side: "l" | "t" | "r" | "b"; count: number }[];
  /** pomocné pohledy a řezy lomenou čarou na listu (obdélník na listu) */
  /** styl kót listu (null = výchozí) – annotationGeometry kreslí kóty podle něj */
  dimLook?: DimLook | null;
  extraViews?: { key: string; kind: "aux" | "cut"; label: string; parent: string; /** průřez a počet jeho oddělených částí */ form?: "removed" | "revolved"; parts?: number; x: number; y: number; w: number; h: number }[];
  /** obrysy součástí v řezu, které se podélně neřežou (ISO 128-50), na listu – hodnocení ověřuje ze souboru, že v nich nejsou šrafy */
  whole?: { name: string; polys: Vec2[][] }[];
  /** Ø opsané kružnice věnce konců sestavy (MO28-50): osa souřadnic a průměr – nahradí šířku i výšku obálky */
  outerRing?: { axis: number; d: number };
  /** závity viditelné v čelním pohledu: střed a poloměry [mm listu] – kontrola 3/4 kružnice ze souboru (w26vykres/norm.ts) */
  threads?: SheetThread[];
  /** zobrazení úchylek u kót s polem tolerance a Tabulka uložení (vykreslí `withAnnotations`) */
  fitShow?: FitShow;
  fitTable?: boolean;
  /** zóny listu: počet sloupců (čísla) a řádků (písmena) a rám, ke kterému se vztahují */
  zones?: { cols: number; rows: number; x: number; y: number; w: number; h: number };
  /** buňky sloupce Zóna v tabulce revizí (doplní `withAnnotations` podle trojúhelníků revizí) */
  revZoneAt?: { rev: string; x: number; y: number; w: number }[];
  /** revize, u kterých se trojúhelníky nekreslí */
  revHide?: string[];
  /** razítko na listu: šablona, obdélník, logo, každé pole s velikostí písma a počtem řádků (nic se nezkracuje) */
  titleBlock?: TitleBlockInfo;
};

export const SHEETS: Record<SheetName, [number, number]> = {
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
};
const SHEET_ORDER: SheetName[] = ["A4", "A3", "A2", "A1", "A0"];

/** Normalizovaná měřítka ISO 5455. */
export const STANDARD_SCALES = [50, 20, 10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 1 / 200];
export const scaleLabel = (s: number) => (s >= 1 ? `${Math.round(s * 100) / 100}:1` : `1:${Math.round((1 / s) * 100) / 100}`);

export const VIEW_LABEL: Record<ViewKey | "iso", string> = {
  front: "Zepředu (hlavní)",
  top: "Shora",
  left: "Zleva",
  right: "Zprava",
  back: "Zezadu",
  bottom: "Zdola",
  iso: "Izometrie",
};

// ---------------------------------------------------------------- SVG path → polyline

/** Rozloží SVG path (absolutní příkazy M L H V A C Q Z) na polyline v souřadnicích SVG. */
export function pathToPolylines(d: string): Vec2[][] {
  const tokens = d.match(/[MLHVACQZmlhvacqz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  let p: Vec2 = [0, 0];
  let start: Vec2 = [0, 0];
  let i = 0;
  let cmd = "";
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    switch (cmd) {
      case "M":
        if (cur.length > 1) out.push(cur);
        p = [num(), num()];
        start = p;
        cur = [p];
        cmd = "L";
        break;
      case "L":
        p = [num(), num()];
        cur.push(p);
        break;
      case "H":
        p = [num(), p[1]];
        cur.push(p);
        break;
      case "V":
        p = [p[0], num()];
        cur.push(p);
        break;
      case "C": {
        const c1: Vec2 = [num(), num()];
        const c2: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          const u = 1 - t;
          cur.push([
            u * u * u * p[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0],
            u * u * u * p[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1],
          ]);
        }
        p = e;
        break;
      }
      case "Q": {
        const c: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        for (let k = 1; k <= 10; k++) {
          const t = k / 10;
          const u = 1 - t;
          cur.push([u * u * p[0] + 2 * u * t * c[0] + t * t * e[0], u * u * p[1] + 2 * u * t * c[1] + t * t * e[1]]);
        }
        p = e;
        break;
      }
      case "A": {
        const rx = num();
        const ry = num();
        const rotDeg = num();
        const large = num();
        const sweep = num();
        const e: Vec2 = [num(), num()];
        cur.push(...arcToPoints(p, e, rx, ry, rotDeg, !!large, !!sweep));
        p = e;
        break;
      }
      case "Z":
        cur.push(start);
        p = start;
        break;
      default:
        i++;
    }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** Parametry oblouku SVG (příkaz A): střed, poloosy, počáteční úhel a rozsah (kladně = příznak sweep, v SVG po směru hodin). */
function arcGeom(p0: Vec2, p1: Vec2, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean) {
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2;
  const dy = (p0[1] - p1[1]) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = large === sweep ? -1 : 1;
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const co = sign * Math.sqrt(Math.max(0, num / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
  const cx1 = (co * rx * y1) / ry;
  const cy1 = (-co * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  return { cx, cy, rx, ry, cos, sin, t1, dt };
}

function arcToPoints(p0: Vec2, p1: Vec2, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean): Vec2[] {
  if (rx === 0 || ry === 0) return [p1];
  const g = arcGeom(p0, p1, rx, ry, phiDeg, large, sweep);
  const { cx, cy, cos, sin, t1, dt } = g;
  rx = g.rx;
  ry = g.ry;
  const n = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / 24)));
  const pts: Vec2[] = [];
  for (let k = 1; k <= n; k++) {
    const t = t1 + (dt * k) / n;
    pts.push([cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
  }
  return pts;
}

// ---------------------------------------------------------------- přesné oblouky čar (vlna 24, K5 – A3, E5)

/**
 * Cesta SVG projekce → čáry pro list s přesnými oblouky (vlna 24, K5): kruhové oblouky (příkaz A se stejnými poloosami;
 * navazující oblouky téže kružnice = jeden oblouk, dva půloblouky = kružnice) a řetězy Bézierových křivek, které leží na
 * kružnici (obrys anuloidu – drážka z rotace, zaoblení vrácené projekcí jako křivka), jsou samostatné čáry s `arc`;
 * ostatní úseky (úsečky, elipsy, obecné křivky) zůstávají lomenou čarou. Body oblouků jsou husté (`arcStep`).
 */
export function pathToPolys(d: string): { pts: Vec2[]; arc?: PolyArc }[] {
  const tokens = d.match(/[MLHVACQZmlhvacqz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const out: { pts: Vec2[]; arc?: PolyArc }[] = [];
  let cur: Vec2[] = [];
  let arc: { pts: Vec2[]; arc: PolyArc } | null = null;
  let curve: Vec2[] | null = null;
  let curveArc = false;
  const flushCur = () => {
    if (cur.length > 1) out.push({ pts: cur });
    cur = [];
  };
  const flushArc = () => {
    if (arc) out.push(arc);
    arc = null;
  };
  /** kružnice proložená body křivek (jako výběr hran – pathToEntities): rozsah ≥ 10°, odchylka v toleranci */
  const fitArc = (pts: Vec2[]): PolyArc | null => {
    const f = fitCircle(pts);
    if (!f || f.dev > arcTol(f.r)) return null;
    let da = 0;
    let travel = 0;
    for (let k = 1; k < pts.length; k++) {
      const d = angDiff(angOf(f.c, pts[k - 1]), angOf(f.c, pts[k]));
      da += d;
      travel += Math.abs(d);
    }
    // řetěz křivek téže kružnice tam a zpět (dvě hrany přes sebe – roh setbacku z Coonsovy záplaty v půdorysu, souhra x3a × R19)
    // oblouk není: součet úhlů by dal kratší oblouk, než čára opravdu kreslí, a PDF / SVG / DXF by zbytek vynechaly
    if (travel - Math.abs(da) > Math.max(1e-4, 1e-3 * travel)) return null;
    if (Math.abs(da) < (10 * Math.PI) / 180 || f.r * (1 - Math.cos(Math.min(Math.PI, Math.abs(da)) / 2)) < 1e-3) return null;
    return { c: f.c, r: f.r, a0: angOf(f.c, pts[0]), da: Math.max(-TWO_PI, Math.min(TWO_PI, da)) };
  };
  const flushCurve = () => {
    if (!curve) return;
    const a = curveArc ? fitArc(curve) : null;
    if (a) {
      flushCur();
      out.push({ pts: curve, arc: a });
    } else {
      if (!cur.length) cur.push(curve[0]);
      cur.push(...curve.slice(1));
    }
    curve = null;
  };
  /** úsek mimo oblouk / křivku: lomená čára navazuje v bodě `from` */
  const plain = (from: Vec2, pts: Vec2[]) => {
    flushArc();
    flushCurve();
    if (!cur.length) cur.push(from);
    cur.push(...pts);
  };
  /** řetěz křivek na jedné kružnici se prodlužuje; křivka mimo kružnici jde hned do lomené čáry (každý úsek se proloží jednou) */
  const curveTo = (from: Vec2, pts: Vec2[]) => {
    flushArc();
    if (curve && curveArc) {
      const all = [...curve, ...pts];
      if (fitArc(all)) {
        curve = all;
        return;
      }
    }
    flushCurve();
    curve = [from, ...pts];
    curveArc = !!fitArc(curve);
  };
  let p: Vec2 = [0, 0];
  let start: Vec2 = [0, 0];
  let i = 0;
  let cmd = "";
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    switch (cmd) {
      case "M":
        flushArc();
        flushCurve();
        flushCur();
        p = [num(), num()];
        start = p;
        cmd = "L";
        break;
      case "L": {
        const q: Vec2 = [num(), num()];
        plain(p, [q]);
        p = q;
        break;
      }
      case "H": {
        const q: Vec2 = [num(), p[1]];
        plain(p, [q]);
        p = q;
        break;
      }
      case "V": {
        const q: Vec2 = [p[0], num()];
        plain(p, [q]);
        p = q;
        break;
      }
      case "C": {
        const c1: Vec2 = [num(), num()];
        const c2: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        const pts: Vec2[] = [];
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          const u = 1 - t;
          pts.push([u * u * u * p[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0], u * u * u * p[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]);
        }
        curveTo(p, pts);
        p = e;
        break;
      }
      case "Q": {
        const c: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        const pts: Vec2[] = [];
        for (let k = 1; k <= 10; k++) {
          const t = k / 10;
          const u = 1 - t;
          pts.push([u * u * p[0] + 2 * u * t * c[0] + t * t * e[0], u * u * p[1] + 2 * u * t * c[1] + t * t * e[1]]);
        }
        curveTo(p, pts);
        p = e;
        break;
      }
      case "A": {
        const rx = Math.abs(num());
        const ry = Math.abs(num());
        const rotDeg = num();
        const large = num();
        const sweep = num();
        const e: Vec2 = [num(), num()];
        if (rx > 1e-9 && Math.abs(rx - ry) <= 1e-6 * rx && dist2(p, e) > 1e-9) {
          flushCurve();
          flushCur();
          const g = arcGeom(p, e, rx, ry, rotDeg, !!large, !!sweep);
          const c: Vec2 = [g.cx, g.cy];
          const prev = arc as { pts: Vec2[]; arc: PolyArc } | null;
          // MO28: jádro někdy vrátí kružnici obkreslenou dvakrát (720°) – druhý oběh se nekreslí (vznikla z něj tětiva přes díru)
          if (prev && Math.abs(prev.arc.da) >= TWO_PI - 1e-6 && Math.abs(prev.arc.r - g.rx) <= 1e-4 && dist2(prev.arc.c, c) <= 1e-3) {
            p = e;
            break;
          }
          // navazující oblouk téže kružnice ve stejném smyslu → jeden oblouk (celá kružnice = dva půloblouky)
          if (prev && Math.abs(prev.arc.r - g.rx) <= 1e-4 && dist2(prev.arc.c, c) <= 1e-3 && Math.sign(prev.arc.da) === Math.sign(g.dt) && dist2(prev.pts[prev.pts.length - 1], p) <= 1e-6) {
            const part: PolyArc = { c: prev.arc.c, r: prev.arc.r, a0: prev.arc.a0 + prev.arc.da, da: g.dt };
            prev.arc = { ...prev.arc, da: Math.max(-TWO_PI, Math.min(TWO_PI, prev.arc.da + g.dt)) };
            prev.pts.push(...arcSamples(part).slice(0, -1), e);
          } else {
            flushArc();
            const a: PolyArc = { c, r: g.rx, a0: angOf(c, p), da: g.dt };
            arc = { pts: [p, ...arcSamples(a).slice(0, -1), e], arc: a };
          }
        } else {
          // elipsa (kružnice viděná šikmo): lomená čára s krokem podle větší poloosy
          const n = rx > 1e-9 && ry > 1e-9 ? Math.max(4, Math.min(720, Math.ceil(Math.abs(arcGeom(p, e, rx, ry, rotDeg, !!large, !!sweep).dt) / arcStep(Math.max(rx, ry))))) : 1;
          plain(p, n > 1 ? arcToPointsN(p, e, rx, ry, rotDeg, !!large, !!sweep, n) : [e]);
        }
        p = e;
        break;
      }
      case "Z":
        if (dist2(p, start) > 1e-12) plain(p, [start]);
        p = start;
        break;
      default:
        i++;
    }
  }
  flushArc();
  flushCurve();
  flushCur();
  return out;
}

/** body oblouku SVG (příkaz A) s daným počtem kroků */
function arcToPointsN(p0: Vec2, p1: Vec2, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean, n: number): Vec2[] {
  const g = arcGeom(p0, p1, rx, ry, phiDeg, large, sweep);
  const pts: Vec2[] = [];
  for (let k = 1; k <= n; k++) {
    const t = g.t1 + (g.dt * k) / n;
    pts.push([g.cx + g.rx * Math.cos(t) * g.cos - g.ry * Math.sin(t) * g.sin, g.cy + g.rx * Math.cos(t) * g.sin + g.ry * Math.sin(t) * g.cos]);
  }
  pts[pts.length - 1] = p1;
  return pts;
}

// ---------------------------------------------------------------- entity pohledu (výběr hrany / kružnice při kótování)

/**
 * Rozpoznaná entita promítnutého pohledu v souřadnicích pohledu (mm modelu, y dolů): souvislý přímý úsek čáry
 * nebo kruhový oblouk / kružnice. Vzniká přímo z cesty SVG, kterou vrací projekce (úsečky L, oblouky A, křivky C/Q),
 * ne zpětným odhadem z lomených čar – kružnice a oblouky z příkazu A tak mají přesný střed i poloměr
 * (jen obrysy zaoblení, které projekce vrací jako Bézierovy křivky, se prokládají kružnicí).
 */
export type ViewEnt =
  | { t: "line"; a: Vec2; b: Vec2; hidden?: boolean }
  | { t: "arc"; c: Vec2; r: number; /** počáteční úhel a rozsah [rad] (atan2 v souřadnicích pohledu; ±2π = celá kružnice) */ a0: number; da: number; hidden?: boolean; /** oblouk proložený body křivky (obrys anuloidu, zaoblení), ne kruhová hrana */ fit?: true; /** proložený oblouk obrysu plochy volného tvaru – žádná analytická plocha ho nevysvětlí (drawing-free-arcs.ts), R16 ho nekontroluje */ free?: true; /** vlna 25 kolo 6: proložený oblouk průsečnice analytických ploch (w25replay/curve-arcs.ts) – s `free` */ xcurve?: true };

const dist2 = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** dovolená odchylka od přímky (výstup projekce je zaokrouhlen na 5 desetinných míst) */
const lineTol = (span: number) => 1e-3 + 1e-4 * span;
/** dovolená odchylka bodů křivky od proložené kružnice */
const arcTol = (r: number) => 3e-5 + 2e-4 * r;
const TWO_PI = 2 * Math.PI;

/** Kružnice proložená body metodou nejmenších čtverců; `dev` = největší odchylka bodů. Null = body leží na přímce. */
export function fitCircle(pts: Vec2[]): { c: Vec2; r: number; dev: number } | null {
  const n = pts.length;
  if (n < 3) return null;
  let mx = 0;
  let my = 0;
  for (const p of pts) {
    mx += p[0];
    my += p[1];
  }
  mx /= n;
  my /= n;
  let suu = 0;
  let suv = 0;
  let svv = 0;
  let suuu = 0;
  let svvv = 0;
  let suvv = 0;
  let svuu = 0;
  for (const p of pts) {
    const u = p[0] - mx;
    const v = p[1] - my;
    suu += u * u;
    suv += u * v;
    svv += v * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-12 * Math.max(1, suu + svv) ** 2) return null;
  const bu = (suuu + suvv) / 2;
  const bv = (svvv + svuu) / 2;
  const uc = (bu * svv - bv * suv) / det;
  const vc = (bv * suu - bu * suv) / det;
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  const c: Vec2 = [uc + mx, vc + my];
  let dev = 0;
  for (const p of pts) dev = Math.max(dev, Math.abs(dist2(p, c) - r));
  return { c, r, dev };
}

/** úhel bodu vůči středu */
const angOf = (c: Vec2, p: Vec2) => Math.atan2(p[1] - c[1], p[0] - c[0]);
/** rozdíl úhlů v (−π, π] */
const angDiff = (a: number, b: number) => {
  let d = (b - a) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d <= -Math.PI) d += TWO_PI;
  return d;
};

/** je bod obrazu skutečný roh tělesa? (jen při pochybnosti – řetěz úseků s malými zlomy) */
type CornerAt = (p: Vec2) => boolean;
/**
 * Rozloží cestu SVG pohledu na entity pro výběr: přímé úseky (sousední kolineární kroky se spojí – i kružnice viděná
 * z boku, kterou projekce vrací jako řadu krátkých kroků tam a zpět), přesné kruhové oblouky (příkaz A se stejnými
 * poloosami; navazující oblouky téže kružnice se spojí) a oblouky proložené Bézierovými křivkami (obrysy zaoblení).
 * Obecné křivky (elipsy, spline, lomené náhrady křivek) se vynechají – nejde o hranu ani kružnici.
 */
export function pathToEntities(d: string, hidden = false, corner?: CornerAt): ViewEnt[] {
  const tokens = d.match(/[MLHVACQZmlhvacqz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const out: ViewEnt[] = [];
  const h = hidden ? { hidden: true } : {};
  // přímé úseky jedné souvislé části cesty (kvůli rozpoznání lomené náhrady křivky se ukládají až na jejím konci)
  type Run = { lo: Vec2; hi: Vec2; dIn: Vec2; dOut: Vec2; next: boolean; /** první a poslední bod úseku v pořadí cesty */ p0: Vec2; p1: Vec2 };
  let runs: Run[] = [];
  let run: Run | null = null;
  let arc: { c: Vec2; r: number; a0: number; da: number } | null = null;
  let fit: { pts: Vec2[] } | null = null;

  const endRun = () => {
    if (run) runs.push(run);
    run = null;
  };
  /** uloží přímé úseky; hladký řetěz 4+ úseků (zlom < 15°) je lomená náhrada křivky → vynechá se (zůstane jen úsek výrazně delší než sousedé = hrana tečně navazující na křivku) */
  const flushRuns = () => {
    endRun();
    const keep = runs.map(() => true);
    const len = (q: Run) => dist2(q.lo, q.hi);
    const turn = (a: Vec2, b: Vec2) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
    // M1-18: uzavřená lomená čára s vrcholy na kružnici (≥ 8 úseků, zlom 1…40° stále týmž směrem) je průmět křivky, která je
    // v pohledu kružnicí – elipsa vstupu šikmé díry v pomocném pohledu podél její osy, díra kolmo do šikmé plochy. Projekce ji
    // vrací jako lomenou náhradu; bez kružnice v pohledu nešlo Ø kótovat ani ho kontrolou najít. Pravidelný mnohoúhelník
    // (šestihran, osmihran: zlom ≥ 45°) kružnicí není.
    const sgn = (a: Vec2, b: Vec2) => Math.sign(a[0] * b[1] - a[1] * b[0]);
    for (let a = 0; a < runs.length; ) {
      let b = a;
      const s0 = runs[a].next ? sgn(runs[a].dOut, runs[a + 1].dIn) : 0;
      const bend = (k: number) => runs[k].next && sgn(runs[k].dOut, runs[k + 1].dIn) === s0 && s0 !== 0 && turn(runs[k].dOut, runs[k + 1].dIn) > Math.PI / 180 && turn(runs[k].dOut, runs[k + 1].dIn) < (40 * Math.PI) / 180;
      while (b + 1 < runs.length && bend(b)) b++;
      if (b - a + 1 >= 8) {
        const pts = [runs[a].p0, ...runs.slice(a, b + 1).map((q) => q.p1)];
        const f = fitCircle(pts);
        const closed = f && dist2(pts[0], pts[pts.length - 1]) <= Math.max(1e-4, 1e-3 * f.r);
        if (f && closed && f.dev <= arcTol(f.r)) {
          const r3 = Math.round(f.r * 1e3) / 1e3;
          out.push({ t: "arc", c: [Math.round(f.c[0] * 1e4) / 1e4, Math.round(f.c[1] * 1e4) / 1e4], r: Math.abs(r3 - f.r) < 5e-4 ? r3 : f.r, a0: angOf(f.c, pts[0]), da: TWO_PI, ...h, fit: true });
          for (let k = a; k <= b; k++) keep[k] = false;
        }
        // LT28-29: totéž u neuzavřené křivky – roh zaoblený podél celého okraje (polstr, víko) je v pohledu čtvrtkružnice, kterou
        // projekce vrací jako lomenou náhradu průniku dvou zaoblení. Bez oblouku nešlo R okótovat a list se nedal vydat.
        // Úseky mezi skutečnými rohy tělesa (mnohostěn) oblouk nejsou; přímky navazující tečně na oblouk do něj nepatří.
        const real = corner && runs.slice(a, b).every((q) => corner(q.p1));
        if (!closed && !real)
          for (const [i, j] of [[a, b], [a + 1, b], [a, b - 1], [a + 1, b - 1]]) {
            const g = [runs[i].p0, ...runs.slice(i, j + 1).map((q) => q.p1)];
            const o = g.length >= 8 ? fitCircle(g) : null;
            if (!o || o.dev > arcTol(o.r)) continue;
            const da = g.slice(1).reduce((sum, q, k) => sum + angDiff(angOf(o.c, g[k]), angOf(o.c, q)), 0);
            if (Math.abs(da) < Math.PI / 3) continue;
            const r3 = Math.round(o.r * 1e3) / 1e3;
            out.push({ t: "arc", c: o.c, r: Math.abs(r3 - o.r) < 2e-3 ? r3 : o.r, a0: angOf(o.c, g[0]), da, ...h, fit: true });
            for (let k = i; k <= j; k++) keep[k] = false;
            break;
          }
      }
      a = b + 1;
    }
    const smooth = (k: number) => runs[k].next && turn(runs[k].dOut, runs[k + 1].dIn) < (15 * Math.PI) / 180;
    for (let a = 0; a < runs.length; ) {
      let b = a;
      while (b + 1 < runs.length && smooth(b)) b++;
      // MO28-41: osazení z několika kuželů s malými zlomy (kryt, gondola) není náhrada křivky – všechny zlomy jsou rohy tělesa
      if (b - a + 1 >= 4 && !(corner && runs.slice(a, b).every((q) => corner(q.p1))))
        for (let k = a; k <= b; k++) {
          const near = Math.max(k > a ? len(runs[k - 1]) : 0, k < b ? len(runs[k + 1]) : 0);
          if (len(runs[k]) <= 3 * near) keep[k] = false;
        }
      a = b + 1;
    }
    runs.forEach((q, k) => {
      if (keep[k] && len(q) > 1e-6) out.push({ t: "line", a: q.lo, b: q.hi, ...h });
    });
    runs = [];
  };
  const flushArc = () => {
    if (arc && arc.r > 1e-6 && Math.abs(arc.da) > 1e-9) out.push({ t: "arc", c: arc.c, r: arc.r, a0: arc.a0, da: Math.max(-TWO_PI, Math.min(TWO_PI, arc.da)), ...h });
    arc = null;
  };
  /** oblouk proložený body křivek – jen když body na kružnici opravdu leží */
  const fitted = (pts: Vec2[]) => {
    const f = fitCircle(pts);
    if (!f || f.dev > arcTol(f.r)) return null;
    let da = 0;
    for (let k = 1; k < pts.length; k++) da += angDiff(angOf(f.c, pts[k - 1]), angOf(f.c, pts[k]));
    return { c: f.c, r: f.r, a0: angOf(f.c, pts[0]), da };
  };
  const flushFit = () => {
    if (fit) {
      const a = fitted(fit.pts);
      // jen oblouk se smysluplným rozsahem (≥ 10° a vzepětí ≥ 0,001 mm) – kratší kousek křivky poloměr spolehlivě neurčí
      if (a && Math.abs(a.da) >= (10 * Math.PI) / 180 && a.r * (1 - Math.cos(Math.min(Math.PI, Math.abs(a.da)) / 2)) >= 1e-3) {
        const r3 = Math.round(a.r * 1e3) / 1e3; // šum aproximace obrysu: poloměr na 0,001 mm
        out.push({ t: "arc", c: [Math.round(a.c[0] * 1e4) / 1e4, Math.round(a.c[1] * 1e4) / 1e4], r: Math.abs(r3 - a.r) < 5e-4 ? r3 : a.r, a0: a.a0, da: Math.max(-TWO_PI, Math.min(TWO_PI, a.da)), ...h, fit: true });
      }
    }
    fit = null;
  };
  const flush = () => {
    flushRuns();
    flushArc();
    flushFit();
  };
  const lineTo = (p: Vec2, q: Vec2) => {
    flushArc();
    flushFit();
    const L = dist2(p, q);
    if (L < 1e-9) return;
    const dir: Vec2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    if (run) {
      const span = dist2(run.lo, run.hi);
      const ux = (run.hi[0] - run.lo[0]) / span;
      const uy = (run.hi[1] - run.lo[1]) / span;
      const wx = q[0] - run.lo[0];
      const wy = q[1] - run.lo[1];
      if (Math.abs(ux * wy - uy * wx) <= lineTol(Math.max(span, Math.hypot(wx, wy)))) {
        // kolineární pokračování (i zpětný chod)
        const t = ux * wx + uy * wy;
        if (t < 0) run.lo = q;
        else if (t > span) run.hi = q;
        run.dOut = dir;
        run.p1 = q;
        return;
      }
      run.next = true;
      endRun();
    }
    run = { lo: p, hi: q, dIn: dir, dOut: dir, next: false, p0: p, p1: q };
  };
  const curveTo = (pts: Vec2[]) => {
    // křivka (Bézier): přímá → úsečka; jinak se zkouší kružnice společná s předchozími křivkami
    const a = pts[0];
    const b = pts[pts.length - 1];
    const L = dist2(a, b);
    if (L > 1e-9 && pts.every((q) => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L <= lineTol(L))) return lineTo(a, b);
    flushRuns();
    flushArc();
    if (fit) {
      const all = [...fit.pts, ...pts.slice(1)];
      if (fitted(all)) {
        fit.pts = all;
        return;
      }
      flushFit();
    }
    fit = { pts };
  };

  let p: Vec2 = [0, 0];
  let start: Vec2 = [0, 0];
  let i = 0;
  let cmd = "";
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    switch (cmd) {
      case "M":
        flush();
        p = [num(), num()];
        start = p;
        cmd = "L";
        break;
      case "L": {
        const q: Vec2 = [num(), num()];
        lineTo(p, q);
        p = q;
        break;
      }
      case "H": {
        const q: Vec2 = [num(), p[1]];
        lineTo(p, q);
        p = q;
        break;
      }
      case "V": {
        const q: Vec2 = [p[0], num()];
        lineTo(p, q);
        p = q;
        break;
      }
      case "C": {
        const c1: Vec2 = [num(), num()];
        const c2: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        const pts: Vec2[] = [p];
        for (let k = 1; k <= 6; k++) {
          const t = k / 6;
          const u = 1 - t;
          pts.push([u * u * u * p[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0], u * u * u * p[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]);
        }
        curveTo(pts);
        p = e;
        break;
      }
      case "Q": {
        const c: Vec2 = [num(), num()];
        const e: Vec2 = [num(), num()];
        const pts: Vec2[] = [p];
        for (let k = 1; k <= 6; k++) {
          const t = k / 6;
          const u = 1 - t;
          pts.push([u * u * p[0] + 2 * u * t * c[0] + t * t * e[0], u * u * p[1] + 2 * u * t * c[1] + t * t * e[1]]);
        }
        curveTo(pts);
        p = e;
        break;
      }
      case "A": {
        const rx = Math.abs(num());
        const ry = Math.abs(num());
        const rotDeg = num();
        const large = num();
        const sweep = num();
        const e: Vec2 = [num(), num()];
        if (rx > 1e-9 && Math.abs(rx - ry) <= 1e-6 * rx && dist2(p, e) > 1e-9) {
          flushRuns();
          flushFit();
          const g = arcGeom(p, e, rx, ry, rotDeg, !!large, !!sweep);
          const c: Vec2 = [g.cx, g.cy];
          // navazující oblouk téže kružnice ve stejném smyslu → jeden oblouk (celá kružnice = dva půloblouky)
          if (arc && Math.abs(arc.r - g.rx) <= 1e-4 && dist2(arc.c, c) <= 1e-3 && Math.sign(arc.da) === Math.sign(g.dt)) arc.da += g.dt;
          else {
            flushArc();
            arc = { c, r: g.rx, a0: angOf(c, p), da: g.dt };
          }
        } else flush(); // elipsa (kružnice viděná šikmo) – není hrana ani kružnice
        p = e;
        break;
      }
      case "Z":
        lineTo(p, start);
        p = start;
        break;
      default:
        i++;
    }
  }
  flush();
  return out;
}

// ---------------------------------------------------------------- vektory

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => mul(a, 1 / (len(a) || 1));
const V = (v: r.Vector): Vec3 => [v.x, v.y, v.z];

// ---------------------------------------------------------------- kamery pohledů

/** d = směr k pozorovateli, x = vodorovná osa obrazu; svislá osa = d × x. */
export type Cam = { d: Vec3; x: Vec3 };
const CAMS: Record<ViewKey | "iso", Cam> = {
  front: { d: [0, -1, 0], x: [1, 0, 0] },
  back: { d: [0, 1, 0], x: [-1, 0, 0] },
  left: { d: [-1, 0, 0], x: [0, -1, 0] }, // pohled zleva (pozorovatel v −X)
  right: { d: [1, 0, 0], x: [0, 1, 0] }, // pohled zprava (pozorovatel v +X)
  top: { d: [0, 0, 1], x: [1, 0, 0] },
  bottom: { d: [0, 0, -1], x: [1, 0, 0] },
  iso: { d: unit([1, -1, 1]), x: unit([1, 1, 0]) },
};

export type View = {
  key: string;
  cam: Cam;
  polys: Poly[];
  /** hrany a kružnice pohledu pro výběr při kótování (souřadnice obrazu) */
  ents: ViewEnt[];
  /** rozsah v souřadnicích obrazu (SVG: y dolů); u přerušeného pohledu zobrazený (zkrácený) rozsah */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** přerušení (polys a ents zůstávají ve skutečných souřadnicích obrazu, zkrácení provede zobrazení na list) */
  brk?: Brk[];
};

export type Placed = View & { px: number; py: number; s: number; /** osy válců / kuželů v rovině pohledu (souřadnice pohledu) – rameno úhlové kóty osy šikmé díry (M1-18) */ axes?: [Vec2, Vec2][]; /** šipky pomocných pohledů zakreslené v tomto pohledu (od hrotu po písmeno, souřadnice pohledu) – úhlová kóta se jim vyhne (M1-18) */ arrows?: [Vec2, Vec2][] };

export const upOf = (c: Cam) => cross(c.d, c.x);
/** 3D bod → souřadnice obrazu (SVG, y dolů) */
export const proj = (c: Cam, p: Vec3): Vec2 => [dot(p, c.x), -dot(p, upOf(c))];
/** obraz → list (u přerušeného pohledu přes zkrácení) */
const toSheet = (v: Placed, q: Vec2): Vec2 => {
  const c = v.brk ? compressQ(q, v.brk) : q;
  return [v.px + (c[0] - v.x0) * v.s, v.py + (c[1] - v.y0) * v.s];
};
const at = (v: Placed, p: Vec3) => toSheet(v, proj(v.cam, p));
/** oblouky svarového kovu v pohledu: válce svaru s osou ve směru pohledu → střed a poloměr v souřadnicích pohledu */
const weldInView = (cam: Cam, arcs: DrawingMeta["weldArcs"]): { c: Vec2; r: number }[] => (arcs ?? []).filter((a) => Math.abs(dot(a.dir, cam.d)) > 0.999).map((a) => ({ c: proj(cam, a.p), r: a.r }));
/** zkrácení lomené čáry o 1 mm listu na označených koncích (krátká čára zůstane celá) */
function shortEnds(pts: Vec2[], [a, b]: [boolean, boolean]): Vec2[] {
  const L = pts.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
  if (L < 4) return pts;
  const cut = (l: Vec2[]): Vec2[] => {
    let rest = 1;
    for (let i = 1; i < l.length; i++) {
      const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
      if (d > rest) return [[l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * rest) / d, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * rest) / d], ...l.slice(i)];
      rest -= d;
    }
    return l;
  };
  const p = a ? cut(pts) : pts;
  return b ? cut([...p].reverse()).reverse() : p;
}
/** čára pohledu na list; přesný oblouk se přenese (podobnost), u přerušeného pohledu (nestejnoměrné zkrácení) se zahodí */
function polyToSheet(v: Placed, pl: Poly, layer: Layer): Poly {
  const pts = pl.tan ? shortEnds(pl.pts.map((q) => toSheet(v, q)), pl.tan) : pl.pts.map((q) => toSheet(v, q));
  if (pl.tan) {
    const arc = pl.arc && !v.brk ? subArc(mapArc(pl.arc, (q) => toSheet(v, q), v.s), pts) : undefined;
    return { layer, pts, ...(arc ? { arc } : {}), ...(pl.width ? { width: pl.width } : {}), tan: pl.tan };
  }
  const w = pl.width ? { width: pl.width } : {}; // tenké čáry závitu (w26vykres/threads.ts)
  return pl.arc && !v.brk ? { layer, pts, arc: mapArc(pl.arc, (q) => toSheet(v, q), v.s), ...w } : { layer, pts, ...w };
}

/** kosinus a sinus otočení hlavního pohledu (přesné hodnoty – kamery zůstanou rovnoběžné s osami) */
const ROT_CS: Record<ViewRotation, [number, number]> = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1], 1000: [1, 0] };
const asRotation = (v: unknown): ViewRotation => (v === 90 || v === 180 || v === 270 || v === 1000 ? v : 0);
/**
 * Otočení vektoru kolem směru hlavního pohledu (osa k pozorovateli). Použité na kamery všech pohledů otočí obraz hlavního
 * pohledu na listu po směru hodin a ostatní pohledy zůstanou jeho průměty (půdorys = pohled shora na otočený hlavní pohled).
 */
function rotV(v: Vec3, rot: ViewRotation): Vec3 {
  if (rot === 1000) return [v[1] || 0, -v[0] || 0, v[2]]; // o −90° kolem Z: přední pohled = dosavadní levý
  if (!rot) return v;
  const [c, s] = ROT_CS[rot];
  const d = CAMS.front.d;
  const w = cross(d, v);
  const k = dot(d, v) * (1 - c);
  return [c * v[0] + s * w[0] + k * d[0] || 0, c * v[1] + s * w[1] + k * d[1] || 0, c * v[2] + s * w[2] + k * d[2] || 0];
}
/** kamera pohledu při daném otočení hlavního pohledu */
export const camOf = (key: ViewKey | "iso", rot: ViewRotation): Cam => (rot ? { d: rotV(CAMS[key].d, rot), x: rotV(CAMS[key].x, rot) } : CAMS[key]);

/**
 * Mezipaměť projekcí (HLR je nejdražší krok): pro totéž těleso a směr pohledu se počítá jen jednou a drží viditelné i skryté
 * hrany zároveň – zapnutí / vypnutí skrytých hran, změna listu, měřítka, razítka nebo kót už projekci znovu nespouští.
 * Klíčem je jen směr pohledu: pohled z téhož směru s jinak natočeným obrazem (otočení hlavního pohledu o 90° / 180° / 270°,
 * otočený půdorys = dřívější bokorys…) je otočením hotového obrazu v rovině, projekce se znovu nepočítá.
 * Skryté hrany se z výsledku HLR převádějí na čáry až při prvním použití.
 */
type ViewGeom = { vis: Vec2[][]; visEnts: ViewEnt[]; hid: Vec2[][] | null; hidEnts: ViewEnt[]; box: { x0: number; y0: number; w: number; h: number }; /** přesné oblouky čar `vis` / `hid` (stejné indexy; K5) */ visArcs?: (PolyArc | undefined)[]; hidArcs?: (PolyArc | undefined)[]; /** tečné hrany zvlášť (jen průmět rozdělený po druzích hran) */ tan?: Geo };
/** výsledek HLR jednoho směru: obraz pro první použitou vodorovnou osu `x` (+ jeho otočené kopie podle osy obrazu) */
type RawView = ViewGeom & { split?: true;  x: Vec3; up: Vec3; hiddenSrc: Projected | null; /** čáry už jsou bez zbytečných bodů */ thin?: { hid?: true }; /** skryté hrany byly zahozeny neupravené (nikdo je nechtěl) – při vyžádání se promítnou znovu */ dropped?: true; /** složený pohled velké sestavy – skryté hrany se dopočítají až na vyžádání */ big?: true; turned: Map<string, ViewGeom>; clip?: ClipBox | null };
const viewCache = new WeakMap<object, Map<string, RawView>>();
/** počet skutečně spuštěných projekcí (HLR) a řezů – pro testy mezipaměti a měření */
export const projectionStats = { hlr: 0, section: 0, /** velká sestava: díly, které poslední řez skutečně řezal */ sectionParts: 0 };

type Projected = r.Drawing | string[];
/** díl s mnoha průniky oblých ploch nebo s obrysem, který jádro nenajde: zakrytí podle sítě (w28motor/mesh-hide.ts) */
function quickHide(shape: r.Shape3D, cam: Cam, kernel?: () => r.Edge[]): ReturnType<typeof meshHide> | null {
  try {
    return wantsMeshHide(shape) || kernelMissesOutline(shape, cam, kernel) ? meshHide(shape, cam) : null;
  } catch (bug0) {
    noteBug(bug0, "drawing.quickHide");
    return null; // přesný výpočet jádra je pomalejší, ale výsledek dá
  }
}
function projected(shape: r.Shape3D, cam: Cam): { visible: Projected; hidden: Projected } {
  const camera = new r.ProjectionCamera([0, 0, 0], cam.d, cam.x);
  let hlr: PartHlr | undefined; // příprava společná otázce na obrys i průmětu
  try {
    const fast = quickHide(shape, cam, () => (hlr ??= partHlr(shape, camera)).outlines());
    if (!fast && hlr) return hlr.project();
    if (fast) return { visible: [...fast.visible, ...fast.tangent], hidden: fast.hidden };
  } catch {
    return edgePaths(shape, camera);
  } finally {
    hlr?.free();
  }
  try {
    return r.drawProjection(shape, camera);
  } catch {
    return edgePaths(shape, camera); // těleso bez skrytých hran (koule)
  }
}
function drawingPaths(d: Projected): string[] {
  if (Array.isArray(d)) return d;
  try {
    return (d.toSVGPaths() as unknown as (string | string[])[]).flat();
  } catch (bug0) {
    noteBug(bug0, "drawing.drawingPaths");
    return [];
  }
}
function pathsToGeometry(paths: string[], hidden: boolean, corner?: CornerAt): { lines: Vec2[][]; arcs: (PolyArc | undefined)[]; ents: ViewEnt[] } {
  const lines: Vec2[][] = [];
  const arcs: (PolyArc | undefined)[] = [];
  const ents: ViewEnt[] = [];
  for (const path of paths) {
    // přesné oblouky (K5 – A3): kruhový oblouk je samostatná čára s `arc`, export ho zapíše analyticky
    for (const pl of pathToPolys(path)) {
      lines.push(pl.pts);
      arcs.push(pl.arc);
    }
    try {
      ents.push(...pathToEntities(path, hidden, corner));
    } catch (bug0) {
      noteBug(bug0, "drawing.pathsToGeometry");
      /* rozpoznání hran nesmí výkres shodit – v pohledu jen nepůjde vybrat hranu / kružnici */
    }
  }
  return { lines, arcs, ents };
}
/**
 * Obálka tělesa v obrazu (průmět rohů přesného kvádru tělesa + tolerance zaokrouhlení výstupu projekce). HLR u volných ploch
 * (B-spline) občas vrátí obrysovou čáru, jejíž aproximace v bodě obratu obrysu „ustřelí“ mimo těleso – boky šnekového kola
 * (obálka šneku) mají v pohledu z boku obrys jako uzavřenou smyčku a čára z jejího konce vedla až stovky mm mimo kolo
 * (pohled pak měl nesmyslnou velikost, kóty celkových rozměrů z obrazu nesouhlasily). Mimo obálku tělesa v pohledu nic
 * být nemůže – takové úseky čar se odříznou; čáry uvnitř zůstávají beze změny.
 */
export type ClipBox = { x0: number; y0: number; x1: number; y1: number };
export function viewClip(shape: r.Shape3D, cam: Cam): ClipBox | null {
  try {
    const [lo, hi] = fastBounds(shape);
    if (![...lo, ...hi].every(Number.isFinite)) return null;
    const b: ClipBox = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let k = 0; k < 8; k++) {
      const [u, v] = proj(cam, [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]);
      b.x0 = Math.min(b.x0, u);
      b.x1 = Math.max(b.x1, u);
      b.y0 = Math.min(b.y0, v);
      b.y1 = Math.max(b.y1, v);
    }
    // výstup projekce je zaokrouhlen na 5 desetinných míst; víc přesahovat nesmí (kóty celkových rozměrů se berou z obrazu)
    const tol = 1e-4 + 1e-5 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    return { x0: b.x0 - tol, y0: b.y0 - tol, x1: b.x1 + tol, y1: b.y1 + tol };
  } catch (bug0) {
    noteBug(bug0, "drawing.viewClip");
    return null;
  }
}
const inClip = (b: ClipBox, p: Vec2) => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1;
/** úsečka ořezaná obdélníkem (Liang–Barsky); celá venku → null */
function clipSeg(a: Vec2, c: Vec2, b: ClipBox): [Vec2, Vec2] | null {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [[-dx, a[0] - b.x0], [dx, b.x1 - a[0]], [-dy, a[1] - b.y0], [dy, b.y1 - a[1]]] as [number, number][]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  const at = (t: number): Vec2 => (t === 0 ? a : t === 1 ? c : [a[0] + dx * t, a[1] + dy * t]);
  return [at(t0), at(t1)];
}
/** čáry, oblouky a entity obrazu bez částí mimo obálku tělesa (beze změny, když nic nevyčnívá) */
export function clipGeometry(g: { lines: Vec2[][]; arcs: (PolyArc | undefined)[]; ents: ViewEnt[] }, b: ClipBox | null | undefined) {
  if (!b || g.lines.every((pts) => pts.every((q) => inClip(b, q)))) return g;
  const lines: Vec2[][] = [];
  const arcs: (PolyArc | undefined)[] = [];
  g.lines.forEach((pts, i) => {
    if (pts.every((q) => inClip(b, q))) {
      lines.push(pts);
      arcs.push(g.arcs[i]);
      return;
    }
    let run: Vec2[] = [];
    const flush = () => {
      if (run.length >= 2) {
        lines.push(run);
        arcs.push(undefined);
      }
      run = [];
    };
    for (let k = 0; k + 1 < pts.length; k++) {
      const sg = clipSeg(pts[k], pts[k + 1], b);
      if (!sg) {
        flush();
        continue;
      }
      if (run.length && run[run.length - 1] === sg[0]) run.push(sg[1]);
      else {
        flush();
        run = [sg[0], sg[1]];
      }
      if (sg[1] !== pts[k + 1]) flush();
    }
    flush();
  });
  const ents = g.ents.filter((e) => (e.t === "line" ? inClip(b, e.a) && inClip(b, e.b) : [0, 0.5, 1].every((f) => inClip(b, [e.c[0] + e.r * Math.cos(e.a0 + e.da * f), e.c[1] + e.r * Math.sin(e.a0 + e.da * f)]))));
  return { lines, arcs, ents };
}
/** klíč směru (bez „-0“, zaokrouhlený – kamery otočených pohledů se počítají s přesností double) */
const dirKey = (v: Vec3) => v.map((x) => k3(x, 9)).join(",");
const viewKey = (cam: Cam, split: boolean): string => (split ? `${dirKey(cam.d)}|t` : dirKey(cam.d));
/** `hidden` = velká sestava: skryté hrany dílů budou potřeba – převedou se hned, jádro si je nedrží (VE28-10) */
function rawView(shape: r.Shape3D, cam: Cam, split = false, hidden = false): RawView {
  let m = viewCache.get(shape);
  if (!m) viewCache.set(shape, (m = new Map()));
  const ck = viewKey(cam, split);
  let v = m.get(ck);
  // velká sestava: průměty dílů složené podle viditelnosti (vlna 27 – w27velky/view.ts), ne jeden výpočet přes všechna tělesa
  const big = v ? null : bigView(shape, cam, split ? partSharp : partView, false, hidden);
  if (big) {
    const tan = split ? bigView(shape, cam, partTangent, false, hidden)?.vis : undefined;
    dropScene();
    v = { vis: big.vis.lines, visArcs: big.vis.arcs, visEnts: big.vis.ents, hiddenSrc: null, big: true, hid: null, hidEnts: [], box: boxWith(big.vis, tan), x: cam.x, up: upOf(cam), turned: new Map(), ...(split ? { split, tan } : {}) };
    m.set(ck, v);
  }
  if (!v && split) {
    projectionStats.hlr++;
    const p = quickHide(shape, cam) ?? splitPaths(shape, new r.ProjectionCamera([0, 0, 0], cam.d, cam.x));
    const clip = viewClip(shape, cam);
    const g = dropSeams(clipGeometry(pathsToGeometry(p.visible, false, cornersIn(shape, cam)), clip), cam);
    const tan = offOutline(dropSeams(clipGeometry(pathsToGeometry(p.tangent, false, cornersIn(shape, cam)), clip), cam), g.lines);
    v = { vis: g.lines, visArcs: g.arcs, visEnts: g.ents, hiddenSrc: p.hidden, hid: null, hidEnts: [], box: boxWith(g, tan), x: cam.x, up: upOf(cam), turned: new Map(), clip, split, tan };
    m.set(ck, v);
  }
  if (!v) {
    projectionStats.hlr++;
    const p = projected(shape, cam);
    const clip = viewClip(shape, cam);
    const g = dropSeams(clipGeometry(pathsToGeometry(drawingPaths(p.visible), false, cornersIn(shape, cam)), clip), cam);
    v = { vis: g.lines, visArcs: g.arcs, visEnts: g.ents, hiddenSrc: p.hidden, hid: null, hidEnts: [], box: extentExact(g.lines, g.ents), x: cam.x, up: upOf(cam), turned: new Map(), clip };
    m.set(ck, v);
  }
  return v;
}
/** tečné hrany bez těch, které v obraze splývají s obrysem (konec zaoblení viděný z boku), a bez hran viděných po délce (bod) */
function offOutline(g: Geo, outline: Vec2[][]): Geo {
  const near = (q: Vec2) =>
    outline.some((l) =>
      l.some((b, i) => {
        if (!i) return false;
        const a = l[i - 1];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t) < 0.02;
      }),
    );
  const keep = g.lines.map((l) => {
    if (l.every((q) => Math.hypot(q[0] - l[0][0], q[1] - l[0][1]) < 1e-3)) return false;
    const mid: Vec2 = l.length > 2 ? l[Math.floor(l.length / 2)] : [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2];
    return ![l[0], mid, l[l.length - 1]].every(near);
  });
  return { lines: g.lines.filter((_, i) => keep[i]), arcs: g.arcs.filter((_, i) => keep[i]), ents: g.ents };
}
/** obálka pohledu s tečnými hranami – jejich vypnutí nesmí pohledem na listu pohnout */
const boxWith = (g: Geo, tan?: Geo) => (tan ? extentExact([...g.lines, ...tan.lines], [...g.ents, ...tan.ents]) : extentExact(g.lines, g.ents));
/** otočení obrazu v rovině: (u, v) → (a·u − b·v, b·u + a·v) */
const turn2 = (a: number, b: number) => (q: Vec2): Vec2 => [a * q[0] - b * q[1] || 0, b * q[0] + a * q[1] || 0];
function turnEnts(ents: ViewEnt[], a: number, b: number): ViewEnt[] {
  const f = turn2(a, b);
  const th = Math.atan2(b, a);
  return ents.map((e) => (e.t === "line" ? { ...e, a: f(e.a), b: f(e.b) } : { ...e, c: f(e.c), a0: e.a0 + th }));
}
/** obraz pro kameru `cam` (týž směr jako `raw`, případně jinak natočená osa x) */
function viewGeom(raw: RawView, cam: Cam): ViewGeom {
  // x = a·x₀ + b·up₀ → obraz se otočí o úhel atan2(b, a) (osa v obrazu míří dolů: v = −p·up)
  const a = dot(cam.x, raw.x);
  const b = dot(cam.x, raw.up);
  if (Math.abs(a - 1) < 1e-12) return raw;
  const k = `${k3(a, 9)},${k3(b, 9)}`;
  let g = raw.turned.get(k);
  if (!g) {
    const f = turn2(a, b);
    const vis = raw.vis.map((l) => l.map(f));
    const visEnts = turnEnts(raw.visEnts, a, b);
    const th = Math.atan2(b, a);
    g = { vis, visArcs: raw.visArcs?.map((x) => (x ? mapArc(x, f, 1, th) : undefined)), visEnts, hid: null, hidEnts: [], box: extentExact(vis, visEnts) };
    if (raw.tan) {
      g.tan = { lines: raw.tan.lines.map((l) => l.map(f)), arcs: raw.tan.arcs.map((x) => (x ? mapArc(x, f, 1, th) : undefined)), ents: turnEnts(raw.tan.ents, a, b) };
      g.box = boxWith({ lines: vis, arcs: [], ents: visEnts }, g.tan);
    }
    raw.turned.set(k, g);
  }
  if (raw.hid && !g.hid) {
    const f = turn2(a, b);
    g.hid = raw.hid.map((l) => l.map(f));
    g.hidArcs = raw.hidArcs?.map((x) => (x ? mapArc(x, f, 1, Math.atan2(b, a)) : undefined));
    g.hidEnts = turnEnts(raw.hidEnts, a, b);
    if (!g.vis.length) g.box = extentOf(g.hid);
  }
  return g;
}
/** skryté hrany pohledu – až při prvním použití */
function hiddenGeom(raw: RawView, shape: r.Shape3D): void {
  if (raw.hid) return;
  const cam: Cam = { d: cross(raw.up, raw.x).map((q) => -q || 0) as Vec3, x: raw.x };
  const big = raw.big ? bigView(shape, cam, raw.split ? partSharp : partView, true)?.hid : null;
  if (raw.dropped) {
    projectionStats.hlr++;
    raw.hiddenSrc = raw.split ? (quickHide(shape, cam) ?? splitPaths(shape, new r.ProjectionCamera([0, 0, 0], cam.d, cam.x))).hidden : projected(shape, cam).hidden;
    raw.dropped = undefined;
  }
  const g = big ?? (raw.hiddenSrc ? dropSeams(clipGeometry(pathsToGeometry(drawingPaths(raw.hiddenSrc), true, cornersIn(shape, cam)), raw.clip), cam) : { lines: [], arcs: [], ents: [] });
  raw.hid = g.lines;
  raw.hidArcs = g.arcs;
  raw.hidEnts = g.ents;
  raw.hiddenSrc = null;
  if (!raw.vis.length) raw.box = extentOf(raw.hid);
}
/**
 * VE28-10: průmět dílu velké sestavy bez zbytečných bodů. Hrana lopatky má v průmětu stovky bodů (12 na každý úsek křivky) a na
 * tvar jich stačí patnáct; list rotoru s 550 lopatkami tak držel 700 MB čar a každá kontrola listu je procházela znovu.
 * Odchylka nejvýš 1/20 000 velikosti sestavy a nejvýš 0,05 mm (parts.ts); oblouky a hrany pro kóty zůstávají přesné.
 */
function thinView(raw: RawView, tol: number): void {
  if (raw.thin && (raw.thin.hid || !raw.hid)) return;
  const lines = (l: Vec2[][], arcs?: (PolyArc | undefined)[]) => l.map((p, i) => (arcs?.[i] || p.length < 4 ? p : thinLine(p, tol)));
  if (!raw.thin) {
    raw.thin = {};
    raw.vis = lines(raw.vis, raw.visArcs);
    if (raw.tan) raw.tan = { ...raw.tan, lines: lines(raw.tan.lines, raw.tan.arcs) };
  }
  if (!raw.hid) return;
  raw.hid = lines(raw.hid, raw.hidArcs);
  raw.thin.hid = true;
}
const NO_GEO: Geo = { lines: [], arcs: [], ents: [] };
/** průmět jednoho dílu velké sestavy (mezipaměť projekcí podle dílu a směru) */
const partOf =
  (what: "all" | "sharp" | "tan"): PartView =>
  (shape, cam, hidden, tol, soon) => {
    allowMeshError(shape, 2 * tol);
    const raw = rawView(shape, cam, what !== "all");
    if (hidden || soon) hiddenGeom(raw, shape);
    else if (raw.hiddenSrc) {
      // stovky natočených dílů: neupravené hrany v jádře by držely stovky MB jen pro případ, že je někdo bude chtít
      raw.hiddenSrc = null;
      raw.dropped = true;
    }
    thinView(raw, tol);
    const g = viewGeom(raw, cam);
    if (what === "tan") return { vis: g.tan ?? NO_GEO, hid: null, rest: null };
    const arcs = (a: ViewGeom["visArcs"], n: number) => a ?? new Array<undefined>(n).fill(undefined);
    return { vis: { lines: g.vis, arcs: arcs(g.visArcs, g.vis.length), ents: g.visEnts }, hid: hidden ? { lines: g.hid ?? [], arcs: arcs(g.hidArcs, g.hid?.length ?? 0), ents: g.hidEnts } : null, rest: g.tan ?? NO_GEO };
  };
const partView = partOf("all");
const partSharp = partOf("sharp");
const partTangent = partOf("tan");
/** po kolika nových průmětech dílů dostane jádro prostor uklidit */
const WARM_BREATH = 12;
/**
 * VE28-10: průměty dílů velké sestavy předem, s oddechy. List se počítá v jednom kuse a tisíce drobných objektů jádra i obalu JS
 * z promítání se uvolní, až když výpočet pustí ke slovu úklid – rotor s 550 natočenými lopatkami tak držel přes 4 GB. Průměty
 * zůstanou v mezipaměti a `makeDrawing` je jen složí; výsledek je týž, jako kdyby se předem nic nepočítalo.
 */
export async function warmViews(shape: r.Shape3D, options: Partial<DrawingOptions> = {}, comps?: DrawingMeta["components"]): Promise<void> {
  if (tapeReplay(shape) || options.techOnly || options.bomOnly) return;
  const occ = occsOf(shape);
  if (!occ) return;
  const opts: DrawingOptions = { ...defaultDrawingOptions, ...options, views: { ...defaultDrawingOptions.views, ...(options.views ?? {}) } };
  const rot = asRotation(opts.rotation);
  type Job = { cam: Cam; hidden: boolean; split: boolean; /** výskyty řezu – teprve po ostatních pohledech, než se řeže, jádro uklidí */ of?: () => r.Shape3D | undefined };
  const jobs: Job[] = ISO_KEYS.filter((k) => opts.views[k]).map((k) => ({ cam: camOf(k, rot), hidden: opts.viewOpts?.[k]?.hidden ?? (opts.hidden && (opts.hiddenInSections === true || !opts.brokenOut?.some((b) => b.view === k))), split: !!opts.viewOpts?.[k]?.tangent }));
  if (opts.section) {
    const sec = absoluteSection(opts.section);
    const cam = sectionCam(sec.plane, rot, sec.flip);
    const show = opts.viewOpts?.section ?? (opts.sectionIn ? opts.viewOpts?.[opts.sectionIn] : undefined);
    jobs.push({ cam, hidden: !!show?.hidden, split: !!show?.tangent, of: () => sectionCut(shape, sec.plane, sec.offset, cam, sec.kind === "half" ? circlesOf(shape) : null, uncutFor(shape, comps))?.cut });
  }
  if (opts.views.iso && !opts.isoView?.explode) jobs.push({ cam: isoCam(opts.isoView), hidden: opts.isoView?.style === "hidden", split: !!opts.viewOpts?.iso?.tangent });
  let done = projectionStats.hlr;
  for (const j of jobs) {
    let list: Occ[] | null = occ;
    let body = shape;
    let dark: (i: number) => boolean = () => false;
    try {
      if (j.of) list = (body = j.of() ?? shape) === shape ? null : occsOf(body);
      // součást celá zakrytá jinými se nepromítá vůbec (skryté hrany ji ale potřebují)
      if (viewCache.get(body)?.has(viewKey(j.cam, j.split))) continue; // složený z minula (další list, jiné měřítko)
      if (list && !j.hidden) dark = sceneOf(list, j.cam, false).dark;
    } catch (bug0) {
      noteBug(bug0, "drawing.warmViews");
      continue; // totéž potká list a ohlásí to s pohledem
    }
    for (const [i, o] of (list ?? []).entries()) {
      if (dark(i)) continue;
      drawStep("view", i, list!.length);
      try {
        (j.split ? partSharp : partView)(o.part.local, { d: toLocal(o, j.cam.d), x: toLocal(o, j.cam.x) }, false, o.part.line ?? 0, j.hidden);
      } catch (bug0) {
        noteBug(bug0, "drawing.warmViews"); // totéž potká list a ohlásí to s pohledem
      }
      if (projectionStats.hlr - done < WARM_BREATH) continue;
      done = projectionStats.hlr;
      await breatheNow();
    }
    // složený pohled hned: zakrývání se počítá jednou a paměť scény se uvolní před dalším pohledem
    if (!list) continue;
    try {
      rawView(body, j.cam, j.split, j.hidden);
    } catch (bug0) {
      noteBug(bug0, "drawing.warmViews");
    }
    await breatheNow();
  }
}
/** `tangent`: tečné hrany tenkou čarou / nekreslit (skryté tečné hrany se pak nekreslí); bez hodnoty jako obrys */
export function projectView(shape: r.Shape3D, key: string, cam: Cam, withHidden: boolean, layer: Layer = "visible", tangent?: TangentMode): View {
  // hrany jen tohoto pohledu mají v záznamu vlastní klíč; bez nich zůstává stejný (soubory pohledů ukázek)
  return taped(shape, `view|${key}|${dirKey(cam.d)}|${dirKey(cam.x)}|${withHidden ? "h" : ""}|${layer}${tangent ? `|${tangent}` : ""}`, () => viewOf(shape, key, cam, withHidden, layer, tangent));
}
function viewOf(shape: r.Shape3D, key: string, cam: Cam, withHidden: boolean, layer: Layer, tangent?: TangentMode): View {
  const raw = rawView(shape, cam, !!tangent, withHidden);
  if (withHidden) hiddenGeom(raw, shape);
  const geo = viewGeom(raw, cam);
  const arcOf = (a: PolyArc | undefined) => (a ? { arc: a } : {});
  const polys: Poly[] = geo.vis.map((pts, i) => ({ pts, layer, ...arcOf(geo.visArcs?.[i]) }));
  const tan = tangent === "thin" ? geo.tan : undefined;
  if (tan) {
    // konec, na který navazuje další tečná hrana, zůstane; ostatní končí 1 mm před obrysem
    const ends = tan.lines.map((l) => [l[0], l[l.length - 1]]);
    const free = (q: Vec2, i: number, k: number) => !ends.some((e, j) => e.some((p, n) => (j !== i || n !== k) && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3));
    tan.lines.forEach((pts, i) => polys.push({ pts, layer: "thin", width: 0.25, ...arcOf(tan.arcs[i]), tan: [free(ends[i][0], i, 0), free(ends[i][1], i, 1)] }));
  }
  if (withHidden) (geo.hid ?? []).forEach((pts, i) => polys.push({ pts, layer: "hidden", ...arcOf(geo.hidArcs?.[i]) }));
  // izometrie (tenká čára) se nekótuje
  const seen = tan ? [...geo.visEnts, ...tan.ents] : geo.visEnts;
  const ents = layer === "visible" ? (withHidden ? [...seen, ...geo.hidEnts] : seen) : [];
  return { key, cam, polys, ents, ...geo.box };
}
const extentOf = (lines: Vec2[][]) => extent(lines.map((pts) => ({ pts, layer: "visible" as Layer })));
/**
 * Obálka pohledu z přesné geometrie (A1): k bodům segmentované projekce se přidají extrémy oblouků (úhly 0, 90, 180, 270°
 * v rozsahu oblouku) – vrchol oblouku R250 mezi vzorky dřív zkrátil celkovou kótu o průhyb tětivy (41,55 místo 42,000).
 */
export function extentExact(lines: Vec2[][], ents: readonly ViewEnt[]) {
  const b = extentOf(lines);
  if (!(b.w > 0 || b.h > 0)) return b;
  let x0 = b.x0,
    y0 = b.y0,
    x1 = b.x0 + b.w,
    y1 = b.y0 + b.h;
  const tol = 1; // jen oblouky, které obálku tvoří (vzorky blízko okraje) – ne pomocné kružnice daleko uvnitř
  for (const e of ents) {
    if (e.t !== "arc") continue;
    const lo = Math.min(e.a0, e.a0 + e.da);
    const hi = Math.max(e.a0, e.a0 + e.da);
    for (let k = Math.ceil(lo / (Math.PI / 2)); k * (Math.PI / 2) <= hi + 1e-12; k++) {
      const t = k * (Math.PI / 2);
      const x = e.c[0] + e.r * Math.cos(t);
      const y = e.c[1] + e.r * Math.sin(t);
      if (x < x0 && x > x0 - tol) x0 = x;
      if (x > x1 && x < x1 + tol) x1 = x;
      if (y < y0 && y > y0 - tol) y0 = y;
      if (y > y1 && y < y1 + tol) y1 = y;
    }
  }
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

function extent(polys: Poly[]) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const pl of polys)
    for (const [x, y] of pl.pts) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  if (!Number.isFinite(x0)) return { x0: 0, y0: 0, w: 0, h: 0 };
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

// ---------------------------------------------------------------- kružnice (osy, průměry)

type Circle = { c: Vec3; r: number; a: Vec3; /** hrana ohraničuje válcovou plochu */ cyl: boolean; /** … vnitřní (konkávní) válcovou plochu = díru (materiál vně) */ hole?: boolean };

/** zaokrouhlení bez „-0“ (kvůli klíčům) */
const k3 = (v: number, d: number) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d);

function circleOf(e: r.Edge): Omit<Circle, "cyl"> | null {
  if (e.geomType !== "CIRCLE" || !e.isClosed) return null;
  const [p0, p1, p2] = edgePoints(e, [0, 1 / 3, 2 / 3]);
  const c = circumcenter(p0, p1, p2);
  if (!c) return null;
  const a = unit(cross(sub(p1, p0), sub(p2, p0)));
  // normalizace směru osy (kvůli seskupení)
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(a[i]) > Math.abs(a[m]) ? i : m), 0);
  return { c, r: len(sub(p0, c)), a: a[k] < 0 ? mul(a, -1) : a };
}

const circleKey = (c: Omit<Circle, "cyl">) => `${c.c.map((v) => k3(v, 3)).join()}|${k3(c.r, 3)}`;

const circleCache = new WeakMap<object, Circle[]>();
function circlesOf(shape: r.Shape3D): Circle[] {
  return taped(shape, "circles", () => circlesNow(shape));
}
function circlesNow(shape: r.Shape3D): Circle[] {
  const c = circleCache.get(shape);
  if (c) return c;
  // velká sestava: kružnice dílu se čtou jednou a přenesou se na jeho výskyty
  const out = occsOf(shape)?.flatMap((o) => {
    const [l, d] = perTurn(o, "circles", circlesOfRaw);
    return l.map((q) => ({ ...q, c: add(q.c, d) }));
  }) ?? circlesOfRaw(shape);
  circleCache.set(shape, out);
  return out;
}
/** rohy tělesa v pohledu: konce hran a krajní body kružnic viděných z boku; počítá se, až když se na ně kreslení zeptá */
function cornersIn(shape: r.Shape3D, cam: Cam): CornerAt {
  let pts: Vec2[] | null = null;
  return (p) => {
    if (!pts) {
      pts = [];
      for (const q of circlesOf(shape)) {
        const side = cross(q.a, cam.d);
        if (Math.hypot(...side) > 1 - 1e-6) pts.push(proj(cam, add(q.c, mul(side, q.r))), proj(cam, add(q.c, mul(side, -q.r))));
      }
      try {
        for (const e of shape.edges) pts.push(proj(cam, V(e.startPoint)), proj(cam, V(e.endPoint)));
      } catch (bug0) {
        noteBug(bug0, "drawing.cornersIn");
      }
    }
    return pts.some((q) => dist2(q, p) < 2e-3);
  };
}
/**
 * Je válcová plocha díra (konkávní – materiál vně, normála ven z materiálu míří k ose)? `c` / `a` = bod a směr osy.
 * Vnější válec (hřídel, osazení soustruženého dílu) má normálu od osy. Bez geometrie → null.
 */
function cylConcave(f: r.Face, c: Vec3, a: Vec3): boolean | null {
  try {
    const mid = V(f.pointOnSurface(0.5, 0.5));
    const n = V(f.normalAt(mid));
    const w = sub(mid, c);
    return dot(sub(w, mul(a, dot(w, a))), n) < 0;
  } catch (bug0) {
    noteBug(bug0, "drawing.cylConcave");
    return null;
  }
}

function circlesOfRaw(shape: r.Shape3D): Circle[] {
  const out: Circle[] = [];
  const onCyl = new Set<string>();
  const onHole = new Set<string>();
  try {
    for (const f of shape.faces) {
      if (f.geomType !== "CYLINDRE") continue;
      let concave: boolean | null | undefined;
      for (const e of f.edges) {
        try {
          const c = circleOf(e);
          if (!c) continue;
          onCyl.add(circleKey(c));
          if (concave === undefined) concave = cylConcave(f, c.c, c.a);
          if (concave) onHole.add(circleKey(c));
        } catch (bug0) {
          noteBug(bug0, "drawing.circlesOfRaw.2");
          /* bez geometrie */
        }
      }
    }
  } catch (bug0) {
    noteBug(bug0, "drawing.circlesOfRaw");
    /* plochy nedostupné */
  }
  let edges: r.Edge[] = [];
  try {
    edges = shape.edges;
  } catch {
    return out;
  }
  for (const e of edges) {
    try {
      const c = circleOf(e);
      if (c) out.push({ ...c, cyl: onCyl.has(circleKey(c)), hole: onHole.has(circleKey(c)) });
    } catch (bug0) {
      noteBug(bug0, "drawing.circlesOfRaw.3");
      /* hrana bez geometrie */
    }
  }
  // válcové plochy bez kruhových hran (díra vrtaná do kužele / tvarové plochy končí prostorovou křivkou): konce válce se doplní
  // jako kružnice na ose, aby díra dostala osu, kótu průměru i řádek v tabulce děr stejně jako díra v rovinné ploše
  const have = new Set(out.map(circleKey));
  for (const cy of fullCylinders(shape)) {
    for (const t of [cy.tmin, cy.tmax]) {
      const c = { c: add(cy.base, mul(cy.a, t)), r: cy.r, a: cy.a };
      const k = circleKey(c);
      if (have.has(k) || onCyl.has(k)) continue;
      have.add(k);
      out.push({ ...c, cyl: true, hole: cy.inner });
    }
  }
  return out;
}

type Cylinder = { a: Vec3; /** bod osy nejblíž počátku */ base: Vec3; r: number; tmin: number; tmax: number; /** vnitřní plocha = díra */ inner?: boolean };

/** Válcové plochy s úplným obvodem (360°; i složené ze dvou a více ploch téhož válce): osa, poloměr a rozsah podél osy. */
const cylsOf = new WeakMap<object, Cylinder[]>();
const faceBoxesOf = new WeakMap<object, [Vec3, Vec3][]>();
function fullCylinders(shape: r.Shape3D): Cylinder[] {
  const occ = occsOf(shape)?.flatMap(cylindersOf);
  if (occ) return occ;
  // chytré kóty zkouší desítky podob listu z téhož tělesa: válce a obálky ploch se z jádra čtou jednou (deska se stovkami děr)
  let l = cylsOf.get(shape);
  if (!l) cylsOf.set(shape, (l = fullCylindersRaw(shape)));
  return l.map((c) => ({ ...c }));
}
/** válce jednoho výskytu velké sestavy (čtou se jednou na díl) */
function cylindersOf(o: Occ): Cylinder[] {
  const [l, d] = perTurn(o, "cyls", fullCylindersRaw);
  return l.map((c) => {
    const s = dot(d, c.a);
    return { ...c, base: add(c.base, sub(d, mul(c.a, s))), tmin: c.tmin + s, tmax: c.tmax + s };
  });
}
function fullCylindersRaw(shape: r.Shape3D): Cylinder[] {
  type Part = Cylinder & { ang: number };
  const groups = new Map<string, Part[]>();
  let faces: r.Face[] = [];
  try {
    faces = shape.faces;
  } catch (bug0) {
    noteBug(bug0, "drawing.fullCylindersRaw");
    return [];
  }
  for (const f of faces) {
    try {
      if (f.geomType !== "CYLINDRE") continue;
      const b = f.UVBounds;
      const du = b.uMax - b.uMin;
      if (!(du > 1e-6) || !(Math.abs(b.vMax - b.vMin) > 1e-9)) continue;
      const P = (u: number, v: number) => V(f.pointOnSurface(u, v));
      const full = du >= TWO_PI - 1e-6;
      const p0 = P(0, 0);
      const p1 = P(full ? 1 / 3 : 0.5, 0);
      const p2 = P(full ? 2 / 3 : 1, 0);
      const c0 = circumcenter(p0, p1, p2);
      if (!c0) continue;
      let a = unit(sub(P(0, 1), p0));
      const k = [0, 1, 2].reduce((m, i) => (Math.abs(a[i]) > Math.abs(a[m]) ? i : m), 0);
      if (a[k] < 0) a = mul(a, -1);
      const t0 = dot(c0, a);
      const t1 = dot(P(0, 1), a);
      const base = sub(c0, mul(a, t0));
      const rad = len(sub(p0, c0));
      const key = `${a.map((v) => k3(v, 3)).join()}|${base.map((v) => k3(v, 2)).join()}|${k3(rad, 3)}`;
      const list = groups.get(key) ?? [];
      list.push({ a, base, r: rad, tmin: Math.min(t0, t1), tmax: Math.max(t0, t1), ang: du, inner: cylConcave(f, c0, a) === true });
      groups.set(key, list);
    } catch (bug0) {
      noteBug(bug0, "drawing.fullCylindersRaw.2");
      /* plocha bez geometrie */
    }
  }
  const out: Cylinder[] = [];
  for (const list of groups.values()) {
    // části téhož válce, které se podél osy překrývají, tvoří jeden válec – úplný je, když dají dohromady celý obvod
    list.sort((x, y) => x.tmin - y.tmin);
    let cur: Part | null = null;
    const flush = () => {
      if (cur && cur.ang >= TWO_PI - 1e-3) out.push({ a: cur.a, base: cur.base, r: cur.r, tmin: cur.tmin, tmax: cur.tmax, inner: cur.inner });
    };
    for (const p of list) {
      if (cur && p.tmin < cur.tmax - 1e-6) {
        cur.tmax = Math.max(cur.tmax, p.tmax);
        cur.ang += p.ang;
      } else {
        flush();
        cur = { ...p };
      }
    }
    flush();
  }
  return out;
}

function circumcenter(a: Vec3, b: Vec3, c: Vec3): Vec3 | null {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const n = cross(ab, ac);
  const n2 = dot(n, n);
  if (n2 < 1e-12) return null;
  const t1 = mul(cross(n, ab), dot(ac, ac));
  const t2 = mul(cross(ac, n), dot(ab, ab));
  return add(a, mul(add(t1, t2), 1 / (2 * n2)));
}

// ---------------------------------------------------------------- řez

const PLANE_N: Record<PlaneName, Vec3> = { XY: [0, 0, 1], XZ: [0, 1, 0], YZ: [1, 0, 0] };
/** kamera řezu a strana, ze které se materiál odebere (strana pozorovatele) */
const SECTION_CAM: Record<PlaneName, Cam> = {
  XZ: CAMS.front, // pozorovatel v −Y, odebírá se y < offset
  YZ: CAMS.left, // pozorovatel v −X, odebírá se x < offset
  XY: CAMS.top, // pozorovatel v +Z, odebírá se z > offset
};

/**
 * Kamera řezu při otočeném hlavním pohledu: směr pohledu určuje rovina řezu (v modelu), natočení obrazu se bere z pohledu,
 * který se po otočení dívá stejným směrem – řez tak zůstane průmětem hlavního pohledu.
 */
/** vlna 27: název základního pohledu do popisu – jen u pohledu mimo promítací mřížku (vlastní měřítko) */
const viewTitleOf = (k: string): string => (k === "front" ? tr("Zepředu") : ISO_KEYS.includes(k as ViewKey) ? tr(VIEW_LABEL[k as ViewKey]) : "");
/** vlna 27: částečný pohled – obsah pohledu ve výřezu a tenká vlnovka na hranách řezu obrazu; null = výřez je mimo pohled */
function cropView(v: View, c: Rect4): View | null {
  const f: Rect4 = [v.x0, v.y0, v.x0 + v.w, v.y0 + v.h];
  const b: Rect4 = [Math.max(c[0], f[0]), Math.max(c[1], f[1]), Math.min(c[2], f[2]), Math.min(c[3], f[3])];
  if (!(b[2] - b[0] > 1e-6 && b[3] - b[1] > 1e-6)) return null;
  const polys: Poly[] = v.polys.flatMap((pl) =>
    clipPolyRect(pl.pts, b).map((pts): Poly => {
      const a = pl.arc ? subArc(pl.arc, pts) : undefined;
      return { layer: pl.layer, pts, ...(pl.width ? { width: pl.width } : {}), ...(a ? { arc: a } : {}), ...(pl.tan ? { tan: pl.tan } : {}) };
    }),
  );
  const inB = (q: Vec2) => q[0] >= b[0] - 1e-6 && q[0] <= b[2] + 1e-6 && q[1] >= b[1] - 1e-6 && q[1] <= b[3] + 1e-6;
  const ents = v.ents.flatMap((e): ViewEnt[] => {
    if (e.t === "line") return clipPolyRect([e.a, e.b], b).map((p) => ({ ...e, a: p[0], b: p[p.length - 1] }));
    return Array.from({ length: 13 }, (_, i) => e.a0 + (e.da * i) / 12).every((t) => inB([e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)])) ? [e] : [];
  });
  for (const pts of cropEdges(b, f, 0.012 * Math.max(b[2] - b[0], b[3] - b[1]))) polys.push({ layer: "thin", pts });
  return { ...v, polys, ents, x0: b[0], y0: b[1], w: b[2] - b[0], h: b[3] - b[1] };
}
/** osy montáže rozložené sestavy jen tam, kde je nezakrývá díl (kratší než 1,5 mm listu se nekreslí) */
function seenTrails(e: ExplodedShape, p: Placed): [Vec3, Vec3][] {
  try {
    return visibleRuns(plainMesh(e.shape, Math.max(p.w, p.h) / 400, 0.3), p.cam, p, e.trails, 1.5 / p.s);
  } catch {
    return e.trails;
  }
}
/** vlna 27: stínovaný obraz ISO pohledu pod hranami */
function shadeIso(shape: r.Shape3D, p: Placed): Poly | null {
  try {
    const size = Math.max(p.w, p.h);
    const m = plainMesh(shape, size / 800, 0.2);
    const box = { x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s };
    return { layer: "thin", pts: [[box.x, box.y], [box.x + box.w, box.y + box.h]], img: { ...box, src: shadedPng(m, p.cam, p), shade: true } };
  } catch (bug0) {
    noteBug(bug0, "drawing.shadeIso");
    return null;
  }
}

function sectionCam(plane: PlaneName, rot: ViewRotation, flip = false): Cam {
  const c0 = SECTION_CAM[plane];
  const base: Cam = flip ? { d: mul(c0.d, -1), x: mul(c0.x, -1) } : c0;
  if (!rot) return base;
  for (const k of ISO_KEYS) {
    const c = camOf(k, rot);
    if (dot(c.d, base.d) > 0.999) return c;
  }
  return base;
}

/** dělicí přímka polovičního řezu v obraze (osa souměrnosti): `axis` 0 = svislá přímka u = c, 1 = vodorovná v = c */
type SplitLine = { axis: 0 | 1; c: number };
/** `loops` = obrysy řezných ploch po plochách (šrafují se po plochách – překrývající se tělesa se navzájem nevyruší) */
/**
 * `loopSolid[i]` = pořadí tělesa řezné plochy `loops[i]`, `solidBoxes[k]` = obálka tělesa k (svět) – šrafy po komponentách
 * sestavy (kolo 7, `drawing-section-hatch.ts`)
 */
type SectionData = { view: View; loops: FaceLoops; split?: SplitLine; loopSolid?: number[]; solidBoxes?: ([Vec3, Vec3] | null)[]; /** obrysy součástí, které se podélně neřežou (w26vykres/uncut.ts) */ whole?: { name: string; polys: Vec2[][] }[] };

/** Závity na válcích tvaru: dno slepé díry = plocha uvnitř válce na jeho konci (kužel hrotu, ploché dno). */
function threadsOn(shape: r.Shape3D, circles: Circle[], marks: ThreadMark[], asm: boolean) {
  const faceBoxes = (s: r.Shape3D) => {
    const l: [Vec3, Vec3][] = [];
    for (const f of s.faces) {
      try {
        if (f.geomType === "CONE" || f.geomType === "PLANE") l.push(f.boundingBox.bounds as [Vec3, Vec3]);
      } catch (bug0) {
        noteBug(bug0, "drawing.faceBoxes");
        /* plocha bez geometrie */
      }
    }
    return l;
  };
  const boxes = occsOf(shape)?.flatMap((o) => {
    const [l, d] = perTurn(o, "faces", faceBoxes);
    return l.map(([lo, hi]): [Vec3, Vec3] => [add(lo, d), add(hi, d)]);
  }) ?? faceBoxesOf.get(shape) ?? faceBoxes(shape);
  if (!occsOf(shape)) faceBoxesOf.set(shape, boxes);
  const bottom = (c: Cylinder, end: 0 | 1): boolean => {
    const q = add(c.base, mul(c.a, end ? c.tmax : c.tmin));
    return boxes.some(([lo, hi]) => {
      const m: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      const h: Vec3 = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
      const d = sub(m, q);
      const t = dot(d, c.a);
      const w = len(sub(d, mul(c.a, t)));
      const reach = Math.abs(h[0] * c.a[0]) + Math.abs(h[1] * c.a[1]) + Math.abs(h[2] * c.a[2]);
      // celá uvnitř průměru válce, navazuje na jeho konec a leží za ním
      return w < 0.05 * c.r && Math.max(...h) < 1.05 * c.r + 0.02 && Math.abs(Math.abs(t) - reach) < 0.03 + 0.02 * c.r && (end ? t : -t) > -0.03;
    });
  };
  return threadGeos(fullCylinders(shape), circles, marks, asm, bottom);
}

/** Osy, na kterých leží 3 a více různých průměrů (soustružený díl): směr, bod osy nejblíž počátku a počet kružnic. */
function turnedAxes(circles: Circle[]): { a: Vec3; base: Vec3; n: number }[] {
  const m = new Map<string, { a: Vec3; base: Vec3; n: number; radii: Set<string> }>();
  for (const c of circles) {
    const base = sub(c.c, mul(c.a, dot(c.c, c.a)));
    const k = `${c.a.map((v) => k3(v, 3)).join()}|${base.map((v) => k3(v, 2)).join()}`;
    const g = m.get(k) ?? { a: c.a, base, n: 0, radii: new Set<string>() };
    g.n++;
    g.radii.add((Math.round(c.r * 20) / 20).toFixed(2));
    m.set(k, g);
  }
  return [...m.values()].filter((g) => g.radii.size > 2).sort((x, y) => y.n - x.n);
}

const axisAligned = (v: Vec3) => v.filter((x) => Math.abs(x) > 1e-9).length === 1;

const sectionCache = new WeakMap<object, Map<string, SectionData | null>>();
/** těleso po odebrání části před rovinou řezu (podle odebírané oblasti) */
const cutCache = new WeakMap<object, Map<string, r.Shape3D>>();
/** hrany pohledu, které jde zapnout zvlášť */
type EdgeShow = Pick<ViewOpt, "hidden" | "tangent">;
function makeSection(shape: r.Shape3D, sec: SectionOpt, cam: Cam, circles: () => Circle[], springs: SpringMark[] = [], uncut?: Uncut, edges?: EdgeShow): SectionData | null {
  return taped(shape, `section|${short(sectionKey(sec, cam, springs, uncut, edges))}`, () => sectionNow(shape, sec, cam, circles, springs, uncut, edges));
}
function sectionKey(sec: SectionOpt, cam: Cam, springs: SpringMark[], uncut?: Uncut, edges?: EdgeShow): string {
  const sp = springs.map((q) => [...q.p, ...q.a, q.len, q.ri, q.ro].map((v) => v.toFixed(4)).join(",")).join(";");
  const e = `${edges?.hidden ? "h" : ""}${edges?.tangent ?? ""}`;
  return `${sec.plane}|${sec.offset}|${sec.kind === "half" ? "half" : "full"}|${cam.d.join(",")}|${cam.x.join(",")}|${sp}|${uncut?.sig ?? ""}${e ? `|${e}` : ""}`;
}
function sectionNow(shape: r.Shape3D, sec: SectionOpt, cam: Cam, circles: () => Circle[], springs: SpringMark[], uncut?: Uncut, edges?: EdgeShow): SectionData | null {
  let m = sectionCache.get(shape);
  if (!m) sectionCache.set(shape, (m = new Map()));
  const half = sec.kind === "half";
  const k = sectionKey(sec, cam, springs, uncut, edges);
  if (m.has(k)) return m.get(k) ?? null;
  projectionStats.section++;
  const s = makeSectionRaw(shape, sec.plane, sec.offset, cam, half ? circles() : null, springs, uncut, edges);
  m.set(k, s);
  return s;
}
/** těleso bez části před rovinou řezu (mezipaměť podle odebírané oblasti); null = rovina těleso mine */
function sectionCut(shape: r.Shape3D, plane: PlaneName, offset: number, cam: Cam, circles: Circle[] | null, uncut?: Uncut): { cut: r.Shape3D; k: number; pad: number; split?: SplitLine; planes: { n: Vec3; at: number }[] } | null {
  const n = PLANE_N[plane];
  const occ = occsOf(shape);
  const [[x0, y0, z0], [x1, y1, z1]] = shapeBox(shape);
  const pad = Math.hypot(x1 - x0, y1 - y0, z1 - z0) + 10;
  const lo: Vec3 = [x0 - pad, y0 - pad, z0 - pad];
  const hi: Vec3 = [x1 + pad, y1 + pad, z1 + pad];
  // odebíraná strana = strana pozorovatele (ve směru d)
  const viewerPositive = dot(cam.d, n) > 0;
  const k = n.indexOf(1);
  const bLo = [...lo] as Vec3;
  const bHi = [...hi] as Vec3;
  if (viewerPositive) bLo[k] = offset;
  else bHi[k] = offset;
  if (offset <= [x0, y0, z0][k] || offset >= [x1, y1, z1][k]) return null;
  let split: SplitLine | undefined;
  if (circles) {
    // poloviční řez: odebere se jen čtvrtina před rovinou řezu – vpravo od svislé osy souměrnosti, nebo pod vodorovnou
    const up = upOf(cam);
    const ax = turnedAxes(circles).find((g) => Math.abs(dot(g.a, n)) < 1e-6 && Math.abs(dot(g.base, n) - offset) < 1e-4 && axisAligned(g.a));
    const base: Vec3 = ax ? ax.base : [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const horizontal = ax ? Math.abs(dot(ax.a, cam.x)) > 0.5 : false;
    const m = horizontal ? mul(up, -1) : cam.x;
    const j = m.findIndex((v) => Math.abs(v) > 0.5);
    if (m[j] > 0) bLo[j] = base[j];
    else bHi[j] = base[j];
    split = horizontal ? { axis: 1, c: -dot(base, up) } : { axis: 0, c: dot(base, cam.x) };
  }
  // booleovská operace se pro tutéž odebíranou oblast nepočítá znovu (jiné natočení obrazu = jen otočení hotové projekce)
  let cuts = cutCache.get(shape);
  if (!cuts) cutCache.set(shape, (cuts = new Map()));
  const ck = `${bLo.join(",")}|${bHi.join(",")}|${uncut?.sig ?? ""}`;
  const planes = [{ n, at: offset }];
  let cut = cuts.get(ck);
  // po tělesech: složený tvar s překrývajícími se tělesy (pružina v sedle, druhé těleso v prvním) by jedna operace poškodila
  if (!cut) {
    // velká sestava: řeže se jen díl, kterým rovina prochází; celý před rovinou se vynechá, celý za ní zůstane
    let crossed = 0;
    const side = (i: number): boolean | "drop" | null => {
      drawStep("section", i, occ!.length);
      const [lo, hi] = occ![i].box;
      if (hi[k] <= bLo[k] || lo[k] >= bHi[k]) return true;
      if ([0, 1, 2].every((j) => lo[j] >= bLo[j] && hi[j] <= bHi[j])) return "drop";
      crossed++;
      return null;
    };
    const keep = occ ? (i: number) => side(i) ?? (uncut ? uncut.keep(i, planes) : false) : uncut && ((i: number) => uncut.keep(i, planes));
    cuts.set(ck, (cut = booleanEach(shape, r.makeBox(bLo, bHi) as r.Shape3D, "cut", keep, { lo: bLo, hi: bHi })));
    if (occ) occsOf(cut, occ);
    projectionStats.sectionParts = crossed;
  }
  return { cut, k, pad, split, planes };
}
/**
 * `circles` = kružnice tělesa pro poloviční řez (hledá se osa souměrnosti); null = celý řez. `springs` = obaly zjednodušených
 * pružin: jejich řezné plochy se nešrafují (ISO 2162-1 – zjednodušená pružina je i v řezu jen obrys a osy drátu).
 */
function makeSectionRaw(shape: r.Shape3D, plane: PlaneName, offset: number, cam: Cam, circles: Circle[] | null, springs: SpringMark[] = [], uncut?: Uncut, edges: EdgeShow = {}): SectionData | null {
  const n = PLANE_N[plane];
  const c0 = sectionCut(shape, plane, offset, cam, circles, uncut);
  if (!c0) return null;
  const { cut, split, planes } = c0;
  const view = projectView(cut, "section", cam, !!edges.hidden, "visible", edges.tangent);
  const faces = cutFacesOf(c0, n, offset, cam, springs);
  if (!faces) return null;
  if (split) {
    // hranice mezi polovinou pohledu a polovinou řezu se nekreslí obrysem – je jí osa souměrnosti (tenká čerchovaná)
    const line = split;
    view.polys = dropOnLine(view.polys, line);
    view.ents = view.ents.filter((e) => !(e.t === "line" && onLine(e.a, line) && onLine(e.b, line)));
  }
  const whole = uncut?.outlines(planes).map((o) => ({ name: o.name, polys: o.polys.map((l) => l.map((q) => proj(cam, q))) }));
  return { view, split, ...faces, ...(whole?.length ? { whole } : {}) };
}
const faceCache = new WeakMap<object, Map<string, FaceLoops | null>>();
/** řezné plochy tvaru bez promítání obrazu (žebra dílu – w26vykres/ribs.ts, rameno sestavy – w28vykresy2/strut-bodies.ts); tytéž plochy žeber potřebuje každé zkušební rozvržení listu, drží se proto podle řezu (MO28-105) */
function sectionFaces(shape: r.Shape3D, sec: SectionOpt, cam: Cam, circles: () => Circle[], springs: SpringMark[] = []): FaceLoops | null {
  let m = faceCache.get(shape);
  if (!m) faceCache.set(shape, (m = new Map()));
  const k = sectionKey(sec, cam, springs);
  let out = m.get(k);
  if (out === undefined) m.set(k, (out = sectionFacesNow(shape, sec, cam, circles, springs)));
  return out;
}
function sectionFacesNow(shape: r.Shape3D, sec: SectionOpt, cam: Cam, circles: () => Circle[], springs: SpringMark[]): FaceLoops | null {
  const c0 = sectionCut(shape, sec.plane, sec.offset, cam, sec.kind === "half" ? circles() : null);
  return (c0 && cutFacesOf(c0, PLANE_N[sec.plane], sec.offset, cam, springs)?.loops) ?? null;
}
/** řezné plochy tělesa s odebranou částí: obrysy v obraze a těleso, ke kterému patří; null = žádná */
function cutFacesOf({ cut, k, pad }: { cut: r.Shape3D; k: number; pad: number }, n: Vec3, offset: number, cam: Cam, springs: SpringMark[]): Pick<SectionData, "loops" | "loopSolid" | "solidBoxes"> | null {
  const loops: FaceLoops = [];
  const loopSolid: number[] = [];
  const tol = Math.max(1e-4, pad * 1e-6);
  let cutFaces = 0;
  // po tělesech (kolo 7): u sestavy dostane každá komponenta vlastní vzor šraf (ISO 128-50 – sousední díly se liší)
  let solids: r.Shape3D[] = [];
  try {
    solids = ((cut as unknown as { solids?: r.Shape3D[] }).solids ?? []) as r.Shape3D[];
  } catch {
    solids = [];
  }
  const cutOcc = occsOf(cut);
  // velká sestava: řezné plochy mají jen tělesa, která v rovině řezu začínají
  const inPlane = (i: number) => !cutOcc?.[i] || Math.min(Math.abs(cutOcc[i].box[0][k] - offset), Math.abs(cutOcc[i].box[1][k] - offset)) < tol * 10;
  const groups: [Iterable<r.Face>, number][] = solids.length > 1 ? solids.flatMap((sd, i) => (inPlane(i) ? [[sd.faces, i] as [Iterable<r.Face>, number]] : [])) : [[cut.faces, 0]];
  const solidBoxes: ([Vec3, Vec3] | null)[] = cutOcc ? cutOcc.map((o) => o.box) : (solids.length > 1 ? solids : [cut]).map((sd) => {
    try {
      return sd.boundingBox.bounds as [Vec3, Vec3];
    } catch (bug0) {
      noteBug(bug0, "drawing.solidBoxes");
      return null;
    }
  });
  for (const [faces, solidK] of groups)
  for (const f of faces) {
    try {
      if (f.geomType !== "PLANE" || !facing(f, n)) continue;
      const c = V(f.center);
      if (Math.abs(dot(c, n) - offset) > tol * 10) continue;
      const fn = V(f.normalAt([c[0], c[1], c[2]]));
      if (Math.abs(Math.abs(dot(fn, n)) - 1) > 1e-6) continue;
      cutFaces++;
      const face: Vec3[][] = [];
      for (const e of f.edges) {
        const nseg = e.geomType === "LINE" ? 1 : 40;
        face.push(edgeSteps(e, nseg));
      }
      if (springs.length && inSpringEnvelope(face.flat(), springs, tol * 10)) continue; // řez obalem pružiny: bez šraf
      if (face.length) {
        loops.push(face.map((pts) => pts.map((q) => proj(cam, q))));
        loopSolid.push(solidK);
      }
    } catch (bug0) {
      noteBug(bug0, "drawing.makeSectionRaw");
      /* plocha bez geometrie */
    }
  }
  return cutFaces ? { loops, loopSolid, solidBoxes } : null;
}

const onLine = (p: Vec2, l: SplitLine, tol = 1e-4) => Math.abs(p[l.axis] - l.c) < tol;
/** vynechá úseky lomených čar ležící na dělicí přímce polovičního řezu */
function dropOnLine(polys: Poly[], l: SplitLine): Poly[] {
  const out: Poly[] = [];
  for (const pl of polys) {
    if (pl.layer !== "visible" || !pl.pts.some((p) => onLine(p, l))) {
      out.push(pl);
      continue;
    }
    let cur: Vec2[] = [pl.pts[0]];
    for (let i = 1; i < pl.pts.length; i++) {
      if (onLine(pl.pts[i - 1], l) && onLine(pl.pts[i], l)) {
        if (cur.length > 1) out.push({ ...pl, pts: cur });
        cur = [pl.pts[i]];
      } else cur.push(pl.pts[i]);
    }
    if (cur.length > 1) out.push({ ...pl, pts: cur });
  }
  return out;
}

/** Šrafování 45° (ISO 128-50) – sudo-lichým pravidlem přes úsečky obrysu, v souřadnicích listu. */
export function hatch(segsPolys: Vec2[][], spacing = 2.5, angleDeg = 45): Vec2[][] {
  const a = (angleDeg * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  // otočit tak, aby šrafy byly vodorovné
  const rot = ([x, y]: Vec2): Vec2 => [x * ca + y * sa, -x * sa + y * ca];
  const unrot = ([x, y]: Vec2): Vec2 => [x * ca - y * sa, x * sa + y * ca];
  const segs: [Vec2, Vec2][] = [];
  let ymin = Infinity,
    ymax = -Infinity;
  for (const pl of segsPolys)
    for (let i = 1; i < pl.length; i++) {
      const p = rot(pl[i - 1]);
      const q = rot(pl[i]);
      segs.push([p, q]);
      ymin = Math.min(ymin, p[1], q[1]);
      ymax = Math.max(ymax, p[1], q[1]);
    }
  const out: Vec2[][] = [];
  if (!segs.length) return out;
  const start = Math.ceil(ymin / spacing) * spacing;
  for (let y = start; y <= ymax; y += spacing) {
    const xs: number[] = [];
    for (const [p, q] of segs) {
      if ((p[1] <= y && q[1] > y) || (q[1] <= y && p[1] > y)) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1e-6) out.push([unrot([xs[i], y]), unrot([xs[i + 1], y])]);
  }
  return out;
}

// ---------------------------------------------------------------- formát čísel

// vlna 26 (M1): bez oddělovače tisíců jako ostatní kóty – „3 225,25“ četla kontrola listu jako 3 a sestava nad 1 m nešla exportovat (EN „1,501.93“)
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString(cadLocale(), { useGrouping: false });

// ---------------------------------------------------------------- hlavní funkce

const ISO_KEYS: ViewKey[] = ["front", "top", "left", "right", "back", "bottom"];
type Slot = "center" | "above" | "below" | "left" | "right" | "far";

function slotOf(key: ViewKey, projection: "E" | "A"): Slot {
  if (key === "front") return "center";
  if (key === "back") return "far";
  if (projection === "E") return ({ top: "below", bottom: "above", left: "right", right: "left" } as const)[key];
  return ({ top: "above", bottom: "below", left: "left", right: "right" } as const)[key];
}

const M_LEFT = 20; // ISO 5457: okraj pro vazbu
/** izometrie nejvýš v tomto zlomku měřítka listu (C7) */
const ISO_SCALE = 0.5;
const M = 10;
const TB = { w: 180, h: 38 };
let GAP = 24; // mezera mezi pohledy (místo pro kóty); chytré kóty ji zvětší (opts.dimRoom)
const DIM_ROOM = 14;
/** řada kót průměrů vedle pohledu: odstup první kótovací čáry od obrysu, rozteč čar a nejvyšší počet kót [mm listu] */
const STACK_BASE = 9;
const STACK_PITCH = 6.5;
const STACK_MAX = 16;

type Side = "l" | "t" | "r" | "b";
type Pad = Record<Side, number>;
type Rect = { x: number; y: number; w: number; h: number };
const noPad = (): Pad => ({ l: 0, t: 0, r: 0, b: 0 });
const atLeast = (p: Pad, min: number): Pad => ({ l: Math.max(p.l, min), t: Math.max(p.t, min), r: Math.max(p.r, min), b: Math.max(p.b, min) });
const inflate = (q: Rect, p: Pad): Rect => ({ x: q.x - p.l, y: q.y - p.t, w: q.w + p.l + p.r, h: q.h + p.t + p.b });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;
const inside = (a: Rect, b: Rect) => a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6;
function boundsOf(rects: Rect[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const q of rects) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x + q.w);
    y1 = Math.max(y1, q.y + q.h);
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
}

/** pohled v mřížce promítání: sloupec (0 vlevo · 1 hlavní · 2 vpravo · 3+ další), řádek (0 nad · 1 hlavní · 2 pod) a místo na kóty vedle něj */
type Cell = { v: View; col: number; row: number; pad: Pad };
const SLOT_CELL: Record<Exclude<Slot, "far">, [number, number]> = { center: [1, 1], above: [1, 0], below: [1, 2], left: [0, 1], right: [2, 1] };

/**
 * Polohy sloupců a řádků mřížky pohledů [mm listu, od levého horního rohu prvního pohledu]. Mezi sousedními sloupci / řádky
 * je mezera GAP; kde vedle pohledu leží řada kót (pad) a v témže řádku / sloupci za ní následuje další pohled, mezera se zvětší.
 * Řada kót, za kterou žádný pohled není, mezeru nezvětšuje – využije volné pole mřížky nebo okraj listu.
 */
function gridLayout(cells: Cell[], s: number) {
  const axis = (pos: (c: Cell) => number, other: (c: Cell) => number, size: (c: Cell) => number, before: Side, after: Side) => {
    const idx = [...new Set(cells.map(pos))].sort((a, b) => a - b);
    const body = new Map<number, number>();
    for (const c of cells) body.set(pos(c), Math.max(body.get(pos(c)) ?? 0, size(c) * s));
    const at = new Map<number, number>();
    idx.forEach((j, n) => {
      let p = 0;
      for (let m = 0; m < n; m++) {
        const i = idx[m];
        let need = m === n - 1 ? GAP : -Infinity;
        for (const a of cells) {
          if (pos(a) !== i) continue;
          const b = cells.find((q) => other(q) === other(a) && pos(q) === j);
          if (!b || cells.some((q) => other(q) === other(a) && pos(q) > i && pos(q) < j)) continue;
          if (a.pad[after] + b.pad[before] > 0) need = Math.max(need, a.pad[after] + b.pad[before] + 8);
        }
        if (need > -Infinity) p = Math.max(p, at.get(i)! + body.get(i)! + need);
      }
      at.set(j, p);
    });
    return { at, body };
  };
  const cx = axis((c) => c.col, (c) => c.row, (c) => c.v.w, "l", "r");
  const cy = axis((c) => c.row, (c) => c.col, (c) => c.v.h, "t", "b");
  const rectOf = (c: Cell): Rect => ({ x: cx.at.get(c.col)! + (cx.body.get(c.col)! - c.v.w * s) / 2, y: cy.at.get(c.row)! + (cy.body.get(c.row)! - c.v.h * s) / 2, w: c.v.w * s, h: c.v.h * s });
  return { rectOf };
}

/**
 * Volné místo pro obdélník w × h uvnitř `bounds`, které nepřekrývá žádný z obsazených obdélníků. Zkouší se polohy přisazené
 * k okrajům a k obsazeným obdélníkům (a zadané zarovnané polohy `ys`); vybere se ta s nejnižším skóre. Null = nevejde se.
 */
function findSpot(bounds: Rect, occupied: Rect[], w: number, h: number, score: (x: number, y: number) => number, ys: number[] = []): Vec2 | null {
  const gap = 4;
  const xs = new Set<number>([bounds.x, bounds.x + bounds.w - w]);
  const yc = new Set<number>([bounds.y, bounds.y + bounds.h - h, ...ys]);
  for (const o of occupied) {
    xs.add(o.x + o.w + gap);
    xs.add(o.x);
    xs.add(o.x - w - gap);
    yc.add(o.y + o.h + gap);
    yc.add(o.y);
    yc.add(o.y - h - gap);
  }
  let best: Vec2 | null = null;
  let bs = Infinity;
  for (const x of xs)
    for (const y of yc) {
      const q: Rect = { x, y, w, h };
      if (!inside(q, bounds) || occupied.some((o) => overlaps(q, o))) continue;
      const sc = score(x, y);
      if (sc < bs) {
        bs = sc;
        best = [x, y];
      }
    }
  return best;
}

/** Největší volný obdélník pro obraz s poměrem stran iw × ih (izometrie): vrací místo a měřítko (nejvýš `maxScale`). */
function largestFree(bounds: Rect, occupied: Rect[], iw: number, ih: number, maxScale: number): (Rect & { s: number }) | null {
  const gap = 6;
  const xs = [bounds.x, ...occupied.map((o) => o.x + o.w + gap)];
  const ys = [bounds.y, ...occupied.map((o) => o.y + o.h + gap)];
  const right = bounds.x + bounds.w;
  const bottom = bounds.y + bounds.h;
  let best: (Rect & { s: number }) | null = null;
  for (const x0 of xs)
    for (const y0 of ys) {
      if (x0 >= right - 25 || y0 >= bottom - 25) continue;
      const x1s = [right, ...occupied.filter((o) => o.x - gap > x0 + 25).map((o) => o.x - gap)];
      for (const x1 of x1s) {
        if (x1 > right) continue;
        let y1 = bottom;
        let ok = true;
        for (const o of occupied) {
          if (o.x >= x1 - 1e-6 || o.x + o.w <= x0 + 1e-6) continue; // mimo vodorovný rozsah
          if (o.y + o.h <= y0 + 1e-6) continue; // nad
          if (o.y <= y0 + gap) {
            ok = false;
            break;
          }
          y1 = Math.min(y1, o.y - gap);
        }
        if (!ok) continue;
        const w = x1 - x0;
        const h = y1 - y0;
        if (w < 25 || h < 25) continue;
        const s = Math.min(maxScale, (w * 0.9) / iw, (h * 0.9) / ih);
        if (!best || s > best.s + 1e-9 || (Math.abs(s - best.s) <= 1e-9 && w * h > best.w * best.h)) best = { x: x0, y: y0, w, h, s };
      }
    }
  return best;
}

/** pohled mimo mřížku promítání (řez, který se do řady nevešel, pohled jiného modelu): hledá se pro něj volné místo na listu */
type Extra = { v: View; pad: Pad; /** "auto" = měřítko listu nebo nejbližší menší, při kterém se pohled vejde */ scale: "auto" | number; name?: string; alignMain?: boolean; /** pomocný pohled / řez lomenou čarou – zarovnání s rodičovským pohledem */ xv?: ExtraViewData };
type Item = { v: View; pad: Pad; s: number; rect: Rect; grid: boolean; name?: string; lost?: boolean };

/**
 * Osa souřadnic (0–2), kolem které je obálka sestavy kruhová, měří-li kóta ve směru `w` její průměr; jinak −1. Kruhová je, jen
 * když ji tvoří skutečná kružnice modelu na středu obálky a oba rozměry kolmo na osu jsou stejné (ne zaoblený konec táhla).
 */
function roundEnvelope(circles: readonly Circle[], boxes: readonly [Vec3, Vec3][], w: Vec3): number {
  const i = w.findIndex((x) => Math.abs(x) > 1 - 1e-6);
  if (i < 0 || !boxes.length) return -1;
  const lo = [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b[0][k])));
  const hi = [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b[1][k])));
  const R = (hi[i] - lo[i]) / 2;
  const tol = 1e-4 * R + 1e-3;
  for (const k of [0, 1, 2]) {
    const j = 3 - i - k;
    if (k === i || Math.abs((hi[j] - lo[j]) / 2 - R) > tol) continue;
    if (circles.some((c) => Math.abs(c.r - R) <= tol && Math.abs(c.a[k]) > 1 - 1e-6 && [i, j].every((n) => Math.abs(c.c[n] - (hi[n] + lo[n]) / 2) <= tol))) return k;
  }
  return -1;
}

const clouds = new WeakMap<object, Vec3[][]>();
/** body hran po tělesech (vrcholy a vzorky křivek) – obrys kolmo na osu bez promítání */
function edgeCloud(shape: r.Shape3D): Vec3[][] {
  const hit = clouds.get(shape);
  if (hit) return hit;
  const read = (s: r.Shape3D): Vec3[] => s.edges.flatMap((e) => (e.geomType === "LINE" ? edgePoints(e, [0, 1]) : edgePoints(e, [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1])));
  const out = occsOf(shape)?.map((o) => ((l) => l[0].map((q) => add(q, l[1])))(perTurn(o, "cloud", read))) ?? shape.solids.map(read);
  clouds.set(shape, out);
  return out;
}
/** věnec konců kolem osy (w28vykresy2/round-outline.ts), jehož Ø měří kóta ve směru `w`: osa souřadnic, střed, poloměr */
function tipRing(shape: r.Shape3D, circles: readonly Circle[], w: Vec3): { k: number; c: Vec3; r: number } | null {
  for (const k of [0, 1, 2]) {
    if (Math.abs(w[k]) > 1e-6) continue;
    let big: Circle | null = null;
    for (const c of circles) if (Math.abs(c.a[k]) > 1 - 1e-6 && (!big || c.r > big.r)) big = c;
    if (!big) continue;
    const c = big.c;
    const flat = (q: Vec3): Vec2 => [q[(k + 1) % 3], q[(k + 2) % 3]];
    // do hotových pohledů ukázky jde jen výsledek – body hran by soubor zvětšily na pětinásobek
    const key = `tips|${k}|${flat(c).map((x) => x.toFixed(4))}`;
    if (tapeLacks(shape, key)) continue;
    const r = taped(shape, key, () => ringOutline(edgeCloud(shape).map((l) => l.map(flat)), flat(c)));
    if (r) return { k, c, r };
  }
  return null;
}

/** kóta celkového rozměru: pohled, strana (nahoře = šířka, vlevo = výška) */
type OverallDim = { key: string; side: "t" | "l" };
function overallPlan(has: (k: string) => boolean, modelKeys: string[]): OverallDim[] {
  const out: OverallDim[] = [];
  const front = has("front");
  let depthDone = false;
  if (front) out.push({ key: "front", side: "t" }, { key: "front", side: "l" });
  for (const k of ["left", "right"]) {
    if (!has(k) || depthDone) continue;
    out.push({ key: k, side: "t" });
    depthDone = true;
    if (!front) out.push({ key: k, side: "l" });
  }
  for (const k of ["top", "bottom"]) {
    if (!has(k)) continue;
    if (!depthDone) {
      out.push({ key: k, side: "l" });
      depthDone = true;
    }
    if (!front) out.push({ key: k, side: "t" });
    break;
  }
  for (const k of modelKeys) out.push({ key: k, side: "t" }, { key: k, side: "l" });
  return out;
}

/** řada kót průměrů soustružené osy: pohled, strana, válce od nejmenšího (nejblíž obrysu) po největší */
type StackPlan = { key: string; side: Side; a: Vec3; base: Vec3; items: { r: number; tmin: number; tmax: number }[]; /** odstup první kótovací čáry od obrysu */ base0: number; /** osa je v pohledu šikmo – kóty se kreslí přes válec */ inline?: boolean };

/** plné hřídele, čepy, kolíky, šrouby … sestavy se podélně neřežou (ISO 128-50, vlna 26 – w26vykres/uncut.ts) */
function uncutFor(shape: r.Shape3D, comps: DrawingMeta["components"]): Uncut | undefined {
  const ball = (f: readonly { geomType: string }[]) => (f.length ? [{ geomType: f.every((x) => String(x.geomType) === "SPHERE") ? "SPHERE" : "" }] : []);
  let own: r.Shape3D[] | undefined; // `solids` prochází při každém čtení celou sestavu – čte se jednou
  const occ = tapeReplay(shape) ? null : occsOf(shape);
  return uncutOf(
    () => taped(shape, "solids", () =>
      (occ?.map((o) => ({ boundingBox: { bounds: o.box }, faces: perTurn(o, "types", (s) => s.faces.map((f) => ({ geomType: String(f.geomType) })))[0] })) ?? (own ??= (shape as unknown as { solids?: r.Shape3D[] }).solids ?? [])).map((s) => ({ boundingBox: { bounds: s.boundingBox.bounds }, faces: ball(s.faces) }))),
    (i) => taped(shape, `cyl|${i}`, () => occ ? cylindersOf(occ[i]) : fullCylinders((own ??= (shape as unknown as { solids: r.Shape3D[] }).solids)[i])),
    comps,
  );
}
/** Válce na soustružených osách (3+ různých průměrů na ose): válcová plocha = dvě kružnice stejného poloměru na ose. */
function turnedCylinders(circles: Circle[]): { a: Vec3; base: Vec3; items: StackPlan["items"]; keys: string[] }[] {
  const lineKey = (c: Circle) => `${c.a.map((v) => k3(v, 3)).join()}|${sub(c.c, mul(c.a, dot(c.c, c.a))).map((v) => k3(v, 2)).join()}`;
  const lines = new Map<string, { a: Vec3; base: Vec3; radii: Set<string>; groups: Map<string, { r: number; tmin: number; tmax: number; n: number }> }>();
  for (const c of circles) {
    const k = lineKey(c);
    const g = lines.get(k) ?? { a: c.a, base: sub(c.c, mul(c.a, dot(c.c, c.a))), radii: new Set<string>(), groups: new Map() };
    g.radii.add((Math.round(c.r * 20) / 20).toFixed(2));
    if (c.cyl) {
      const t = dot(c.c, c.a);
      const rk = k3(c.r, 2);
      const q = g.groups.get(rk);
      if (q) {
        q.tmin = Math.min(q.tmin, t);
        q.tmax = Math.max(q.tmax, t);
        q.n++;
      } else g.groups.set(rk, { r: c.r, tmin: t, tmax: t, n: 1 });
    }
    lines.set(k, g);
  }
  const out: ReturnType<typeof turnedCylinders> = [];
  for (const [k, g] of lines) {
    if (g.radii.size <= 2) continue;
    const list = [...g.groups.entries()].filter(([, q]) => q.n >= 2 && q.tmax - q.tmin >= 1e-3).sort((x, y) => x[1].r - y[1].r);
    if (list.length) out.push({ a: g.a, base: g.base, items: list.map(([, q]) => ({ r: q.r, tmin: q.tmin, tmax: q.tmax })), keys: list.map(([rk]) => `${rk}|${k}`) });
  }
  return out;
}

export function makeDrawing(shape: r.Shape3D, meta: DrawingMeta, options: Partial<DrawingOptions> = {}, extra: Record<string, r.Shape3D> = {}): DrawingResult {
  // rozměr razítka podle šablony listu (title-block.ts) – místo pro pohledy, kusovník a patičku nad ním
  const TB = titleBlockSize(meta);
  // přerušení při automatickém měřítku: mezera na listu podle měřítka z prvního průchodu (projekce jsou v mezipaměti)
  if (options.breaks?.length && typeof (options.scale ?? "auto") !== "number" && options.breakScale == null) {
    const first = makeDrawing(shape, meta, { ...options, breakScale: 0 }, extra);
    return makeDrawing(shape, meta, { ...options, breakScale: first.scaleValue }, extra);
  }
  const opts: DrawingOptions = { ...defaultDrawingOptions, ...options, views: { ...defaultDrawingOptions.views, ...(options.views ?? {}) } };
  setDimLook(opts.dimLook);
  // list jen s kusovníkem (výkres kusovník list – vlna 22, bod 17): bez pohledů, sloupce přes celý list
  if (opts.techOnly) return techOnlySheet(meta, opts);
  if (opts.bomOnly) return bomOnlySheet(meta, opts);
  // řez: odsazení podle verze (konvence skici / starší souřadnice) → souřadnice na ose; dál se počítá jen s ní
  const sec0 = opts.section;
  if (sec0) opts.section = absoluteSection(sec0);
  const issues: DrawingIssue[] = [];
  const rot = asRotation(opts.rotation);
  const ROOM = opts.dimRoom ?? 0;
  const loose = opts.dimRoomMin != null;
  const ROOM_MIN = Math.min(ROOM, opts.dimRoomMin ?? ROOM);
  const warnings: string[] = [];
  const circlesAll = opts.centerLines || opts.dimensions === "auto" || opts.holeTable ? circlesOf(shape) : [];
  // tabulka děr: zvolený pohled (`kótovat díry tabulka` v levém / pravém / zadním pohledu – B12), jinak shora, nevidí-li
  // v něm žádnou díru, pohled listu s nejvíc dírami (hřídel podél X: přední / boční)
  const holePick = opts.holeTable ? pickHoleView(circlesAll, opts.views, rot, meta.threads ?? [], opts.holeTableView) : null;
  const holeView: ViewKey = holePick?.view ?? (opts.views.top ? "top" : "front");
  // jeden řádek na polohu díry (zahloubení ve stejném řádku, závit označením) – cad/drawing-holetable.ts
  const holeRows = holePick ? holeTableRows(holePick.rows, meta.threads ?? [], holeTextAt(camOf(holePick.view, rot), meta.holeTexts)) : [];
  // výška pásu nad spodním okrajem: razítko + kusovník + tabulka děr (dlouhá ve dvou sloupcích – výšku dá první)
  // tabulka údajů pružin leží nad tabulkou děr – její výška patří do pásu i do odsazení patičky razítka („Rozměry v mm“, List)
  const tubeTabs = opts.tubeTable === false ? [] : (meta.tubes ?? []);
  const tubeH = tubeTableHeight(tubeTabs);
  const springH = (opts.springTable ? springTableHeight(meta.springData) : 0) + tubeH;
  // technické podmínky (vlna 26, N19-19a) nad tabulkou pružin; na samostatném listu = jen řádek s odkazem
  const techRows = meta.tech ?? [];
  const techH = !techRows.length ? 0 : opts.techPlace === "sheet" ? 5 : techTableHeight(techRows, TB.w);
  // tabulky ozubení v pravém horním rohu listu (R22, pod tabulkou revizí, drawing-geartable.ts): nejvýš dvě vedle sebe,
  // šířka 110 mm na kolo; výchozí zapnuto (vypíná jen výslovné `gearTable: false`) – do pásu nad razítkem nepatří
  const gearTabs = opts.gearTable !== false ? (meta.gears ?? []) : [];
  const gearH = gearTableHeight(gearTabs);
  /** horní hrana pásu tabulek ozubení: pod tabulkou revizí (ta je na M + 6, řádek 6 mm), jinak u horního rámu */
  const gearTop = M + (meta.revisions?.length ? 6 + (meta.revisions.length + 1) * 6 + 3 : 3);
  // tabulky nad razítkem kromě kusovníku (tabulka děr, údaje pružin)
  /** tabulka děr podle formátu listu: velká deska pokračuje v blocích vlevo od razítka (RZ28-08) */
  const holeMemo = new Map<SheetName, HoleTablePlan>();
  const holePlanFor = (n: SheetName): HoleTablePlan => {
    const hit = holeMemo.get(n);
    if (hit) return hit;
    const [a, b] = SHEETS[n];
    const [W, H] = opts.orientation === "portrait" ? [b, a] : [a, b];
    const top = (l: number) => TB.h + 4 + l * HOLE_ROW;
    const max = meta.bom?.length ? Infinity : Math.floor((H - 2 * M - HOLE_NOTE - TB.h - 4 - springH - techH) / HOLE_ROW);
    // pohledům zůstane aspoň třetina šířky rámu
    const p = holeTablePlan(holeRows, max, (l) => Math.floor((top(l) - HOLE_FOOT) / HOLE_ROW), Math.floor(((W - M_LEFT - M) * 0.67) / TB.w) - 1);
    holeMemo.set(n, p);
    return p;
  };
  const holeH = (n: SheetName) => (holeRows.length ? holePlanFor(n).lines * HOLE_ROW + 4 : 0);
  /** bloky tabulky vlevo od razítka: horní hrana jako blok nad razítkem, dole volno pro středicí značku rámu */
  const holeSide = (n: SheetName, W: number, H: number): Rect[] =>
    holePlanFor(n).blocks.slice(1).map((_, i) => ({ x: W - M - TB.w * (i + 2), y: H - M - TB.h - holeH(n), w: TB.w, h: TB.h + holeH(n) }));
  const tablesHOf = (n: SheetName) => holeH(n) + springH + techH;
  // kusovník (vlna 22, bod 17): nad razítkem, dlouhý ve sloupcích vlevo od razítka, nebo na samostatném listu – nikdy tiché
  // zmenšení pohledů na 1:200 ani přetečení přes horní rám (plán podle formátu listu: `bomPlanFor`)
  const bomRows = meta.bom?.length ? bomRowsOf(meta.bom) : [];
  type BomPlan = { mode: "above" | "columns" | "sheet" | "none"; cols: BomRow[][]; h0: number; hidden: number };
  const bomPlace = opts.bomPlace ?? "auto";
  const planAbove: BomPlan = !bomRows.length ? { mode: "none", cols: [], h0: 0, hidden: 0 } : bomPlace === "sheet" ? { mode: "sheet", cols: [], h0: BOM_ROW, hidden: 0 } : { mode: "above", cols: [bomRows], h0: bomBlockH(bomRows.length), hidden: 0 };
  let bomPlan: BomPlan = planAbove;
  const NO_BOM: BomPlan = { mode: "none", cols: [], h0: 0, hidden: 0 };
  let TBH = 0;

  // --- projekce
  const keys = ISO_KEYS.filter((k) => opts.views[k]);
  if (!keys.length) keys.push("front");
  const views = new Map<ViewKey, View>();
  // průběh sestavy, která nejde po dílech (UK27-08): pohledy, řez, 3D náhled; velká sestava hlásí díly sama
  const slow = !!meta.components?.length && !tapeReplay(shape) && !occsOf(shape);
  const slowN = keys.length + (opts.section ? 1 : 0) + (opts.views.iso ? 1 : 0);
  let slowI = 0;
  const nextView = () => slow && drawStep("sheet", slowI++, slowN);
  // C3: pohled s částečným řezem kreslí skryté hrany jen na výslovné přání (hiddenInSections)
  const hiddenIn = (k: string) => opts.viewOpts?.[k]?.hidden ?? (opts.hidden && (opts.hiddenInSections === true || !(opts.brokenOut ?? []).some((b) => b.view === k)));
  const tangentIn = (k: string) => opts.viewOpts?.[k]?.tangent;
  for (const k of keys) {
    nextView();
    const v = projectView(shape, k, camOf(k, rot), hiddenIn(k), "visible", tangentIn(k));
    if (v.w > 0 || v.h > 0) views.set(k, v);
  }
  // tabulka děr: polohy od levého dolního rohu obrysu pohledu (základna jako u souřadnicových kót), ne od krajní díry
  const hv0 = views.get(holeView);
  if (hv0) for (const h of holeRows) Object.assign(h, { x: Math.round((h.c[0] - hv0.x0) * 1000) / 1000, y: Math.round((hv0.y0 + hv0.h - h.c[1]) * 1000) / 1000 });
  const big = taped(shape, "big", () => !!occsOf(shape));
  const uncut = uncutFor(shape, meta.components);
  // žebra a ramena se podélně neřežou (vlna 26 – w26vykres/ribs.ts); tělesa bez nich připravil kernel-ops (w28vykresy2/strut-bodies.ts)
  const ribs = partRibs(shape);
  let section: SectionData | null = null;
  if (opts.section) {
    nextView();
    try {
      section = makeSection(shape, opts.section, sectionCam(opts.section.plane, rot, opts.section.flip), () => circlesOf(shape), meta.springs, uncut, opts.viewOpts?.section ?? (opts.sectionIn ? opts.viewOpts?.[opts.sectionIn] : undefined));
      const inAsm = asmStruts(shape, opts.section);
      if (section && inAsm.length) section = strutsInAsm(section, inAsm, { n: PLANE_N[opts.section.plane], at: opts.section.offset }, (s) => sectionFaces(s, opts.section!, sectionCam(opts.section!.plane, rot, opts.section!.flip), () => circlesOf(shape)));
      if (section && ribs) section = ribSection(section, ribs, { n: PLANE_N[opts.section.plane], at: opts.section.offset }, (s) => sectionFaces(s, opts.section!, sectionCam(opts.section!.plane, rot, opts.section!.flip), () => circlesOf(shape), meta.springs));
      if (!section) {
        const badge = tr("Rovina řezu neprotíná těleso – upravte odsazení.");
        warnings.push(badge);
        const bb = taped(shape, "box", () => shapeBox(shape));
        const s0 = sec0!;
        issues.push({ level: "error", code: "drawing.section-miss", kind: "section-miss", text: sectionMiss(s0, bb) ?? badge, data: { badge, plane: s0.plane, offset: s0.offset, coord: sectionCoord(s0), offsetRange: sectionOffsetRange(s0.plane, bb), convention: s0.normal ? "sketch" : "coordinate" } });
      }
    } catch {
      warnings.push(tr("Řez se nepodařilo vytvořit."));
    }
  }
  const partCount = (meta.components ?? []).reduce((n, c) => n + (c.boxes?.length ?? 1), 0);
  let iso: View | null = null;
  let exploded: ExplodedShape | null = null;
  if (opts.views.iso) {
    try {
      // izometrie je názorný obraz – zůstává ve standardní poloze i při otočeném hlavním pohledu; natočení a styl volí isoView (vlna 27)
      nextView();
      if (opts.isoView?.explode && meta.components?.length) exploded = explodeShape(shape, meta.components, opts.isoView.explode);
      iso = projectView(exploded?.shape ?? shape, "iso", isoCam(opts.isoView), opts.isoView?.style === "hidden", "thin", tangentIn("iso"));
      if (!iso.w) iso = null;
    } catch {
      iso = null;
    }
  }
  // pohledy dalších modelů (komponenta sestavy, vložený dokument) – každý ve vlastním měřítku
  const models: { m: ModelView; v: View; shape: r.Shape3D }[] = [];
  for (const m of opts.models ?? []) {
    const sh = extra[m.id];
    if (!sh) {
      warnings.push(tr("Model {0} se nepodařilo načíst.", m.name));
      continue;
    }
    try {
      const v = m.view === "iso" ? projectView(sh, modelViewKey(m.id), CAMS.iso, hiddenIn(modelViewKey(m.id)) && !opts.hidden, "thin", tangentIn(modelViewKey(m.id))) : projectView(sh, modelViewKey(m.id), CAMS[m.view] ?? CAMS.front, hiddenIn(modelViewKey(m.id)), "visible", tangentIn(modelViewKey(m.id)));
      if (v.w > 0 || v.h > 0) models.push({ m, v, shape: sh });
      else warnings.push(tr("Model {0} nemá v pohledu žádnou geometrii.", m.name));
    } catch {
      warnings.push(tr("Model {0} se nepodařilo promítnout.", m.name));
    }
  }
  // --- částečné řezy, pomocné pohledy, řezy lomenou čarou a přerušení (cad/drawing-views.ts)
  const xt = extraViewsOf(shape, opts, views, section, warnings, meta.springs, uncut, ribs);
  section = xt.section;
  let faceThreads: ReturnType<typeof threadsOn> = [];
  if (meta.threadMarks?.length) {
    // závity (ISO 6410-1): druhý průměr tenkou čarou v pohledech, řezech i pomocných pohledech
    const geos = taped(shape, "threads", () => threadsOn(shape, circlesAll.length ? circlesAll : circlesOf(shape), meta.threadMarks!, !!meta.components?.length));
    faceThreads = geos;
    const drawn = (v: View): View => ({ ...v, polys: withThreads(v.cam, v.polys, v.ents, geos) });
    for (const [k, v] of views) views.set(k, drawn(v));
    if (section) section = { ...section, view: drawn(section.view) };
    for (const x of xt.list) x.view = drawn(x.view);
  }
  // vlna 26: řez na místě pohledu – pohled dostane geometrii řezu, klíč pohledu zůstane (kóty, osy, zarovnání i kontrola beze změny)
  let secKey = "section";
  if (section && opts.sectionIn) {
    const old = views.get(opts.sectionIn);
    if (old && dot(old.cam.d, section.view.cam.d) > 0.999 && dot(old.cam.x, section.view.cam.x) > 0.999) {
      secKey = opts.sectionIn;
      section = { ...section, view: { ...section.view, key: secKey } };
      views.set(opts.sectionIn, section.view);
    }
  }

  // vlna 27 (VM27-02): částečné pohledy – výřez s tenkou vlnovkou
  const vopt = (k: string): ViewOpt => opts.viewOpts?.[k] ?? {};
  const full = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const [k, v] of views) {
    const c = vopt(k).crop;
    if (!c || k === secKey) continue;
    full.set(k, { x: v.x0, y: v.y0, w: v.w, h: v.h });
    const n = cropView(v, c);
    if (n) views.set(k, n);
    else {
      full.delete(k);
      warnings.push(tr("Výřez pohledu {0} leží mimo díl – kreslí se celý pohled.", viewName(k)));
    }
  }
  /** vlastní měřítko pohledu mimo mřížku; jediný pohled listu má měřítko listu */
  const ownScale = (k: string): number | null => {
    const q = vopt(k).scale;
    return q && q > 0 && Number.isFinite(q) ? q : null;
  };

  // --- mřížka pohledů (sloupce left | center | right | far…, řádky above | center | below)
  const cells: Cell[] = [];
  let farCol = 3;
  for (const [k, v] of views) {
    const slot = slotOf(k, opts.projection);
    if (slot === "far") cells.push({ v, col: farCol++, row: 1, pad: noPad() });
    else cells.push({ v, col: SLOT_CELL[slot][0], row: SLOT_CELL[slot][1], pad: noPad() });
  }
  const centerView = views.get("front") ?? null;
  const sectionCell: Cell | null = section && secKey === "section" ? { v: section.view, col: farCol, row: 1, pad: noPad() } : null;
  // vlna 27 (VM27-05): pohled s vlastním měřítkem jde z promítací mřížky ven (aspoň jeden pohled v ní zůstane)
  const loner: Cell[] = [];
  for (const c of [...cells]) if (ownScale(c.v.key) && cells.length > 1) loner.push(...cells.splice(cells.indexOf(c), 1));
  const secOwn = sectionCell ? ownScale("section") : null;
  for (const c of sectionCell ? [...cells, sectionCell] : cells) for (const [k, p] of [...Object.entries(opts.dimPads?.[c.v.key] ?? {}), ...Object.entries(opts.rowPads?.[c.v.key] ?? {})]) c.pad[k as Side] = Math.max(c.pad[k as Side], (p ?? 0) + 2);
  const cellOf = (key: string) => (key === "section" ? sectionCell : cells.find((c) => c.v.key === key)) ?? null;

  // --- plán kót, které potřebují místo vedle pohledu (řady průměrů soustružených os)
  const overall = opts.dimensions === "none" ? [] : overallPlan((k) => views.has(k as ViewKey), models.filter((x) => x.m.view !== "iso").map((x) => x.v.key));
  const stacks: StackPlan[] = [];
  if (opts.dimensions === "auto") {
    const secN = opts.section && section ? PLANE_N[opts.section.plane] : null;
    for (const ax of turnedCylinders(circlesAll)) {
      const items = ax.items.slice(-STACK_MAX);
      // průměry jsou jako délky vidět v řezu, který osu obsahuje; jinak v pohledu kolmém na osu
      const cutCell = sectionCell ?? (secKey === "section" ? null : cells.find((c) => c.v.key === secKey)); // řez vedle, nebo na místě pohledu
      const inSection = !!secN && !!cutCell && Math.abs(dot(ax.a, secN)) < 1e-3 && Math.abs(dot(ax.base, secN) - opts.section!.offset) < 1e-3;
      const cands = inSection ? [cutCell!] : cells.filter((c) => Math.abs(dot(ax.a, c.v.cam.d)) < 1e-3);
      let best: { c: Cell; side: Side; cost: number } | null = null;
      for (const c of cands) {
        const e: Vec2 = [dot(ax.a, c.v.cam.x), -dot(ax.a, upOf(c.v.cam))];
        const horizontal = Math.abs(e[0]) > 0.999;
        if (!horizontal && Math.abs(e[1]) <= 0.999) continue; // osa šikmo v obraze
        const k = horizontal ? 0 : 1;
        const coord = (t: number) => proj(c.v.cam, add(ax.base, mul(ax.a, t)))[k];
        for (const side of (horizontal ? ["r", "l"] : ["b", "t"]) as Side[]) {
          const plus = side === "r" || side === "b";
          const edge = (k ? c.v.y0 : c.v.x0) + (plus ? (k ? c.v.h : c.v.w) : 0);
          let cost = 0;
          for (const it of items) cost += Math.min(Math.abs(edge - coord(it.tmin)), Math.abs(edge - coord(it.tmax)));
          // strana, za kterou v mřížce následuje další pohled, a strana s kótou celkového rozměru až jako poslední možnost
          const dc = side === "l" ? -1 : side === "r" ? 1 : 0;
          const dr = side === "t" ? -1 : side === "b" ? 1 : 0;
          const all = sectionCell ? [...cells, sectionCell] : cells;
          if (all.some((q) => q !== c && (dc ? q.row === c.row && (q.col - c.col) * dc > 0 : q.col === c.col && (q.row - c.row) * dr > 0))) cost += 1e9;
          if (overall.some((o) => o.key === c.v.key && o.side === side)) cost += 1e6;
          if (stacks.some((q) => q.key === c.v.key && q.side === side)) cost += 1e7;
          if (!best || cost < best.cost) best = { c, side, cost };
        }
      }
      if (best) {
        const base0 = STACK_BASE + (overall.some((o) => o.key === best!.c.v.key && o.side === best!.side) ? 8 : 0) + best.c.pad[best.side];
        stacks.push({ key: best.c.v.key, side: best.side, a: ax.a, base: ax.base, items, base0 });
        best.c.pad[best.side] = base0 + items.length * STACK_PITCH + (best.c === cutCell && best.side === "t" ? 14 : 2); // nad řadou ještě nápis řezu
      } else if (cands.length) stacks.push({ key: cands[0].v.key, side: "r", a: ax.a, base: ax.base, items: items.slice(-8), base0: 0, inline: true });
    }
  }

  // --- rozvržení na listu
  const sheetDims = (n: SheetName): [number, number] => {
    const [a, b] = SHEETS[n];
    return opts.orientation === "portrait" ? [b, a] : [a, b];
  };
  // místo kolem pohledů mimo mřížku: řez má nad sebou označení, pohled jiného modelu pod sebou popisek s měřítkem
  const extras: Extra[] = [];
  const secPad = (): Pad => {
    const p = sectionCell!.pad;
    return { l: Math.max(6, p.l), r: Math.max(6, p.r), b: Math.max(6, p.b), t: p.t + 14 };
  };
  for (const c of loner) extras.push({ v: c.v, pad: { l: Math.max(15, c.pad.l), t: Math.max(16, c.pad.t + 6), r: Math.max(8, c.pad.r), b: Math.max(8, c.pad.b) }, scale: ownScale(c.v.key)!, name: viewName(c.v.key) });
  for (const x of models) {
    const dims = opts.dimensions !== "none" && x.m.view !== "iso";
    extras.push({ v: x.v, pad: { l: dims ? 15 : 5, t: dims ? 15 : 5, r: 5, b: 12 }, scale: x.m.scale, name: x.m.name });
  }
  for (const x of xt.list) if (x.form !== "revolved") extras.push({ v: x.view, pad: { l: 6, t: 14, r: 6, b: 6 }, scale: ownScale(x.key) ?? "auto", name: x.label, xv: x });
  type Arrangement = { ok: boolean; items: Item[]; W: number; H: number; area: Rect; bounds: Rect; fixed: Rect[]; room: number; /** mřížka leží mimo pás nad razítkem (vedle razítka) */ beside: boolean };
  const arrange = (n: SheetName, s: number, force = false, bp: BomPlan = bomPlanFor(n), tbhOverride?: number): Arrangement | null => {
    const tbh = tbhOverride ?? TB.h + bp.h0 + tablesHOf(n);
    const [W, H] = sheetDims(n);
    // plocha pro pohledy: rám bez pásu razítka (kóty kolem pohledů do ní patří)
    const area: Rect = { x: M_LEFT, y: M, w: W - M_LEFT - M, h: H - 2 * M - tbh - 4 };
    const bounds: Rect = { x: M_LEFT + 4, y: M + 4, w: W - M_LEFT - M - 8, h: H - 2 * M - 8 };
    const fixed: Rect[] = [{ x: W - M - TB.w - 3, y: H - M - tbh - 12, w: TB.w + 3, h: tbh + 12 }];
    const gearRect: Rect | null = gearTabs.length ? { x: W - M - gearTableWidth(gearTabs) - 3, y: gearTop - 3, w: gearTableWidth(gearTabs) + 3, h: gearH + 3 } : null;
    if (gearRect) fixed.push(gearRect);
    const revRect: Rect | null = meta.revisions?.length ? { x: W - M - 124 - 3, y: M, w: 127, h: 6 + (meta.revisions.length + 1) * 6 + 3 } : null;
    if (revRect) fixed.push(revRect);
    // další sloupce kusovníku vlevo od razítka (dosedají na spodní rám, výška celého pásu)
    if (bp.mode === "columns" && bp.cols.length > 1) fixed.push({ x: W - M - TB.w - (bp.cols.length - 1) * BOM_W - 3, y: H - M - tbh - 3, w: (bp.cols.length - 1) * BOM_W + 3, h: tbh + 3 });
    if (opts.holeTable) for (const q of holeSide(n, W, H)) fixed.push({ x: q.x - 3, y: q.y - 3, w: q.w + 3, h: q.h + 3 });
    const frame: Rect = { x: M_LEFT, y: M, w: W - M_LEFT - M, h: H - 2 * M };
    /** mřížka s mezerou 24 + room a okrajem DIM_ROOM + room; `loose` = pohledy smí i vedle razítka (jen ne do něj) */
    const tryGrid = (list: Cell[], room: number) => {
      GAP = 24 + room;
      const g = gridLayout(list, s);
      const rects = list.map((c) => g.rectOf(c));
      const feet = rects.map((q, i) => inflate(q, atLeast(list[i].pad, DIM_ROOM + room)));
      const ext = boundsOf(feet);
      let fits = ext.w <= area.w + 1e-6 && ext.h <= area.h + 1e-6;
      let off: Vec2 = [area.x - ext.x, area.y - ext.y];
      // kolo 3 (D6): místo pro kóty se zmenšilo jen kvůli výšce (vyšší razítko s technickým pásem) – vodorovně, kde místo je,
      // se mřížka posune o chybějící rezervu (kóty vlevo od pohledů jinak přetínaly rám: korpus 79 „20“ / „60“)
      if (fits && room < ROOM) {
        // posun nejvýš na střed volného místa a ne pod tabulku revizí / jiné pevné tabulky ve výšce mřížky
        let shift = Math.max(0, area.w - ext.w) / 2;
        const top = ext.y + off[1];
        for (const q of fixed) if (q.y < top + ext.h && q.y + q.h > top) shift = Math.min(shift, q.x - 3 - (ext.x + off[0] + ext.w));
        if (shift > 0) off[0] += shift;
      }
      // vlna 27: u sestav (jen celkové kóty) ležel text horní kóty těsně u rámu – je-li výška, řada se posune až o 6 mm
      if (fits && room < 6 && opts.dimensions === "overall" && !opts.isoNote && ext.h < area.h) off[1] += Math.min(6, (area.h - ext.h) / 2);
      // vlna 26 (`výkres auto`): vyvážený list – poloha s rezervou od rámu, razítka a tabulek co nejblíž středu volné plochy
      const balance = (): Vec2 | null => {
        let bc = -Infinity;
        let at: Vec2 | null = null;
        const mid = frame.x + (frame.w - ext.w) / 2;
        // svisle i polohy přisazené k razítku a tabulkám (volná výška bývá užší než krok rastru)
        const ys = [frame.y, frame.y + frame.h - ext.h, ...fixed.flatMap((q) => feet.map((f) => q.y - f.y - f.h + ext.y))];
        for (let y = frame.y; y + ext.h <= frame.y + frame.h; y += 3) ys.push(y);
        for (let x = frame.x; x + ext.w <= frame.x + frame.w + 1e-6; x += 3)
          for (const y of ys) {
            if (y < frame.y - 1e-6 || y + ext.h > frame.y + frame.h + 1e-6) continue;
            const o: Vec2 = [x - ext.x, y - ext.y];
            const F = feet.map((f) => ({ ...f, x: f.x + o[0], y: f.y + o[1] }));
            if (F.some((f) => fixed.some((q) => overlaps(f, q)))) continue;
            const gx = Math.min(x - frame.x, frame.x + frame.w - x - ext.w, ...F.flatMap((f) => fixed.filter((q) => f.y < q.y + q.h && f.y + f.h > q.y).map((q) => Math.max(q.x - f.x - f.w, f.x - q.x - q.w))));
            const gy = Math.min(y - frame.y, frame.y + frame.h - y - ext.h, ...F.flatMap((f) => fixed.filter((q) => f.x < q.x + q.w && f.x + f.w > q.x).map((q) => Math.max(q.y - f.y - f.h, f.y - q.y - q.h))));
            const sc = Math.min(gx, 25) + 1.5 * Math.min(gy, 25) - 0.2 * Math.abs(x - mid);
            if (sc > bc + 1e-9) {
              bc = sc;
              at = o;
            }
          }
        return at;
      };
      if (fits && opts.isoNote) off = balance() ?? off;
      // tabulka ozubení v pravém horním rohu (R22) leží v ploše pro pohledy: mřížka (s místem pro kóty) do ní nesmí – jinak
      // poloha vedle tabulek, jinak menší měřítko (OPP1-23: kolo bez náboje Ø64 na A3 2 : 1 – „Tabulka ozubení překrývá pohled“)
      if (fits && gearRect && feet.some((f) => overlaps({ ...f, x: f.x + off[0], y: f.y + off[1] }, gearRect))) fits = false;
      // vlna 27 (VM27-11): tabulka revizí je v témže rohu – pohled ani jeho nadpis („A–A“) nesmí ležet přes ni; mřížka se
      // posune dolů, jinak doleva, a když není kam, hledá se místo jako vedle razítka
      if (fits && revRect) {
        const body = rects.map((q, i) => inflate({ ...q, x: q.x + off[0], y: q.y + off[1] }, { l: 2, r: 2, b: 2, t: list[i].v.key === "section" ? 14 : overall.some((o) => o.key === list[i].v.key && o.side === "t") ? 17 : 2 }));
        const hit = body.filter((f) => overlaps(f, revRect));
        if (hit.length) {
          const down = revRect.y + revRect.h - Math.min(...hit.map((f) => f.y));
          const left = Math.max(...hit.map((f) => f.x + f.w)) - revRect.x;
          if (ext.y + off[1] + ext.h + down <= area.y + area.h + 1e-6) off[1] += down;
          else if (ext.x + off[0] - left >= area.x - 1e-6) off[0] -= left;
          else fits = false;
        }
      }
      let beside = false;
      if (!fits && ext.w <= frame.w + 1e-6 && ext.h <= frame.h + 1e-6) {
        // Pás nad razítkem nestačí (vysoké razítko – nástrojářská šablona 180×64, tabulky): než se zmenší měřítko, mřížka se
        // posune kamkoli do rámu, kde žádný její okraj pro kóty nezasáhne razítko ani tabulky – vedle razítka, nad ním (vlna 22,
        // bod 19, kolo 6: dřív jen vlevo nahoře a jen u Chytrých kót → ISO 7200 1:1, nástrojářská šablona 1:2). Polohy přisazené
        // k rámu a k hranám razítka / tabulek; přednost má poloha nejvýš vlevo.
        // vlna 23: přisazení k rámu nechá před rámem rezervu EDGE (vícenásobné Chytré kóty sahají dál než DIM_ROOM – vyšší
        // razítko s technickým pásem jinak posunulo pohled až k rámu a kóta ho přetínala); bez rezervy jen, když jinak nevyjde
        // kolo 3 (D6): rezerva 12 mm, když se vejde (kóty Chytrých kót ve více řadách – korpus 79: svislá „20“ / „60“ přetínala
        // rám i s rezervou 6), jinak 6 mm, jinak bez rezervy
        const EDGE = 6;
        const EDGE2 = 12;
        const sxs = new Set<number>([frame.x - ext.x, frame.x + frame.w - ext.x - ext.w, frame.x + EDGE - ext.x, frame.x + frame.w - EDGE - ext.x - ext.w, frame.x + EDGE2 - ext.x, frame.x + frame.w - EDGE2 - ext.x - ext.w]);
        const sys = new Set<number>([frame.y - ext.y, frame.y + frame.h - ext.y - ext.h, frame.y + EDGE - ext.y, frame.y + frame.h - EDGE - ext.y - ext.h, frame.y + EDGE2 - ext.y, frame.y + frame.h - EDGE2 - ext.y - ext.h]);
        for (const q of fixed)
          for (const f of feet) {
            sxs.add(q.x - f.x - f.w);
            sxs.add(q.x + q.w - f.x);
            sys.add(q.y - f.y - f.h);
            sys.add(q.y + q.h - f.y);
          }
        let best: { o: Vec2; sc: number } | null = null;
        for (const dx of sxs)
          for (const dy of sys) {
            if (!inside({ x: ext.x + dx, y: ext.y + dy, w: ext.w, h: ext.h }, frame)) continue;
            if (feet.some((f) => fixed.some((q) => overlaps({ ...f, x: f.x + dx, y: f.y + dy }, q)))) continue;
            // rezerva zvlášť vodorovně a svisle (svislá rezerva nad vysokým razítkem často nejde – vodorovná ano)
            const cx = Math.min(ext.x + dx - frame.x, frame.x + frame.w - ext.x - dx - ext.w);
            const cy = Math.min(ext.y + dy - frame.y, frame.y + frame.h - ext.y - dy - ext.h);
            const pen = (c: number) => (c < EDGE - 1e-6 ? 1e5 : c < EDGE2 - 1e-6 ? 1e4 : 0);
            const sc = ext.x + dx - area.x + 1.2 * (ext.y + dy - area.y) + pen(cx) + pen(cy);
            if (!best || sc < best.sc - 1e-9) best = { o: [dx, dy], sc };
          }
        if (best && opts.isoNote) best = { o: balance() ?? best.o, sc: 0 };
        if (best) {
          fits = true;
          off = best.o;
          beside = true;
        }
      }
      return { list, rects, ext, fits, off, beside };
    };
    // řez nejdřív v řadě s hlavním pohledem (promítací čáry); když se tam nevejde, hledá se pro něj volné místo na listu
    const pick = (room: number) => {
      let grid = sectionCell && !secOwn ? tryGrid([...cells, sectionCell], room) : tryGrid(cells, room);
      let secFree = !!secOwn;
      if (sectionCell && !secOwn && !grid.fits) {
        const base = tryGrid(cells, room);
        if (base.fits || !force) {
          grid = base;
          secFree = true;
        }
      }
      return { grid, secFree, room };
    };
    // místo pro kóty: celé, a když se list nevejde, menší (až ROOM_MIN) – formát se kvůli místu pro kóty nezvětší
    let pk = pick(ROOM);
    for (const room of [(ROOM + ROOM_MIN) / 2, ROOM_MIN]) if (!pk.grid.fits && room < pk.room) pk = pick(room);
    const { grid, secFree } = pk;
    if (!grid.fits && !force) return null;
    let ok = grid.fits;
    const [ox, oy] = grid.off;
    const items: Item[] = grid.list.map((c, i) => ({ v: c.v, pad: c.pad, s, grid: true, rect: { ...grid.rects[i], x: grid.rects[i].x + ox, y: grid.rects[i].y + oy } }));
    const occupied = () => [...items.map((it) => inflate(it.rect, it.grid ? atLeast(it.pad, 12) : it.pad)), ...fixed];
    const main = items.find((it) => it.v.key === "front");
    /** vlna 27 (VM27-02): zadané místo platí, ale pohled s popisem nevyjede z rámu listu (klik blízko okraje) */
    const givenSpot = (e: Extra, w: number, h: number): Vec2 | null => {
      const at = e.xv?.at;
      const into = (c: number, len: number, a: number, b: number) => (b - a >= len ? Math.min(Math.max(c, a), b - len) : c);
      return at ? [into(at[0] - w / 2, w, M_LEFT + 2, W - M - 2), into(at[1] - h / 2, h, M + 13, H - M - 2)] : null;
    };
    /** pomocný pohled / řez: zadané místo, jinak první volné místo v promítacím směru od rodičovského pohledu (ISO E po šipce, A proti ní) */
    const xvSpot = (e: Extra, sc: number, w: number, h: number): Vec2 | null => {
      const x = e.xv!;
      // místo zadané při jiném měřítku listu může po změně ležet přes jiný pohled – pak první volné místo jako bez zadání
      const g = givenSpot(e, w, h);
      if (g && !items.some((o) => overlaps({ x: g[0], y: g[1], w, h }, o.rect))) return g;
      const par = items.find((it) => it.v.key === x.parent);
      if (!par) return null;
      const ac = par.v.brk ? compressQ(x.anchorParent, par.v.brk) : x.anchorParent;
      const S: Vec2 = [par.rect.x + (ac[0] - par.v.x0) * par.s, par.rect.y + (ac[1] - par.v.y0) * par.s];
      const dir: Vec2 = opts.projection === "E" ? x.arrow : [-x.arrow[0], -x.arrow[1]];
      const off: Vec2 = [(x.anchorView[0] - e.v.x0) * sc + e.pad.l, (x.anchorView[1] - e.v.y0) * sc + e.pad.t];
      const occ = occupied();
      // vynesený průřez: přednostně na prodloužení čáry řezu (dolů / doprava, pak na druhou stranu), střed na čáře
      if (x.form === "removed" && x.path) {
        const l = Math.hypot(x.path[1][0] - x.path[0][0], x.path[1][1] - x.path[0][1]) || 1;
        const u0: Vec2 = [(x.path[1][0] - x.path[0][0]) / l, (x.path[1][1] - x.path[0][1]) / l];
        const f = u0[1] > 1e-6 || (Math.abs(u0[1]) <= 1e-6 && u0[0] > 0) ? 1 : -1;
        const [bw, bh] = [w + e.pad.l + e.pad.r, h + e.pad.t + e.pad.b];
        for (const k of [f, -f]) {
          const u: Vec2 = [u0[0] * k, u0[1] * k];
          const t0 = exitDist(S, u, par.rect.x, par.rect.y, par.rect.x + par.rect.w, par.rect.y + par.rect.h) + (Math.abs(u[0]) * bw + Math.abs(u[1]) * bh) / 2 + 12;
          for (let t = t0; t < t0 + 45; t += 3) {
            const q: Rect = { x: S[0] + u[0] * t - e.pad.l - w / 2, y: S[1] + u[1] * t - bh / 2, w: bw, h: bh };
            if (!inside(q, bounds)) break;
            if (!occ.some((o) => overlaps(q, o))) return [q.x + e.pad.l, q.y + e.pad.t];
          }
        }
      }
      for (let t = 8; t < 1500; t += 4) {
        const q: Rect = { x: S[0] + dir[0] * t - off[0], y: S[1] + dir[1] * t - off[1], w: w + e.pad.l + e.pad.r, h: h + e.pad.t + e.pad.b };
        if (!overlaps(q, bounds)) break;
        if (inside(q, bounds) && !occ.some((o) => overlaps(q, o))) return [q.x + e.pad.l, q.y + e.pad.t];
      }
      return null;
    };
    const put = (e: Extra, sc: number): boolean => {
      const w = e.v.w * sc;
      const h = e.v.h * sc;
      if (e.xv) {
        const at = xvSpot(e, sc, w, h);
        if (at) {
          items.push({ v: e.v, pad: e.pad, s: sc, grid: false, name: e.name, rect: { x: at[0], y: at[1], w, h } });
          return true;
        }
      }
      const ys = e.alignMain && main && sameUp(e.v.cam, main.v.cam) ? [main.rect.y + (e.v.y0 - main.v.y0) * s - e.pad.t] : [];
      const spot = findSpot(bounds, occupied(), w + e.pad.l + e.pad.r, h + e.pad.t + e.pad.b, (x, y) => x - area.x + 1.2 * (y - area.y) - (ys.length && Math.abs(y - ys[0]) < 1e-6 ? 1e4 : 0), ys);
      if (!spot) {
        const g = force ? givenSpot(e, w, h) : null; // pevný formát i měřítko a nikde volno: raději zadané místo než roh listu
        if (g) items.push({ v: e.v, pad: e.pad, s: sc, grid: false, name: e.name, rect: { x: g[0], y: g[1], w, h } });
        return !!g;
      }
      items.push({ v: e.v, pad: e.pad, s: sc, grid: false, name: e.name, rect: { x: spot[0] + e.pad.l, y: spot[1] + e.pad.t, w, h } });
      return true;
    };
    const lost = (e: Extra, sc: number) => {
      // nevešlo se: pohled se položí do levého dolního rohu a výkres na to upozorní
      const w = e.v.w * sc;
      const h = e.v.h * sc;
      items.push({ v: e.v, pad: e.pad, s: sc, grid: false, name: e.name, lost: true, rect: { x: bounds.x + e.pad.l, y: Math.max(bounds.y, bounds.y + bounds.h - h - e.pad.b), w, h } });
      ok = false;
    };
    const list: Extra[] = secFree ? [{ v: sectionCell!.v, pad: secPad(), scale: secOwn ?? s, alignMain: true }, ...extras] : extras;
    for (const e of list) {
      // pomocné pohledy a řezy: při volbě formátu a měřítka v měřítku listu (menší jen jako nouzové umístění)
      const scales = e.scale === "auto" ? (e.xv && !force ? [s] : [s, ...STANDARD_SCALES.filter((x) => x < s - 1e-12).slice(0, 4)]) : [e.scale];
      const sc = scales.find((x) => put(e, x));
      if (sc != null) continue;
      if (!force) return null;
      lost(e, scales[scales.length - 1]);
    }
    return { ok, items, W, H, area, bounds, fixed, room: pk.room, beside: grid.beside };
  };
  const fits = (n: SheetName, s: number) => !!arrange(n, s);
  const bestScale = (n: SheetName) => STANDARD_SCALES.find((s) => fits(n, s)) ?? null;
  /** kusovník ve sloupcích pro formát `n`: nejnižší pás (sloupec 0 nad razítkem, další vlevo), pohledům zůstane ≥ 40 mm */
  const columnsPlan = (n: SheetName): BomPlan => {
    const [W, H] = sheetDims(n);
    const maxLeft = Math.max(0, Math.floor((W - M_LEFT - M - TB.w) / BOM_W));
    const maxBand = H - 2 * M - 40;
    let last: BomPlan | null = null;
    for (let r = 1; r <= bomRows.length; r++) {
      const band = TB.h + tablesHOf(n) + bomBlockH(r);
      if (band > maxBand) break;
      const leftRows = Math.floor(band / BOM_ROW) - 1;
      const c = bomColumns(bomRows, r, leftRows, maxLeft);
      last = { mode: "columns", cols: c.cols, h0: bomBlockH(r), hidden: c.hidden };
      if (!c.hidden) return last;
    }
    // ani ve sloupcích se nevejde: co nejvíc řádků, zbytek se ohlásí (⚠ drawing.bom-overflow)
    return last ?? { mode: "columns", cols: [], h0: 0, hidden: bomRows.length };
  };
  const planMemo = new Map<SheetName, BomPlan>();
  /** plán kusovníku pro formát (auto: nad razítkem, dokud pás nezabere > 40 % rámu a sloupce nedají větší měřítko) */
  function bomPlanFor(n: SheetName): BomPlan {
    if (planAbove.mode !== "above" || bomPlace === "above") return planAbove;
    const hit = planMemo.get(n);
    if (hit) return hit;
    let p: BomPlan;
    const col = columnsPlan(n);
    if (bomPlace === "columns") p = col;
    else {
      const [, H] = sheetDims(n);
      const bandA = TB.h + tablesHOf(n) + planAbove.h0;
      if (bandA > H - 2 * M - 40 || (bandA > 0.4 * (H - 2 * M) && !col.hidden)) p = col;
      else {
        const sc = (q: BomPlan) => STANDARD_SCALES.find((x) => !!arrange(n, x, false, q)) ?? 0;
        p = !col.hidden && sc(col) > sc(planAbove) + 1e-12 ? col : planAbove;
      }
    }
    planMemo.set(n, p);
    return p;
  }
  function tbhFor(n: SheetName): number {
    return TB.h + bomPlanFor(n).h0 + tablesHOf(n);
  }

  let sheet: SheetName;
  let scale: number;
  if (opts.sheet !== "auto") {
    sheet = opts.sheet;
    if (opts.scale === "auto") scale = bestScale(sheet) ?? STANDARD_SCALES[STANDARD_SCALES.length - 1];
    else {
      scale = opts.scale;
      if (!fits(sheet, scale)) {
        // B10f (vlna 24 kolo 3): přetečení s návrhem – nejmenší formát, kam se pohledy v tomto měřítku vejdou, a největší
        // normalizované měřítko na zadaném formátu (GUI tlačítko „Použít“, agent `výkres A2` / `výkres měřítko 1:5`)
        const bigger = SHEET_ORDER.find((n) => fits(n, scale));
        const smaller = bestScale(sheet);
        const sug = [...(bigger ? [{ sheet: bigger, scale }] : []), ...(smaller ? [{ sheet, scale: smaller }] : [])];
        const t = tr("Pohledy se v měřítku {0} nevejdou na list {1}.", scaleLabel(scale), sheet) + (sug.length ? " " + tr("Návrh: {0}.", sug.map((x) => tr("{0} v měřítku {1}", x.sheet, scaleLabel(x.scale))).join(tr(" nebo "))) : "");
        warnings.push(t);
        issues.push({ level: "warn", code: "drawing.warning", kind: "sheet-fit", text: t, data: { scale: scaleLabel(scale), sheet, suggest: sug } });
      }
    }
  } else if (opts.scale !== "auto") {
    scale = opts.scale;
    sheet = SHEET_ORDER.find((n) => fits(n, scale)) ?? "A0";
    if (!fits(sheet, scale)) {
      const t = tr("Pohledy se v měřítku {0} nevejdou ani na A0.", scaleLabel(scale));
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "sheet-fit", text: t, data: { scale: scaleLabel(scale), sheet: "A0" } });
    }
  } else {
    // vlna 27: A3 v 1:1 má přednost před A4 v 1:2 (jako `výkres auto`) – malý díl uprostřed prázdného listu se špatně čte
    // TR28-11: velký díl se zmenší až na 1:5 dřív, než list naroste nad A2 – zábradlí 1,2 × 0,9 m patří na A2, ne na A0
    const tiers: [number, SheetName[]][] = [[1, ["A4", "A3"]], [0.5, ["A4", "A3", "A2"]], [0.2, ["A3", "A2", "A1", "A0"]]];
    let pick: SheetName | undefined;
    for (const [min, on] of tiers) if ((pick = on.find((n) => (bestScale(n) ?? 0) >= min))) break;
    sheet = pick ?? "A0";
    scale = bestScale(sheet) ?? STANDARD_SCALES[STANDARD_SCALES.length - 1];
  }
  // pohledy bez měřítka, které by se vešlo (ani 1:200): nikdy tiše – ⚠ s radou (vlna 22, bod 17)
  if (opts.scale === "auto" && !fits(sheet, scale)) {
    const t = tr("Pohledy se na list {0} nevejdou ani v měřítku {1} – zvolte větší formát, kusovník ve sloupcích nebo na samostatném listu (výkres kusovník sloupce | list)", sheet, scaleLabel(scale));
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.warning", kind: "sheet-fit", text: t, data: { scale: scaleLabel(scale), sheet, cause: "none" } });
  }
  bomPlan = bomPlanFor(sheet);
  TBH = tbhFor(sheet);
  const tablesH = tablesHOf(sheet);
  const holePlan = holePlanFor(sheet);
  // měřítko zmenšené VYŠŠÍM razítkem, než je ISO 7200 (nástrojářská šablona 180×64): s razítkem výšky ISO 7200 by se vešlo
  // větší – Chytré kóty zkusí těsnější místo pro kóty (bod 19, kolo 6). U ISO 7200 / kompaktní se nic nemění.
  const TB_ISO = 38;
  const tbLimited = opts.scale === "auto" && TB.h > TB_ISO + 1e-6 && (STANDARD_SCALES.find((x) => !!arrange(sheet, x, false, bomPlan, TB_ISO + bomPlan.h0 + tablesH)) ?? 0) > scale + 1e-12;
  // tabulky (kusovník, díry, pružiny) zmenšily pohledy pod 1:20: ⚠ s měřítkem bez nich
  if (opts.scale === "auto" && (bomRows.length || tablesH)) {
    const free = STANDARD_SCALES.find((x) => !!arrange(sheet, x, false, NO_BOM, TB.h)) ?? null;
    if (free != null && scale < free - 1e-12 && scale < 1 / 10 - 1e-12) {
      const t = tr("Pohledy zmenšeny na {0} kvůli kusovníku a tabulkám nad razítkem (bez nich {1}) – zvolte větší formát, kusovník ve sloupcích nebo na samostatném listu (výkres kusovník sloupce | list)", scaleLabel(scale), scaleLabel(free));
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "sheet-fit", text: t, data: { scale: scaleLabel(scale), sheet, cause: "tables", free: scaleLabel(free) } });
    }
  }
  if (holePlan.hidden) {
    const t = tr("Tabulka děr ({0} řádků) se na list {1} nevejde – {2} řádků chybí; zvolte větší formát.", holeRows.length, sheet, holePlan.hidden);
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.warning", kind: "hole-table-rows", text: t, data: { rows: holeRows.length, hidden: holePlan.hidden, sheet } });
  }
  if (bomPlan.hidden) {
    const t = tr("Kusovník ({0} řádků) se na list {1} nevejde ani ve sloupcích – {2} řádků chybí; zvolte větší formát nebo kusovník na samostatném listu (výkres kusovník list)", bomRows.length, sheet, bomPlan.hidden);
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.bom-overflow", kind: "bom-overflow", text: t, data: { rows: bomRows.length, hidden: bomPlan.hidden, sheet } });
  }
  const arr = arrange(sheet, scale, true)!;
  const [SW, SH] = [arr.W, arr.H];
  const sideTables = holeRows.length ? holeSide(sheet, SW, SH) : [];

  // bez izometrie se celé rozvržení vystředí do volné plochy listu (s izometrií zůstává vlevo nahoře a izometrie dostane zbytek; s náhledem na zadaném místě se střed nemění)
  let centered = false;
  if (!iso || opts.isoAt) {
    const foot = (it: Item) => inflate(it.rect, it.grid ? atLeast(it.pad, DIM_ROOM + arr.room) : it.pad);
    const bb = boundsOf(arr.items.map(foot));
    const dx = Math.max(0, (arr.area.w - bb.w) / 2) - (bb.x - arr.area.x);
    const dy = Math.max(0, (arr.area.h - bb.h) / 2) - (bb.y - arr.area.y);
    const moved = arr.items.map((it) => ({ ...it, rect: { ...it.rect, x: it.rect.x + dx, y: it.rect.y + dy } }));
    // pohledy mimo mřížku nesmí po posunu vyjet z rámu ani do razítka
    // (volné rozvržení: ani pohledy mřížky, které sahají vedle razítka)
    if (moved.every((it) => (it.grid && !loose && !arr.beside) || it.lost || (inside(foot(it), it.grid ? { x: M_LEFT, y: M, w: arr.W - M_LEFT - M, h: arr.H - 2 * M } : arr.bounds) && !arr.fixed.some((f) => overlaps(foot(it), f))))) {
      arr.items = moved;
      centered = true;
    }
  }

  // vlna 27 (VM27-11): vyvážené rozmístění – celá skupina pohledů po volné ploše listu, ISO pohled se kvůli tomu nezmenší
  // (vystředěný list bez ISO pohledu už vyvážený je)
  if (opts.balance && !centered && !opts.isoNote && !opts.viewShift && !opts.details?.some((x) => !x.after) && !arr.items.some((it) => it.lost || (!it.grid && xt.list.some((x) => x.key === it.v.key && x.at)))) {
    const isoCap = scale * (opts.balloons && meta.components?.length ? 1 : ISO_SCALE);
    const room = { x: M_LEFT + 6, y: M + 6, w: SW - M_LEFT - M - 12, h: SH - 2 * M - 12 };
    const d = balancedShift({
      views: arr.items.map((it) => it.rect),
      feet: arr.items.map((it) => inflate(it.rect, it.grid ? atLeast(it.pad, DIM_ROOM + arr.room) : it.pad)),
      fixed: arr.fixed,
      frame: { x: M_LEFT, y: M, w: SW - M_LEFT - M, h: SH - 2 * M },
      ...(iso && !opts.isoAt ? { iso: (dx: number, dy: number) => {
        const b = largestFree(room, [...arr.items.map((it) => inflate({ ...it.rect, x: it.rect.x + dx, y: it.rect.y + dy }, it.grid ? atLeast(it.pad, 10) : it.pad)), ...arr.fixed], iso!.w, iso!.h, isoCap);
        return b && { x: b.x + (b.w - iso!.w * b.s) / 2, y: b.y + (b.h - iso!.h * b.s) / 2, w: iso!.w * b.s, h: iso!.h * b.s, s: b.s };
      } } : {}),
    });
    if (d) arr.items = arr.items.map((it) => ({ ...it, rect: { ...it.rect, x: it.rect.x + d[0], y: it.rect.y + d[1] } }));
  }
  // celková kóta nad pohledem u samého rámu: je-li dole místo, skupina se posune o chybějící milimetry
  if (opts.balance && !opts.viewShift) {
    const top = Math.min(Infinity, ...arr.items.flatMap((it) => (overall.some((o) => o.key === it.v.key && o.side === "t") ? [it.rect.y - 9 - 1.2 - dimTextSize() - 2.5 - M] : [])));
    if (top < -1e-6) {
      const at = arr.items.map((it) => ({ ...it, rect: { ...it.rect, y: it.rect.y - top } }));
      if (at.every((it) => { const q = inflate(it.rect, { l: 2, r: 2, t: 2, b: 5 }); return q.y + q.h <= SH - M && !arr.fixed.some((f) => overlaps(q, f)); })) arr.items = at;
    }
  }

  // vlna 26: posun celé skupiny pohledů podle skutečných kót – až po vystředění (to zná jen odhad místa pro ně)
  if (opts.viewShift) {
    const [dx, dy] = opts.viewShift;
    arr.items = arr.items.map((it) => ({ ...it, rect: { ...it.rect, x: it.rect.x + dx, y: it.rect.y + dy } }));
  }

  const placed = new Map<string, Placed>();
  const itemOf = new Map<string, Item>();
  for (const it of arr.items) {
    placed.set(it.v.key, { ...it.v, px: it.rect.x, py: it.rect.y, s: it.s });
    itemOf.set(it.v.key, it);
    if (it.lost) {
      const t = it.v.key === "section" ? tr("Řez se na list nevejde – zvolte větší formát nebo menší měřítko.") : /^(aux|cut):/.test(it.v.key) ? tr("Pohled {0} se na list nevejde – zvolte větší formát nebo menší měřítko.", it.name ?? "") : tr("Pohled modelu {0} se na list nevejde – zvolte větší formát nebo menší měřítko.", it.name ?? "");
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "view-lost", text: t, data: { view: it.v.key, sheet, scale: scaleLabel(scale) } });
    }
  }
  /** pohledy hlavního modelu (bez pohledů dalších modelů) */
  const ownViews = () => [...placed.values()].filter((p) => !p.key.startsWith("m:"));

  // přesné zarovnání pohledů do promítacích čar podle hlavního pohledu
  const main = centerView ? placed.get(centerView.key)! : null;
  if (main) {
    for (const p of ownViews()) {
      if (p === main || !itemOf.get(p.key)?.grid) continue;
      const slot = p.key === "section" ? "far" : slotOf(p.key as ViewKey, opts.projection);
      // svislá osa obrazu = Z u pohledů z boku/zezadu/řezů XZ, YZ → stejné y0
      if ((slot === "left" || slot === "right" || slot === "far") && sameUp(p.cam, main.cam)) p.py = main.py + (p.y0 - main.y0) * scale;
      // vodorovná osa = X u pohledů shora/zdola → stejné x0
      if ((slot === "above" || slot === "below") && sameX(p.cam, main.cam)) p.px = main.px + (p.x0 - main.x0) * scale;
    }
  }

  // vlna 27 (VM27-02): posun jednoho pohledu tažením – od místa, které dalo rozvržení
  for (const p of placed.values()) {
    const m = vopt(p.key).move;
    if (!m) continue;
    p.px += m[0];
    p.py += m[1];
    const it = itemOf.get(p.key);
    if (it) it.rect = { ...it.rect, x: p.px, y: p.py };
  }

  for (const p of placed.values()) {
    const h = vopt(p.key).hatch;
    if (h) HATCH_OPT.set(p, h);
  }
  // --- geometrie listu
  const polys: Poly[] = [];
  const texts: DText[] = [];
  // měřítko u pohledu, který ho má jiné než list (ISO 5455)
  for (const c of loner) {
    const p = placed.get(c.v.key);
    if (p && Math.abs(p.s - scale) > 1e-9) texts.push(besideCentring({ x: p.px + (p.w * p.s) / 2, y: p.py - 6, s: `${viewTitleOf(p.key)} (${scaleLabel(p.s)})`.trim(), size: 5, anchor: "middle", bold: true, layer: "text" }, SW, SH));
  }
  for (const p of placed.values()) for (const pl of p.polys) polys.push(polyToSheet(p, pl, pl.layer));

  // řez: šrafy + označení
  let hatchDirs = 0;
  const sec = placed.get(secKey);
  if (section && sec && opts.section) {
    // sestava: šrafy po komponentách (jedna komponenta = jeden vzor, sousední komponenty různé – kolo 7, ISO 128-50); výkres
    // dílu (bez komponent a kusovníku) beze změny jedním vzorem
    const asmSec = !!(meta.components?.length || meta.bom?.length) && section.loopSolid;
    const plan = asmSec ? sectionHatchPlan(section.loops, section.loopSolid!, solidComponentKeys(section.solidBoxes ?? [], meta.components)) : undefined;
    hatchView(sec, section.loops, polys, plan);
    hatchDirs = new Set(plan?.map((k) => sectionHatch(k).angle)).size;
    // označení nad řezem (nad řadou kót, leží-li nad pohledem)
    const above = Math.max((opts.rowPads?.[secKey]?.t ?? 0) - 4, stacks.filter((q) => q.key === secKey && q.side === "t").reduce((m, q) => Math.max(m, q.base0 + q.items.length * STACK_PITCH + 2), overall.some((q) => q.key === secKey && q.side === "t") ? 10 : 0));
    // jediný pohled v řezu: rovina řezu je zřejmá a není ji kde vyznačit – označení se vynechá (ISO 128-3)
    const lone = secKey !== "section" && !ownViews().some((p) => p !== sec && Math.abs(dot(p.cam.d, PLANE_N[opts.section!.plane])) < 1e-6);
    // vlna 27 (V26-11): na středicí značce rámu uhne nadpis kousek stranou (dřív kvůli tomu `výkres auto` vzalo větší formát)
    if (!lone) texts.push(besideCentring({ x: sec.px + (sec.w * sec.s) / 2, y: sec.py - 6 - above, s: Math.abs(sec.s - scale) > 1e-9 ? `A–A (${scaleLabel(sec.s)})` : "A–A", size: 5, anchor: "middle", bold: true, layer: "text" }, SW, SH));
    if (section.split) {
      // poloviční řez: hranicí pohledu a řezu je osa souměrnosti
      const a = toSheet(sec, section.split.axis ? [sec.x0, section.split.c] : [section.split.c, sec.y0]);
      const b = toSheet(sec, section.split.axis ? [sec.x0 + sec.w, section.split.c] : [section.split.c, sec.y0 + sec.h]);
      const u: Vec2 = section.split.axis ? [3, 0] : [0, 3];
      polys.push({ layer: "center", pts: [[a[0] - u[0], a[1] - u[1]], [b[0] + u[0], b[1] + u[1]]] });
    }
    if (!lone) cuttingPlane(opts.section.plane, opts.section.offset, new Map(ownViews().map((p) => [p.key, p])), polys, texts, warnings, section.view.cam);
  }

  // pohledy dalších modelů: popisek s názvem a vlastním měřítkem
  const modelOut: NonNullable<DrawingResult["models"]> = [];
  for (const x of models) {
    const p = placed.get(x.v.key);
    if (!p) continue;
    texts.push({ x: p.px + (p.w * p.s) / 2, y: p.py + p.h * p.s + 8, s: `${x.m.name} (${scaleLabel(p.s)})`, size: 4, anchor: "middle", bold: true, layer: "text" });
    modelOut.push({ id: x.m.id, key: x.v.key, scale: scaleLabel(p.s), scaleValue: p.s, x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s });
  }

  // pomocné pohledy a řezy lomenou čarou (popisky, šipky / čáry řezu v rodiči, šrafy), částečné řezy a přerušení
  const extraOut = decorateExtras(xt, placed, scale, polys, texts, SW, SH);
  const wholeOut = [...(section?.whole?.length && sec ? [{ p: sec, w: section.whole }] : []), ...xt.list.flatMap((x) => (x.whole?.length && placed.get(x.key) ? [{ p: placed.get(x.key)!, w: x.whole }] : []))].flatMap(({ p, w }) => w.map((o) => ({ name: o.name, polys: o.polys.map((l) => l.map((q) => toSheet(p, q))) })));

  const threadOut: SheetThread[] = [...placed.values()].flatMap((p) => (p.brk?.length || !p.cam || !p.ents ? [] : faceMarks(p.cam, p.ents, faceThreads).map((t) => ({ c: toSheet(p, t.c), r: t.r * p.s, R: t.R * p.s, view: p.key }))));

  // izometrie do největšího volného místa
  let isoRect: Rect | null = null;
  let isoPlaced: Placed | null = null;
  if (iso) {
    const busy = [...arr.items.map((it) => inflate(it.rect, it.grid ? atLeast(it.pad, 10) : it.pad)), ...arr.fixed];
    // C7 (vlna 24 kolo 3): izometrie výkresu dílu je jen názorná – nejvýš v polovičním měřítku listu, místo patří kótovaným
    // pohledům; izometrie sestavy nese pozice (balónky) a zůstává v měřítku listu
    const isoCap = opts.balloons && meta.components?.length ? 1 : ISO_SCALE;
    const best = opts.isoAt
      ? { x: opts.isoAt.x, y: opts.isoAt.y, w: iso.w * opts.isoAt.scale, h: iso.h * opts.isoAt.scale, s: opts.isoAt.scale }
      : largestFree({ x: M_LEFT + 6, y: M + 6, w: SW - M_LEFT - M - 12, h: SH - 2 * M - 12 }, busy, iso.w, iso.h, scale * isoCap);
    const aside = opts.isoAt ? undefined : opts.details?.find((x) => x.iso && x.at)?.iso;
    if (best && aside) Object.assign(best, { x: aside.x, y: aside.y, s: best.s * aside.f, w: iso.w * best.s * aside.f, h: iso.h * best.s * aside.f });
    // vlna 27 (VM27-03): vlastní měřítko ISO pohledu – střed zůstane, kde by byl, měřítko se napíše pod obraz
    const isoS = ownScale("iso");
    if (best && isoS) {
      const [cx, cy] = [best.x + best.w / 2, best.y + best.h / 2];
      best.s = isoS;
      [best.w, best.h] = [iso.w * isoS, iso.h * isoS];
      [best.x, best.y] = [cx - best.w / 2, cy - best.h / 2];
    }
    const isoM = vopt("iso").move;
    if (best && isoM) [best.x, best.y] = [best.x + isoM[0], best.y + isoM[1]];
    if (best && isoS) texts.push({ x: best.x + best.w / 2, y: best.y + best.h + 5, s: scaleLabel(best.s), size: 3.5, anchor: "middle", layer: "text" });
    else if (best && opts.isoNote && opts.isoAt) texts.push({ x: best.x + best.w / 2, y: best.y + best.h + 5, s: scaleLabel(best.s), size: 3.5, anchor: "middle", layer: "text" });
    else if (best && opts.isoNote) {
      // V26-03: jen normalizované měřítko a popis; moc malý obrázek (pod 18 mm) list jen zaplní – vynechá se
      const k = STANDARD_SCALES.find((x) => x <= best.s + 1e-9 && iso!.h * x + 7 <= best.h + 1e-6);
      best.s = k && Math.max(iso.w, iso.h) * k >= 18 ? k : 0;
      if (best.s) texts.push({ x: best.x + best.w / 2, y: best.y + (best.h + iso.h * best.s) / 2 + 5, s: scaleLabel(best.s), size: 3.5, anchor: "middle", layer: "text" });
    }
    if (best && best.s > 0) {
      const p: Placed = { ...iso, s: best.s, px: best.x + (best.w - iso.w * best.s) / 2, py: best.y + (best.h - iso.h * best.s) / 2 };
      if (opts.isoView?.style === "shaded") {
        const img = shadeIso(exploded?.shape ?? shape, p);
        if (img) polys.push(img);
      }
      for (const pl of p.polys) polys.push(polyToSheet(p, pl, pl.layer === "hidden" ? "hidden" : "thin"));
      if (exploded) for (const l of uniqueLines(seenTrails(exploded, p).map(([a, b]) => [toSheet(p, proj(p.cam, a)), toSheet(p, proj(p.cam, b))]))) polys.push({ layer: "center", pts: l });
      isoRect = { x: p.px, y: p.py, w: iso.w * best.s, h: iso.h * best.s };
      isoPlaced = p;
    }
  }

  // osy a kóty
  const circles = circlesAll;
  const ortho = ownViews();
  if (opts.centerLines) {
    const frame = { x: M_LEFT, y: M, w: SW - M_LEFT - M, h: SH - 2 * M };
    for (const p of ortho) {
      const n0 = polys.length;
      centerLines(p, circles, polys, frame, !!meta.gears?.length, [...weldInView(p.cam, meta.weldArcs), ...curveArcs2d(p.cam)], p === sec || big || partCount > 1 || xt.list.some((x) => x.kind === "cut" && x.key === p.key), big || partCount > 1);
      if (full.has(p.key)) polys.push(...polys.splice(n0).flatMap((pl) => clipPolyRect(pl.pts, [p.px - 3, p.py - 3, p.px + p.w * p.s + 3, p.py + p.h * p.s + 3]).map((pts) => ({ ...pl, pts, arc: undefined }))));
    }
    // zjednodušené pružiny: čerchované osy drátu podél viditelného obrysu vinutí (drawing-springs.ts) – v pohledech i v řezu
    // A–A (obal pružiny se v řezu nešrafuje, osy drátu ho odliší od pouzdra)
    if (meta.springs?.length) for (const p of ortho) for (const pts of springWireLines(p.cam, p.polys, meta.springs, (q) => toSheet(p, q))) polys.push({ layer: "center", pts });
    // osa trubky v ohybech (rovné kusy mají osu válce)
    for (const t of tubeTabs) for (const p of ortho) if (!p.key.startsWith("cut:") && !p.brk) for (const l of t.axes) polys.push({ layer: "center", pts: l.map((q) => at(p, q)) });
    for (const x of models) {
      const p = placed.get(x.v.key);
      if (p && x.m.view !== "iso") centerLines(p, circlesOf(x.shape), polys, frame);
    }
  }
  const generated: GenItem[] = [];
  const gen = opts.genEdit;
  let outerRing: DrawingResult["outerRing"];
  const rings = new Set<number>(); // osy, kolem kterých už Ø obálky na listu je
  for (const o of overall) {
    const p = placed.get(o.key);
    if (!p || !(p.w > 0) || full.has(o.key)) continue; // výřez celkový rozměr neukazuje
    // kóta skrytá / posunutá výběrem ve výkresu: posun kolmo ke kótě mění odsazení od pohledu (nejméně 2 mm)
    const id = `dim:${o.key}:${o.side}`;
    if (gen?.off?.includes(id)) continue;
    const mv = gen?.move?.[id];
    const off = Math.max(2, 9 - (mv ? (o.side === "t" ? mv[1] : mv[0]) : 0));
    const [np, nt] = [polys.length, texts.length];
    const b = { x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s };
    // přerušený pohled: kóta přes přerušení nese skutečný rozměr
    const tw = p.brk ? decompress1(p.x0 + p.w, p.brk, 0) - decompress1(p.x0, p.brk, 0) : p.w;
    const th = p.brk ? decompress1(p.y0 + p.h, p.brk, 1) - decompress1(p.y0, p.brk, 1) : p.h;
    // MO28-46: sestava s kruhovou obálkou – oba rozměry kolmo na osu udá jeden Ø
    const ring = meta.components?.length && !o.key.startsWith("m:") ? roundEnvelope(circles, meta.components.map((x) => x.bbox), o.side === "t" ? p.cam.x : cross(p.cam.d, p.cam.x)) : -1;
    if (ring >= 0 && rings.has(ring)) continue;
    // MO28-50: obrys z kruhového pole konců – místo šířky a výšky obálky jediný Ø opsané kružnice
    const tips = ring < 0 && !p.brk && meta.components?.length && !o.key.startsWith("m:") ? tipRing(shape, circles, o.side === "t" ? p.cam.x : cross(p.cam.d, p.cam.x)) : null;
    if (tips) {
      if (rings.has(tips.k)) continue;
      rings.add(tips.k);
      outerRing = { axis: tips.k, d: 2 * tips.r };
      const c = toSheet(p, proj(p.cam, tips.c));
      const e = tips.r * p.s;
      if (o.side === "t") linearDim(polys, texts, [c[0] - e, b.y], [c[0] + e, b.y], [0, -1], off, 2 * tips.r, "Ø");
      else linearDim(polys, texts, [b.x, c[1] + e], [b.x, c[1] - e], [-1, 0], off, 2 * tips.r, "Ø");
      // opsaná kružnice v pohledu podél osy: k čemu Ø patří
      for (const q of ortho) {
        if (q.brk || full.has(q.key) || Math.abs(q.cam.d[tips.k]) < 1 - 1e-6) continue;
        const f = toSheet(q, proj(q.cam, tips.c));
        // osový kříž dosáhne k opsané kružnici, ne jen k náboji (MO28-100)
        for (const l of polys) {
          if (l.layer !== "center" || l.pts.length !== 2) continue;
          const k = Math.abs(l.pts[0][1] - f[1]) + Math.abs(l.pts[1][1] - f[1]) < 0.1 ? 0 : Math.abs(l.pts[0][0] - f[0]) + Math.abs(l.pts[1][0] - f[0]) < 0.1 ? 1 : -1;
          const L = tips.r * q.s + 2.5;
          if (k === -1 || Math.abs(l.pts[0][k] + l.pts[1][k] - 2 * f[k]) > 0.1 || Math.abs(l.pts[1][k] - l.pts[0][k]) >= 2 * L) continue;
          l.pts = k ? [[f[0], f[1] - L], [f[0], f[1] + L]] : [[f[0] - L, f[1]], [f[0] + L, f[1]]];
        }
        polys.push({ layer: "center", pts: Array.from({ length: 181 }, (_, i): Vec2 => [f[0] + tips.r * q.s * Math.cos((i * Math.PI) / 90), f[1] + tips.r * q.s * Math.sin((i * Math.PI) / 90)]) });
      }
      for (const t of texts.slice(nt)) clearCentringMarks(t, SW, SH, o.side === "t" ? [b.x, b.x + b.w] : [b.y, b.y + b.h]);
      genCapture(generated, id, "dim", polys, texts, np, nt);
      continue;
    }
    if (ring >= 0) rings.add(ring);
    const pre = ring >= 0 ? "Ø" : "";
    if (o.side === "t") linearDim(polys, texts, [b.x, b.y], [b.x + b.w, b.y], [0, -1], off, tw, pre);
    else linearDim(polys, texts, [b.x, b.y + b.h], [b.x, b.y], [-1, 0], off, th, pre);
    // text kóty u rámu nesmí ležet na centrovací značce (ISO 5457) – posune se podél kótovací čáry (vlna 22, bod 19, kolo 6)
    for (const t of texts.slice(nt)) clearCentringMarks(t, SW, SH, o.side === "t" ? [b.x, b.x + b.w] : [b.y, b.y + b.h]);
    // vlna 26: ani na čáře řezu A–A (vede středem sestavy přesně tam, kde má kóta text) – posune se podél kótovací čáry
    for (const t of texts.slice(nt)) {
      const k = o.side === "t" ? 0 : 1;
      const at = k ? t.y : t.x;
      if (polys.some((q) => q.layer === "cut" && !q.fill && q.pts.length === 2 && Math.abs(q.pts[0][k] - q.pts[1][k]) < 0.01 && Math.abs(q.pts[0][k] - at) < 5 && Math.min(q.pts[0][1 - k], q.pts[1][1 - k]) < (k ? t.x : t.y) + 1 && Math.max(q.pts[0][1 - k], q.pts[1][1 - k]) > (k ? t.x : t.y) - 5) && (k ? b.h : b.w) > 30) {
        if (k) t.y += 9;
        else t.x += 9;
      }
    }
    genCapture(generated, id, "dim", polys, texts, np, nt);
  }
  const stackOut: NonNullable<DrawingResult["stacks"]> = [];
  if (opts.dimensions === "auto") {
    const done = new Set<string>();
    for (const st of stacks) {
      const p = placed.get(st.key);
      if (p) stackOut.push({ view: st.key, side: st.side, count: diameterStack(p, st, polys, texts, meta.threads ?? []) });
    }
    for (const ax of turnedCylinders(circles)) for (const k of ax.keys) done.add(k);
    // odkazy „n× Ø d“ se kladou mimo obrysy pohledů na místo, kde nepřekryjí žádnou čáru ani jiný text
    const occ = new Occupancy();
    for (const pl of polys) if (!pl.fill) occ.addPoly(pl.pts);
    for (const t of texts) occ.addText(t);
    for (const f of arr.fixed) occ.addRect(f);
    if (isoRect) occ.addRect(isoRect);
    const hulls = new Map<string, Vec2[]>();
    for (const p of placed.values()) hulls.set(p.key, convexHull(p.polys.filter((pl) => pl.layer !== "hidden").flatMap((pl) => pl.pts.map((q) => toSheet(p, q)))));
    holeLeaders(ortho.filter((p) => !full.has(p.key)), circles, polys, texts, meta.threads ?? [], done, occ, hulls, { x: M_LEFT + 2, y: M + 2, w: SW - M_LEFT - M - 4, h: SH - 2 * M - 4 });
  }

  // tabulka děr: značky v pohledu
  if (holeRows.length) {
    const marks: { h: (typeof holeRows)[number]; p: Placed; q: Vec2 }[] = [];
    for (const h of holeRows) {
      const p = placed.get(h.view);
      if (!p) continue;
      const q = toSheet(p, h.c);
      polys.push({ layer: "dim", pts: [[q[0] - 2, q[1]], [q[0] + 2, q[1]]] }, { layer: "dim", pts: [[q[0], q[1] - 2], [q[0], q[1] + 2]] });
      marks.push({ h, p, q });
    }
    // vlna 24, kolo 6 (vd1 – REG4-2-9): písmeno díry (A1 …) mimo kružnici díry, obrys, osy a jiné texty – šikmo u kružnice,
    // první volné místo (vpravo nahoře, vlevo nahoře, vpravo dole, vlevo dole; dál od díry); dřív 1,2 mm od středu = přes
    // kružnici Ø8 v 1:1 (⚠ text × geometrie u každé díry → stav výstupu pracovní)
    const occT = new Occupancy();
    for (const pl of polys) if (!pl.fill && !pl.img) occT.addPoly(pl.pts);
    for (const t of texts) occT.addText(t);
    for (const { h, p, q } of marks) {
      const size = 2.5;
      const w = h.tag.length * size * CHAR_W;
      const rs = (h.d / 2) * p.s;
      const at = (dist: number, sx: number, sy: number): DText => {
        const o = dist * Math.SQRT1_2;
        return { x: sx > 0 ? q[0] + o : q[0] - o - w, y: sy < 0 ? q[1] - o - 0.2 * size : q[1] + o + 0.8 * size, s: h.tag, size, layer: "dim" };
      };
      const cands: DText[] = [];
      for (const dist of [rs + 1, rs + 2.5, rs + 5, rs + 8]) for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) cands.push(at(dist, sx, sy));
      const free = (t: DText) => {
        const b = textBox(t);
        return occT.free({ x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] });
      };
      const t = cands.find(free) ?? { x: q[0] + 1.2, y: q[1] - 1.2, s: h.tag, size, layer: "dim" };
      texts.push(t);
      occT.addText(t);
    }
    // počátek souřadnic tabulky: levý dolní roh obrysu pohledu (RZ28-06)
    const p0 = holeRows.length > HOLE_SPLIT ? placed.get(holeView) : undefined;
    if (p0 && hv0) {
      const [x, y] = toSheet(p0, [hv0.x0, hv0.y0 + hv0.h]);
      polys.push({ layer: "dim", pts: Array.from({ length: 25 }, (_, i): Vec2 => [x + 1.3 * Math.cos((i * Math.PI) / 12), y + 1.3 * Math.sin((i * Math.PI) / 12)]) });
      texts.push({ x: x - 2.2, y: y + 4.6, s: "0", size: 3.5, bold: true, anchor: "end", layer: "dim" });
    }
  }
  // detailní pohledy
  const details: NonNullable<DrawingResult["details"]> = [];
  // vlna 24, kolo 6 (vd1): detail se nepokládá přes jiný pohled, izometrii, razítko ani dřívější detail (dřív 20 mm vpravo od
  // zdrojového pohledu bez ohledu na boční pohled – osa díry bočního pohledu pak vedla přes popis „A (2:1)“)
  // pohledy s okrajem 3 mm – osové čáry přesahují obrys o 2–3 mm
  const dBusy: Rect[] = [...placed.values()].map((q) => ({ x: q.px - 3, y: q.py - 3, w: q.w * q.s + 6, h: q.h * q.s + 6 })).concat(isoRect ? [isoRect] : [], [{ x: SW - M - TB.w, y: SH - M - TBH, w: TB.w, h: TBH }, ...sideTables]);
  for (const d of opts.details ?? []) {
    const p = placed.get(d.view);
    if (!p) {
      warnings.push(tr("Detail {0}: pohled {1} není na listu.", d.label, d.view));
      continue;
    }
    const res = detailView(d, p, SW, SH, TBH, polys, texts, details, dBusy, !!opts.isoNote);
    const last = details[details.length - 1];
    if (res && last) dBusy.push({ x: last.x, y: last.y - 8, w: last.w, h: last.h + 8 });
    if (!res) warnings.push(tr(d.win ? "Detail {0}: v okně není žádná geometrie." : "Detail {0}: v kruhu není žádná geometrie.", d.label));
  }
  // pozice (balónky) komponent sestavy – po pohledech, bez překryvů s texty, kótami, tabulkami a rámem (vlna 22, bod 17)
  const balloons: NonNullable<DrawingResult["balloons"]> = [];
  let balloonInfo: DrawingResult["balloonInfo"];
  if (opts.balloons && meta.components?.length) {
    const blocked: Rect[] = [{ x: SW - M - TB.w - 2, y: SH - M - TBH - 2, w: TB.w + 2, h: TBH + 2 }];
    if (bomPlan.mode === "columns" && bomPlan.cols.length > 1) blocked.push({ x: SW - M - TB.w - (bomPlan.cols.length - 1) * BOM_W - 2, y: SH - M - TBH - 2, w: (bomPlan.cols.length - 1) * BOM_W + 2, h: TBH + 2 });
    if (meta.revisions?.length) blocked.push({ x: SW - M - 124 - 2, y: M, w: 126, h: 6 + (meta.revisions.length + 1) * 6 + 2 });
    // pozice neleží na kružnici, která v pohledu vyznačuje detail (MO28-62)
    for (const d of opts.details ?? []) {
      const p = placed.get(d.view);
      if (!p || d.win) continue;
      const [x, y] = toSheet(p, [d.cx, d.cy]);
      blocked.push({ x: x - d.r * p.s - 1, y: y - d.r * p.s - 1, w: 2 * d.r * p.s + 2, h: 2 * d.r * p.s + 2 });
    }
    const boxB: Rect = { x: M_LEFT + 2, y: M + 2, w: SW - M_LEFT - M - 4, h: SH - 2 * M - 4 };
    // rozložený pohled nese všechny pozice, které uživatel nedal jinému pohledu
    const inEx = (it: BalloonItem) => !!exploded && !!isoPlaced && (opts.balloonViews?.[String(it.pos)] ?? "iso") === "iso";
    const ex = exploded;
    const exInfo = ex && isoPlaced ? drawBalloons(ex.items.filter(inEx), [], isoPlaced, null, { ...opts, sectionIn: undefined }, polys, texts, balloons, [...blocked, ...ortho.map((p) => ({ x: p.px - 1, y: p.py - 1, w: p.w * p.s + 2, h: p.h * p.s + 2 }))], boxB, { edit: gen, out: generated }, (p) => ownerMap(ex.shape, ex.items.filter(inEx), p.cam, { x0: p.x0, y0: p.y0, w: p.w, h: p.h })) : null;
    const flat = exInfo ? meta.components.filter((it) => !inEx(it)) : meta.components;
    balloonInfo = drawBalloons(flat, ortho, exInfo ? null : isoPlaced, centerView ? centerView.key : null, opts, polys, texts, balloons, [...blocked, ...(exInfo && isoRect ? [isoRect] : [])], boxB, { edit: gen, out: generated }, (p) => {
      // N22-08: která součást je v pohledu vidět – kotva na viditelné ploše, odkaz mimo cizí díly (w26vykres/owner.ts)
      const cut = opts.section && section && p.key === secKey ? opts.section : null;
      if (cut?.kind === "half") return null;
      const n = cut ? PLANE_N[cut.plane] : null;
      return ownerMap(shape, flat, p.cam, { x0: p.x0, y0: p.y0, w: p.w, h: p.h }, cut && n ? { depth: cut.offset * dot(n, p.cam.d), keep: (i) => !!uncut?.keep(i, [{ n, at: cut.offset }]), sig: uncut?.sig ?? "" } : undefined);
    }, big);
    if (exInfo) balloonInfo = { ...balloonInfo, lost: balloonInfo.lost + exInfo.lost, crossings: balloonInfo.crossings + exInfo.crossings, ...(balloonInfo.through || exInfo.through ? { through: [...(balloonInfo.through ?? []), ...(exInfo.through ?? [])] } : {}) };
  }

  // značky svarů ISO 2553 z 3D svarů (drawing-welds.ts)
  if (meta.welds?.length && opts.weldSymbols !== false) {
    const wv = ortho.filter((p) => p.key in VIEW_LABEL && p.key !== "iso").map((p) => ({ key: p.key, d: p.cam.d, rect: [p.px, p.py, p.w * p.s, p.h * p.s] as [number, number, number, number], at: (q: Vec3) => at(p, q) }));
    const busy = [...placed.values()].map((p) => ({ x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s })).concat(isoRect ? [isoRect] : [], [{ x: SW - M - TB.w, y: SH - M - TBH, w: TB.w, h: TBH }, ...sideTables]);
    for (const t of texts) {
      const [x0, y0, x1, y1] = textBox(t);
      busy.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
    for (const pl of polys) if (pl.layer === "dim" && pl.pts.length > 1) busy.push(rectOfPts(pl.pts, 0.5));
    // U12 (w24r4-ux2): odkazová čára značky svaru na výkresu sestavy nekříží odkazové čáry pozic (⚠ překryv „odkazová čára × kóta“)
    const posLeaders = balloons.filter((b) => b.a).map((b): [Vec2, Vec2] => {
      const l = Math.hypot(b.a![0] - b.x, b.a![1] - b.y) || 1;
      const r0 = b.r ?? 4;
      return [[b.x + ((b.a![0] - b.x) / l) * r0, b.y + ((b.a![1] - b.y) / l) * r0], b.a!];
    });
    weldSymbolsOnSheet(meta.welds, wv, polys, texts, { left: M_LEFT + 3, right: SW - M - 3, top: M + 3, bottom: SH - M - 3 }, busy, posLeaders);
  }

  // popisy ploch a oblastní úpravy z modelu (vlna 23, R2 / R3) – odkaz se šipkou / tečkou, tlustá čerchovaná čára 04.2
  let pmiOut: NonNullable<DrawingResult["pmi"]> = [];
  if (meta.pmi?.length) {
    const occ = new Occupancy();
    for (const pl of polys) if (!pl.fill) occ.addPoly(pl.pts);
    for (const t of texts) occ.addText(t);
    occ.addRect({ x: SW - M - TB.w - 2, y: SH - M - TBH - 14, w: TB.w + 2, h: TBH + 14 });
    for (const q of sideTables) occ.addRect(q);
    pmiOut = pmiOnSheet(shape, meta.pmi, ortho.filter((p) => p.key in VIEW_LABEL && p.key !== "iso"), polys, texts, { x: M_LEFT + 2, y: M + 2, w: SW - M_LEFT - M - 4, h: SH - 2 * M - 4 }, occ);
    for (const o of pmiOut) {
      if (o.range) {
        const text = tr("oblastní úprava {0} „{1}“ (F{2}): rozsah {3}–{4} mm přesahuje plochu dlouhou {5} mm – na listu oříznuto; opravte rozsah v modelu (úprava F{2} … od a do b)", o.ref ?? "", o.text, o.face + 1, fmt(o.range.from), fmt(o.range.to), fmt(o.range.len));
        warnings.push(text);
        issues.push({ level: "warn", code: "drawing.pmi-range", kind: "other", text, data: { id: o.id, face: o.face + 1, len: o.range.len } });
      }
      if (o.state === "ok") continue;
      const what = o.kind === "treatment" ? tr("oblastní úprava {0} „{1}“ (F{2})", o.ref ?? "", o.text, o.face + 1) : tr("popis „{0}“ (F{1})", o.text, o.face + 1);
      const text = o.state === "lost" ? tr("{0}: plocha modelu se změnila – na listu se nekreslí; označte plochu znovu (výkres stav ukáže plochy)", what) : o.kind === "treatment" ? tr("{0}: žádný pohled neukazuje plochu z boku – přidejte pohled (výkres pohledy …)", what) : tr("{0}: plocha není vidět v žádném pohledu – přidejte pohled", what);
      warnings.push(text);
      issues.push({ level: "warn", code: o.state === "lost" ? "drawing.pmi-lost" : "drawing.pmi-unplaced", kind: "other", text, data: { id: o.id, face: o.face + 1, state: o.state } });
    }
  }
  const legend = zoneLegendOf(meta.pmi?.filter((m) => pmiOut.some((o) => o.id === m.id && o.state === "ok")));
  const tbMeta0: DrawingMeta = legend.length ? { ...meta, zoneLegend: legend } : meta.zoneLegend ? { ...meta, zoneLegend: undefined } : meta;
  const tbMeta: DrawingMeta = opts.overview ? { ...tbMeta0, overview: true } : tbMeta0;

  // rám, centrovací značky, zóny, razítko
  const marks = frame(SW, SH, polys);
  const zones = opts.zones ? zoneGrid(SW, SH, polys, texts) : undefined;
  // kolo 10 (msg2, T04-3): tabulka R23 „Kóty k potvrzení zákazníkem“ je samostatná tabulka (w25msg2/legend-table.ts), ne patička razítka
  const tbInfo = titleBlock(SW, SH, sheet, scale, opts.projection, meta.dimLegend?.length ? { ...tbMeta, dimLegend: undefined } : tbMeta, polys, texts, tablesH, bomPlan.h0);
  let yTop = SH - M - TB.h;
  const tables: NonNullable<DrawingResult["tables"]> = [{ kind: "title", x: SW - M - TB.w, y: SH - M - TB.h, w: TB.w, h: TB.h }];
  if (bomPlan.mode === "above" || bomPlan.mode === "columns") {
    // sloupec 0 nad razítkem, další sloupce vlevo od razítka (dosedají na spodní rám, stejně vysoké jako pás)
    bomPlan.cols.forEach((rows, i) => {
      if (!rows.length) return;
      const x = SW - M - TB.w - i * BOM_W;
      const yb = i === 0 ? yTop : SH - M;
      partsList(x, yb, rows, polys, texts, bomPlan.cols.flat());
      tables.push({ kind: "bom", x, y: yb - bomBlockH(rows.length), w: BOM_W, h: bomBlockH(rows.length) });
    });
    yTop -= bomPlan.h0;
  } else if (bomPlan.mode === "sheet") {
    // kusovník na samostatném listu (výkres kusovník list): odkaz nad razítkem
    texts.push({ x: SW - M - TB.w + 1.5, y: yTop - 2.2, s: tr("Kusovník: samostatný list"), size: 2.8, anchor: "start", layer: "text" });
    yTop -= bomPlan.h0;
  }
  if (holeRows.length) {
    const parts = holePlan.blocks;
    const th = holeH(sheet);
    const bands: Rect[] = [{ x: SW - M - TB.w, y: yTop - th, w: TB.w, h: th }];
    if (parts.length === 1) holeTable(SW - M - TB.w, yTop, holeRows, polys, texts);
    else {
      const kinds = holeKinds(holeRows);
      parts.forEach((rows, i) => {
        const x = SW - M - TB.w * (i + 1);
        const h = (i ? Math.ceil(rows.length / 5) + 1 : holePlan.lines) * HOLE_ROW;
        if (rows.length || !i) longHoleTable(x, yTop - th, h, rows, polys, texts, i ? [] : kinds);
        if (i && rows.length) bands.push({ x, y: yTop - th, w: TB.w, h });
      });
    }
    // tabulka nesmí ležet přes pohledy (plný list v pevném měřítku) – jinak varování s pohledy
    const hit = ownViews().filter((p) => bands.some((band) => overlaps({ x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s }, band)));
    if (hit.length) {
      const t = tr("Tabulka děr ({0} řádků) překrývá pohled {1} – zvolte větší list nebo menší měřítko.", holeRows.length, hit.map((p) => viewName(p.key)).join(", "));
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "hole-table-overlap", text: t, data: { rows: holeRows.length, views: hit.map((p) => p.key) } });
    }
    tables.push(...bands.map((b) => ({ kind: "holes" as const, ...b })));
  }
  // tabulka údajů pružiny (EN ISO 2162-2) nad tabulkou děr / kusovníkem – místo je v TBH
  if (opts.springTable && meta.springData?.length) {
    drawSpringTables(SW - M - TB.w, yTop - holeH(sheet), TB.w, meta.springData, polys, texts);
    tables.push({ kind: "springs", x: SW - M - TB.w, y: yTop - holeH(sheet) - springH + tubeH, w: TB.w, h: springH - tubeH });
  }
  if (tubeTabs.length) {
    const top = yTop - holeH(sheet) - springH;
    drawTubeTables(SW - M - TB.w, top + tubeH, TB.w, tubeTabs, polys, texts);
    const band: Rect = { x: SW - M - TB.w, y: top, w: TB.w, h: tubeH - 3 };
    tables.push({ kind: "tubes", ...band });
    const hit = ownViews().filter((p) => overlaps({ x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s }, band));
    if (hit.length || top < M + 2) {
      const t = tr("Tabulka trubky se na list nevejde vedle pohledů – zvolte větší list nebo menší měřítko.");
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "tube-table-overlap", text: t, data: { views: hit.map((p) => p.key) } });
    }
  }
  if (techH) {
    const y0 = yTop - holeH(sheet) - springH - techH;
    if (opts.techPlace === "sheet") texts.push({ x: SW - M - TB.w + 1.5, y: y0 + 3.4, s: tr("Technické podmínky ({0}): samostatný list", techRows.length), size: 2.8, anchor: "start", layer: "text" });
    else {
      drawTechTable(SW - M - TB.w, y0, TB.w, techRows, polys, texts);
      const band: Rect = { x: SW - M - TB.w, y: y0, w: TB.w, h: techH - 3 };
      tables.push({ kind: "tech", ...band });
      const hit = ownViews().filter((p) => overlaps({ x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s }, band));
      if (hit.length || y0 < M + 2) {
        const t = tr("Tabulka technických podmínek ({0}) se na list nevejde – dejte ji na samostatný list (výkres podmínky list), nebo zvolte větší list.", techRows.length);
        warnings.push(t);
        issues.push({ level: "warn", code: "drawing.warning", kind: "tech-table-overlap", text: t, data: { rows: techRows.length, views: hit.map((p) => p.key) } });
      }
    }
  }
  let gearBox: Rect | null = null;
  if (gearTabs.length) {
    // pravý horní roh (R22): spodní hrana pásu = horní hrana + výška; překryv s pohledy = varování jako u tabulky děr
    const g = drawGearTables(SW - M, gearTop + gearH, gearTabs, polys, texts);
    gearBox = g;
    warnings.push(...g.warnings);
    const hit = ownViews().filter((p) => overlaps({ x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s }, g));
    if (hit.length) {
      const t = tr("Tabulka ozubení překrývá pohled {0} – zvolte větší list nebo menší měřítko.", hit.map((p) => viewName(p.key)).join(", "));
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "gear-table-overlap", text: t, data: { tables: gearTabs.length, views: hit.map((p) => p.key) } });
    }
  }
  const revZoneAt = meta.revisions?.length ? revisionTable(SW, meta.revisions, polys, texts, !!zones) : [];
  if (meta.revisions?.length) tables.push({ kind: "revisions", x: SW - M - 124, y: M, w: 124, h: 6 + (meta.revisions.length + 1) * 6 });
  // vlna 24, kolo 6 (vd1 – RPL-QA-FULL-14-TAB-RAM): centrovací značka rámu končí na rámu i u tabulky ozubení (pravý horní roh
  // sahá na A4 na šířku přes polovinu výšky listu – značka vedla přes hodnotu „36“ v tabulce: ⚠ text × rám)
  if (meta.dimLegend?.length) {
    const lg = placeLegendTable(meta.dimLegend, { title: tables[0], frame: { x: M_LEFT, y: M, w: SW - M_LEFT - M, h: SH - 2 * M }, busy: [...[...placed.values()].map((q) => ({ x: q.px, y: q.py, w: q.w * q.s, h: q.h * q.s })), ...tables.slice(1), ...(gearBox ? [gearBox] : []), ...(isoRect ? [isoRect] : [])], shift: (opts as { legendShift?: [number, number] }).legendShift ?? null }, polys, texts);
    tables.push({ kind: "r23", ...lg.rect });
    if (!lg.fits) {
      const t = tr("tabulka „Kóty k potvrzení zákazníkem“ (r23) přesahuje rám nebo překrývá pohled / tabulku – posuňte ji: výkres upravit r23 posun=\"dx dy\" (y nahoru)");
      warnings.push(t);
      issues.push({ level: "warn", code: "drawing.warning", kind: "legend-table", text: t, data: { x: Math.round(lg.rect.x), y: Math.round(lg.rect.y) } });
    }
  }
  // MO28-59: obrys rotačního dílu v tabulce bodů
  let profile: ProfileOnSheet | undefined;
  if (opts.profileTable) {
    const o = outline(partGeom(shape));
    const p = placed.get(secKey) ?? placed.get("front");
    profile = (o && p && onSheet(o, p, opts.profileTable.letters)) || undefined;
    if (profile && p) {
      const busy = new Occupancy();
      for (const l of polys) busy.addPoly(l.pts);
      for (const t of texts) busy.addText(t);
      for (const t of tables) busy.addRect(t);
      const rect = drawProfileTable(profile, opts.profileTable, { polys, texts, busy, to: (q) => toSheet(p, q), details, frame: { x: M_LEFT + 2, y: M + 2, w: SW - M_LEFT - M - 4, h: SH - 2 * M - 4 }, num: fmtVal });
      tables.push({ kind: "points", ...rect });
    }
  }
  trimCentringMarks(marks, gearBox ? [...tables, gearBox] : tables, SW, SH);
  // vlna 25 a15b: nativní QR kód odkazu (cad/drawing-qr.ts) – volné místo mimo pohledy a tabulky
  const qrOut = meta.qr?.url ? placeSheetQr(meta.qr, { title: tables[0], frame: { x: M_LEFT, y: M, w: SW - M_LEFT - M, h: SH - 2 * M }, busy: [...[...placed.values()].map((q) => ({ x: q.px, y: q.py, w: q.w * q.s, h: q.h * q.s })), ...tables.slice(1), ...(gearBox ? [gearBox] : []), ...(isoRect ? [isoRect] : [])], pending: !!meta.dimLegend?.length }, polys as never, texts as never) : null;
  if (qrOut && "err" in qrOut) {
    const t = tr("QR kód odkazu: {0}", qrOut.err);
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.warning", kind: "qr", text: t, data: {} });
  }

  let svg: string | undefined, dxf: string | undefined;
  return {
    sheet: { name: sheet, w: SW, h: SH },
    views: [...placed.values()].map((p) => ({ key: p.key, ...(p.key === secKey && section && secKey !== "section" ? { sec: true as const } : {}), px: p.px, py: p.py, s: p.s, x0: p.x0, y0: p.y0, w: p.w, h: p.h, ents: p.ents, cam: p.cam, ...(p.brk ? { brk: p.brk } : {}), ...(p.axes?.length ? { axes: p.axes } : {}), ...(p.arrows?.length ? { arrows: p.arrows } : {}), ...(meta.gears?.length ? { teeth: true as const } : {}), ...(weldInView(p.cam, meta.weldArcs).length ? { weld: weldInView(p.cam, meta.weldArcs) } : {}), ...(meta.springPart ? { spring: true as const } : {}) })),
    ...(hatchDirs > 1 ? { hatchDirs } : {}),
    scale: scaleLabel(scale),
    scaleValue: scale,
    polys,
    texts,
    // soubory až při čtení: zkušební rozvržení (drawing-dims.ts) se na ně nezeptá a kopie listu i odpověď jádra hodnotu přečtou
    get svg() {
      return (svg ??= toSvg(SW, SH, polys, texts));
    },
    get dxf() {
      return (dxf ??= polys.length < LAZY_DXF ? toDxf(SH, polys, texts, opts.dimLook ?? null) : ""); // velký list: dopočítá klient jádra (big-sheet.ts)
    },
    warnings,
    ...(issues.length ? { issues } : {}),
    holes: holeRows.length ? holeRows : undefined,
    holeTableInfo: holePick ? { view: holePick.view, other: holePick.other } : undefined,
    ...(techH ? { techTable: { rows: techRows.length, mode: opts.techPlace === "sheet" ? ("sheet" as const) : ("above" as const) } } : {}),
    ...(opts.springTable ? { springTables: meta.springData?.length ?? 0 } : {}),
    details: details.length ? details : undefined,
    balloons: balloons.length ? balloons : undefined,
    ...(balloonInfo ? { balloonInfo } : {}),
    tables,
    ...(profile ? { profile } : {}),
    frameRect: { x: M_LEFT, y: M, w: SW - M_LEFT - M, h: SH - 2 * M },
    ...(isoRect ? { isoRect } : {}),
    ...(partCount > 1 ? { asmParts: partCount } : {}),
    ...(qrOut && !("err" in qrOut) ? { qr: { ...qrOut.rect, version: qrOut.version, modules: qrOut.modules, mm: qrOut.mm } } : {}),
    ...(tbLimited ? { tbLimited } : {}),
    ...(bomRows.length ? { bomLayout: { mode: bomPlan.mode === "none" ? "above" : bomPlan.mode, cols: bomPlan.cols.filter((c) => c.length).length, rows: bomRows.length, hidden: bomPlan.hidden } } : {}),
    generated: generated.length ? generated : undefined,
    models: modelOut.length ? modelOut : undefined,
    stacks: stackOut.length ? stackOut : undefined,
    extraViews: extraOut.length ? extraOut : undefined,
    ...(wholeOut.length ? { whole: wholeOut } : {}),
    ...(outerRing ? { outerRing } : {}),
    ...(threadOut.length ? { threads: threadOut } : {}),
    fitShow: opts.fitShow,
    dimLook: opts.dimLook ?? null,
    fitTable: opts.fitTable,
    zones,
    revZoneAt: revZoneAt.length ? revZoneAt : undefined,
    revHide: meta.revisions?.filter((x) => x.marks === false).map((x) => x.rev),
    titleBlock: tbInfo,
    ...(pmiOut.length ? { pmi: pmiOut } : {}),
  };
}

// ---------------------------------------------------------------- popisy ploch a oblastní úpravy z modelu (vlna 23)

/** nejmenší vzdálenost bodu od čar vrstvy „visible“ pohledu (souřadnice obrazu) */
function distToVisible(p: Placed, q: Vec2): number {
  let best = Infinity;
  for (const pl of p.polys) {
    if (pl.layer !== "visible") continue;
    for (let i = 1; i < pl.pts.length; i++) {
      const a = pl.pts[i - 1];
      const b = pl.pts[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2));
      best = Math.min(best, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy));
    }
  }
  return best;
}

/** plocha `index` tělesa pořád odpovídá snímku z doby označení (rovina: normála a bod; válec: osa a poloměr) */
function pmiFace(shape: r.Shape3D, m: PmiMark): { f: r.Face; n?: Vec3; c: Vec3 } | null {
  const f = shape.faces[m.face];
  if (!f) return null;
  try {
    const c = V(f.center);
    const g = m.geom;
    if (!g || g.t === "other") return { f, c };
    if (g.t === "plane") {
      if (f.geomType !== "PLANE") return null;
      const n = unit(V(f.normalAt(f.center)));
      const gn = unit(g.n);
      if (dot(n, gn) < 0.999 || Math.abs(dot(sub(c, g.c), gn)) > 0.05) return null;
      return { f, n, c };
    }
    if (f.geomType !== "CYLINDRE") return null;
    const P = V(f.pointOnSurface(0.5, 0.5));
    const N = unit(V(f.normalAt(f.pointOnSurface(0.5, 0.5))));
    const a = unit(g.axis);
    const onAxis = (q: Vec3) => len(cross(sub(q, g.c), a));
    if (Math.abs(dot(N, a)) > 1e-3 || Math.min(onAxis(sub(P, mul(N, g.r))), onAxis(add(P, mul(N, g.r)))) > 0.05) return null;
    return { f, c };
  } catch (bug0) {
    noteBug(bug0, "drawing.pmiFace");
    return null;
  }
}

/** tečka (konec odkazové čáry na ploše, ISO 128-22) */
function leaderDot(polys: Poly[], q: Vec2, r0 = 0.6) {
  const pts: Vec2[] = [];
  for (let i = 0; i <= 16; i++) pts.push([q[0] + r0 * Math.cos((i / 16) * TWO_PI), q[1] + r0 * Math.sin((i / 16) * TWO_PI)]);
  polys.push({ layer: "dim", fill: true, pts });
}

/**
 * Odkaz s textem od bodu `tip` (list): směrem do volného rohu mimo obrys pohledu, police s textem; vrací true, když se
 * vešel bez překryvu (jinak nakreslí první návrh).
 */
function pmiLeader(p: Placed, tip: Vec2, text: string, end: "arrow" | "dot", polys: Poly[], texts: DText[], frame: Rect, occ: Occupancy) {
  const R: Rect = { x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s };
  const C: Vec2 = [R.x + R.w / 2, R.y + R.h / 2];
  const size = 3.5;
  const tw = text.length * size * CHAR_W + 1.5;
  const dirs: Vec2[] = [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x / Math.SQRT2, y / Math.SQRT2] as Vec2);
  const want: Vec2 = [tip[0] - C[0], tip[1] - C[1]];
  dirs.sort((a, b) => b[0] * want[0] + b[1] * want[1] - (a[0] * want[0] + a[1] * want[1]));
  type Spot = { knee: Vec2; right: boolean; box: Rect };
  let pick: Spot | null = null;
  let first: Spot | null = null;
  for (const u of dirs) {
    // za pásem kót u pohledu (Chytré kóty se kreslí až nad listem – obsazenost je nezná)
    for (const extra of [18, 26, 34, 10]) {
      const L = exitDist(tip, u, R.x, R.y, R.x + R.w, R.y + R.h) + extra;
      const knee: Vec2 = [tip[0] + u[0] * L, tip[1] + u[1] * L];
      const right = u[0] >= 0;
      const box: Rect = { x: right ? knee[0] : knee[0] - tw - 1, y: knee[1] - size - 1, w: tw + 1, h: size + 1.6 };
      const cand = { knee, right, box };
      first ??= cand;
      if (inside(box, frame) && occ.free(box)) {
        pick = cand;
        break;
      }
    }
    if (pick) break;
  }
  const { knee, right, box } = pick ?? first!;
  const shelfEnd: Vec2 = [right ? knee[0] + tw : knee[0] - tw, knee[1]];
  polys.push({ layer: "dim", pts: [tip, knee, shelfEnd] });
  if (end === "arrow") {
    const L = Math.hypot(knee[0] - tip[0], knee[1] - tip[1]) || 1;
    arrow(polys, tip[0], tip[1], (knee[0] - tip[0]) / L, (knee[1] - tip[1]) / L);
  } else leaderDot(polys, tip);
  texts.push({ x: right ? knee[0] + 0.8 : knee[0] - 0.8, y: knee[1] - 1, s: text, size, anchor: right ? "start" : "end", layer: "text" });
  occ.addRect(box);
  occ.addPoly([tip, knee, shelfEnd]);
}

/**
 * Popisy ploch (odkaz se šipkou na hranu plochy viděné z boku, jinak tečka na ploše viděné zepředu) a oblastní úpravy
 * (tlustá čerchovaná čára 04.2 rovnoběžně s plochou viděnou z boku, 1,5 mm vně materiálu, kóta rozsahu a značka „Z1“).
 */
function pmiOnSheet(shape: r.Shape3D, marks: PmiMark[], views: Placed[], polys: Poly[], texts: DText[], frame: Rect, occ: Occupancy): NonNullable<DrawingResult["pmi"]> {
  const out: NonNullable<DrawingResult["pmi"]> = [];
  for (const m of marks) {
    const base = { id: m.id, kind: m.kind, text: m.text, face: m.face, ...(m.ref ? { ref: m.ref } : {}) };
    const hit = pmiFace(shape, m);
    if (!hit) {
      out.push({ ...base, state: "lost" });
      continue;
    }
    const g = m.geom;
    let done = false;
    if (m.kind === "note") {
      // 1) plocha z boku (hrana na obrysu): šipka; 2) plocha zepředu: tečka na ploše
      type Cand = { p: Placed; tip3: Vec3; end: "arrow" | "dot" };
      const cands: Cand[] = [];
      for (const p of views) {
        const d = p.cam.d;
        if (g?.t === "cyl") {
          const a = unit(g.axis);
          const mid = add(g.c, mul(a, dot(sub(hit.c, g.c), a)));
          if (Math.abs(dot(d, a)) < 1e-3) {
            const w = unit(cross(a, d));
            for (const sgn of [1, -1]) {
              const tip3 = add(mid, mul(w, sgn * g.r));
              if (distToVisible(p, proj(p.cam, tip3)) < 0.02 + 1e-3 * Math.max(p.w, p.h)) cands.push({ p, tip3, end: "arrow" });
            }
          } else if (Math.abs(Math.abs(dot(d, a)) - 1) < 1e-3) {
            const tip3 = add(mid, mul(unit(add(p.cam.x, upOf(p.cam))), g.r));
            if (distToVisible(p, proj(p.cam, tip3)) < 0.02 + 1e-3 * Math.max(p.w, p.h)) cands.push({ p, tip3, end: "arrow" });
          }
        } else if (hit.n) {
          const dn = dot(d, hit.n);
          if (Math.abs(dn) < 1e-3 && distToVisible(p, proj(p.cam, hit.c)) < 0.02 + 1e-3 * Math.max(p.w, p.h)) cands.unshift({ p, tip3: hit.c, end: "arrow" });
          else if (dn > 0.999) cands.push({ p, tip3: hit.c, end: "dot" });
        } else cands.push({ p, tip3: hit.c, end: "dot" });
      }
      const c = cands.find((x) => x.end === "arrow") ?? cands[0];
      if (c) {
        pmiLeader(c.p, at(c.p, c.tip3), m.text, c.end, polys, texts, frame, occ);
        out.push({ ...base, state: "ok", view: c.p.key, how: c.end });
        done = true;
      }
    } else if (hit.n) {
      // oblastní úprava: plocha z boku – úsečka plochy v pohledu z obalu plochy, čára vně materiálu (ve směru normály)
      for (const p of views) {
        const d = p.cam.d;
        if (Math.abs(dot(d, hit.n)) > 1e-3) continue;
        const pc = proj(p.cam, hit.c);
        if (distToVisible(p, pc) > 0.02 + 1e-3 * Math.max(p.w, p.h)) continue;
        const nv0: Vec2 = [dot(hit.n, p.cam.x), -dot(hit.n, upOf(p.cam))];
        const nl = Math.hypot(nv0[0], nv0[1]) || 1;
        const nv: Vec2 = [nv0[0] / nl, nv0[1] / nl];
        // směr podél plochy: začátek vlevo (u svislé plochy nahoře)
        let L: Vec2 = [-nv[1], nv[0]];
        if (L[0] < -1e-9 || (Math.abs(L[0]) <= 1e-9 && L[1] < 0)) L = [-L[0], -L[1]];
        const [[x0, y0, z0], [x1, y1, z1]] = hit.f.boundingBox.bounds as [Vec3, Vec3];
        const ts = [[x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0], [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]].map((q) => {
          const v = proj(p.cam, q as Vec3);
          return (v[0] - pc[0]) * L[0] + (v[1] - pc[1]) * L[1];
        });
        const t0 = Math.min(...ts);
        const len0 = Math.max(...ts) - t0;
        const from = Math.max(0, Math.min(len0, m.from ?? 0));
        const to = Math.max(from, Math.min(len0, m.to ?? len0));
        // rozsah mimo plochu se na listu ořízne – výkres a model by si odporovaly, proto se to ohlásí (⚠ drawing.pmi-range)
        const outOf = (v: number | undefined) => v !== undefined && (v < -0.05 || v > len0 + 0.05);
        const clamp = outOf(m.from) || outOf(m.to) ? { len: Math.round(len0 * 100) / 100 } : null;
        if (to - from < 1e-6) continue;
        const P = (t: number): Vec2 => toSheet(p, [pc[0] + L[0] * (t0 + t), pc[1] + L[1] * (t0 + t)]);
        const S0 = P(0);
        const A = P(from);
        const B = P(to);
        const off = 1.5;
        const Ac: Vec2 = [A[0] + nv[0] * off, A[1] + nv[1] * off];
        const Bc: Vec2 = [B[0] + nv[0] * off, B[1] + nv[1] * off];
        polys.push({ layer: "chain", pts: [Ac, Bc] });
        // kóta rozsahu (délka oblasti) a poloha oblasti od začátku plochy, je-li oblast jen část plochy
        linearDim(polys, texts, A, B, nv, 7, to - from);
        if (from > 1e-6) linearDim(polys, texts, S0, A, nv, 13, from);
        const ref = m.ref ?? "Z";
        const Ls: Vec2 = [(B[0] - A[0]) / (Math.hypot(B[0] - A[0], B[1] - A[1]) || 1), (B[1] - A[1]) / (Math.hypot(B[0] - A[0], B[1] - A[1]) || 1)];
        texts.push({ x: Bc[0] + Ls[0] * 2 + nv[0] * 1.5, y: Bc[1] + Ls[1] * 2 + nv[1] * 1.5 + 1.2, s: ref, size: 3.5, bold: true, anchor: "start", layer: "text" });
        occ.addPoly([Ac, Bc]);
        out.push({ ...base, state: "ok", view: p.key, how: "chain", ...(clamp ? { range: { len: clamp.len, from: m.from ?? 0, to: m.to ?? clamp.len } } : {}) });
        done = true;
        break;
      }
    }
    if (!done) out.push({ ...base, state: "unplaced" });
  }
  return out;
}

// ---------------------------------------------------------------- pomocné pohledy, řezy lomenou čarou, částečné řezy, přerušení

const viewName = (k: string) => tr(VIEW_LABEL[k as ViewKey] ?? (k === "section" ? "Řez A–A" : k));
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Extras = { section: SectionData | null; list: ExtraViewData[]; boLoops: Map<string, FaceLoops> };

/**
 * Úpravy pohledů před rozvržením: částečné řezy (nahradí obraz pohledu uvnitř oblasti), pomocné pohledy a řezy lomenou
 * čarou (nové pohledy umístěné mimo mřížku) a přerušení (zkrácení pohledů, ve kterých směr přerušení leží).
 */
function extraViewsOf(shape: r.Shape3D, opts: DrawingOptions, views: Map<ViewKey, View>, section0: SectionData | null, warnings: string[], springs: SpringMark[] = [], uncut?: Uncut, ribs?: Ribs | null): Extras {
  let section = section0;
  const boLoops = new Map<string, FaceLoops>();
  const vo = (k: string): ViewOpt => opts.viewOpts?.[k.replace("#bo", "")] ?? {};
  const inCut = opts.hidden && opts.hiddenInSections === true;
  const project: ProjectFn = (s, k, c, h) => projectView(s as r.Shape3D, k, c, h, "visible", vo(k).tangent);
  for (const b of opts.brokenOut ?? []) {
    const v = views.get(b.view as ViewKey);
    if (!v) {
      warnings.push(tr("Částečný řez: pohled {0} není na listu.", viewName(b.view)));
      continue;
    }
    try {
      const res = brokenOut(shape, b, v, vo(b.view).hidden ?? inCut, project, springs, uncut, ribs);
      views.set(b.view as ViewKey, res.view);
      boLoops.set(b.view, [...(boLoops.get(b.view) ?? []), ...res.loops]);
    } catch (e) {
      warnings.push(tr("Částečný řez ({0}): {1}", viewName(b.view), errText(e)));
    }
  }
  const viewByKey = (k: string | undefined): View | null => (!k ? null : k === "section" ? (section?.view ?? null) : (views.get(k as ViewKey) ?? null));
  const list: ExtraViewData[] = [];
  for (const a of opts.aux ?? []) {
    try {
      let pk = a.parent && viewByKey(a.parent) ? a.parent : undefined;
      if (!pk) {
        if (a.edge) throw new Error(tr("rodičovský pohled {0} není na listu", viewName(a.parent ?? "—")));
        // směr / plocha bez rodiče: pohled, ve kterém leží směr pohledu (šikmá plocha je v něm vidět jako čára)
        const d = a.dir ?? (a.face != null ? faceDir(shape, a.face) : null);
        pk = d ? (pickParent([...views.values()].map((v) => ({ key: v.key, cam: v.cam })), d) ?? undefined) : undefined;
        if (!pk) throw new Error(tr("směr je shodný se směrem všech pohledů na listu – zapněte pohled, ve kterém je plocha vidět z boku"));
      }
      list.push(auxView(shape, a, pk, viewByKey(pk)!, vo(`aux:${a.label}`).hidden ?? opts.hidden, project));
    } catch (e) {
      warnings.push(tr("Pohled {0}: {1}", a.label, errText(e)));
    }
  }
  for (const c of opts.cuts ?? []) {
    const pv = viewByKey(c.parent);
    if (!pv) {
      warnings.push(tr("Řez {0}–{0}: pohled {1} není na listu.", c.label, viewName(c.parent)));
      continue;
    }
    try {
      list.push(cutSection(shape, c, pv, vo(`cut:${c.label}`).hidden ?? inCut, project, springs, uncut, ribs));
    } catch (e) {
      warnings.push(tr("Řez {0}–{0}: {1}", c.label, errText(e)));
    }
  }
  // přerušení: směr v modelu se použije na všechny pohledy, ve kterých leží (pohledy zůstanou v promítacích čarách)
  const brkLists = new Map<string, Brk[]>();
  for (const b of opts.breaks ?? []) {
    const ref = viewByKey(b.view);
    if (!ref) {
      warnings.push(tr("Přerušení: pohled {0} není na listu.", viewName(b.view)));
      continue;
    }
    const { dir, lo, hi } = breakDir(ref.cam, b);
    const isX = b.axis === "x";
    const e0 = isX ? ref.x0 : -(ref.y0 + ref.h);
    const e1 = isX ? ref.x0 + ref.w : -ref.y0;
    const lo2 = Math.max(lo, e0);
    const hi2 = Math.min(hi, e1);
    if (!(hi2 - lo2 > 1e-6)) {
      warnings.push(tr("Přerušení {0}…{1} leží mimo pohled {2} ({3}…{4}).", fmt(lo), fmt(hi), viewName(b.view), fmt(e0), fmt(e1)));
      continue;
    }
    // mezera na listu: při pevném měřítku přesně, při automatickém podle zbývající délky (~ díl na 150 mm listu)
    const rest = e1 - e0 - (hi2 - lo2);
    const sc = typeof opts.scale === "number" ? opts.scale : opts.breakScale;
    const g = sc ? (b.gap ?? 8) / sc : Math.max(1e-3, (rest * (b.gap ?? 8)) / 150);
    for (const t of [...views.values(), ...(section ? [section.view] : [])]) {
      const k = brkInView(t.cam, dir, lo2, hi2, g, b.style);
      if (k) brkLists.set(t.key, [...(brkLists.get(t.key) ?? []), k]);
    }
  }
  const applyBrk = (v: View): View => {
    const l = brkLists.get(v.key);
    if (!l?.length) return v;
    const brk = normBrks(l);
    const polys = v.polys.flatMap((pl) => clipBreaks(pl.pts, brk).map((pts) => ({ ...pl, pts })));
    const box = extent(polys.map((pl) => ({ ...pl, pts: pl.pts.map((q) => compressQ(q, brk)) })));
    return { ...v, polys, brk, ...box };
  };
  for (const [k, v] of views) views.set(k, applyBrk(v));
  if (section) section = { ...section, view: applyBrk(section.view) };
  return { section, list, boLoops };
}

/** normála rovinné plochy modelu (F1 = první plocha) */
function faceDir(shape: r.Shape3D, face: number): Vec3 | null {
  try {
    const f = shape.faces[face - 1];
    return f && f.geomType === "PLANE" ? unit(V(f.normalAt(f.center))) : null;
  } catch (bug0) {
    noteBug(bug0, "drawing.faceDir");
    return null;
  }
}

/** Šrafy řezných ploch pohledu (obrysy v souřadnicích obrazu); u přerušeného pohledu se šrafy v mezeře vynechají. */
/** `patOf[i]` = vzor šraf řezné plochy i (`sectionHatchPlan`); bez něj výchozí 45° */
/** vlna 27 (VM27-04): řezné plochy pohledu pro detail z řezu – detail má stejné šrafy jako řez */
const like = (p: Placed, q: Placed): Placed => {
  const h = HATCH_OPT.get(p);
  if (h) HATCH_OPT.set(q, h);
  return q;
};
/** vlna 27 (VM27-11): úhel a rozteč šraf nastavené u pohledu (`viewOpts`) */
const HATCH_OPT = new WeakMap<Placed, { angle?: number; step?: number }>();
const HATCHED = new WeakMap<Placed, { faces: FaceLoops; patOf?: number[]; spacing: number }[]>();
function hatchView(p: Placed, faces: FaceLoops, polys: Poly[], patOf?: number[], spacing0?: number) {
  const s = p.s;
  const own = HATCH_OPT.get(p);
  const spacing = spacing0 ?? own?.step ?? Math.max(1.5, Math.min(4, Math.sqrt(p.w * p.h * s * s) / 25));
  // zadaný úhel je proti směru hodin (list má osu y dolů); výchozí vzor má v souřadnicích listu 45°
  const turn = own?.angle === undefined ? 0 : -own.angle - 45;
  if (spacing0 === undefined) HATCHED.set(p, [...(HATCHED.get(p) ?? []), { faces, patOf, spacing }]);
  // po plochách: sudo-liché pravidlo přes všechny obrysy by vyrušilo šrafy tam, kde se řezné plochy dvou těles překrývají
  // (šrafy leží na společné mřížce listu, sousední plochy na sebe navazují)
  for (const [fi, loops] of faces.entries()) {
    const big = loops.map((l) => l.map((q): Vec2 => [q[0] * s, q[1] * s]));
    const pat = patOf ? sectionHatch(patOf[fi] ?? 0) : { angle: 45, factor: 1 };
    for (const h of hatch(big, spacing * pat.factor, pat.angle + turn)) {
      const hv = h.map((q): Vec2 => [q[0] / s, q[1] / s]);
      for (const part of clipBreaks(hv, p.brk)) polys.push({ layer: "hatch", pts: part.map((q) => toSheet(p, q)) });
    }
  }
}

/** vzdálenost od bodu ve směru u k okraji obdélníku (bod uvnitř), jinak 0 */
function exitDist(q: Vec2, u: Vec2, x0: number, y0: number, x1: number, y1: number): number {
  let t = Infinity;
  if (u[0] > 1e-9) t = Math.min(t, (x1 - q[0]) / u[0]);
  if (u[0] < -1e-9) t = Math.min(t, (x0 - q[0]) / u[0]);
  if (u[1] > 1e-9) t = Math.min(t, (y1 - q[1]) / u[1]);
  if (u[1] < -1e-9) t = Math.min(t, (y0 - q[1]) / u[1]);
  return Number.isFinite(t) && t > 0 ? t : 0;
}

/** Šipka pohledu s písmenem (ISO 128-30, metoda šipky). */
function viewArrow(tip: Vec2, a: Vec2, label: string, polys: Poly[], texts: DText[]) {
  const tail: Vec2 = [tip[0] - a[0] * 12, tip[1] - a[1] * 12];
  polys.push({ layer: "dim", width: 0.35, pts: [tail, tip] });
  arrow(polys, tip[0], tip[1], -a[0], -a[1]);
  texts.push({ x: tail[0] - a[0] * 3.5 + (Math.abs(a[1]) > 0.7 ? 3 : 0), y: tail[1] - a[1] * 3.5 + 2, s: label, size: 5, anchor: "middle", bold: true, layer: "text" });
}

/** Průřez sklopený do pohledu (ISO 128-3): tenký obrys, šrafy a čerchovaná osa sklopení; vrátí obdélník na listu. */
function revolvedIn(p: Placed, g: NonNullable<ExtraViewData["inPlace"]>, polys: Poly[]): { x: number; y: number; w: number; h: number } {
  // u přerušeného pohledu se zkrátí jen místo osy – průřez sám zůstane ve skutečné velikosti (typicky v mezeře přerušení)
  const c = toSheet(p, g.o);
  const at: Placed = { ...p, brk: undefined, x0: 0, y0: 0, px: c[0], py: c[1] };
  const lines = g.loops.flat().map((l) => l.map((q) => toSheet(at, q)));
  const box = extent(lines.map((pts): Poly => ({ layer: "thin", pts })));
  const spacing = Math.max(1.5, Math.min(3, Math.sqrt(box.w * box.h) / 12));
  const own: Poly[] = [];
  hatchView(at, g.loops, own, undefined, spacing);
  polys.push(...own.map((q): Poly => ({ ...q, rev: true })), ...lines.map((pts): Poly => ({ layer: "thin", width: 0.25, pts, rev: true })));
  const e = (t: number, k: number): Vec2 => [c[0] + g.u[0] * (t * p.s + k), c[1] + g.u[1] * (t * p.s + k)];
  polys.push({ layer: "center", pts: [e(g.t[0], -3), e(g.t[1], 3)] });
  return { x: box.x0, y: box.y0, w: box.w, h: box.h };
}

/**
 * Popisky, šipky a čáry řezu pomocných pohledů a řezů lomenou čarou, šrafy, hranice částečných řezů a čáry přerušení.
 * Vrátí umístění dalších pohledů na listu.
 */
function decorateExtras(xt: Extras, placed: Map<string, Placed>, scale: number, polys: Poly[], texts: DText[], W: number, H: number): NonNullable<DrawingResult["extraViews"]> {
  const out: NonNullable<DrawingResult["extraViews"]> = [];
  for (const x of xt.list) {
    const host = x.inPlace && placed.get(x.parent);
    if (x.inPlace && host) {
      out.push({ key: x.key, kind: x.kind, label: x.label, parent: x.parent, form: x.form, parts: x.parts, ...revolvedIn(host, x.inPlace, polys) });
      continue;
    }
    const p = placed.get(x.key);
    if (!p) continue;
    const rect = { x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s };
    out.push({ key: x.key, kind: x.kind, label: x.label, parent: x.parent, ...(x.form ? { form: x.form, parts: x.parts } : {}), ...rect });
    const sc = Math.abs(p.s - scale) > 1e-9 ? ` (${scaleLabel(p.s)})` : "";
    texts.push(besideCentring({ x: rect.x + rect.w / 2, y: rect.y - 6, s: (x.kind === "aux" ? tr("POHLED {0}", x.label) : tr("ŘEZ {0}–{0}", x.label)) + sc, size: 5, anchor: "middle", bold: true, layer: "text" }, W, H));
    if (x.loops.length) hatchView(p, x.loops, polys);
    const par = placed.get(x.parent);
    if (!par) continue;
    const pr = { x0: par.px - 4, y0: par.py - 4, x1: par.px + par.w * par.s + 4, y1: par.py + par.h * par.s + 4 };
    const a = x.arrow;
    if (x.kind === "aux") {
      // hrot šipky těsně před plochou; směr bez hrany (střed pohledu) – šipka vně obrysu pohledu
      const A = toSheet(par, x.anchorParent);
      const back: Vec2 = [-a[0], -a[1]];
      const t0 = x.onEdge ? 2 : exitDist(A, back, pr.x0, pr.y0, pr.x1, pr.y1) + 2;
      viewArrow([A[0] - a[0] * t0, A[1] - a[1] * t0], a, x.label, polys, texts);
      // šipka s písmenem v souřadnicích rodiče (hrot → písmeno): úhlová kóta osy šikmé díry ji obchází (M1-18)
      if (!par.brk) {
        const toV = (q: Vec2): Vec2 => [(q[0] - par.px) / par.s + par.x0, (q[1] - par.py) / par.s + par.y0];
        (par.arrows ??= []).push([toV([A[0] - a[0] * t0, A[1] - a[1] * t0]), toV([A[0] - a[0] * (t0 + 18), A[1] - a[1] * (t0 + 18)])]);
      }
      continue;
    }
    // čára řezu: krajní ramena se prodlouží za obrys pohledu, silné konce a zlomy (ISO 128-44), šipky s písmeny
    const pts = (x.path ?? []).map((q) => toSheet(par, q));
    if (pts.length < 2) continue;
    const ext = (i: number, j: number) => {
      const u = [pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]];
      const l = Math.hypot(u[0], u[1]) || 1;
      const d: Vec2 = [u[0] / l, u[1] / l];
      const t = exitDist(pts[i], d, pr.x0, pr.y0, pr.x1, pr.y1);
      pts[i] = [pts[i][0] + d[0] * t, pts[i][1] + d[1] * t];
    };
    ext(0, 1);
    ext(pts.length - 1, pts.length - 2);
    polys.push({ layer: "cut", pts });
    const thick = (q: Vec2, toward: Vec2, L: number) => {
      const l = Math.hypot(toward[0] - q[0], toward[1] - q[1]) || 1;
      const k = Math.min(L, l / 2) / l;
      polys.push({ layer: "cut", width: 0.5, pts: [q, [q[0] + (toward[0] - q[0]) * k, q[1] + (toward[1] - q[1]) * k]] });
    };
    thick(pts[0], pts[1], 6);
    thick(pts[pts.length - 1], pts[pts.length - 2], 6);
    for (let i = 1; i + 1 < pts.length; i++) {
      thick(pts[i], pts[i - 1], 4);
      thick(pts[i], pts[i + 1], 4);
    }
    const ends: [Vec2, Vec2][] = [
      [pts[0], x.arrows?.[0]?.dir ?? a],
      [pts[pts.length - 1], x.arrows?.[1]?.dir ?? a],
    ];
    for (const [e, d] of ends) {
      const tip: Vec2 = [e[0] + d[0] * 8, e[1] + d[1] * 8];
      polys.push({ layer: "cut", width: 0.35, pts: [e, tip] });
      arrow(polys, tip[0], tip[1], -d[0], -d[1]);
      texts.push({ x: tip[0] + d[0] * 2.5 + (Math.abs(d[0]) < 0.3 ? 2.5 : 0), y: tip[1] + d[1] * 2.5 + 2, s: x.label, size: 5, anchor: "middle", bold: true, layer: "text" });
    }
  }
  // částečné řezy: šrafy řezné plochy (hranice od ruky je už v obrazu pohledu)
  for (const [k, loops] of xt.boLoops) {
    const p = placed.get(k);
    if (p && loops.length) hatchView(p, loops, polys);
  }
  // přerušení: dvě čáry na hranách mezery přes celý pohled (cikcak / vlnovka)
  for (const p of placed.values()) {
    for (const b of p.brk ?? []) {
      const c0 = compress1(b.a, p.brk!, b.axis);
      // MO28-14: čára jen přes průřez v místě přerušení, ne přes celou výšku pohledu (příruby o kus dál)
      const o = b.axis === 0 ? 1 : 0;
      const end = p.polys.flatMap((l) => l.pts).filter((q) => Math.abs(q[b.axis] - b.a) < 1e-3 || Math.abs(q[b.axis] - b.b) < 1e-3).map((q) => compress1(q[o], p.brk!, o));
      const [e0, e1] = end.length > 1 ? [Math.min(...end), Math.max(...end)] : o ? [p.y0, p.y0 + p.h] : [p.x0, p.x0 + p.w];
      for (const c of [c0, c0 + b.g]) {
        const A: Vec2 = b.axis === 0 ? [p.px + (c - p.x0) * p.s, p.py + (e0 - p.y0) * p.s - 3] : [p.px + (e0 - p.x0) * p.s - 3, p.py + (c - p.y0) * p.s];
        const B: Vec2 = b.axis === 0 ? [A[0], p.py + (e1 - p.y0) * p.s + 3] : [p.px + (e1 - p.x0) * p.s + 3, A[1]];
        polys.push({ layer: "thin", pts: breakLines(A, B, b.style) });
      }
    }
  }
  return out;
}

const sameUp = (a: Cam, b: Cam) => Math.abs(dot(upOf(a), upOf(b)) - 1) < 1e-6;
const sameX = (a: Cam, b: Cam) => Math.abs(dot(a.x, b.x) - 1) < 1e-6;

// ---------------------------------------------------------------- kótovací prvky

function arrow(polys: Poly[], x: number, y: number, dx: number, dy: number) {
  const l = 3;
  const w = 0.55;
  polys.push({ layer: "dim", fill: true, pts: [[x, y], [x + dx * l - dy * w, y + dy * l + dx * w], [x + dx * l + dy * w, y + dy * l - dx * w], [x, y]] });
}

/** Lineární kóta mezi body p1, p2 (list), kótovací čára posunutá o `off` ve směru normály n; `label` nahradí hodnotu (označení závitu). */
function linearDim(polys: Poly[], texts: DText[], p1: Vec2, p2: Vec2, n: Vec2, off: number, value: number, prefix = "", label?: string) {
  const a: Vec2 = [p1[0] + n[0] * off, p1[1] + n[1] * off];
  const b: Vec2 = [p2[0] + n[0] * off, p2[1] + n[1] * off];
  const gap = dimLook().gap ?? 1;
  const over = dimLook().over ?? 2;
  const ext = (p: Vec2, q: Vec2) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < gap + 0.1) return;
    const ux = (q[0] - p[0]) / L;
    const uy = (q[1] - p[1]) / L;
    polys.push({ layer: "dim", pts: [[p[0] + ux * gap, p[1] + uy * gap], [q[0] + ux * over, q[1] + uy * over]], ...lineWidth() });
  };
  if (off !== 0) {
    ext(p1, a);
    ext(p2, b);
  }
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const L = span || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const back = dimArrowSize() + 2;
  if (span >= 2 * dimArrowSize() + 2) {
    polys.push({ layer: "dim", pts: [a, b], ...lineWidth() });
    dimEnd(polys, a, [-ux, -uy], true, 0.55);
    dimEnd(polys, b, [ux, uy], true, 0.55);
  } else {
    // krátká kóta: šipky zvenku
    polys.push({ layer: "dim", pts: [[a[0] - ux * back, a[1] - uy * back], [b[0] + ux * back, b[1] + uy * back]], ...lineWidth() });
    dimEnd(polys, a, [ux, uy], true, 0.55);
    dimEnd(polys, b, [-ux, -uy], true, 0.55);
  }
  let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  // svislá kóta se čte zprava, text vlevo od čáry kóty (ISO 129-1, vlna 26 V26-07) – dřív u zapečených kót obráceně
  if (ang > 89.99) ang -= 180;
  if (ang < -90.01) ang += 180;
  // text nad kótovací čárou (normála směrem „nahoru“ v listu)
  const rad = (ang * Math.PI) / 180;
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);
  texts.push({ x: (a[0] + b[0]) / 2 + nx * 1, y: (a[1] + b[1]) / 2 + ny * 1, s: label ?? prefix + dimNumber(value, undefined, 2), size: dimTextSize(), anchor: "middle", rotate: Math.abs(ang) < 1e-6 ? 0 : ang, layer: "dim" });
  const t = texts[texts.length - 1];
  t.dd = linDef(p1, p2, a, b, [t.x, t.y], t.s, value);
}

/** definice lineární kóty pro DXF (TXT-08): kótovací čára `l0`→`line` vodorovná / svislá = otočená (0 / 90°), jinak zarovnaná */
function linDef(p1: Vec2, p2: Vec2, l0: Vec2, line: Vec2, at: Vec2, text: string, value: number): DxfDimDef {
  const dx = Math.abs(line[0] - l0[0]);
  const dy = Math.abs(line[1] - l0[1]);
  const horizontal = dy < 1e-6 && dx > 1e-6;
  const vertical = dx < 1e-6 && dy > 1e-6;
  const paperLength = horizontal ? dx : vertical ? dy : Math.hypot(dx, dy);
  const lfac = paperLength > 0 && value > 0 ? value / paperLength : 1;
  if (horizontal || vertical) return { kind: "lin", p1, p2, line, at, text, lfac, rot: horizontal ? 0 : 90 };
  return { kind: "aligned", p1, p2, line, at, text, lfac };
}

function centerLines(p: Placed, circles: Circle[], polys: Poly[], frame?: { x: number; y: number; w: number; h: number }, teeth = false, weld: readonly { c: Vec2; r: number }[] = [], sectioned = false, big = false) {
  const d = p.cam.d;
  const s = p.s;
  const ext = 2.5;
  const faceOn = new Map<string, { c: Vec2; r: number; /** všechny poloměry na té ose */ all: number[] }>();
  const axes = new Map<string, { a: Vec3; base: Vec3; ts: number[]; rmax: number }>();
  for (const c of circles) {
    const ad = Math.abs(dot(c.a, d));
    if (ad > 0.999) {
      // vynesený průřez ukazuje jen řeznou plochu: kružnice osazení mimo řez (větší než obrys) osy neprodlužuje do nadpisu
      if (p.key.startsWith("cut:") && 2 * c.r > Math.max(p.w, p.h) + 0.01) continue;
      const q = at(p, c.c);
      const key = `${q[0].toFixed(2)},${q[1].toFixed(2)}`;
      const prev = faceOn.get(key);
      if (!prev) faceOn.set(key, { c: q, r: c.r, all: [c.r] });
      else {
        prev.r = Math.max(prev.r, c.r);
        prev.all.push(c.r);
      }
    } else if (ad < 1e-3) {
      // osa leží v rovině pohledu → kreslí se osa válce
      // vlna 26: jednotná orientace osy – šum 1e-17 v první složce dal kružnicím jedné šikmé díry opačné směry a osa se nenakreslila
      const lead = c.a.find((n) => Math.abs(n) > 1e-6) ?? 1;
      const a = lead < 0 ? mul(c.a, -1) : c.a;
      const t = dot(c.c, a);
      const base = sub(c.c, mul(a, t));
      const key = `${a.map((v) => k3(v, 3)).join()}|${base.map((v) => k3(v, 2)).join()}`;
      const g = axes.get(key);
      if (g) {
        g.ts.push(t);
        g.rmax = Math.max(g.rmax, c.r);
      } else axes.set(key, { a, base, ts: [t], rmax: c.r });
    }
  }
  // sestava (vlna 27, MO28-96): kříž jen u kružnice, která je v pohledu vidět – ne u děr skrytých za plechem nebo za kuželem
  // totéž v řezu dílu: díra před rovinou řezu (ústí z odříznuté strany) v řezu není, kříž by ležel v plném materiálu
  const cut = big || sectioned;
  const arcs = p.ents.flatMap((e) => (e.t === "arc" && !(cut && e.hidden) ? [toSheet(p, e.c)] : []));
  // v obyčejném pohledu stačí i křivka proložená body kružnice (ústí díry na válci) nebo čárkovaná kružnice; díra otevřená jen
  // z druhé strany dílu nemá v pohledu nic a kříž by ukazoval na prázdnou plochu
  const drawn = (c: Vec2, all: readonly number[]) => p.polys.some((l) => l.pts.filter((q) => ((t) => all.some((x) => Math.abs(Math.hypot(t[0] - c[0], t[1] - c[1]) - x * s) < 0.05))(toSheet(p, q))).length > 2);
  for (const { c, r: rad, all } of faceOn.values()) {
    const L = rad * s + ext;
    if (rad * s < 1) continue;
    if (!arcs.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.05) && (cut || !drawn(c, all))) continue;
    polys.push({ layer: "center", pts: [[c[0] - L, c[1]], [c[0] + L, c[1]]] }, { layer: "center", pts: [[c[0], c[1] - L], [c[0], c[1] + L]] });
  }
  // MO28-61: osy paprskového pole děr končí u děr, střed pláště zůstane volný (w28vykresy2/radial-axes.ts)
  const centre = radialCentre(circles);
  const runs = [...axes.values()].flatMap((g) => axisRuns(g.ts, centre(g.a, g.rmax, g.base)).map(([tmin, tmax]) => ({ a: g.a, base: g.base, rmax: g.rmax, tmin, tmax })));
  for (const g of runs) {
    if (g.tmax - g.tmin < 1e-6 || g.rmax * s < 1) continue;
    // v řezu jen osy prvků, které jsou v něm vidět (řezaná díra, nerozříznutý čep) – vlna 26, nález A3
    if (sectioned && !axisSeen(p.cam, p.ents, { a: g.a, base: g.base, r: g.rmax, tmin: g.tmin, tmax: g.tmax })) continue;
    const p0 = at(p, add(g.base, mul(g.a, g.tmin)));
    const p1 = at(p, add(g.base, mul(g.a, g.tmax)));
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
    const ux = (p1[0] - p0[0]) / L;
    const uy = (p1[1] - p0[1]) / L;
    polys.push({ layer: "center", pts: [[p0[0] - ux * ext, p0[1] - uy * ext], [p1[0] + ux * ext, p1[1] + uy * ext]] });
    // M1-18: osa v souřadnicích pohledu (s přesahem jako na listu) – úhlová kóta osy šikmé díry se na ni váže
    const q0 = proj(p.cam, add(g.base, mul(g.a, g.tmin)));
    const q1 = proj(p.cam, add(g.base, mul(g.a, g.tmax)));
    const e = ext / s / (Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1);
    (p.axes ??= []).push([[q0[0] - (q1[0] - q0[0]) * e, q0[1] - (q1[1] - q0[1]) * e], [q1[0] + (q1[0] - q0[0]) * e, q1[1] + (q1[1] - q0[1]) * e]]);
  }
  // R16 (vlna 24 kolo 3): značky středu oříznutých a koncových oblouků (R250 mezi boky, profil drážky z rotace) – kříž os,
  // u středu mimo rám / velkého poloměru osa ve směru poloměru (cad/drawing-centers.ts); zaoblení mezi tečnými hranami ne
  if (p.brk?.length) return;
  for (const a of markedArcs(p.ents, 1 / s, teeth, weld)) {
    const C = toSheet(p, a.c);
    if ([...faceOn.values()].some((f) => f.r >= a.r - 1e-6 && Math.hypot(f.c[0] - C[0], f.c[1] - C[1]) < 0.05)) continue;
    // pohled souměrný podle přímky středem oblouku → osa souměrnosti přes celý pohled (R16: poloha středu souměrností)
    const tolS = Math.max(0.01, 0.2 / s);
    const sym = { ...(symmetricAbout(p.ents, 0, a.c[0], tolS) ? { x: [p.py, p.py + p.h * s] as [number, number] } : {}), ...(symmetricAbout(p.ents, 1, a.c[1], tolS) ? { y: [p.px, p.px + p.w * s] as [number, number] } : {}) };
    for (const pts of centerMarkLines(C, a.r * s, a.a0, a.da, frame, sym)) polys.push({ layer: "center", pts });
  }
}

/** odhad šířky znaku vůči výšce písma (Roboto; číslice ≈ 0,56) – s rezervou */
const CHAR_W = 0.6;
/** Obdélník, který na listu zabírá text (osově rovnoběžný obal i pro otočený text): [x0, y0, x1, y1]. */
/** obalový obdélník bodů (+ okraj) */
function rectOfPts(pts: Vec2[], pad = 0): { x: number; y: number; w: number; h: number } {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}
/** protíná některá úsečka obdélník [x0, y0, x1, y1] (zmenšený o 0,2 mm – dotyk okrajem se nepočítá)? (Liang–Barsky) */
export function boxHitsSegs(b: [number, number, number, number], segs: readonly [Vec2, Vec2][]): boolean {
  const [x0, y0, x1, y1] = [b[0] + 0.2, b[1] + 0.2, b[2] - 0.2, b[3] - 0.2];
  for (const [p, q] of segs) {
    if (Math.max(p[0], q[0]) < x0 || Math.min(p[0], q[0]) > x1 || Math.max(p[1], q[1]) < y0 || Math.min(p[1], q[1]) > y1) continue;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    let t0 = 0;
    let t1 = 1;
    let hit = true;
    for (const [pp, qq] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]] as [number, number][]) {
      if (Math.abs(pp) < 1e-12) {
        if (qq < 0) {
          hit = false;
          break;
        }
        continue;
      }
      const r = qq / pp;
      if (pp < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) {
        hit = false;
        break;
      }
    }
    if (hit) return true;
  }
  return false;
}

export function textBox(t: DText): [number, number, number, number] {
  const w = t.s.length * t.size * CHAR_W;
  const x0 = t.anchor === "middle" ? -w / 2 : t.anchor === "end" ? -w : 0;
  const rad = ((t.rotate ?? 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  // rohy bez pomocných polí: kontrola listu se na obdélník textu ptá milionkrát (MO28-105)
  for (let k = 0; k < 4; k++) {
    const lx = k === 1 || k === 2 ? x0 + w : x0;
    const ly = k < 2 ? -0.8 * t.size : 0.2 * t.size;
    const x = t.x + lx * c - ly * s;
    const y = t.y + lx * s + ly * c;
    bx0 = Math.min(bx0, x);
    by0 = Math.min(by0, y);
    bx1 = Math.max(bx1, x);
    by1 = Math.max(by1, y);
  }
  return [bx0, by0, bx1, by1];
}

/** Co už na listu je (čáry v mřížce buněk, obdélníky textů a tabulek) – dotaz, zda je obdélník volný. */
class Occupancy {
  private readonly cell = 10;
  private readonly grid = new Map<number, number[]>();
  private readonly segs: number[] = [];
  readonly rects: Rect[] = [];
  private key(cx: number, cy: number) {
    return cx * 8192 + cy;
  }
  addSeg(ax: number, ay: number, bx: number, by: number) {
    const id = this.segs.length / 4;
    this.segs.push(ax, ay, bx, by);
    // dlouhá čára se do buněk zapisuje po krocích podél ní (ne celým obalem)
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / this.cell));
    let last = NaN;
    for (let i = 0; i <= n; i++) {
      const cx = Math.floor((ax + ((bx - ax) * i) / n) / this.cell);
      const cy = Math.floor((ay + ((by - ay) * i) / n) / this.cell);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const k = this.key(cx + dx, cy + dy);
          if (dx === 0 && dy === 0 && k === last) continue;
          const list = this.grid.get(k);
          if (!list) this.grid.set(k, [id]);
          else if (list[list.length - 1] !== id) list.push(id);
        }
      last = this.key(cx, cy);
    }
  }
  addPoly(pts: Vec2[]) {
    for (let i = 1; i < pts.length; i++) this.addSeg(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  }
  addRect(q: Rect) {
    this.rects.push(q);
  }
  addText(t: DText) {
    const b = textBox(t);
    this.rects.push({ x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] });
  }
  /** obdélník nepřekrývá žádný text / tabulku a neprotíná ho žádná čára */
  free(q: Rect): boolean {
    for (const o of this.rects) if (overlaps(q, o)) return false;
    const x1 = q.x + q.w;
    const y1 = q.y + q.h;
    for (let cx = Math.floor(q.x / this.cell); cx <= Math.floor(x1 / this.cell); cx++)
      for (let cy = Math.floor(q.y / this.cell); cy <= Math.floor(y1 / this.cell); cy++) {
        const list = this.grid.get(this.key(cx, cy));
        if (!list) continue;
        for (const id of list) {
          const i = id * 4;
          if (clipSegment([this.segs[i], this.segs[i + 1]], [this.segs[i + 2], this.segs[i + 3]], q.x, q.y, x1, y1)) return false;
        }
      }
    return true;
  }
  /** úsečka neprotíná žádný text / tabulku */
  clearOfTexts(a: Vec2, b: Vec2): boolean {
    for (const o of this.rects) if (clipSegment(a, b, o.x, o.y, o.x + o.w, o.y + o.h)) return false;
    return true;
  }
}

/** Konvexní obal bodů (proti směru hodin v souřadnicích s osou y nahoru; pořadí pro testy uvnitř / vně je jednotné). */
export function convexHull(pts: Vec2[]): Vec2[] {
  if (pts.length < 3) return [...pts];
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Vec2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}
function inHull(h: Vec2[], q: Vec2): boolean {
  if (h.length < 3) return false;
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) < -1e-9) return false;
  }
  return true;
}
/** obdélník zasahuje do konvexního obalu (nebo ho obsahuje) */
function hullHitsRect(h: Vec2[], q: Rect): boolean {
  if (h.length < 3) return false;
  const x1 = q.x + q.w;
  const y1 = q.y + q.h;
  if (inHull(h, [q.x, q.y]) || inHull(h, [x1, q.y]) || inHull(h, [x1, y1]) || inHull(h, [q.x, y1])) return true;
  for (let i = 0; i < h.length; i++) if (clipSegment(h[i], h[(i + 1) % h.length], q.x, q.y, x1, y1)) return true;
  return false;
}
/** vzdálenost, po které polopřímka z bodu `o` ve směru `u` opustí konvexní obal (0 = bod je vně) */
function hullExit(h: Vec2[], o: Vec2, u: Vec2): number {
  if (!inHull(h, o)) return 0;
  let best = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den;
    const k = ((a[0] - o[0]) * u[1] - (a[1] - o[1]) * u[0]) / den;
    if (t >= 0 && k >= -1e-9 && k <= 1 + 1e-9) best = Math.min(best, t);
  }
  return Number.isFinite(best) ? best : 0;
}

/**
 * Řada kót průměrů soustružené osy vedle pohledu: kótovací čáry kolmé na osu leží mimo obrys na jedné straně pohledu,
 * nejmenší průměr nejblíž obrysu a každý další o rozteč dál (vynášecí čáry větších průměrů tak nekříží kótovací čáry menších).
 * Vrací počet zakreslených kót.
 */
function diameterStack(p: Placed, st: StackPlan, polys: Poly[], texts: DText[], threads: { r: number; label: string }[]): number {
  const perp = unit(cross(p.cam.d, st.a));
  const axisPt = (t: number) => add(st.base, mul(st.a, t));
  let n = 0;
  if (st.inline) {
    for (const it of [...st.items].reverse()) {
      if (it.r * p.s < 1.5) continue;
      const mid = axisPt((it.tmin + it.tmax) / 2);
      linearDim(polys, texts, at(p, add(mid, mul(perp, -it.r))), at(p, add(mid, mul(perp, it.r))), [0, 0], 0, 2 * it.r, "Ø");
      n++;
    }
    return n;
  }
  const horizontal = st.side === "l" || st.side === "r";
  const k = horizontal ? 0 : 1;
  const sign = st.side === "r" || st.side === "b" ? 1 : -1;
  const dir: Vec2 = horizontal ? [sign, 0] : [0, sign];
  const edge = (horizontal ? p.px : p.py) + (sign > 0 ? (horizontal ? p.w : p.h) * p.s : 0);
  for (const it of st.items) {
    if (it.r * p.s < 1.5) continue;
    // vynáší se z konce válce bližšího ke straně, na které řada leží
    const q0 = at(p, axisPt(it.tmin));
    const q1 = at(p, axisPt(it.tmax));
    const end = axisPt((q0[k] - q1[k]) * sign >= 0 ? it.tmin : it.tmax);
    const p1 = at(p, add(end, mul(perp, -it.r)));
    const p2 = at(p, add(end, mul(perp, it.r)));
    const line = edge + sign * (st.base0 + n * STACK_PITCH);
    const thread = threads.find((t) => Math.abs(t.r - it.r) < 0.03); // závit: označení místo Ø
    linearDim(polys, texts, p1, p2, dir, (line - p1[k]) * sign, 2 * it.r, "Ø", thread?.label);
    n++;
  }
  return n;
}

/**
 * Čelně viditelné kružnice (díry, čepy) – odkazová čára „n× Ø d“. Text leží mimo obrysy pohledů na místě, kde nepřekrývá
 * žádnou čáru ani jiný text; ze všech děr skupiny a směrů se vybere nejkratší odkaz.
 */
function holeLeaders(views: Placed[], circles: Circle[], polys: Poly[], texts: DText[], threads: { r: number; label: string }[], done: Set<string>, occ: Occupancy, hulls: Map<string, Vec2[]>, frame: Rect) {
  const lineKey = (c: Circle) => `${c.a.map((v) => k3(v, 3)).join()}|${sub(c.c, mul(c.a, dot(c.c, c.a))).map((v) => k3(v, 2)).join()}`;
  const radKey = (c: Circle) => `${k3(c.r, 2)}|${lineKey(c)}`;
  const radii = new Map<string, Set<string>>();
  for (const c of circles) {
    const k = lineKey(c);
    const set = radii.get(k) ?? new Set<string>();
    set.add((Math.round(c.r * 20) / 20).toFixed(2));
    radii.set(k, set);
  }
  const turned = (c: Circle) => (radii.get(lineKey(c))?.size ?? 0) > 2;
  const order = ["front", "top", "left", "right", "bottom", "back", "section"];
  const sorted = [...views].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const DIRS = [-45, -135, 45, 135, 0, 180, -90, 90].map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)] as Vec2);
  const STEPS = [4, 8, 13, 19, 26, 34, 44];
  for (const p of sorted) {
    const hull = hulls.get(p.key) ?? [];
    const allHulls = [...hulls.values()];
    const groups = new Map<string, Circle[]>();
    for (const c of circles) {
      if (turned(c) || !c.cyl || Math.abs(dot(c.a, p.cam.d)) < 0.999 || c.r * p.s < 1.2) continue;
      if (done.has(radKey(c))) continue;
      const gk = c.r.toFixed(2);
      const list = groups.get(gk) ?? [];
      // stejná kružnice ve stejném místě obrazu (horní a dolní hrana díry) jen jednou
      const q = at(p, c.c);
      if (!list.some((x) => Math.hypot(at(p, x.c)[0] - q[0], at(p, x.c)[1] - q[1]) < 0.01)) list.push(c);
      groups.set(gk, list);
    }
    let n = 0;
    for (const list of [...groups.values()].sort((a, b) => b[0].r - a[0].r)) {
      if (n++ >= 8) break;
      const c0 = list[0];
      for (const x of circles) if (Math.abs(x.r - c0.r) < 0.005 && Math.abs(dot(x.a, p.cam.d)) > 0.999) done.add(radKey(x));
      const thread = threads.find((t) => Math.abs(t.r - c0.r) < 0.03); // závit: označení místo Ø jádra
      const label = `${list.length > 1 ? `${list.length}× ` : ""}${thread ? thread.label : `Ø${fmt(2 * c0.r)}`}`;
      const tw = (label.length * 2.05 * dimTextSize()) / 3.5 + 2;
      const R = c0.r * p.s;
      let best: { e: Vec2; knee: Vec2; right: boolean; u: Vec2; len: number } | null = null;
      for (const c of list.slice(0, 24)) {
        const q = at(p, c.c);
        for (const u of DIRS) {
          const e: Vec2 = [q[0] + u[0] * R, q[1] + u[1] * R];
          const out = hullExit(hull, e, u);
          for (const step of STEPS) {
            const len = out + step;
            if (best && len >= best.len) break;
            const knee: Vec2 = [e[0] + u[0] * len, e[1] + u[1] * len];
            const right = u[0] >= -1e-9;
            const box: Rect = { x: right ? knee[0] : knee[0] - tw, y: knee[1] - 4.6, w: tw, h: 5.4 };
            if (!inside(box, frame) || allHulls.some((h) => hullHitsRect(h, box)) || !occ.free(box) || !occ.clearOfTexts(e, knee)) continue;
            best = { e, knee, right, u, len };
            break;
          }
        }
      }
      if (!best) {
        // nikde není volno: krátký odkaz šikmo od díry (jako dřív)
        const c = list.reduce((m, x) => (at(p, x.c)[0] - at(p, x.c)[1] > at(p, m.c)[0] - at(p, m.c)[1] ? x : m), list[0]);
        const q = at(p, c.c);
        const u = DIRS[(n - 1) % 4];
        const e: Vec2 = [q[0] + u[0] * R, q[1] + u[1] * R];
        best = { e, knee: [e[0] + u[0] * 9, e[1] + u[1] * 9], right: u[0] >= 0, u, len: 9 };
      }
      const { e, knee, right, u } = best;
      const shelf: Vec2 = [knee[0] + (right ? tw : -tw), knee[1]];
      polys.push({ layer: "dim", pts: [e, knee, shelf] });
      dimEnd(polys, e, [-u[0], -u[1]], false, 0.55);
      const text: DText = { x: knee[0] + (right ? 1 : -1), y: knee[1] - 1, s: label, size: dimTextSize(), anchor: right ? "start" : "end", layer: "dim" };
      texts.push(text);
      occ.addPoly([e, knee, shelf]);
      occ.addRect({ x: Math.min(knee[0], shelf[0]), y: knee[1] - 4.6, w: tw, h: 5.4 });
    }
  }
}

/** Čára řezu A–A v nadřazeném pohledu (tenká čerchovaná se silnými konci, šipky ve směru pohledu). */
function cuttingPlane(plane: PlaneName, offset: number, placed: Map<string, Placed>, polys: Poly[], texts: DText[], warnings: string[], cam: Cam = SECTION_CAM[plane]) {
  const n = PLANE_N[plane];
  const parent = [...placed.values()].find((p) => p.key !== "section" && Math.abs(dot(p.cam.d, n)) < 1e-6);
  if (!parent) {
    warnings.push(tr("Čáru řezu nelze zakreslit – zapněte pohled, ve kterém je rovina řezu vidět jako čára."));
    return;
  }
  // přímka v obraze rodiče: body p, pro které p·n = offset
  const nu = dot(n, parent.cam.x);
  const nw = dot(n, upOf(parent.cam));
  // směr přímky v obraze (u, w): kolmý na (nu, nw)
  const dir2: Vec2 = [-nw, nu];
  const p0: Vec2 = [nu * offset, nw * offset]; // bod na přímce (u, w)
  // rozsah: přes celý pohled
  const corners: Vec2[] = [
    [parent.x0, parent.y0],
    [parent.x0 + parent.w, parent.y0 + parent.h],
  ];
  const span = Math.hypot(parent.w, parent.h) / 2 + 6 / parent.s;
  const midU = (corners[0][0] + corners[1][0]) / 2;
  const midW = -(corners[0][1] + corners[1][1]) / 2;
  // projekce středu pohledu na přímku
  const t0 = (midU - p0[0]) * dir2[0] + (midW - p0[1]) * dir2[1];
  const ends: Vec2[] = [-1, 1].map((sg) => {
    const t = t0 + sg * span;
    const u = p0[0] + dir2[0] * t;
    const w = p0[1] + dir2[1] * t;
    return toSheet(parent, [u, -w]);
  });
  // ořez na obdélník pohledu + 6 mm
  const bx0 = parent.px - 6;
  const by0 = parent.py - 6;
  const bx1 = parent.px + parent.w * parent.s + 6;
  const by1 = parent.py + parent.h * parent.s + 6;
  const clip = clipSegment(ends[0], ends[1], bx0, by0, bx1, by1);
  if (!clip) {
    warnings.push(tr("Čára řezu leží mimo pohled."));
    return;
  }
  const [a, b] = clip;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  polys.push({ layer: "cut", pts: [a, b] });
  const thick = 6;
  polys.push({ layer: "cut", width: 0.5, pts: [a, [a[0] + ux * thick, a[1] + uy * thick]] });
  polys.push({ layer: "cut", width: 0.5, pts: [b, [b[0] - ux * thick, b[1] - uy * thick]] });
  // směr pohledu (od pozorovatele k materiálu) = −d řezu promítnutý do rodiče
  const vd = mul(cam.d, -1);
  let ax = dot(vd, parent.cam.x);
  let ay = -dot(vd, upOf(parent.cam));
  const al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  for (const e of [a, [a[0] + ux * 3, a[1] + uy * 3] as Vec2, b, [b[0] - ux * 3, b[1] - uy * 3] as Vec2].filter((_, i) => i % 2 === 1)) {
    const tip: Vec2 = [e[0] + ax * 8, e[1] + ay * 8];
    polys.push({ layer: "cut", width: 0.35, pts: [e, tip] });
    arrow(polys, tip[0], tip[1], -ax, -ay);
    // vlna 25 kolo 11 (drw, A18): písmeno mimo vynášecí čáry kót (w25drw/cut-letter.ts)
    const out: Vec2 = e === a || Math.hypot(e[0] - a[0], e[1] - a[1]) < 3.5 ? [-ux, -uy] : [ux, uy];
    const lp = cutLetterAt(e, [ax, ay], out, [tip[0] + ax * 2.5 + (ux === 0 ? 2.5 * (ax < 0 ? -1 : 1) : 0), tip[1] + ay * 2.5 + 2], parent.ents, (q) => toSheet(parent, q));
    // vlna 26: písmeno na úrovni osy souměrnosti pohledu (přesahuje obrys o 3 mm) – odsune se ven za konec osy
    const k = Math.abs(ax) > Math.abs(ay) ? 0 : 1;
    const mid = k ? parent.py + (parent.h * parent.s) / 2 : parent.px + (parent.w * parent.s) / 2;
    const push = Math.abs((k ? lp[1] - 1.8 : lp[0]) - mid) < 3 ? 2.8 : 0;
    texts.push({ x: lp[0] + out[0] * push, y: lp[1] + out[1] * push, s: "A", size: 5, anchor: "middle", bold: true, layer: "text" });
  }
}

function clipSegment(p: Vec2, q: Vec2, x0: number, y0: number, x1: number, y1: number): [Vec2, Vec2] | null {
  let t0 = 0,
    t1 = 1;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const chk = (pp: number, qq: number) => {
    if (pp === 0) return qq >= 0;
    const t = qq / pp;
    if (pp < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  if (chk(-dx, p[0] - x0) && chk(dx, x1 - p[0]) && chk(-dy, p[1] - y0) && chk(dy, y1 - p[1]))
    return [
      [p[0] + dx * t0, p[1] + dy * t0],
      [p[0] + dx * t1, p[1] + dy * t1],
    ];
  return null;
}

// ---------------------------------------------------------------- rám a razítko

function rect(polys: Poly[], x: number, y: number, w: number, h: number, layer: Layer = "frame", width?: number) {
  polys.push({ layer, width, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] });
}

/** Rám a centrovací značky listu; vrací značky (úsečka od okraje papíru 5 mm za čáru rámu) – `trimCentringMarks` je zkrátí u tabulek. */
function frame(W: number, H: number, polys: Poly[]): Poly[] {
  rect(polys, M_LEFT, M, W - M_LEFT - M, H - 2 * M, "frame", 0.7);
  // centrovací značky (ISO 5457)
  const cxm = (M_LEFT + W - M) / 2;
  const cym = H / 2;
  const marks: Poly[] = [
    { layer: "frame", width: 0.7, pts: [[cxm, 0], [cxm, M + 5]] },
    { layer: "frame", width: 0.7, pts: [[cxm, H], [cxm, H - M - 5]] },
    { layer: "frame", width: 0.7, pts: [[0, cym], [M_LEFT + 5, cym]] },
    { layer: "frame", width: 0.7, pts: [[W, cym], [W - M - 5, cym]] },
  ];
  polys.push(...marks);
  return marks;
}

/** části centrovacích značek (ISO 5457) uvnitř rámu listu W × H – jako `frame` (úsečky [a, b], mm listu, y dolů) */
export function centringMarksInside(W: number, H: number): [Vec2, Vec2][] {
  const cxm = (M_LEFT + W - M) / 2;
  const cym = H / 2;
  return [
    [[cxm, M], [cxm, M + 5]],
    [[cxm, H - M - 5], [cxm, H - M]],
    [[M_LEFT, cym], [M_LEFT + 5, cym]],
    [[W - M - 5, cym], [W - M, cym]],
  ];
}

/** nadpis pohledu na horní středicí značce rámu: posune se vedle ní (o polovinu svojí délky a 2 mm), jinak beze změny */
function besideCentring(t: DText, W: number, H: number): DText {
  const b = textBox(t);
  const m = centringMarksInside(W, H).find(([p, q]) => Math.abs(p[0] - q[0]) < 1e-9 && boxHitsSegs([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1], [[p, q]]));
  if (!m) return t;
  const right = m[0][0] + 2 - b[0];
  const left = b[2] - (m[0][0] - 2);
  return { ...t, x: t.x + (right <= left ? right : -left) };
}

/**
 * Text vygenerované kóty, který leží na centrovací značce rámu: posune se podél kótovací čáry (vodorovný text vodorovně, svislý
 * svisle) na bližší stranu značky, ale jen v rozsahu kótovací čáry `span` (jinak zůstane – kontrola překryvů listu ho ohlásí).
 */
export function clearCentringMarks(t: DText, W: number, H: number, span: [number, number]): void {
  const along = Math.abs(t.rotate ?? 0) < 45 ? 0 : 1;
  for (const [a, b] of centringMarksInside(W, H)) {
    const [x0, y0, x1, y1] = textBox(t);
    const hitMark = Math.max(x0, Math.min(a[0], b[0])) <= Math.min(x1, Math.max(a[0], b[0])) + 0.3 && Math.max(y0, Math.min(a[1], b[1])) <= Math.min(y1, Math.max(a[1], b[1])) + 0.3;
    if (!hitMark) continue;
    // značka napříč směrem textu (svislá značka × vodorovný text): posun o polovinu textu + 1,5 mm
    const m = along === 0 ? a[0] : a[1];
    const lo = along === 0 ? x0 : y0;
    const hi = along === 0 ? x1 : y1;
    if ((along === 0 ? Math.abs(a[0] - b[0]) : Math.abs(a[1] - b[1])) > 1e-6) continue; // značka podél textu – posun nepomůže
    const c = along === 0 ? t.x : t.y;
    const toHi = m + 1.5 - lo; // posun dopředu: levý (horní) okraj textu za značku
    const toLo = m - 1.5 - hi; // posun dozadu: pravý (spodní) okraj textu před značku
    const [s0, s1] = [Math.min(...span), Math.max(...span)];
    const ok = (d: number) => lo + d >= s0 + 1 && hi + d <= s1 - 1;
    const d = [toHi, toLo].filter(ok).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
    if (d === undefined) continue;
    if (along === 0) t.x = c + d;
    else t.y = c + d;
  }
}

/**
 * Centrovací značka nesmí vést přes tabulku (razítko, kusovník ve sloupcích u spodního rámu, tabulka revizí – vlna 22, bod 17:
 * značka uprostřed spodního rámu A3 protínala záhlaví druhého sloupce kusovníku). Část za čárou rámu se u tabulky nekreslí –
 * značka zůstane v okraji listu (od okraje papíru po rám).
 */
function trimCentringMarks(marks: Poly[], tables: readonly { x: number; y: number; w: number; h: number }[], W: number, H: number): void {
  const across = (lo: number, hi: number, a: number, b: number) => Math.max(lo, Math.min(a, b)) < Math.min(hi, Math.max(a, b));
  for (const p of marks) {
    const [a, b] = p.pts;
    const vertical = Math.abs(a[0] - b[0]) < 1e-9;
    const hit = tables.some((t) => (vertical ? a[0] > t.x && a[0] < t.x + t.w && across(t.y, t.y + t.h, a[1], b[1]) : a[1] > t.y && a[1] < t.y + t.h && across(t.x, t.x + t.w, a[0], b[0])));
    if (!hit) continue;
    p.pts = vertical ? [a, [a[0], a[1] < H / 2 ? M : H - M]] : [a, [a[0] < W / 2 ? M_LEFT : W - M, a[1]]];
  }
}

/** Razítko listu podle šablony (cad/title-block.ts): pole bez zkracování, značka promítání ISO 5456-2, logo, patička nad tabulkami. */
function titleBlock(W: number, H: number, sheet: SheetName, scale: number, projection: "E" | "A", meta: DrawingMeta, polys: Poly[], texts: DText[], extraAbove = 0, bomAbove = bomHeight(meta.bom)): TitleBlockInfo {
  return drawTitleBlock({ W, H, margin: M, ctx: { sheet, scaleLabel: scaleLabel(scale), projection }, meta, polys, texts, above: bomAbove + extraAbove });
}

// ---------------------------------------------------------------- kusovník (ISO 7573)

const BOM_ROW = 7;
/** šířka bloku (sloupce) kusovníku = šířka razítka ISO 7200 */
const BOM_W = 180;
/**
 * sloupce (součet = šířka razítka 180 mm): Poz. | Název | Číslo výkresu / normy | Rozměr / kat. č. | Ks | Materiál / třída |
 * Hmotnost – popisky v jazyce rozhraní v okamžiku kreslení (CLI volí jazyk až po načtení modulu)
 */
const bomCols = (): [string, number][] => [
  [tr("Poz."), 10],
  [tr("Název"), 46],
  [tr("Číslo výkresu / normy"), 38],
  [tr("Rozměr / kat. č."), 26],
  [tr("Ks"), 10], // kolo 17 (S17-12): EN „Qty“, DE „Stk“
  [tr("Materiál"), 28],
  [tr("Hmotnost/ks"), 22], // V26-11: hodnota je na 1 ks, u počtu > 1 to z „Hmotnost“ nebylo poznat
];
/** oddíly kusovníku na listu (záhlaví oddílu jen při dvou a více druzích položek) */
const bomSections = (bom?: BomItem[]): boolean => !!bom && kindsIn(bom).length > 1;
const bomHeight = (bom?: BomItem[]) => (bom?.length ? (bom.length + 1 + (bomSections(bom) ? kindsIn(bom).length : 0)) * BOM_ROW : 0);

/** buňky položky podle druhu: normálie = norma | rozměr (+ tolerance, ne pevnostní třída) | třída; nakupovaná = – | katalog */
function bomCells(it: BomItem): { number: string; size: string } {
  if (it.kind === "standard") {
    const tol = it.grade && !isStrengthClass(it.grade) ? it.grade : "";
    if (it.standard) return { number: it.standard, size: [it.size, tol].filter(Boolean).join(" – ") };
    return { number: it.number ?? "", size: it.size && it.size !== it.number ? it.size : "" };
  }
  if (it.kind === "buy") return { number: it.number && it.number !== it.catalog ? it.number : "", size: it.catalog ?? "" };
  return { number: it.number ?? "", size: "" };
}

/** řádek kusovníku na listu: položka nebo záhlaví oddílu */
type BomRow = { item: BomItem } | { section: string };
/** řádky kusovníku odspodu: záhlaví oddílu (je-li jich víc), položky oddílu, další oddíl … (poz. 1 nejníže) */
function bomRowsOf(bom: BomItem[]): BomRow[] {
  const items = [...bom].sort((a, b) => a.pos - b.pos);
  const rows: BomRow[] = [];
  const sections = bomSections(items);
  let cur: string | undefined;
  for (const it of items) {
    const k = it.kind ?? "make";
    if (sections && k !== cur) {
      cur = k;
      rows.push({ section: supplySection(k) });
    }
    rows.push({ item: it });
  }
  return rows;
}
/** výška bloku kusovníku s `n` řádky (+ hlavička) */
const bomBlockH = (n: number) => (n > 0 ? (n + 1) * BOM_ROW : 0);
/**
 * Kusovník rozdělený do sloupců (vlna 22, bod 17): sloupec 0 nad razítkem (`r` řádků), další sloupce vlevo od razítka
 * dosedají na spodní rám a mají výšku celého pásu (`band`). Záhlaví oddílu na konci sloupce přejde do dalšího.
 */
function bomColumns(rows: BomRow[], r: number, leftRows: number, maxLeft: number): { cols: BomRow[][]; hidden: number } {
  const cols: BomRow[][] = [];
  let i = 0;
  const take = (n: number) => {
    let end = Math.min(rows.length, i + n);
    if (end < rows.length && end - i > 1 && "section" in rows[end - 1]) end--;
    cols.push(rows.slice(i, end));
    i = end;
  };
  take(r);
  for (let c = 0; c < maxLeft && i < rows.length; c++) take(leftRows);
  return { cols, hidden: rows.length - i };
}

/** texty řádku kusovníku v pořadí sloupců */
function bomTexts(it: BomItem): string[] {
  const c = bomCells(it);
  const extra = [it.vendor, it.note].filter(Boolean).join(", ");
  return [String(it.pos), it.name + (extra ? ` (${extra})` : ""), c.number, c.size, fmt(it.qty), it.material ?? "", it.massKg != null ? fmtMass(it.massKg) : ""];
}

/** sloupce kusovníku se šířkou podle obsahu celého seznamu – všechny bloky na listu mají sloupce stejné */
function bomColsFor(all: BomRow[]): [string, number][] {
  const cols = bomCols();
  const need = cols.map(() => 0);
  for (const r of all) if ("item" in r) bomTexts(r.item).forEach((s, i) => (need[i] = Math.max(need[i], blockTextWidth(s, 2.8, false) + 2.3)));
  // popisek hlavičky smí klesnout na 2,2 mm jako každý jiný text buňky
  const min = cols.map(([label]) => blockTextWidth(label, 2.2, true) + 2.3);
  const w = fitColumns(cols.map((c) => c[1]), need, min);
  return cols.map(([label], i) => [label, w[i]]);
}

/** Blok kusovníku: hlavička dole, řádky rostou nahoru (první řádek bloku nejníže); záhlaví oddílu přes celou šířku. */
function partsList(x: number, yBottom: number, rows: BomRow[], polys: Poly[], texts: DText[], all: BomRow[]) {
  const cols = bomColsFor(all);
  const h = (rows.length + 1) * BOM_ROW;
  const y0 = yBottom - h;
  rect(polys, x, y0, TB.w, h, "frame", 0.7);
  for (let i = 1; i <= rows.length; i++) {
    const yy = y0 + i * BOM_ROW;
    // silná čára nad hlavičkou
    polys.push({ layer: "title", width: i === rows.length ? 0.5 : undefined, pts: [[x, yy], [x + TB.w, yy]] });
  }
  // svislé čáry sloupců v hlavičce a v řádcích položek; záhlaví oddílu jde přes celou šířku
  const colX: number[] = [];
  let cx = x;
  for (const [, w] of cols) {
    colX.push(cx);
    cx += w;
    if (cx >= x + TB.w - 1e-6) continue;
    polys.push({ layer: "title", pts: [[cx, yBottom - BOM_ROW], [cx, yBottom]] });
    rows.forEach((r, i) => {
      if ("section" in r) return;
      const top = yBottom - (i + 2) * BOM_ROW;
      polys.push({ layer: "title", pts: [[cx, top], [cx, top + BOM_ROW]] });
    });
  }
  const cellText = (col: number, rowBottom: number, str0: string, bold = false, size = 2.8) => {
    const [, w] = cols[col];
    const center = col === 0 || col === 4;
    // delší text se nejdřív zmenší (až na 2,2 mm), krátí se teprve potom – název dílu má zůstat celý
    const room = w - 2.2;
    const need = blockTextWidth(str0, size, bold);
    const sz = need <= room ? size : Math.max(2.2, Math.floor((size * room * 20) / need) / 20);
    let str = str0;
    if (blockTextWidth(str, sz, bold) > room + 0.05) while (str.length > 1 && blockTextWidth(str + "…", sz, bold) > room) str = str.slice(0, -1);
    if (str !== str0) str += "…";
    texts.push({ x: center ? colX[col] + w / 2 : colX[col] + 1.5, y: rowBottom - 2.2, s: str, size: sz, bold, anchor: center ? "middle" : "start", layer: "text" });
  };
  cols.forEach(([label], i) => cellText(i, yBottom, label, true, 2.5));
  rows.forEach((r, i) => {
    const rb = yBottom - (i + 1) * BOM_ROW;
    if ("section" in r) {
      texts.push({ x: x + 1.5, y: rb - 2.2, s: r.section, size: 2.8, bold: true, anchor: "start", layer: "text" });
      return;
    }
    bomTexts(r.item).forEach((s, c) => cellText(c, rb, s));
  });
}

// ---------------------------------------------------------------- tabulka děr

const HOLE_ROW = 5.5;
/** volno nad tabulkou velké desky (poznámka „Rozměry v mm“, číslo listu) a pod bloky vlevo od razítka (středicí značka rámu) */
const HOLE_NOTE = 14;
const HOLE_FOOT = 8;
/** záhlaví tabulky děr v jazyce v okamžiku kreslení (kolo 17 S17-12: dřív konstanta modulu → v CLI česky „Ks“) */
const holeCols = (): [string, number][] => [
  [tr("Značka"), 24],
  ["X", 40],
  ["Y", 40],
  ["Ø", 40],
  [tr("Ks"), 36],
];
const holeTableHeight = (rows: HoleRow[]) => (rows.length ? holeTableLines(rows) * HOLE_ROW + 4 : 0);

/**
 * Díry v daném pohledu: kružnice ohraničující vnitřní (konkávní) válcové plochy s osou ve směru pohledu – vnější válce
 * (hřídel, osazení soustruženého dílu) díry nejsou. Jedna díra = jeden řádek: obě hrany téže díry i souosé průměry v témž
 * místě (zahloubení nad vrtákem závitu) se sloučí – řádek nese nejmenší průměr (vrták), větší souosé průměry (`steps`)
 * a závit podle jádrového vrtání (`threads`, jako popisy děr).
 */
function holeRowsOf(circles: Circle[], viewKey: string, cam: Cam, threads: { r: number; label: string }[] = []): HoleRow[] {
  const seen = new Map<string, { c: Vec2; ds: Set<number> }>();
  for (const c of circles) {
    if (!c.cyl || !c.hole) continue;
    if (Math.abs(Math.abs(dot(c.a, cam.d)) - 1) > 1e-3) continue;
    const q = proj(cam, c.c);
    const key = `${k3(q[0], 2)},${k3(q[1], 2)}`;
    const e = seen.get(key) ?? { c: q, ds: new Set<number>() };
    e.ds.add(Math.round(c.r * 2000) / 1000); // průměr na tisíciny jako popis díry (B7)
    seen.set(key, e);
  }
  const list = [...seen.values()].map((h) => {
    const ds = [...h.ds].sort((a, b) => a - b);
    const t = threads.find((x) => Math.abs(2 * x.r - ds[0]) < 0.06);
    return { c: h.c, d: ds[0], steps: ds.slice(1), thread: t ? t.label.split(" ")[0] : undefined };
  });
  const kindKey = (h: { d: number; steps: number[]; thread?: string }) => `${h.d}|${h.steps.join(",")}|${h.thread ?? ""}`;
  list.sort((a, b) => a.d - b.d || (a.steps[0] ?? 0) - (b.steps[0] ?? 0) || a.c[1] - b.c[1] || a.c[0] - b.c[0]);
  // počátek souřadnic = levý dolní roh obrysu v pohledu (min x, max y obrazu)
  let x0 = Infinity;
  let yMax = -Infinity;
  for (const h of list) {
    x0 = Math.min(x0, h.c[0]);
    yMax = Math.max(yMax, h.c[1]);
  }
  const kinds = [...new Set(list.map(kindKey))];
  const counters: Record<string, number> = {};
  return list.map((h) => {
    const letter = kindLetter(kinds.indexOf(kindKey(h)));
    counters[letter] = (counters[letter] ?? 0) + 1;
    return { tag: `${letter}${counters[letter]}`, x: Math.round((h.c[0] - x0) * 100) / 100, y: Math.round((yMax - h.c[1]) * 100) / 100, d: h.d, c: h.c, view: viewKey in CAMS ? viewKey : "top", ...(h.steps.length ? { steps: h.steps } : {}), ...(h.thread ? { thread: h.thread } : {}) };
  });
}

/** popis díry v tabulce děr: „M8 ⌴Ø20“, „Ø6 ⌴Ø12“, „Ø20“ */
export const holeRowText = (r: Pick<HoleRow, "d" | "steps" | "thread">, f: (n: number) => string = fmt): string => `${r.thread ?? `Ø${f(r.d)}`}${(r.steps ?? []).map((x) => ` ⌴Ø${f(x)}`).join("")}`;

/** osa díry do textu: „X“ / „Y“ / „Z“, jinak složky jednotkového vektoru */
const axisText = (a: Vec3): string => {
  const k = a.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-3);
  return k >= 0 ? "XYZ"[k] : `[${a.map((v) => fmt(Math.abs(a[0]) > 1e-6 && a[0] < 0 ? -v : v)).join("; ")}]`;
};

/**
 * Pohled tabulky děr: shora, vidí-li díru; jinak pohled listu s nejvíc dírami (pořadí přední, levý, pravý, zadní, spodní) –
 * dřív jen shora / zepředu, takže hřídel podél X s pohledem shora měl prázdnou tabulku. `other` = díry s osou jinou než
 * směr zvoleného pohledu (v tabulce nejsou) – pro textový stav výkresu.
 */
function pickHoleView(circles: Circle[], views: DrawingOptions["views"], rot: ViewRotation, threads: { r: number; label: string }[], prefer?: ViewKey): { view: ViewKey; rows: HoleRow[]; other: { d: number; axis: string }[] } {
  const keys = (["top", "front", "left", "right", "back", "bottom"] as ViewKey[]).filter((k) => views[k]);
  let best: { view: ViewKey; rows: HoleRow[] } = { view: views.top ? "top" : "front", rows: [] };
  // pohled zvolený Chytrými kótami (`kótovat díry tabulka`, B12) má přednost
  if (prefer && views[prefer]) best = { view: prefer, rows: holeRowsOf(circles, prefer, camOf(prefer, rot), threads) };
  else
    for (const k of keys) {
      const rows = holeRowsOf(circles, k, camOf(k, rot), threads);
      if (rows.length > best.rows.length) best = { view: k, rows };
      if (k === "top" && rows.length) break;
    }
  if (!best.rows.length && !keys.includes(best.view)) best.rows = holeRowsOf(circles, best.view, camOf(best.view, rot), threads);
  // díry jiné osy: jedna osa díry (přímka) = jedna díra, nejmenší průměr
  const d = camOf(best.view, rot).d;
  const other = new Map<string, { d: number; axis: string }>();
  for (const c of circles) {
    if (!c.cyl || !c.hole || Math.abs(Math.abs(dot(c.a, d)) - 1) <= 1e-3) continue;
    const a = c.a;
    const foot = sub(c.c, mul(a, dot(c.c, a)));
    const key = `${a.map((v) => k3(Math.abs(v), 3)).join()}|${foot.map((v) => k3(v, 2)).join()}`;
    const dd = Math.round(c.r * 2000) / 1000;
    const e = other.get(key);
    if (!e || dd < e.d) other.set(key, { d: dd, axis: axisText(a) });
  }
  return { ...best, other: [...other.values()].sort((x, y) => x.d - y.d) };
}

/** Pohled tabulky děr listu (jako `makeDrawing`) – pro Chytré kóty: polohy děr tohoto pohledu jsou v tabulce, kótami se neopakují. */
export function holeTableViewOf(shape: r.Shape3D, meta: DrawingMeta, opts: Partial<DrawingOptions>): ViewKey {
  const views = { ...defaultDrawingOptions.views, ...(opts.views ?? {}) };
  return pickHoleView(circlesOf(shape), views, asRotation(opts.rotation), meta.threads ?? [], opts.holeTableView).view;
}

/**
 * Tabulka děr nad kusovníkem/razítkem: Značka | X | Y | Ø | Ks (počet děr se stejným popisem). Víc než HOLE_SPLIT řádků =
 * dva sloupce vedle sebe v šířce razítka (cad/drawing-holetable.ts).
 */
function holeTable(x: number, yBottom: number, rows: HoleRow[], polys: Poly[], texts: DText[]) {
  const h = holeTableHeight(rows) - 4;
  const y0 = yBottom - 4 - h;
  if (rows.length > HOLE_SPLIT) return longHoleTable(x, y0, h, rows, polys, texts);
  const cols = [rows];
  const gw = TB.w;
  const k = 1;
  const count = holeTableCounts(rows);
  cols.forEach((part, g) => {
    const gx = x + g * gw;
    rect(polys, gx, y0, gw, h, "frame", 0.7);
    for (let i = 1; i <= part.length; i++) polys.push({ layer: "title", width: i === 1 ? 0.5 : undefined, pts: [[gx, y0 + i * HOLE_ROW], [gx + gw, y0 + i * HOLE_ROW]] });
    const widths = holeCols().map(([, w]) => w * k);
    let cx = gx;
    const colX: number[] = [];
    for (const w of widths) {
      colX.push(cx);
      cx += w;
      if (cx < gx + gw - 1e-6) polys.push({ layer: "title", pts: [[cx, y0], [cx, y0 + h]] });
    }
    const cell = (col: number, rowBottom: number, s: string, bold = false) => texts.push({ x: colX[col] + widths[col] / 2, y: rowBottom - 1.6, s, size: 2.6, bold, anchor: "middle", layer: "text" });
    holeCols().forEach(([label], i) => cell(i, y0 + HOLE_ROW, i === 0 ? tr("Tabulka děr") : label, true));
    part.forEach((r, i) => {
      const rb = y0 + (i + 2) * HOLE_ROW;
      cell(0, rb, r.tag, true);
      cell(1, rb, fmtVal(r.x));
      cell(2, rb, fmtVal(r.y));
      cell(3, rb, r.label ?? `Ø${fmtVal(r.d)}`);
      cell(4, rb, `${count.get(holeTableKey(r)) ?? 1}×`);
    });
  });
}

/**
 * Velká deska (RZ28-06, 07): nahoře druhy děr – písmeno, celý popis jednou a počet; pod tím jen značka, X a Y ve skupinách
 * sloupců vedle sebe.
 */
function longHoleTable(x: number, y0: number, h: number, rows: HoleRow[], polys: Poly[], texts: DText[], kinds = holeKinds(rows)) {
  const line = (a: Vec2, b: Vec2, width?: number) => polys.push({ layer: "title", ...(width ? { width } : {}), pts: [a, b] });
  const put = (tx: number, row: number, s: string, anchor: "start" | "middle", bold = false) => texts.push({ x: tx, y: y0 + row * HOLE_ROW - 1.6, s, size: 2.6, bold, anchor, layer: "text" });
  rect(polys, x, y0, TB.w, h, "frame", 0.7);
  const top = kinds.length ? kinds.length + 1 : 0;
  const yt = y0 + top * HOLE_ROW;
  if (top) {
    const [a, b] = [x + 24, x + TB.w - 20];
    put(x + 12, 1, tr("Tabulka děr"), "middle", true);
    put(a + 2, 1, tr("Popis"), "start", true);
    put((b + x + TB.w) / 2, 1, tr("Ks"), "middle", true);
    kinds.forEach((k, i) => {
      put(x + 12, i + 2, k.letter, "middle", true);
      put(a + 2, i + 2, k.text, "start");
      put((b + x + TB.w) / 2, i + 2, `${k.n}×`, "middle");
    });
    for (let i = 1; i <= top; i++) line([x, y0 + i * HOLE_ROW], [x + TB.w, y0 + i * HOLE_ROW], i === 1 ? 0.5 : i === top ? 0.7 : undefined);
    for (const v of [a, b]) line([v, y0], [v, yt]);
  }
  const cols = holeTableColumns(rows, 0);
  const gw = TB.w / cols.length;
  const w = [0.28, 0.36, 0.36].map((f) => f * gw);
  for (let i = 1; i <= cols[0].length; i++) line([x, yt + i * HOLE_ROW], [x + TB.w, yt + i * HOLE_ROW], i === 1 ? 0.5 : undefined);
  cols.forEach((part, g) => {
    const cx = [x + g * gw, x + g * gw + w[0], x + g * gw + w[0] + w[1]];
    if (g) line([cx[0], yt], [cx[0], y0 + h], 0.5);
    for (const v of cx.slice(1)) line([v, yt], [v, y0 + h]);
    [tr("Zn."), "X", "Y"].forEach((s, i) => put(cx[i] + w[i] / 2, top + 1, s, "middle", true));
    part.forEach((r, i) => [r.tag, fmtVal(r.x), fmtVal(r.y)].forEach((s, j) => put(cx[j] + w[j] / 2, top + 2 + i, s, "middle", j === 0)));
  });
}

/** popis díry podle jejího středu v pohledu (`meta.holeTexts` – body a osy děr v modelu) */
function holeTextAt(cam: Cam, list: HoleText[] | undefined): ((c: Vec2) => string | undefined) | undefined {
  if (!list?.length) return undefined;
  const key = (q: Vec2) => `${Math.round(q[0] * 50)},${Math.round(q[1] * 50)}`;
  const at = new Map<string, string>();
  for (const h of list) {
    const along = dot(h.dir, cam.d);
    if (Math.abs(Math.abs(along) - 1) < 1e-3) at.set(key(proj(cam, h.p)), along < 0 || !h.sided ? h.text : `${h.text} (${tr("z opačné strany")})`);
  }
  return (c) => at.get(key(c)) ?? [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => at.get(key([c[0] + i / 50, c[1] + j / 50])))).find(Boolean);
}

// ---------------------------------------------------------------- zóny listu (ISO 5457)

/** Síť zón na okraji rámu: pole ~ 50 mm, čísla zleva doprava (nahoře i dole), písmena shora dolů (vlevo i vpravo). */
function zoneGrid(W: number, H: number, polys: Poly[], texts: DText[]): NonNullable<DrawingResult["zones"]> {
  const x = M_LEFT;
  const y = M;
  const w = W - M_LEFT - M;
  const h = H - 2 * M;
  const even = (n: number) => Math.max(2, 2 * Math.round(n / 2));
  const cols = even(w / 50);
  const rows = even(h / 50);
  for (let i = 0; i <= cols; i++) {
    const xx = x + (w * i) / cols;
    if (i > 0 && i < cols) polys.push({ layer: "frame", pts: [[xx, y], [xx, y - 5]] }, { layer: "frame", pts: [[xx, y + h], [xx, y + h + 5]] });
    if (i < cols) {
      const cx = x + (w * (i + 0.5)) / cols;
      texts.push({ x: cx, y: y - 1.5, s: String(i + 1), size: 3, anchor: "middle", layer: "text" }, { x: cx, y: y + h + 4, s: String(i + 1), size: 3, anchor: "middle", layer: "text" });
    }
  }
  for (let j = 0; j <= rows; j++) {
    const yy = y + (h * j) / rows;
    if (j > 0 && j < rows) polys.push({ layer: "frame", pts: [[x, yy], [x - 5, yy]] }, { layer: "frame", pts: [[x + w, yy], [x + w + 5, yy]] });
    if (j < rows) {
      const cy = y + (h * (j + 0.5)) / rows + 1;
      const L = zoneLetter(j);
      texts.push({ x: x - 3, y: cy, s: L, size: 3, anchor: "middle", layer: "text" }, { x: x + w + 3, y: cy, s: L, size: 3, anchor: "middle", layer: "text" });
    }
  }
  return { cols, rows, x, y, w, h };
}
/** písmeno řádku zón (bez I a O) */
const zoneLetter = (j: number) => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.min(23, j)];
/** zóna bodu listu („C4“); mimo rám prázdné */
export function zoneOf(z: NonNullable<DrawingResult["zones"]>, q: Vec2): string {
  const i = Math.floor(((q[0] - z.x) / z.w) * z.cols);
  const j = Math.floor(((q[1] - z.y) / z.h) * z.rows);
  if (i < 0 || j < 0 || i >= z.cols || j >= z.rows) return "";
  return `${zoneLetter(j)}${i + 1}`;
}

// ---------------------------------------------------------------- tabulka revizí

const revColsPlain = (): [string, number][] => [
  [tr("Rev."), 12],
  [tr("Datum"), 24],
  [tr("Popis změny"), 66],
  [tr("Kreslil"), 22],
];
/** sloupce se zónami (celková šířka stejná – místo vyhrazené v rozvržení se nemění) */
const revColsZ = (): [string, number][] => [
  [tr("Rev."), 12],
  [tr("Zóna"), 16],
  [tr("Datum"), 22],
  [tr("Popis změny"), 52],
  [tr("Kreslil"), 22],
];
const REV_ROW = 6;

/** Tabulka revizí v pravém horním rohu listu; se zónami vrátí buňky sloupce Zóna (doplní je `withAnnotations`). */
function revisionTable(W: number, revisions: RevisionItem[], polys: Poly[], texts: DText[], zones = false): NonNullable<DrawingResult["revZoneAt"]> {
  const REV_COLS = zones ? revColsZ() : revColsPlain(); // kolo 17 (S17-12): popisky v jazyce kreslení
  const w = REV_COLS.reduce((a, [, c]) => a + c, 0);
  const x = W - M - w;
  const y = M + 6;
  const h = (revisions.length + 1) * REV_ROW;
  rect(polys, x, y, w, h, "frame", 0.7);
  for (let i = 1; i <= revisions.length; i++) polys.push({ layer: "title", width: i === 1 ? 0.5 : undefined, pts: [[x, y + i * REV_ROW], [x + w, y + i * REV_ROW]] });
  let cx = x;
  const colX: number[] = [];
  for (const [, cw] of REV_COLS) {
    colX.push(cx);
    cx += cw;
    if (cx < x + w - 1e-6) polys.push({ layer: "title", pts: [[cx, y], [cx, y + h]] });
  }
  const cell = (col: number, rowBottom: number, s: string, bold = false) => {
    const max = Math.floor((REV_COLS[col][1] - 2) / (2.6 * 0.52));
    texts.push({ x: colX[col] + 1.5, y: rowBottom - 1.8, s: s.length > max ? s.slice(0, max - 1) + "…" : s, size: 2.6, bold, layer: "text" });
  };
  REV_COLS.forEach(([label], i) => cell(i, y + REV_ROW, label, true));
  const zoneAt: NonNullable<DrawingResult["revZoneAt"]> = [];
  const k = zones ? 1 : 0;
  revisions.forEach((r, i) => {
    const rb = y + (i + 2) * REV_ROW;
    cell(0, rb, r.rev, true);
    if (zones) zoneAt.push({ rev: r.rev, x: colX[1] + 1.5, y: rb - 1.8, w: REV_COLS[1][1] - 2 });
    cell(1 + k, rb, sheetDate(r.date) ?? ""); // kolo 16 (drwm): datum revize v jazyce listu
    cell(2 + k, rb, r.note);
    cell(3 + k, rb, r.author ?? "");
  });
  return zoneAt;
}

// ---------------------------------------------------------------- detailní pohled

/** Oříznutí lomené čáry kruhem (střed c, poloměr r) – vrací části uvnitř. */
export function clipPolylineToCircle(pts: Vec2[], c: Vec2, r: number): Vec2[][] {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  const inside = (p: Vec2) => Math.hypot(p[0] - c[0], p[1] - c[1]) <= r + 1e-9;
  const hits = (p: Vec2, q: Vec2): number[] => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const fx = p[0] - c[0];
    const fy = p[1] - c[1];
    const a = dx * dx + dy * dy;
    if (a < 1e-18) return [];
    const b = 2 * (fx * dx + fy * dy);
    const cc = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) return [];
    const sq = Math.sqrt(disc);
    return [(-b - sq) / (2 * a), (-b + sq) / (2 * a)].filter((t) => t > 0 && t < 1).sort((u, v) => u - v);
  };
  const lerp = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i === 0) {
      if (inside(p)) cur.push(p);
      continue;
    }
    const q = pts[i - 1];
    const ts = hits(q, p);
    let segIn = inside(q);
    let last = q;
    for (const t of ts) {
      const m = lerp(q, p, t);
      if (segIn) {
        cur.push(m);
        if (cur.length > 1) out.push(cur);
        cur = [];
      } else cur = [m];
      segIn = !segIn;
      last = m;
    }
    void last;
    if (segIn) cur.push(p);
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/**
 * Volné písmeno nového detailu (Q-X5): ne písmeno řezu A–A, pomocného pohledu ani řezu lomenou čarou na listu, ani jiného
 * detailu – detail „A“ vedle řezu A–A byl nejednoznačný.
 */
export function nextDetailLabel(opts: Pick<Partial<DrawingOptions>, "details" | "section" | "aux" | "cuts">): string {
  const used = new Set([...(opts.details ?? []).map((d) => d.label), ...(opts.aux ?? []).map((x) => x.label), ...(opts.cuts ?? []).map((x) => x.label)]);
  if (opts.section) used.add("A");
  return "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((ch) => !used.has(ch)) ?? "Z";
}

/** měřítko detailu, v jehož kruhu na listu leží oba body (kóta s vazbou na list – E1); jinak undefined */
const inDetail = (x: NonNullable<DrawingResult["details"]>[number], q: Vec2) => (x.src?.win ? Math.abs(q[0] - (x.x + x.w / 2)) <= x.w / 2 + 0.5 && Math.abs(q[1] - (x.y + x.h / 2)) <= x.h / 2 + 0.5 : Math.hypot(q[0] - (x.x + x.w / 2), q[1] - (x.y + x.h / 2)) <= x.w / 2 + 0.5);
export function detailScaleAt(d: Pick<DrawingResult, "details">, a: Vec2, b: Vec2): number | undefined {
  return d.details?.find((x) => x.scale && inDetail(x, a) && inDetail(x, b))?.scale;
}

/** vzdálenější písmeno detailu spojí s kružnicí tenká čára */
function tagLeader(tag: Vec2, cs: Vec2, rs: number, label: string): Poly | null {
  const m: Vec2 = [tag[0] + 1.7, tag[1] - 1.8];
  const D = Math.hypot(m[0] - cs[0], m[1] - cs[1]);
  if (D <= rs + 6) return null;
  const at = (t: number): Vec2 => [cs[0] + ((m[0] - cs[0]) / D) * t, cs[1] + ((m[1] - cs[1]) / D) * t];
  return { layer: "thin", pts: [at(rs), at(D - 3)], u: `tag:${label}` };
}
/** vlna 26 (Q26-01): nadpis pohledu „A–A“ / „POHLED B“, kterým vedou kóty přidané nad pohled, o kus výš na první volné místo */
function freeTitles(d: DrawingResult, ag: { polys: Poly[]; texts: DText[] }): DText[] {
  // vlna 27 (VM27-04): písmeno u šipky řezu („A“) pod kótou nebo popisem díry → nejbližší volné místo okolo
  const isMark = (t: DText) => !!t.bold && t.anchor === "middle" && t.size === 5 && /^[A-Z]$/.test(t.s);
  const isTitle = (t: DText) => !!t.bold && t.anchor === "middle" && t.size >= 4.5 && /^\S–\S$|\s\S$|^$/.test(t.s.replace(/\s*\(.*\)$/, ""));
  if (!d.texts.some((t) => isTitle(t) || isMark(t))) return d.texts;
  const segsOf = (l: readonly Poly[]) => l.filter((p) => !p.img).flatMap((p) => p.pts.slice(1).map((q, i): [Vec2, Vec2] => [p.pts[i], q]));
  const segs = segsOf(ag.polys);
  // čáry celého listu jen, když se nadpis opravdu stěhuje (deska s 1000 dírami jich má desítky tisíc)
  let whole: [Vec2, Vec2][] | null = null;
  const all = () => (whole ??= [...segs, ...segsOf(d.polys)]);
  const boxes = ag.texts.map((t) => textBox(t));
  type Box = [number, number, number, number];
  const hits = (b: Box, o: readonly (readonly number[])[]) => o.some((q) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3]);
  return d.texts.map((t) => {
    if (isMark(t)) {
      const at = (dx: number, dy: number): Box => {
        const b = textBox({ ...t, x: t.x + dx, y: t.y + dy });
        return [b[0] - 0.6, b[1] - 0.2, b[2] + 0.6, b[3] + 0.2];
      };
      if (!boxHitsSegs(at(0, 0), segs) && !hits(at(0, 0), boxes)) return t;
      const others = [...boxes, ...d.texts.filter((q) => q !== t).map((q) => textBox(q))];
      for (let r = 2.5; r <= 12.5; r += 2.5)
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
          const b = at(dx * r, dy * r);
          if (d.frameRect && (b[0] < d.frameRect.x || b[1] < d.frameRect.y || b[2] > d.frameRect.x + d.frameRect.w || b[3] > d.frameRect.y + d.frameRect.h)) continue;
          if (!boxHitsSegs(b, all()) && !hits(b, others)) return { ...t, x: t.x + dx * r, y: t.y + dy * r };
        }
      return t;
    }
    if (!isTitle(t)) return t;
    const at = (dy: number, dx = 0): Box => {
      const b = textBox({ ...t, x: t.x + dx, y: t.y - dy });
      return [b[0] - 1, b[1] - 0.2, b[2] + 1, b[3] + 0.2];
    };
    // KT28-10: ani na ose, která vede mezi pohledy (společná osa dílu nad řezem) – té se nadpis vyhne jen do strany
    const axes = segsOf([...d.polys, ...ag.polys].filter((p) => p.layer === "center"));
    const onAxis = boxHitsSegs(at(0), axes);
    if (!onAxis && !boxHitsSegs(at(0), segs) && !hits(at(0), boxes)) return t;
    const others = [...boxes, ...d.texts.filter((q) => q !== t).map((q) => textBox(q))];
    if (onAxis) {
      const w = at(0)[2] - at(0)[0];
      for (const dy of [0, 4, 8, 12, 16]) for (const dx of [w / 2 + 1, -w / 2 - 1, w / 2 + 6, -w / 2 - 6]) if (!boxHitsSegs(at(dy, dx), all()) && !hits(at(dy, dx), others)) return { ...t, x: t.x + dx, y: t.y - dy };
    }
    for (let dy = 2; dy <= 36; dy += 2) {
      const b = at(dy);
      if (d.frameRect && b[1] < d.frameRect.y + 2) break;
      if (!boxHitsSegs(b, all()) && !hits(b, others)) return { ...t, y: t.y - dy };
    }
    return t;
  });
}

/** vlna 26 (B7): písmeno detailu, kterým vede čára kóty, na další volné místo u kružnice (kóty zná až hotový list) */
function freeTags(d: DrawingResult, ag: { polys: Poly[]; texts: DText[] }): Pick<DrawingResult, "polys" | "texts"> {
  let { polys } = d;
  let texts = freeLetters(freeTitles(d, ag), d, ag, new Set((d.details ?? []).map((x) => x.label)));
  if (!d.details?.some((x) => x.tag)) return { polys, texts };
  const segs = ag.polys.filter((p) => !p.img).flatMap((p) => p.pts.slice(1).map((q, i): [Vec2, Vec2] => [p.pts[i], q]));
  const boxes = ag.texts.map((t) => textBox(t));
  for (const x of d.details) {
    const g = x.tag;
    const i = g ? texts.findIndex((t) => t.bold && t.s === x.label && t.x === g.at[0] && t.y === g.at[1]) : -1;
    if (!g || i < 0) continue;
    const bad = (q: Vec2) => {
      const b = textBox({ ...texts[i], x: q[0], y: q[1] });
      const w: [number, number, number, number] = [b[0] - 1, b[1] - 0.2, b[2] + 1, b[3] + 0.2];
      return boxHitsSegs(w, segs) || boxes.some((o) => o[0] < w[2] && w[0] < o[2] && o[1] < w[3] && w[1] < o[3]);
    };
    if (!bad(g.at)) continue;
    const q = g.alts.find((a) => !bad(a));
    if (!q) continue;
    texts = texts.map((t, k) => (k === i ? { ...t, x: q[0], y: q[1] } : t));
    const l = tagLeader(q, g.c, g.r, x.label);
    polys = [...polys.filter((p) => p.u !== `tag:${x.label}`), ...(l ? [l] : [])];
  }
  return { polys, texts };
}

/** Vykreslí detailní pohled: kroužek s písmenem v rodičovském pohledu + zvětšená oříznutá kopie na listu. */
function detailView(d: DetailView, p: Placed, SW: number, SH: number, TBH: number, polys: Poly[], texts: DText[], out: NonNullable<DrawingResult["details"]>, busy: readonly Rect[] = [], titled = false): boolean {
  const cs = toSheet(p, [d.cx, d.cy]);
  const rs = d.r * p.s;
  const [hx, hy] = d.win ?? [d.r, d.r];
  const box4 = ([x, y]: Vec2, a: number, b: number): Vec2[] => [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b], [x - a, y - b]];
  polys.push({ layer: "thin", pts: d.win ? box4(cs, hx * p.s, hy * p.s) : circlePts(cs, rs, 48) });
  // písmeno vpravo nahoře VNĚ kroužku: nejbližší roh rámečku textu (vlevo dole) leží ≥ 0,6 mm za kružnicí – dřív ležel uvnitř
  // a písmeno křížilo vlastní kroužek (kontrola překryvů listu, vlna 22 bod 17 – fáze 2)
  const k = (rs + 0.6) * Math.SQRT1_2 + 1;
  let tag: Vec2 = d.win ? [cs[0] + hx * p.s + 1, cs[1] - hy * p.s - 1] : [cs[0] + k, cs[1] - k];
  let alts: Vec2[] = [];
  const alone = titled || !!d.after;
  if (!alone) {
    // vlna 27 (VM27-04): písmeno detailu mimo popis řezu a jiné texty – jinak další roh kroužku nebo okna
    const [ox, oy] = d.win ? [hx * p.s + 1, hy * p.s + 1] : [k, k];
    const at4: Vec2[] = [tag, [cs[0] + ox, cs[1] + oy + 3.6], [cs[0] - ox - 3.4, cs[1] - oy], [cs[0] - ox - 3.4, cs[1] + oy + 3.6]];
    const taken = texts.map(textBox);
    const clear = (q: Vec2) => !taken.some((b) => q[0] - 1.5 < b[2] && q[0] + 5 > b[0] && q[1] - 5 < b[3] && q[1] + 2 > b[1]);
    // a pokud to jde, ani na čáře pohledu (roh obrysu, hrana díry) – nejdřív rohy, pak vedle stran
    const segs = p.polys.filter((l) => l.layer !== "hatch").flatMap((l) => l.pts.slice(1).map((q, i): [Vec2, Vec2] => [toSheet(p, l.pts[i]), toSheet(p, q)]));
    const sides: Vec2[] = [[cs[0] + ox, cs[1] + 1.8], [cs[0] - ox - 3.4, cs[1] + 1.8], [cs[0] - 1.7, cs[1] - oy], [cs[0] - 1.7, cs[1] + oy + 3.6]];
    tag = [...at4, ...sides].find((q) => clear(q) && !boxHitsSegs([q[0] - 0.4, q[1] - 4, q[0] + 3.8, q[1] + 0.4], segs)) ?? at4.find(clear) ?? tag;
  }
  if (alone) {
    // vlna 26 (B7): písmeno mimo obrys dílu – nejbližší místo u kružnice, které nekříží čáry pohledu
    const segs = p.polys.filter((l) => l.layer !== "hatch").flatMap((l) => l.pts.slice(1).map((q, i): [Vec2, Vec2] => [toSheet(p, l.pts[i]), toSheet(p, q)]));
    const inside = (q: Vec2) => [[0, 1], [0, -1], [1, 0], [-1, 0]].every(([x, y]) => segs.some(([a, b]) => { const e: Vec2 = [q[0] + 1e3 * x, q[1] + 1e3 * y]; const s = (u: Vec2, v: Vec2, w: Vec2) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); return s(q, e, a) * s(q, e, b) < 0 && s(a, b, q) * s(a, b, e) < 0; }));
    const up = cs[1] <= p.py + (p.h * p.s) / 2 ? -1 : 1;
    const box = (q: Vec2): [number, number, number, number] => [q[0] - 0.6, q[1] - 4.4, q[0] + 4, q[1] + (d.after ? 1.4 : 0.6)];
    const cands: Vec2[] = [];
    for (const g of [0, 2, 4, 7, 10, 14]) for (const [x, y] of [[1, up], [-1, up], [0.3, 1.3 * up], [1, -up], [-1, -up]]) cands.push([cs[0] + x * (k + g) - (x < 0 ? 3.4 : 0), cs[1] + y * (k + g) + (y > 0 ? 3.6 : 0)]);
    const taken = d.after || d.times ? texts.map(textBox) : [];
    const free = cands.filter((q) => !taken.some((b) => q[0] - 0.6 < b[2] && q[0] + 4 > b[0] && q[1] - 4.4 < b[3] && q[1] + 0.6 > b[1]) && !boxHitsSegs(box(q), segs));
    alts = free.filter((q) => !inside([q[0] + 1.7, q[1] - 1.8]));
    // detail uprostřed dílu: ven z obrysu písmeno nedosáhne – aspoň mimo čáry
    if ((d.after || d.times) && !alts.length) alts = free;
    tag = alts[0] ?? tag;
    const l = tagLeader(tag, cs, rs, d.label);
    if (l) polys.push(l);
  }
  texts.push({ x: tag[0], y: tag[1], s: d.label, size: 5, bold: true, layer: "text" });
  const clipped: { layer: Layer; pts: Vec2[]; arc?: PolyArc }[] = [];
  for (const pl of p.polys)
    for (const part of d.win ? clipPolyRect(pl.pts, [d.cx - hx, d.cy - hy, d.cx + hx, d.cy + hy]) : clipPolylineToCircle(pl.pts, [d.cx, d.cy], d.r)) {
      // oříznutý oblouk zůstává obloukem (K5): úsek podle krajních bodů části
      const a = pl.arc && !p.brk ? subArc(pl.arc, part) : undefined;
      clipped.push({ layer: pl.layer, pts: part, ...(a ? { arc: a } : {}) });
    }
  if (!clipped.length) return false;
  const [sw, sh] = [2 * hx * d.scale, 2 * hy * d.scale];
  const at0: Vec2 = [Math.min(SW - M - sw - 4, p.px + p.w * p.s + 20), Math.max(M + 12, Math.min(SH - M - TBH - sh - 10, p.py))];
  // rámeček detailu i s popisem „A (2:1)“ nad ním (vd1): výchozí místo, jinak nejbližší volné v rámu (mřížka 2 mm)
  const boxAt = (q: Vec2): Rect => ({ x: q[0] - 1, y: q[1] - 8, w: sw + 2, h: sh + 9 });
  const free = (q: Vec2) => !busy.some((b) => overlaps(boxAt(q), b));
  let at: Vec2 = d.at ?? at0;
  if (!d.at && !free(at0)) {
    const cands: Vec2[] = [];
    for (let x = M_LEFT + 3; x <= SW - M - sw - 3; x += 2) for (let y = M + 10; y <= SH - M - sh - 3; y += 2) cands.push([x, y]);
    cands.sort((a, b) => Math.hypot(a[0] - at0[0], a[1] - at0[1]) - Math.hypot(b[0] - at0[0], b[1] - at0[1]));
    at = cands.find(free) ?? at0;
  }
  const map = (q: Vec2): Vec2 => [at[0] + (q[0] - (d.cx - hx)) * d.scale, at[1] + (q[1] - (d.cy - hy)) * d.scale];
  for (const c of clipped) polys.push({ layer: c.layer, pts: c.pts.map(map), ...(c.arc ? { arc: mapArc(c.arc, map, d.scale) } : {}) });
  const center: Vec2 = [at[0] + sw / 2, at[1] + sh / 2];
  if (!p.brk?.length) {
    const lines: Poly[] = [];
    for (const h of HATCHED.get(p) ?? []) hatchView(like(p, { ...p, s: d.scale, x0: d.cx - hx, y0: d.cy - hy, px: at[0], py: at[1] }), h.faces, lines, h.patOf, h.spacing);
    for (const l of lines) for (const pts of d.win ? clipPolyRect(l.pts, [at[0], at[1], at[0] + sw, at[1] + sh]) : clipPolylineToCircle(l.pts, center, sw / 2)) polys.push({ ...l, pts });
  }
  polys.push({ layer: "thin", pts: d.win ? box4(center, sw / 2, sh / 2) : circlePts(center, sw / 2, 64) });
  texts.push({ x: center[0], y: at[1] - 3, s: `${titled ? `${tr("DETAIL")} ` : ""}${d.label} (${scaleLabel(d.scale)})${d.times ? ` ${d.times}×` : ""}`, size: titled ? 5 : 4.5, bold: true, anchor: "middle", layer: "text" });
  out.push({ id: d.id, label: d.label, x: at[0], y: at[1], w: sw, h: sh, scale: d.scale, ...(d.show ? { show: true as const } : {}), src: { view: d.view, cx: d.cx, cy: d.cy, r: d.r, ...(d.win ? { win: d.win } : {}) }, ...(alts.length > 1 ? { tag: { at: tag, alts, c: cs, r: rs } } : {}) });
  return true;
}

// ---------------------------------------------------------------- pozice (balónky)

/**
 * List jen s kusovníkem (vlna 22, bod 17 – `výkres kusovník list`): sloupec nad razítkem a další sloupce zprava doleva přes
 * celou výšku rámu; formát auto = nejmenší, na který se celý kusovník vejde. Co se nevejde ani na A0 → ⚠ drawing.bom-overflow.
 */
function bomOnlySheet(meta: DrawingMeta, opts: DrawingOptions): DrawingResult {
  const TBS = titleBlockSize(meta);
  const rows = meta.bom?.length ? bomRowsOf(meta.bom) : [];
  const dims = (n: SheetName): [number, number] => (opts.orientation === "portrait" ? [SHEETS[n][1], SHEETS[n][0]] : SHEETS[n]);
  const plan = (n: SheetName) => {
    const [W, H] = dims(n);
    const r0 = Math.max(0, Math.floor((H - 2 * M - TBS.h - 4) / BOM_ROW) - 1);
    const rl = Math.max(0, Math.floor((H - 2 * M) / BOM_ROW) - 1);
    const maxLeft = Math.max(0, Math.floor((W - M_LEFT - M - TBS.w) / BOM_W));
    return { W, H, ...bomColumns(rows, r0, rl, maxLeft) };
  };
  const sheet: SheetName = opts.sheet !== "auto" ? opts.sheet : (SHEET_ORDER.find((n) => !plan(n).hidden) ?? "A0");
  const p = plan(sheet);
  const polys: Poly[] = [];
  const texts: DText[] = [];
  const warnings: string[] = [];
  const issues: DrawingIssue[] = [];
  const marks = frame(p.W, p.H, polys);
  const tables: NonNullable<DrawingResult["tables"]> = [{ kind: "title", x: p.W - M - TBS.w, y: p.H - M - TBS.h, w: TBS.w, h: TBS.h }];
  p.cols.forEach((col, i) => {
    if (!col.length) return;
    const x = p.W - M - TBS.w - i * BOM_W;
    const yb = i === 0 ? p.H - M - TBS.h : p.H - M;
    partsList(x, yb, col, polys, texts, p.cols.flat());
    tables.push({ kind: "bom", x, y: yb - bomBlockH(col.length), w: BOM_W, h: bomBlockH(col.length) });
  });
  const tbInfo = drawTitleBlock({ W: p.W, H: p.H, margin: M, ctx: { sheet, scaleLabel: "—", projection: opts.projection }, meta, polys, texts, above: bomBlockH(p.cols[0]?.length ?? 0) });
  trimCentringMarks(marks, tables, p.W, p.H);
  if (!rows.length) warnings.push(tr("List kusovníku: sestava nemá kusovník."));
  if (p.hidden) {
    const t = tr("Kusovník ({0} řádků) se na list {1} nevejde ani ve sloupcích – {2} řádků chybí; zvolte větší formát nebo kusovník na samostatném listu (výkres kusovník list)", rows.length, sheet, p.hidden);
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.bom-overflow", kind: "bom-overflow", text: t, data: { rows: rows.length, hidden: p.hidden, sheet } });
  }
  return {
    sheet: { name: sheet, w: p.W, h: p.H },
    views: [],
    scale: "—",
    scaleValue: 1,
    polys,
    texts,
    svg: toSvg(p.W, p.H, polys, texts),
    dxf: toDxf(p.H, polys, texts, null),
    warnings,
    ...(issues.length ? { issues } : {}),
    tables,
    frameRect: { x: M_LEFT, y: M, w: p.W - M_LEFT - M, h: p.H - 2 * M },
    bomLayout: { mode: "only", cols: p.cols.filter((c) => c.length).length, rows: rows.length, hidden: p.hidden },
    titleBlock: tbInfo,
  };
}

/** List jen s kontrolní tabulkou technických podmínek (vlna 26, N19-19a – `výkres podmínky list`): sloupce Výsledek a Podpis k vyplnění. */
function techOnlySheet(meta: DrawingMeta, opts: DrawingOptions): DrawingResult {
  const TBS = titleBlockSize(meta);
  const rows = meta.tech ?? [];
  const dims = (n: SheetName): [number, number] => (opts.orientation === "portrait" ? [SHEETS[n][1], SHEETS[n][0]] : SHEETS[n]);
  // tabulka nejvýš 277 mm široká (čitelná i na velkém listu)
  const width = (n: SheetName) => Math.min(277, dims(n)[0] - M_LEFT - M - 6);
  const free = (n: SheetName) => dims(n)[1] - 2 * M - TBS.h - 6 - techTableHeight(rows, width(n), true);
  const sheet: SheetName = opts.sheet !== "auto" ? opts.sheet : (SHEET_ORDER.find((n) => free(n) >= 0) ?? "A0");
  const [W, H] = dims(sheet);
  const polys: Poly[] = [];
  const texts: DText[] = [];
  const warnings: string[] = [];
  const issues: DrawingIssue[] = [];
  const marks = frame(W, H, polys);
  const tables: NonNullable<DrawingResult["tables"]> = [{ kind: "title", x: W - M - TBS.w, y: H - M - TBS.h, w: TBS.w, h: TBS.h }];
  if (rows.length) {
    const w = width(sheet);
    const yb = drawTechTable(M_LEFT + 3, M + 3, w, rows, polys, texts, true);
    tables.push({ kind: "tech", x: M_LEFT + 3, y: M + 3, w, h: yb - M - 3 });
  } else warnings.push(tr("List technických podmínek: model žádné podmínky nemá (podmínka \"…\")."));
  const tbInfo = drawTitleBlock({ W, H, margin: M, ctx: { sheet, scaleLabel: "—", projection: opts.projection }, meta, polys, texts, above: 0 });
  trimCentringMarks(marks, tables, W, H);
  if (free(sheet) < 0) {
    const t = tr("Technické podmínky ({0}) se na list {1} nevejdou – zvolte větší formát.", rows.length, sheet);
    warnings.push(t);
    issues.push({ level: "warn", code: "drawing.warning", kind: "tech-table-overlap", text: t, data: { rows: rows.length, sheet } });
  }
  return {
    sheet: { name: sheet, w: W, h: H },
    views: [],
    scale: "—",
    scaleValue: 1,
    polys,
    texts,
    svg: toSvg(W, H, polys, texts),
    dxf: toDxf(H, polys, texts, null),
    warnings,
    ...(issues.length ? { issues } : {}),
    tables,
    frameRect: { x: M_LEFT, y: M, w: W - M_LEFT - M, h: H - 2 * M },
    techTable: { rows: rows.length, mode: "only" },
    titleBlock: tbInfo,
  };
}

/** pohledy, ke kterým lze přiřadit pozice (pořadí přednosti po hlavním pohledu) */
export const BALLOON_VIEWS = ["front", "top", "left", "right", "back", "bottom", "iso"] as const;

/**
 * Pozice (balónky) sestavy: rozmístění po obvodu pohledů (cad/drawing-balloons.ts – přiřazení pohledům, volná místa,
 * výměny proti křížení, zamčené a posunuté pozice) a kresba: kroužek s číslem, odkazová čára k první viditelné části
 * komponenty zakončená tečkou. Vrací souhrn (nevešlé, křížení, chybějící pohledy).
 */
/** pozice, jejichž všechny kusy leží v obalovém kvádru jednoho kusu jiné pozice (lopatky ve skříni, ložisko v tělese) */
export function enclosed(items: readonly Pick<BalloonItem, "pos" | "bbox" | "boxes">[]): number[] {
  const boxes = items.map((it) => (it.boxes?.length ? it.boxes : [it.bbox]));
  const holds = (a: BalloonItem["bbox"], b: BalloonItem["bbox"]) => [0, 1, 2].every((k) => a[0][k] <= b[0][k] - 0.01 && a[1][k] >= b[1][k] + 0.01);
  return items.filter((_, i) => boxes.some((l, j) => j !== i && l.some((a) => boxes[i].every((b) => holds(a, b))))).map((it) => it.pos);
}
function drawBalloons(items: BalloonItem[], ortho: Placed[], isoP: Placed | null, mainKey: string | null, opts: DrawingOptions, polys: Poly[], texts: DText[], out: NonNullable<DrawingResult["balloons"]>, blocked: Rect[], bounds: Rect, gen: { edit?: GenEdit; out: GenItem[] }, ownerOf: (p: Placed) => OwnerMap | null = () => null, cutViews = false): NonNullable<DrawingResult["balloonInfo"]> {
  const R = 4;
  const byKey = new Map<string, Placed>(ortho.filter((p) => (BALLOON_VIEWS as readonly string[]).includes(p.key)).map((p) => [p.key, p]));
  if (isoP) byKey.set("iso", isoP);
  const order: string[] = [...(mainKey && byKey.has(mainKey) ? [mainKey] : []), ...BALLOON_VIEWS.filter((k) => k !== mainKey && byKey.has(k))];
  // velká sestava: díly uvnitř jsou vidět jen v samostatném řezu – pozice smí i k němu (vlna 27)
  const cutP = ortho.find((p) => p.key === "section" && p.key !== mainKey);
  const secP = cutViews ? cutP : undefined;
  if (secP) {
    byKey.set(secP.key, secP);
    order.push(secP.key);
  }
  if (!order.length && ortho[0]) {
    byKey.set(ortho[0].key, ortho[0]);
    order.push(ortho[0].key);
  }
  const toView = (k: string): BView => {
    const p = byKey.get(k)!;
    const own = p.brk ? null : ownerOf(p);
    const seen = own && { at: (q: Vec2) => own.at([p.x0 + (q[0] - p.px) / p.s, p.y0 + (q[1] - p.py) / p.s]), spots: (i: number) => own.spots(i).map((x) => ({ p: toSheet(p, x.p), d: x.d * p.s })), area: (i: number) => own.area(i) * p.s * p.s };
    return { key: k, rect: { x: p.px, y: p.py, w: p.w * p.s, h: p.h * p.s }, project: (q: Vec3) => toSheet(p, proj(p.cam, q)), pad: opts.dimPads?.[k], ...(seen ? { seen } : {}) };
  };
  const views = order.map(toView);
  // LT28-19: díl, který pohledy neukážou a řez ano (pojistný kroužek v díře), dostane pozici u řezu – dřív list radil „přidejte
  // řez“, i když na něm řez s tím dílem byl
  const unseen = (v: BView, i: number) => !v.seen?.spots(i).length;
  if (!secP && cutP && views.length && views.every((v) => v.seen || v.key === "iso")) {
    const dark = items.map((_, i) => i).filter((i) => views.every((v) => unseen(v, i)));
    if (dark.length) {
      byKey.set(cutP.key, cutP);
      const v = toView(cutP.key);
      if (v.seen && dark.some((i) => !unseen(v, i))) views.push(v);
      else byKey.delete(cutP.key);
    }
  }
  // překážky: texty a kóty listu, ostatní pohledy (řez, pomocné, modely), razítko, tabulky
  const obstacles: Rect[] = [...blocked];
  for (const t of texts) {
    const [x0, y0, x1, y1] = textBox(t);
    obstacles.push({ x: x0 - 0.5, y: y0 - 0.5, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  // čáry kót (kótovací, pomocné, odkazy popisů) – překážky pro balónky a čáry, které odkaz pozice nemá křížit (kolo 6)
  const dimLines: [Vec2, Vec2][] = [];
  for (const pl of polys)
    if (pl.layer === "dim" && pl.pts.length > 1 && !pl.fill) {
      obstacles.push(rectOfPts(pl.pts, 0.5));
      for (let i = 0; i + 1 < pl.pts.length; i++) dimLines.push([pl.pts[i], pl.pts[i + 1]]);
    }
  for (const p of ortho) if (!byKey.has(p.key) || byKey.get(p.key) !== p) obstacles.push({ x: p.px - 1, y: p.py - 1, w: p.w * p.s + 2, h: p.h * p.s + 2 });
  if (items.length > 60) drawStep("balloons", 0, items.length);
  const lay = layoutBalloons({ items: items.map((it) => ({ pos: it.pos, name: it.name, boxes: it.boxes?.length ? it.boxes : [it.bbox], ...(it.group ? { group: it.group } : {}) })), views, ...(opts.sectionIn ? { nested: true } : {}), assign: opts.balloonViews, edit: gen.edit, obstacles, bounds, R, lines: dimLines, axes: polys.filter((q) => q.layer === "center" && q.pts.length === 2).map((q): [Vec2, Vec2] => [q.pts[0], q.pts[1]]) });
  for (const b of lay.placed) {
    const [np, nt] = [polys.length, texts.length];
    polys.push({ layer: "dim", pts: circlePts([b.x, b.y], R, 32) });
    texts.push({ x: b.x, y: b.y + 1.3, s: String(b.pos), size: 3.5, anchor: "middle", bold: true, layer: "dim" });
    // odkazová čára od okraje kroužku k bodu komponenty, zakončená tečkou
    const dx = b.a[0] - b.x;
    const dy = b.a[1] - b.y;
    const l = Math.hypot(dx, dy) || 1;
    polys.push({ layer: "dim", pts: [[b.x + (dx / l) * R, b.y + (dy / l) * R], b.a] });
    polys.push({ layer: "dim", fill: true, pts: circlePts(b.a, 0.7, 10) });
    out.push({ pos: b.pos, x: b.x, y: b.y, id: b.id, view: b.view, a: b.a, r: R, mode: b.mode, assigned: b.assigned, ...(b.lost ? { lost: true } : {}) });
    // tvar pro výběr: kroužek s číslem (bez odkazové čáry – okno kolem balónku ho vybere)
    gen.out.push({ id: b.id, kind: "balloon", polys: [polys[np].pts], rects: texts.slice(nt).map(textBox) });
    tagUnit(`pos:${b.pos}`, polys, np, texts, nt);
  }
  const inside = enclosed(items);
  return { lost: lay.lost, crossings: lay.crossings, missingView: lay.missingView, ...(inside.length ? { inside } : {}), ...(lay.through.length ? { through: lay.through } : {}), ...(lay.hidden.length ? { hidden: lay.hidden } : {}) };
}

/**
 * Kusovník výkresu jako CSV pro Excel – stejný zapisovač jako kusovník sestavy (bom-model.ts `bomCsvText`): středníky,
 * UTF-8 s BOM, CRLF, desetinný oddělovač podle jazyka, sloupce druhu / normy / rozměru / třídy / katalogu / výrobce.
 */
export function bomToCsv(bom: BomItem[]): string {
  return bomCsvText(bom);
}

// ---------------------------------------------------------------- SVG

const STYLE: Record<Layer, { w: number; dash?: string; color: string }> = {
  visible: { w: 0.5, color: "#111" },
  hidden: { w: 0.25, dash: "3 1.5", color: "#333" },
  center: { w: 0.18, dash: "12 3 1.5 3", color: "#333" },
  chain: { w: 0.7, dash: "12 3 1.5 3", color: "#111" },
  cut: { w: 0.18, dash: "12 3 1.5 3", color: "#111" },
  dim: { w: 0.18, color: "#111" },
  hatch: { w: 0.18, color: "#333" },
  frame: { w: 0.5, color: "#111" },
  thin: { w: 0.3, color: "#222" },
  title: { w: 0.25, color: "#111" },
};
export const LAYER_STYLE = STYLE;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function toSvg(W: number, H: number, polys: Poly[], texts: DText[]) {
  const f = (n: number) => (Math.round(n * 1000) / 1000).toString();
  const out: string[] = [];
  // velký list: sousední čáry stejného stylu v jedné cestě (čárkování začíná u každé znovu, kresba je táž)
  const join = polys.length >= BIG_SHEET;
  let [run, runStyle]: [string[], string] = [[], ""];
  const flush = () => {
    if (run.length) out.push(`<path fill="none"${runStyle} d="${run.join("")}"/>`);
    run = [];
  };
  const add = (style: string, d: string) => {
    if (style !== runStyle || run.length >= 2000) flush();
    runStyle = style;
    run.push(d);
  };
  for (const p of polys) {
    const st = STYLE[p.layer];
    if (join && !p.img && !p.fill && p.pts.length > 1) {
      const arc = polyArcOk(p);
      const d = arc ? svgArcPath(arc, f) : p.pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");
      add(` stroke="${st.color}" stroke-width="${p.width ?? st.w}"${st.dash && p.width == null ? ` stroke-dasharray="${st.dash}"` : ""}`, d);
      continue;
    }
    flush();
    if (p.img) {
      // logo SVG zůstává vektorem (vlna 22, bod 22j), jinak bitmapa PNG / JPEG
      out.push(`<image x="${f(p.img.x)}" y="${f(p.img.y)}" width="${f(p.img.w)}" height="${f(p.img.h)}" preserveAspectRatio="xMidYMid meet" href="${esc(p.img.svg ?? p.img.src)}"/>`);
      continue;
    }
    const pts = p.pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
    if (p.fill) out.push(`<polygon points="${pts}" fill="${p.color ?? st.color}" stroke="none"/>`);
    else {
      const dash = st.dash && p.width == null ? ` stroke-dasharray="${st.dash}"` : "";
      const arc = polyArcOk(p);
      // přesný oblouk / kružnice (K5 – A3): příkaz A cesty SVG, ne lomená čára
      if (arc) out.push(`<path fill="none" stroke="${st.color}" stroke-width="${p.width ?? st.w}"${dash} d="${svgArcPath(arc, f)}"/>`);
      else out.push(`<polyline fill="none" stroke="${st.color}" stroke-width="${p.width ?? st.w}"${dash} points="${pts}"/>`);
    }
  }
  flush();
  for (const t of texts) {
    const rot = t.rotate ? ` transform="rotate(${f(t.rotate)} ${f(t.x)} ${f(t.y)})"` : "";
    out.push(
      `<text x="${f(t.x)}" y="${f(t.y)}" font-size="${t.size}"${t.bold ? ' font-weight="700"' : ""} text-anchor="${t.anchor ?? "start"}"${rot} fill="${t.color ?? (t.brand ? "#E03930" : "#111")}"${t.font ? ` font-family="${TITLE_FONTS[t.font].css}"` : ""}>${esc(t.s)}</text>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Roboto, Arial, Helvetica, sans-serif" stroke-linecap="round" stroke-linejoin="round"><rect width="${W}" height="${H}" fill="#fff"/>${out.join("")}</svg>`;
}

// ---------------------------------------------------------------- DXF (R12, mm)

const DXF_LAYER: Record<Layer, string> = {
  visible: "OBRYS",
  thin: "OBRYS",
  hidden: "SKRYTE",
  center: "OSY",
  chain: "UPRAVY",
  // řezová čára (ISO 128 04.1 se zesílenými konci 04.2) má vlastní hladinu – v DXF se nesmí zaměnit s osou (R17, vlna 24 kolo 3)
  cut: "REZY",
  dim: "KOTY",
  hatch: "SRAFY",
  frame: "RAM",
  title: "RAM",
};

/** Ne-ASCII znaky jako \U+XXXX (AutoCAD, ZWCAD, LibreCAD, DraftSight). */
const dxfText = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);

/** DXF R12 (AC1009) – vrstvy, typy čar, textový styl; souřadnice v mm, počátek vlevo dole. */
export function toDxf(H: number, polys: Poly[], texts: DText[], /** styl kót listu; undefined = naposledy kreslený */ dl?: DimLook | null) {
  if (dl !== undefined) setDimLook(dl);
  const o: string[] = [];
  const add = (...kv: (string | number)[]) => {
    for (const v of kv) o.push(String(v));
  };
  const f = (n: number) => (Math.round(n * 1e4) / 1e4).toString();
  add(0, "SECTION", 2, "HEADER");
  add(9, "$ACADVER", 1, "AC1009");
  add(9, "$INSUNITS", 70, 4);
  add(9, "$MEASUREMENT", 70, 1);
  add(9, "$LTSCALE", 40, 1);
  add(9, "$DWGCODEPAGE", 3, "ANSI_1250");
  add(0, "ENDSEC");
  add(0, "SECTION", 2, "TABLES");
  // typy čar
  const ltypes: [string, string, number[]][] = [
    ["CONTINUOUS", "Solid line", []],
    ["HIDDEN", "Hidden __ __ __", [3, -1.5]],
    ["CENTER", "Center ____ _ ____ _", [12, -3, 1.5, -3]],
  ];
  add(0, "TABLE", 2, "LTYPE", 70, ltypes.length);
  for (const [name, desc, pat] of ltypes) {
    add(0, "LTYPE", 2, name, 70, 0, 3, desc, 72, 65, 73, pat.length, 40, f(pat.reduce((a, b) => a + Math.abs(b), 0)));
    for (const p of pat) add(49, f(p));
  }
  add(0, "ENDTAB");
  const layers: [string, number, string][] = [
    ["0", 7, "CONTINUOUS"],
    ["OBRYS", 7, "CONTINUOUS"],
    ...(polys.some((p) => p.tan) ? [["TECNE", 8, "CONTINUOUS"] as [string, number, string]] : []),
    ["SKRYTE", 8, "HIDDEN"],
    ["OSY", 5, "CENTER"],
    ["UPRAVY", 1, "CENTER"],
    ["REZY", 6, "CENTER"],
    ["KOTY", 3, "CONTINUOUS"],
    ["SRAFY", 9, "CONTINUOUS"],
    ["RAM", 7, "CONTINUOUS"],
    ["TEXT", 7, "CONTINUOUS"],
  ];
  add(0, "TABLE", 2, "LAYER", 70, layers.length);
  for (const [name, color, lt] of layers) add(0, "LAYER", 2, name, 70, 0, 62, color, 6, lt);
  add(0, "ENDTAB");
  const faces = [...new Set(texts.flatMap((t) => (t.font ? [t.font] : [])))];
  add(0, "TABLE", 2, "STYLE", 70, 1 + faces.length);
  add(0, "STYLE", 2, "ISO", 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 3.5, 3, "isocp.shx", 4, "");
  for (const k of faces) add(0, "STYLE", 2, TITLE_FONTS[k].style, 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 3.5, 3, TITLE_FONTS[k].regular, 4, "");
  add(0, "ENDTAB");
  // firemní styl kót: hodnoty i jako styl MCAD, ať kóta po přegenerování v CADu vypadá stejně (velikost písma = výška číslic)
  const look = dimLook();
  const styled = Object.keys(look).some((k) => k !== "name" && k !== "sep");
  if (styled) {
    add(0, "TABLE", 2, "DIMSTYLE", 70, 1, 0, "DIMSTYLE", 2, "MCAD", 70, 0, 3, "", 4, "", 5, look.arrow === "dot" ? "DOT" : "", 6, "", 7, "");
    add(40, 1, 41, f(dimArrowSize()), 42, f(look.gap ?? 1), 43, f(7), 44, f(look.over ?? 1.5), 45, 0, 46, 0, 47, 0, 48, 0, 140, f(dimTextSize() * 0.72), 141, f(2.5), 142, f(look.arrow === "slash" ? dimArrowSize() / 2 : 0), 143, 25.4, 144, 1, 145, 0, 146, 1, 147, f(0.9), 71, 0, 72, 0, 73, 0, 74, 0, 75, 0, 76, 0, 77, 1, 78, look.zeros ? 0 : 8, 170, 0, 171, 2, 172, 0, 173, 0, 174, 0, 0, "ENDTAB");
  }
  if (texts.some((t) => t.dd && Math.abs(t.dd.lfac - 1) > 1e-6)) {
    add(0, "TABLE", 2, "APPID", 70, 1, 0, "APPID", 2, "ACAD", 70, 0, 0, "ENDTAB");
  }
  add(0, "ENDSEC");
  // TXT-08 (kolo 4): kóta s definicí (popisek nese `dd`, jednotka listu `u`) = entita DIMENSION s anonymním blokem *Dn její
  // geometrie (čáry, šipky, text) – AutoCAD / ZWCAD / LibreCAD ji zobrazí jako kótu a po otevření ji jde upravit; ostatní
  // obsah listu (i kóty bez definice: úhlové, souřadnicové) zůstává přímo v ENTITIES
  const defs = new Map<string, Set<DxfDimDef>>();
  for (const t of texts) if (t.dd && t.u) defs.set(t.u, (defs.get(t.u) ?? new Set()).add(t.dd));
  const dims = [...defs].filter(([, d]) => d.size === 1).map(([u, d]) => ({ u, d: [...d][0] }));
  const inDim = new Set(dims.map((x) => x.u));
  const body = (polys: Poly[], texts: DText[]) => {
  for (const p of polys) {
    // tečné hrany mají v CADu vlastní hladinu – jde je tam tenkou čarou odlišit od obrysu i vypnout
    const layer = p.tan ? "TECNE" : DXF_LAYER[p.layer];
    if (p.img?.shade) continue; // vlna 27: stínování jen v SVG a PDF
    if (p.img) {
      // logo: obrys z plných plošek SOLID (pořadí rohů 1-2-4-3) v nejbližší barvě ACI; bez obrysu jen rámeček
      const rs = imageRects(p.img);
      const aci = nearestAci(p.img.trace?.color ?? "#000000");
      for (const q of rs) add(0, "SOLID", 8, layer, 62, aci, 10, f(q.x0), 20, f(H - q.y0), 30, 0, 11, f(q.x1), 21, f(H - q.y0), 31, 0, 12, f(q.x0), 22, f(H - q.y1), 32, 0, 13, f(q.x1), 23, f(H - q.y1), 33, 0);
      if (rs.length) continue;
    }
    if (p.fill && p.pts.length >= 3) {
      // čtyřúhelník (moduly QR) jako jeden SOLID se 4 rohy (pořadí 1-2-4-3), ne trojúhelník z prvních tří bodů –
      // jinak by QR v DXF/DWG nešel naskenovat (vlna 25 kolo 7, N1); trojúhelník (šipka) beze změny
      const q = p.pts.filter((v, n) => n === 0 || Math.hypot(v[0] - p.pts[0][0], v[1] - p.pts[0][1]) > 1e-9);
      const [a, b, c] = p.pts;
      const d = q.length === 4 ? q[3] : c;
      add(0, "SOLID", 8, layer, ...(p.color ? [62, nearestAci(p.color)] : []), 10, f(a[0]), 20, f(H - a[1]), 30, 0, 11, f(b[0]), 21, f(H - b[1]), 31, 0, 12, f(d[0]), 22, f(H - d[1]), 32, 0, 13, f(c[0]), 23, f(H - c[1]), 33, 0);
      continue;
    }
    if (p.pts.length < 2) continue;
    if (p.layer === "chain") {
      // tlustá čerchovaná 04.2 (oblastní úprava – vlna 23, R3): R12 nemá tloušťku čáry hladiny (370) – POLYLINE se šířkou
      // 0,7 mm (40/41) a typem CENTER, ať se v DXF neliší od tenké osy 04.1 jen barvou
      add(0, "POLYLINE", 8, layer, 6, "CENTER", 66, 1, 10, 0, 20, 0, 30, 0, 40, f(0.7), 41, f(0.7), 70, 128);
      for (const [x, y] of p.pts) add(0, "VERTEX", 8, layer, 10, f(x), 20, f(H - y), 30, 0, 40, f(0.7), 41, f(0.7));
      add(0, "SEQEND", 8, layer);
      continue;
    }
    if (p.layer === "cut" && p.width != null) {
      // zesílené konce řezové čáry (04.2) a šipky směru pohledu: R12 nemá tloušťku čáry (370) – POLYLINE se šířkou (40/41),
      // souvislá čára (R17: v DXF se tlustý konec neliší od tenké čerchované jen hladinou)
      add(0, "POLYLINE", 8, layer, 6, "CONTINUOUS", 66, 1, 10, 0, 20, 0, 30, 0, 40, f(p.width), 41, f(p.width), 70, 0);
      for (const [x, y] of p.pts) add(0, "VERTEX", 8, layer, 10, f(x), 20, f(H - y), 30, 0, 40, f(p.width), 41, f(p.width));
      add(0, "SEQEND", 8, layer);
      continue;
    }
    if (p.thick && p.width) {
      // rámeček vlastního razítka (vlna 28): R12 tloušťku čáry nezná, nese ji šířka křivky
      add(0, "POLYLINE", 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 40, f(p.width), 41, f(p.width), 70, 0);
      for (const [x, y] of p.pts) add(0, "VERTEX", 8, layer, 10, f(x), 20, f(H - y), 30, 0, 40, f(p.width), 41, f(p.width));
      add(0, "SEQEND", 8, layer);
      continue;
    }
    // přesný oblouk / kružnice (K5 – A3, E5): ARC / CIRCLE, ne lomená čára
    const arc = polyArcOk(p);
    if (arc) {
      const g = cadArcAngles(arc);
      const deg = (t: number) => f((t * 180) / Math.PI);
      if (g.full) add(0, "CIRCLE", 8, layer, 10, f(arc.c[0]), 20, f(H - arc.c[1]), 30, 0, 40, f(arc.r));
      else add(0, "ARC", 8, layer, 10, f(arc.c[0]), 20, f(H - arc.c[1]), 30, 0, 40, f(arc.r), 50, deg(g.start), 51, deg(g.end));
      continue;
    }
    if (p.pts.length === 2) {
      const [[x1, y1], [x2, y2]] = p.pts;
      add(0, "LINE", 8, layer, 10, f(x1), 20, f(H - y1), 30, 0, 11, f(x2), 21, f(H - y2), 31, 0);
      continue;
    }
    // POLYLINE se souvislým generováním typu čáry (70: 128)
    add(0, "POLYLINE", 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 70, 128);
    for (const [x, y] of p.pts) add(0, "VERTEX", 8, layer, 10, f(x), 20, f(H - y), 30, 0);
    add(0, "SEQEND", 8, layer);
  }
  for (const t of texts) {
    const al = t.anchor === "middle" ? 1 : t.anchor === "end" ? 2 : 0;
    const layer = t.layer === "dim" ? "KOTY" : "TEXT";
    add(0, "TEXT", 8, layer, ...(t.color ? [62, nearestAci(t.color)] : []), 10, f(t.x), 20, f(H - t.y), 30, 0, 40, f(t.size * 0.72), 1, dxfText(t.s), 50, f(-(t.rotate ?? 0)), 7, t.font ? TITLE_FONTS[t.font].style : "ISO");
    if (al) add(72, al, 11, f(t.x), 21, f(H - t.y), 31, 0);
  }
  };
  if (dims.length) {
    add(0, "SECTION", 2, "BLOCKS");
    dims.forEach(({ u }, i) => {
      add(0, "BLOCK", 8, "0", 2, `*D${i + 1}`, 70, 1, 10, 0, 20, 0, 30, 0, 3, `*D${i + 1}`);
      body(polys.filter((p) => p.u === u), texts.filter((t) => t.u === u));
      add(0, "ENDBLK", 8, "0");
    });
    add(0, "ENDSEC");
  }
  add(0, "SECTION", 2, "ENTITIES");
  body(dims.length ? polys.filter((p) => !p.u || !inDim.has(p.u)) : polys, dims.length ? texts.filter((t) => !t.u || !inDim.has(t.u)) : texts);
  const P = (q: Vec2, c: number) => add(c, f(q[0]), c + 10, f(H - q[1]), c + 20, 0);
  dims.forEach(({ d }, i) => {
    add(0, "DIMENSION", 8, "KOTY", 2, `*D${i + 1}`);
    P(d.kind === "rad" ? d.p1 : d.kind === "dia" ? d.p1 : d.line, 10);
    P(d.at, 11);
    add(70, { lin: 0, aligned: 1, dia: 3, rad: 4 }[d.kind], 1, dxfText(d.text), ...(styled ? [3, "MCAD"] : []));
    if (d.kind === "lin" || d.kind === "aligned") {
      P(d.p1, 13);
      P(d.p2, 14);
      if (d.kind === "lin") add(50, d.rot ?? 0);
    } else P(d.p2, 15);
    // DIMLFAC kóty převádí vzdálenost na listu na skutečnou délku i v detailu s jiným měřítkem.
    if (Math.abs(d.lfac - 1) > 1e-6) add(1001, "ACAD", 1000, "DSTYLE", 1002, "{", 1070, 144, 1040, d.lfac, 1002, "}");
  });
  add(0, "ENDSEC", 0, "EOF");
  return o.join("\n") + "\n";
}

// ---------------- tabulka uložení (ISO 286) ----------------

const FIT_ROW = 5.5;
const fitCols = (): [string, number][] => [
  [tr("Kóta"), 30],
  [tr("Pole"), 16],
  [tr("Horní úchylka"), 22],
  [tr("Dolní úchylka"), 22],
  [tr("Max."), 21],
  [tr("Min."), 21],
];

/** Tabulka uložení na prvním volném místě listu (zdola nahoru, zprava doleva – obvykle nad razítkem). */
function fitTable(d: DrawingResult, rows: ReturnType<typeof fitRows>, polys: Poly[], texts: DText[]): string | null {
  const W = d.sheet.w;
  const H = d.sheet.h;
  const FIT_COLS = fitCols(); // kolo 17 (S17-12): popisky v jazyce kreslení
  const tw = FIT_COLS.reduce((a, [, c]) => a + c, 0);
  const th = (rows.length + 2) * FIT_ROW;
  const occ = new Occupancy();
  for (const pl of polys) if (!pl.fill) occ.addPoly(pl.pts);
  for (const t of texts) occ.addText(t);
  const x0 = M_LEFT + 3;
  const y0 = M + 3;
  const x1 = W - M - 3 - tw;
  const y1 = H - M - 3 - th;
  let at: Vec2 | null = null;
  for (let y = y1; y >= y0 && !at; y -= 4) for (let x = x1; x >= x0; x -= 4) if (occ.free({ x: x - 1, y: y - 1, w: tw + 2, h: th + 2 })) {
    at = [x, y];
    break;
  }
  const warn = at ? null : tr("Tabulka uložení se na list nevejde – zvolte větší formát.");
  at ??= [x0, y0];
  const [x, y] = at;
  rect(polys, x, y, tw, th, "frame", 0.5);
  for (let i = 1; i < rows.length + 2; i++) polys.push({ layer: "title", width: i === 2 ? 0.5 : undefined, pts: [[x, y + i * FIT_ROW], [x + tw, y + i * FIT_ROW]] });
  texts.push({ x: x + tw / 2, y: y + FIT_ROW - 1.6, s: tr("Tabulka uložení (ISO 286)"), size: 2.8, anchor: "middle", bold: true, layer: "text" });
  let cx = x;
  const colX: number[] = [];
  for (const [, w] of FIT_COLS) {
    colX.push(cx);
    cx += w;
    if (cx < x + tw - 1e-6) polys.push({ layer: "title", pts: [[cx, y + FIT_ROW], [cx, y + th]] });
  }
  const cell = (i: number, rowBottom: number, s: string, bold = false) => {
    const max = Math.floor((FIT_COLS[i][1] - 2) / (2.5 * 0.55));
    texts.push({ x: colX[i] + FIT_COLS[i][1] / 2, y: rowBottom - 1.6, s: s.length > max ? s.slice(0, max - 1) + "…" : s, size: 2.5, bold, anchor: "middle", layer: "text" });
  };
  FIT_COLS.forEach(([l], i) => cell(i, y + 2 * FIT_ROW, l, true));
  rows.forEach((r, k) => {
    const rb = y + (k + 3) * FIT_ROW;
    cell(0, rb, r.label);
    cell(1, rb, r.code, true);
    cell(2, rb, r.upper);
    cell(3, rb, r.lower);
    cell(4, rb, r.max);
    cell(5, rb, r.min);
  });
  return warn;
}

// ---------------- uživatelské kóty a poznámky (asociativní) ----------------

import type { DrawingAnnotation, GdtSymbol } from "./types";
import type { DetailDimRef } from "./types"; // B07b (kolo 4)
import { dimArrowSize, dimEnd, dimLook, dimNumber, dimTextSize, lineWidth, setDimLook, withSep, type DimLook } from "./w27vykres/dim-look";
import { calloutGeometry, calloutLines, symbolsAsGeometry, textWidth } from "./drawing-symbols";
import { ordinateGeom } from "./drawing-ordinate";
import { bindAnchors, followAnchors } from "./drawing-anchors"; // R15b (vlna 24 kolo 6)
import { sheetDate } from "./w25drwm16/sheet-locale"; // kolo 16 (drwm, GUI16-04)
import { allElementOverlaps } from "./w25pravda18/overlap-all";
import { noteBug } from "./w28hlaseni/quiet"; // Q26-02: úchylka mimo vlastní vynášecí čáru

/** první řádek popisu s tolerancí (popisek do Tabulky uložení) */
const calloutFirst = (a: Extract<DrawingAnnotation, { type: "callout" }>) => calloutLines(a)[0] ?? "";

/** hodnota kóty: desetinná místa modelu až na tisíciny bez koncových nul (74,175 – ne 74,18; B7), úhel na setiny stupně */
export const fmtVal = (n: number, digits = 3) => (Math.round(n * 10 ** digits) / 10 ** digits || 0).toLocaleString(cadLocale(), { maximumFractionDigits: digits, useGrouping: false });

/** souřadnice pohledu → list; `view: "sheet"` = už v mm listu */
export function annToSheet(views: PlacedView[], view: string, q: Vec2): Vec2 {
  if (view === "sheet") return q;
  const v = views.find((x) => x.key === view);
  if (!v) return q;
  // přerušený pohled: souřadnice pohledu jsou skutečné (kóty drží skutečnou délku), na list se zkrátí
  const c = v.brk ? compressQ(q, v.brk) : q;
  return [v.px + (c[0] - v.x0) * v.s, v.py + (c[1] - v.y0) * v.s];
}
/** list → souřadnice pohledu */
export function sheetToAnn(v: PlacedView, q: Vec2): Vec2 {
  const c: Vec2 = [(q[0] - v.px) / v.s + v.x0, (q[1] - v.py) / v.s + v.y0];
  return v.brk ? decompressQ(c, v.brk) : c;
}
/** skutečný rozsah pohledu v souřadnicích pohledu (u přerušeného pohledu delší než zobrazený `w`, `h`) */
export function viewExtent(v: Pick<PlacedView, "x0" | "y0" | "w" | "h" | "brk">): { x0: number; x1: number; y0: number; y1: number } {
  if (!v.brk) return { x0: v.x0, x1: v.x0 + v.w, y0: v.y0, y1: v.y0 + v.h };
  return { x0: decompress1(v.x0, v.brk, 0), x1: decompress1(v.x0 + v.w, v.brk, 0), y0: decompress1(v.y0, v.brk, 1), y1: decompress1(v.y0 + v.h, v.brk, 1) };
}
/** který pohled obsahuje bod listu (s okrajem) */
export function viewAt(views: PlacedView[], q: Vec2, margin = 12): PlacedView | null {
  let best: PlacedView | null = null;
  let bd = Infinity;
  for (const v of views) {
    const w = v.w * v.s;
    const h = v.h * v.s;
    const dx = Math.max(v.px - q[0], 0, q[0] - (v.px + w));
    const dy = Math.max(v.py - q[1], 0, q[1] - (v.py + h));
    const d = Math.hypot(dx, dy);
    if (d <= margin && d < bd) {
      bd = d;
      best = v;
    }
  }
  return best;
}

export const GDT_LABEL: Record<GdtSymbol, string> = {
  straight: "Přímost",
  flat: "Rovinnost",
  circ: "Kruhovitost",
  cyl: "Válcovitost",
  prof: "Tvar plochy",
  par: "Rovnoběžnost",
  perp: "Kolmost",
  angle: "Sklon",
  pos: "Poloha",
  conc: "Soustřednost",
  sym: "Souměrnost",
  runout: "Házení",
  line: "Tvar čáry",
  truns: "Celkové házení",
};

function arrowAt(polys: Poly[], tip: Vec2, dir: Vec2, layer: Layer = "dim") {
  const l = 3;
  const w = 0.8;
  const d = Math.hypot(dir[0], dir[1]) || 1;
  const ux = dir[0] / d;
  const uy = dir[1] / d;
  polys.push({ layer, fill: true, pts: [tip, [tip[0] - ux * l - uy * w, tip[1] - uy * l + ux * w], [tip[0] - ux * l + uy * w, tip[1] - uy * l - ux * w], tip] });
}

function circlePts(c: Vec2, r: number, n = 24): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) out.push([c[0] + r * Math.cos((2 * Math.PI * i) / n), c[1] + r * Math.sin((2 * Math.PI * i) / n)]);
  return out;
}

/** značka geometrické tolerance ISO 1101 jako geometrie (čáry) – funguje v SVG/DXF/DWG/PDF bez speciálního písma */
function gdtGlyph(polys: Poly[], c: Vec2, sym: GdtSymbol) {
  const r = 2;
  const L = (pts: Vec2[]) => polys.push({ layer: "dim", pts });
  const [x, y] = c;
  switch (sym) {
    case "straight": L([[x - r, y], [x + r, y]]); break;
    case "flat": L([[x - r, y + r * 0.6], [x - r * 0.2, y - r * 0.6], [x + r, y - r * 0.6], [x + r * 0.2, y + r * 0.6], [x - r, y + r * 0.6]]); break;
    case "circ": L(circlePts(c, r * 0.9)); break;
    case "cyl": L(circlePts(c, r * 0.8)); L([[x - r * 1.3, y + r], [x - r * 0.8, y - r]]); L([[x + r * 0.8, y + r], [x + r * 1.3, y - r]]); break;
    case "prof": { const pts = circlePts([x, y + r * 0.3], r * 0.9).filter((p) => p[1] <= y + r * 0.35); L([[x - r * 0.9, y + r * 0.3], ...pts.sort((a, b) => a[0] - b[0]), [x + r * 0.9, y + r * 0.3], [x - r * 0.9, y + r * 0.3]]); break; }
    case "par": L([[x - r * 0.7, y + r], [x - r * 0.1, y - r]]); L([[x + r * 0.1, y + r], [x + r * 0.7, y - r]]); break;
    case "perp": L([[x - r, y + r * 0.8], [x + r, y + r * 0.8]]); L([[x, y + r * 0.8], [x, y - r]]); break;
    case "angle": L([[x - r, y + r * 0.8], [x + r, y + r * 0.8], [x - r * 0.6, y - r]]); break;
    case "pos": L(circlePts(c, r * 0.7)); L([[x - r * 1.2, y], [x + r * 1.2, y]]); L([[x, y - r * 1.2], [x, y + r * 1.2]]); break;
    case "conc": L(circlePts(c, r * 0.9)); L(circlePts(c, r * 0.45)); break;
    case "sym": L([[x - r, y - r * 0.7], [x + r, y - r * 0.7]]); L([[x - r * 0.6, y], [x + r * 0.6, y]]); L([[x - r, y + r * 0.7], [x + r, y + r * 0.7]]); break;
    case "line": L(circlePts([x, y + r * 0.5], r * 1.1).filter((p) => p[1] <= y + r * 0.5 + 1e-6).sort((a, b) => a[0] - b[0])); break;
    case "truns": for (const o of [-1, 1]) { L([[x - r * 0.9 + o, y + r], [x + r * 0.5 + o, y - r * 0.8]]); arrowAt(polys, [x + r * 0.6 + o, y - r], [1.6, -2]); } break;
    case "runout": L([[x - r * 0.9, y + r], [x + r * 0.7, y - r * 0.9]]); arrowAt(polys, [x + r * 0.9, y - r], [1, -1]); break;
  }
}

// ---------------- kóta podle vybrané geometrie (kružnice → Ø / R, hrana → délka, 2 hrany → úhel, 2 body → vzdálenost) ----------------

/** Co leží pod kurzorem při kótování (souřadnice pohledu): bod, hrana, nebo kružnice / oblouk. */
export type DimPick =
  | { kind: "point"; p: Vec2 }
  | { kind: "line"; a: Vec2; b: Vec2 }
  | { kind: "circle"; c: Vec2; r: number; /** celá kružnice nebo oblouk > 180° (výchozí kóta průměr); kratší oblouk se kótuje poloměrem */ full: boolean };
/** výběr pro kótu: pohled (`"sheet"` = mm listu) + entita v jeho souřadnicích */
export type DimSel = { view: string; pick: DimPick };
export type DimAnn = Extract<DrawingAnnotation, { type: "dim" }>;
type RadialDim = Extract<DimAnn, { kind: "diameter" | "radius" }>;
/** kóta průměru / poloměru (typová zábrana – zúžení podle `kind` se dvěma hodnotami TypeScript sám neudělá) */
export const isRadialDim = (a: DimAnn): a is RadialDim => a.kind === "diameter" || a.kind === "radius";
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** nová kóta bez identifikátoru */
export type NewDim = OmitEach<DimAnn, "id">;
export type DimModes = {
  /** druh délkové kóty (auto = podle směru) */
  linear: "auto" | "aligned" | "horizontal" | "vertical";
  /** kružnice / oblouk: auto = kružnice Ø, oblouk R */
  circle: "auto" | "diameter" | "radius";
  /** Shift při kliknutí: průměr ↔ poloměr */
  invert?: boolean;
};
/** stav kóty vůči geometrii pohledu: v pořádku · geometrie v pohledu nenalezena · pohled není na listu */
export type DimStatus = "ok" | "lost" | "noView";

type ArcEnt = Extract<ViewEnt, { t: "arc" }>;
const isFull = (e: ArcEnt) => Math.abs(e.da) >= TWO_PI - 1e-9;
/** poloha úhlu `phi` na oblouku od jeho začátku [rad] (0…2π) */
const arcPos = (e: ArcEnt, phi: number) => ((((e.da > 0 ? phi - e.a0 : e.a0 - phi) % TWO_PI) + TWO_PI) % TWO_PI);
const arcPoint = (e: ArcEnt, t: number): Vec2 => [e.c[0] + e.r * Math.cos(e.a0 + e.da * t), e.c[1] + e.r * Math.sin(e.a0 + e.da * t)];

/** Úhlové pokrytí kružnice (střed c, poloměr r) oblouky pohledu [rad] – viditelné i skryté části dohromady. */
export function arcCoverage(ents: ViewEnt[], c: Vec2, r: number): number {
  const tol = 1e-3 + 1e-4 * r;
  const iv: [number, number][] = [];
  for (const e of ents) {
    if (e.t !== "arc" || Math.abs(e.r - r) > tol || dist2(e.c, c) > tol) continue;
    if (isFull(e)) return TWO_PI;
    const s = ((((e.da > 0 ? e.a0 : e.a0 + e.da) % TWO_PI) + TWO_PI) % TWO_PI);
    const l = Math.abs(e.da);
    if (s + l > TWO_PI) iv.push([s, TWO_PI], [0, s + l - TWO_PI]);
    else iv.push([s, s + l]);
  }
  iv.sort((x, y) => x[0] - y[0]);
  let total = 0;
  let end = -1;
  for (const [s, t] of iv) {
    if (s > end) total += t - s;
    else if (t > end) total += t - end;
    end = Math.max(end, t);
  }
  return Math.min(TWO_PI, total);
}

/**
 * Entita pohledu pod kurzorem `q` (souřadnice pohledu), `tol` = dosah v jednotkách pohledu.
 * Body (konce hran a oblouků, středy kružnic) mají přednost v okolí konců; uprostřed hrany / na kružnici se vybere hrana / kružnice.
 * `want`: "point" = jen body (druhý bod kóty), "line" = jen hrany (druhá hrana úhlové kóty).
 */
export function pickViewEnt(ents: ViewEnt[], q: Vec2, tol: number, want: "any" | "point" | "line" = "any"): DimPick | null {
  const curveTol = 0.6 * tol;
  const best: { p: Vec2 | null; pd: number; c: DimPick | null; cd: number; hidden: boolean; len: number } = { p: null, pd: Infinity, c: null, cd: Infinity, hidden: false, len: 0 };
  const point = (p: Vec2) => {
    const d = dist2(p, q);
    if (d <= tol && d < best.pd) {
      best.pd = d;
      best.p = p;
    }
  };
  // při stejné vzdálenosti (hrany ležící na sobě) má přednost viditelná před skrytou a delší před kratší
  const better = (d: number, hidden: boolean, len: number) => d <= curveTol && (d < best.cd - 1e-9 || (Math.abs(d - best.cd) <= 1e-9 && (best.hidden === hidden ? len > best.len + 1e-9 : !hidden)));
  const curve = (c: DimPick, d: number, hidden: boolean, len: number) => {
    best.c = c;
    best.cd = d;
    best.hidden = hidden;
    best.len = len;
  };
  for (const e of ents) {
    if (e.t === "line") {
      if (want !== "line") {
        point(e.a);
        point(e.b);
      }
      if (want === "point") continue;
      const L = dist2(e.a, e.b);
      if (L < 1e-9) continue;
      const ux = (e.b[0] - e.a[0]) / L;
      const uy = (e.b[1] - e.a[1]) / L;
      const wx = q[0] - e.a[0];
      const wy = q[1] - e.a[1];
      const t = ux * wx + uy * wy;
      const zone = want === "line" ? -curveTol : Math.min(tol, L / 3); // konce hrany patří jejím koncovým bodům
      if (t < zone || t > L - zone) continue;
      const d = Math.abs(ux * wy - uy * wx);
      if (better(d, !!e.hidden, L)) curve({ kind: "line", a: e.a, b: e.b }, d, !!e.hidden, L);
    } else {
      const full = isFull(e);
      if (want !== "line") {
        point(e.c);
        if (!full) {
          point(arcPoint(e, 0));
          point(arcPoint(e, 1));
        }
      }
      if (want !== "any") continue;
      const d = Math.abs(dist2(q, e.c) - e.r);
      const len = e.r * Math.abs(e.da);
      if (!better(d, !!e.hidden, len)) continue;
      if (!full) {
        const pos = arcPos(e, angOf(e.c, q));
        const zone = Math.min(tol, (e.r * Math.abs(e.da)) / 3) / e.r;
        if (pos < zone || pos > Math.abs(e.da) - zone) continue;
      }
      curve({ kind: "circle", c: e.c, r: e.r, full: arcCoverage(ents, e.c, e.r) > Math.PI + 1e-6 }, d, !!e.hidden, len);
    }
  }
  if (best.p && (!best.c || best.pd * 0.6 <= best.cd)) return { kind: "point", p: best.p };
  return best.c;
}

/**
 * Geometrie úhlové kóty dvou přímek A–B a A2–B2 (souřadnice listu): průsečík X, ramena r1, r2 sektoru, do kterého míří
 * směr `angDeg` (od průsečíku k místu kóty), počáteční úhel t1, orientovaný rozsah `sweep` [rad] a úhel [°]. Null = rovnoběžné.
 */
export function angleGeom(A: Vec2, B: Vec2, A2: Vec2, B2: Vec2, angDeg: number) {
  const l1 = dist2(A, B);
  const l2 = dist2(A2, B2);
  if (l1 < 1e-9 || l2 < 1e-9) return null;
  const d1: Vec2 = [(B[0] - A[0]) / l1, (B[1] - A[1]) / l1];
  const d2: Vec2 = [(B2[0] - A2[0]) / l2, (B2[1] - A2[1]) / l2];
  const cr = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(cr) < 1e-6) return null;
  const t = ((A2[0] - A[0]) * d2[1] - (A2[1] - A[1]) * d2[0]) / cr;
  const X: Vec2 = [A[0] + d1[0] * t, A[1] + d1[1] * t];
  const rad = (angDeg * Math.PI) / 180;
  const p: Vec2 = [Math.cos(rad), Math.sin(rad)];
  // p = α·d1 + β·d2 → znaménka α, β určují ramena sektoru
  const al = (p[0] * d2[1] - p[1] * d2[0]) / cr;
  const be = (d1[0] * p[1] - d1[1] * p[0]) / cr;
  const r1: Vec2 = al >= 0 ? d1 : [-d1[0], -d1[1]];
  const r2: Vec2 = be >= 0 ? d2 : [-d2[0], -d2[1]];
  const t1 = Math.atan2(r1[1], r1[0]);
  const sweep = angDiff(t1, Math.atan2(r2[1], r2[0]));
  return { X, r1, r2, t1, sweep, angle: (Math.abs(sweep) * 180) / Math.PI };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Kóta podle vybrané geometrie a místa `at` (mm listu), kam ji uživatel položil:
 * kružnice / oblouk → průměr nebo poloměr · hrana → její délka · dvě hrany → úhel (rovnoběžné → vzdálenost) · dva body → délková kóta.
 * Null = výběr není úplný nebo ho nelze okótovat.
 */
export function dimFromPicks(d: Pick<DrawingResult, "views">, sel: DimSel[], at: Vec2, m: DimModes): NewDim | null {
  // R15b (vlna 24 kolo 6): bod na středu díry / válce se váže na prvek (po posunutí díry jde kóta s ní)
  const n = dimFromPicks0(d, sel, at, m);
  return n ? bindAnchors(d.views, n) : n;
}
function dimFromPicks0(d: Pick<DrawingResult, "views">, sel: DimSel[], at: Vec2, m: DimModes): NewDim | null {
  const [s1, s2] = sel;
  if (!s1) return null;
  const view = s1.view;
  const S = (q: Vec2) => annToSheet(d.views, view, q);
  const local = (q: Vec2): Vec2 => {
    const v = d.views.find((x) => x.key === view);
    return view === "sheet" || !v ? q : sheetToAnn(v, q);
  };
  const linear = (a: Vec2, b: Vec2, edge: boolean, geo = false): NewDim => {
    const A = S(a);
    const B = S(b);
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const l = Math.hypot(dx, dy);
    let kind: "aligned" | "horizontal" | "vertical";
    if (m.linear !== "auto") kind = m.linear;
    else if (edge) kind = Math.abs(dy) <= 1e-6 * l ? "horizontal" : Math.abs(dx) <= 1e-6 * l ? "vertical" : "aligned"; // délka hrany = skutečná délka
    else kind = Math.abs(dx) > 3 * Math.abs(dy) ? "horizontal" : Math.abs(dy) > 3 * Math.abs(dx) ? "vertical" : "aligned";
    if (l < 1e-6) kind = "horizontal";
    const offset = kind === "horizontal" ? at[1] - A[1] : kind === "vertical" ? at[0] - A[0] : -(dy / (l || 1)) * (at[0] - A[0]) + (dx / (l || 1)) * (at[1] - A[1]);
    return { view, type: "dim", a, b, kind, offset, ...(edge ? { edge: true } : {}), ...(geo ? { geo: true } : {}) };
  };
  const p1 = s1.pick;
  if (p1.kind === "point") {
    if (!s2 || s2.pick.kind !== "point") return null;
    // dva vrcholy pohledu (výběr myší) – po změně modelu se ověří, že tam pořád jsou (vlna 22, bod 20)
    return linear(p1.p, s2.view === view ? s2.pick.p : local(annToSheet(d.views, s2.view, s2.pick.p)), false, s2.view === view);
  }
  if (p1.kind === "circle") {
    const v = d.views.find((x) => x.key === view);
    if (!v) return null;
    const C = S(p1.c);
    let ux = at[0] - C[0];
    let uy = at[1] - C[1];
    const dd = Math.hypot(ux, uy);
    if (dd < 1e-6) {
      ux = 1;
      uy = -1;
    }
    const base = m.circle === "auto" ? (p1.full ? "diameter" : "radius") : m.circle;
    const kind = m.invert ? (base === "diameter" ? "radius" : "diameter") : base;
    return { view, type: "dim", kind, c: p1.c, r: p1.r, ang: round2((Math.atan2(uy, ux) * 180) / Math.PI), offset: round2(dd - p1.r * v.s) };
  }
  if (!s2 || s2.pick.kind !== "line" || s2.view !== view) return linear(p1.a, p1.b, true);
  const p2 = s2.pick;
  const A = S(p1.a);
  const B = S(p1.b);
  const A2 = S(p2.a);
  const B2 = S(p2.b);
  const g = angleGeom(A, B, A2, B2, 0);
  if (!g) {
    // rovnoběžné hrany → vzdálenost: bod první hrany nejblíž místu kóty a jeho pata na druhé hraně
    const l1 = dist2(A, B);
    const u: Vec2 = [(B[0] - A[0]) / l1, (B[1] - A[1]) / l1];
    const t = Math.max(0, Math.min(l1, (at[0] - A[0]) * u[0] + (at[1] - A[1]) * u[1]));
    const P: Vec2 = [A[0] + u[0] * t, A[1] + u[1] * t];
    const k = (P[0] - A2[0]) * u[0] + (P[1] - A2[1]) * u[1];
    const Q: Vec2 = [A2[0] + u[0] * k, A2[1] + u[1] * k];
    if (dist2(P, Q) < 1e-6) return null; // hrany na téže přímce
    return linear(local(P), local(Q), false);
  }
  const dd = dist2(g.X, at);
  const ang = dd < 1e-6 ? Math.atan2(g.r1[1] + g.r2[1], g.r1[0] + g.r2[0]) : Math.atan2(at[1] - g.X[1], at[0] - g.X[0]);
  return { view, type: "dim", kind: "angle", a: p1.a, b: p1.b, a2: p2.a, b2: p2.b, ang: round2((ang * 180) / Math.PI), offset: round2(Math.max(3, dd)) };
}

/** tolerance shody uložené kóty s geometrií pohledu [mm modelu] */
const REF_TOL = 0.01;
/** osy pohledu (válce, kužele v rovině pohledu) jako úsečky – ramena úhlových kót (M1-18) */
export const axisEnts = (v: Pick<PlacedView, "axes">): ViewEnt[] => (v.axes ?? []).map(([a, b]) => ({ t: "line", a, b }));

/** Hrana pohledu odpovídající uložené úsečce a–b: shodné konce, jinak jediná kolineární hrana, která se s ní překrývá (hrana se prodloužila / zkrátila). */
function resolveLine(ents: ViewEnt[], a: Vec2, b: Vec2): [Vec2, Vec2] | null {
  const L = dist2(a, b);
  if (L < 1e-9) return null;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const cands: [Vec2, Vec2][] = [];
  for (const e of ents) {
    if (e.t !== "line") continue;
    if ((dist2(e.a, a) <= REF_TOL && dist2(e.b, b) <= REF_TOL) || (dist2(e.a, b) <= REF_TOL && dist2(e.b, a) <= REF_TOL)) return [a, b];
    const off = (p: Vec2) => Math.abs(ux * (p[1] - a[1]) - uy * (p[0] - a[0]));
    if (off(e.a) > REF_TOL || off(e.b) > REF_TOL) continue;
    const t0 = ux * (e.a[0] - a[0]) + uy * (e.a[1] - a[1]);
    const t1 = ux * (e.b[0] - a[0]) + uy * (e.b[1] - a[1]);
    if (Math.min(Math.max(t0, t1), L) - Math.max(Math.min(t0, t1), 0) <= REF_TOL) continue; // bez překryvu
    const c: [Vec2, Vec2] = t0 <= t1 ? [e.a, e.b] : [e.b, e.a]; // zachovat smysl a → b
    if (!cands.some((x) => dist2(x[0], c[0]) <= REF_TOL && dist2(x[1], c[1]) <= REF_TOL)) cands.push(c);
  }
  return cands.length === 1 ? cands[0] : null;
}

/** Poloměr kružnice pohledu se středem `c`: uložený, jinak jediný jiný poloměr v tomtéž středu (díra změnila průměr). */
function resolveCircle(ents: ViewEnt[], c: Vec2, r: number): number | null {
  const radii: number[] = [];
  for (const e of ents) {
    if (e.t !== "arc" || dist2(e.c, c) > REF_TOL) continue;
    if (Math.abs(e.r - r) <= REF_TOL) return r;
    if (!radii.some((x) => Math.abs(x - e.r) <= REF_TOL)) radii.push(e.r);
  }
  return radii.length === 1 ? radii[0] : null;
}

/**
 * Dohledá geometrii, na kterou se kóta váže, v aktuálním pohledu. Kóty kružnic, hran a úhlů se drží své geometrie:
 * změní-li se jednoznačně (jiný průměr v tomtéž středu, delší / kratší hrana na téže přímce), kóta ji následuje;
 * když geometrie zmizí nebo ji nelze určit jednoznačně, vrátí stav „lost“ (kóta se kreslí podle uložených údajů a v seznamu je označená).
 * Kóta dvou bodů se váže jen na souřadnice pohledu (jako dosud). Chybí-li pohled na listu, stav je „noView“.
 */
export function resolveDim(views: PlacedView[], a0: DimAnn): { a: DimAnn; status: DimStatus } {
  if (a0.view === "sheet") return { a: a0, status: "ok" };
  const v = views.find((x) => x.key === a0.view);
  if (!v) return { a: a0, status: "noView" };
  if (!v.ents) return { a: a0, status: "ok" };
  // R15b (vlna 24 kolo 6): bod na středu díry / válce jde s prvkem (posunutá díra = nová hodnota, ne osiřelá kóta)
  const a = followAnchors(v, a0);
  if (isRadialDim(a)) {
    const r = resolveCircle(v.ents, a.c, a.r);
    return r == null ? { a: a0, status: "lost" } : { a: r === a.r ? a : { ...a, r }, status: "ok" };
  }
  if (a.kind === "angle") {
    // rameno na ose válce / kužele (osa šikmé díry – M1-18): osa pohledu, není-li to hrana
    const axes = axisEnts(v);
    const arms = (a as DimAnn & { arms?: string[] }).arms;
    let l1 = arms?.[0] === "h" ? null : (resolveLine(v.ents, a.a, a.b) ?? resolveLine(axes, a.a, a.b));
    let l2 = arms?.[1] === "h" ? null : (resolveLine(v.ents, a.a2, a.b2) ?? resolveLine(axes, a.a2, a.b2));
    // KT28-10: myšlené rameno (vodorovně / svisle z rohu) drží na rohu druhého ramene, i když se roh posunul
    const follow = (arm: [Vec2, Vec2], o0: [Vec2, Vec2], o1: [Vec2, Vec2] | null) => {
      const at = virtualArm(arm, o0, 0.02);
      const i = at ? o0.findIndex((p) => dist2(p, at[0]) <= 0.02) : -1;
      return at && o1 ? virtualArm([o1[i], [o1[i][0] + arm[1][0] - arm[0][0], o1[i][1] + arm[1][1] - arm[0][1]]], o1, 0.02) : null;
    };
    if (arms?.[0] === "h") l1 = follow([a.a, a.b], [a.a2, a.b2], l2);
    else if (arms?.[1] === "h") l2 = follow([a.a2, a.b2], [a.a, a.b], l1);
    return l1 && l2 ? { a: { ...a, a: l1[0], b: l1[1], a2: l2[0], b2: l2[1] }, status: "ok" } : { a: a0, status: "lost" };
  }
  if (a.edge) {
    const l = resolveLine(v.ents, a.a, a.b);
    return l ? { a: { ...a, a: l[0], b: l[1] }, status: "ok" } : { a: a0, status: "lost" };
  }
  return { a, status: "ok" };
}

/** Stav poznámek a kót vůči aktuálnímu výkresu (klíč = id): chybějící pohled, ztracená geometrie kóty. */
export function annotationStatus(d: Pick<DrawingResult, "views">, annotations: DrawingAnnotation[]): Record<string, DimStatus> {
  const out: Record<string, DimStatus> = {};
  for (const a of annotations) out[a.id] = a.type === "dim" ? resolveDim(d.views, a).status : a.type === "arclen" ? resolveArcLen(d.views, a).status : a.view === "sheet" || d.views.some((v) => v.key === a.view) ? "ok" : "noView";
  return out;
}

/** Popisek kóty (hodnota s předponou Ø / R, úhel se °, přípona) – `value` v mm modelu nebo stupních. */
/** hodnota kóty: nejvýš tři desetinná místa (dopočtená dvě – w28vykresy2/computed-size.ts), nebo pevný počet míst (vlna 27, VM27-06) */
export const dimValueText = (value: number, places: number | undefined, digits: number, angle = false): string => dimNumber(value, places, digits, angle);
export function dimLabel(a: Pick<DimAnn, "kind" | "prefix" | "suffix" | "text"> & { tolerance?: DimTol; places?: number }, value: number): string {
  const sym = a.kind === "diameter" ? "Ø" : a.kind === "radius" ? "R" : "";
  // R13: strukturovaná tolerance kóty (cad/dim-tol.ts) za hodnotou; úchylky pole ISO 286 doplní fitDev
  const tol = a.tolerance ? ` ${fmtDimTol(a.tolerance)}` : "";
  const base = withSep(`${a.prefix ?? ""}${sym}${dimValueText(value, a.places, a.kind === "angle" ? 2 : dimDigits(value, !!a.tolerance), a.kind === "angle")}${a.kind === "angle" ? "°" : ""}${a.suffix ?? ""}${tol}`);
  // text kóty: „<>“ = měřená hodnota (s předponou a příponou) + doplněk („<> TYP“) – vlna 24, kolo 4 (R13); dřív se tiskl doslova
  if (a.text != null) return a.text.split("<>").join(base);
  return base;
}

/**
 * Bod šipky rádiusové kóty na viditelném úseku oblouku (A9): kótuje-li kóta neúplný oblouk pohledu a zamýšlený bod `E`
 * (mm listu) na něm neleží, vrátí bod oblouku nejblíž `E` (o 10 % rozsahu od konce); jinak null.
 */
export function radialArcPoint(v: Pick<PlacedView, "ents">, a: Pick<RadialDim, "c" | "r">, toSheet: (q: Vec2) => Vec2, E: Vec2): Vec2 | null {
  const arc = v.ents?.find((e): e is Extract<ViewEnt, { t: "arc" }> => e.t === "arc" && Math.abs(e.r - a.r) < 1e-3 && Math.hypot(e.c[0] - a.c[0], e.c[1] - a.c[1]) < 1e-3 && Math.abs(e.da) < 2 * Math.PI - 1e-6);
  if (!arc) return null;
  const n = 40;
  const pts = Array.from({ length: n + 1 }, (_, i) => toSheet([arc.c[0] + arc.r * Math.cos(arc.a0 + (arc.da * i) / n), arc.c[1] + arc.r * Math.sin(arc.a0 + (arc.da * i) / n)]));
  let best = 0;
  for (let i = 1; i <= n; i++) if (Math.hypot(pts[i][0] - E[0], pts[i][1] - E[1]) < Math.hypot(pts[best][0] - E[0], pts[best][1] - E[1])) best = i;
  // šipka už na oblouku leží (vzdálenost od lomené čáry oblouku)
  const segD = (p: Vec2, q: Vec2) => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((E[0] - p[0]) * dx + (E[1] - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] + t * dx - E[0], p[1] + t * dy - E[1]);
  };
  for (let i = 0; i < n; i++) if (segD(pts[i], pts[i + 1]) < 0.2) return null;
  return pts[Math.max(4, Math.min(n - 4, best))];
}

/** Kóta průměru / poloměru: odkazová čára ve směru `ang` se šipkou na kružnici a vodorovnou policí s textem (uvnitř kružnice kótovací čára přes průměr / ze středu). */
function radialDim(polys: Poly[], texts: DText[], views: PlacedView[], a: RadialDim, dev = "") {
  const v = views.find((x) => x.key === a.view);
  if (!v) return;
  const C = annToSheet(views, a.view, a.c);
  const R = a.r * v.s;
  const rad = (a.ang * Math.PI) / 180;
  const u: Vec2 = [Math.cos(rad), Math.sin(rad)];
  let E: Vec2 = [C[0] + u[0] * R, C[1] + u[1] * R];
  const K: Vec2 = [C[0] + u[0] * (R + a.offset), C[1] + u[1] * (R + a.offset)];
  // krátký oblouk (A9): leží-li směr odkazu mimo viditelný úsek oblouku, šipka míří na nejbližší místo oblouku (kousek od
  // jeho konce) a odkazová čára se zalomí – dřív mířila na neviditelné pokračování kružnice
  const onArc = radialArcPoint(v, a, annToSheet.bind(null, views, a.view), E);
  if (onArc) E = onArc;
  const label = dimLabel(a, a.kind === "diameter" ? 2 * a.r : a.r);
  // úchylky uložení (menší písmo) za popiskem – police se prodlouží
  const dw = dev ? dev.length * DEV_SIZE * CHAR_W + 1 : 0;
  const tw = (label.length * 2.05 * dimTextSize()) / 3.5 + 2 + dw;
  const right = u[0] >= 0;
  const shelf: Vec2 = [K[0] + (right ? tw : -tw), K[1]];
  const unit = (p: Vec2, q: Vec2): Vec2 => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  };
  if (a.kind === "radius" && a.bend) {
    // zalomený poloměr (ISO 129-1): kótovací čára míří ze středu, ale zalomí se a skončí dřív – střed je mimo list
    const o = onArc ? unit(C, E) : u;
    polys.push({ layer: "dim", pts: a.offset >= 0 ? [...jogLine(E, o, R), K, shelf] : jogLine(E, o, R), ...lineWidth() });
    if (a.offset < 0) polys.push({ layer: "dim", pts: [K, shelf], ...lineWidth() });
    dimEnd(polys, E, o, false);
  } else if (a.offset >= 0) {
    polys.push({ layer: "dim", pts: [E, K, shelf], ...lineWidth() });
    dimEnd(polys, E, onArc ? unit(K, E) : [-u[0], -u[1]], false);
  } else {
    // text uvnitř: průměr = čára přes celou kružnici se dvěma šipkami, poloměr = čára ze středu
    const E2: Vec2 = [C[0] - u[0] * R, C[1] - u[1] * R];
    polys.push({ layer: "dim", pts: [a.kind === "diameter" ? E2 : C, E], ...lineWidth() }, { layer: "dim", pts: [K, shelf], ...lineWidth() });
    dimEnd(polys, E, onArc ? unit(C, E) : u, false);
    if (a.kind === "diameter") dimEnd(polys, E2, [-u[0], -u[1]], false);
  }
  // úchylky uložení (dev) přidá volající za tento popisek (annotationGeometry – s náhradními polohami)
  texts.push({ x: K[0] + (right ? 1 : -1) - (right ? 0 : dw), y: K[1] - 1, s: label, size: dimTextSize(), anchor: right ? "start" : "end", layer: "dim" });
  // DXF DIMENSION (TXT-08): průměr = protilehlý bod a bod kružnice, poloměr = střed a bod kružnice
  const far: Vec2 = [C[0] - (E[0] - C[0]), C[1] - (E[1] - C[1])];
  texts[texts.length - 1].dd = { kind: a.kind === "diameter" ? "dia" : "rad", p1: a.kind === "diameter" ? far : C, p2: E, line: K, at: K, text: label, lfac: 1 / v.s };
}

/** zalomená kótovací čára poloměru od nepravého středu k bodu oblouku E; `o` = směr od středu ven, R na listu */
function jogLine(E: Vec2, o: Vec2, R: number): Vec2[] {
  const L = Math.min(0.9 * R, Math.max(16, Math.min(45, 0.45 * R)));
  const at = (t: number, s: number): Vec2 => [E[0] - o[0] * t - o[1] * s, E[1] - o[1] * t + o[0] * s];
  const h = Math.min(4, L / 4);
  return [at(L, h), at(L * 0.55 + h * 0.6, h), at(L * 0.55, 0), E];
}

/** výška písma úchylek uložení za kótou */
const DEV_SIZE = 2.5;

/** Úhlová kóta: oblouk se středem v průsečíku hran, šipky tečně k oblouku, vynášecí čáry tam, kde oblouk leží mimo hranu. */
function angularDim(polys: Poly[], texts: DText[], views: PlacedView[], a: Extract<DimAnn, { kind: "angle" }>) {
  const S = (q: Vec2) => annToSheet(views, a.view, q);
  const lines: [Vec2, Vec2][] = [
    [S(a.a), S(a.b)],
    [S(a.a2), S(a.b2)],
  ];
  const g = angleGeom(lines[0][0], lines[0][1], lines[1][0], lines[1][1], a.ang);
  if (!g) return;
  const p0 = polys.length;
  const R = Math.max(1, a.offset);
  const X = g.X;
  const n = Math.max(2, Math.ceil(g.angle / 5));
  const pts: Vec2[] = [];
  for (let k = 0; k <= n; k++) {
    const t = g.t1 + (g.sweep * k) / n;
    pts.push([X[0] + R * Math.cos(t), X[1] + R * Math.sin(t)]);
  }
  polys.push({ layer: "dim", pts, ...lineWidth() });
  const [gap, over] = [dimLook().gap ?? 1, dimLook().over ?? 1.5];
  [g.r1, g.r2].forEach((r, i) => {
    const ts = lines[i].map((p) => (p[0] - X[0]) * r[0] + (p[1] - X[1]) * r[1]);
    const lo = Math.min(ts[0], ts[1]);
    const hi = Math.max(ts[0], ts[1]);
    const seg = (t0: number, t1: number) => {
      if (t1 - t0 > 0.1) polys.push({ layer: "dim", pts: [[X[0] + r[0] * t0, X[1] + r[1] * t0], [X[0] + r[0] * t1, X[1] + r[1] * t1]], ...lineWidth() });
    };
    if (R > hi + 1e-6) seg(hi + gap, R + over);
    else if (R < lo - 1e-6) seg(R - over, lo - gap);
  });
  const sg = Math.sign(g.sweep) || 1;
  const tan = (t: number): Vec2 => [-Math.sin(t) * sg, Math.cos(t) * sg]; // tečna ve smyslu oblouku
  const inside = R * Math.abs(g.sweep) > 2 * dimArrowSize() + 2;
  const t2 = g.t1 + g.sweep;
  const d1 = tan(g.t1);
  const d2 = tan(t2);
  dimEnd(polys, pts[0], inside ? [-d1[0], -d1[1]] : d1, true);
  dimEnd(polys, pts[n], inside ? d2 : [-d2[0], -d2[1]], true);
  const mid = g.t1 + g.sweep / 2;
  const mx = Math.cos(mid);
  const my = Math.sin(mid);
  // Q26-02: hodnota úhlu leží vně oblouku v ose úhlu; u malého úhlu / krátkého oblouku je text širší než rozevření ramen
  // a vynášecí čáry (ramena končí 1,5 mm za obloukem) ho přetnou – text se pak odsune po ose úhlu dál, až je čistý
  // (stejné kritérium jako kontrola listu „text kóty × vlastní vynášecí čára“). Čistý text zůstává, kde byl.
  const label = dimLabel(a, g.angle);
  const own = polys.slice(p0).filter((p) => !p.fill).map((p) => ({ ...p, u: "dim:_" }));
  const [jx, jy] = a.jog ? [-my * a.jog, mx * a.jog] : [0, 0]; // KT28-10: hodnota vedle úzkého úhlu
  const at = (k: number): DText => ({ x: X[0] + mx * (R + 2 + k) + jx, y: X[1] + my * (R + 2.6 + k) + 1.2 + jy, s: label, size: dimTextSize(), anchor: mx > 0.5 ? "start" : mx < -0.5 ? "end" : "middle", layer: "dim" });
  const clear = (t: DText) => !allElementOverlaps({ polys: own, texts: [{ ...t, u: "dim:_" }] }).some((h) => h.kind === "text-ext");
  const k = [0, 1, 2, 3, 4, 5, 6].find((q) => clear(at(q))) ?? 0;
  texts.push(at(k));
}

/** Geometrie poznámek a kót: čáry, texty, trojúhelníky revizí (`marks`, místo na listu) a kóty s polem tolerance (`fits`). */
export type AnnGeometry = {
  polys: Poly[];
  texts: DText[];
  marks: { rev: string; at: Vec2 }[];
  fits: { label: string; size: number; code: string }[];
  /** úchylky uložení: index textu v `texts` (výchozí poloha za popiskem) a náhradní polohy, když se překrývá s jiným textem */
  devs: { at: number; /** kolik textů má vložená poloha */ n: number; alts: DText[][] }[];
};

/**
 * Polohy úchylek uložení u popisku kóty (mm listu): za popiskem „(+0,025/0)“, za popiskem nad sebou (horní / dolní úchylka),
 * na druhé straně kótovací čáry / police, před popiskem. Výchozí je první; `withAnnotations` vybere první bez překryvu.
 */
const DEV_PAIR = /^\(?([^/·()]+)\/([^/·()]+)\)?$/;
/** šířka úchylek za popiskem s mezerou [mm listu] */
export const devWidth = (dev: string): number => {
  const m = DEV_PAIR.exec(dev);
  return dev ? 1 + (m ? Math.max(textWidth(m[1], 2.2), textWidth(m[2], 2.2)) : textWidth(dev, DEV_SIZE)) : 0;
};
function devAlts(label: DText, dev: string, movable = false): DText[][] {
  const rad = ((label.rotate ?? 0) * Math.PI) / 180;
  const u: Vec2 = [Math.cos(rad), Math.sin(rad)];
  const n: Vec2 = [Math.sin(rad), -Math.cos(rad)];
  const lw = textWidth(label.s, label.size); // skutečná šířka – odhad 0,6 nechával před úchylkami mezeru až 4 mm (N22-10)
  const [s0, s1] = label.anchor === "middle" ? [-lw / 2, lw / 2] : label.anchor === "end" ? [-lw, 0] : [0, lw];
  const at = (t: number, k: number): Vec2 => [label.x + u[0] * t + n[0] * k, label.y + u[1] * t + n[1] * k];
  const T = (p: Vec2, s: string, anchor: DText["anchor"], size = DEV_SIZE): DText => ({ x: p[0], y: p[1], s, size, anchor, rotate: label.rotate, layer: "dim" });
  // mezní úchylky nad sebou (ISO 129-1, vlna 26): horní nad dolní; do závorky v řádku jen, když se nad sebe nevejdou
  const m = DEV_PAIR.exec(dev);
  const pile = (s: number, a: "start" | "end") => [T(at(s, DEV_SIZE * 0.95), m![1], a, 2.2), T(at(s, -0.2), m![2], a, 2.2)];
  const out: DText[][] = [];
  if (m) out.push(pile(s1 + 1, "start"), pile(s0 - 1, "end"));
  // krátká kóta („Ø18“ s úchylkami mezi vynášecími čarami): popisek ustoupí o polovinu šířky úchylek a celek zůstane uprostřed
  if (m && movable) {
    const w = (1 + Math.max(m[1].length, m[2].length) * 2.2 * CHAR_W) / 2;
    const back = (t: DText): DText => ({ ...t, x: t.x - u[0] * w, y: t.y - u[1] * w });
    out.push([back(label), ...pile(s1 + 1, "start").map(back)]);
  }
  out.push([T(at(s1 + 1, 0), dev, "start")]);
  out.push([T(at((s0 + s1) / 2, -(1.2 + 1.2 + DEV_SIZE * 0.8)), dev, "middle")]);
  out.push([T(at(s0 - 1, 0), dev, "end")]);
  return out;
}

/** Trojúhelník revize s písmenem (ISO 7200 – změněný údaj) se středem `c`. */
function revTriangle(polys: Poly[], texts: DText[], c: Vec2, rev: string) {
  const a = 2.9;
  polys.push({ layer: "dim", pts: [[c[0], c[1] - a], [c[0] - a * 0.95, c[1] + a * 0.65], [c[0] + a * 0.95, c[1] + a * 0.65], [c[0], c[1] - a]] });
  texts.push({ x: c[0], y: c[1] + 1.35, s: rev, size: 2.4, anchor: "middle", bold: true, layer: "text" });
}

/** B07b: odkaz kóty na detail (body v souřadnicích pohledu, ze kterého je detail) – chybí = kóta s vazbou jen na list */
export const dimDetailRef = (a: DrawingAnnotation): DetailDimRef | undefined => (a.type === "dim" ? (a as { det?: DetailDimRef }).det : undefined);

/** B07b: bod pohledu, ze kterého je detail → bod listu v nynějším umístění a měřítku detailu (null = detail na listu není) */
export function detailToSheet(d: Partial<Pick<DrawingResult, "details">>, label: string, q: Vec2): Vec2 | null {
  const x = d.details?.find((t) => t.label === label);
  if (!x?.src || !x.scale) return null;
  return [x.x + x.w / 2 + (q[0] - x.src.cx) * x.scale, x.y + x.h / 2 + (q[1] - x.src.cy) * x.scale];
}

/**
 * B07b (kolo 4): kóty v detailu s odkazem `det` (souřadnice pohledu, ze kterého je detail) se na list převedou přes NYNĚJŠÍ
 * polohu a měřítko detailu – po změně měřítka detailu, jeho umístění nebo přeskládání listu kóta zůstane na geometrii detailu
 * (dřív zůstala na starém místě listu). Kóta bez odkazu a kóta detailu, který na listu není, zůstávají beze změny.
 */
export function bindDetailDims<T extends DrawingAnnotation>(d: Partial<Pick<DrawingResult, "details">>, anns: readonly T[]): T[] {
  if (!d.details?.length || !anns.some((a) => dimDetailRef(a))) return anns as T[];
  return anns.map((a) => {
    const r = dimDetailRef(a);
    if (!r) return a;
    const A = detailToSheet(d, r.label, r.p1);
    const B = detailToSheet(d, r.label, r.p2);
    if (!A || !B) return a;
    const [A2, B2] = r.q1 && r.q2 ? [detailToSheet(d, r.label, r.q1), detailToSheet(d, r.label, r.q2)] : [null, null];
    return { ...a, a: A, b: B, ...(A2 && B2 ? { a2: A2, b2: B2 } : {}) } as T;
  });
}

/**
 * B07b: délková kóta s vazbou na list, jejíž oba body leží v kruhu téhož detailu (kóta naklikaná v detailu v GUI) – odkaz na
 * detail v souřadnicích pohledu, ze kterého je detail; jinak beze změny.
 */
export function withDetailRef<T extends DrawingAnnotation>(d: Partial<Pick<DrawingResult, "details">>, a: T): T {
  if (a.type !== "dim" || a.view !== "sheet" || !("a" in a) || !("b" in a) || a.kind === "angle" || dimDetailRef(a)) return a;
  const pa = a.a as Vec2;
  const pb = a.b as Vec2;
  const x = d.details?.find((t) => t.src && t.scale && [pa, pb].every((q) => inDetail(t, q)));
  if (!x?.src || !x.scale) return a;
  const back = (q: Vec2): Vec2 => [x.src!.cx + (q[0] - x.x - x.w / 2) / x.scale!, x.src!.cy + (q[1] - x.y - x.h / 2) / x.scale!];
  return { ...a, det: { label: x.label, view: x.src.view, p1: back(pa), p2: back(pb) } };
}

/** Geometrie (čáry + texty v mm listu) pro uživatelské poznámky a kóty. */
export function annotationGeometry(d: Pick<DrawingResult, "views" | "scaleValue"> & Partial<Pick<DrawingResult, "fitShow" | "revHide" | "details" | "frameRect" | "dimLook">>, annotations: DrawingAnnotation[]): AnnGeometry {
  if (d.dimLook !== undefined) setDimLook(d.dimLook);
  annotations = bindDetailDims(d, annotations); // B07b: kóty v detailu podle nynější polohy a měřítka detailu
  const polys: Poly[] = [];
  const holeTags: { t: DText; segs: readonly [Vec2, Vec2][]; c: Vec2; r: number }[] = [];
  const texts: DText[] = [];
  const marks: AnnGeometry["marks"] = [];
  const fits: AnnGeometry["fits"] = [];
  const devs: AnnGeometry["devs"] = [];
  /** úchylky za popiskem (poslední vložený text) s náhradními polohami */
  const pushDev = (label: DText, dev: string, shelf = false) => {
    // popis s odkazem: úchylky vždy na polici za prvním řádkem (místo na ní mají, N22-10)
    const all = devAlts(label, dev, texts[texts.length - 1] === label);
    const alts = shelf ? all.slice(0, 1) : all;
    devs.push({ at: texts.length, n: alts[0].length, alts });
    texts.push(...alts[0]);
  };
  /** úchylky uložení ISO 286 za kótou s polem tolerance v příponě (H7, g6, H7/g6) */
  const fitDev = (a: DimAnn, value: number, label: string): string => {
    if (a.text != null || a.prefix === "(" || a.prefix === "M" || a.kind === "angle") return "";
    const code = a.tolerance ? (a.tolerance.kind === "fit" ? a.tolerance.code : null) : fitOfSuffix(a.suffix);
    if (!code) return "";
    fits.push({ label, size: value, code });
    return fitSuffix(value, code, a.tolShow ?? d.fitShow ?? "dev");
  };
  const S = (view: string, q: Vec2) => annToSheet(d.views, view, q);
  /** viditelné hrany a kružnice pohledu v mm listu (úsečky; oblouky po 15°) – volné místo pro značky skupin děr */
  const segCache = new Map<string, [Vec2, Vec2][]>();
  const viewSegs = (view: string): [Vec2, Vec2][] => {
    let l = segCache.get(view);
    if (l) return l;
    l = [];
    for (const e of d.views.find((v) => v.key === view)?.ents ?? []) {
      if (e.hidden) continue;
      if (e.t === "line") {
        l.push([S(view, e.a), S(view, e.b)]);
        continue;
      }
      const n = Math.max(4, Math.ceil(Math.abs(e.da) / (Math.PI / 12)));
      let p = S(view, [e.c[0] + e.r * Math.cos(e.a0), e.c[1] + e.r * Math.sin(e.a0)]);
      for (let i = 1; i <= n; i++) {
        const t = e.a0 + (e.da * i) / n;
        const q = S(view, [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)]);
        l.push([p, q]);
        p = q;
      }
    }
    segCache.set(view, l);
    return l;
  };
  const modelLen = (view: string, a: Vec2, b: Vec2, at: [Vec2, Vec2] = [a, b]) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    // souřadnice pohledu jsou v mm modelu; kóta listu uvnitř zvětšeného detailu se dělí měřítkem detailu (E1 – dřív
    // měřítkem listu: detail 2 : 1 dal dvojnásobek)
    return view === "sheet" ? len / (detailScaleAt(d, at[0], at[1]) ?? d.scaleValue) : len;
  };
  /** značka ze společné kresby (w27znacky/kresba.ts) na list */
  const stamp = (m: Marks, at: (x: number, y: number) => Vec2, rot?: number) => {
    for (const l of m.lines) polys.push({ layer: "dim", pts: l.pts.map(([x, y]) => at(x, y)), ...(l.fill ? { fill: true } : {}) });
    for (const t of m.texts) {
      const [x, y] = at(t.x, t.y);
      texts.push({ ...t, x, y, layer: "text", ...(rot ? { rotate: rot } : {}) });
    }
  };
  for (const a of annotations) {
    const t0 = texts.length;
    const p0 = polys.length;
    switch (a.type) {
      case "dim": {
        // kóta hrany / kružnice / úhlu se dohledá v geometrii aktuálního pohledu; kóta pohledu, který na listu není, se nekreslí
        const rs = resolveDim(d.views, a);
        if (rs.status === "noView") break;
        const dm = rs.a;
        if (isRadialDim(dm)) {
          const value = dm.kind === "diameter" ? 2 * dm.r : dm.r;
          const dev = fitDev(dm, value, dimLabel(dm, value));
          radialDim(polys, texts, d.views, dm, dev);
          if (dev) pushDev(texts[texts.length - 1], dev);
          break;
        }
        if (dm.kind === "angle") {
          angularDim(polys, texts, d.views, dm);
          break;
        }
        const A = S(dm.view, dm.a);
        const B = S(dm.view, dm.b);
        if (dm.ord && (dm.kind === "horizontal" || dm.kind === "vertical")) {
          // souřadnicová kóta: vynášecí čára z bodu do řady a hodnota od počátku na jejím konci (cad/drawing-ordinate.ts)
          const h = dm.kind === "horizontal";
          const value = Math.abs(modelLen(dm.view, h ? [dm.a[0], 0] : [0, dm.a[1]], h ? [dm.b[0], 0] : [0, dm.b[1]], [dm.a, dm.b]));
          const og = ordinateGeom(B, h ? "h" : "v", h ? A[1] + dm.offset : A[0] + dm.offset, dm.jog ?? 0, dimLabel(dm, value));
          for (const sg of og.segs) polys.push({ layer: "dim", pts: [sg[0], sg[1]], ...lineWidth() });
          texts.push(og.text);
          const dev = fitDev(dm, value, og.text.s);
          if (dev) pushDev(texts[texts.length - 1], dev);
          break;
        }
        let A2: Vec2;
        let B2: Vec2;
        let value: number;
        let u: Vec2;
        if (dm.kind === "horizontal") {
          const y = A[1] + dm.offset;
          A2 = [A[0], y];
          B2 = [B[0], y];
          value = Math.abs(modelLen(dm.view, [dm.a[0], 0], [dm.b[0], 0], [dm.a, dm.b]));
          u = [Math.sign(B[0] - A[0]) || 1, 0];
        } else if (dm.kind === "vertical") {
          const x = A[0] + dm.offset;
          A2 = [x, A[1]];
          B2 = [x, B[1]];
          value = Math.abs(modelLen(dm.view, [0, dm.a[1]], [0, dm.b[1]], [dm.a, dm.b]));
          u = [0, Math.sign(B[1] - A[1]) || 1];
        } else {
          const dx = B[0] - A[0];
          const dy = B[1] - A[1];
          const l = Math.hypot(dx, dy) || 1;
          u = [dx / l, dy / l];
          const n: Vec2 = [-u[1], u[0]];
          A2 = [A[0] + n[0] * dm.offset, A[1] + n[1] * dm.offset];
          B2 = [B[0] + n[0] * dm.offset, B[1] + n[1] * dm.offset];
          value = modelLen(dm.view, dm.a, dm.b);
        }
        // vynášecí čáry (s přesahem 1,5 mm) a kótovací čára
        const [gap, over] = [dimLook().gap ?? 1, dimLook().over ?? 1.5];
        const ext = (P: Vec2, P2: Vec2) => {
          const dx = P2[0] - P[0];
          const dy = P2[1] - P[1];
          const l = Math.hypot(dx, dy) || 1;
          polys.push({ layer: "dim", pts: [[P[0] + (dx / l) * gap, P[1] + (dy / l) * gap], [P2[0] + (dx / l) * over, P2[1] + (dy / l) * over]], ...lineWidth() });
        };
        ext(A, A2);
        const hd = dimDetailRef(a)?.half ? dimDetailRef(a)! : null;
        if (hd) {
          // průměr v detailu bez protější površky: jedna šipka a čára k ose jen pod hodnotou
          const full = dm.kind === "horizontal" ? Math.abs(hd.p2[0] - hd.p1[0]) : dm.kind === "vertical" ? Math.abs(hd.p2[1] - hd.p1[1]) : Math.hypot(hd.p2[0] - hd.p1[0], hd.p2[1] - hd.p1[1]);
          const label = dimLabel(dm, full);
          const w = textWidth(label, dimTextSize());
          const from = dimArrowSize() + 1.5;
          const end: Vec2 = [A2[0] + u[0] * (from + w + 2), A2[1] + u[1] * (from + w + 2)];
          polys.push({ layer: "dim", pts: [A2, end], ...lineWidth() });
          dimEnd(polys, A2, [-u[0], -u[1]], true);
          const vert = Math.abs(u[1]) > Math.abs(u[0]);
          const m = from + w / 2;
          texts.push({ x: A2[0] + u[0] * m - (vert ? 1.2 : 0), y: A2[1] + u[1] * m - (vert ? 0 : 1.2), s: label, size: dimTextSize(), anchor: "middle", rotate: vert ? -90 : undefined, layer: "dim" });
          const dev = fitDev(dm, full, label);
          if (dev) pushDev(texts[texts.length - 1], dev);
          break;
        }
        ext(B, B2);
        polys.push({ layer: "dim", pts: [A2, B2], ...lineWidth() });
        const span = Math.hypot(B2[0] - A2[0], B2[1] - A2[1]);
        const inside = span > 2 * dimArrowSize() + 2;
        dimEnd(polys, A2, inside ? [-u[0], -u[1]] : [u[0], u[1]], true);
        dimEnd(polys, B2, inside ? [u[0], u[1]] : [-u[0], -u[1]], true);
        const full = dimLabel(dm, value);
        // číselné mezní úchylky („+0,012/+0,004“) se píšou nad sebe za hodnotu
        const numDev = dm.text == null ? /^(.*\S)\s+((?:[+−-]\d+(?:[.,]\d+)?|0)\/(?:[+−-]\d+(?:[.,]\d+)?|0))$/.exec(full) : null;
        const label = numDev ? numDev[1] : full;
        let ang = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
        // ISO 129-1: čitelné zdola nebo zprava – svislá kóta se píše zdola nahoru (vlevo od kótovací čáry)
        if (ang >= 90 - 1e-6) ang -= 180;
        else if (ang < -90 - 1e-6) ang += 180;
        const rad = (ang * Math.PI) / 180;
        const nx = Math.sin(rad);
        const ny = -Math.cos(rad); // kolmo „nad“ čáru (SVG y dolů)
        let mid: Vec2 = [(A2[0] + B2[0]) / 2 + nx * 1.2, (A2[1] + B2[1]) / 2 + ny * 1.2];
        // VER6-PROLIS-TEXT (vlna 24, kolo 10): hodnota krátké kóty za šipkou na prodloužené kótovací čáře (ISO 129-1) –
        // `jog` = posun textu podél kótovací čáry od středu [mm listu, kladně ve směru a → b]; čára pokračuje pod textem
        const jog = typeof dm.jog === "number" && Math.abs(dm.jog) >= 0.05 ? dm.jog : 0;
        if (jog) {
          mid = [mid[0] + u[0] * jog, mid[1] + u[1] * jog];
          const half = (label.length * dimTextSize() * CHAR_W) / 2 + 0.5;
          const t = span / 2 + jog;
          const along = (q: number): Vec2 => [A2[0] + u[0] * q, A2[1] + u[1] * q];
          if (t + half > span) polys.push({ layer: "dim", pts: [B2, along(t + half)], ...lineWidth() });
          if (t - half < 0) polys.push({ layer: "dim", pts: [A2, along(t - half)], ...lineWidth() });
        }
        texts.push({ x: mid[0], y: mid[1], s: label, size: dimTextSize(), anchor: "middle", rotate: Math.abs(ang) < 0.01 ? undefined : ang, layer: "dim", dd: linDef(A, B, A2, B2, mid, label, value) });
        // úchylky (menší písmo) za popiskem ve směru textu
        const dev = numDev ? numDev[2] : fitDev(dm, value, label);
        if (dev) pushDev(texts[texts.length - 1], dev);
        break;
      }
      case "note": {
        const at = S(a.view, a.at);
        if (a.weld) {
          const tip = a.leader ? S(a.view, a.leader) : at;
          const g = weldSymbolGeometry(a.weld, at, tip, { flip: at[0] < tip[0] });
          polys.push(...g.polys);
          texts.push(...g.texts);
          break;
        }
        if (a.edge) {
          stamp(edgeMark(a.edge), (x, y) => [at[0] + x, at[1] + y]);
          if (a.leader) {
            const tip = S(a.view, a.leader);
            polys.push({ layer: "dim", pts: [tip, at] });
            arrowAt(polys, tip, [tip[0] - at[0], tip[1] - at[1]]);
          }
          break;
        }
        const w = Math.max(6, a.text.length * 3.5 * 0.58 + 2);
        if (a.leader) {
          const tip = S(a.view, a.leader);
          polys.push({ layer: "dim", pts: [tip, at, [at[0] + w, at[1]]] });
          arrowAt(polys, tip, [tip[0] - at[0], tip[1] - at[1]]);
        }
        texts.push({ x: at[0] + 1, y: at[1] - 1, s: a.text, size: 3.5, layer: "text" });
        break;
      }
      case "roughness": {
        const t = S(a.view, a.at); // hrot značky leží na povrchu
        // svislá plocha: značka otočená o 90° (čte se zprava)
        const R = (x: number, y: number): Vec2 => (a.rot === -90 ? [t[0] + y, t[1] - x] : [t[0] + x, t[1] + y]);
        stamp(roughMark(a), R, a.rot);
        if (a.leader) {
          // značka stojí na vodorovné polici odkazu, odkaz končí šipkou na ploše (ISO 1302)
          const tip = S(a.view, a.leader);
          const near: Vec2 = tip[0] <= t[0] ? [t[0] - 4, t[1]] : [t[0] + 8, t[1]];
          polys.push({ layer: "dim", pts: [[t[0] - 4, t[1]], [t[0] + 8, t[1]]] });
          polys.push({ layer: "dim", pts: [tip, near] });
          arrowAt(polys, tip, [tip[0] - near[0], tip[1] - near[1]]);
        }
        break;
      }
      case "gdt": {
        const at = S(a.view, a.at);
        const H = 7;
        const y = at[1];
        const fr = gdtFrame(a.value, a.datum, a.rows);
        for (const s of fr.syms) gdtGlyph(polys, [at[0] + H / 2, y + s.y], s.row ? a.rows![s.row - 1].symbol! : a.symbol);
        stamp(fr, (dx, dy) => [at[0] + dx, y + dy]);
        if (a.leader) {
          const tip = S(a.view, a.leader);
          const from = gdtLeaderFrom(at, tip, fr.w, gdtHeight(a.rows));
          polys.push({ layer: "dim", pts: [tip, from] });
          arrowAt(polys, tip, [tip[0] - from[0], tip[1] - from[1]]);
        }
        break;
      }
      case "arclen": {
        // délka oblouku (ISO 129-1) – drží se oblouku pohledu; bez pohledu na listu se nekreslí
        const rs = resolveArcLen(d.views, a);
        const v = d.views.find((x) => x.key === a.view);
        if (!v || rs.status === "noView") break;
        const g = arcLenGeom(rs.a, S(a.view, rs.a.c), rs.a.r * v.s);
        for (const pts of g.lines) polys.push({ layer: "dim", pts, ...lineWidth() });
        for (const e of g.ends) dimEnd(polys, e.p, e.dir, true);
        texts.push({ ...g.text, size: dimTextSize(), anchor: "middle", layer: "dim" });
        break;
      }
      case "cloud": {
        polys.push({ layer: "dim", width: 0.35, pts: cloudLine(S(a.view, a.a), S(a.view, a.b)) });
        break;
      }
      case "datum": {
        const at = S(a.view, a.at); // vrchol trojúhelníku na povrchu
        const [nx, ny] = a.dir ?? [0, -1];
        const L = Math.max(6, a.len ?? 10);
        const P = (n: number, t: number): Vec2 => [at[0] + nx * n - ny * t, at[1] + ny * n + nx * t];
        // rámeček písmene stojí vždy vodorovně a odkaz končí na jeho kraji
        const c: Vec2 = P(L + 3 / Math.max(Math.abs(nx), Math.abs(ny)), 0);
        polys.push({ layer: "dim", fill: true, pts: [at, P(3, -1.8), P(3, 1.8), at] });
        polys.push({ layer: "dim", pts: [P(3, 0), P(L, 0)] });
        polys.push({ layer: "dim", pts: [[c[0] - 3, c[1] - 3], [c[0] + 3, c[1] - 3], [c[0] + 3, c[1] + 3], [c[0] - 3, c[1] + 3], [c[0] - 3, c[1] - 3]] });
        texts.push({ x: c[0], y: c[1] + 1.3, s: a.label, size: 3.5, anchor: "middle", bold: true, layer: "text" });
        break;
      }
      case "text": {
        const at = S(a.view, a.at);
        texts.push({ x: at[0], y: at[1], s: a.text, size: a.size || 3.5, layer: "text" });
        break;
      }
      case "callout": {
        // popis díry s polem tolerance (Ø12H7 skrz): úchylky za prvním řádkem
        const code = fitOfSuffix(a.tol);
        const m = code ? /Ø(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "") : null;
        const fitSize = m ? Number(m[1].replace(",", ".")) : 0;
        // vlna 26 (A4): dvojice číselných úchylek stojí nad sebou za popisem (dřív „Ø6 +0,021/−0,012 skrz“ v řádku)
        const pair = !code && /^[+−-]?\d+(?:[.,]\d+)?\/[+−-]?\d+(?:[.,]\d+)?$/.test((a.tol ?? "").trim()) ? a.tol!.trim() : "";
        const dev = pair || (code && m ? fitSuffix(fitSize, code, a.tolShow ?? d.fitShow ?? "dev") : "");
        calloutGeometry(polys, texts, pair ? { ...a, tol: undefined } : a, (q) => S(a.view, q), devWidth(dev));
        // značka skupiny děr u každé díry (souřadnicové kóty – který popis patří ke které díře)
        if (a.tag && a.tags?.length) {
          const pv = d.views.find((v) => v.key === a.view);
          const segs = viewSegs(a.view);
          for (const g of a.tags) {
            const q = S(a.view, g.c);
            const rr = g.r * (pv?.s ?? 1) * Math.SQRT1_2 + 0.4;
            // značka šikmo vedle díry; vadí-li tam hrana pohledu (sousední díra, obrys), zkusí se další tři rohy (vlna 22, bod 17 –
            // vygenerovaný popis nemá ležet přes geometrii); když jsou všechny obsazené, zůstane první (kontrola překryvů to ohlásí)
            const cands: DText[] = [
              { x: q[0] + rr, y: q[1] - rr, s: a.tag, size: 2.5, layer: "dim" },
              { x: q[0] + rr, y: q[1] + rr + 2, s: a.tag, size: 2.5, layer: "dim" },
              { x: q[0] - rr, y: q[1] - rr, s: a.tag, size: 2.5, layer: "dim", anchor: "end" },
              { x: q[0] - rr, y: q[1] + rr + 2, s: a.tag, size: 2.5, layer: "dim", anchor: "end" },
            ];
            const t = { ...(cands.find((x) => !boxHitsSegs(textBox(x), segs)) ?? cands[0]) };
            texts.push(t);
            holeTags.push({ t, segs, c: q, r: g.r * (pv?.s ?? 1) });
          }
        }
        const first = texts[t0];
        if (code && m && first) {
          fits.push({ label: calloutFirst(a), size: fitSize, code });
          if (dev) pushDev(first, dev, true);
        } else if (pair && first) pushDev(first, pair, true);
        break;
      }
      case "centerline": {
        if (a.mark) {
          // značka středu oblouku (R16): kříž os / osa ve směru poloměru podle oblouku pohledu
          const m = a.mark;
          const pv = d.views.find((v) => v.key === a.view);
          const tolM = Math.max(1e-3, 1e-4 * m.r);
          const arc = pv?.ents?.find((e): e is Extract<ViewEnt, { t: "arc" }> => e.t === "arc" && Math.abs(e.r - m.r) <= tolM && Math.hypot(e.c[0] - m.c[0], e.c[1] - m.c[1]) <= tolM);
          // pohled souměrný podle přímky středem → osa souměrnosti přes celý pohled (jako automatické osy)
          const tolS = Math.max(0.01, 0.2 / (pv?.s || 1));
          const sym = pv?.ents && !pv.brk?.length ? { ...(symmetricAbout(pv.ents, 0, m.c[0], tolS) ? { x: [pv.py, pv.py + pv.h * pv.s] as [number, number] } : {}), ...(symmetricAbout(pv.ents, 1, m.c[1], tolS) ? { y: [pv.px, pv.px + pv.w * pv.s] as [number, number] } : {}) } : {};
          for (const pts of centerMarkLines(S(a.view, m.c), m.r * (pv?.s ?? 1), arc?.a0 ?? 0, arc?.da ?? 2 * Math.PI, d.frameRect, sym)) polys.push({ layer: "center", pts });
          break;
        }
        polys.push({ layer: "center", pts: [S(a.view, a.a), S(a.view, a.b)] });
        break;
      }
    }
    // vlna 27 (VM27-06): teoretický rozměr v rámečku, kontrolní v oválu – kolem hodnoty kóty
    if (a.type === "dim" && a.role && texts.length > t0) polys.push({ layer: "dim", pts: dimFrame(texts[t0], textWidth(texts[t0].s, texts[t0].size), a.role) });
    // trojúhelník revize vpravo od prvního textu poznámky (u osy u jejího konce)
    if (a.rev && !(d.revHide ?? []).includes(a.rev) && (texts.length > t0 || polys.length > p0)) {
      let c: Vec2;
      if (a.type === "cloud") c = cloudMark(S(a.view, a.a), S(a.view, a.b));
      else if (texts.length > t0) {
        const b = textBox(texts.slice(t0).reduce((m, t) => (textBox(t)[2] > textBox(m)[2] ? t : m)));
        c = [b[2] + 3.6, (b[1] + b[3]) / 2];
      } else {
        const q = polys[polys.length - 1].pts;
        c = [q[q.length - 1][0] + 3.6, q[q.length - 1][1] - 3];
      }
      revTriangle(polys, texts, c, a.rev);
      marks.push({ rev: a.rev, at: c });
    }
    // jednotka listu (R19 – kontrola výstupu zpětným čtením): čáry, šipky, texty i náhradní polohy úchylek
    tagUnit(`${a.type}:${a.id}`, polys, p0, texts, t0);
    for (const dv of devs) if (dv.at >= t0) for (const alt of dv.alts) tagUnit(`${a.type}:${a.id}`, [], 0, alt, 0);
  }
  // KT28-10: písmeno skupiny děr mimo hrany pohledu, čáry kót i ostatní texty – kde nestačí roh u díry, o kus dál
  if (holeTags.length) {
    const lines = polys.filter((l) => !l.img).flatMap((l) => l.pts.slice(1).map((q, i): [Vec2, Vec2] => [l.pts[i], q]));
    for (const { t, segs, c, r } of holeTags) {
      const bad = (x: DText) => {
        const b = textBox(x);
        return boxHitsSegs(b, segs) || boxHitsSegs(b, lines) || texts.some((o) => o !== t && !!o.s.trim() && ((k) => k[0] < b[2] && b[0] < k[2] && k[1] < b[3] && b[1] < k[3])(textBox(o)));
      };
      if (!bad(t)) continue;
      const at = (d: number, deg: number): DText => {
        const [x, y] = [c[0] + Math.cos((deg * Math.PI) / 180) * d, c[1] + Math.sin((deg * Math.PI) / 180) * d];
        return { ...t, x, y: y + 0.9, anchor: "middle" };
      };
      const q = [1.8, 2.6, 3.6, 5].flatMap((d) => [-45, 45, -135, 135, -20, 20, 160, -160, -70, 70, 110, -110].map((a) => at(r + d, a))).find((x) => !bad(x));
      if (q) Object.assign(t, q);
    }
  }
  return { polys, texts, marks, fits, devs };
}

/** Úchylky uložení bez překryvu s jinými texty listu: pro každé první poloha, kde se nepřekrývá (jinak výchozí). */
export function placeDevs(sheetTexts: DText[], ag: AnnGeometry, sheetPolys: readonly Poly[] = []): DText[] {
  if (!ag.devs.length) return ag.texts;
  const idx = new Set(ag.devs.flatMap((x) => Array.from({ length: x.n }, (_, k) => x.at + k)));
  const shrink = (b: [number, number, number, number]): Rect => {
    // obdélník písma bez horního a dolního okraje řádku (jako tělo znaků)
    const h = b[3] - b[1];
    const w = b[2] - b[0];
    const k = w > h ? [0.04 * w, 0.15 * h] : [0.15 * w, 0.04 * h];
    return { x: b[0] + k[0], y: b[1] + k[1], w: w - 2 * k[0], h: h - 2 * k[1] };
  };
  const labelBox = new Map<number, Rect>();
  const boxes = [...sheetTexts.map((t) => shrink(textBox(t))), ...ag.texts.flatMap((t, i) => {
    if (idx.has(i)) return [];
    const b = shrink(textBox(t));
    labelBox.set(i, b);
    return [b];
  })];
  const chosen = new Map<number, DText[]>();
  for (const dv of ag.devs) {
    // Q26-02: úchylka nesmí ležet ani přes VLASTNÍ vynášecí čáru kóty („(0/−0,016)“ za „Ø40 h6“ mezi vynášecími čarami
    // 20 mm – kontrola listu „text kóty × vlastní vynášecí čára“); přednost má poloha bez obojího, pak bez překryvu textů
    const u = ag.texts[dv.at]?.u;
    const own = u ? ag.polys.filter((p) => p.u === u && !p.fill && !p.img) : [];
    // varianta s posunutým popiskem (3 texty) nahrazuje i popisek kóty před úchylkami
    const lab = labelBox.get(dv.at - 1);
    const moves = (alt: DText[]) => alt.length === 3;
    const clearText = (alt: DText[]) => alt.every((t) => !boxes.some((b) => b !== lab && overlaps(shrink(textBox(t)), b)));
    const clearOwn = (alt: DText[]) => !own.length || !allElementOverlaps({ polys: own, texts: alt }).some((h) => h.kind === "text-ext");
    // LT28-29: přednost má poloha mimo čáry pohledů listu
    const clearView = (alt: DText[]) => !crossesViewLines(sheetPolys, alt.map((t) => shrink(textBox(t))).map((r) => [r.x, r.y, r.x + r.w, r.y + r.h]));
    const clear = dv.alts.filter((alt) => clearText(alt) && clearOwn(alt));
    const pick = clear.find(clearView) ?? clear[0] ?? dv.alts.find(clearText) ?? dv.alts[0];
    if (moves(pick)) {
      chosen.set(dv.at - 1, [{ ...ag.texts[dv.at - 1], x: pick[0].x, y: pick[0].y }]);
      chosen.set(dv.at, pick.slice(1).map((t) => ({ ...t, u: ag.texts[dv.at].u })));
    } else chosen.set(dv.at, pick);
    boxes.push(...pick.map((t) => shrink(textBox(t))));
  }
  return ag.texts.flatMap((t, i) => chosen.get(i) ?? (idx.has(i) ? [] : [t]));
}

/** list bez čtení souborů SVG a DXF (počítají se při prvním čtení – MO28-105) */
const withoutFiles = (d: DrawingResult) => Object.fromEntries(Object.keys(d).flatMap((k) => (k === "svg" || k === "dxf" ? [] : [[k, d[k as keyof DrawingResult]]]))) as unknown as Omit<DrawingResult, "svg" | "dxf">;

/** Výkres + uživatelské poznámky → nový výsledek (polys/texts/svg/dxf přepočítané). */
export function withAnnotations(d: DrawingResult, annotations: DrawingAnnotation[]): DrawingResult {
  if (!annotations.length && !d.revZoneAt?.length) return d;
  const ag0 = annotationGeometry(d, annotations);
  // úchylky uložení na místo, kde nepřekryjí jiný text listu
  const ag = { ...ag0, texts: placeDevs(d.texts, ag0, d.polys) };
  const g = symbolsAsGeometry(ag); // ↧ ⌴ ⌵ jako čáry (písmo Roboto ani DXF/DWG je nemají)
  const base = freeTags(d, g);
  const polys = [...hatchGaps(base.polys, ag.texts), ...g.polys];
  const texts = [...base.texts, ...g.texts];
  // sloupec Zóna tabulky revizí: zóny trojúhelníků dané revize
  if (d.zones) {
    for (const c of d.revZoneAt ?? []) {
      const z = [...new Set(ag.marks.filter((m) => m.rev === c.rev).map((m) => zoneOf(d.zones!, m.at)).filter(Boolean))].sort();
      if (!z.length) continue;
      const max = Math.max(1, Math.floor(c.w / (2.6 * 0.52)));
      const str = z.join(", ");
      texts.push({ x: c.x, y: c.y, s: str.length > max ? str.slice(0, max - 1) + "…" : str, size: 2.6, layer: "text" });
    }
  }
  // Tabulka uložení: kóty s polem tolerance, úchylky a mezní rozměry – na volném místě listu
  let warnings = d.warnings;
  if (d.fitTable) {
    const rows = fitRows(ag.fits);
    const w = rows.length ? fitTable(d, rows, polys, texts) : null;
    if (w) warnings = [...warnings, w];
  }
  const dimView = Object.fromEntries(annotations.flatMap((a) => (a.type === "dim" || a.type === "callout" ? [[a.id, a.view]] : [])));
  // SVG a DXF až při prvním čtení (vlna 27): rozmístění kót kreslí list i stokrát a soubor z něj nepotřebuje
  let svg: string | undefined, dxf: string | undefined;
  return {
    ...withoutFiles(d),
    polys,
    texts,
    warnings,
    marks: markBodies(d, annotations),
    dimView,
    get svg() {
      return (svg ??= toSvg(d.sheet.w, d.sheet.h, polys, texts));
    },
    get dxf() {
      return (dxf ??= toDxf(d.sheet.h, polys, texts, d.dimLook));
    },
  };
}
