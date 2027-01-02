/**
 * Mnástrojárna CAD — parametrický dokument.
 * Model = historie prvků (feature tree); každá změna parametru přestaví model od začátku (jako Inventor/ZW3D).
 * Jednotky: milimetry, úhly ve stupních.
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type PlaneName = "XY" | "XZ" | "YZ";
/** Rovina skici: základní rovina s odsazením, nebo obecná rovina (např. z plochy modelu). */
export type SketchPlane =
  | { kind: "base"; name: PlaneName; offset: number }
  | { kind: "custom"; origin: Vec3; normal: Vec3; xDir: Vec3; label?: string };

import { tr } from "./i18n";
import type { RefDocInfo } from "./reference/types";
import type { AxisDef, Direction, Extent, PlaneDef, Ref, Sig, StartFrom, Thin } from "./refs";
import type { DraftModel } from "./draft/model";
import type { DimTol } from "./dim-tol";
import type { SymbolData } from "./ext/weld-symbol";
export type { AxisDef, Direction, Extent, PlaneDef, Ref, StartFrom, Thin } from "./refs";

/** Ukončení díry. */
export type HoleEnd =
  | { kind: "blind" }
  | { kind: "throughAll" }
  | { kind: "toNext" }
  | { kind: "toFace"; ref: Ref; offset?: number }
  /** dno v úrovni bodu (vrchol, střed hrany, bod skici…) měřeno podél osy díry */
  | { kind: "toVertex"; ref: Ref }
  /** dno ve vzdálenosti `d` před plochou (totéž co „k ploše“ s odsazením – stejný zápis jako u vysunutí) */
  | { kind: "offsetFromFace"; ref: Ref; d: number }
  /** k tělesu: po první stěnu stávajícího tělesa ve směru vrtání (jako ukončení „k tělesu“ u vysunutí) */
  | { kind: "toBody" };
/** Řada průchozích děr ISO 273 (jemná / střední / hrubá). */
export type HoleFit = "fine" | "medium" | "coarse";

/** Hrana modelu, ze které je entita skici promítnutá (NA28-01); s vazbou „Pevně“ na celou entitu po změně modelu sleduje hranu – w28nacrt/model-refs.ts. */
export type EdgeLink = { index: number; sig?: Sig; body?: string };

/**
 * Entita skici. `construction` = pomocná geometrie (nevytváří profil). `autoClose` = uzavření rozhodl text, ne autor: lomená čára
 * s volnými konci uzavřená automaticky / uzavírací úsečka zaoblené čáry – otevře se, naváže-li na konce další entita (poly-close.ts).
 */
export type SketchEntity = { construction?: boolean; autoClose?: boolean; from?: EdgeLink } & (
  | { id: string; type: "rect"; cx: number; cy: number; w: number; h: number; r: number; angle: number }
  | { id: string; type: "circle"; cx: number; cy: number; r: number }
  | { id: string; type: "polygon"; cx: number; cy: number; r: number; sides: number; angle: number }
  | { id: string; type: "slot"; cx: number; cy: number; length: number; width: number; angle: number }
  | { id: string; type: "polyline"; points: Vec2[]; closed: boolean }
  | { id: string; type: "arc"; a: Vec2; b: Vec2; c: Vec2 } // oblouk třemi body (a → c přes b)
  | { id: string; type: "line"; a: Vec2; b: Vec2 }
  | { id: string; type: "point"; p: Vec2 }
  | { id: string; type: "ellipse"; cx: number; cy: number; rx: number; ry: number; angle: number }
  /** hladká křivka (interpolační spline přes body); `tangents[i]` = tečna v bodě i (°, null = volná), `weights[i]` = její velikost (1 = přirozená) – viz spline-tangent.ts */
  | { id: string; type: "spline"; points: Vec2[]; closed: boolean; /** křivka se v tělese staví jednou hladkou hranou = jedna plocha (MO28-13); chybí = dřívější řetěz oblouků (starší projekty) */ smooth?: true; tangents?: (number | null)[]; weights?: (number | null)[] }
);

/** Odkaz na charakteristický bod/část entity skici: „a“, „b“, „c“ (konce/body), „center“, „p3“ (bod lomené čáry), „self“ (celá entita). */
export type SketchRef = { e: string; k: string };

/** Geometrická vazba ve skice (řeší ji numerický řešič). */
export type SketchConstraint = {
  id: string;
  type: "horizontal" | "vertical" | "coincident" | "parallel" | "perpendicular" | "tangent" | "equal" | "fixed" | "concentric" | "midpoint" | "pointOnCurve" | "symmetric" | "collinear";
  refs: SketchRef[];
  /** cílové hodnoty u vazby „fixed“ (souřadnice bodu nebo parametry entity) */
  value?: number[];
};

/** Kóta ve skice. Řídicí (driving) kóta mění geometrii, referenční jen ukazuje hodnotu. */
export type SketchDim = {
  id: string;
  type: "distance" | "horizontal" | "vertical" | "radius" | "diameter" | "angle" | "length" | "arcLength";
  refs: SketchRef[];
  value: number;
  driving: boolean;
  /** posun popisku kóty od geometrie (mm ve skice) */
  offset?: Vec2;
};

export type BoolMode = "new" | "add" | "cut" | "intersect";
export type Axis = "X" | "Y" | "Z";

/** Typ díry (jako průvodce dírou v ZW3D/Inventoru). */
export type HoleKind = "simple" | "counterbore" | "countersink" | "tapped";

/** Formáty, které jádro umí načíst jako těleso (ostatní se před uložením převedou na STL). */
export type KernelImportFormat = "step" | "brep" | "stl";
/** Formáty 3D exportu. */
export type ExportFormat = "step" | "stl" | "brep" | "obj" | "glb" | "3mf" | "wrl";

