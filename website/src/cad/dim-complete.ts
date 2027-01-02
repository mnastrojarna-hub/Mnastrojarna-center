/**
 * Kontrola kót pro výrobní úplnost (vlna 22, bod 18) – čisté funkce bez jádra, stejné v prohlížeči i v CLI.
 *
 * Dosavadní „Kontrola kót“ (dim-check.ts) porovnávala čísla: očekávané velikosti z parametrů prvků proti textům kót na listu.
 * Tím chtěla výšku pomocného řezného tělesa, nehlídala polohy prvků a jedna kóta „Ø8“ splnila dvě díry. Tady:
 *
 * - **co se očekává** – z VÝSLEDNÉHO dílu: celkové rozměry; velikost i POLOHA děr (po skupinách stejných děr s počtem „n×“),
 *   odebraných kvádrů / válců (kapsy, okna, drážky) a obrysů skic na základních rovinách; tělesa spotřebovaná
 *   `sloučit … odebrat | průnik` (pomocná, nástrojová) se nekótují – jejich odebrání se kontroluje jako tvar v dílu
 *   (`auxInfo`, dim-check.ts); ostatní velikosti jako dřív z parametrů prvků (`expectedDims`);
 * - **jak se páruje** – kóta → prvek PODLE GEOMETRIE: koncové body kóty v souřadnicích pohledu → osa modelu a souřadnice;
 *   poloha je okótovaná, když některá délková kóta téže osy končí na souřadnici prvku (a není to jen jeho velikost), když
 *   osa souměrnosti prochází středem prvku, nebo když je díra v tabulce děr; průměr / popis díry podle středu kružnice;
 *   hloubka díry jen z popisu díry („↧10“, „hl. 10“) nebo z kóty podél osy díry od vstupu; kóty zapečené v pohledu
 *   (volba Auto / jen celkové) jen hodnotou a polohy pak „nezkontrolováno“;
 * - **funkční prvky a základny** vyznačené v modelu (`CadDoc.functional`, příkazy `funkční` / `základna`): velikost, poloha
 *   (od základny na téže ose) a tolerance na kótě (shoda s předepsanou); přesná tolerance na nefunkčním rozměru = ℹ;
 * - **výsledek nikdy neříká „kompletní“ ani „všech N“** – říká, co se zkontrolovalo (velikosti a/b, polohy c/d), co chybí
 *   a co se nekontroluje.
 */
import { wallHolesThrough } from "./w28klikani/through-wall";
import { holesFromMouth } from "./w28hlaseni/hole-mouth";
import { drillDir } from "./w25a21e/hole-side";
import { PointIndex } from "./w28rychlost/axis-index";
import { usedSketch } from "./w28profil/chosen";
import { undercuts, withoutUndercuts } from "./w26vykres/undercut";
import { dimTextHidesValue } from "./drawing-notes-rules";
import { getLang, tr } from "./i18n";
import { dimLook } from "./w27vykres/dim-look";
import { auxInfo, countOf, expectedDims, presentDims, type DimKind } from "./dim-check";
import { placementOf } from "./placements";
import { threadOfFeature } from "./thread-spec";
import { planeBasis, threadByName, threadLabel, toWorld } from "./defaults";
import { modelRev } from "./engine/result-key";
import { BAKED_POS, brepMatch, brepRequirements, coaxPcdMatch, facesText, featureNames, holeInBody, hostFrom, replacedByBrep, viewForAxis, type BrepGeom, type BrepRef } from "./dim-brep";
import { hexagons } from "./w27vykres/hexagon";
import { ballSuggestions } from "./w28audit/round-reqs";
import { freeAxes, docNoteTexts, setbackFeatures, setbackLabel, setbackPatches, setbackText, shapeByModelNoted, sheetSetbackValues, sheetTextsOf, splitFreeform } from "./dim-freeform";
import { dimAffixes, dimShownText, fmtDimTol, isAuxDim, shopReading } from "./dim-tol";
import { angFactOf, angLabel, angMatch, angNoViewWhy, angNominal, angSuggest, angViews, type AngFact, type AngReq } from "./dim-angles";
import { groupAngles, groupFacesText, type LeftFace } from "./w26pohyb/hole-groups";
import { textCallout, textMatch } from "./w28motor/text-req";
import type { GCyl, GText, PartGeom } from "./drawing-dims-geom";
import { circularRings, ringMatch, ringSuggest, type RingProfile } from "./dim-pattern";
import { visibleBoxSpan } from "./dim-visible";
import { labelHasAngle, pcdAngled } from "./w25a21/pcd-angle";
import { reliefPositions } from "./w25pravda18/open-relief";
import type { CadDoc, DetailDimRef, DrawingAnnotation, Feature, FunctionalMark, SketchEntity, Vec2, Vec3 } from "./types";
import { cutRing } from "./w28hlaseni/cut-ring";
import { roundCentre, roundOverall } from "./w28hlaseni/round-overall";
import { shaftThread, type ShaftThread } from "./w28hlaseni/shaft-thread";
import { annRef } from "./w25e/ann-ids"; // vlna 25 kolo 5: stálá id kót

/* ───────────────────────── typy ───────────────────────── */

/** pohled výkresu, jak ho kontrola potřebuje (PlacedView z drawing.ts) */
export type CheckView = { key: string; x0: number; y0: number; w: number; h: number; cam?: { d: Vec3; x: Vec3 }; brk?: unknown; /** měřítko pohledu (mm listu / mm modelu) – poloha kótovací čáry z odsazení */ s?: number; /** hrany pohledu (souřadnice `projQ`, `hidden` = čárkovaná) – návrh kóty v pohledu, kde je prvek vidět (R4O1-16) */ ents?: readonly CheckEnt[] };
/** hrana pohledu pro výběr pohledu návrhu kóty (ViewEnt z drawing.ts: úsečka a–b, oblouk se středem c a poloměrem r) */
export type CheckEnt = { t: string; hidden?: boolean; a?: Vec2; b?: Vec2; c?: Vec2; r?: number };
/** řádek tabulky děr (HoleRow z drawing.ts) – střed v souřadnicích pohledu */
export type CheckHoleRow = { c: Vec2; view: string; d: number; /** celý popis díry v tabulce (RZ28-06) */ text?: string };

export type ReqStatus = "ok" | "missing" | "partial" | "unchecked";
export type DimReq = {
  /** stálý klíč položky (pro GUI a „výkres doplnit kóty“) */
  id: string;
  kind: "size" | "pos";
  /** popisek pro člověka: „30 (Kvádr 2)“, „poloha Díra 1 – X 15“ */
  label: string;
  /** prvek / zdroj („celkové rozměry“) */
  source: string;
  featureId?: string;
  dim: DimKind;
  value: number;
  /** osa modelu (0 = X, 1 = Y, 2 = Z) velikosti / polohy */
  axis?: 0 | 1 | 2;
  /** velikost: interval na ose (souřadnice modelu) */
  span?: [number, number];
  /** návrh kóty polohy (dokótovat, „Doplnit“): od této souřadnice – dno drážky na čepu od protilehlé povrchové přímky čepu (d − t1, OPP1-14) */
  from?: number;
  /** vlna 26 (V26-07): poloha vstupu šikmé díry – na rotačním dílu se kótuje od osy dílu (dim-brep.ts hostFrom) */
  skew?: true;
  /**
   * poloha osy souosé s obalovým vnějším válcem: id položky jeho Ø – kóta toho Ø osu určuje (souosost, OPP1-17 / OPP1-23);
   * celkový rozměr napříč osou obalového Ø (vlna 24, kolo 6 – vd1): splněn kótou toho Ø (rozměr jednou)
   */
  coax?: string;
  /** poloha středu kružnice skici (vysunutý otvor / nálitek) – souřadnice na ose obalového Ø je dána souměrností jako u díry (vlna 27) */
  round?: boolean;
  /** velikost drážky: interval středů koncových oblouků – vzdálenost středů je rovnocenná celkové délce (OPP1-14) */
  ctc?: [number, number];
  /**
   * velikost mezi dvěma hranami prvku (šířka / délka kapsy, výřezu, obrysu skici – RES6-VD2-KAPSA): kóta musí vést přes OBĚ hrany
   * `span` (ne jen končit na jedné – polohová kóta se shodnou hodnotou velikost nesplní), nebo obě hrany spojí řetěz kót
   * (navzájem, nebo každou se základnou / krajem dílu – souřadnicové kótování; dim-brep.ts brepMatch)
   */
  chain?: boolean;
  /** šířka drážky: i R / Ø koncového oblouku (středy oblouků, osa, poloměr = polovina šířky); oblouky pak nejsou zaoblení „n× R“ */
  arcEnds?: { centers: Vec3[]; dir: Vec3; r: number };
  /** velikost: body na obou hranách (návrh kóty, když hrany nejsou proti sobě – obecný obrys) */
  ends?: [Vec3, Vec3];
  /** poloha: souřadnice, na které může kóta končit (hrany / střed prvku) */
  at?: number[];
  /** bod prvku (pro návrh kóty „Přidat kótu“) */
  point?: Vec3;
  /** díry skupiny: středy (všechny výskyty), osa, poloměr, počet */
  holes?: { centers: Vec3[]; dir: Vec3; /** směr vrtání první díry skupiny (hloubka od vstupu) */ into?: Vec3; /** zadání díry skupiny – úplný popis „2× M14×1,25-6H ↧19“ */ spec?: HoleF; /** N21-02: osa každé díry, když se osy skupiny liší (šikmé díry na kružnici); `dir` = osa první */ dirs?: Vec3[]; r: number; n: number; depth?: number; entry?: number[]; /** všechny polohy děr skupiny jsou známé (čísla, ne odkazy) */ exact: boolean };
  /**
   * poloha výchozí díry kruhového pole na ose `axis`, když díra leží na přímce středem pole rovnoběžné s touto osou:
   * souřadnici dává roztečná kružnice Ø `d` se středem `center` (osa pole ∥ `dir`) spolu s polohou středu na téže ose
   */
  pcd?: {
    center: Vec3;
    d: number;
    dir: Vec3;
    /** vlna 25 kolo 5 (A15): natočená výchozí díra pole – úhel od osy v rozteči pole (w25a21/pcd-angle.ts) */
    ang?: number;
    /** vlna 25 kolo 5 (A15): střed pole leží na ose obrysu dílu – určuje ho obrys */
    partAxis?: boolean;
    /** řada `n` odebraných válců rovnoměrně na kružnici – popis nese i počet (w28hlaseni/cut-ring.ts) */
    n?: number;
  };
  /**
   * poloha díry: osa díry (osa modelu `ka`), poloměr a rozsah osy v dílu – kóta polohy platí jen, když její pomocná čára vede
   * na osu díry (bod kóty na kružnici / středu díry, nebo na čáře osy v pohledu z boku), ne libovolná kóta se shodnou
   * souřadnicí jinde na listu (vlna 22, bod 18, kolo 6)
   */
  hole?: { ka: 0 | 1 | 2; r: number; lo: number; hi: number; /** jiné díry (střed, poloměr) se stejnou souřadnicí na ose polohy – na téže osové čáře */ peers?: { c: Vec3; r: number }[] };
  /** jen hodnotou (bez geometrie) – dosavadní kontrola */
  byValue?: boolean;
  /**
   * kde položku hodnotou kótovat (vlna 24, stopa d): další rozměr díry (zahloubení – průměr, hloubka) na ose díry `c` ∥ `dir`
   * se vstupem `entry` na ose díry; párování zůstává hodnotou, slouží jen návrhu kóty (`výkres dokótovat`, „Doplnit“)
   */
  /** `into` = směr vrtání první díry (osa `dir` neříká, ze které strany se vrtá) */
  hint?: { c: Vec3; dir: Vec3; entry?: number; into?: Vec3 };
  /** středy děr skupiny: rozměr zahloubení může být i v popisu díry v tabulce děr */
  rows?: Vec3[];
  /** vnější závit na čepu: kde a jak označení kótovat (w28hlaseni/shaft-thread.ts) */
  shaft?: ShaftThread;
  functional?: boolean;
  /** předepsaná tolerance funkčního prvku */
  tol?: string;
  /** základna na ose polohy funkčního prvku */
  datum?: { label: string; c: number };
  status: ReqStatus;
  /** kolik kusů je na listu (skupina děr) */
  have?: number;
  /** podrobnost: „na listu 1× z 2×“, „chybí poloha od základny A“ */
  why?: string;
  /** N21-02: plochy téhož průměru mimo tuto skupinu a proč */
  left?: LeftFace[];
  /** tolerance kót, které položku splňují ("" = bez tolerance) */
  tols?: string[];
  /** id poznámek listu (kót, popisů), které položku splnily – R9c: polohová tolerance ⌖ platí jen pro skupinu, ke které je připojená */
  anns?: string[];
  /** funkční položka: stav tolerance */
  tolState?: "ok" | "missing" | "differs";
  /** R8 (vlna 24): položka z výsledného tělesa – plochy B-repu (F = index + 1) a druh (cad/dim-brep.ts) */
  entity?: BrepRef;
  /** geometrie ploch položky z tělesa (párování kóty s plochou) */
  brepGeom?: BrepGeom;
  /** úsek, jehož uložení se liší od stejného Ø jinde na dílu – kóta musí vést z něj (w28vety/fit-of-face.ts) */
  alone?: true;
  /** pohled, kde položku kótovat (výpis „chybí …“, návrh kóty) */
  view?: string;
  /** úhlová položka (M1-18): osa šikmé díry, šikmá rovina, kužel – kóta úhlu s ramenem na prvku (cad/dim-angles.ts) */
  ang?: AngReq;
  /**
   * poloha šikmé roviny (M1-18): souřadnice `c` na ose `k` rohu stopy roviny (uvnitř dílu; `o` = druhá souřadnice rohu) – určená,
   * když ji kóty spojí se základnou (jako poloha roviny z tělesa); stačí jeden roh
   */
  /** rovina šikmé plochy položky polohy (souměrnost úhlů, MO28-36) */
  obl?: { p: Vec3; n: Vec3 };
  oblPos?: { k: 0 | 1 | 2; c: number; o: { k: 0 | 1 | 2; c: number } }[];
  /** průměr konce kužele (M1-18): střed konce na ose, osa, poloměr – návrh kóty „Ø“ přes površky v pohledu kolmém na osu */
  coneEnd?: { c: Vec3; dir: Vec3; r: number };
  /** kulová plocha: text popisu „8× SR4,125“ (w28audit/round-reqs.ts) */
  ball?: string;
  /** nápis na dílu: splní ho popis s textem, výškou písma a hloubkou (w28motor/text-req.ts) */
  textMark?: GText;
  /** Ø prolisu plechu (R4O1-10): středy kružnic Ø na ploše plechu (všechny prolisy prvku), osa – kóta / popis Ø na prolisu, ne hodnotou kdekoli */
  form?: { centers: Vec3[]; dir: Vec3; r: number };
  /**
   * úhel šikmé plochy / kužele určený i délkami (R4O1-11, ISO 129-1 – alternativní okótování): sada je splněná, když jsou
   * všechny souřadnice `coords` (rohy stopy plochy, konce kužele) kótami spojené se základnou / krajem dílu a položky `reqs`
   * (průměry konců kužele) splněné; stačí jedna sada
   */
  angAlt?: { coords: { k: number; c: number }[]; reqs?: string[] }[];
  /** úhel je odvozený (30,96°) a rohy stopy mají okrouhlé délky – kótují se délky (cad/w27vykres/angle-or-length.ts) */
  byLen?: { k: 0 | 1 | 2; c: number; o: { k: 0 | 1 | 2; c: number } }[];
  /** úhel je určen délkami (R4O1-11) – je-li na listu i úhlová kóta bez závorky, je rozměr předurčen (R18b ⚠) */
  byLengths?: boolean;
  /**
   * zaoblení se setbackem (vlna 24, kolo 12 – INT3-SETBACK-LIST): tvar rohových přechodů určuje parametr setback – položku
   * splní text s hodnotou na listu („12× R3, setback 6“ v popisu zaoblení, poznámka); plochy přechodů tělesa (indexy)
   */
  setback?: { values: number[]; radii: number[]; faces: number[] };
  /** kruhové pole tvarového prvku (vlna 25 – A15-DIM, cad/dim-pattern.ts): natočené výskyty určuje popis „n× … rovnoměrně“ se šipkou na výskyt */
  pattern?: { n: number; c: Vec3; dir: Vec3; text: string; boxes: [Vec3, Vec3][]; faces: number[]; profile?: RingProfile };
};
export type DimCompleteResult = {
  items: DimReq[];
  size: { ok: number; total: number };
  pos: { ok: number; total: number };
  /** pomocná (nástrojová) tělesa – nekótují se */
  aux: { name: string; op: "cut" | "intersect"; features: string[] }[];
  /** co se nekontrolovalo (lidsky) */
  unchecked: string[];
  /** kóty zapečené v pohledu (Auto / jen celkové) – polohy nejdou ověřit */
  baked: boolean;
  /** R8 (vlna 24): položky odvozené z výsledného tělesa (B-rep listu); false = jen z historie prvků (bez výtahu tělesa) */
  brep?: boolean;
  /** R13: kóty s ručně přepsaným textem – na listu jsou, jako přítomné se nepočítají */
  overridden?: { ann: string; text: string }[];
  /** R4O1-11: úhel na listu kótou úhlu i délkami (předurčený rozměr bez závorky – R18b ⚠): položka, kóta úhlu */
  overdet?: { item: string; label: string; ann: string }[];
  /** R4O1-16: kóty / popisy na skryté hraně, která je v protilehlém pohledu listu viditelná (⚠): kóta, pohled, protilehlý pohled */
  hidden?: { ann: string; view: string; alt: string }[];
  /**
   * obecné plochy volného tvaru, které na listu nic neurčuje (vlna 24, kolo 12 – R21): plochy tělesa, plocha [mm²], na listu
   * je poznámka „tvar dle 3D modelu“ (`noted`) – bez ní ⚠ otevřený bod a výstup PRACOVNÍ (drawing-dimcheck.ts)
   */
  freeform?: { faces: number[]; area: number; noted: boolean };
  tol: {
    /** vyznačené funkční prvky (+ funkční rozměry listu) */
    marked: number;
    ok: number;
    missing: DimReq[];
    /** přesná tolerance na rozměru, který není funkční (přetolerování – ℹ) */
    over: { ann: string; label: string; tol: string }[];
    /** označené plochy / základny ze starší revize modelu – nekontrolují se (nezkontrolováno, označit znovu) */
    stale?: number;
  };
};

/* ───────────────────────── vektory a čísla ───────────────────────── */

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const AXN = ["X", "Y", "Z"] as const;
const fmt = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const tolOf = (v: number) => Math.max(0.01, Math.abs(v) * 1e-4);
const eq = (a: number, b: number) => Math.abs(a - b) <= tolOf(Math.max(Math.abs(a), Math.abs(b)));
/** osa souřadnic, se kterou je vektor rovnoběžný (±), jinak null */
export function axisOf(v: Vec3): { k: 0 | 1 | 2; s: 1 | -1 } | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0) as 0 | 1 | 2;
  return Math.abs(v[k]) > 0.999 ? { k, s: v[k] > 0 ? 1 : -1 } : null;
}
export const upOf = (c: { d: Vec3; x: Vec3 }) => cross(c.d, c.x);
/** bod modelu → souřadnice pohledu (SVG, y dolů – jako drawing.ts `proj`) */
export const projQ = (c: { d: Vec3; x: Vec3 }, p: Vec3): Vec2 => [dot(p, c.x), -dot(p, upOf(c))];
const near2 = (a: Vec2, b: Vec2, t: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;

/* ───────────────────────── obálka z pohledů ───────────────────────── */

/** Skutečná obálka dílu (souřadnice modelu) z rozsahů pohledů (přerušené pohledy se přeskočí – jejich rozsah je zkrácený). */
export function viewsBbox(views: readonly CheckView[]): [Vec3, Vec3] | null {
  const lo: (number | null)[] = [null, null, null];
  const hi: (number | null)[] = [null, null, null];
  for (const v of views) {
    if (!v.cam || v.brk) continue;
    const ax = axisOf(v.cam.x);
    const up = axisOf(upOf(v.cam));
    if (ax && lo[ax.k] === null) {
      const r = ax.s > 0 ? [v.x0, v.x0 + v.w] : [-(v.x0 + v.w), -v.x0];
      lo[ax.k] = r[0];
      hi[ax.k] = r[1];
    }
    if (up && lo[up.k] === null) {
      const r = up.s > 0 ? [-(v.y0 + v.h), -v.y0] : [v.y0, v.y0 + v.h];
      lo[up.k] = r[0];
      hi[up.k] = r[1];
    }
  }
  if (lo.some((x) => x === null)) return null;
  // −0 z převrácené osy obrazu → 0
  return [lo.map((x) => (x as number) + 0) as Vec3, hi.map((x) => (x as number) + 0) as Vec3];
}

/* ───────────────────────── kóty na listu jako fakta ───────────────────────── */

/** délková kóta: osa modelu `k`, souřadnice konců `c1`, `c2`; `ko` = druhá osa v rovině pohledu a souřadnice konců na ní (`o1`, `o2`) – kde kóta leží */
export type LinFact = { i: number; k: 0 | 1 | 2; c1: number; c2: number; ko: 0 | 1 | 2 | null; o1: number; o2: number; /** souřadnice kótovací čáry na ose `ko` (kam vedou pomocné čáry; NaN = neznámá) */ line: number; tol: string; label: string; value: number; dia: boolean; ord: boolean; /** pomocná kóta v závorce (ISO 129-1) – informativní, polohu neurčuje (vlna 24, kolo 4) */ aux?: boolean };
export type CircFact = { i: number; view: string; cam: { d: Vec3; x: Vec3 }; c: Vec2; r?: number; tip?: Vec2; value: number; kind: DimKind; count: number; depth: number[]; tol: string; label: string; tags?: { c: Vec2; r: number }[] };
export type CenterFact = { k: 0 | 1 | 2; c: number };
/** popis sražení „2× 1×45°“ (popis s odkazem nebo kóta s příponou „×45°“): délka, úhel, kam míří */
export type ChamFact = { i: number; view: string; cam: { d: Vec3; x: Vec3 }; tip: Vec2; value: number; ang: number; count: number; tol: string; label: string };
/** kóta s ručně přepsaným textem (R13 – přepis není shoda): na listu je, ale jako přítomná se nepočítá */
export type OverriddenDim = { i: number; ann: string; text: string };
/** popis hloubky odebrání „↧8“ (kapsa, drážka – Chytré kóty u odebraného tvaru) v pohledu ve směru odebrání */
export type DepthFact = { i: number; view: string; cam: { d: Vec3; x: Vec3 }; tip: Vec2; value: number };
export type Facts = { lin: LinFact[]; circ: CircFact[]; centers: CenterFact[]; table: CheckHoleRow[]; texts: { kind: DimKind; value: number; text: string; count: number }[]; cham: ChamFact[]; overridden: OverriddenDim[]; depth: DepthFact[]; /** úhlové kóty (M1-18) */ ang: AngFact[] };

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s: string) => parseFloat(s.replace(",", "."));
/** tolerance zapsaná u kóty (přípona uživatele, nebo text kóty s ±/uložením) */
export function annTolerance(a: DrawingAnnotation): string {
  if (a.type === "callout") return a.tol?.trim() ?? "";
  if (a.type !== "dim") return "";
  if (a.tolerance) return fmtDimTol(a.tolerance); // R13: strukturované pole kóty (cad/dim-tol.ts)
  // přípona: stoupání závitu „×1,5“ na začátku a „)“ / „ (=90)“ na konci tvoří Chytré kóty – tolerance je mezi nimi
  let s = a.suffix ?? "";
  if (a.prefix === "M") s = s.replace(/^×\d+(?:[.,]\d+)?/, "");
  s = s.replace(/\)$/, "").replace(/ \(=[^()]*\)$/, "").trim();
  if (s) return s;
  return a.text && /[±+\-−]\s*\d|\b[A-Za-z]{1,2}\d{1,2}\b/.test(a.text) ? a.text.trim() : "";
}
/**
 * R13: kóta, jejíž hodnotu nahradil ručně zapsaný text s číslem („50“, „Ø30 H7“, „(120)“) – hodnota nepochází z modelu.
 * Text s „<>“ (hodnota z modelu + doplněk) přepisem není; text bez čísla řeší D2 (`dimTextHidesValue`).
 */
export function dimTextOverrides(a: DrawingAnnotation, value?: number): boolean {
  if (a.type !== "dim") return false;
  const t = (a.text ?? "").trim();
  // číslo i z číslic jiných písem / indexů / písmen podobných číslici („l2O“ – R4O1-3)
  if (t && !t.includes("<>") && /\d/.test(shopReading(t).s)) return true;
  // vlna 24, kolo 4 (R13): číslice v předponě / příponě / kolem „<>“ mění čtenou hodnotu („1“ + 20 = „120“, „800“, „1<>“)
  return dimAffixes(a, value).stray.length > 0;
}

/** měřená hodnota kóty z jejích bodů (bez pohledu – souřadnice poznámky jsou mm modelu); úhel neznámý → undefined */
function dimAnnValue(a: DrawingAnnotation): number | undefined {
  if (a.type !== "dim" || a.view === "sheet") return undefined;
  if (a.kind === "diameter") return 2 * a.r;
  if (a.kind === "radius") return a.r;
  if (a.kind === "angle" || !("a" in a)) return undefined;
  return a.kind === "horizontal" ? Math.abs(a.b[0] - a.a[0]) : a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
}

/** popis sražení: „1×45°“, „4× 0,5×45°“ (popis s odkazem) nebo délková kóta s příponou „×45°“ */
function chamFact(a: DrawingAnnotation, i: number, view: string, cam: { d: Vec3; x: Vec3 }): ChamFact | null {
  if (a.type === "callout") {
    const first = a.lines[0] ?? "";
    const m = new RegExp(`^\\s*(?:(\\d+)\\s*×\\s+)?${NUM}\\s*[×x]\\s*${NUM}\\s*°`).exec(first);
    if (!m) return null;
    return { i, view, cam, tip: a.tip, value: num(m[2]), ang: num(m[3]), count: m[1] ? Number(m[1]) : 1, tol: annTolerance(a), label: first.trim() };
  }
  if (a.type === "dim" && "a" in a && a.kind !== "angle") {
    const m = new RegExp(`^×\\s*${NUM}\\s*°`).exec((a.suffix ?? "").trim());
    if (!m) return null;
    const value = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
    const cnt = /^(\d+)\s*×\s/.exec(a.prefix ?? "");
    return { i, view, cam, tip: [(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2], value, ang: num(m[1]), count: cnt ? Number(cnt[1]) : 1, tol: "", label: `${fmt(value)}${a.suffix}` };
  }
  return null;
}

/** popisek kóty na listu (hodnota s předponou) – bez jádra */
function factLabel(a: DrawingAnnotation, value: number): string {
  if (a.type === "callout") return a.lines.join(" ");
  if (a.type !== "dim") return "";
  return a.text?.trim() || `${a.prefix && !/^\d+× $/.test(a.prefix) && a.prefix !== "(" ? a.prefix : ""}${fmt(value)}`;
}

/** Fakta kót listu: délkové kóty (osa modelu + souřadnice konců), kružnice a popisy (střed v pohledu), osy souměrnosti, tabulka děr. */
export function sheetFacts(views: readonly CheckView[], anns: readonly DrawingAnnotation[], holeRows: readonly CheckHoleRow[] = [], bakedTexts: readonly { s: string; layer?: string }[] = []): Facts {
  const f: Facts = { lin: [], circ: [], centers: [], table: holeRows.map((r) => ({ c: r.c, view: r.view, d: r.d, ...(r.text ? { text: r.text } : {}) })), texts: [], cham: [], overridden: [], depth: [], ang: [] };
  anns.forEach((a0, i) => {
    // kóta v detailu je kóta dílu: měří se body v pohledu, ze kterého je detail (vlna 26, V26-02) – jinak by se rozměr
    // přesunutý do detailu hlásil jako chybějící a „dokótovat“ by ho přidalo do nahuštěného pohledu znovu
    const det = a0.type === "dim" && "a" in a0 && (a0.kind === "horizontal" || a0.kind === "vertical" || a0.kind === "angle") ? (a0 as { det?: DetailDimRef }).det : undefined;
    const a = det ? ({ ...a0, view: det.view, a: det.p1, b: det.p2, ...(det.q1 && det.q2 ? { a2: det.q1, b2: det.q2 } : {}) } as DrawingAnnotation) : a0;
    const v = views.find((x) => x.key === a.view);
    const cam = v?.cam;
    if (!cam) return;
    const ax = axisOf(cam.x);
    const up = axisOf(upOf(cam));
    // D2 (vlna 23): kóta, jejíž text nahradil hodnotu slovy („Odmastit“), rozměr na listu neukazuje – velikost nepokrývá
    if (dimTextHidesValue(a)) return;
    // R13 (vlna 24): ručně přepsaný text kóty s číslem (bez „<>“ = hodnota z modelu) není hodnota z modelu – kóta se jako
    // přítomná nepočítá (ani když číslo náhodou sedí: po změně modelu by lhalo) a výsledek ji vypíše
    if (dimTextOverrides(a, dimAnnValue(a))) {
      f.overridden.push({ i, ann: a.id, text: dimShownText(a, dimAnnValue(a) ?? 0).trim() });
      return;
    }
    // úhlová kóta (M1-18): ramena a hodnota z geometrie kóty – položky úhlu osy díry, šikmé roviny a kužele
    if (a.type === "dim" && a.kind === "angle") {
      const af = angFactOf(a, i, annTolerance(a), (v) => factLabel(a, v));
      if (af) f.ang.push(af);
      return;
    }
    if (a.type === "callout" || (a.type === "dim" && /×\s*\d+(?:[.,]\d+)?\s*°/.test(a.suffix ?? ""))) {
      const ch = chamFact(a, i, a.view, cam);
      if (ch) {
        f.cham.push(ch);
        if (a.type === "callout") return;
      }
    }
    if (a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical" || a.kind === "aligned")) {
      let dir: "h" | "v" | null = a.kind === "horizontal" ? "h" : a.kind === "vertical" ? "v" : null;
      if (!dir && a.kind === "aligned") dir = Math.abs(a.b[1] - a.a[1]) < 1e-6 ? "h" : Math.abs(a.b[0] - a.a[0]) < 1e-6 ? "v" : null;
      const A = dir === "h" ? ax : up;
      if (!dir || !A) return;
      // souřadnice modelu: vodorovně a[0] = s·p[k]; svisle a[1] = −s·p[k]
      const w = (q: Vec2) => (dir === "h" ? q[0] * A.s : -q[1] * A.s);
      const O = dir === "h" ? up : ax;
      const wo = (q: Vec2) => (!O ? NaN : dir === "h" ? -q[1] * O.s : q[0] * O.s);
      const c1 = w(a.a);
      const c2 = w(a.b);
      const value = Math.abs(c2 - c1);
      // kótovací čára: odsazení [mm listu] od prvního bodu (jako drawing.ts – vodorovná y = a.y + odsazení, svislá x = a.x + …)
      const sc = v?.s;
      const line = sc && a.kind !== "aligned" ? wo(dir === "h" ? [a.a[0], a.a[1] + a.offset / sc] : [a.a[0] + a.offset / sc, a.a[1]]) : NaN;
      const lin: LinFact = { i, k: A.k, c1, c2, ko: O?.k ?? null, o1: wo(a.a), o2: wo(a.b), line, tol: annTolerance(a), label: factLabel(a, value), value, dia: /^(?:\d+\s*×\s*)?S?[ØM⌀]/.test(a.prefix ?? "") || /^[ØM⌀]/.test(a.text ?? ""), ord: !!a.ord, ...(isAuxDim(a) ? { aux: true } : {}) };
      f.lin.push(lin);
      // vlna 26 (B8): zápich „1,3 × Ø23,8“ – Ø dna v příponě délkové kóty
      const gd = new RegExp(`^\\s*×\\s*Ø\\s*${NUM}`).exec(a.suffix ?? "");
      if (gd) f.circ.push({ i, view: a.view, cam, c: a.a, tip: a.a, value: num(gd[1]), kind: "dia", count: 1, depth: [], tol: "", label: factLabel(a, value) });
      // vlna 26 (V26-07): „2× 175 (=350)“ určuje polohu KAŽDÉ díry řady – další články řetězu mají stejnou řadu a toleranci
      const n = a.kind !== "aligned" && /\(=\s*\d/.test(a.suffix ?? "") ? Number(/^\s*(\d+)×/.exec(a.prefix ?? "")?.[1] ?? 1) : 1;
      for (let q = 1; q < Math.min(n, 100); q++) f.lin.push({ ...lin, c1: c1 + q * (c2 - c1), c2: c2 + q * (c2 - c1), o1: lin.o2 });
      return;
    }
    if (a.type === "dim" && (a.kind === "diameter" || a.kind === "radius")) {
      const value = a.kind === "diameter" ? 2 * a.r : a.r;
      const cnt = /^(\d+)\s*×/.exec(a.prefix ?? a.text ?? "");
      f.circ.push({ i, view: a.view, cam, c: a.c, r: a.r, value, kind: a.kind === "diameter" ? (/^M/.test(a.prefix ?? a.text ?? "") ? "thread" : "dia") : "rad", count: cnt ? Number(cnt[1]) : 1, depth: [], tol: annTolerance(a), label: factLabel(a, value) });
      return;
    }
    if (a.type === "callout") {
      const first = a.lines[0] ?? "";
      const cnt = /^\s*(\d+)\s*×\s/.exec(first);
      const body = first.replace(/^\s*\d+\s*×\s+/, "").replace(/^\s*[⌴⌵]\s*/, "");
      const m = new RegExp(`^S?([ØøM⌀R])\\s*${NUM}`).exec(body);
      if (!m) {
        // samotná hloubka odebrání „↧8“ (kapsa, drážka): dno leží o hodnotu pod plochou, kterou pohled vidí (brepMatch)
        // R23 (vlna 25 kolo 4): „↧5?“ = hloubka, kterou dodá zákazník – kóta polohu dna kryje dál (stav K POTVRZENÍ, ne ✗ R8)
        const dm = new RegExp(`^↧\\s*${NUM}\\??$`).exec(first.trim());
        if (dm && a.lines.length === 1 && a.tip) f.depth.push({ i, view: a.view, cam, tip: a.tip, value: num(dm[1]) });
        return;
      }
      const kind: DimKind = m[1] === "M" ? "thread" : m[1] === "R" ? "rad" : "dia";
      const depth = a.lines.flatMap((l) => [...l.matchAll(new RegExp(`(?:hl\\.|↧)\\s*${NUM}`, "g"))].map((x) => num(x[1])));
      f.circ.push({ i, view: a.view, cam, c: a.circle?.c ?? a.tip, r: a.circle?.r, tip: a.tip, value: num(m[2]), kind, count: cnt ? Number(cnt[1]) : 1, depth, tol: annTolerance(a), label: a.lines.join(" "), ...(a.tags?.length ? { tags: a.tags } : {}) });
      // vrták jádra v popisu závitu „M8-6H ↧12 / Ø6,8 ↧16“ (za lomítkem nebo na dalším řádku) je i Ø válce s hloubkou: závit
      // v odebraném válci – kontrola z tělesa (vlna 24) chce Ø vrtáku a dno díry; kružnice popisu je jmenovitá, proto bez poloměru
      const drillRe = new RegExp(`^\\s*[Øø⌀]\\s*${NUM}(?:\\s*(?:↧|hl\\.)\\s*${NUM})?`);
      const drill = kind === "thread" ? [body.split("/").slice(1).join("/"), ...a.lines.slice(1)].map((s) => drillRe.exec(s)).find((x) => !!x) : null;
      if (drill) f.circ.push({ i, view: a.view, cam, c: a.circle?.c ?? a.tip, tip: a.tip, value: num(drill[1]), kind: "dia", count: cnt ? Number(cnt[1]) : 1, depth: drill[2] ? [num(drill[2])] : [], tol: annTolerance(a), label: a.lines.join(" "), ...(a.tags?.length ? { tags: a.tags } : {}) });
      return;
    }
    // značka středu oblouku (R16) není osa souměrnosti – polohu prvků neurčuje
    if (a.type === "centerline" && !a.mark) {
      if (Math.abs(a.a[1] - a.b[1]) < 1e-6 && up) f.centers.push({ k: up.k, c: -a.a[1] * up.s });
      else if (Math.abs(a.a[0] - a.b[0]) < 1e-6 && ax) f.centers.push({ k: ax.k, c: a.a[0] * ax.s });
    }
  });
  // kóty zapečené v pohledu (Auto / jen celkové): jen texty, bez geometrie
  for (const t of presentDims([...bakedTexts])) {
    const cnt = /^\s*(\d+)\s*[×x]\s/.exec(t.text);
    f.texts.push({ ...t, count: cnt ? Number(cnt[1]) : 1 });
  }
  // texty listu obsahují i texty délkových kót z poznámek listu – ty mají geometrii (osu, směr), takže se hodnotou znovu
  // nepárují: vodorovná „60“ v horním pohledu (X) nesmí jako text splnit šířku Y 60 (vlna 22, bod 18, kolo 6). Odebere se
  // jeden text za každou takovou kótu (souřadnicové kóty a průměry ne – ty se hodnotou párují dál).
  for (const x of f.lin) {
    if (x.ord || x.dia) continue;
    const j = f.texts.findIndex((t) => t.kind === "lin" && Math.abs(t.value - x.value) <= Math.max(0.01, Math.abs(x.value) * 1e-4));
    if (j >= 0) f.texts.splice(j, 1);
  }
  // R13: text přepsané kóty se hodnotou nepáruje ani jako text listu
  for (const o of f.overridden) {
    const j = f.texts.findIndex((t) => t.text.includes(o.text));
    if (j >= 0) f.texts.splice(j, 1);
  }
  return f;
}

/* ───────────────────────── očekávané rozměry ───────────────────────── */

type Ctx = { doc: CadDoc; bbox: [Vec3, Vec3] | null; reqs: DimReq[]; unchecked: string[]; seen: Set<string> };
const SRC_OVERALL = () => tr("celkové rozměry");

function addReq(c: Ctx, r: Omit<DimReq, "status">): DimReq | null {
  // stejný význam (osa + interval / souřadnice) stačí jednou – např. kvádr přes celý díl = celkový rozměr
  const key = r.kind === "size" && r.span && r.axis !== undefined ? `s:${r.axis}:${r.span.map((x) => x.toFixed(3)).join(":")}` : r.kind === "pos" && r.at && r.axis !== undefined ? `p:${r.featureId ?? ""}:${r.axis}:${r.at.map((x) => x.toFixed(3)).join(":")}` : `${r.kind}:${r.id}`;
  if (c.seen.has(key)) return null;
  c.seen.add(key);
  const x: DimReq = { ...r, status: "missing" };
  c.reqs.push(x);
  return x;
}

/** bod skici (u; v) ve 3D (jako replicad makePlane / drawing-dims `sketchPoint`) – i obecná rovina (skica na ploše, počátek + normála) */
function sketchPt(pl: Extract<Feature, { type: "sketch" }>["plane"], u: number, v: number): Vec3 | null {
  if (pl.kind === "custom") return toWorld(pl, [u, v]);
  if (pl.name === "XY") return [u, v, pl.offset];
  if (pl.name === "XZ") return [u, -pl.offset, v];
  return [pl.offset, u, v];
}
/**
 * osy modelu, ve kterých leží osy skici (u, v); obecná rovina (skica na ploše, `skica počátek … normála …`) jen když její osy
 * leží v osách modelu (rovina rovnoběžná se základní, kolo 7b – dřív každá obecná rovina „nezkontrolováno“); šikmá → null
 */
const planeAxes = (pl: Extract<Feature, { type: "sketch" }>["plane"]): [0 | 1 | 2, 0 | 1 | 2] | null => {
  if (pl.kind !== "custom") return pl.name === "XY" ? [0, 1] : pl.name === "XZ" ? [0, 2] : [1, 2];
  const b = planeBasis(pl);
  const ax = axisOf(b.x);
  const ay = axisOf(b.y);
  return ax && ay && ax.k !== ay.k ? [ax.k, ay.k] : null;
};

type SketchF = Extract<Feature, { type: "sketch" }>;
/** konce drážky: středy koncových oblouků (3D), osa oblouků = normála skici, poloměr = polovina šířky */
function slotEnds(pl: SketchF["plane"], e: { cx: number; cy: number; width: number }, axes: [0 | 1 | 2, 0 | 1 | 2], turned: boolean, L: number): NonNullable<DimReq["arcEnds"]> | undefined {
  const kn = ([0, 1, 2] as const).find((k) => !axes.includes(k))!;
  const dir: Vec3 = [0, 0, 0];
  dir[kn] = 1;
  const pts = (turned ? [[e.cx, e.cy - L], [e.cx, e.cy + L]] : [[e.cx - L, e.cy], [e.cx + L, e.cy]]).map(([u, v]) => sketchPt(pl, u, v));
  if (pts.some((x) => !x)) return undefined;
  return { centers: pts as Vec3[], dir, r: e.width / 2 };
}
/** obálka oblouku třemi body (a → c přes b) ve skice; null = body na přímce */
function arcBox(a: Vec2, b: Vec2, c: Vec2): [Vec2, Vec2] | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const s = (p: Vec2) => p[0] * p[0] + p[1] * p[1];
  const ux = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
  const uy = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  const r = Math.hypot(a[0] - ux, a[1] - uy);
  const T = 2 * Math.PI;
  const ang = (p: Vec2) => Math.atan2(p[1] - uy, p[0] - ux);
  const md = (x: number) => ((x % T) + T) % T;
  const sb = md(ang(b) - ang(a));
  const sc = md(ang(c) - ang(a));
  // proti směru hodin z a do c, když b leží mezi nimi; jinak po směru (= proti směru z c do a)
  const on = (t: number) => (sb < sc ? md(t - ang(a)) <= sc : md(t - ang(c)) <= md(ang(a) - ang(c)));
  const pts: Vec2[] = [a, c];
  for (const t of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) if (on(t)) pts.push([ux + r * Math.cos(t), uy + r * Math.sin(t)]);
  return [
    [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))],
    [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))],
  ];
}
/**
 * Celkové rozměry obecných obrysů skici (RES6-VD2-KAPSA): uzavřené obrysy z lomených čar, úseček a oblouků (spojené konci);
 * na ose skici, kde OBA krajní body obálky obrysu leží na rovné straně kolmé na osu (stěna – kóta má kam vést), vrátí interval
 * v souřadnicích modelu a body na obou krajních stranách (návrh kóty). Obrys se splinem / elipsou se vynechá.
 */
function profileExtents(pl: SketchF["plane"], ents: readonly SketchEntity[], axes: [0 | 1 | 2, 0 | 1 | 2]): { id: string; k: 0 | 1 | 2; lo: number; hi: number; ends: [Vec3, Vec3]; long: boolean }[] {
  type Seg = { a: Vec2; b: Vec2 };
  const items = ents.filter((e) => !e.construction && (e.type === "polyline" || e.type === "line" || e.type === "arc"));
  const key = (p: Vec2) => `${p[0].toFixed(4)}:${p[1].toFixed(4)}`;
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const endsOf = (e: SketchEntity): Vec2[] => (e.type === "line" ? [e.a, e.b] : e.type === "arc" ? [e.a, e.c] : e.type === "polyline" && !e.closed && e.points.length ? [e.points[0], e.points[e.points.length - 1]] : []);
  const at = new Map<string, number[]>();
  items.forEach((e, i) => endsOf(e).forEach((p) => at.set(key(p), [...(at.get(key(p)) ?? []), i])));
  for (const ids of at.values()) for (const i of ids.slice(1)) parent[find(i)] = find(ids[0]);
  const groups = new Map<number, number[]>();
  items.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  const out: ReturnType<typeof profileExtents> = [];
  for (const g of groups.values()) {
    const es = g.map((i) => items[i]);
    // uzavřený: jediná uzavřená lomená čára, nebo každý konec sdílí právě dvě entity skupiny
    const closed = es.length === 1 ? es[0].type === "polyline" && es[0].closed : es.every((e) => e.type !== "polyline" || !e.closed) && [...at.entries()].filter(([, ids]) => ids.some((i) => g.includes(i))).every(([, ids]) => ids.length === 2);
    if (!closed) continue;
    const segs: Seg[] = [];
    const pts: Vec2[] = [];
    let ok = true;
    for (const e of es) {
      if (e.type === "line") {
        segs.push({ a: e.a, b: e.b });
        pts.push(e.a, e.b);
      } else if (e.type === "polyline") {
        const n = e.points.length;
        for (let i = 0; i < n - (e.closed ? 0 : 1); i++) segs.push({ a: e.points[i], b: e.points[(i + 1) % n] });
        pts.push(...e.points);
      } else if (e.type === "arc") {
        const bx = arcBox(e.a, e.b, e.c);
        if (!bx) ok = false;
        else pts.push(...bx);
      }
    }
    if (!ok || pts.length < 3) continue;
    const lo2: Vec2 = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
    const hi2: Vec2 = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const span2 = [hi2[0] - lo2[0], hi2[1] - lo2[1]];
    for (const j of [0, 1] as const) {
      const wall = (c: number) => segs.find((s) => Math.abs(s.a[j] - c) < 1e-6 && Math.abs(s.b[j] - c) < 1e-6 && Math.abs(s.a[1 - j] - s.b[1 - j]) > 1e-6);
      const s0 = wall(lo2[j]);
      const s1 = wall(hi2[j]);
      if (!s0 || !s1) continue;
      const mid = (s: Seg) => sketchPt(pl, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2);
      const P0 = mid(s0);
      const P1 = mid(s1);
      if (!P0 || !P1) continue;
      const k = axes[j];
      const [A, B] = P0[k] <= P1[k] ? [P0, P1] : [P1, P0];
      const long = span2[j] > span2[1 - j] + 1e-6 || (Math.abs(span2[j] - span2[1 - j]) <= 1e-6 && j === 0);
      out.push({ id: es[0].id, k, lo: A[k], hi: B[k], ends: [A, B], long });
    }
  }
  return out;
}