/** Cílové těleso prvku (`body`): název tělesa v dílu; chybí-li, použije se aktivní (naposledy vytvořené/upravené) těleso. */
/** `rolled` = prvek je pod posuvníkem stromu (vrácen – nestaví se, v historii zůstává; cad/rollback.ts, kolo 18). */
export type Feature = { id: string; name: string; suppressed?: boolean; rolled?: boolean; body?: string } & (
  /** `planeDef` = asociativní definice roviny (15 způsobů); `plane` je její poslední vyřešená podoba (pro UI a stavbu bez tělesa). */
  | { type: "sketch"; plane: SketchPlane; entities: SketchEntity[]; constraints?: SketchConstraint[]; dims?: SketchDim[]; planeDef?: PlaneDef }
  /**
   * Vysunutí. Ukončení `extent` (slepé / skrz vše / k dalšímu / k vrcholu / k ploše / odsazeně / k tělesu / střední rovina),
   * nezávislý druhý směr `extent2`, začátek `from`, směr `dir`, tenká stěna `thin`, kroucení `twist` (°), změna měřítka na konci
   * `endScale` (ZW3D smrštit/rozšířit), `outerOnly` = ignorovat otvory profilu. Starší pole `distance/symmetric` platí, když `extent` chybí.
   * Úkos `draftAngle`: + = dovnitř (vnější obrys se od roviny skici zužuje, otvory profilu rozšiřují), − = ven; `draftLand` = rovná část
   * (břit, mm kolmo od roviny skici) před začátkem úkosu; `draftCorners: "sharp"` = ostré rohy (jinak se vzdalující rohy zaoblí);
   * s `draftCorners` (nový úkos) se `symmetric` úkos odsazuje od roviny skici na obě strany, bez něj jako ve starších dokumentech.
   * `curves` = jen tyto křivky náčrtu (id entit; chybí = celý náčrt) – stejně u rotace a u profilu tažení (OP28).
   * `normalHeight` = vzdálenost se měří kolmo na rovinu skici (výška), ne podél šikmého směru `dir` (extrude-draft.ts).
   */
  | { type: "extrude"; sketchId: string; curves?: string[]; distance: number; symmetric: boolean; reverse: boolean; mode: BoolMode; draftAngle?: number; extent?: Extent; extent2?: Extent; from?: StartFrom; dir?: Direction; thin?: Thin; twist?: number; endScale?: number; outerOnly?: boolean; draftLand?: number; draftCorners?: "sharp" | "round"; normalHeight?: boolean }
  /** Rotace. Osa `axisDef` (8 způsobů; starší `axis` = osa skici), druhý směr `angle2`, `symmetric` (střední rovina), tenká stěna. */
  | { type: "revolve"; sketchId: string; curves?: string[]; angle: number; axis: "x" | "y"; mode: BoolMode; axisDef?: AxisDef; angle2?: number; symmetric?: boolean; thin?: Thin }
  /** Primitiva: `positionRef` = poloha odkazem (má přednost před `position`), `dirDef` = osa libovolným směrem (má přednost před `axis`). */
  | { type: "box"; size: Vec3; position: Vec3; centered: boolean; mode: BoolMode; positionRef?: Ref; dirDef?: Direction }
  | { type: "cylinder"; radius: number; height: number; position: Vec3; axis: Axis; mode: BoolMode; positionRef?: Ref; dirDef?: Direction }
  | { type: "sphere"; radius: number; position: Vec3; mode: BoolMode; positionRef?: Ref }
  | { type: "cone"; radius1: number; radius2: number; height: number; position: Vec3; axis: Axis; mode: BoolMode; positionRef?: Ref; dirDef?: Direction }
  | { type: "tube"; outer: number; inner: number; height: number; position: Vec3; axis: Axis; mode: BoolMode; positionRef?: Ref; dirDef?: Direction }
  | {
      type: "hole";
      position: Vec3;
      axis: Axis;
      flip: boolean;
      diameter: number;
      depth: number; // 0 = skrz
      /** díra „skrz“ vrtá od zadaného bodu jen ve směru vrtání; `bothWays` = oběma směry (skrz celé těleso) */
      bothWays?: boolean;
      cbDiameter: number; // 0 = bez zahloubení
      cbDepth: number;
      /** výchozí "simple" (nebo "counterbore", pokud cbDiameter > 0) */
      kind?: HoleKind;
      /** kuželové zahloubení: průměr a vrcholový úhel (90°) */
      csDiameter?: number;
      csAngle?: number;
      /** závit, např. "M8" (u kind = "tapped" se vrtá průměr podle `tapDrill`) */
      thread?: string;
      /** toleranční třída závitu ISO 965 (R11, vlna 24): chybí = 6H */
      threadClass?: string;
      /** vrták závitové díry: chybí / "table" = z tabulky závitů (M8 → 6,8), "minor" = jádro D1 podle ISO 965-1 (6,647), "custom" = `diameter` */
      tapDrill?: "table" | "minor" | "custom";
      threadDepth?: number;
      /** zahloubení závitové díry (kind "tapped"): válcové (cbDiameter × cbDepth) / kuželové (csDiameter, csAngle) + vrták + závit */
      head?: "counterbore" | "countersink";
      /** ukončení (chybí-li: depth > 0 = slepá, jinak skrz) */
      end?: HoleEnd;
      /** více poloh naráz (odkazy na vrcholy, středy kružnic, body skici…); chybí-li, platí `position` */
      points?: Ref[];
      /** osa díry libovolným směrem (chybí-li, platí `axis`) */
      dirDef?: Direction;
      /** úhel špičky vrtáku (°) u slepé díry, výchozí 118; 180 = ploché dno (hole-spec.ts) */
      tipAngle?: number;
      /** řada ISO 273 pro průchozí díru (informativní – průměr se dopočítá v UI) */
      fit?: HoleFit;
    }
  /**
   * Zaoblení: `kind` konstantní / asymetrické (r2) / proměnné (radii: poloměr podle indexu hrany) / plocha–plocha / plné /
   * setback (`setback` = vzdálenost od vrcholu, `setbacks` = jiná pro vrchol) / eliptické – kuželosečkové (D1 = radius, D2 = r2,
   * `rho`; plocha pro D1 = `faceRefs`); `tangentChain` = šířit po tečných hranách.
   */
  | { type: "fillet"; radius: number; edges: number[] | "all"; kind?: "constant" | "asymmetric" | "variable" | "faceFace" | "fullRound" | "setback" | "conic"; setbacks?: { at: Ref; d: number }[]; rho?: number; r2?: number; radii?: Record<string, number>; radii2?: Record<string, number>; faces?: number[]; faces2?: number[]; edgeSigs?: PickSigs; faceSigs?: PickSigs; faceSigs2?: PickSigs; faceRefs?: Ref[]; faceRefs2?: Ref[]; faceRefsMid?: Ref[]; tangentChain?: boolean; setback?: number }
  /** Zkosení: stejné vzdálenosti / dvě vzdálenosti (d2 + referenční plocha) / vzdálenost + úhel / vrchol (3 vzdálenosti). */
  | { type: "chamfer"; distance: number; edges: number[] | "all"; kind?: "equal" | "twoDistances" | "distanceAngle" | "vertex"; d2?: number; d3?: number; angle?: number; faceRef?: Ref; vertices?: number[]; vertexRefs?: Ref[]; tangentChain?: boolean; edgeSigs?: PickSigs; vertexSigs?: PickSigs }
  /** Skořepina: `thicknesses` = jiná tloušťka pro vybrané plochy (index → mm), `outward` = zesílit ven. */
  | { type: "shell"; thickness: number; faces: number[]; thicknesses?: Record<string, number>; outward?: boolean; faceSigs?: PickSigs }
  | {
      type: "pattern";
      featureId: string;
      kind: "linear";
      count: number;
      spacing: number;
      direction: Vec3;
      /** druhý směr (mřížka) */
      count2?: number;
      spacing2?: number;
      direction2?: Vec3;
      /** směr podle hrany / osy / dvou bodů (má přednost před `direction`) */
      dirDef?: Direction;
      dirDef2?: Direction;
      /** přeskočené instance (index a*count2+b) */
      skip?: number[];
      /** rozteč jako celková délka „až k referenci“ (místo kroku) */
      spacingMode?: "step" | "total";
      /** střídavé řady (každá druhá řada posunutá o půl kroku) */
      stagger?: boolean;
      /** opakovat jen zdrojové těleso (bez booleovské operace) – rychlejší náhled */
      geometryOnly?: boolean;
      /** více zdrojových prvků naráz */
      featureIds?: string[];
    }
  | { type: "pattern"; featureId: string; kind: "circular"; count: number; angle: number; axis: Axis; center: Vec3; axisDef?: AxisDef; skip?: number[]; symmetric?: boolean; equalSpacing?: boolean; radial?: boolean; featureIds?: string[]; geometryOnly?: boolean }
  /** Pole po křivce (skica s otevřenou/uzavřenou křivkou), podle bodů skici, nebo výplňové (plocha / skica obrysu). */
  | { type: "pattern"; featureId: string; kind: "curve"; count: number; sketchId: string; align: "tangent" | "fixed"; spacing?: number; skip?: number[]; featureIds?: string[]; geometryOnly?: boolean }
  | { type: "pattern"; featureId: string; kind: "sketch"; sketchId: string; skip?: number[]; featureIds?: string[]; geometryOnly?: boolean }
  | { type: "pattern"; featureId: string; kind: "fill"; sketchId: string; spacing: number; margin: number; layout: "grid" | "stagger" | "circular"; skip?: number[]; featureIds?: string[]; geometryOnly?: boolean }
  | { type: "mirror"; plane: PlaneName; offset: number; keepOriginal: boolean; planeDef?: PlaneDef; featureIds?: string[] }
  | { type: "import"; fileName: string; format: KernelImportFormat | "iges"; data: string /* base64 */; /** A5 (w24r4): referenční síť – síťový model se nepřevádí na těleso, zobrazí a měří se nad trojúhelníky (cad/ref-mesh.ts) */ ref?: boolean }
  /** Tažení profilu po křivce (profil = uzavřená skica, dráha = skica s otevřenou/uzavřenou křivkou). */
  | { type: "sweep"; profileId: string; pathId: string; curves?: string[]; mode: BoolMode; frenet: boolean; guideId?: string; twist?: number; twistTurns?: number; thin?: Thin; circleRadius?: number; keepNormal?: boolean; transition?: "right" | "round" | "transformed"; scaleEnd?: number }
  /** Šablonování mezi 2+ skicami (profily v různých rovinách). */
  /** `closed` + `smooth` = uzavřené hladce: periodická plocha přes všechny profily (C2 i ve švu) – feat/loft-smooth.ts */
  | { type: "loft"; sketchIds: string[]; ruled: boolean; mode: BoolMode; guideIds?: string[]; centerlineId?: string; closed?: boolean; smooth?: boolean; startCond?: "none" | "normal" | "direction"; endCond?: "none" | "normal" | "direction"; startDir?: Direction; endDir?: Direction; startLen?: number; endLen?: number; thin?: Thin; startPoint?: Ref; endPoint?: Ref }
  /** Úkos vybraných ploch vůči neutrální rovině (`planeDef` = libovolná rovina; `pull` = směr tahu; `partingSketchId` = dělicí křivka). */
  | { type: "draft"; angle: number; faces: number[]; plane: PlaneName; offset: number; planeDef?: PlaneDef; pull?: Direction; partingSketchId?: string; tangentChain?: boolean; step?: boolean; faceSigs?: PickSigs }
  /** Rozříznutí tělesa rovinou, ponechá se jedna strana (`planeDef` = libovolná rovina, `faceRef` = řez plochou). */
  | { type: "split"; plane: PlaneName; offset: number; keep: "positive" | "negative"; planeDef?: PlaneDef; faceRef?: Ref }
  /** Přesun / otočení / měřítko tělesa. */
  | { type: "transform"; translate: Vec3; rotateAxis: Axis; rotateAngle: number; scale: number; translateRef?: { a: Ref; b: Ref }; rotateAxisDef?: AxisDef; centerRef?: Ref }
  /** Pomocná (referenční) rovina – nevytváří geometrii, slouží pro skici. */
  | { type: "datum"; origin: Vec3; normal: Vec3; xDir: Vec3; size: number; planeDef?: PlaneDef }
  /** Text – vystouplý (add) nebo gravírovaný (cut) do tělesa. */
  | { type: "text"; text: string; height: number; depth: number; plane: SketchPlane; position: Vec2; angle: number; mode: "add" | "cut"; positionRef?: Ref; planeDef?: PlaneDef }
  /** Přímé úpravy: posunout (vytáhnout/zatlačit) vybrané plochy o vzdálenost podél normály (`extent` = k vrcholu / k ploše / odsazeně od plochy). */
  | { type: "pushPull"; faces: number[]; distance: number; extent?: Extent; faceSigs?: PickSigs }
  /** Přímé úpravy: odstranit plochy (např. zaoblení, díry) a zacelit těleso. */
  | { type: "deleteFace"; faces: number[]; faceSigs?: PickSigs }
  /** Přímé úpravy: odsadit plochy (offset) – kladně ven, záporně dovnitř. */
  | { type: "offsetFace"; faces: number[]; distance: number; faceSigs?: PickSigs }
  /** Žebro z otevřené skici (čára) s tloušťkou, dotažené k tělesu. */
  | { type: "rib"; sketchId: string; thickness: number; direction: "normal" | "inPlane"; flip: boolean }
  /** Šroubovice / pružina (tažení kruhového průřezu po šroubovici). */
  | { type: "spring"; radius: number; pitch: number; turns: number; wire: number; position: Vec3; axis: Axis; mode: BoolMode; positionRef?: Ref; dirDef?: Direction }
  /** Zesílení (thicken) vybraných ploch na skořepinu dané tloušťky. */
  | { type: "thicken"; faces: number[]; thickness: number; mode: BoolMode; faceSigs?: PickSigs }
  /** Vnější závit na válcové ploše (kosmetický = jen ve výkrese, modelovaný = šroubovice). */
  /** závit na válci (vnější) nebo v díře (`internal`); `modeled` = drážky v geometrii, jinak kosmetický (jen výkres); označení i s jemným stoupáním („M18×1,5“); `helix` (jen s `modeled`) = skutečná šroubovice z označení místo soustružených drážek (vlna 22, bod 22d – thread-spec.ts) */
  | { type: "thread"; designation: string; position: Vec3; axis: Axis; length: number; modeled: boolean; internal?: boolean; helix?: boolean; positionRef?: Ref; dirDef?: Direction; /** toleranční třída ISO 965 (R11, vlna 24): chybí = výchozí 6H vnitřní / 6g vnější */ cls?: string }
  /** Prvek z modulu rozšíření (plochy, plech, pokročilé modelování…) – definice v `cad/ext/registry.ts`, data podle modulu. */
  | { type: "ext"; ext: string; data: Record<string, unknown> }
  /** Více těles: booleovská operace dvou těles dílu (výsledek do `target`, `tool` se volitelně ponechá). */
  | { type: "combine"; target: string; tool: string; op: "add" | "cut" | "intersect"; keepTool: boolean; /** odečíst s vůlí [mm na stranu]: nástroj se před odečtením zvětší (TV27-04) */ clearance?: number }
  /** Více těles: rozříznutí tělesa rovinou na dvě samostatná tělesa (kladná strana si nechá název, záporná = `nameB`). */
  | { type: "splitBodies"; plane: PlaneName; offset: number; nameB?: string; planeDef?: PlaneDef }
  /** Více těles: kopie tělesa jako nové těleso s posunutím. */
  | { type: "copyBody"; source: string; translate: Vec3; newName?: string }
  /** Pomocná osa – nevytváří geometrii; `def` = způsob zadání (hrana, válec, 2 body, globální osa, pomocná rovina, průsečnice dvou rovin…), `length` = délka zobrazení. */
  | { type: "datumAxis"; def: AxisDef; length: number }
  /** Pomocný bod – nevytváří geometrii; `ref` = libovolný způsob zadání bodu (vrchol, střed hrany, střed kružnice, průsečík…). */
  | { type: "datumPoint"; ref: Ref }
  /** Souřadný systém – počátek + směr X + směr Z (X se ortogonalizuje vůči Z); `size` = velikost zobrazení. */
  | { type: "csys"; origin: Ref; xDir: Direction; zDir: Direction; size?: number; /** přípojka dílu (PN28): osa Z ven z dílu, `join` = co se spojuje, `sex` = vnitřní / vnější / oboje stejné (library/pneu-ports.ts) */ port?: { join: string; sex: "f" | "m" | "b"; /** délka závitu [mm] */ len?: number } }
);