/**
 * Dno neprůchozího odebrání ze skici (kapsa, drážka, výřez do hloubky): položka polohy roviny dna z tělesa („poloha plochy
 * F11 – Z 12“) jmenuje i hloubku – „… (dno Vysunutí 1 – hloubka 8)“ (RES6-VD2-KAPSA: hloubka je velikost kapsy, list bez
 * ní je ✗ s položkou, která ji jmenuje). Párování se nemění (dno spojené kótami s krajem dílu / základnou).
 */
function floorLabels(doc: CadDoc, reqs: DimReq[], bbox: [Vec3, Vec3] | null): void {
  if (!bbox) return;
  for (const f of doc.features) {
    if (f.suppressed || f.type !== "extrude" || f.mode !== "cut" || f.from || f.dir || f.extent2) continue;
    const ek = f.extent?.kind ?? "blind";
    if (ek !== "blind" && ek !== "midPlane") continue;
    const d = f.extent && "d" in f.extent ? f.extent.d : f.distance;
    const sk = usedSketch(doc.features, f);
    if (!sk || !(d > 0) || !planeAxes(sk.plane)) continue;
    const pl = sk.plane;
    const n0: Vec3 = pl.kind === "custom" ? pl.normal : pl.name === "XY" ? [0, 0, 1] : pl.name === "XZ" ? [0, -1, 0] : [1, 0, 0];
    const ax = axisOf(n0);
    const o = sketchPt(pl, 0, 0);
    if (!ax || !o) continue;
    const k = ax.k;
    const ts = f.symmetric || ek === "midPlane" ? [-d / 2, d / 2] : [0, f.reverse ? -d : d];
    const cs = ts.map((t) => o[k] + ax.s * t);
    const inside = cs.filter((c) => c > bbox[0][k] + tolOf(c) && c < bbox[1][k] - tolOf(c));
    if (inside.length !== 1) continue;
    const floor = inside[0];
    const other = cs.find((c) => c !== floor)!;
    const depth = Math.abs(floor - Math.min(Math.max(other, bbox[0][k]), bbox[1][k]));
    const q = reqs.find((x) => x.kind === "pos" && x.entity?.t === "plane" && x.id.startsWith("brep:plane:") && x.axis === k && eq(x.value, floor));
    const tag = tr("(dno {0} – hloubka {1})", f.name, fmt(depth));
    if (q && !q.label.includes(tag)) q.label = `${q.label} ${tag}`;
  }
}

/** interval [lo, hi] na ose k leží uvnitř obálky (neprochází, nedotýká se hrany) */
const interior = (bbox: [Vec3, Vec3] | null, k: number, lo: number, hi: number) => !!bbox && lo > bbox[0][k] + tolOf(lo) && hi < bbox[1][k] - tolOf(hi);
/** ořez intervalu obálkou; null = mimo díl */
function clip(bbox: [Vec3, Vec3] | null, k: number, lo: number, hi: number): { lo: number; hi: number; through: boolean } | null {
  if (!bbox) return { lo, hi, through: false };
  const a = Math.max(lo, bbox[0][k]);
  const b = Math.min(hi, bbox[1][k]);
  if (b - a <= 1e-6) return null;
  return { lo: a, hi: b, through: lo <= bbox[0][k] + 1e-6 && hi >= bbox[1][k] - 1e-6 };
}

/** výskyty prvku (vzory lineární / kruhové, zrcadlení) – středy děr pro párování popisu s dírou */
function instances(doc: CadDoc, f: Feature, seeds: Vec3[]): Vec3[] {
  return instancesDir(doc, f, seeds, null).map((x) => x.p);
}
/** výskyty i s osou díry: kruhové pole a zrcadlení šikmou osu otočí / zrcadlí (N21-02) */
function instancesDir(doc: CadDoc, f: Feature, seeds: Vec3[], dir: Vec3 | null): { p: Vec3; d: Vec3 | null }[] {
  let pts = seeds.map((p) => ({ p, d: dir }));
  const idx = doc.features.indexOf(f);
  for (const g of doc.features) {
    if (g.suppressed) continue;
    if (g.type === "pattern") {
      const ids = g.featureIds?.length ? g.featureIds : [g.featureId];
      if (!ids.includes(f.id)) continue;
      if (g.kind === "linear") {
        // směr zadaný vektorem má přednost (jako drawing-dims.ts `featureInstances`)
        const dd1 = (g as { dirDef?: { kind: string; v?: Vec3 } }).dirDef;
        const dd2 = (g as { dirDef2?: { kind: string; v?: Vec3 } }).dirDef2;
        const d1 = unit(dd1?.kind === "vector" && dd1.v ? dd1.v : (g.direction ?? [1, 0, 0]));
        const d2 = unit(dd2?.kind === "vector" && dd2.v ? dd2.v : (g.direction2 ?? [0, 1, 0]));
        const n1 = Math.max(1, Math.round(g.count));
        const n2 = Math.max(1, Math.round(g.count2 ?? 1));
        const s1 = (g as { spacingMode?: string }).spacingMode === "total" && n1 > 1 ? g.spacing / (n1 - 1) : g.spacing;
        const s2 = g.spacing2 ?? g.spacing;
        pts = pts.flatMap(({ p, d }) => Array.from({ length: n1 * n2 }, (_, i) => ({ p: add(p, add(mul(d1, s1 * Math.floor(i / n2)), mul(d2, s2 * (i % n2)))), d })));
      } else if (g.kind === "circular") {
        const ax = AXV[g.axis] ?? [0, 0, 1];
        const n = Math.max(1, Math.round(g.count));
        pts = pts.flatMap(({ p, d }) =>
          Array.from({ length: n }, (_, i) => {
            const t = (((g.angle >= 360 ? 360 / n : g.angle / Math.max(1, n - 1)) * i) * Math.PI) / 180;
            const w: Vec3 = [p[0] - g.center[0], p[1] - g.center[1], p[2] - g.center[2]];
            const turn = (v: Vec3) => add(add(mul(v, Math.cos(t)), mul(cross(ax, v), Math.sin(t))), mul(ax, dot(ax, v) * (1 - Math.cos(t))));
            return { p: add(g.center, turn(w)), d: d && turn(d) };
          }),
        );
      }
    } else if (g.type === "mirror" && doc.features.indexOf(g) > idx && (!g.featureIds?.length || g.featureIds.includes(f.id))) {
      const k = g.plane === "YZ" ? 0 : g.plane === "XZ" ? 1 : 2;
      pts = pts.flatMap((o) => {
        const m = [...o.p] as Vec3;
        m[k] = 2 * g.offset - o.p[k];
        const md = o.d && ([...o.d] as Vec3);
        if (md) md[k] = -md[k];
        return g.keepOriginal ? [o, { p: m, d: md }] : [{ p: m, d: md }];
      });
    }
  }
  return pts;
}

/** kruhové pole, které opakuje díru `f` kolem osy rovnoběžné s osou díry (osa modelu `k`), nebo null */
function circularOf(doc: CadDoc, f: Feature, k: 0 | 1 | 2): { center: Vec3; dir: Vec3; step?: number } | null {
  for (const g of doc.features) {
    if (g.suppressed || g.type !== "pattern" || g.kind !== "circular") continue;
    const ids = g.featureIds?.length ? g.featureIds : [g.featureId];
    if (!ids.includes(f.id)) continue;
    const dir = AXV[g.axis] ?? [0, 0, 1];
    if (Math.abs(dir[k]) < 0.999) return null;
    // vlna 25 kolo 5 (A15): rozteč pole po celém obvodu – úhel natočené výchozí díry se kótuje v rozteči (w25a21/pcd-angle.ts)
    const full = !g.angle || Math.abs(g.angle) >= 360 - 1e-6;
    return { center: [...g.center] as Vec3, dir, ...(full && g.count >= 2 && !g.symmetric ? { step: 360 / g.count } : {}) };
  }
  return null;
}
/**
 * Roztečná kružnice jako kóta polohy výchozí díry kruhového pole na ose `k` (`ka` = osa pole): jen když díra leží na
 * přímce středem pole rovnoběžné s osou `k` (druhá souřadnice v rovině = souřadnice středu) – pak je souřadnice díry
 * střed ± poloměr roztečné kružnice. Díra jinde na kružnici (natočená) potřebuje i úhel → roztečná kružnice nestačí.
 */
function pcdFor(ring: { center: Vec3; dir: Vec3; step?: number; partAxis?: boolean }, p: Vec3, k: 0 | 1 | 2, ka: 0 | 1 | 2): DimReq["pcd"] | null {
  const o = ([0, 1, 2] as const).find((j) => j !== k && j !== ka)!;
  const r = Math.abs(p[k] - ring.center[k]);
  if (r < 1e-6 || !eq(p[o], ring.center[o])) return ring.step ? pcdAngled(ring, p, ka) : null;
  return { center: ring.center, d: 2 * r, dir: ring.dir };
}

type HoleF = Extract<Feature, { type: "hole" }>;
const holeDir = (f: HoleF): Vec3 | null => (f.dirDef?.kind === "vector" ? unit(f.dirDef.v) : f.dirDef?.kind === "axis" ? AXV[f.dirDef.axis] : f.dirDef ? null : AXV[f.axis ?? "Z"]);
/** specifikace díry (stejné díry = jedna skupina s počtem „n×“) */
const holeSpec = (f: HoleF) => JSON.stringify([f.kind ?? "simple", f.thread ?? "", f.diameter, f.depth, f.cbDiameter, f.cbDepth, f.csDiameter ?? 0, f.head ?? "", f.tapDrill ?? ""]);

/** Očekávané rozměry výsledného dílu (velikosti i polohy). */
export function requirements(doc: CadDoc, bbox: [Vec3, Vec3] | null): { reqs: DimReq[]; aux: DimCompleteResult["aux"]; unchecked: string[] } {
  const aux = auxInfo(doc);
  const c: Ctx = { doc, bbox, reqs: [], unchecked: [], seen: new Set() };
  // celkové rozměry
  if (bbox) {
    for (const k of [0, 1, 2] as const) {
      const L = bbox[1][k] - bbox[0][k];
      const label = k === 0 ? tr("{0} (délka X)", fmt(L)) : k === 1 ? tr("{0} (šířka Y)", fmt(L)) : tr("{0} (výška Z)", fmt(L));
      if (L > 1e-6) addReq(c, { id: `overall:${k}`, kind: "size", label, source: SRC_OVERALL(), dim: "lin", value: L, axis: k, span: [bbox[0][k], bbox[1][k]], point: [...bbox[0]] as Vec3 });
    }
  }
  // ostatní velikosti z parametrů prvků (bez děr a kvádrů – ty níže geometricky; bez celkových – výše)
  const rest = expectedDims({ ...doc, features: doc.features.filter((f) => f.type !== "box") }, bbox, { aux, noHoles: true }).filter((e) => e.source !== SRC_OVERALL());
  rest.forEach((e, i) => addReq(c, { id: `v:${i}:${e.kind}:${e.value}`, kind: "size", label: e.label, source: e.source, featureId: doc.features.find((f) => f.name === e.source)?.id, dim: e.kind, value: e.value, byValue: true }));

  const groups = new Map<string, { feats: HoleF[]; centers: Vec3[]; dirs: (Vec3 | null)[]; n: number; dir: Vec3 | null; exact: boolean }>();
  for (const f0 of doc.features) {
    if (f0.suppressed || aux.skip.has(f0.id)) continue;
    const cutTool = aux.cut.has(f0.id);
    const f = f0;
    switch (f.type) {
      case "box": {
        const cut = f.mode === "cut" || cutTool;
        if (f.dirDef || f.positionRef) {
          // kvádr natočený / odkazem: jen hodnotou, poloha se nekontroluje
          f.size.forEach((v, k) => addReq(c, { id: `box:${f.id}:${k}`, kind: "size", label: `${fmt(v)}`, source: f.name, featureId: f.id, dim: "lin", value: v, byValue: true }));
          c.unchecked.push(tr("poloha {0} (kvádr natočený nebo zadaný odkazem)", f.name));
          break;
        }
        f.size.forEach((v, k) => {
          const lo0 = f.centered ? f.position[k] - v / 2 : f.position[k];
          const kk = k as 0 | 1 | 2;
          const cl = cut ? clip(bbox, k, lo0, lo0 + v) : { lo: lo0, hi: lo0 + v, through: false };
          if (!cl || (cut && cl.through)) return; // odebrání skrz celý díl: rozměr nástroje není rozměr dílu
          const len = cl.hi - cl.lo;
          const mid: Vec3 = f.size.map((s, j) => (f.centered ? f.position[j] : f.position[j] + s / 2)) as Vec3;
          addReq(c, { id: `box:${f.id}:${k}`, kind: "size", label: len < v - 1e-6 ? tr("{0} (v tělese)", fmt(len)) : fmt(len), source: f.name, featureId: f.id, dim: "lin", value: len, axis: kk, span: [cl.lo, cl.hi], point: mid });
          if (interior(bbox, k, cl.lo, cl.hi)) addReq(c, { id: `boxpos:${f.id}:${k}`, kind: "pos", label: tr("poloha {0} – {1} {2}", f.name, AXN[k], fmt(cl.lo)), source: f.name, featureId: f.id, dim: "lin", value: cl.lo, axis: kk, at: [cl.lo, cl.hi], span: [cl.lo, cl.hi], point: mid });
        });
        break;
      }
      case "cylinder":
      case "cone":
      case "tube": {
        if (!(f.mode === "cut" || cutTool)) break;
        const pl = placementOf(f);
        const ax = pl ? axisOf(pl.dir) : null;
        if (!pl || !ax) {
          c.unchecked.push(tr("poloha {0} (šikmá osa nebo odkaz)", f.name));
          break;
        }
        const ring = f.type === "cylinder" ? cutRing(doc, f, (x) => {
          const q = x.type === "cylinder" ? placementOf(x) : null;
          const a = q ? axisOf(q.dir) : null;
          return q && a ? { p: q.position, k: a.k } : null;
        }, (m, ka) => doc.features.some((x) => {
          if (x.suppressed || (x.type !== "cylinder" && x.type !== "tube") || x.mode === "cut") return false;
          const q = placementOf(x);
          return !!q && axisOf(q.dir)?.k === ka && ([0, 1, 2] as const).every((j) => j === ka || eq(q.position[j], m[j]));
        })) : null;
        const ringAt = ring ? pcdAngled(ring, pl.position, ax.k) : null;
        const pcd = ring && ringAt ? { ...ringAt, n: ring.n } : null;
        for (const k of [0, 1, 2] as const) if (k !== ax.k) addReq(c, { ...(pcd ? { pcd } : {}), id: `cylpos:${f.id}:${k}`, kind: "pos", label: tr("poloha {0} – {1} {2}", f.name, AXN[k], fmt(pl.position[k])), source: f.name, featureId: f.id, dim: "lin", value: pl.position[k], axis: k, at: [pl.position[k]], point: pl.position });
        break;
      }
      case "hole": {
        const dir = holeDir(f);
        const refs = f.points?.length ? f.points : null;
        const seeds = refs ? refs.flatMap((p) => (p.kind === "xyz" ? [p.p as Vec3] : [])) : [f.position];
        if (refs && seeds.length < refs.length) c.unchecked.push(tr("poloha {0} (body zadané odkazem na geometrii)", f.name));
        const key = holeSpec(f);
        const g = groups.get(key) ?? { feats: [], centers: [], dirs: [], n: 0, dir, exact: true };
        if (refs && seeds.length < refs.length) g.exact = false;
        g.feats.push(f);
        for (const x of instancesDir(doc, f, seeds.length ? seeds : [f.position], dir)) {
          g.centers.push(x.p);
          g.dirs.push(x.d);
          if (g.dir && x.d && Math.abs(dot(g.dir, x.d)) < 0.999) g.dir = null;
        }
        g.n += countOf(doc, f.id) * Math.max(1, refs ? refs.length : 1);
        if (g.dir && dir && Math.abs(dot(g.dir, dir)) < 0.999) g.dir = null;
        groups.set(key, g);
        const ax = dir ? axisOf(dir) : null;
        if (!dir) {
          c.unchecked.push(tr("poloha {0} (osa díry zadaná odkazem)", f.name));
          break;
        }
        // šikmá díra (směr vektorem, kolo 7b – dřív celá „nezkontrolováno“): poloha BODU VSTUPU v osách kolmých na převládající
        // složku směru (vrtá se z plochy kolmé na ni); úhel osy kontrola kót nečte – vypíše se jako nezkontrolovaný
        const kDom = ([0, 1, 2] as const).reduce((m, k) => (Math.abs(dir[k]) > Math.abs(dir[m]) ? k : m), 0 as 0 | 1 | 2);
        // Q26-01 (vlna 26): vstup leží na stěně obálky – vrtá se z ní, i když je díra ve 45° nebo položitější (dřív se poloha
        // podél stěny nežádala: díra 45° z horní plochy na x 70 neměla na listu kótu 70)
        const onFace = ([0, 1, 2] as const).filter((k) => Math.abs(dir[k]) > 1e-3 && !!bbox && (eq(f.position[k], bbox[0][k]) || eq(f.position[k], bbox[1][k])));
        const ka: 0 | 1 | 2 = ax ? ax.k : onFace.length && !onFace.includes(kDom) ? onFace[0] : kDom;
        // M1-18: úhel osy šikmé díry (směr ve dvou osách modelu) je položka – kóta úhlu s ramenem na ose díry v pohledu, kde
        // osa leží v rovině pohledu (dřív jen „nezkontrolováno“); složený úhel (osa šikmo ke všem třem osám) kontrola nečte
        if (!ax && dir.filter((x) => Math.abs(x) > 1e-6).length === 2) {
          const q: AngReq = { kind: "axis", pts: seeds.length ? seeds : [f.position], dir };
          addReq(c, { id: `holeang:${f.id}`, kind: "size", label: angLabel(q, f.name), source: f.name, featureId: f.id, dim: "ang", value: angNominal(q).value, ang: q });
        } else if (!ax) {
          // R4O1-6: složený úhel (osa šikmo ke všem třem osám) – směr osy určí poloha VÝSTUPNÍHO bodu osy (díra skrz: průsečík
          // s plochou obálky, slepá: střed dna) spolu s polohou vstupu; dřív jen „nezkontrolováno“ a list bez směru díry HOTOVO
          const depth = f.depth > 0 ? f.depth : undefined;
          seeds.forEach((p, si) => {
            let t = depth;
            let ke: 0 | 1 | 2 | undefined;
            if (t === undefined && bbox)
              for (const k of [0, 1, 2] as const) {
                if (Math.abs(dir[k]) < 1e-9) continue;
                const tk = ((dir[k] > 0 ? bbox[1][k] : bbox[0][k]) - p[k]) / dir[k];
                if (tk > 1e-6 && (t === undefined || tk < t)) {
                  t = tk;
                  ke = k;
                }
              }
            if (t === undefined) return;
            const q = add(p, mul(dir, t));
            for (const k of [0, 1, 2] as const) {
              if (k === ke) continue;
              if (ke === undefined && k === ka) continue;
              addReq(c, { id: `holeexit:${f.id}:${si}:${k}`, kind: "pos", label: tr("poloha {0} – {1} {2} (výstup osy díry se složeným úhlem)", f.name, AXN[k], fmt(q[k])), source: f.name, featureId: f.id, dim: "lin", value: q[k], axis: k, at: [q[k]], point: q });
            }
          });
        }
        const ring0 = ax ? circularOf(doc, f, ax.k) : null;
        // vlna 25 kolo 5 (A15): pole kolem osy dílu (střed pole = střed obrysu v rovině pole) – střed určuje obrys dílu
        const ring = ring0 && bbox ? { ...ring0, partAxis: ([0, 1, 2] as const).every((j) => j === ka || eq(ring0.center[j], (bbox[0][j] + bbox[1][j]) / 2)) } : ring0;
        seeds.forEach((p, si) => {
          for (const k of [0, 1, 2] as const) {
            if (k === ka) continue;
            const pcd = ring ? pcdFor(ring, p, k, ka) : null;
            const r0 = (f.kind === "tapped" && f.thread ? (threadByName(f.thread)?.d ?? f.diameter) : f.diameter) / 2;
            // vstup šikmé díry je v pohledu podél převládající osy elipsa – poloosa r / cos(úhlu)
            const r = ax ? r0 : r0 / Math.max(0.2, Math.abs(dir[ka]));
            const hole = { ka, r, lo: bbox ? bbox[0][ka] : -Infinity, hi: bbox ? bbox[1][ka] : Infinity };
            const label = ax ? tr("poloha {0} – {1} {2}", f.name, AXN[k], fmt(p[k])) : tr("poloha {0} – {1} {2} (vstup šikmé díry)", f.name, AXN[k], fmt(p[k]));
            addReq(c, { id: `holepos:${f.id}:${si}:${k}`, kind: "pos", label, source: f.name, featureId: f.id, dim: "lin", value: p[k], axis: k, at: [p[k]], point: p, hole, ...(ax ? {} : { skew: true }), ...(pcd ? { pcd } : {}) });
          }
        });
        break;
      }
      case "extrude": {
        const sk = usedSketch(doc.features, f);
        if (!sk) break;
        const axes = planeAxes(sk.plane);
        if (!axes) {
          if (f.mode === "cut" || cutTool) c.unchecked.push(tr("poloha {0} (skica v šikmé rovině – kontrola poloh je jen v osách modelu)", f.name));
          break;
        }
        let general = false;
        for (const e of sk.entities) {
          if (e.construction) continue;
          if (e.type === "circle") {
            const p = sketchPt(sk.plane, e.cx, e.cy)!;
            // Q26-01: kružnice vysunutí opakovaná kruhovým polem kolem osy kolmé na skicu (vývrty na roztečné kružnici modelované
            // vysunutím místo prvkem díra) – polohu určuje roztečná kružnice stejně jako u díry (dřív jen kóty od krajů obrysu:
            // na kruhovém dílu „navržená kóta by byla duplicitní“ a list ✗)
            const ka = ([0, 1, 2] as const).find((j) => !axes.includes(j));
            const ring0 = ka !== undefined && (f.mode === "cut" || cutTool) ? circularOf(doc, f, ka) : null;
            const ring = ring0 && bbox && ka !== undefined ? { ...ring0, partAxis: ([0, 1, 2] as const).every((j) => j === ka || eq(ring0.center[j], (bbox[0][j] + bbox[1][j]) / 2)) } : ring0;
            for (const k of axes) {
              if (!interior(bbox, k, p[k] - e.r, p[k] + e.r)) continue;
              const pcd = ring && ka !== undefined ? pcdFor(ring, p, k, ka) : null;
              addReq(c, { id: `skpos:${f.id}:${e.id}:${k}`, kind: "pos", label: tr("poloha {0} – {1} {2}", `${f.name} Ø${fmt(2 * e.r)}`, AXN[k], fmt(p[k])), source: f.name, featureId: f.id, dim: "lin", value: p[k], axis: k, at: [p[k]], point: p, round: true, ...(pcd && ka !== undefined ? { pcd, hole: { ka, r: e.r, lo: bbox ? bbox[0][ka] : -Infinity, hi: bbox ? bbox[1][ka] : Infinity } } : {}) });
            }
          } else if (e.type === "rect" || e.type === "slot") {
            const p = sketchPt(sk.plane, e.cx, e.cy)!;
            const ang = e.type === "slot" ? e.angle : (e as { angle?: number }).angle ?? 0;
            if (Math.abs(((ang % 90) + 90) % 90) > 1e-6) {
              general = true;
              continue;
            }
            const turned = Math.round(ang / 90) % 2 !== 0;
            // drážka: `length` je CELKOVÁ délka (sketch.ts – středy oblouků ±(length − width)/2); dřív se k ní přičítala šířka
            // a poloha drážky vyšla o šířku vedle (OPP1-14: „poloha X 39“ u drážky 43…73)
            const w0 = e.type === "rect" ? e.w : e.length;
            const h0 = e.type === "rect" ? e.h : e.width;
            const half = turned ? [h0 / 2, w0 / 2] : [w0 / 2, h0 / 2];
            // drážka: středy koncových oblouků (osa drážky podél `along`) – poloha drážky i kótou ke středu oblouku
            const L = e.type === "slot" ? Math.max(0, (e.length - e.width) / 2) : 0;
            axes.forEach((k, j) => {
              const lo = p[k] - half[j];
              const hi = p[k] + half[j];
              if (!interior(bbox, k, lo, hi)) return;
              const along = turned ? j === 1 : j === 0;
              const at = e.type === "slot" && along && L > 1e-6 ? [lo, hi, p[k], p[k] - L, p[k] + L] : [lo, hi, p[k]];
              addReq(c, { id: `skpos:${f.id}:${e.id}:${k}`, kind: "pos", label: tr("poloha {0} – {1} {2}", f.name, AXN[k], fmt(lo)), source: f.name, featureId: f.id, dim: "lin", value: lo, axis: k, at, span: [lo, hi], point: p });
              // R8 (OPP1-14): délka drážky (pro pero) podél její osy – celková, nebo vzdálenost středů koncových oblouků
              if (e.type === "slot" && along) {
                if (L > 1e-6) addReq(c, { id: `sklen:${f.id}:${e.id}`, kind: "size", label: tr("délka drážky {0} – {1}", f.name, fmt(e.length)), source: f.name, featureId: f.id, dim: "lin", value: e.length, axis: k, span: [lo, hi], ctc: [p[k] - L, p[k] + L], point: p });
                return;
              }
              // R8 (vlna 24, kolo 7 – RES6-VD2-KAPSA): šířka / délka obdélníku a šířka drážky jsou položky VELIKOSTI. Dřív je
              // nahradilo těleso (`v:` hodnotou → replacedByBrep) a roviny stěn přeskočila poloha `skpos` (at = obě hrany) – list
              // bez kót 50 a 30 kapsy prošel. Poloha (`skpos`) tuto kótu nebere (`isOwn`), velikost polohovou kótu taky ne
              // (kóta přes obě hrany, nebo řetěz, který obě hrany spojí – `chain`, dim-brep.ts brepMatch).
              const v = hi - lo;
              const other = 2 * half[1 - j];
              const ends = e.type === "slot" ? slotEnds(sk.plane, e, axes, turned, L) : undefined;
              const label = e.type === "slot" ? tr("šířka drážky {0} – {1}", f.name, fmt(v)) : v > other + 1e-6 || (Math.abs(v - other) <= 1e-6 && j === 0) ? tr("délka {0} – {1} {2}", f.name, AXN[k], fmt(v)) : tr("šířka {0} – {1} {2}", f.name, AXN[k], fmt(v));
              addReq(c, { id: `sksize:${f.id}:${e.id}:${k}`, kind: "size", label, source: f.name, featureId: f.id, dim: "lin", value: v, axis: k, span: [lo, hi], point: p, chain: true, ...(ends ? { arcEnds: ends } : {}) });
            });
          } else if (e.type !== "line" && e.type !== "point") general = true;
        }
        // obecný obrys (lomená čára, úsečky, oblouky): celková délka a šířka obrysu jsou položky velikosti, když krajní strany
        // jsou rovné stěny kolmé na osu (polohy stěn žádá těleso – „poloha plochy …“); RES6-VD2-KAPSA
        for (const x of profileExtents(sk.plane, sk.entities, axes)) {
          if (!interior(bbox, x.k, x.lo, x.hi)) continue;
          const label = x.long ? tr("délka obrysu {0} – {1} {2}", f.name, AXN[x.k], fmt(x.hi - x.lo)) : tr("šířka obrysu {0} – {1} {2}", f.name, AXN[x.k], fmt(x.hi - x.lo));
          addReq(c, { id: `skext:${f.id}:${x.id}:${x.k}`, kind: "size", label, source: f.name, featureId: f.id, dim: "lin", value: x.hi - x.lo, axis: x.k, span: [x.lo, x.hi], point: x.ends[0], ends: x.ends, chain: true });
        }
        if (general && (f.mode === "cut" || cutTool)) c.unchecked.push(tr("poloha obecného obrysu {0} (lomená čára, oblouk, spline)", f.name));
        break;
      }
      case "rib": {
        // vlna 26 (A1): žebro – tloušťka jako velikost (dřív ji dávaly jen polohy obou stěn) a u šikmé hrany výška konce na stěně
        const sk = usedSketch(doc.features, f);
        const axes = sk ? planeAxes(sk.plane) : null;
        // čára žebra: úsečka nebo otevřená lomená čára (`skica …: čára x y x y`)
        const lines = (sk?.entities ?? []).flatMap((e): [Vec2, Vec2][] => (e.construction ? [] : e.type === "line" ? [[e.a, e.b]] : e.type === "polyline" ? e.points.slice(1).map((p, i): [Vec2, Vec2] => [e.points[i], p]) : []));
        const kn = axes ? ([0, 1, 2] as const).find((j) => !axes.includes(j)) : undefined;
        if (!sk || !axes || kn === undefined || !lines.length) break;
        const ends = lines.map(([p, q]): [Vec3, Vec3] => [sketchPt(sk.plane, ...p)!, sketchPt(sk.plane, ...q)!]);
        const [a, b] = ends[0];
        const mid: Vec3 = [0, 1, 2].map((k) => (a[k] + b[k]) / 2) as Vec3;
        // tloušťka kolmo na rovinu skici, nebo v rovině skici kolmo na rovnoběžnou čáru s osou
        const kt = f.direction === "normal" ? kn : lines.length === 1 ? axes.find((k) => eq(a[k], b[k])) : undefined;
        if (kt !== undefined) addReq(c, { id: `rib:${f.id}`, kind: "size", label: tr("tloušťka žebra {0} – {1}", f.name, fmt(f.thickness)), source: f.name, featureId: f.id, dim: "lin", value: f.thickness, axis: kt, span: [mid[kt] - f.thickness / 2, mid[kt] + f.thickness / 2], point: mid });
        if (f.direction === "normal" && lines.length === 1 && axes.every((k) => !eq(a[k], b[k]))) {
          const k = axes[1];
          const top = a[k] > b[k] ? a : b;
          if (interior(bbox, k, top[k], top[k])) addReq(c, { id: `ribend:${f.id}`, kind: "pos", label: tr("výška žebra {0} – {1} {2}", f.name, AXN[k], fmt(top[k])), source: f.name, featureId: f.id, dim: "lin", value: top[k], axis: k, at: [top[k]], point: top });
        }
        break;
      }
      case "thread":
      case "ext": {
        // R8 (vlna 24, kolo 4 – VER-R8 / REG-1-1): závit má dva rozměry – označení (Ø, párování hodnotou výše) a DÉLKU podél osy;
        // dřív se délka nevyžadovala a list bez ní prošel jako HOTOVO
        const tv = threadOfFeature(f);
        if (!tv || !(tv.length > 0)) break;
        const shaft = shaftThread(tv, bbox);
        const named = shaft && c.reqs.find((q) => q.dim === "thread" && q.byValue && !q.shaft && q.source === f.name);
        if (named) named.shaft = shaft;
        const dd = tv.dirDef;
        const pl = (f.type === "thread" ? placementOf(f) : null) ?? { position: tv.position, dir: dd?.kind === "vector" ? unit(dd.v) : dd?.kind === "axis" ? AXV[dd.axis] : (AXV[tv.axis ?? "Z"] ?? ([0, 0, 1] as Vec3)) };
        const ax = axisOf(pl.dir);
        const label = tr("délka závitu {0} – {1}", threadLabel(tv.designation), fmt(tv.length));
        if (!ax) {
          addReq(c, { id: `thrlen:${f.id}`, kind: "size", label, source: f.name, featureId: f.id, dim: "lin", value: tv.length, byValue: true });
          break;
        }
        const a = pl.position[ax.k];
        const b = a + ax.s * tv.length;
        addReq(c, { id: `thrlen:${f.id}`, kind: "size", label, source: f.name, featureId: f.id, dim: "lin", value: tv.length, axis: ax.k, span: [Math.min(a, b), Math.max(a, b)], point: [...pl.position] as Vec3 });
        break;
      }
      default:
        break;
    }
  }
  // díry na téže osové čáře (stejná souřadnice na ose polohy, rovnoběžné osy): kóta s pomocnou čárou na ose kterékoli z nich
  // určuje polohu všech (Chytré kóty kótují řadu děr jednou) – jiný bod se shodnou souřadnicí ne
  const allHoles = [...groups.values()].flatMap((g) => {
    const f = g.feats[0];
    const r = (f.kind === "tapped" && f.thread ? (threadByName(f.thread)?.d ?? f.diameter) : f.diameter) / 2;
    const ax = g.dir ? axisOf(g.dir) : null;
    return ax ? g.centers.map((c) => ({ c, r, ka: ax.k })) : [];
  });
  // vlna 27 (Q26-01, zbytek): vstupy šikmých děr na téže osové čáře jsou řada jako kolmé díry – dřív kontrola chtěla druhou kótu
  // „25“ a dokótovat ji odmítlo jako duplicitní (list agenta ✗)
  const skewAt = new Set<string>();
  for (const q of c.reqs) {
    if (!q.skew || !q.hole || !q.point || skewAt.has(q.point.join())) continue;
    skewAt.add(q.point.join());
    allHoles.push({ c: q.point, r: q.hole.r, ka: q.hole.ka });
  }
  for (const q of c.reqs) {
    const h = q.hole;
    if (!h || q.axis === undefined || !q.point) continue;
    const peers = allHoles.filter((x) => x.ka === h.ka && eq(x.c[q.axis!], q.point![q.axis!]) && Math.hypot(x.c[0] - q.point![0], x.c[1] - q.point![1], x.c[2] - q.point![2]) > 1e-6).map((x) => ({ c: x.c, r: x.r }));
    if (peers.length) h.peers = peers;
  }
  // díry po skupinách stejné specifikace: velikost s počtem (n×), hloubka; další rozměry díry (zahloubení, vrták závitu) hodnotou
  let gi = 0;
  for (const g of groups.values()) {
    const f = g.feats[0];
    const tapped = f.kind === "tapped" && !!f.thread;
    const t = tapped ? threadByName(f.thread!) : null;
    const value = tapped ? (t?.d ?? parseFloat(f.thread!.replace(/^m/i, ""))) : f.diameter;
    const r = (tapped ? value : f.diameter) / 2;
    const cnt = g.n > 1 ? `${g.n}× ` : "";
    const names = g.feats.map((x) => x.name).join(", ");
    const label = tapped ? `${cnt}${threadLabel(f.thread!)}${f.depth > 0 ? ` hl. ${fmt(f.depth)}` : ""}` : `${cnt}Ø${fmt(f.diameter)}${f.depth > 0 ? ` hl. ${fmt(f.depth)}` : tr(" skrz")}`;
    // N21-02: osy skupiny se liší – každá díra má vlastní; bez nich se první (výchozí) díra kruhového pole brala jinak než ostatní
    // a skupina děr z tělesa hlásila 15× u kóty 16×
    const dirs = !g.dir && g.dirs.length && g.dirs.every((d) => !!d) ? (g.dirs as Vec3[]) : undefined;
    const dir = g.dir ?? dirs?.[0] ?? [0, 0, 1];
    const ax = dirs ? null : axisOf(dir);
    const entry = ax ? g.feats.map((x) => x.position[ax.k]) : undefined;
    const holes = { centers: g.centers, dir, spec: f, ...(dirs ? { dirs } : {}), r, n: g.n, exact: g.exact && !!g.dir, ...(f.depth > 0 ? { depth: f.depth } : {}), ...(entry ? { entry, into: drillDir(f) } : {}) };
    addReq(c, { id: `hole:${gi}`, kind: "size", label, source: names, featureId: f.id, dim: tapped ? "thread" : "dia", value, holes, point: g.centers[0] });
    if (f.depth > 0) addReq(c, { id: `holedepth:${gi}`, kind: "size", label: tr("{0} (hloubka díry)", fmt(f.depth)), source: names, featureId: f.id, dim: "lin", value: f.depth, holes, ...(ax ? { axis: ax.k } : {}), point: g.centers[0] });
    // zahloubení, vrták závitu…: dosavadní očekávání hodnotou (bez hlavního průměru a hloubky)
    const more = expectedDims({ ...doc, features: [f] }, null, { aux: { cut: new Set(), skip: new Set(), bodies: [] } }).slice(1).filter((e) => e.label !== tr("{0} (hloubka díry)", fmt(f.depth)));
    const hint = { c: g.centers[0], dir, ...(entry ? { entry: entry[0], into: drillDir(f) } : {}) };
    more.forEach((e, i) => addReq(c, { id: `holex:${gi}:${i}`, kind: "size", label: e.label, source: names, featureId: f.id, dim: e.kind, value: e.value, byValue: true, hint, rows: g.centers }));
    gi++;
  }
  return { reqs: c.reqs, aux: aux.bodies, unchecked: c.unchecked };
}

/* ───────────────────────── párování ───────────────────────── */

/** kóta / popis leží na díře skupiny: střed kružnice (nebo značky skupiny) v pohledu, kde je díra kružnicí, nebo šipka na obvodu */
function onHole(x: CircFact, q: DimReq): boolean {
  const h = q.holes!;
  const along = (i: number) => Math.abs(dot(x.cam.d, h.dirs?.[i] ?? h.dir)) >= 0.999;
  if (!h.dirs && !along(0)) return false;
  const tol = Math.max(0.05, h.r * 0.05);
  return h.centers.some((p, i) => {
    if (h.dirs && !along(i)) return false;
    const c = projQ(x.cam, p);
    if (near2(x.c, c, tol) || !!x.tags?.some((t) => near2(t.c, c, tol))) return true;
    if (!x.tip) return false;
    // odkaz popisu končí na kružnici díry; u závitu (r = jmenovitý průměr / 2) i na kružnici vrtáku (≈ 0,8 r) – „M8 ↧10“ (fáze 2)
    const dist = Math.hypot(x.tip[0] - c[0], x.tip[1] - c[1]);
    return Math.abs(dist - h.r) <= Math.max(tol, 0.5) || (dist >= 0.75 * h.r && dist <= h.r);
  });
}
/**
 * vlna 26 (V26-07): popis „Ø6 ↧25“ šikmé díry v řezu / pohledu, kde její osa leží v rovině pohledu – šipka na díře (do poloměru od
 * osy, od vstupu nejvýš na hloubku díry). V pohledu ve směru osy platí `onHole`. `side` = i díra podél osy modelu: popis
 * „Ø8 ↧8“ v podélném řezu příčného vrtu nese i jeho hloubku (jinak ji kontrola chtěla ještě jednou jako kótu).
 */
function onSkewHole(x: CircFact, q: DimReq, side = false): boolean {
  const h = q.holes!;
  if (!x.tip || (q.axis !== undefined && !side)) return false;
  return h.centers.some((p, i) => {
    const d = h.dirs?.[i] ?? h.dir;
    if ((!side && d.some((n) => Math.abs(n) > 0.9999)) || Math.abs(dot(x.cam.d, d)) > 1e-3) return false;
    const c = projQ(x.cam, p);
    const e = projQ(x.cam, add(p, d));
    const [ux, uy] = [e[0] - c[0], e[1] - c[1]];
    const [tx, ty] = [x.tip![0] - c[0], x.tip![1] - c[1]];
    const t = Math.abs(tx * ux + ty * uy);
    return Math.abs(tx * uy - ty * ux) <= h.r + 0.1 && t <= (h.depth ?? Infinity) + h.r;
  });
}
/** … a má hodnotu skupiny (Ø, závit M, poloměr) */
const hitsHole = (x: CircFact, q: DimReq) => (x.kind === "rad" ? eq(x.value, q.holes!.r) : eq(x.value, q.value) || (q.dim === "thread" && x.kind === "dia" && eq(x.value, q.value))) && (onHole(x, q) || onSkewHole(x, q));
/** řádek tabulky děr se středem v bodě `p` (pohled tabulky) */
const tableIndex = new WeakMap<Facts["table"], Map<string, PointIndex>>();
const inTable = (f: Facts, views: readonly CheckView[], p: Vec3): Facts["table"][number][] => {
  if (!f.table.length) return [];
  let by = tableIndex.get(f.table);
  if (!by) {
    by = new Map();
    for (const key of new Set(f.table.map((r) => r.view))) {
      const rows = f.table.flatMap((r, i) => (r.view === key ? [i] : []));
      by.set(key, new PointIndex(rows.map((i) => f.table[i].c), rows));
    }
    tableIndex.set(f.table, by);
  }
  return [...by].flatMap(([key, ix]) => {
    const cam = views.find((x) => x.key === key)?.cam;
    if (!cam) return [];
    const q = projQ(cam, p);
    return ix.near(q).map((i) => f.table[i]).filter((r) => near2(r.c, q, 0.05));
  });
};
/** velká deska (RZ28-06): rozměr je v celém popisu díry v tabulce, a to u každé díry skupiny */
const inRowText = (f: Facts, views: readonly CheckView[], centers: readonly Vec3[], mark: "↧" | "Ø", value: number) =>
  f.table.length > 0 && centers.every((p) => inTable(f, views, p).some((r) => [...(r.text ?? "").matchAll(new RegExp(`${mark}\\s*${NUM}`, "g"))].some((m) => eq(num(m[1]), value))));

/**
 * Díra splněná jen hodnotou textu („Ø10“ někde na listu), když ten popis prokazatelně patří jiné díře téhož průměru („Ø10 ↧90“ z boku
 * a „Ø10 ↧25“ zepředu): na listu chybí. Dřív kontrola list uznala a druhá díra zůstala bez popisu.
 */
function foreignText(reqs: readonly DimReq[], f: Facts, used: ReadonlyMap<number, string[]>): void {
  const sizes = reqs.filter((q) => q.holes && q.kind === "size" && q.dim !== "lin");
  for (const q of sizes) {
    if (q.status !== "ok" || q.why !== tr("podle textu kóty – poloha popisu neověřena")) continue;
    const own = f.circ.filter((x) => eq(x.value, q.value) && !onSkewHole(x, q, true) && sizes.some((r) => r !== q && ((used.get(x.i) ?? []).includes(r.id) || onSkewHole(x, r, true)))).reduce((n, x) => n + x.count, 0);
    if (!own || (q.have ?? 0) - own >= q.holes!.n) continue;
    q.have = Math.max(0, (q.have ?? 0) - own);
    q.status = q.have ? "partial" : "missing";
    delete q.why;
    if (q.have) q.why = tr("na listu {0}× z {1}×", q.have, q.holes!.n);
  }
}