export type FeatureType = Feature["type"];

/**
 * Otisky výběru indexy: index (řetězec, jak je v poli indexů) → otisk entity tělesa před prvkem v okamžiku výběru. Volitelné u
 * zaoblení (`edgeSigs`, `faceSigs`, `faceSigs2`), sražení (`edgeSigs`, `vertexSigs`), skořepiny, úkosu a přímých úprav (`faceSigs`);
 * u rozšíření `data[klíč + "Sigs"]`. Při stavbě se podle nich indexy znovu najdou (pick-fields.ts, pick-sigs.ts).
 */
export type PickSigs = Record<string, Sig>;

/** Proměnná (rovnice) – výraz může odkazovat na jiné proměnné: „L = 2*d + 10“. */
export type Variable = { name: string; expr: string; note?: string };

/** Stav (konfigurace) dílu – přepíše hodnoty proměnných a potlačí vybrané prvky. */
export type Config = { id: string; name: string; values: Record<string, number>; suppressed: string[] };

/**
 * U12 (vlna 24, kolo 4, stopa ux2): značka svaru ISO 2553 mezi dvěma komponentami nejvyšší úrovně sestavy (svařenec ze sestavy).
 * `a` nese šipku (místo spoje `at` v souřadnicích komponenty A – posune se s ní), `b` je druhý díl spoje. `sym` = stejná data jako
 * prvek dílu Značka svaru (`weld.symbol`: kind, size, prefix, length, pitch, count, allAround, field, otherSide, both, angle, gap,
 * rootFace, backing, process, note). `ref` = vybraná entita A jako text (E7, F3@Žebro, V2) – pro výpis a skript.
 */
export type AsmWeld = { id: string; name?: string; a: string; b: string; at?: { p: Vec3; dir?: Vec3; out?: Vec3 }; ref?: string; sym: Record<string, unknown> };

/** N20-10: podle které revize modelu je samostatný 2D list nakreslený (cad/w26vykres/draft-source.ts) */
export type DraftSource = { name: string; kind?: "assembly"; rev: string; data: string; at: string };

export type CadDoc = {
  app: "mnastrojarna-cad";
  version: 1 | 2;
  name: string;
  /** sestava převezme změny otevřených dílů a podsestav sama (`sestava obnovit samo ano`, vlna 27 MG27-05); chybí = jen upozorní */
  autoRefresh?: boolean;
  /** třída materiálu (hustota) – id z tabulky MATERIALS (ocel, nerez, hlinik…) */
  material: string;
  /** označení materiálu do razítka (volný text, např. „ČSN 11 423“, „1.0503“, „EN AW-6082“) – nezávislé na hustotě */
  materialName?: string;
  /** vlastní hustota v g/cm³ (přednost před třídou) – cad/mass-model.ts (vlna 27) */
  density?: number;
  /** hmotnost kusu v kg zadaná ručně (nakupovaný díl nakreslený obrysem) – přednost před hustotou */
  massEach?: number;
  /** kdo označení materiálu zapsal (vlna 23, R6 – agent = textová cesta v tomto běhu, loaded = ze souboru otevřeného z disku); chybí = ručně */
  materialBy?: "agent" | "user" | "loaded";
  /** kdo název dokumentu zapsal (vlna 23, D5 – název se tiskne v razítku): agent = textová cesta v tomto běhu, loaded = ze souboru; chybí = ručně */
  nameBy?: "agent" | "user" | "loaded";
  features: Feature[];
  /** barva tělesa (#rrggbb) */
  color?: string;
  /** proměnné / rovnice */
  variables?: Variable[];
  /** vazby parametrů na výrazy: klíč „featureId:cesta“ (např. „x1:distance“, „b1:size.0“) → výraz */
  bindings?: Record<string, string>;
  /** stavy (konfigurace) */
  configs?: Config[];
  activeConfig?: string | null;
  /** popisové údaje (razítko výkresu) */
  props?: { number?: string; author?: string; revision?: string; note?: string };
  /** QA3-U156: parametry generátoru, který sestavu vytvořil (rám formy) – průvodce je předvyplní a sestavu přestaví */
  generator?: { kind: "moldBase" | "airframe"; params: Record<string, unknown> };
  /** druh položky kusovníku dílu (vyráběný / normálie / nakupovaný) a údaje normálie / nakupované položky – cad/bom-model.ts */
  supply?: SupplyInfo;
  /** „part“ (výchozí) = díl z historie prvků; „assembly“ = sestava z komponent; „draft“ = 2D výkres (model v `draft`) */
  kind?: "part" | "assembly" | "draft";
  /** 2D výkres (hladiny, typy čar, entity, bloky, rozvržení) – cad/draft/model.ts */
  draft?: DraftModel;
  /** zdrojový model 2D výkresu a jeho revize – upozornění „list je starší než model“ (N20-10) */
  draftSource?: DraftSource;
  /** MG27-13: počet ručních kreslicích příkazů 2D výkresu zadaných textovou cestou (w27rucne/manual-draft.ts) */
  draftHand?: { n: number };
  /** komponenty sestavy */
  components?: AsmComponent[];
  /** barvy jednotlivých ploch výsledného tělesa (index plochy → #rrggbb) */
  faceColors?: Record<number, string>;
  /** výkresy uložené v dokumentu (volby listu, razítko, uživatelské kóty a poznámky) – asociativní s modelem */
  drawings?: DrawingDoc[];
  /** záznamy exportů dokumentu (formát, soubor, revize modelu, čas) – po změně modelu zastaralé (cad/doc-outputs.ts, bod 20) */
  outputs?: ExportRecord[];
  /** zadání a výsledky výpočtů spočítaných na tomto modelu (vlna 28, AU28-15 – w28ulohy/tasks.ts) */
  calcs?: import("./w28ulohy/tasks").CalcTask[];
  /**
   * neúspěšné a zrušené exporty dokumentu (vlna 22 kolo 7, bod 22h – cad/export-failures.ts): formát, soubor, fáze, ve které
   * úloha skončila, chyba, revize modelu, čas. Soubor nevznikl – záznam není výstup (nikdy „odpovídá modelu“), jen trvalá stopa.
   */
  exportFailures?: ExportFailRecord[];
  /** funkční prvky a základny vyznačené v modelu (`funkční F7 H7`, `základna A F3`) – kontrola kót je ověří (cad/dim-complete.ts, bod 18) */
  functional?: FunctionalMark[];
  /** BD28: barevná tabulka, zapnuté barvy podle tolerancí a z čeho vznikly (w28bezvykresu/spec.ts) */
  mbd?: import("./w28bezvykresu/table").MbdDoc;
  /**
   * pojmenované šablony hlavičky (razítka) s logem použité v dokumentu (vlna 22, bod 22j – cad/title-templates.ts): jdou
   * s dokumentem do .mcad, sdíleného odkazu i skriptu (`výkres hlavička uložit …`)
   */
  titleTemplates?: import("./title-templates").TitleTemplateRec[];
  /** trvalé vazby sestavy (řeší se při změně polohy komponent) */
  mates?: Mate[];
  /** KT28-18: řetězy a řemeny po dráze (cad/w28pohyb/chain-drive.ts) */
  chains?: ChainDrive[];
  /** U12 (vlna 24, kolo 4): značky svarů ISO 2553 mezi komponentami sestavy (cad/asm-weld.ts) – výkres sestavy je nakreslí */
  asmWelds?: AsmWeld[];
  /** pohybová studie sestavy (motory, kroky) – cad/motion.ts */
  motion?: MotionStudy;
  /** pravidla kontroly kolizí sestavy (pracovní kontakt operace, závit bez prvku) – cad/clash-rules.ts (vlna 22, bod 5) */
  clashRules?: ClashRule[];
  /** tolerance dotyku kontroly kolizí [mm]: průnik tenčí než tolerance = ℹ dotyk, ne kolize (výchozí 0,01) */
  clashTol?: number;
  /** metadata těles dílu (barva, skrytí) – název = klíč tělesa z historie */
  bodies?: BodyMeta[];
  /** těleso, do kterého mají nové prvky směřovat (bez hodnoty = naposledy upravené) */
  activeBody?: string | null;
  /** podklady skic (obrázek / stránka PDF pod geometrií): id skici → podklad; mimo prvky, aby neměnily klíč mezipaměti stavby */
  underlays?: Record<string, SketchUnderlay>;
  /** předloha (výkres zákazníka DWG / DXF / PDF): název, otisk souboru, souhrn výtahu a výsledky kontrol – cad/reference */
  reference?: RefDocInfo;
  /**
   * soupis předlohy (vlna 24, R12 – cad/reference/inventory.ts): položky výkresu, podle kterého se překresluje (kóta, tolerance,
   * drsnost, text, odkaz, úprava, razítko, kusovník, hmotnost), kontrolní výkres a poslední protokol 1 : 1
   */
  refList?: import("./reference/inventory").RefInventory;
  /** zakázka agenta (vlna 25 – cad/job.ts): id, druh, otisky pravidel a dokumentace, deník příkazů; přežije uložení a sdílení */
  job?: import("./job").CadJob;
  /** deník, který si vede CLI samo u běhu bez zakázky (KT28-20 – cad/w28denik); čte ho jen doklad původu */
  autoJob?: import("./job").CadJob;
  /** zdroje kót a poslední předání (vlna 25, R23 / R24 – cad/dim-source.ts) */
  dimSources?: import("./dim-source").DimSourceDoc;
};