function matchReq(q: DimReq, f: Facts, views: readonly CheckView[], baked: boolean, used: Map<number, string[]>): void {
  const tols: string[] = [];
  const take = (i: number, tol: string) => {
    used.set(i, [...(used.get(i) ?? []), q.id]);
    tols.push(tol);
  };
  const done = (st: ReqStatus, why?: string) => {
    q.status = st;
    if (why) q.why = why;
    if (tols.length) q.tols = tols;
  };
  // úhel (M1-18): úhlová kóta s ramenem na prvku v pohledu, kde je úhel vidět skutečně (cad/dim-angles.ts)
  if (q.ang) {
    const hit = angMatch(q.ang, f.ang, views);
    if (hit) {
      take(hit.i, hit.tol);
      return done("ok");
    }
    const vs = angViews(q.ang, views);
    if (vs.length) q.view = vs[0];
    return done("missing", vs.length ? undefined : angNoViewWhy(q.ang));
  }
  // Ø prolisu (R4O1-10): popis / kóta Ø v pohledu podél osy se středem nebo šipkou na prolisu, nebo délková kóta „Ø“ přes osu
  // z boku – počet kusů z „2× Ø12“ (jinak by Ø10 lemu díry vedle splnil i Ø10 prolisu hodnotou)
  if (q.form) {
    const fm = q.form;
    let have = 0;
    for (const x of f.circ) {
      if (x.kind !== "dia" || !eq(x.value, q.value) || Math.abs(dot(x.cam.d, fm.dir)) < 0.999) continue;
      const on = fm.centers.some((c) => {
        const pc = projQ(x.cam, c);
        return (x.r !== undefined && Math.hypot(x.c[0] - pc[0], x.c[1] - pc[1]) < 0.05) || (!!x.tip && Math.hypot(x.tip[0] - pc[0], x.tip[1] - pc[1]) <= fm.r + 1);
      });
      if (!on) continue;
      have += x.count;
      take(x.i, x.tol);
    }
    for (const x of f.lin) {
      if (!x.dia || !eq(x.value, q.value) || Math.abs(fm.dir[x.k]) > 1e-3 || !fm.centers.some((c) => eq((x.c1 + x.c2) / 2, c[x.k]))) continue;
      have += 1;
      take(x.i, x.tol);
    }
    const n = fm.centers.length;
    q.have = have;
    if (have >= n) return done("ok");
    return done(have ? "partial" : "missing", have ? tr("na listu {0}× z {1}×", have, n) : undefined);
  }
  if (q.rows && q.kind === "size" && (q.dim === "dia" || q.dim === "lin") && inRowText(f, views, q.rows, q.dim === "dia" ? "Ø" : "↧", q.value)) return done("ok", tr("tabulka děr"));
  // skupina děr: počet kusů z popisů / kót průměru se středem v díře skupiny („2× Ø8“ = 2 kusy) a z tabulky děr
  if (q.holes && q.kind === "size" && q.dim !== "lin") {
    const h = q.holes;
    let have = 0;
    for (const x of f.circ) {
      if (!hitsHole(x, q)) continue;
      have += x.count;
      take(x.i, x.tol);
    }
    have += new Set(h.centers.flatMap((p) => inTable(f, views, p))).size;
    // vlna 26 (V26-07): Ø díry v podélném pohledu / řezu – délková kóta „Ø“ přes osu díry (dřív jen shoda textu, takže tolerance
    // H7 na té kótě funkční díře nestačila a export se odmítl)
    if (have < h.n && q.dim === "dia")
      for (const x of f.lin) {
        if (!x.dia || !eq(x.value, q.value) || Math.abs(h.dir[x.k]) > 1e-3 || !h.centers.some((c) => eq((x.c1 + x.c2) / 2, c[x.k]))) continue;
        have += Math.max(1, Number(/^\s*(\d+)\s*×/.exec(x.label)?.[1] ?? 1));
        take(x.i, x.tol);
      }
    // žádná kóta / popis na díře skupiny (kóty zapečené v pohledu, díry zadané odkazem, popis mimo kružnici): počet z textů
    // kót „4× Ø10“ hodnotou – i tak se počet kusů hlídá, a výsledek to říká
    let byText = false;
    if (!have) {
      have = f.texts.filter((t) => (t.kind === q.dim || (q.dim === "dia" && t.kind === "thread")) && eq(t.value, q.value)).reduce((s, t) => s + t.count, 0);
      byText = have > 0 && !baked;
    }
    q.have = have;
    if (have >= h.n) return done("ok", byText ? tr("podle textu kóty – poloha popisu neověřena") : undefined);
    return done(have ? "partial" : "missing", have ? tr("na listu {0}× z {1}×", have, h.n) : undefined);
  }
  // hloubka díry: popis té díry s ↧ / hl. a touto hodnotou, nebo kóta podél osy díry od vstupu – ne libovolné číslo
  if (q.holes && q.kind === "size" && q.dim === "lin") {
    const hit = f.circ.find((x) => x.depth.some((d) => eq(d, q.value)) && (onHole(x, q) || onSkewHole(x, q, true)));
    if (hit) {
      take(hit.i, hit.tol);
      return done("ok");
    }
    if (inRowText(f, views, q.holes.centers, "↧", q.value)) return done("ok", tr("tabulka děr"));
    // kóta podél osy díry od vstupu, která leží NA díře (konec v obrysu díry v pohledu) – ne libovolná „10“ jinde na listu
    const h = q.holes;
    const onIt = (x: LinFact) => x.ko !== null && h.centers.some((p) => [x.o1, x.o2].some((o) => Math.abs(o - p[x.ko!]) <= h.r + 0.05));
    const lf = q.axis !== undefined ? f.lin.find((x) => x.k === q.axis && eq(x.value, q.value) && (h.entry ?? []).some((e) => eq(x.c1, e) || eq(x.c2, e)) && onIt(x)) : undefined;
    if (lf) {
      take(lf.i, lf.tol);
      return done("ok");
    }
    if (baked && f.texts.some((t) => t.kind === "lin" && eq(t.value, q.value))) return done("ok");
    return done("missing");
  }
  if (q.kind === "size" && q.span && q.axis !== undefined) {
    // velikost s geometrií: kóta téže osy a délky s koncem na hraně prvku (celkový rozměr: kdekoli na ose); šířka / délka
    // kapsy, výřezu, obrysu (`chain`): kóta přes OBĚ hrany – kóta polohy od kraje se shodnou hodnotou velikost neurčuje
    const overall = q.source === SRC_OVERALL();
    const [s0, s1] = q.span;
    const onEdge = (x: LinFact) => (q.chain ? (eq(x.c1, s0) && eq(x.c2, s1)) || (eq(x.c1, s1) && eq(x.c2, s0)) : [x.c1, x.c2].some((v) => eq(v, s0) || eq(v, s1)));
    const lf = f.lin.find((x) => x.k === q.axis && !x.ord && eq(x.value, q.value) && (overall || onEdge(x)));
    if (lf) {
      take(lf.i, lf.tol);
      return done("ok");
    }
    // délka drážky i vzdáleností středů koncových oblouků (OPP1-14)
    const cc = q.ctc;
    const lc = cc ? f.lin.find((x) => x.k === q.axis && !x.ord && eq(x.value, cc[1] - cc[0]) && [x.c1, x.c2].some((v) => eq(v, cc[0]) || eq(v, cc[1]))) : undefined;
    if (lc) {
      take(lc.i, lc.tol);
      return done("ok");
    }
    // šířka drážky i poloměrem / průměrem koncového oblouku (R = polovina šířky): kóta / popis se středem na oblouku v pohledu
    // podél osy oblouku, nebo s odkazem na oblouk (RES6-VD2-KAPSA)
    const ae = q.arcEnds;
    const af = ae
      ? f.circ.find((x) => {
          if (!(x.kind === "rad" ? eq(x.value, ae.r) : x.kind === "dia" && eq(x.value, 2 * ae.r)) || Math.abs(dot(x.cam.d, ae.dir)) < 0.999) return false;
          const tol = Math.max(0.05, ae.r * 0.05);
          return ae.centers.some((cc) => {
            const pc = projQ(x.cam, cc);
            return near2(x.c, pc, tol) || (!!x.tip && Math.abs(Math.hypot(x.tip[0] - pc[0], x.tip[1] - pc[1]) - ae.r) <= Math.max(tol, 0.5));
          });
        })
      : undefined;
    if (af) {
      take(af.i, af.tol);
      return done("ok");
    }
    // délka závitu i z popisu závitu s hloubkou „M20 ↧25“ (vnitřní závit)
    const tc = q.id.startsWith("thrlen:") ? f.circ.find((x) => x.kind === "thread" && x.depth.some((d) => eq(d, q.value))) : undefined;
    if (tc) {
      take(tc.i, tc.tol);
      return done("ok");
    }
    // rotační díl: celkový rozměr = největší Ø (kóta průměru)
    const dia = overall ? (f.circ.find((x) => x.kind === "dia" && eq(x.value, q.value)) ?? f.lin.find((x) => x.dia && eq(x.value, q.value))) : undefined;
    if (dia) {
      take(dia.i, dia.tol);
      return done("ok");
    }
    // celkový rozměr kreslený mimo poznámky listu (vygenerované kóty celkových rozměrů, souřadnicové kóty) – hodnotou
    if ((baked || overall) && f.texts.some((t) => (t.kind === "lin" || (overall && t.kind === "dia")) && eq(t.value, q.value))) return done("ok");
    return done("missing");
  }
  if (q.kind === "size") {
    // dosavadní očekávání hodnotou (zaoblení, sražení, rozteč, skica, rotační díl…): druh a hodnota kóty
    const same = (k: DimKind) => k === q.dim || (q.dim === "dia" && k === "thread");
    const lf = q.dim === "lin" ? f.lin.find((x) => !x.dia && eq(x.value, q.value)) : q.dim === "dia" ? f.lin.find((x) => x.dia && eq(x.value, q.value)) : undefined;
    const cf = f.circ.find((x) => same(x.kind) && eq(x.value, q.value)) ?? (q.dim === "lin" ? f.circ.find((x) => x.depth.some((d) => eq(d, q.value))) : undefined);
    const hit = lf ?? cf;
    if (hit) {
      take(hit.i, hit.tol);
      return done("ok");
    }
    // dosavadní párování hodnotou (texty kót listu: popisy „⌴ Ø15“, „1×45°“, „M20×1,5“, zapečené kóty)
    if (f.texts.some((t) => same(t.kind) && eq(t.value, q.value))) return done("ok");
    return done("missing");
  }
  // poloha: délková kóta téže osy končící na souřadnici prvku (ne jen jeho vlastní velikost), osa souměrnosti, tabulka děr
  const ats = q.at ?? [];
  const own = q.span;
  const isOwn = (x: LinFact) => !!own && ((eq(x.c1, own[0]) && eq(x.c2, own[1])) || (eq(x.c1, own[1]) && eq(x.c2, own[0])));
  // konec kóty na souřadnici `a`, jehož pomocná čára vede na osu díry (u ostatních prvků každý konec se shodnou souřadnicí)
  const endAt = (x: LinFact, a: number) => (eq(x.c1, a) && onAxis(x, x.o1, q)) || (eq(x.c2, a) && onAxis(x, x.o2, q));
  // pomocná kóta v závorce polohu neurčuje (OPP1-13: jediná definice polohy nesmí být informativní kóta)
  const lf = f.lin.find((x) => x.k === q.axis && !x.aux && ats.some((a) => endAt(x, a)) && !isOwn(x));
  if (q.datum) {
    // funkční prvek se základnou na téže ose: kóta od základny (i souřadnicová kóta s počátkem v základně)
    const d = q.datum;
    const dl = f.lin.find((x) => x.k === q.axis && !x.aux && ats.some((a) => (eq(x.c1, a) && onAxis(x, x.o1, q) && eq(x.c2, d.c)) || (eq(x.c2, a) && onAxis(x, x.o2, q) && eq(x.c1, d.c))));
    if (dl) {
      take(dl.i, dl.tol);
      return done("ok");
    }
    if (lf) {
      take(lf.i, lf.tol);
      return done("partial", tr("kóta polohy není od základny {0}", d.label));
    }
  }
  if (lf) {
    take(lf.i, lf.tol);
    return done("ok");
  }
  const mid = own ? (own[0] + own[1]) / 2 : ats[0];
  if (f.centers.some((x) => x.k === q.axis && eq(x.c, mid))) return done("ok", tr("osa souměrnosti"));
  const pf = q.pcd ? pcdFact(q, f) : null;
  if (pf) {
    take(pf.i, pf.tol);
    return done("ok", tr("roztečná kružnice Ø{0}", fmt(q.pcd!.d)));
  }
  if (q.point && inTable(f, views, q.point).length) return done("ok", tr("tabulka děr"));
  // kóty zapečené v pohledu (Auto / jen celkové) jsou jen texty: polohu z nich nejde ověřit, a proto NENÍ okótovaná (R8 – kontrola
  // z geometrie, ne z čísla v textu; vlna 24, kolo 4: dřív „nezkontrolováno“ a list agenta prošel jako HOTOVO)
  if (baked) return done("missing", BAKED_POS());
  return done("missing");
}

/**
 * R4O1-1 (vlna 24, kolo 6): kóty listu rozdělené na určující a pomocné (v závorce, ISO 129-1). Pomocné se k párování
 * velikostí, úhlů a celkových rozměrů nepouštějí (`facts`); `aux` je drží pro výpis „na listu jen pomocná kóta“. Z textů listu
 * (párování hodnotou) se odebere text každé pomocné kóty průměru / poloměru a každé úhlové kóty – „(Ø10)“ by jinak hodnotou
 * splnil Ø10 a „60°“ / „(60°)“ (čte se jako délka 60) celkový rozměr 60.
 */
export function splitAux(f: Facts, anns: readonly DrawingAnnotation[]): { facts: Facts; aux: Pick<Facts, "lin" | "circ" | "ang" | "cham"> } {
  const auxI = new Set(anns.flatMap((a, i) => (isAuxDim(a) ? [i] : [])));
  const texts = [...f.texts];
  const drop = (pred: (t: Facts["texts"][number]) => boolean) => {
    const j = texts.findIndex(pred);
    if (j >= 0) texts.splice(j, 1);
  };
  for (const x of f.circ) if (auxI.has(x.i)) drop((t) => t.kind === x.kind && /^\s*\(/.test(t.text) && eq(t.value, x.value));
  for (const x of f.ang) drop((t) => t.kind === "lin" && /°/.test(t.text) && Math.abs(t.value - x.value) < 0.06);
  if (!auxI.size) return { facts: { ...f, texts }, aux: { lin: [], circ: [], ang: [], cham: [] } };
  const is = (x: { i: number }) => auxI.has(x.i);
  return {
    facts: { ...f, texts, lin: f.lin.filter((x) => !x.aux && !is(x)), circ: f.circ.filter((x) => !is(x)), ang: f.ang.filter((x) => !is(x)), cham: f.cham.filter((x) => !is(x)) },
    aux: { lin: f.lin.filter((x) => x.aux || is(x)), circ: f.circ.filter(is), ang: f.ang.filter(is), cham: f.cham.filter(is) },
  };
}

/** konce `a`, `b` na ose `k` spojené řetězem délkových kót (bez pomocných) – rozměr je určený součtem článků */
function chained(f: Facts, k: number, a: number, b: number): boolean {
  const xs = f.lin.filter((x) => x.k === k);
  const seen = [a];
  for (let n = 0; n < seen.length && n < 400; n++)
    for (const x of xs)
      for (const [p, q] of [[x.c1, x.c2], [x.c2, x.c1]] as const) if (eq(p, seen[n]) && !seen.some((c) => eq(c, q))) seen.push(q);
  return seen.some((c) => eq(c, b));
}

/**
 * Položky velikosti (i úhel, Ø, sražení, celkový rozměr), které nesplnila žádná určující kóta, ale na listu je pro ně POMOCNÁ
 * kóta: celkový rozměr / velikost s intervalem, jejíž konce spojuje řetěz určujících kót (ISO 129-1 – celková v závorce u
 * úplného řetězu), je splněná; jinak zůstává chybějící s vysvětlením „na listu jen pomocná kóta … – rozměr neurčuje“.
 */
function auxOnly(reqs: DimReq[], f: Facts, aux: Pick<Facts, "lin" | "circ" | "ang" | "cham">, refOf: (i: number) => string = (i) => `a${i + 1}`): void {
  if (!aux.lin.length && !aux.circ.length && !aux.ang.length && !aux.cham.length) return;
  for (const q of reqs) {
    if (q.kind !== "size" || (q.status !== "missing" && q.status !== "partial")) continue;
    let hit: { i: number; label: string } | undefined;
    if (q.ang) {
      // úhel osy od osy modelu i jeho doplněk do 90° / 180° (kóta úhlu ke hraně); u kužele i sklon k ose (polovina vrcholového)
      const x = aux.ang.find((y) => [q.value, 90 - q.value, 180 - q.value, q.value / 2, 90 - q.value / 2].some((v) => Math.abs(y.value - v) < 0.06));
      if (x) hit = { i: x.i, label: `(${fmt(x.value)}°)` };
    } else {
      const lin = aux.lin.find((x) => (q.axis === undefined || x.k === q.axis) && eq(x.value, q.value) && (q.dim === "dia" ? x.dia : !x.dia));
      // konce rozměru: interval položky, jinak konce samotné pomocné kóty (délka válce z historie nemá interval)
      const ends = lin && (q.span && q.axis !== undefined ? ([q.axis, q.span[0], q.span[1]] as const) : ([lin.k, lin.c1, lin.c2] as const));
      if (lin && ends && !q.holes && !lin.dia && chained(f, ends[0], ends[1], ends[2])) {
        q.status = "ok";
        q.why = tr("určeno řetězem kót – pomocná ({0}) jen informuje", fmt(lin.value));
        continue;
      }
      const circ = aux.circ.find((x) => eq(x.value, q.value) && (x.kind === q.dim || (q.dim === "dia" && x.kind === "thread") || (q.dim === "thread" && x.kind === "dia")));
      const cham = aux.cham.find((x) => eq(x.value, q.value));
      if (lin) hit = { i: lin.i, label: `(${lin.dia ? "Ø" : ""}${fmt(lin.value)})` };
      else if (circ) hit = { i: circ.i, label: `(${circ.kind === "dia" ? "Ø" : circ.kind === "rad" ? "R" : circ.kind === "thread" ? "M" : ""}${fmt(circ.value)})` };
      else if (cham) hit = { i: cham.i, label: `(${cham.label})` };
    }
    if (!hit) continue;
    q.why = tr("na listu jen pomocná kóta {0} ({1}) – v závorce je informativní a rozměr neurčuje (ISO 129-1): odeberte závorku (výkres upravit {1} pomocná=ne)", hit.label, refOf(hit.i));
  }
}

/**
 * Pomocná čára kóty (od bodu kóty – souřadnice `o` na druhé ose pohledu `x.ko` – ke kótovací čáře) vede na osu díry
 * požadavku `q`: v pohledu podél osy díry prochází kružnicí / středem (r + 2 mm přesahu osové čáry), v pohledu z boku na čáře osy v rozsahu dílu. Požadavek bez díry → vždy (dosavadní párování
 * souřadnicí). Druhá osa kóty neznámá → ne (slabší tvrzení).
 */
function onAxis(x: LinFact, o: number, q: DimReq): boolean {
  const h = q.hole;
  if (!h) return true;
  if (x.ko === null || !Number.isFinite(o) || !q.point) return false;
  // pomocná čára vede od bodu kóty ke kótovací čáře (je-li poloha čáry známá); jinak jen bod kóty
  const lo = Number.isFinite(x.line) ? Math.min(o, x.line) : o;
  const hi = Number.isFinite(x.line) ? Math.max(o, x.line) : o;
  // pohled z boku: pomocná čára na čáře osy díry v rozsahu dílu
  if (x.ko === h.ka) return hi >= h.lo - 0.5 && lo <= h.hi + 0.5;
  // pohled podél osy: pomocná čára prochází kružnicí / středem díry nebo jiné díry na téže osové čáře (s krátkým přesahem
  // osové čáry, ISO 128: ~2 mm)
  const ko = x.ko;
  return [{ c: q.point, r: h.r }, ...(h.peers ?? [])].some((p) => p.c[ko] >= lo - (p.r + 2) && p.c[ko] <= hi + (p.r + 2));
}

/**
 * Poloha výchozí díry kruhového pole z roztečné kružnice: kóta / popis Ø d v pohledu podél osy pole se středem ve středu
 * pole, a poloha středu pole na téže ose je na listu (osa souměrnosti nebo délková kóta končící na středu) – jinak null.
 */
function pcdFact(q: DimReq, f: Facts): CircFact | null {
  const p = q.pcd!;
  const k = q.axis!;
  // vlna 25 kolo 5 (A15): natočené pole kolem osy dílu – střed pole určuje obrys dílu nebo soustředný průměr v témže pohledu
  // (popis ve středu, nebo jeho odkaz končí na kružnici se středem ve středu pole)
  const concentric =
    (p.ang !== undefined || p.n !== undefined) &&
    (!!p.partAxis ||
      f.circ.some((x) => {
        if (x.kind !== "dia" || eq(x.value, p.d) || Math.abs(dot(x.cam.d, p.dir)) < 0.999) return false;
        const c = projQ(x.cam, p.center);
        const dist = Math.hypot(x.c[0] - c[0], x.c[1] - c[1]);
        return dist < 0.05 || Math.abs(dist - x.value / 2) < 0.05;
      }));
  const located = concentric || f.centers.some((x) => x.k === k && eq(x.c, p.center[k])) || f.lin.some((x) => x.k === k && !x.aux && (eq(x.c1, p.center[k]) || eq(x.c2, p.center[k])));
  if (!located) return null;
  // počet otvorů řady: u roztečné kružnice, nebo u popisu otvorů v témže pohledu („12× Ø5 skrz rovnoměrně“)
  const hasCount = (x: CircFact) => new RegExp(`(^|\\s)${p.n}×`).test(x.label) || f.circ.some((y) => y.view === x.view && y.count === p.n);
  return f.circ.find((x) => x.kind === "dia" && eq(x.value, p.d) && Math.abs(dot(x.cam.d, p.dir)) >= 0.999 && near2(x.c, projQ(x.cam, p.center), 0.05) && (p.ang === undefined || labelHasAngle(x.label, p.ang)) && (p.n === undefined || hasCount(x))) ?? null;
}

/* ───────────────────────── tolerance ───────────────────────── */

/** Přesná tolerance: pásmo ≤ 0,05 mm (±0,02; +0,03/0) nebo stupeň IT 7 a jemnější (H7, h6, js5). */
export function tightTolerance(tol: string): boolean {
  const s = tol.replace(/−/g, "-").replace(/,/g, ".").trim();
  if (!s) return false;
  const fit = /(?:^|\s)[A-Za-z]{1,2}(\d{1,2})(?:\/[A-Za-z]{1,2}(\d{1,2}))?(?:\s|$)/.exec(` ${s} `);
  if (fit) return Number(fit[1]) <= 7 || (!!fit[2] && Number(fit[2]) <= 7);
  const pm = /±\s*(\d*\.?\d+)/.exec(s);
  if (pm) return 2 * Number(pm[1]) <= 0.05 + 1e-9;
  const devs = [...s.matchAll(/([+-]?\s*\d*\.?\d+)/g)].map((m) => Number(m[1].replace(/\s/g, "")));
  if (devs.length >= 2) return Math.abs(devs[0] - devs[1]) <= 0.05 + 1e-9;
  return false;
}
const normTol = (s: string) => s.replace(/\s+/g, "").replace(/,/g, ".").replace(/−/g, "-").toLowerCase();

/* ───────────────────────── funkční prvky a základny ───────────────────────── */

/** Základny vyznačené v modelu: písmeno, osa a souřadnice roviny (jen rovinné plochy kolmé na osu souřadnic). */
export function datumsOf(marks: readonly FunctionalMark[] | undefined, rev?: string): { label: string; k: 0 | 1 | 2; c: number }[] {
  return (marks ?? []).flatMap((m) => {
    if (m.kind !== "datum" || m.geom?.t !== "plane" || markStale(m, rev)) return [];
    const ax = axisOf(m.geom.n);
    return ax ? [{ label: m.label ?? "?", k: ax.k, c: m.geom.c[ax.k] }] : [];
  });
}

/** označená plocha (ne prvek historie) ze starší revize modelu – snímek geometrie pro nynější model neplatí */
const markStale = (m: FunctionalMark, rev: string | undefined): boolean => !m.feature && !!m.face && !!m.rev && !!rev && m.rev !== rev;
const staleMarkText = (what: string, m: FunctionalMark, rev: string): string =>
  tr("{0}: plocha F{1} označena na modelu {2}, model je teď {3} – označte ji znovu ({4})", what, (m.face?.index ?? 0) + 1, m.rev ?? "?", rev, m.kind === "datum" ? tr("základna {0} F{1}", m.label ?? "?", (m.face?.index ?? 0) + 1) : tr("funkční F{0}", (m.face?.index ?? 0) + 1) + (m.tol ? ` ${m.tol}` : ""));

/** Funkční prvky do požadavků: prvek historie (díra, kapsa…) → jeho položky; rovinná plocha → poloha; válcová plocha → díra / Ø. */
type ProfileBounds = { box: [Vec3, Vec3]; at: Set<string> };
const boundKey = (k: number, c: number) => `${k}:${(Math.round(c * 1000) / 1000 + 0).toFixed(3)}`;
/**
 * hranice profilu skici v osách modelu (souhra kola 7b „funkční profil“ s R8 – položky z výsledného tělesa): souřadnice
 * obrysů na osách skici, roviny začátku / konce vysunutí na normále a obálka profilu; obecná rovina → null
 */
function profileBounds(doc: CadDoc, skId: string): ProfileBounds | null {
  const sk = doc.features.find((x): x is Extract<Feature, { type: "sketch" }> => x.type === "sketch" && x.id === skId);
  if (!sk) return null;
  const axes = planeAxes(sk.plane);
  const o = sketchPt(sk.plane, 0, 0);
  if (!axes || !o) return null;
  const nk = ([0, 1, 2] as const).find((k) => !axes.includes(k))!;
  const at = new Set<string>();
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  const put = (u: number, v: number, edge: boolean) => {
    const p = sketchPt(sk.plane, u, v);
    if (!p) return;
    for (const k of axes) {
      lo[k] = Math.min(lo[k], p[k]);
      hi[k] = Math.max(hi[k], p[k]);
      if (edge) at.add(boundKey(k, p[k]));
    }
  };
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === "circle") {
      put(e.cx - e.r, e.cy - e.r, false);
      put(e.cx + e.r, e.cy + e.r, false);
      put(e.cx, e.cy, true);
    } else if (e.type === "rect") {
      const turned = Math.round(e.angle / 90) % 2 !== 0;
      const [hw, hh] = turned ? [e.h / 2, e.w / 2] : [e.w / 2, e.h / 2];
      put(e.cx - hw, e.cy - hh, true);
      put(e.cx + hw, e.cy + hh, true);
    } else if (e.type === "line") {
      put(e.a[0], e.a[1], true);
      put(e.b[0], e.b[1], true);
    }
  }
  if (!Number.isFinite(lo[axes[0]])) return null;
  const c0 = o[nk];
  const ends = [c0];
  for (const f of doc.features)
    if (!f.suppressed && f.type === "extrude" && f.sketchId === skId) {
      const d = Math.abs(f.distance);
      ends.push(...(f.symmetric ? [c0 - d / 2, c0 + d / 2] : [c0 - d, c0 + d]));
    }
  for (const c of ends) at.add(boundKey(nk, c));
  lo[nk] = Math.min(...ends);
  hi[nk] = Math.max(...ends);
  return { box: [lo, hi], at };
}
/** položka výsledného tělesa (rovina, osa) na hranici profilu a uvnitř jeho obálky */
function onProfile(q: DimReq, pb: ProfileBounds): boolean {
  if (q.kind !== "pos" || q.axis === undefined || !/^brep:(plane|axis):/.test(q.id)) return false;
  if (!pb.at.has(boundKey(q.axis, q.value))) return false;
  const p = q.point;
  return !p || [0, 1, 2].every((k) => k === q.axis || (p[k] >= pb.box[0][k] - 0.01 && p[k] <= pb.box[1][k] + 0.01));
}