/**
 * Podklad skici: obrázek nebo stránka PDF zobrazená pod geometrií (obkreslování, převod čar PDF na entity).
 * Poloha: střed obrázku `x, y` [mm ve skice], měřítko `mmPerPx` (velikost pixelu bitmapy v mm – nastavuje kalibrace
 * dvěma body) a natočení `angle` [°, kladně proti směru hodin]. Matematika: cad/sketch-underlay.ts.
 */
export type SketchUnderlay = {
  id: string;
  /** obrázek jako data URL (PNG / JPEG; velké bitmapy se při vložení zmenší) */
  src: string;
  /** rozměr bitmapy [px] */
  w: number;
  h: number;
  /** název zdrojového souboru */
  name?: string;
  x: number;
  y: number;
  mmPerPx: number;
  angle: number;
  /** krytí 0–1 */
  opacity: number;
  hidden?: boolean;
  /** stránka PDF, ze které podklad vznikl (od 1), a počet stran dokumentu */
  page?: number;
  pages?: number;
  /** stránka PDF: pixelů bitmapy na 1 bod PDF (1/72″) – převod vektorových čar stránky do skici */
  pxPerPt?: number;
};

export type BodyMeta = { name: string; color?: string; hidden?: boolean };

/** Těleso ve výsledku stavby: indexy ploch/hran jsou globální (v pořadí těles ve složeném výsledku). */
export type BodyInfo = { name: string; active: boolean; faceStart: number; faceCount: number; edgeStart: number; edgeCount: number; volume: number };

/** Umístění komponenty: posun (mm) a natočení kolem os X, Y, Z (°, v tomto pořadí). */
export type Placement = { position: Vec3; rotation: Vec3 };

/** Zdroj komponenty: vložený parametrický díl, nebo importovaný soubor (STEP/BREP/STL). */
/** Zdroj komponenty: díl, importovaný soubor, nebo podsestava (vnořená sestava). */
export type ComponentSource = { kind: "part"; doc: CadDoc } | { kind: "file"; fileName: string; format: KernelImportFormat; data: string } | { kind: "asm"; doc: CadDoc };

/**
 * KT28-18: řetěz / ozubený řemen po dráze. Kola v pořadí oběhu (první určuje posuv), `c` střed ozubení a `x` směr do mezery zubů
 * v souřadnicích komponenty; `out` = napínák tlačí zvenku. Články jsou komponenty `links`, polohu jim dává dráha, ne vazby.
 */
export type ChainWheel = { comp: string; c: Vec3; n: Vec3; x: Vec3; r: number; /** 0 = hladké kolo */ z: number; out?: true; /** vlastní kolo: zadaný průměr, počet zubů, natočení mezery [°] */ own?: { d?: number; z?: number; gap?: number } };
/** klínový (`v` = profil) nebo plochý řemen: celý řemen je jeden díl; `made` = středy kol v rovině dráhy, pro které byl tvar postaven */
export type SmoothBelt = { v?: string; b: number; t: number; made: Vec2[] };
export type ChainDrive = { id: string; kind: "chain" | "belt"; label: string; pitch: number; mate?: string; wheels: ChainWheel[]; /** napínáky (komponenty z `wheels`) */ idlers?: string[]; links: string[]; /** natočení prvního kola při vytvoření (rad) */ a0: number; /** AU28-14: kola drží své natočení, zuby se do článků nesrovnávají */ keep?: true; /** druh řetězu / řemenu zadaný příkazem (vlastní kola) */ typed?: true; /** hladký řemen: `pitch` je jeho délka, `links` kusy vedle sebe */ smooth?: SmoothBelt };

/** Pole komponenty; osa kruhového pole je globální X / Y / Z nebo libovolný směr zadaný vektorem. */
export type CompPattern = { kind: "linear"; count: number; spacing: number; direction: Vec3 } | { kind: "circular"; count: number; angle: number; axis: "X" | "Y" | "Z" | Vec3; center: Vec3 };

export type AsmComponent = {
  id: string;
  name: string;
  /** číslo výkresu / normy (do kusovníku) */
  number?: string;
  source: ComponentSource;
  placement: Placement;
  color?: string;
  /** importovaný soubor: barvy jednotlivých ploch načtené ze STEP (index plochy → #rrggbb); u dílu je nese jeho dokument */
  faceColors?: Record<number, string>;
  hidden?: boolean;
  /** ukotvená (nepohyblivá) komponenta */
  fixed?: boolean;
  /** v podélném řezu výkresu: "cut" = řezat, "whole" = neřezat (ISO 128-50); bez volby se pozná samo (cad/w26vykres/uncut.ts) */
  section?: "cut" | "whole";
  /** materiál pro kusovník u importovaných souborů */
  material?: string;
  /** importovaný soubor: vlastní hustota [g/cm³] a hmotnost kusu [kg] (u dílu jsou v jeho dokumentu) – cad/mass-model.ts */
  density?: number;
  massEach?: number;
  /** skupina v kusovníku (např. „Desky“, „Normálie“) */
  group?: string;
  /**
   * přezdívka instance (`vložit "Díl" jako "K48"`): jednoznačný odkaz ve vazbách a příkazech místo #k, zobrazí se ve stromu;
   * kusovník ji nepoužívá (řádky kusovníku se tvoří podle zdroje)
   */
  alias?: string;
  /** pružina mezi dvěma komponentami: délka podle vzdálenosti dosedacích ploch (cad/asm-spring.ts) */
  spring?: SpringDef;
  /** část koupeného celku (pístnice válce): id komponenty, se kterou je jedna položka kusovníku (PN28-01) */
  inside?: string;
  /** hadice mezi přípojkami (PN28-04) – podle ní se po posunu dílů povede znovu (w28pneudily/hose.ts) */
  hose?: { a: { comp: string; port: string }; b: { comp: string; port: string }; d: number; radius: number; via: Vec3[] };
  /** druh položky kusovníku na komponentě (přepíše druh dílu) – cad/bom-model.ts `supplyOf` */
  supply?: SupplyInfo;
  /** kus pole komponent (MO28-95, cad/w28klikani/comp-pattern.ts): společné id pole; zadání nese vzor, ze kterého se počítají polohy */
  pattern?: { id: string; def?: CompPattern };
  /** otisk dílu záložky při vložení / `sestava obnovit` – pozdější změna dílu = kopie starší než díl (cad/asm-refresh.ts) */
  origin?: CopyOrigin;
};

/** druh položky kusovníku: vyráběný díl (výkres, číslo), normálie (norma), nakupovaný díl (katalog) – vlna 22, bod 19 */
export type SupplyKind = "make" | "standard" | "buy";
/** druh a údaje položky kusovníku: norma, rozměr, pevnostní třída / tolerance (normálie), katalogové číslo a výrobce (nákup) */
export type SupplyInfo = { kind?: SupplyKind; standard?: string; size?: string; grade?: string; catalog?: string; vendor?: string; /** vlna 26 N22-12: revize modelu / katalogu a odkaz, odkud model a údaje jsou */ rev?: string; link?: string };
/** stav dílu v okamžiku vložení / obnovení komponenty: název dílu, otisk geometrie (`sourceKey`) a vlastnosti do kusovníku */
export type CopyOrigin = { part: string; sig: string; number?: string; material: string; materialName?: string; density?: number; massEach?: number; kind?: SupplyKind; /** otisk výkresů dílu */ drw?: string; /** kopie je proti dílu v záložce v místní orientaci: pootočená [° kolem X, Y, Z], nebo bez posunů a otočení z konce historie (vlna 26 N22-09) */ turn?: Vec3 | "strip" };

/**
 * Pružina v sestavě (cad/asm-spring.ts): komponenta s prvkem Pružina (normálie DIN 2095 nebo vlastní díl) mezi dosedací plochou
 * `a` (začátek pružiny – strana jejího počátku) a `b` (konec). Délka pružiny = vzdálenost obou rovin podél osy pružiny; mění se
 * při přepočtu vazeb i v pohybové studii. `free` = volná délka L0, `solid` = délka na doraz Ln, `rate` = tuhost c [N/mm]
 * (síla F = c·(L0 − L)). `length`, `offset` (posun začátku pružiny po ose k dosedací ploše A) a `seat` zapíše poslední přepočet.
 * Řídicí × odvozené (vlna 22, bod 7): ŘÍDÍ polohy komponent, dosedací plochy `a`/`b` a `free`/`solid`/`rate`; `length`, `offset` a `seat`
 * jsou jen ODVOZENÁ mezipaměť z ploch – po načtení dokumentu (JSON, .mcad, `--open`, otevřít v aplikaci) se odvodí znovu a rozpor
 * s uloženou hodnotou se ohlásí ⚠ `spring.stale` (cad/asm-spring.ts `springDrift`). Zápisem jiné `length` pružinu natáhnout nelze.
 */
export type SpringDef = {
  a: MateRef;
  b: MateRef;
  free: number;
  solid?: number;
  rate?: number;
  length?: number;
  offset?: number;
  /** vzdálenost dosedacích ploch z posledního přepočtu (> L0 = nedosedá, < Ln = pod dorazem) */
  seat?: number;
  /** pružina vedená dírou / kapsou (nebo trnem) – vzpěr se v protokolu pohybu nehlásí (Pružina mezi díly u díry, vlna 21) */
  guided?: boolean;
};

/**
 * Stav prvku po stavbě: `ok` = prvek se zpracoval; `warning` = zpracoval se, ale výsledek si zaslouží pozornost
 * (operace těleso nezměnila, geometrie po opravě stále není platná…) – v UI ⚠, v protokolu „⚠“.
 */
/** `ms` = doba výpočtu prvku (jen prvky, které se skutečně počítaly) */
/**
 * Úrovně stavu (vlna 22, feature-levels.ts): `ok` = prvek vznikl · `effect` = účinek booleovské operace (změna objemu proti
 * nástroji) · `body` = konečné těleso po prvku (počet těles, volné plochy, platnost; `valid: null` = nezkontrolováno).
 */
export type FeatureStatus = { id: string; ok: boolean; error?: string; warning?: string; ms?: number; /** výsledek prvku pro stav (např. svarový kov) */ info?: string; /** strojově čitelný výsledek prvku (např. `weld`) */ data?: Record<string, unknown>; effect?: import("./feature-levels").FeatureEffect; body?: import("./feature-levels").BodyCheck; /** prvek je potlačený (přímo nebo aktivní konfigurací) – nestavěl se, nemá výsledek (vlna 22: nikdy ✓) */ suppressed?: boolean; /** prvek je pod posuvníkem stromu (vrácen, nestavěl se – cad/rollback.ts); vždy spolu se `suppressed` */ rolled?: boolean; /** kód ⚠ prvku pro protokol místo obecného `feature.warning` (např. `thread.tip-tangent`, vlna 22 bod 22a) */ warnCode?: string };

export type MeshData = {
  vertices: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  /** [start, count, faceIndex] po trojicích (start/count v indexech trojúhelníků) */
  faceGroups: Int32Array;
  lines: Float32Array;
  /** [start, count, edgeIndex] po trojicích (start/count v bodech) */
  edgeGroups: Int32Array;
  /**
   * vlna 26 (AU26-13): těleso má volné plochy (jen plášť, nebo plocha vedle tělesa) – kreslí a vybírají se z obou stran.
   * Uzavřené těleso rub nemá vidět, proto se u něj odvrácené stěny dál vynechávají (rychlost, řez).
   */
  open?: boolean;
  /** vlna 26 (A4): hrubší síť jen pro kreslení malého / vzdáleného dílu velké sestavy (w26vykon/mesh-lod.ts) */
  lod?: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array };
};

/** těžiště [mm] a tenzor setrvačnosti k němu na jednotku hmotnosti [mm²] (po řádcích) */
export type UnitInertia = { com: Vec3; I: [number, number, number, number, number, number, number, number, number] };

export type BuildResult = {
  status: FeatureStatus[];
  /** chyby proměnných / vazeb parametrů (z resolveDoc) */
  paramErrors?: string[];
  mesh: MeshData | null;
  metrics: {
    volume: number;
    area: number;
    bbox: [Vec3, Vec3];
    faces: number;
    edges: number;
    /** platnost výsledného tělesa (BRepCheck) – neplatné těleso může selhat při exportu STEP */
    valid?: boolean;
    /** počet objemových těles (0 = jen pláště / plochy) */
    solids?: number;
    /** která kontrola platnosti `valid` určila: rychlá po stavbě (výchozí) nebo přesná (`kontrola přesně`, export – vlna 22, bod 22a) */
    validCheck?: "fast" | "exact";
    /** počet ploch mimo objemová tělesa (volné plochy, pláště vedle těles) – vlna 22, řádek D `free=N` */
    free?: number;
    /** objem a plocha ze sítě (velké těleso, lehká komponenta) – ℹ geom.approx (5.2 č. 27) */
    approx?: boolean;
    /** VE28-08: metriky ze sítě, ale obálka přesná (složitý díl z postupu) */
    exactBox?: boolean;
    /** měření objemu selhalo – objem je 0 (⚠ geom.volume-failed, 5.2 č. 28) */
    volumeFailed?: boolean;
    /** A5 (w24r4): trojúhelníky referenčních sítí v dílu (zobrazené a měřené bez převodu na těleso) */
    refMesh?: number;
    /** KT28: rozložení hmoty z jádra – stejné s mezipamětí i bez ní (w28motor/inertia.ts) */
    inertia?: UnitInertia;
  } | null;
  /** polohy topologických vrcholů tělesa (x,y,z po trojicích) – pro výběr bodů */
  vertices?: Float32Array;
  /** VE28-09: přesné těleso dílu, který se staví dlouho (sbalené, bez sítě) – uloží se do souboru (w28rychlost/exact-body.ts) */
  exact?: Uint8Array;
  /** VE28-14: geometrie ploch (`5`), hran (`e5`) a vrcholů (`v5`), kterých se drží vazby sestavy – jen v hotovém dílu ze souboru */
  mateFaces?: Record<string, import("./asm-kernel").MateFaceInfo>;
  /** tělesa dílu (více těles) s globálními indexy ploch a hran */
  bodies?: BodyInfo[];
  /** asociativně vyřešené roviny skic (`planeDef`) a pomocných rovin – UI je promítne do dokumentu */
  resolved?: { planes: Record<string, SketchPlane>; datums: Record<string, { origin: Vec3; normal: Vec3; xDir: Vec3 }>; sketches?: Record<string, { entities: SketchEntity[]; constraints?: SketchConstraint[] }> };
  ms: number;
};

export type FaceInfo = { index: number; planar: boolean; origin: Vec3; normal: Vec3; xDir: Vec3 };

export const emptyDoc = (name = tr("Nový díl")): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: [] });

export const uid = () => Math.random().toString(36).slice(2, 9);

// ---------------- výkresy v dokumentu ----------------

/**
 * Uživatelská poznámka/kóta ve výkrese. Souřadnice jsou v souřadnicích promítnutého pohledu (`view` = klíč pohledu,
 * jednotky modelu, y dolů) – díky tomu po změně modelu zůstanou na stejném místě geometrie. `view: "sheet"` = mm listu.
 */
/**
 * B07b (vlna 24, kolo 4, stopa v): kóta v detailu s vazbou na model – body kóty v souřadnicích pohledu, ze kterého je detail
 * (mm modelu v rovině pohledu, y dolů), a písmeno detailu. Kóta má `view: "sheet"` (body `a`, `b` na listu) a list ji přes
 * nynější polohu a měřítko detailu převede znovu (drawing.ts › bindDetailDims) – po změně měřítka / polohy detailu zůstane
 * na geometrii detailu a hodnota je skutečný rozměr modelu.
 */