function applyMarks(doc: CadDoc, reqs: DimReq[], unchecked: string[]): { n: number; stale: number } {
  const marks = (doc.functional ?? []).filter((m) => m.kind === "functional");
  const rev = doc.functional?.some((m) => m.rev) ? modelRev(doc) : undefined;
  const datums = datumsOf(doc.functional, rev);
  let stale = 0;
  for (const m of doc.functional ?? [])
    if (m.kind === "datum" && markStale(m, rev)) {
      unchecked.push(staleMarkText(tr("základna {0}", m.label ?? "?"), m, rev!));
      stale++;
    }
  let n = 0;
  for (const m of marks) {
    const label = markLabel(doc, m);
    // plocha označená na jiné revizi modelu: snímek geometrie neplatí – nekontrolovat podle něj (nezkontrolováno, označit znovu)
    if (markStale(m, rev)) {
      unchecked.push(staleMarkText(tr("funkční {0}", label), m, rev!));
      stale++;
      continue;
    }
    if (m.profile) {
      // profil jako celek (kolo 7b): všechny velikosti a polohy obrysů skici – i u prvků, které z ní vznikají (vysunutí, rotace)
      const sk = m.profile;
      const users = new Set([sk, ...doc.features.filter((f) => "sketchId" in f && (f as { sketchId?: string }).sketchId === sk).map((f) => f.id)]);
      // R8 (vlna 24): polohy z výsledného tělesa (roviny stěn a dna kapsy, osy) nenesou prvek – k profilu patří, leží-li na jeho hranici
      const pb = profileBounds(doc, sk);
      const own = reqs.filter((q) => (q.featureId !== undefined && users.has(q.featureId)) || (!!pb && onProfile(q, pb)));
      if (!doc.features.some((f) => f.id === sk)) unchecked.push(tr("funkční {0}: skica už v dílu není", label));
      else if (!own.length) unchecked.push(tr("funkční {0}: profil nemá rozměry, které kontrola zná", label));
      else {
        for (const q of own) {
          q.functional = true;
          if (m.tol && q.kind === "size") q.tol = m.tol;
          const d = q.kind === "pos" ? datums.find((x) => x.k === q.axis) : undefined;
          if (d && !(q.at ?? []).some((a) => eq(a, d.c))) q.datum = { label: d.label, c: d.c };
        }
        n++;
      }
      continue;
    }
    let fid = m.feature;
    if (!fid && m.geom?.t === "cyl") {
      // válcová plocha = díra / odebraný válec se stejnou osou a poloměrem
      const g = m.geom;
      const hit = reqs.find((q) => q.holes && Math.abs(q.holes.r - g.r) < 0.01 && Math.abs(Math.abs(dot(q.holes.dir, unit(g.axis))) - 1) < 1e-3 && q.holes.centers.some((p) => Math.hypot(...(cross(unit(g.axis), [p[0] - g.c[0], p[1] - g.c[1], p[2] - g.c[2]]) as [number, number, number])) < 0.05));
      fid = hit?.featureId;
      const solo = fid ? undefined : reqs.find((q) => q.alone && q.brepGeom?.cyls?.some((c) => c.face === m.face?.index));
      if (solo) {
        solo.functional = true;
        if (m.tol) solo.tol = m.tol;
        n++;
        continue;
      }
      if (!fid) {
        const q: DimReq = { id: `mark:${m.id}`, kind: "size", label: tr("Ø{0} ({1})", fmt(2 * g.r), label), source: label, dim: "dia", value: 2 * g.r, byValue: true, functional: true, ...(m.tol ? { tol: m.tol } : {}), status: "missing" };
        reqs.push(q);
        n++;
        continue;
      }
    }
    if (fid) {
      const own = reqs.filter((q) => q.featureId === fid || (q.holes && q.source.split(", ").includes(doc.features.find((f) => f.id === fid)?.name ?? "\u0000")));
      if (!own.length) {
        unchecked.push(tr("funkční {0}: prvek nemá rozměry, které kontrola zná", label));
        continue;
      }
      for (const q of own) {
        if (m.sizeOnly && q.kind !== "size") continue;
        q.functional = true;
        if (m.tol && q.kind === "size") q.tol = m.tol;
        const d = q.kind === "pos" ? datums.find((x) => x.k === q.axis) : undefined;
        if (d && !(q.at ?? []).some((a) => eq(a, d.c))) q.datum = { label: d.label, c: d.c };
      }
      n++;
      continue;
    }
    if (m.geom?.t === "plane") {
      const ax = axisOf(m.geom.n);
      if (!ax) {
        unchecked.push(tr("funkční {0}: šikmá plocha", label));
        continue;
      }
      const cc = m.geom.c[ax.k];
      const d = datums.find((x) => x.k === ax.k && !eq(x.c, cc));
      reqs.push({ id: `mark:${m.id}`, kind: "pos", label: tr("poloha {0} – {1} {2}", label, AXN[ax.k], fmt(cc)), source: label, dim: "lin", value: cc, axis: ax.k, at: [cc], point: m.geom.c, functional: true, ...(m.tol ? { tol: m.tol } : {}), ...(d ? { datum: { label: d.label, c: d.c } } : {}), status: "missing" });
      n++;
      continue;
    }
    unchecked.push(tr("funkční {0}: plochu nejde zkontrolovat (tvar)", label));
  }
  return { n, stale };
}

/** popisek značky: „F7“, „Díra 1“, „základna A (F3)“ */
export function markLabel(doc: Pick<CadDoc, "features">, m: FunctionalMark): string {
  if (m.kind === "condition") return tr("podmínka „{0}“", m.text ?? "");
  if (m.kind === "spec") return tr("údaj plochy {0}", m.feature ? (doc.features.find((f) => f.id === m.feature)?.name ?? m.feature) : `F${(m.face?.index ?? -1) + 1}`);
  if (m.profile) return tr("profil {0}", doc.features.find((f) => f.id === m.profile)?.name ?? m.profile);
  const what = m.feature ? (doc.features.find((f) => f.id === m.feature)?.name ?? m.feature) : m.face ? `F${m.face.index + 1}` : "?";
  return m.kind === "datum" ? tr("základna {0} ({1})", m.label ?? "?", what) : what;
}

/* ───────────────────────── kontrola listu ───────────────────────── */

export type SheetInput = {
  doc: CadDoc;
  views: readonly CheckView[];
  annotations: readonly DrawingAnnotation[];
  /** volba kót listu – Auto / jen celkové = zapečené v pohledu */
  dimensions?: string;
  /** texty listu (zapečené kóty) */
  texts?: readonly { s: string; layer?: string }[];
  holeRows?: readonly CheckHoleRow[];
  /** funkční rozměry listu (`kótovat … funkční 26,5`) */
  dimFunctional?: readonly number[];
  /** obálka (jinak z pohledů) */
  bbox?: [Vec3, Vec3] | null;
  /** výtah výsledného tělesa (`DrawingResult.brep`) – R8: co se kótuje, určí těleso, ne historie */
  brep?: PartGeom;
};

/** Je kužel zaobleným rohem úkosu `d`: stejný sklon k ose a tečný (vrchol leží v rovině) k nejméně dvěma různým stěnám úkosu? */
export function cornerOfDraft(c: AngReq, d: Pick<DimReq, "ang" | "value">): boolean {
  if (c.kind !== "cone" || d.ang?.kind !== "plane" || Math.abs(c.r1 - c.r0) < 1e-9) return false;
  const ax = unit(c.dir);
  const half = Math.atan2(Math.abs(c.r1 - c.r0), Math.abs(c.t1 - c.t0));
  if (Math.abs((half * 180) / Math.PI - d.value) > 0.05) return false;
  const apex = add(c.p, mul(ax, (c.r0 * c.t1 - c.r1 * c.t0) / (c.r0 - c.r1)));
  const walls = [{ p: d.ang.p, n: d.ang.n }, ...(d.ang.alts ?? [])].map((w) => ({ p: w.p, n: unit(w.n) }));
  const tangent = walls.filter((w) => Math.abs(Math.abs(dot(w.n, ax)) - Math.sin(half)) < 1e-4 && Math.abs(dot(w.n, add(apex, mul(w.p, -1)))) < 0.01);
  return tangent.some((w) => Math.abs(dot(w.n, tangent[0].n)) < 0.9999);
}

type Stage = { reqs: DimReq[]; aux: DimCompleteResult["aux"]; unchecked: string[]; split: ReturnType<typeof splitFreeform> | null; freeAx: ReturnType<typeof freeAxes> };
const stages = new WeakMap<object, { doc: CadDoc; key: string; out: Stage }>();
/** stav položek se zapisuje do jejich vlastních polí – mělká kopie stačí, geometrie prvků je společná */
const copied = (x: Stage): Stage => ({ ...x, reqs: x.reqs.map((q) => ({ ...q })), unchecked: [...x.unchecked] });
/**
 * Co je třeba okótovat (položky z postupu a tělesa). Na kótách listu to nezávisí a rozmístění kót se ptá stokrát na tentýž díl,
 * poslední seznam tělesa se proto drží (MO28-105).
 */
function stageOf(inp: SheetInput, bbox: [Vec3, Vec3] | null): Stage {
  const { doc, brep } = inp;
  if (!brep) return stageNow(inp, bbox);
  const key = JSON.stringify([getLang(), dimLook(), bbox]);
  const had = stages.get(brep);
  const fields = (d: CadDoc) => Object.entries(d).filter(([k]) => k !== "drawings");
  const same = (a: CadDoc, b: CadDoc) => ((x) => x.length === fields(b).length && x.every(([k, v]) => v === b[k as keyof CadDoc]))(fields(a));
  if (had && had.key === key && same(had.doc, doc)) return copied(had.out);
  const out = stageNow(inp, bbox);
  stages.set(brep, { doc, key, out: copied(out) });
  return out;
}
function stageNow(inp: SheetInput, bbox: [Vec3, Vec3] | null): Stage {
  const { doc } = inp;
  const free = inp.brep?.springFree?.length ? inp.brep : null;
  const hist = requirements(holesFromMouth(wallHolesThrough(doc, inp.brep), inp.brep ?? bbox), bbox); // MO28-113: díra hlubší než stěna = skrz
  const { aux, unchecked } = hist;
  if (free) unchecked.push(...free.springFree!.map((b) => tr("těleso pružiny „{0}“ (rozměry určuje pružina – tabulka pružiny)", b)));
  // R8: s výtahem tělesa určí položky těleso (zaoblení, válce, sražení, polohy rovin a os); z historie zůstanou celkové
  // rozměry, díry po skupinách, polohy odebraných tvarů a závity – velikosti známé jen hodnotou nahradí těleso
  let reqs = hist.reqs;
  // plochy volného tvaru (vlna 24, kolo 12): rohové přechody setbacku, obecné bez určení (dim-freeform.ts)
  const split = inp.brep ? splitFreeform(inp.brep, doc) : null;
  let freeAx: ReturnType<typeof freeAxes> = [];
  if (inp.brep) {
    // E2: odebraný osový kvádr (drážka, kapsa, výřez) – rozměr nástroje oříznutý jen obálkou může být zaniklý úsek
    // (drážka pera na hřídeli: hloubka nad válcem); plochy výsledku určí roviny tělesa (brepRequirements)
    const cutBox = new Set(doc.features.filter((f) => !f.suppressed && f.type === "box" && !f.dirDef && !f.positionRef && (f.mode === "cut" || aux.some((b) => b.op === "cut" && b.features.includes(f.id)))).map((f) => f.id));
    reqs = reqs.filter((q) => !replacedByBrep(q) && !(/^box(?:pos)?:/.test(q.id) && cutBox.has(q.featureId ?? "")));
    reqs = visibleBoxReqs(doc, reqs, inp.brep, cutBox);
    // díra z historie, kterou další prvek celou odebral (Ø20 uvnitř Ø30 skrz), v tělese není: její Ø a poloha se nepožadují
    // (R8 by jinak odmítl export kvůli kótě, kterou nejde nakreslit) – jde do „nezkontrolováno“ jako u Chytrých kót
    const brep = inp.brep;
    const gone = new Set<string>();
    for (const q of reqs) {
      const m = /^hole:(\d+)$/.exec(q.id);
      if (!m || !q.holes || q.holes.centers.some((c, i) => holeInBody(brep, c, q.holes!.dirs?.[i] ?? q.holes!.dir, q.holes!.r))) continue;
      gone.add(m[1]);
      unchecked.push(tr("{0}: díra v geometrii nenalezena", q.source));
    }
    // poloha jedné díry: jen osová díra (šikmá má v `hole` převládající osu a poloosu elipsy vstupu, ne osu a poloměr válce)
    const goneAt = (q: DimReq) => {
      if (!q.id.startsWith("holepos:") || !q.hole || !q.point) return false;
      const f = doc.features.find((x): x is HoleF => x.id === q.featureId && x.type === "hole");
      const dir = f ? holeDir(f) : null;
      return !!dir && !!axisOf(dir) && !holeInBody(brep, q.point, dir, q.hole.r);
    };
    // AU28-20: díra půlená krajní rovinou dílu (dělená skříň) má střed na základně – „poloha Z 0“ nemá co měřit
    const onEdge = (q: DimReq) => q.id.startsWith("holepos:") && q.axis !== undefined && !!bbox && !q.skew && [bbox[0][q.axis], bbox[1][q.axis]].some((e) => Math.abs(e - q.value) < 0.005);
    reqs = reqs.filter((q) => !onEdge(q) && !(gone.has(/^hole(?:depth|x)?:(\d+)/.exec(q.id)?.[1] ?? "") || goneAt(q)));
    const markRev = doc.functional?.some((m) => m.rev) ? modelRev(doc) : undefined;
    const b = brepRequirements(inp.brep, reqs, bbox, { ...featureNames(doc), fits: { functional: doc.functional?.filter((m) => !markStale(m, markRev)) }, rings: circularRings(doc), ...(split ? { setbackFaces: [...split.setback.values()] } : {}) });
    // R4O1-12: poloha prvku z historie na rotačním dílu s osazeními – návrh kóty od povrchové přímky válce prvku, ne od kraje dílu
    hostFrom(reqs, inp.brep, bbox);
    // MO28-49: návrh kóty od protějšího rovinného boku (šířka plošiny 320), ne od oblého kraje listu lopatky
    freeAx = split?.general.length ? freeAxes(inp.brep, split.general) : [];
    for (const q of b.reqs) {
      const x = q.kind === "pos" && q.from === undefined ? freeAx.find((y) => y.k === q.axis) : undefined;
      if (!x) continue;
      const m = x.lo + x.hi - q.value;
      q.from = b.reqs.some((r) => r.axis === q.axis && r.kind === "pos" && Math.abs(r.value - m) < 1e-3) && Math.abs(m - q.value) > 1e-3 ? m : Math.abs(q.value - x.lo) > 1e-3 ? x.lo : x.hi;
    }
    hostFrom(b.reqs, inp.brep, bbox); // i dno drážky pera, které historie nepojmenuje (rozměr od protější površky: 44,5 na Ø50)
    reqs = [...reqs, ...b.reqs];
    reqs = reliefPositions(reqs, inp.brep); // kolo 18 (AG1-03): otevřené odlehčení – poloha od osy dílu
    unchecked.push(...b.unchecked);
    if (split) split.general = split.general.filter((o) => !b.ringFaces.has(o.face));
    floorLabels(doc, reqs, bbox);
  } else {
    // bez výtahu tělesa kryjí šířku / délku obrysu skici velikosti z parametrů prvku (`v:` hodnotou) – geometrické položky
    // velikosti (`chain`) by je zdvojily
    reqs = reqs.filter((q) => !q.chain);
  }
  // hlášení „chybí R0 (F6)“: číselný zbytek jádra (špička rotace, kde oblouk končí na ose) – poloměr pod 0,01 mm se nevyrábí,
  // nekótuje a na listu se zobrazí jako „R0“
  reqs = reqs.filter((q) => !(q.kind === "size" && (q.dim === "rad" || q.dim === "dia") && q.value < 0.01));
  return { reqs, aux, unchecked, split, freeAx };
}