export type DetailDimRef = { label: string; view: string; p1: Vec2; p2: Vec2; /** úhel: konce druhého ramene (MO28-36) */ q1?: Vec2; q2?: Vec2; /** průměr, jehož druhá površka v detailu není: kótovací čára jen od `p1` k ose (ISO 129-1) */ half?: true };
export type DrawingAnnotation = { id: string; view: string; /** vygenerovaná kóta: závorka (pomocná kóta) přidaná / odebraná až po generování – drží i po přegenerování */ paren?: boolean; /** vlastní kóta: klíče vygenerovaných kót téhož rozměru, které nahradila (po jejím smazání se vrátí) */ covers?: string[]; /** BD28: údaj modelu, ze kterého značka vznikla („f3:ra“) */ src?: string; /** kóta (vlna 27, VM27-06): basic = teoretický rozměr v rámečku, check = kontrolní rozměr v oválu */ role?: "basic" | "check"; /** kóta: pevný počet desetinných míst hodnoty (bez = nejvýš tři, bez koncových nul) */ places?: number; /** vygenerovala „Chytré kóty“ (klíč významu kóty) – přegenerování nahradí jen tyto */ auto?: string; /** ručně umístěná vygenerovaná kóta / popis (odsazení, posun) – přegenerování po změně modelu polohu zachová (vlna 22, bod 17) */ placed?: "user" | /** řadu určil program při dokótování (w27vykres/rows-pack.ts) */ "pack"; /** měřítko pohledu, pro které řada platí */ pack?: number; /** revize, ve které se údaj změnil (trojúhelník s písmenem) */ rev?: string; /** kóta s polem tolerance ISO 286: jen značka / + úchylky / + mezní rozměry (jinak podle listu) */ tolShow?: "code" | "dev" | "limits"; /** doložená výjimka z R10 – proč číselná / nepřednostní tolerance platí (vlna 26, N22-06) */ tolWhy?: string; /** kdo značku zapsal (vlna 23, R6): "agent" = textová cesta (engine – jazyk mcad, CLI, HTTP, window.mcad.run, JSON / otevřít v běhu – přerazítkuje se vždy), "user" = GUI výkresu; chybí = starší dokument (počítá se jako ruční) */ by?: "agent" | "user" | "loaded"; /** poznámka s odkazem bez cíle v geometrii (volný bod / místo na listu) – počítá se do volného textu nad razítkem (R4) */ free?: boolean; /** trvalé číslo id „a<no>“ (vlna 25 kolo 5 – po smazání poznámky se id ostatních nemění; cad/w25e/ann-ids.ts) */ no?: number; /** kótu doplnil `výkres dokótovat` (vlna 25 kolo 7 – ve `výkres stav` značka +, ne * vlastní kóty; cad/w25g/fill-mark.ts) */ filled?: true } & (
  | { type: "dim"; a: Vec2; b: Vec2; kind: "aligned" | "horizontal" | "vertical"; offset: number; prefix?: string; suffix?: string; text?: string; /** R13 (vlna 24): strukturovaná tolerance kóty (uložení / úchylky / ± / mezní rozměry) – cad/dim-tol.ts */ tolerance?: DimTol; /** kóta délky hrany – koncové body jsou konce hrany pohledu (dohledávají se v geometrii pohledu) */ edge?: boolean; /** kóta dvou bodů přichycených k vrcholům pohledu – po změně modelu se ověří, že tam vrcholy pořád jsou (cad/drawing-dim-attach.ts) */ geo?: boolean; /** vazba bodů a, b (vlna 24 kolo 4, R15b): "v" = vrchol / střed kružnice, "e" = na hraně / kružnici, "" = volný bod; po změně modelu bod bez své geometrie = osiřelá kóta (cad/drawing-dim-attach.ts) */ snap?: ("v" | "e" | "")[]; /** souřadnicová kóta (ISO 129-1): `a` = počátek (základna), `b` = bod; kreslí se jen vynášecí čára z `b` a hodnota na jejím konci, `jog` = posun textu podél řady [mm listu] (cad/drawing-ordinate.ts); u ostatních délkových kót `jog` = hodnota posunutá podél kótovací čáry za šipku (krátká kóta, ISO 129-1 – VER6-PROLIS-TEXT) */ ord?: boolean; jog?: number }
  /** průměr / poloměr kružnice nebo oblouku pohledu: střed `c` a poloměr `r` v souřadnicích pohledu, odkaz ve směru `ang` [°] o délce `offset` [mm listu] od kružnice */
  | { type: "dim"; kind: "diameter" | "radius"; c: Vec2; r: number; ang: number; offset: number; /** poloměr se zalomenou kótovací čárou – střed leží daleko mimo list (ISO 129-1) */ bend?: true; prefix?: string; suffix?: string; text?: string; tolerance?: DimTol }
  /** úhel dvou hran pohledu (a–b, a2–b2): oblouk o poloměru `offset` [mm listu] v sektoru, kam míří směr `ang` [°] */
  | { type: "dim"; kind: "angle"; a: Vec2; b: Vec2; a2: Vec2; b2: Vec2; ang: number; offset: number; /** posun hodnoty podél oblouku [mm listu] – úzký úhel mezi cizími čarami (KT28-10) */ jog?: number; prefix?: string; suffix?: string; text?: string; tolerance?: DimTol }
  | { type: "note"; at: Vec2; leader?: Vec2; text: string; /** vlna 27 (VM27-07): místo textu značka svaru ISO 2553 / stav hrany ISO 13715; `text` = totéž slovy */ weld?: SymbolData; edge?: string }
  | { type: "roughness"; at: Vec2; ra: string; leader?: Vec2; /** vlna 27 (VM27-07): s úběrem / bez úběru materiálu, směr stop, způsob výroby, všechny plochy kolem */ mat?: "remove" | "none"; lay?: "=" | "⊥" | "X" | "M" | "C" | "R" | "P"; proc?: string; around?: boolean; /** −90 = značka na svislé ploše (čte se zprava), vlna 26 */ rot?: -90 }
  | { type: "gdt"; at: Vec2; symbol: GdtSymbol; value: string; datum?: string; leader?: Vec2; /** další řádky rámečku; bez charakteristiky = složený rámeček se společnou značkou (ISO 1101) */ rows?: GdtRow[] }
  /** délka oblouku pohledu (cad/w27vykres/arc-len.ts): střed, poloměr, začátek a rozsah [rad, y dolů]; `offset` = odsazení kótovací čáry od oblouku ven [mm listu] */
  | { type: "arclen"; c: Vec2; r: number; a0: number; da: number; offset: number; prefix?: string; suffix?: string; text?: string; tolerance?: DimTol }
  /** revizní obláček kolem obdélníku dvou rohů (cad/w27vykres/cloud.ts); písmeno revize = `rev` */
  | { type: "cloud"; a: Vec2; b: Vec2 }
  | { type: "datum"; at: Vec2; label: string; /** směr od plochy ven (bez = nahoru) a délka odkazu [mm listu] – vlna 27 */ dir?: Vec2; len?: number }
  | { type: "text"; at: Vec2; text: string; size: number }
  /** popis s odkazovou čarou (díry, sražení, zaoblení, roztečná kružnice): šipka v `tip`, koleno v `at`, řádky textu (↧ ⌴ ⌵ se kreslí jako značky); `circle` = osová kružnice; `tol` = tolerance za prvním označením */
  | { type: "callout"; tip: Vec2; at: Vec2; lines: string[]; circle?: { c: Vec2; r: number }; tol?: string; /** značka skupiny děr (souřadnicové kóty s více druhy děr): písmeno `tag` u každé kružnice `tags` */ tag?: string; tags?: { c: Vec2; r: number }[] }
  /** osa souměrnosti (čerchovaná čára) – souměrné kótování roztečí od ní */
  | { type: "centerline"; a: Vec2; b: Vec2; /** značka středu oblouku (vlna 24 kolo 3, R16 – cad/drawing-centers.ts): střed `c` a poloměr `r` oblouku pohledu; `a`–`b` = vodorovné rameno kříže. Kreslí se podle oblouku pohledu (kříž os, u vzdáleného středu osa ve směru poloměru) */ mark?: { c: Vec2; r: number } }
);

export type GdtRow = { symbol?: GdtSymbol; value: string; datum?: string };
export type GdtSymbol = "straight" | "flat" | "circ" | "cyl" | "prof" | "par" | "perp" | "angle" | "pos" | "conc" | "sym" | "runout" | "line" | "truns";

export type DrawingDoc = {
  id: string;
  name: string;
  /** DrawingOptions (volně typované – definice je v cad/drawing.ts) */
  options: Record<string, unknown>;
  /** razítko: číslo, autor, revize… */
  meta: Record<string, unknown>;
  annotations: DrawingAnnotation[];
  /** název výkresu, ke kterému list patří (více výkresů jednoho dílu); chybí = první výkres (cad/drawing-sets.ts) */
  drawing?: string;
  /** vydání listu (`výkres vydat`): písmeno revize, revize modelu, čas – po změně modelu je list zastaralý (cad/doc-outputs.ts) */
  issued?: IssuedSheet;
  /**
   * poslední zrušené vydání (`výkres vydat zrušit`, vlna 24 kolo 4 – OPP2-11): stopa, že písmeno revize odešlo s jiným
   * obsahem. List s tímtéž písmenem v razítku a změněným modelem je otevřený bod (PRACOVNÍ), dokud nevyjde nová revize.
   */
  withdrawn?: IssuedSheet;
  /**
   * kdo list naposledy vytvořil nebo změnil (vlna 24, R8): "agent" = textová cesta (příkaz výkresu, JSON / setDocument),
   * "user" = GUI výkresu, "loaded" = soubor z disku, který běh nezměnil; chybí = starší dokument (ruční). Neúplné kóty listu
   * agenta = ✗ a export listu se odmítne; u člověka ⚠ (cad/drawing-dimcheck.ts `dimsGate`)
   */
  by?: "agent" | "user" | "loaded";
  /**
   * revize modelu, ze které byl list naposledy přepočítán (vlna 24, R15 – cad/drawing-recompute.ts): `rev` = `r·…`, `sig` =
   * otisk geometrie (`modelId`). Jiný otisk než nynější model = list je zastaralý – pruh „Přepočítat výkres“, ⚠ drawing.outdated;
   * zapíše ho založení listu a `výkres přepočítat` / tlačítko Přepočítat (ne úprava listu). Chybí = starší dokument (nezastaralý).
   */
  basis?: { rev: string; sig: string; /** BD28-15: otisk tolerancí modelu, které list nese */ spec?: string; /** BD28-15: hodnoty údajů shodné v modelu i na listu (klíč w28provazani/sheet-tols.ts) – pozná se podle nich, kdo hodnotu změnil */ tols?: Record<string, string>; /** MG27-17: pohledy listu při přepočtu (šířka, výška, délka hran) – po změně modelu se pozná, které se změnily */ views?: Record<string, [number, number, number]> };
  /** vlna 27 (VM27-08): co na listu změnila změna modelu a člověk to ještě nevzal na vědomí (cad/w27vykres/changes.ts) */
  changes?: SheetChange[];
};
/** `view` = pohled `id` „view:<klíč>“ s jiným rozměrem (`was` → `now`) nebo obrysem (bez hodnot) – MG27-17 */
export type SheetChange = { id: string; kind: "value" | "new" | "gone" | "view"; was?: string; now?: string };

/**
 * Funkční prvek / základna v modelu (bod 18): prvek historie (díra, kapsa…) nebo plocha (index + otisk) se snímkem geometrie
 * z doby označení (rovina: normála + bod; válec: osa, bod, poloměr). `tol` = předepsaná tolerance (H7, ±0,02), `label` = písmeno základny.
 */