/** Kontrola kót listu – co je na listu, co chybí, co se nekontroluje. */
export function checkSheet(inp: SheetInput): DimCompleteResult {
  // V26-07: popis „DIN 509-…“ / „DIN 76-…“ na listu dává rádius i výběh zápichu – samostatné kóty se pro ně nežádají
  if (inp.brep && inp.annotations.some((x) => /DIN (509|76)-/.test(JSON.stringify(x)))) inp = { ...inp, brep: withoutUndercuts(inp.brep, undercuts(inp.brep, inp.doc)) };
  const { doc } = inp;
  // RES-INT4-SEDLO: výtah bez tělesa pružiny vedle desky – obálka dílu je obálka desky (pohledy kreslí i pružinu, ta by výšku
  // desky 60 nahradila 66 přes vinutí a polohy horní plochy a dna sedla by „chyběly“)
  const free = inp.brep?.springFree?.length ? inp.brep : null;
  const bbox = inp.bbox ?? (free ? free.bbox : null) ?? viewsBbox(inp.views) ?? inp.brep?.bbox ?? null;
  const baked = inp.dimensions === "auto" || inp.dimensions === "overall";
  const { aux, unchecked, split, freeAx, reqs } = stageOf(inp, bbox);
  const am = applyMarks(doc, reqs, unchecked);
  const marked = am.n + (inp.dimFunctional?.length ?? 0);
  // texty kót listu (i vygenerované kóty mimo poznámky listu – celkové rozměry, popisy) pro položky párované hodnotou
  const facts0 = sheetFacts(inp.views, inp.annotations, inp.holeRows ?? [], inp.texts ?? []);
  // R8 / R18a (vlna 24, kolo 6 – R4O1-1): pomocná kóta v závorce (ISO 129-1) je informativní – rozměr NEURČUJE. Velikost, úhel
  // ani celkový rozměr jí splnit nejde (polohy ji vynechávaly už dřív – OPP1-13); párují se jen kóty bez závorky
  const { facts, aux: auxF } = splitAux(facts0, inp.annotations);
  const used = new Map<number, string[]>();
  const overdet: NonNullable<DimCompleteResult["overdet"]> = [];
  for (const q of reqs) if (!q.entity && !q.pattern) matchReq(q, facts, inp.views, baked, used);
  if (!baked) foreignText(reqs, facts, used);
  groupAngles(reqs); // N21-02
  if (inp.brep) {
    const rev = doc.functional?.some((m) => m.rev) ? modelRev(doc) : undefined;
    const tolsOf = new Map<DimReq, string[]>();
    brepMatch(reqs, facts, inp.views, bbox, {
      baked,
      free: freeAx,
      datums: datumsOf(doc.functional, rev),
      take: (q, i, tol) => {
        used.set(i, [...(used.get(i) ?? []), q.id]);
        tolsOf.set(q, [...(tolsOf.get(q) ?? []), tol]);
      },
    });
    for (const [q, t] of tolsOf) q.tols = t;
    // souosost s obalovým Ø a roztečná kružnice s popisem „rovnoměrně“ určují polohy os bez souřadnicových kót (OPP1-17)
    coaxPcdMatch(reqs, facts, inp.views, inp.brep, bbox, baked, featureNames(doc).teeth);
    // polovina válce (pánev, víko, klínek): výška = R, šířka = 2R – další kóta by byla táž podruhé
    for (const [i, ids] of used) for (const q of reqs) if (ids.includes(q.id) && inp.annotations[i] && !(q.anns ?? []).includes(inp.annotations[i].id)) q.anns = [...(q.anns ?? []), inp.annotations[i].id];
    roundOverall(reqs, bbox, inp.brep?.planes);
    roundCentre(reqs, bbox);
    // Q26-01 (vlna 26): díra kolmá na šikmou plochu, jejíž sklon list určuje – úhel osy je tím dán (samostatná kóta by byla druhá)
    const slopes = reqs.flatMap((q) => (q.status === "ok" && q.ang?.kind === "plane" ? [q.ang.n, ...(q.ang.alts ?? []).map((x) => x.n)] : []));
    for (const q of reqs) {
      const a = q.ang;
      if (a?.kind !== "axis" || !isMissing(q)) continue;
      if (slopes.some((n) => Math.abs(dot(unit(n), unit(a.dir))) > 0.999998)) {
        q.status = "ok";
        delete q.why;
      }
    }
    // vlna 26 (A3): zaoblený roh úkosu je kužel tečný ke dvěma úkosovým stěnám – jeho sklon dává kóta úkosu. Osa rohu se do řezu
    // nekreslí (ISO 128: osy jen u řezaných děr), druhá kóta téhož úhlu by neměla rameno a byla by nadbytečná.
    const drafts = reqs.filter((q) => q.status === "ok" && q.id.startsWith("brep:draft:") && q.ang?.kind === "plane");
    for (const q of reqs) {
      if (q.ang?.kind === "cone" && isMissing(q) && drafts.some((d) => cornerOfDraft(q.ang!, d))) {
        q.status = "ok";
        delete q.why;
      }
    }
    // rozměr přes rohy plyne z rozměru šestihranu přes plochy a osa šestihranu je zároveň osou souosých válců
    const hexes = hexagons(inp.brep).filter((h) => reqs.some((x) => x.status === "ok" && x.axis === h.flat && ((x.id.startsWith("overall:") && Math.abs(x.value - h.s) < 5e-3) || (x.kind === "pos" && h.flats.some((c) => (x.at ?? []).some((y) => Math.abs(y - c) < 5e-3))))));
    for (const q of hexes.length ? reqs : []) {
      if (!isMissing(q) || q.axis === undefined) continue;
      const byHex = hexes.some((h) => {
        if (h.tip !== q.axis) return false;
        if (q.id.startsWith("overall:")) return !!bbox && h.tips.every((t, i) => Math.abs(t - bbox[i][q.axis!]) < 5e-3);
        const p = q.point;
        return q.id.startsWith("brep:axis:") && !!p && Math.abs(q.value - (h.tips[0] + h.tips[1]) / 2) < 5e-3 && Math.abs(p[h.flat] - (h.flats[0] + h.flats[1]) / 2) < 5e-3;
      });
      if (byHex) {
        q.status = "ok";
        delete q.why;
      }
    }
    // R4O1-11: úhel určený délkami a zároveň kótou úhlu bez závorky = předurčený rozměr (jeden má být pomocný „(…)“)
    for (const q of reqs) {
      if (!q.byLengths || !q.ang) continue;
      for (const [i, ids] of used) {
        const a = inp.annotations[i];
        if (!ids.includes(q.id) || a?.type !== "dim" || a.kind !== "angle" || isAuxDim(a)) continue;
        overdet.push({ item: q.id, label: q.label, ann: a.id });
      }
    }
    // pohled, kde chybějící položku z historie kótovat (výpis „chybí … v pohledu …“)
    for (const q of reqs) if (!q.view && q.axis !== undefined && q.status !== "ok") q.view = viewForAxis(inp.views, q.axis);
  }
  auxOnly(reqs, facts, auxF, (i) => annRef(inp.annotations, i)); // vlna 25 kolo 5: stálá id
  // vlna 25 (A15-DIM): kruhové pole tvarového prvku – popis „n× … rovnoměrně“ se šipkou na výskyt (cad/dim-pattern.ts)
  ringMatch(reqs, inp.annotations, inp.views);
  // INT3-SETBACK-LIST (vlna 24, kolo 12): zaoblení se setbackem – hodnota setbacku na listu (text, ne kóta geometrie); plochy
  // přechodů tělesa „určeno parametrem setback“. Bez výtahu tělesa podle historie (setback ≠ poloměr = záplata rohu)
  const texts = [...sheetTextsOf(inp.annotations, inp.texts ?? []), ...docNoteTexts(doc)];
  textMatch(reqs, [...inp.annotations.flatMap((a) => (a.type === "callout" ? [(a.lines ?? []).join(" ")] : [])), ...texts]);
  const sbHave = sheetSetbackValues(texts);
  for (const sb of setbackFeatures(doc)) {
    const faces = split ? (split.setback.get(sb.id) ?? []).map((o) => o.face) : null;
    if (faces ? !faces.length : !setbackPatches(sb)) continue;
    const ok = sb.values.every((v) => sbHave.some((w) => Math.abs(w - v) <= Math.max(1e-3, 1e-4 * v)));
    const rTxt = `R${sb.radii.map((r) => fmt(r)).join(", R")}`;
    reqs.push({
      id: `setback:${sb.id}`,
      kind: "size",
      label: setbackLabel(sb),
      source: faces?.length ? tr("{0} · plochy přechodů {1} – určeno parametrem setback", sb.name, facesText(faces)) : sb.name,
      featureId: sb.id,
      dim: "lin",
      value: Math.max(...sb.values),
      setback: { values: sb.values, radii: sb.radii, faces: faces ?? [] },
      status: ok ? "ok" : "missing",
      ...(ok ? {} : { why: tr("hodnota setbacku na listu není – popis zaoblení „{0}, {1}“ nebo poznámka (výkres dokótovat ji doplní)", rTxt, setbackText(sb)) }),
    });
  }
  for (const [i, ids] of used) {
    const a = inp.annotations[i];
    if (!a) continue;
    for (const q of reqs) if (ids.includes(q.id) && !(q.anns ?? []).includes(a.id)) q.anns = [...(q.anns ?? []), a.id];
  }
  // tolerance funkčních položek
  const tolMissing: DimReq[] = [];
  let tolOk = 0;
  for (const q of reqs) {
    if (!q.functional || q.status === "unchecked") continue;
    const have = (q.tols ?? []).filter((t) => t.trim());
    if (q.status === "missing") {
      q.tolState = "missing";
      tolMissing.push(q);
      continue;
    }
    // vlna 26 (N22-05): poloha souosé díry (osa dílu) kótu nemá a mít nemá – není co tolerovat; souosost předepisuje ⌖ / ◎ nebo obecná třída
    // (jen souosé s obalovým Ø – poloha určená osou souměrnosti hranolu je u funkčního prvku dál ✗ bez tolerance, R9c)
    if (q.kind === "pos" && !(q.anns ?? []).length && !have.length && (q.coax || q.why !== tr("osa souměrnosti"))) {
      q.tolState = "ok";
      tolOk++;
      continue;
    }
    if (!have.length) q.tolState = "missing";
    else if (q.tol && !have.some((t) => normTol(t).includes(normTol(q.tol!)))) q.tolState = "differs";
    else q.tolState = "ok";
    if (q.tolState === "ok") tolOk++;
    else tolMissing.push(q);
  }
  // přetolerování: přesná tolerance na kótě, která nesplňuje žádnou funkční položku ani funkční rozměr listu
  const over: DimCompleteResult["tol"]["over"] = [];
  if (marked > 0) {
    const fun = new Set(reqs.filter((q) => q.functional).map((q) => q.id));
    inp.annotations.forEach((a, i) => {
      const t = annTolerance(a);
      if (!t || !tightTolerance(t)) return;
      if ((used.get(i) ?? []).some((id) => fun.has(id))) return;
      // skupina děr (≥ 2) s uložením = kolíky / pouzdra – funkční podle geometrie (R9c b, drawing-tolrules.ts); ℹ „není funkční“
      // by odporovalo ⚠ „poloha děr se spojovací funkcí“ (REG-1-5)
      if ((used.get(i) ?? []).some((id) => reqs.some((q) => q.id === id && (q.holes?.n ?? 0) >= 2))) return;
      const lf = facts0.lin.find((x) => x.i === i);
      const cf = facts0.circ.find((x) => x.i === i);
      const value = lf?.value ?? cf?.value;
      if (value !== undefined && (inp.dimFunctional ?? []).some((v) => eq(v, value))) return;
      over.push({ ann: a.id, label: lf?.label ?? cf?.label ?? "?", tol: t });
    });
  }
  const sz = reqs.filter((q) => q.kind === "size" && q.status !== "unchecked");
  const ps = reqs.filter((q) => q.kind === "pos" && q.status !== "unchecked");
  return {
    items: reqs,
    size: { ok: sz.filter((q) => q.status === "ok").length, total: sz.length },
    pos: { ok: ps.filter((q) => q.status === "ok").length, total: ps.length },
    aux,
    unchecked: [...new Set(unchecked)],
    baked,
    brep: !!inp.brep,
    overridden: facts.overridden.map((o) => ({ ann: o.ann, text: o.text })),
    ...(overdet.length ? { overdet } : {}),
    ...(split?.general.length ? { freeform: { faces: split.general.map((o) => o.face), area: split.general.reduce((t, o) => t + o.area, 0), noted: shapeByModelNoted(texts) } } : {}),
    tol: { marked, ok: tolOk, missing: tolMissing, over, ...(am.stale ? { stale: am.stale } : {}) },
  };
}

/**
 * RES9-ZAPUSTENY (vlna 24, kolo 11): přidaný osový kvádr se stěnou zakrytou jiným materiálem (osazení zapuštěné do desky) –
 * položka velikosti je viditelná část kvádru (od plochy, ze které vystupuje, k čelu: „10 (viditelná část)“), ne rozměr
 * nástroje 15, který na díle změřit nejde; poloha zakryté stěny se nepožaduje (polohu plochy, ze které kvádr vystupuje, žádá
 * těleso – „poloha plochy …“). Chytré kóty kreslí totéž (drawing-dims.ts boxDims, dim-visible.ts).
 */
function visibleBoxReqs(doc: CadDoc, reqs: DimReq[], g: PartGeom, cutBox: Set<string>): DimReq[] {
  const drop = new Set<string>();
  for (const f of doc.features) {
    if (f.suppressed || f.type !== "box" || f.dirDef || f.positionRef || cutBox.has(f.id)) continue;
    const lo = f.size.map((s, k) => (f.centered ? f.position[k] - s / 2 : f.position[k])) as Vec3;
    const hi = lo.map((x, k) => x + f.size[k]) as Vec3;
    for (const k of [0, 1, 2] as const) {
      // vlna 27: čelo základního kvádru pozdější úběr celé odebral (těleso je kratší než kvádr) – rozměr polotovaru na dílu není,
      // kótuje se skutečný celkový rozměr („500 – bod je mimo pohled“ u desky, které oblouk ubral celý bok)
      if (lo[k] < g.bbox[0][k] - 0.01 || hi[k] > g.bbox[1][k] + 0.01) {
        drop.add(`box:${f.id}:${k}`);
        continue;
      }
      const vs = visibleBoxSpan(g, lo, hi, k);
      if (vs === "buried") {
        drop.add(`box:${f.id}:${k}`).add(`boxpos:${f.id}:${k}`);
        continue;
      }
      const q = vs && reqs.find((x) => x.id === `box:${f.id}:${k}`);
      if (!vs || !q) continue;
      const len = vs.hi - vs.lo;
      q.value = len;
      q.span = [vs.lo, vs.hi];
      q.label = tr("{0} (viditelná část)", fmt(len));
      if (q.point) {
        q.point = [...q.point] as Vec3;
        q.point[k] = (vs.lo + vs.hi) / 2;
      }
      const p = reqs.find((x) => x.id === `boxpos:${f.id}:${k}`);
      if (p && Math.abs(vs.lo - lo[k]) > 1e-6) drop.add(p.id);
      else if (p) {
        p.at = [vs.lo, vs.hi];
        p.span = [vs.lo, vs.hi];
      }
    }
  }
  return drop.size ? reqs.filter((q) => !drop.has(q.id)) : reqs;
}

/** položky, které na listu chybí (nebo jsou jen zčásti) */
export const missingItems = (r: DimCompleteResult) => {
  const m = r.items.filter((q) => q.status === "missing" || q.status === "partial");
  return [...m.filter((q) => q.kind === "size"), ...m.filter((q) => q.kind === "pos")];
};
/** list není okótovaný ani podle toho, co kontrola zná (⚠ drawing.dims-incomplete) */
export const dimsIncomplete = (r: DimCompleteResult) => missingItems(r).length > 0 || !!r.overridden?.length; // R13: ručně přepsaná hodnota = neshoda i u nadbytečné kóty

/** název pohledu pro výpis (bez jádra výkresu) */
export const viewName = (key: string): string =>
  (({ front: tr("přední"), top: tr("horní"), right: tr("pravý"), left: tr("levý"), back: tr("zadní"), bottom: tr("spodní"), section: tr("řez") }) as Record<string, string>)[key] ?? key;
/** položka pro výpis: popisek, prvek / plochy, kde kótovat, proč chybí */
export const itemText = (q: DimReq) => `${q.kind === "size" ? `${q.label} (${q.source})` : q.entity ? `${q.label} (${q.source})` : q.label}${q.view && q.status !== "ok" ? tr(" [pohled {0}]", viewName(q.view)) : ""}${q.why ? ` – ${q.why}` : ""}`;
const listText = (xs: string[], max = 8) => (xs.length > max ? `${xs.slice(0, max).join("; ")}; ${tr("a dalších {0}", xs.length - max)}` : xs.join("; "));

/**
 * Řádek „Kontrola kót“ pro `výkres stav`: co se zkontrolovalo a co chybí – nikdy „kompletní“ ani „všech N“.
 * „Kontrola kót: velikosti 6/6 · polohy 0/3 – chybí: poloha Díra 1 – X 15; … · pomocná tělesa (nekótují se): Nástroj · tolerance neověřeny (funkční prvky nevyznačeny)“
 */
export function dimCheckLine(r: DimCompleteResult): string {
  const miss = missingItems(r);
  const parts: string[] = [tr("velikosti {0}/{1}", r.size.ok, r.size.total), r.baked && !r.pos.total ? tr("polohy nezkontrolovány") : tr("polohy {0}/{1}", r.pos.ok, r.pos.total)];
  let s = tr("Kontrola kót: {0}", parts.join(" · "));
  if (miss.length) s += tr(" – chybí: {0}", listText(miss.map(itemText)));
  if (r.aux.length) s += tr(" · pomocná tělesa (nekótují se): {0}", r.aux.map((a) => `${a.name} (${a.op === "cut" ? tr("odebráno") : tr("průnik")})`).join(", "));
  if (r.tol.marked) {
    s += tr(" · funkční prvky: tolerance {0}/{1}", r.tol.ok, r.tol.ok + r.tol.missing.length);
    if (r.tol.over.length) s += tr(" · přesná tolerance na nefunkčním rozměru: {0}", r.tol.over.map((o) => `${o.label} ${o.tol}`).join(", "));
  } else if (r.tol.stale) s += tr(" · tolerance neověřeny (funkční prvky označené na starší revizi modelu – označte je znovu)");
  else s += tr(" · tolerance neověřeny (funkční prvky nevyznačeny)");
  if (r.overridden?.length) s += tr(" · ručně přepsaný text kóty (nepočítá se – R13): {0}", r.overridden.map((o) => `„${o.text}“`).join(", "));
  if (r.unchecked.length) s += tr(" · nezkontrolováno: {0}", listText(r.unchecked, 4));
  return s;
}

/** Podrobný výpis (`výkres kontrola kót`): položky po řádcích se stavem. */
export function dimCheckDetail(r: DimCompleteResult): string[] {
  const mark = (q: DimReq) => (q.status === "ok" ? "✓" : q.status === "partial" ? "◐" : q.status === "unchecked" ? "–" : "✗");
  const tolNote = (q: DimReq) => (!q.functional ? "" : q.tolState === "ok" ? tr(" · funkční, tolerance {0}", (q.tols ?? []).find((t) => t.trim()) ?? "") : q.tolState === "differs" ? tr(" · funkční, tolerance {0} ≠ předepsaná {1}", (q.tols ?? []).find((t) => t.trim()) ?? "", q.tol ?? "") : tr(" · funkční, bez tolerance"));
  const L = [dimCheckLine(r)];
  const sec = (title: string, xs: DimReq[]) => {
    if (!xs.length) return;
    L.push(title);
    for (const q of xs) {
      L.push(`  ${mark(q)} ${r.items.indexOf(q) + 1}. ${itemText(q)}${tolNote(q)}`);
      // N21-02: skupina válců z tělesa vypíše všechny své plochy a důvod u každé vynechané plochy téhož průměru
      if (q.entity?.t === "cyl" && (q.entity.faces.length > 1 || q.left?.length)) L.push(`      ${groupFacesText(q.entity.faces, q.left)}`);
    }
  };
  sec(tr("Velikosti:"), r.items.filter((q) => q.kind === "size"));
  sec(tr("Polohy:"), r.items.filter((q) => q.kind === "pos"));
  for (const o of r.tol.over) L.push(tr("  ℹ přesná tolerance {0} u kóty {1}, která není funkční – je opravdu potřeba?", o.tol, o.label));
  L.push(r.brep ? tr("Kontrola vychází z výsledného tělesa (roviny, válce, zaoblení, sražení, osy) a z děr a závitů modelu; poloha plochy chybí, když její souřadnice není řetězem kót spojena se základnou ani s krajem dílu; co je výše „nezkontrolováno“, ověří konstruktér.") : tr("Kontrola zná jen rozměry odvozené z historie modelu a vyznačené funkční prvky – úplnost výrobního výkresu potvrzuje konstruktér."));
  return L;
}

/* ───────────────────────── návrh chybějící kóty („Přidat kótu“) ───────────────────────── */

/** Kóta v souřadnicích agenta (pohled, y nahoru) jako `výkres kóta …` – drawing-marks `makeManualDim` z ní udělá poznámku listu. */
export type DimSuggestion =
  | { kind: "horizontal" | "vertical"; view: string; p1: Vec2; p2: Vec2; /** C4: průměr válce z boku („Ø“ přes obě površky) */ prefix?: string; /** závit: stoupání a toleranční třída za průměrem */ suffix?: string; /** MO28-49: body se k hranám nepřichytí */ raw?: true }
  /** úhel (M1-18): ramena v souřadnicích agenta (y nahoru), `r` = poloměr oblouku kóty [mm modelu] (kužel – vrchol mimo díl) */
  | { kind: "angle"; view: string; l1: [Vec2, Vec2]; l2: [Vec2, Vec2]; r?: number }
  | { kind: "diameter" | "radius"; view: string; c: Vec2; r: number }
  /** popis s odkazem (sražení z tělesa „2× 5×45°“): `tip` a `at` v souřadnicích pohledu (jako DrawingAnnotation callout) */
  | { kind: "callout"; view: string; tip: Vec2; at: Vec2; lines: string[]; /** drw6: kružnice popisu (Ø roztečné kružnice) */ circle?: { c: Vec2; r: number } };

/**
 * R8: popis sražení z tělesa – pohled, kde je sražení vidět jako úsečka (šikmá rovina: pohled podél hrany sražení; kužel:
 * pohled kolmo na osu), šipka na střed plochy sražení, text „n× a×b°“ (štítek položky).
 */
function chamferCallout(q: DimReq, views: readonly CheckView[], bbox: [Vec3, Vec3] | null): DimSuggestion | null {
  const g = q.brepGeom!;
  const live = views.filter((v) => v.cam && !v.brk);
  // místa, kam odkaz může mířit: plocha nebo kužel viděné jako úsečka. Přednost má pohled nebo řez, kde je hrana viditelná –
  // odkaz na čárkovanou hranu se nedá přečíst
  const spots: { v: CheckView; p: Vec3 }[] = [];
  // REG4-2-8: kterákoli plocha skupiny, která je v některém pohledu listu úsečkou (pohled podél hrany sražení) – dřív jen první
  // plocha skupiny (hrana ∥ Y bez předního pohledu → „sražení není v žádném pohledu vidět“, ač pravý pohled hrany ∥ X ukazuje)
  for (const pl of g.planes ?? []) {
    if (!pl.box) continue;
    const k = [0, 1, 2].find((j) => Math.abs(pl.n[j]) < 1e-4);
    if (k === undefined) continue;
    const mid = [0, 1, 2].map((j) => (pl.box![0][j] + pl.box![1][j]) / 2) as Vec3;
    for (const x of live) if (Math.abs(x.cam!.d[k]) > 0.999) spots.push({ v: x, p: mid });
  }
  if (!spots.length)
    for (const cn of g.cones ?? [])
      for (const x of live) {
        if (Math.abs(dot(x.cam!.d, cn.dir)) >= 1e-3) continue;
        // body na obou površkách kužele ve středu sražení, v rovině pohledu kolmo na osu (první ve směru „nahoru“, u svislé osy vpravo)
        const e = unit(cross(x.cam!.d, cn.dir));
        const up = dot(e, upOf(x.cam!));
        const sg = (Math.abs(up) > 1e-6 ? up : dot(e, x.cam!.x)) < 0 ? -1 : 1;
        const at = add(cn.p, mul(cn.dir, (cn.t0 + cn.t1) / 2));
        for (const m of [sg, -sg]) spots.push({ v: x, p: add(at, mul(e, (m * (cn.r0 + cn.r1)) / 2)) });
      }
  const { v, p } = spots.find((x) => seenAt(x.v, x.p) === true) ?? spots[0] ?? {};
  if (!v?.cam || !p) return null;
  const tip = projQ(v.cam, p);
  const size = bbox ? Math.max(...[0, 1, 2].map((j) => bbox[1][j] - bbox[0][j])) : 50;
  const off = Math.min(15, Math.max(5, 0.12 * size));
  return { kind: "callout", view: v.key, tip, at: [tip[0] + off, tip[1] - off], lines: [q.label] };
}

/** Návrh kóty pro chybějící položku: poloha od hrany dílu / základny, velikost mezi hranami prvku, průměr díry. null = nejde. */
/**
 * KT28-10: válec se šikmou osou (trubka rámu) – v žádném pohledu není kružnicí a kóta přes povrchové přímky by nebyla
 * vodorovná ani svislá. Průměr (poloměr) dostane popis s odkazem na povrchovou přímku „8× Ø32“, u díry na její ústí.
 */
function skewCallouts(q: DimReq, c: GCyl, views: readonly CheckView[]): DimSuggestion[] {
  const label = q.label.replace(/\s*\(.*$/, "");
  const out: (DimSuggestion & { rank: number })[] = [];
  for (const v of views) {
    if (!v.cam || v.brk) continue;
    const e0 = cross(v.cam.d, c.dir);
    const sin = Math.hypot(e0[0], e0[1], e0[2]);
    if (sin < 0.2) continue;
    const off = Math.min(15, Math.max(5, 0.5 * c.r + 5));
    for (const m of [1, -1])
      for (const t of c.ext ? [(c.t0 + c.t1) / 2, c.t0 + 0.25 * (c.t1 - c.t0), c.t0 + 0.75 * (c.t1 - c.t0)] : [c.t0, c.t1]) {
        const p = add(add(c.p, mul(c.dir, t)), mul(e0, (m * c.r) / sin));
        const n = projQ(v.cam, mul(e0, m / sin));
        const tip = projQ(v.cam, p);
        const sx = n[0] < 0 ? -1 : 1;
        const sy = n[1] > 0 ? 1 : -1;
        out.push({ kind: "callout", view: v.key, tip, at: [tip[0] + sx * off, tip[1] + sy * off], lines: [label], rank: (1 - sin) * 10 + (seenAt(v, p, 0.05) ? 0 : 1) });
      }
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ rank: _r, ...x }) => x);
}

/**
 * Další návrhy Ø / R válcové plochy (vlna 27): první návrh (`suggestDim`) vede přes obě površky v jednom podélném pohledu – když
 * jednu z nich odebral výřez na kraji, bod v pohledu není a kontrola kótu nepřizná. Zkusí se ostatní podélné pohledy a směry,
 * nakonec Ø na kružnici v pohledu podél osy.
 */
export function cylSuggestions(q: DimReq, views: readonly CheckView[]): DimSuggestion[] {
  const agent = (cam: { d: Vec3; x: Vec3 }, p: Vec3): Vec2 => {
    const w = projQ(cam, p);
    return [w[0], -w[1]];
  };
  const side: DimSuggestion[] = [];
  const end: DimSuggestion[] = [];
  const skew: DimSuggestion[] = [];
  for (const c of q.brepGeom?.cyls ?? []) {
    const ax = axisOf(c.dir);
    if (!ax) {
      skew.push(...skewCallouts(q, c, views));
      continue;
    }
    for (const v of views) {
      if (!v.cam || v.brk) continue;
      if (Math.abs(dot(v.cam.d, c.dir)) > 0.999) {
        end.push({ kind: q.entity?.t === "round" ? "radius" : "diameter", view: v.key, c: agent(v.cam, c.p), r: c.r });
        continue;
      }
      if (!c.ext || Math.abs(dot(v.cam.d, c.dir)) > 1e-3) continue;
      const hx = axisOf(v.cam.x);
      const k = [hx, axisOf(upOf(v.cam))].find((x) => x && x.k !== ax.k)?.k;
      if (k === undefined) continue;
      const mid = add(c.p, mul(c.dir, (c.t0 + c.t1) / 2));
      const P = ([-1, 1] as const).map((m) => mid.map((x, i) => (i === k ? x + m * c.r : x)) as Vec3);
      side.push({ kind: hx?.k === k ? "horizontal" : "vertical", view: v.key, p1: agent(v.cam, P[0]), p2: agent(v.cam, P[1]), prefix: "Ø" });
    }
  }
  return [...side, ...end, ...skew];
}

/** kandidáti kóty R anuloidu: každý anuloid skupiny × pohled kolmý na osu × obě strany obrysu (viditelný oblouk vybere doplnění) */
export function torusSuggestions(q: DimReq, views: readonly CheckView[]): DimSuggestion[] {
  const out: DimSuggestion[] = [];
  for (const t of q.brepGeom?.tori ?? [])
    for (const v of views) {
      if (!v.cam || v.brk || Math.abs(dot(v.cam.d, t.dir)) > 1e-3) continue;
      const e = cross(v.cam.d, t.dir);
      const L = Math.hypot(e[0], e[1], e[2]) || 1;
      for (const sg of [1, -1]) {
        const pv = projQ(v.cam, add(add(t.p, mul(t.dir, t.t)), mul(e, (sg * t.R) / L)));
        out.push({ kind: "radius", view: v.key, c: [pv[0], -pv[1]], r: t.r });
      }
    }
  return out;
}

/**
 * R4O1-16: bod modelu je v pohledu nakreslen viditelnou (ne čárkovanou) čarou – leží na úsečce, na oblouku / kružnici nebo je
 * jejím středem. Pohled bez hran (kontrola bez výsledku jádra) = null (neznámo).
 */
export function seenAt(v: CheckView, p: Vec3, tol = 0.02): boolean | null {
  if (!v.cam || !v.ents) return null;
  const [x, y] = projQ(v.cam, p);
  return v.ents.some((e) => {
    if (e.hidden) return false;
    if (e.t === "line" && e.a && e.b) {
      const dx = e.b[0] - e.a[0];
      const dy = e.b[1] - e.a[1];
      const l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - e.a[0]) * dx + (y - e.a[1]) * dy) / l2)) : 0;
      return Math.hypot(e.a[0] + u * dx - x, e.a[1] + u * dy - y) <= tol;
    }
    if (e.t === "arc" && e.c && e.r !== undefined) {
      const d = Math.hypot(x - e.c[0], y - e.c[1]);
      return d <= tol || Math.abs(d - e.r) <= tol;
    }
    return false;
  });
}
/** R4O1-16: kružnice / oblouk se středem `c` a poloměrem `r` je v pohledu viditelná (ne čárkovaná); bez hran pohledu null */
function arcSeen(v: CheckView, c: Vec3, r: number, tol = 0.02): boolean | null {
  if (!v.cam || !v.ents) return null;
  const [x, y] = projQ(v.cam, c);
  return v.ents.some((e) => e.t === "arc" && !e.hidden && e.c && e.r !== undefined && Math.abs(e.r - r) <= tol + 1e-4 * r && Math.hypot(e.c[0] - x, e.c[1] - y) <= tol + 1e-4 * r);
}

/**
 * vlna 24, kolo 12 (INT3-SETBACK-LIST): hodnota setbacku popisem s odkazem na viditelný oblouk zaoblení („setback 6“) – v prvním
 * pohledu, kde je oblouk poloměru zaoblení vidět (jako popis zaoblení Chytrých kót); null = oblouk v žádném pohledu není
 */
function setbackSuggest(q: DimReq, views: readonly CheckView[]): DimSuggestion | null {
  const sb = q.setback!;
  for (const R of [...sb.radii].reverse())
    for (const v of views) {
      if (!v.cam || v.brk) continue;
      const arc = (v.ents ?? []).find((e) => e.t === "arc" && !e.hidden && e.c && e.r !== undefined && Math.abs(e.r - R) < 0.02 + 0.01 * R && Math.abs((e as { da?: number }).da ?? 0) < Math.PI + 1e-6);
      if (!arc?.c || arc.r === undefined) continue;
      const { a0, da } = arc as { a0?: number; da?: number };
      const a = a0 !== undefined && da !== undefined ? a0 + da / 2 : Math.PI / 4;
      const out: Vec2 = [Math.cos(a), Math.sin(a)];
      const tip: Vec2 = [arc.c[0] + arc.r * out[0], arc.c[1] + arc.r * out[1]];
      const off = Math.max(5, Math.min(15, 0.12 * Math.max(v.w, v.h)));
      return { kind: "callout", view: v.key, tip, at: [tip[0] + out[0] * off, tip[1] + out[1] * off], lines: [setbackText(sb)] };
    }
  return null;
}

export function suggestDim(q: DimReq, views: readonly CheckView[], bbox: [Vec3, Vec3] | null, doc?: Pick<CadDoc, "functional">): DimSuggestion | null {
  if (q.setback) return setbackSuggest(q, views);
  if (q.pattern) return ringSuggest(q, views, bbox);
  const agent = (cam: { d: Vec3; x: Vec3 }, p: Vec3): Vec2 => {
    const v = projQ(cam, p);
    return [v[0], -v[1]];
  };
  // R4O1-16: z pohledů podél téže osy (horní / spodní …) ten, kde je kótovaný prvek vidět – kapsa nebo díra zespodu se kótuje
  // ve spodním pohledu, ne na čárkovaných hranách horního (jako Chytré kóty); bez viditelného výskytu první
  const alongSeen = (dir: Vec3, c: Vec3, r: number) => {
    const al = views.filter((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, dir)) > 0.999);
    // MT28-15: řez místo pohledu prvek před rovinou řezu nemá vůbec – přednost má pohled, kde oblouk opravdu je
    return al.find((x) => arcSeen(x, c, r) === true) ?? al.find((x) => arcSeen(x, c, r) !== false) ?? al[0];
  };
  // pohled, kde je osa k vodorovně / svisle; přednost má pohled, kde je díra / prvek vidět shora (osa díry k pozorovateli)
  const pick = (k: number, prefer?: Vec3) => {
    const cands = views.filter((v) => v.cam && !v.brk).map((v) => ({ v, h: axisOf(v.cam!.x)?.k === k, vt: axisOf(upOf(v.cam!))?.k === k })).filter((x) => x.h || x.vt);
    const pref = prefer ? cands.find((x) => Math.abs(dot(x.v.cam!.d, prefer)) > 0.999) : undefined;
    return pref ?? cands.find((x) => x.v.key === "top") ?? cands.find((x) => x.v.key === "front") ?? cands[0];
  };
  if (q.textMark) return textCallout(q, views);
  if (q.ball) return ballSuggestions(q, views)[0] ?? null;
  // úhel (M1-18): rameno na ose díry / hraně šikmé plochy / površce kužele (hrany a osy pohledu – PlacedView)
  if (q.ang) return angSuggest(q.ang, views as Parameters<typeof angSuggest>[1]);
  // průměr konce kužele (M1-18): délková kóta „Ø“ přes obě površky v pohledu kolmém na osu (jako C4 u válce z boku)
  if (q.shaft) {
    const t = q.shaft;
    const ax = axisOf(t.dir);
    for (const v of views) {
      if (!ax || !v.cam || v.brk || Math.abs(dot(v.cam.d, t.dir)) > 1e-3) continue;
      const hx = axisOf(v.cam.x);
      const hv = axisOf(upOf(v.cam));
      const k = hx && hx.k !== ax.k ? hx.k : hv && hv.k !== ax.k ? hv.k : null;
      if (k === null) continue;
      const P1 = [...t.free] as Vec3;
      const P2 = [...t.free] as Vec3;
      P1[k] -= t.r;
      P2[k] += t.r;
      return { kind: hx && hx.k === k ? "horizontal" : "vertical", view: v.key, p1: agent(v.cam, P1), p2: agent(v.cam, P2), prefix: t.prefix, suffix: t.suffix };
    }
    return null;
  }
  if (q.coneEnd) {
    const e = q.coneEnd;
    const ax = axisOf(e.dir);
    for (const v of views) {
      if (!ax || !v.cam || v.brk || Math.abs(dot(v.cam.d, e.dir)) > 1e-3) continue;
      const hx = axisOf(v.cam.x);
      const hv = axisOf(upOf(v.cam));
      const k = hx && hx.k !== ax.k ? hx.k : hv && hv.k !== ax.k ? hv.k : null;
      if (k === null) continue;
      const P1 = [...e.c] as Vec3;
      const P2 = [...e.c] as Vec3;
      P1[k] -= e.r;
      P2[k] += e.r;
      return { kind: hx && hx.k === k ? "horizontal" : "vertical", view: v.key, p1: agent(v.cam, P1), p2: agent(v.cam, P2), prefix: "Ø" };
    }
    return null;
  }
  // Ø prolisu plechu (R4O1-10): jmenovitý průměr u plochy plechu nemá hranu (zaoblené okraje) – popis „2× Ø12“ s odkazem na
  // prolis v pohledu podél osy (kóta průměru by neměla kružnici, na kterou se navázat)
  if (q.byValue && q.hint && q.id.startsWith("brep:form:d:")) {
    const h = q.hint;
    const v = views.find((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, h.dir)) > 0.999);
    if (!v?.cam) return null;
    const tip = projQ(v.cam, add(h.c, mul(v.cam.x, q.value / 2)));
    const size = bbox ? Math.max(...[0, 1, 2].map((j) => bbox[1][j] - bbox[0][j])) : 50;
    const off = Math.min(15, Math.max(5, 0.12 * size));
    const n = /^(\d+)× /.exec(q.label)?.[1];
    return { kind: "callout", view: v.key, tip, at: [tip[0] + off, tip[1] - off], lines: [`${n ? `${n}× ` : ""}Ø${fmt(q.value)}`] };
  }
  // další rozměr díry hodnotou (zahloubení): Ø v pohledu podél osy díry, hloubka podél osy od vstupu v pohledu z boku
  if (q.byValue && q.hint && q.kind === "size") {
    const h = q.hint;
    if (q.dim === "dia" || q.dim === "rad") {
      const v = views.find((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, h.dir)) > 0.999);
      if (!v?.cam) return null;
      return { kind: q.dim === "dia" ? "diameter" : "radius", view: v.key, c: agent(v.cam, h.c), r: q.dim === "dia" ? q.value / 2 : q.value };
    }
    const ax = axisOf(h.dir);
    if (q.dim !== "lin" || !ax || h.entry === undefined) return null;
    const c = pick(ax.k);
    if (!c?.v.cam || Math.abs(dot(c.v.cam.d, h.dir)) > 1e-3) return null;
    const P1 = [...h.c] as Vec3;
    const P2 = [...h.c] as Vec3;
    P1[ax.k] = h.entry;
    P2[ax.k] = h.entry + q.value * ((h.into ?? h.dir.map((x) => -x))[ax.k] >= 0 ? 1 : -1);
    return { kind: c.h ? "horizontal" : "vertical", view: c.v.key, p1: agent(c.v.cam, P1), p2: agent(c.v.cam, P2) };
  }
  if (q.holes && q.kind === "size" && q.dim !== "lin") {
    const hs = q.holes;
    for (let i = 0; i < (hs.dirs ? hs.centers.length : 1); i++) {
      const v = alongSeen(hs.dirs?.[i] ?? hs.dir, hs.centers[i], hs.r);
      if (v?.cam) return { kind: "diameter", view: v.key, c: agent(v.cam, hs.centers[i]), r: hs.r };
    }
    return null;
  }
  // vlna 26 (V26-07): hloubka šikmé díry – popis „Ø6 ↧25“ v pomocném pohledu ve směru osy (podél žádné osy modelu se nekótuje)
  if (q.holes && q.kind === "size" && q.dim === "lin" && q.axis === undefined && q.holes.dir.every((n) => Math.abs(n) < 0.9999)) {
    const hs = q.holes;
    const v = views.find((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, hs.dir)) > 0.999);
    if (!v?.cam) return null;
    const c = agent(v.cam, hs.centers[0]);
    const tip: Vec2 = [c[0] + hs.r * Math.SQRT1_2, c[1] + hs.r * Math.SQRT1_2];
    const off = 8 / ((v as { s?: number }).s ?? 1);
    return { kind: "callout", view: v.key, tip, at: [tip[0] + off, tip[1] + off], lines: [`${hs.n > 1 ? `${hs.n}× ` : ""}Ø${fmt(2 * hs.r)} ↧${fmt(q.value)}`], circle: { c, r: hs.r } };
  }
  // R8: zaoblení / válec z tělesa – R / Ø v pohledu podél osy plochy (anuloid a sražení: popis zadá agent sám)
  if (q.entity && q.kind === "size" && q.entity.t === "cyl") {
    // C4 (vlna 24): průměr rotační plochy přednostně v podélném pohledu – délková kóta „Ø“ přes obě površky; Ø na soustředných
    // kružnicích v pohledu podél osy jen, když podélný pohled na listu není
    for (const c of q.brepGeom?.cyls ?? []) {
      const ax = axisOf(c.dir);
      // vnitřní plocha (vrtání) z boku = skryté hrany – Ø díry patří do pohledu podél osy nebo do řezu
      if (!ax || !c.ext) continue;
      for (const v of views) {
        if (!v.cam || v.brk || Math.abs(dot(v.cam.d, c.dir)) > 1e-3) continue;
        const hx = axisOf(v.cam.x);
        const hv = axisOf(upOf(v.cam));
        // osa kóty = osa pohledu kolmá na osu válce
        const k = hx && hx.k !== ax.k ? hx.k : hv && hv.k !== ax.k ? hv.k : null;
        if (k === null) continue;
        const mid = add(c.p, mul(c.dir, (c.t0 + c.t1) / 2));
        const P1 = [...mid] as Vec3;
        const P2 = [...mid] as Vec3;
        P1[k] = mid[k] - c.r;
        P2[k] = mid[k] + c.r;
        return { kind: hx && hx.k === k ? "horizontal" : "vertical", view: v.key, p1: agent(v.cam, P1), p2: agent(v.cam, P2), prefix: "Ø" };
      }
    }
  }
  // anuloid (zaoblení rotační hrany, toroidní drážka – OPP1-21): R v pohledu kolmém na osu anuloidu – obrys průřezu je tam
  // oblouk se středem na kružnici středů (osa ± R ve směru kolmém na osu i na směr pohledu); další kandidáty zkusí doplnění
  if (q.entity && q.kind === "size" && q.entity.t === "round" && !q.brepGeom?.cyls?.length) return torusSuggestions(q, views)[0] ?? null;
  if (q.entity && q.kind === "size" && (q.entity.t === "round" || q.entity.t === "cyl")) {
    const c = q.brepGeom?.cyls?.find((x) => views.some((v) => v.cam && !v.brk && Math.abs(dot(v.cam.d, x.dir)) > 0.999));
    const v = c && alongSeen(c.dir, c.p, c.r);
    if (!c || !v?.cam) return null;
    return { kind: q.entity.t === "round" ? "radius" : "diameter", view: v.key, c: agent(v.cam, c.p), r: c.r };
  }
  if (q.entity?.t === "chamfer" && q.brepGeom) return chamferCallout(q, views, bbox);
  if (q.entity && q.kind === "size") return null;
  if (q.axis === undefined || !q.point) return null;
  const k = q.axis;
  // střed výřezu / oblouku (válec odebraný přes kraj) se kótuje v pohledu, kde je oblouk vidět – ne z boku na místo bez hrany,
  // kde by se konec kóty přichytil k sousední hraně
  const arcAt = q.kind === "pos" && !q.holes && q.point ? views.find((v) => {
    if (!v.cam || v.brk || (axisOf(v.cam.x)?.k !== k && axisOf(upOf(v.cam))?.k !== k)) return false;
    const p = projQ(v.cam, q.point!);
    return !!v.ents?.some((e) => e.t === "arc" && !e.hidden && !(e as { fit?: boolean }).fit && !!e.c && near2(e.c, p, 0.02));
  }) : undefined;
  const c0 = pick(k, q.holes?.dir ?? arcAt?.cam?.d);
  if (!c0) return null;
  let a: number;
  let b: number;
  if (q.kind === "size" && q.span) [a, b] = q.span;
  else if (q.kind === "size" && q.holes && q.holes.entry) {
    a = q.holes.entry[0];
    b = a + q.value * ((q.holes.into ?? q.holes.dir.map((x) => -x))[k] >= 0 ? 1 : -1);
  } else {
    const d = datumsOf(doc?.functional).find((x) => x.k === k);
    a = q.datum?.c ?? d?.c ?? q.from ?? (bbox ? bbox[0][k] : 0);
    b = q.at?.[0] ?? q.value;
  }
  if (Math.abs(a - b) < 1e-6) return null;
  // obecný obrys: konce kóty na krajních stěnách (stěny nemusí ležet proti sobě – RES6-VD2-KAPSA)
  const P1 = q.kind === "size" && q.ends ? ([...q.ends[0]] as Vec3) : ([...q.point] as Vec3);
  const P2 = q.kind === "size" && q.ends ? ([...q.ends[1]] as Vec3) : ([...q.point] as Vec3);
  P1[k] = a;
  P2[k] = b;
  // R4O1-16: konec kóty na prvku (poloha: P2, velikost: oba konce) je ve vybraném pohledu jen čárkovaný a protilehlý pohled
  // (spodní k hornímu, zadní k přednímu …) ho ukazuje viditelně → kóta tam (směr osy kóty je v obou pohledech týž)
  const ends = q.kind === "size" ? [P1, P2] : [P2];
  const flip = ends.every((p) => seenAt(c0.v, p) === false) ? views.find((x) => x !== c0.v && x.cam && !x.brk && dot(x.cam.d, c0.v.cam!.d) < -0.999 && ends.some((p) => seenAt(x, p) === true)) : undefined;
  // prvek je v pohledu jen čárkovaný (nebo vůbec) a jiný pohled či řez, který osu ukazuje, ho má viditelnou čarou: dno drážky
  // pera ve vyneseném průřezu
  const cutv = !flip && q.kind === "pos" && seenAt(c0.v, P2) === false ? views.find((x) => x !== c0.v && x.cam && !x.brk && x.key.startsWith("cut:") && (axisOf(x.cam.x)?.k === k || axisOf(upOf(x.cam))?.k === k) && seenAt(x, P2) === true) : undefined;
  if (cutv?.cam) return { kind: axisOf(cutv.cam.x)?.k === k ? "horizontal" : "vertical", view: cutv.key, p1: agent(cutv.cam, P1), p2: agent(cutv.cam, P2) };
  const c = flip ? { v: flip, h: axisOf(flip.cam!.x)?.k === k, vt: axisOf(upOf(flip.cam!))?.k === k } : c0;
  const cam = c.v.cam!;
  const kind = c.h ? "horizontal" : "vertical";
  return { kind, view: c.v.key, p1: agent(cam, P1), p2: agent(cam, P2) };
}

/** jméno osy pro texty (X / Y / Z) */
export const axisName = (k: number) => AXN[k] ?? "?";
/** pomůcka pro GUI: položka chybí nebo je jen zčásti */
export const isMissing = (q: DimReq) => q.status === "missing" || q.status === "partial";
export type { DimKind };
export { AXN };