export type FunctionalMark = {
  id: string;
  /**
   * `note` = popis plochy v modelu (PMI, vlna 23 R2) – výkres ho kreslí odkazovou čarou se šipkou / tečkou na ploše;
   * `treatment` = oblastní tepelná / povrchová úprava plochy (R3) – výkres ji kreslí tlustou čerchovanou čarou 04.2
   */
  kind: "functional" | "datum" | "note" | "treatment" | "condition" | "spec";
  label?: string;
  /** BD28-01 (`spec` = údaje výroby plochy bez rozměru, w28bezvykresu/spec.ts): drsnost, geometrické tolerance, závit, dosedací plocha */
  ra?: string;
  gtol?: { symbol: GdtSymbol; value: string; datum?: string }[];
  thread?: string;
  seat?: boolean;
  /** tolerance patří jen průměru díry (`díra 10H7`, `tolerance plocha`): poloha smí mít obecnou toleranci */
  sizeOnly?: true;
  /** BD28-01: prvek, který plochu vytvořil, a její sousedé téhož směru – plocha se najde i po posunutí (w28bezvykresu/follow.ts) */
  own?: { feature: string; sib: number[] };
  feature?: string;
  /** profil jako celek (vlna 22, bod 18 – kolo 7b): id skici – všechny rozměry a polohy jejích obrysů jsou funkční */
  profile?: string;
  face?: { index: number; sig?: Sig };
  geom?: { t: "plane"; n: Vec3; c: Vec3 } | { t: "cyl"; axis: Vec3; c: Vec3; r: number } | { t: "other"; c: Vec3 };
  tol?: string;
  /**
   * revize modelu `r·…` (engine/result-key.ts `modelRev`), na které byla plocha označena – snímek `geom` platí jen pro ni;
   * po změně modelu se plocha nekontroluje (nezkontrolováno, označit znovu), ne podle starého snímku (vlna 22, bod 18 – kolo 3)
   */
  rev?: string;
  /** text popisu (`note`) nebo předpis úpravy (`treatment`, např. „58+2 HRC“, „Eht 0,8“, „černit“) – krátký, jeden řádek */
  text?: string;
  /** technická podmínka (`condition`, vlna 26 N19-19a – w26vyroba/tech-table.ts): operace, místo slovy a způsob kontroly */
  operation?: string;
  place?: string;
  check?: string;
  /** další plochy téže podmínky (vlna 27): `podmínka F3, F5 "…"` */
  also?: Pick<FunctionalMark, "face" | "geom" | "print" | "rev">[];
  /** druh oblastní úpravy (`treatment`): tepelná / povrchová */
  what?: "heat" | "surface";
  /** rozsah oblasti podél plochy v pohledu [mm modelu od začátku plochy] – chybí = celá plocha */
  from?: number;
  to?: number;
  /** kdo popis / úpravu zapsal (vlna 23, R6): agent = textová cesta v tomto běhu (i JSON na řádku skriptu), loaded = ze souboru otevřeného z disku, user = GUI; chybí = ručně */
  by?: "agent" | "user" | "loaded";
  /**
   * otisk označené plochy (nosná plocha, střed, velikost, obálka – cad/mate-remap.ts `facePrint`) pro `funkční dohledat`: po změně
   * modelu se plocha najde znovu jen při geometrické shodě, jinak zůstane „nezkontrolováno“ (kolo 7b)
   */
  print?: Omit<LostRef, "why">;
};

/** Vydání listu: písmeno revize, revize modelu `r·a1b2c3` (zobrazení), otisk modelu (shoda – cad/doc-outputs.ts `modelId`), čas ISO. */
/** `data` = otisk údajů dílu / kusovníku na listu (název, číslo, materiál, druh položky – `modelId().data`); starší záznamy ho nemají */
export type IssuedSheet = { rev: string; modelRev: string; sig: string; at: string; note?: string; data?: string };
/**
 * Záznam exportu v dokumentu (bod 20): co (3D model / výkres / skica), formát, název souboru, revize modelu a otisk, čas ISO;
 * výkres navíc listy (id) a písmeno revize listu v době exportu. `job` = stav úlohy exportu (balík A3, RunTracker).
 */
export type ExportRecord = {
  id: string;
  what: "model" | "drawing" | "sketch";
  format: string;
  file: string;
  modelRev: string;
  sig: string;
  at: string;
  /** BD28-15: otisk tolerancí a barevné tabulky, ze kterých soubor vznikl */
  spec?: string;
  /** otisk údajů dílu / kusovníku (název, číslo, materiál, druh položky) – jen výkres a CSV kusovníku, které je nesou */
  data?: string;
  sheets?: string[];
  /** BD28-17: z čeho soubor vznikl (skica, rozvin) a příkaz, který ho vytvoří znovu; bez příkazu ho musí zadat člověk */
  src?: { name: string; cmd?: string };
  /** otisk obsahu listů v souboru (R26-03): list upravený po exportu = soubor je starší než výkres; starší záznamy ho nemají */
  sheetSig?: string;
  rev?: string;
  /** soubor nese písmeno revize listu vydaného z jiné revize modelu (export zastaralého vydaného listu) */
  revStale?: boolean;
  /**
   * úloha exportu (vlna 22, bod 22h – trvalý záznam v dokumentu, ne jen v relaci): id, stav, celkový čas, časy fází, kontrola
   * zpětným načtením (engine/export-job.ts)
   */
  job?: ExportJobRecord;
};
/** neúspěšný / zrušený export (bod 22h kolo 7): soubor nevznikl; `phase` = fáze úlohy, ve které skončila (model / convert / verify / write) */
export type ExportFailRecord = { id: string; format: string; file?: string; state: "error" | "cancelled"; phase?: string; error: string; modelRev: string; at: string; ms?: number };
/** záznam úlohy exportu v dokumentu (bod 22h): stav, čas, fáze a výsledek kontroly – zůstane s dokumentem i po zavření relace */
export type ExportJobRecord = { id?: string; state?: string; ms?: number; phases?: { phase: string; ms: number }[]; check?: { ok: boolean; text: string; unchecked?: boolean; sha256?: string } };

// ---------------- vazby sestavy ----------------

export type MateType = "mate" | "flush" | "concentric" | "distance" | "angle" | "parallel" | "fixed"
  // pokročilé a mechanické vazby (cad/mates-kin.ts) – řeší je i globální řešič stupňů volnosti
  | "perpendicular" | "tangent" | "coincident" | "symmetric" | "width" | "path" | "slot" | "hinge" | "lock" | "limitDistance" | "limitAngle"
  | "gear" | "rack" | "screw" | "cam" | "universal";
/**
 * Odkaz na plochu komponenty nejvyšší úrovně; `leaf` = cesta listu („a/b“) u podsestav, `face` = index plochy v dílu (−1 = doplní se automaticky podle `radius`).
 * `ent` = druh entity: bez hodnoty plocha, „edge“ = hrana (index hrany), „vertex“ = vrchol (index vrcholu).
 */
export type MateRef = { compId: string; leaf?: string; face: number; radius?: number; ent?: "edge" | "vertex"; lost?: LostRef };
/**
 * Ztracená reference vazby (vlna 22, bod 20): plocha / hrana / vrchol, který po změně historie dílu v dílu není, nebo odpovídá víc
 * entitám – otisk původní entity v souřadnicích dílu (`why`: none = nic, ambiguous = víc kandidátů, unknown = původní geometrie
 * není známa, gone = díl v podsestavě zmizel). Vazba s ní se neřeší (komponenta se nehýbe, stav „lost“), dokud uživatel entitu
 * nevybere znovu (`sestava vazba N plocha …`, panel Vazby); `face` drží původní číslo jen pro text. cad/mate-remap.ts
 */
/** `box` = obálka roviny (min, max) v souřadnicích dílu – překryv při přečíslování (cad/mate-remap.ts, vlna 22 kolo 6) */
export type LostRef = { kind: string; origin: Vec3; normal: Vec3; radius?: number; area?: number; length?: number; pts?: Vec3[]; box?: [Vec3, Vec3]; why: "none" | "ambiguous" | "unknown" | "gone" };
/**
 * Trvalá vazba sestavy – řeší se postupně při každé změně (viz cad/mates.ts). `a` = pohyblivá komponenta, `b` = cíl.
 * `c`, `d` = další odkazy (Symetricky: rovina souměrnosti; Šířka: druhá plocha jazýčku / drážky; Drážka: druhý konec; Závěs: dosedací roviny).
 * `value` = hodnota (Vzdálenost mm, Úhel °, Ozubení převodový poměr, Šroub stoupání mm, Hřeben dráha na otáčku mm, Drážka poloha mm);
 * `min` / `max` = meze; `phase` = výchozí stav stupňů volnosti zachycený při prvním řešení (úhly °, posuvy mm); `rel` = poloha A vůči B (Zámek).
 */
export type Mate = {
  id: string; type: MateType; a: MateRef; b: MateRef; value?: number; flip?: boolean; center?: boolean; suppressed?: boolean; name?: string;
  c?: MateRef; d?: MateRef; min?: number; max?: number; phase?: number[]; rel?: Placement;
  /**
   * preferovaná strana meze (Mez vzdálenosti, Mez úhlu, Drážka bez polohy; vlna 22, bod 2): kinematika i statický přepočet drží díl
   * u této meze, když ho vazby neurčují – nikdy proti pevné vazbě, ukotvení, kontaktu ani pohonu motoru (cad/motion-quasi.ts)
   */
  prefer?: "min" | "max";
  /** druh soukolí vazby Ozubení (KT28-15): podle něj se hlídá smysl otáčení (cad/w28pohyb/gear-sense.ts); „other“ = nekontrolovat */
  wheels?: "external" | "internal" | "chain" | "belt" | "other";
};
/**
 * Motor pohybové studie: rotační (° na vazbě Souosost / Závěs / Šroub) nebo lineární (mm na vazbě Vzdálenost / Drážka / Dráha / Souosost).
 * `from` / `to`: u vazby Vzdálenost a Drážky s polohou hodnota vazby (absolutní), jinak posuv / natočení od výchozí polohy. `speed` bez
 * `ranged` = od `from` rychlostí bez konce (znaménko = směr, `to` se nepoužije); s `ranged` (vlna 22) = rozsah × rychlost: z `from`
 * na `to` rychlostí |speed|, tam motor stojí (doba |to − from| / rychlost). Jediný výklad všech tvarů: cad/motor-model.ts `motorKeys`.
 */
export type MotionMotor = { id: string; kind: "rotary" | "linear"; mate: string; from: number; to: number; /** rychlost: ot/min (rotační) / mm/s (lineární) */ speed?: number; /** rozsah × rychlost: dojede na `to` a stojí */ ranged?: true; /** tam a zpět: od → do → od sinusově (výstředníkový lis) */ back?: boolean; /** chování, když hodnotě brání mez / doraz / pevná vazba (vlna 22, bod 8): „stop“ (výchozí) = motor stojí na poslední dosažitelné hodnotě, „error“ = krok je neplatný a zůstává poslední platná poloha */ atLimit?: "stop" | "error"; /** navazující úseky za `from` (vlna 22, bod 3): kam + za jak dlouho / jak rychle; `to` = konec posledního úseku */ legs?: MotionLeg[]; /** klíčové polohy s časem [s] od začátku motoru (první = `from` v čase 0) */ keys?: { t: number; v: number }[]; /** časové okno [s] studie: motor začne v `t0`, úseky bez času vyplní okno do `t1` */ window?: { t0?: number; t1?: number }; /** fáze studie (id): motor začne v okamžiku, kdy fáze začne (polohové okno přes podmínku fáze) */ phase?: string };
/** úsek motoru: kam (hodnota) a za jak dlouho (`time` [s]) nebo jak rychle (`speed`, mm/s | °/s); stejná hodnota s časem = prodleva */
export type MotionLeg = { to: number; time?: number; speed?: number; ease?: "linear" | "sine" };
/**
 * Podmínka fáze studie (vlna 22, bod 3; procesní události C3 použijí tutéž): čas `t` [s] (od začátku studie), hodnota vazby `mate`
 * (id; Vzdálenost / Drážka s polohou = hodnota vazby, jinak posuv / natočení od výchozí polohy) nebo hodnota motoru `motor` (id).
 */
export type MotionCond = { t: number } | { mate: string; op: "<=" | ">="; value: number } | { motor: string; op: "<=" | ">="; value: number };
/**
 * Fáze pohybové studie (cad/motion-phases.ts): začne podmínkou `start` (první fáze v t = 0), trvá do začátku další. Od začátku fáze
 * platí její vazby (`enable` = zapnout – zachytí nynější polohu, `suppress` = potlačit) a režim; motory s `phase` = id začnou s ní.
 */
export type MotionPhase = { id: string; name: string; start?: MotionCond; enable?: string[]; suppress?: string[]; mode?: "kinematic" | "quasistatic" | "dynamic" };
/**
 * Vůle a spojitost kontroly v pohybové studii (vlna 22, bod 6 – cad/motion-clearance.ts): `pairs` = sledované dvojice komponent
 * nejvyšší úrovně (id) nebo „moving“ = pohyblivé vůči ostatním; `limit` [mm] = nejmenší přípustná vůle (pod ní ⚠ clash.clearance);
 * `refine` = zjemnění kroků u kontaktu a spojitá kontrola kolizí mezi kroky (výchozí zapnuto; false = jen diskrétně v krocích,
 * výsledek to výslovně uvádí).
 */
export type MotionClearance = { pairs?: { a: string; b: string }[] | "moving"; limit?: number; refine?: boolean; /** Q-P1 (w24r4): pevná mez zjemnění – nejvyšší hloubka půlení úseku (6 = 1/64 kroku); bez pevné meze automaticky podle meze posunu (w24r11) */ depth?: number; /** Q-P1: pevná mez – nejvýš tolik mezipoloh za studii (s pevnou hloubkou výchozí max(64, 4 × kroků)) */ budget?: number };
/**
 * Procesní operace pohybové studie (vlna 22, bod 4 – cad/motion-process.ts, jádro cad/process-kernel.ts): nástroj `tool` při průchodu
 * obrobkem `target` (id komponent nejvyšší úrovně; obrobek = díl) postupně odebírá objem – `cut` = střih / děrování (po prostřižení
 * se oddělí odpad), `imprint` = otisk / ražení do hloubky `depth` [mm]. `depth` u střihu = nástřih jen do hloubky. Začátek `at`:
 * podmínka studie (čas, hodnota motoru, hodnota vazby poháněné motorem) nebo začátek fáze (`phase` = id); bez podmínky = od dotyku.
 * `scrap` = poloha odpadu: „fall“ (s nástrojem, pak volný pád – výchozí), „tool“ (drží na nástroji), „stay“ (zůstane, kde se oddělil).
 * Geometrická aproximace (booleovské odebrání objemu), ne simulace materiálu – výsledek je odvozený výsledek studie.
 */
export type ProcessOp = { id: string; kind: "cut" | "imprint"; tool: string; target: string; depth?: number; at?: MotionCond | { phase: string }; scrap?: "fall" | "tool" | "stay"; name?: string };
/** Pohybová studie uložená v sestavě (cad/motion.ts): motory, délka [s], počet kroků, kontrola kolizí, stopa bodu komponenty. */
export type MotionStudy = { motors: MotionMotor[]; duration: number; steps: number; /** KT28-13: co má z pohybu vyjít */ check?: MotionCheck[]; /** doklad ověření (platí jen pro svůj otisk) */ proof?: MotionProof; collisions?: boolean; /** N22-04: kolize jen ve skupině – vybrané komponenty, vazbami spojené díly se doplní (cad/w26pohyb/motion-group.ts) */ group?: string[]; trace?: { compId: string; point: Vec3 }; loop?: boolean; /** režim studie (vlna 22, cad/motion-mode.ts): kinematika (polohy jen z vazeb), kvazistatika (rovnováha pružin a kontaktů v každém kroku), dynamika (cad/motion-dynamic.ts); nezadáno = automaticky (kvazistatika, když pružina dosedá na pohyblivou komponentu, jinak kinematika) */ mode?: "kinematic" | "quasistatic" | "dynamic"; dyn?: MotionDynamic; /** fáze studie v pořadí (vlna 22, bod 3): nájezd, sevření, zdvih, návrat … v jedné časové ose */ phases?: MotionPhase[]; /** vůle a spojitá kontrola (vlna 22, bod 6) */ clearance?: MotionClearance; /** procesní vrstva (vlna 22, bod 4 – cad/motion-process.ts): střih / otisk řízený pohybem, výsledek je odvozený (dokument se nemění) */ process?: ProcessOp[] } & MotionStudyViews;
/** kritérium pohybu: zdvih [mm] (vzdálenost krajních poloh) nebo celkové natočení [°] dílu */
export type MotionCheck = { comp: string; kind: "stroke" | "turn"; value: number; tol: number };
/** doklad ověření studie (cad/w28pohyb/motion-proof.ts) */
export type MotionProof = {
  sig: string;
  state: "ok" | "fail" | "unchecked";
  verdict: "ok" | "mates-ok" | "warn" | "conflict" | "clash";
  checks: (MotionCheck & { name: string; got: number; ok: boolean })[];
  mate: { dev: number; unit: "mm" | "°"; name: string };
  step: { diff: number; tol: number; comp: string; same: number };
  /** relativní změna energie dynamiky bez motorů */
  energy?: number;
};
/**
 * Pracovní prostředí přehrávání (vlna 22, bod 14 – cad/motion-views.ts): uložené pohledy studie (kamera + rovina řezu), aktivní
 * pohled, nastavení posledního exportu videa (bod 13 – cad/motion-video.ts) a anotací. Jen zobrazení – výsledek studie neovlivní.
 */
export type MotionStudyViews = { views?: MotionView[]; /** id aktivního pohledu (přehrávání, export) */ view?: string; video?: MotionVideoSettings; annot?: MotionAnnotSettings };
/** Uložený pohled studie: kamera (nezávislá na WebGL / softwarovém náhledu) a jedna rovina řezu (null = bez řezu). */
export type MotionView = { id: string; name: string; camera?: StudyCamera; section?: StudySection | null };
/** Kamera pohledu: pojmenovaný směr nebo směr od cíle ke kameře, cíl a viditelná výška [mm]; co chybí, doplní přizpůsobení modelu. */
export type StudyCamera = { view?: "iso" | "front" | "back" | "top" | "bottom" | "left" | "right"; dir?: Vec3; target?: Vec3; height?: number };
/** Rovina řezu pohledu (shodná se stavem řezu 3D okna, cad/section-plane.ts SectionState). */
export type StudySection = { axis: "X" | "Y" | "Z"; offset: number; flip: boolean; normal?: Vec3; origin?: Vec3 };
/** Volby exportu videa / snímků: rychlost (1 = skutečná), FPS, ruční délka [s], pohledy (víc = synchronní dlaždice), anotace. */
export type MotionVideoSettings = { speed?: number; fps?: number; seconds?: number; views?: string[]; annot?: boolean };
/** Anotace aktuální polohy (v okně i v exportu): vypnuté, nebo skryté řádky. */
export type MotionAnnotSettings = { off?: boolean; hide?: ("t" | "step" | "motors" | "clearance" | "cut")[] };
/**
 * Dynamika pohybové studie (cad/motion-dynamic.ts): integrační krok [s], gravitace (směr; null = vypnutá, chybí = −Z), viskózní tlumení
 * pružin [N·s/mm], součinitel odrazu na dorazech (0–1), ručně zadané hmotnosti komponent [kg] a síly / momenty na vazbách.
 */
export type MotionDynamic = { dt: number; gravity?: Vec3 | null; damping?: number; restitution?: number; masses?: Record<string, number>; loads?: MotionLoad[]; /** počet zaznamenaných snímků (výchozí 400) */ frames?: number };
/** Síla [N] / moment [N·m] na vazbě: kladná hodnota zvětšuje hodnotu vazby (vzdálenost, posuv, natočení A vůči B). */
/**
 * Pravidlo kontroly kolizí (vlna 22, bod 5 – jeden model pro pracovní kontakt i pro procesní vrstvu): `a` / `b` = cesty id
 * komponent (komponenta nejvyšší úrovně nebo díl v podsestavě; bez `b` = s čímkoli). `work` = pracovní kontakt (nástroj × plech)
 * v okně operace → ℹ `clash.work` místo ⚠; `thread` = šroub v jádrové díře bez prvku závitu je závitový záběr. Okno `when`:
 * kroky pohybové studie `steps`, nebo hodnota motoru vazby `mate` v rozsahu `from`–`to` (staticky hodnota vazby v dokumentu);
 * bez okna platí vždy.
 */
export type ClashRule = {
  id: string;
  kind: "work" | "thread";
  a: string[];
  b?: string[];
  when?: { steps?: [number, number]; /** počet kroků studie, ke kterému `steps` patří (vlna 27) */ of?: number; mate?: string; from?: number; to?: number };
  note?: string;
};
export type MotionLoad = { mate: string; kind: "force" | "torque"; value: number };
