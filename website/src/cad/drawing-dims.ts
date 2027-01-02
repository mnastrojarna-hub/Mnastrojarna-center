/**
 * Chytré kóty (ČSN EN ISO 129-1): sada kót odvozená z prvků modelu a jeho geometrie – ne z každé promítnuté čáry.
 * Výsledek jsou UPRAVITELNÉ poznámky výkresu s klíčem `auto` (přegenerování nahradí jen je, uživatelské zůstanou).
 *
 * Pravidla:
 * - každý funkční rozměr právě jednou (bez duplicit téhož významu i napříč pohledy), žádné uzavřené řetězce
 *   (řetěz + celková délka → nejdelší článek jako pomocná kóta v závorce);
 * - prvek se kótuje v pohledu, kde je vidět ve skutečném tvaru, nikdy na skryté hraně;
 * - rotační (soustružené) díly: průměry osazení naskládané na jedné straně (nejmenší nejblíž), délky osazení řetězově
 *   na jedné čáře (nebo od základny), celková délka ve vnější řadě; zápich šířkou a Ø, sražení „1×45°“ a zaoblení „R2“
 *   jednou s počtem „2×“; vnější závit „M20×1,5“ místo Ø s délkou závitu;
 * - hranolové díly: celkové rozměry jednou; polohy děr od základních hran (od základny / řetězově) v pohledu, kde jsou díry
 *   kružnicemi; souměrné rozmístění od osy souměrnosti; kruhové pole: roztečná kružnice Ø + „rovnoměrně“ nebo úhel;
 * - díry: JEDEN popis s odkazem na skupinu stejných děr z parametrů prvku Díra („4× M8 ↧16“ + „Ø6,8 ↧20“,
 *   „⌴ Ø14 ↧8,5“, „⌵ Ø16,5 × 90°“);
 * - rozmístění: cad/drawing-dims-layout.ts (řady mimo obrys, texty bez překryvů; co se nevejde, se vynechá a nahlásí).
 */
import { edgeSpan, flankPairs } from "./w28klikani/flank-pairs";
import { wallHolesThrough } from "./w28klikani/through-wall";
import { holesFromMouth } from "./w28hlaseni/hole-mouth";
import { AxisIndex } from "./w28rychlost/axis-index";
import { sheetTrials } from "./w28rychlost/sheet-trials";
import { usedSketch } from "./w28profil/chosen";
import { dimNumber, lookLayoutTag, setDimLook } from "./w27vykres/dim-look";
import { dimDigits } from "./w28vykresy2/computed-size";
import { undercuts, withoutUndercuts, type Undercut } from "./w26vykres/undercut";
import type * as r from "replicad";
import { camOf, defaultDrawingOptions, holeTableViewOf, makeDrawing, proj, viewExtent, withAnnotations, type Cam, type DrawingMeta, type DrawingOptions, type DrawingResult, type PlacedView, type ViewEnt, type ViewKey, type ViewRotation } from "./drawing";
import { DimLayout, type CallReq, type LinReq, type Side } from "./drawing-dims-layout";
import { sheetOverlaps } from "./drawing-overlaps";
import { chooseReference, sameSize } from "./drawing-functional";
import { partGeom, wholeBall, type GAxis, type GCone, type GCyl, type PartGeom } from "./drawing-dims-geom";
import { threadByName } from "./defaults";
import { holeDrillD, holeHeadOf, holeKindOf, holeTip } from "./hole-spec";
import { countOf, expectedDims } from "./dim-check";
import { visibleBoxSpan } from "./dim-visible";
import { featureNames } from "./dim-brep";
import { slantCorners } from "./w27vykres/slant-dims";
import { acrossCorners } from "./w27vykres/hexagon";
import { primHoles } from "./drawing-prim";
import { openBoreCentres } from "./w28sedadlo/open-bores";
import { placementOf } from "./placements";
import { classInText, defaultThreadClass, threadsOfFeatures, withThreadClass, type ThreadView } from "./thread-spec";
import { cadLocale, getLang, tr } from "./i18n";
import { freeAxes, setbackFaces, setbackFeatures, setbackPatches, setbackText, splitFreeform } from "./dim-freeform";
import { startAngleDeg } from "./w25a21/pcd-angle";
import { uid, type CadDoc, type DrawingAnnotation, type Feature, type SketchEntity, type SketchPlane, type Vec2, type Vec3 } from "./types";
import { smartLangTag } from "./w25drwm16/sheet-locale";
import { clearAutoOverlaps } from "./w26koty/auto-clear"; // Q26-02
import { drillDir, drilledFromViewer } from "./w25a21e/hole-side";
import { HOLE_SPLIT, kindLetter, type HoleText } from "./drawing-holetable";
import { faceFit, OWN_FIT, ownFitKey } from "./w28vety/fit-of-face";
import { shaftThread } from "./w28hlaseni/shaft-thread";
import { noteBug } from "./w28hlaseni/quiet"; // vlna 25 kolo 8: díra shora do čela se zubením

export type SmartReport = {
  /** druh dílu podle geometrie */
  kind: "turned" | "prismatic";
  /** počet kót podle pohledu */
  perView: Record<string, number>;
  /** co se nepodařilo čistě umístit nebo okótovat (s důvodem) */
  skipped: string[];
  /** počet očekávaných rozměrů (Kontrola kót) – pro poměr kót / rozměrů */
  expected: number;
  /** kolik kót se nevešlo (málo místa kolem pohledů) */
  noRoom: number;
  /** kapsy a výstupky, jejichž obrys na listu žádný pohled neukazuje (výkres auto pak zkusí další sadu pohledů) */
  noView?: number;
  /** klíče kót a popisů, které se tentokrát nevešly – upravené (tolerance, revize) se při sloučení ponechají */
  dropped?: string[];
  /** polohy děr podle pohledu (B12): souřadnicově / tabulkou děr / od hran (řetězově, od základny) */
  holeMode?: Record<string, "ordinate" | "table" | "edges">;
  /** pohledy, ve kterých se kóty poloh děr nevešly (automatika přejde na souřadnicové kóty) */
  posSkipped?: string[];
  /** celkové rozměry, které se nevešly (pohled, směr, délka a text v `skipped`) – kryje-li je vlastní kóta listu, hlášení odpadne */
  ovSkipped?: { view: string; dir: "h" | "v"; L: number; text: string }[];
  /**
   * vynechané šikmé díry (osa mimo směry pohledů) a kuželové plochy (text v `skipped`, M1-18): kryje-li je list sám – pomocný
   * pohled podél osy díry a kontrola kót (R8) bez chybějící položky té díry / úhly kuželů a jejich průměry na listu – hlášení
   * „vynecháno“ odpadne (cad/drawing-dimcheck.ts `skipCovered`)
   */
  angSkipped?: ({ kind: "hole"; dir: Vec3; text: string } | { kind: "taper"; radii: number[]; text: string })[];
  /** rozměr kvádru bez viditelných hran v pohledech (text v `skipped`): kryje-li ho ruční kóta (R8 – cad/w25e/ax-skip.ts), hlášení odpadne */
  /** prvek, který Chytré kóty nechávají na ruční kótu – odpadne, když kontrola kót tělesa nic nepostrádá (dokótovat ho okótovalo) */
  featSkipped?: string[];
  axSkipped?: { featureId: string; axis: 0 | 1 | 2; lo: number; hi: number; text: string }[];
  /** pohledy, ve kterých se nevešly ani souřadnicové kóty (automatika přejde na tabulku děr) */
  ordFailed?: string[];
  /** pohled tabulky děr (polohy děr v tabulce na listu, ne kótami) */
  table?: string;
  /** počet poloh děr podle pohledu (volba pohledu tabulky děr – na listu je jedna) */
  holeN?: Record<string, number>;
  /** funkční rozměry, které jsou na listu (zadané hodnoty – kótovat … funkční) */
  functional?: number[];
};
export type SmartDims = { /** otisk modelu a rozvržení – shoda = není co přegenerovat */ gen: string; annotations: DrawingAnnotation[]; report: SmartReport };
/** polohy děr (kótovat … díry …): auto = od hran, u ≥ 12 poloh nebo když se nevejdou souřadnicově, pak tabulkou děr */
export type HoleDimMode = "auto" | "ordinate" | "table" | "chain";
/** u kolika poloh děr v pohledu přejde automatika na souřadnicové kóty */
export const ORDINATE_MIN = 12;
/**
 * `rotation` = otočení hlavního pohledu (rady „zapněte pohled …“ podle otočených kamer); `functional` = funkční rozměry
 * (nikdy pomocné „(…)“; B8); `holes` = kótování poloh děr (B12); `forceOrd` / `forceTable` = pohledy, kde automatika
 * po prvním průchodu přešla na souřadnicové kóty / tabulku děr; `tableOnly` = pohled jediné tabulky děr listu (ostatní pohledy
 * v režimu tabulky dostanou souřadnicové kóty – tabulka na listu je jen jedna).
 */
export type SmartOptions = { style?: "chain" | "baseline"; rotation?: ViewRotation; functional?: number[]; holes?: HoleDimMode; forceOrd?: string[]; forceTable?: string[]; tableOnly?: string; /** vlna 25 kolo 11 (drw): popisy mimo prodloužení hran pohledů (místo pro celkové kóty) */ corridors?: boolean; /** MO28-114: celková délka rotačního dílu se umístí před ostatními délkami (jinak se na list nevešla) */ overallFirst?: boolean; /** vlna 26 (`výkres auto`): délky hřídele od čel k největšímu osazení, zápich „šířka × Ø“, shodné průměry „2× Ø30“ */ faces?: boolean };

type PV = PlacedView & { cam: Cam };
type HoleF = Extract<Feature, { type: "hole" }>;

// ---------------------------------------------------------------- vektory a formát

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => mul(a, 1 / (len(a) || 1));
const r3 = (n: number) => (Math.round(n * 1000) / 1000 || 0).toFixed(3);
/** číslo do popisu (desetinná čárka podle jazyka, bez oddělovače tisíců): desetinná místa modelu až na tisíciny (74,175; B7) */
export const fmtDim = (n: number) => (Math.round(n * 1000) / 1000 || 0).toLocaleString(cadLocale(), { useGrouping: false, maximumFractionDigits: 3 });
/** průměr vrtáku na tisíciny (jádro závitu D1 = 6,647) */
const fmtDrill = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString(cadLocale(), { useGrouping: false, maximumFractionDigits: 3 });
const upOf = (c: Cam) => cross(c.d, c.x);
const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

/** vzdálenost bodu od osy a poloha podél ní */
const onAxis = (ax: GAxis, q: Vec3) => {
  const w = sub(q, ax.p);
  const t = dot(w, ax.dir);
  return { t, rad: len(sub(w, mul(ax.dir, t))) };
};
const sameAxis = (a: GAxis, b: GAxis, tol: number) => len(cross(a.dir, b.dir)) < 1e-4 && onAxis(a, b.p).rad < tol;

/** jednoduchý otisk textu (FNV-1a) */
export function hashText(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Otisk modelu a rozvržení listu – Chytré kóty se přegenerují, jen když se změní. */
export function smartGenKey(doc: CadDoc, views: Pick<PlacedView, "key" | "px" | "py" | "s">[], opts: SmartOptions): string {
  const model = JSON.stringify({ f: doc.features, v: doc.variables, c: doc.configs, a: doc.activeConfig });
  const lay = views.map((v) => `${v.key}:${v.px.toFixed(2)}:${v.py.toFixed(2)}:${v.s}`).join("|");
  // w15: kóty na tisíciny, funkční rozměry a kótování děr (jiné volby = přegenerovat)
  const w15 = `#w15r2${opts.functional?.length ? `#f${opts.functional.join(";")}` : ""}${opts.holes && opts.holes !== "auto" ? `#h${opts.holes}` : ""}`;
  return hashText(`${model}#${lay}#${opts.style ?? "chain"}${opts.faces ? "F" : ""}${w15}${smartLangTag()}${lookLayoutTag()}`); // kolo 16 (drwm, GUI16-04): jazyk listu
}

/** Bod skici (u; v) ve 3D (stejně jako replicad makePlane: XY → (u; v; d), XZ → (u; −d; v), YZ → (d; u; v)). */
export function sketchPoint(pl: SketchPlane, u: number, v: number): Vec3 {
  if (pl.kind === "custom") {
    const y = cross(pl.normal, pl.xDir);
    return add(pl.origin, add(mul(pl.xDir, u), mul(y, v)));
  }
  if (pl.name === "XY") return [u, v, pl.offset];
  if (pl.name === "XZ") return [u, -pl.offset, v];
  return [pl.offset, u, v];
}
const planeNormal = (pl: SketchPlane): Vec3 => (pl.kind === "custom" ? unit(pl.normal) : pl.name === "XY" ? [0, 0, 1] : pl.name === "XZ" ? [0, -1, 0] : [1, 0, 0]);

// ---------------------------------------------------------------- popisy děr

/** kolikrát se prvek opakuje (pole, která na něj odkazují) a body poloh */
function featureInstances(doc: CadDoc, f: HoleF): Vec3[] {
  let pts: Vec3[] = f.points?.length ? f.points.flatMap((p) => (p.kind === "xyz" ? [p.p as Vec3] : [])) : [f.position];
  if (!pts.length) pts = [f.position];
  for (const g of doc.features) {
    if (g.suppressed) continue;
    if (g.type === "pattern") {
      const ids = g.featureIds?.length ? g.featureIds : [g.featureId];
      if (!ids.includes(f.id)) continue;
      if (g.kind === "linear") {
        const d1 = unit(g.dirDef?.kind === "vector" ? g.dirDef.v : g.direction);
        const d2 = unit(g.dirDef2?.kind === "vector" ? g.dirDef2.v : g.direction2 ?? [0, 1, 0]);
        const n1 = Math.max(1, Math.round(g.count));
        const n2 = Math.max(1, Math.round(g.count2 ?? 1));
        const s1 = g.spacingMode === "total" && n1 > 1 ? g.spacing / (n1 - 1) : g.spacing;
        const s2 = g.spacing2 ?? g.spacing;
        pts = pts.flatMap((p) => {
          const out: Vec3[] = [];
          for (let a = 0; a < n1; a++) for (let b = 0; b < n2; b++) out.push(add(p, add(mul(d1, s1 * a), mul(d2, s2 * b))));
          return out;
        });
      } else if (g.kind === "circular") {
        const ax = AXV[g.axis] ?? [0, 0, 1];
        const n = Math.max(1, Math.round(g.count));
        pts = pts.flatMap((p) => {
          const out: Vec3[] = [];
          for (let k = 0; k < n; k++) {
            const deg = (g.angle >= 360 ? 360 / n : g.angle / Math.max(1, n - 1)) * k;
            out.push(rotateAbout(p, g.center, ax, (deg * Math.PI) / 180));
          }
          return out;
        });
      }
    } else if (g.type === "mirror" && doc.features.indexOf(g) > doc.features.indexOf(f)) {
      const k = g.plane === "YZ" ? 0 : g.plane === "XZ" ? 1 : 2;
      pts = pts.flatMap((p) => {
        const m = [...p] as Vec3;
        m[k] = 2 * g.offset - p[k];
        return g.keepOriginal ? [p, m] : [m];
      });
    }
  }
  return pts;
}

function rotateAbout(p: Vec3, c: Vec3, ax: Vec3, a: number): Vec3 {
  const v = sub(p, c);
  const k = unit(ax);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // Rodrigues
  const r = add(add(mul(v, cos), mul(cross(k, v), sin)), mul(k, dot(k, v) * (1 - cos)));
  return add(c, r);
}

/** směr osy díry (jednotkový, bez ohledu na smysl vrtání) */
const holeDir = (f: HoleF): Vec3 => unit(f.dirDef?.kind === "vector" ? f.dirDef.v : AXV[f.axis] ?? [0, 0, 1]);

/**
 * Řádky popisu díry z parametrů prvku: „4× M8 ↧16“ + „Ø6,8 ↧20“, „4× Ø9 skrz“ + „⌴ Ø15 ↧9“, „⌵ Ø16,5 × 90°“.
 * Závitová díra s vrtákem jiným než tabulkovým (jádro D1, zadaný průměr) nese i řádek vrtáku („M8 ↧20“ + „Ø6,647 ↧20“);
 * slepá díra s jiným hrotem než 118° má úhel v závorce, ploché dno poznámku „(ploché dno)“ (hloubka = celá hloubka).
 */
export function holeCallout(f: Pick<HoleF, "kind" | "diameter" | "depth" | "cbDiameter" | "cbDepth" | "csDiameter" | "csAngle" | "thread" | "threadDepth" | "end" | "tipAngle" | "tapDrill" | "head" | "threadClass"> & { /** dutina uzavřená tvarem na obou koncích (drawing-prim.ts innerBore) – hloubku nemá */ inner?: boolean }, count: number, measuredDepth?: number): string[] {
  const n = count > 1 ? `${count}× ` : "";
  const kind = holeKindOf(f);
  // zahloubení (i u závitové díry se zahloubením = zahloubení + vrták + závit): řádek „⌴ Ø20 ↧7“ / „⌵ Ø10 × 90°“ za dírou
  const hd = holeHeadOf(f);
  const headLine = hd && hd.d > 0 ? (hd.kind === "counterbore" ? `⌴ Ø${fmtDim(hd.d)}${hd.depth > 0 ? ` ↧${fmtDim(hd.depth)}` : ""}` : `⌵ Ø${fmtDim(hd.d)} × ${fmtDim(hd.angle)}°`) : "";
  const through = (f.end ? f.end.kind === "throughAll" || f.end.kind === "toNext" : !(f.depth > 0)) && f.end?.kind !== "toNext";
  const depth = f.end && f.end.kind !== "blind" && f.end.kind !== "throughAll" ? measuredDepth ?? 0 : f.depth;
  const deep = (d: number) => (d > 0 && !f.inner ? ` ↧${fmtDim(d)}` : "");
  const skrz = ` ${tr("skrz")}`;
  const lines: string[] = [];
  // dno slepé díry (jen ukončení „hloubka“ – k ploše / k bodu je dno ploché vždy)
  const blindEnd = !through && (!f.end || f.end.kind === "blind");
  const tip = holeTip(f); // úhel jako v jádře (mimo 60–170° oříznutý), null = ploché dno
  const bottom = !blindEnd ? "" : tip === null ? ` (${tr("ploché dno")})` : Math.abs(tip - 118) > 0.01 ? ` (${fmtDim(tip)}°)` : "";
  if (kind === "tapped" && f.thread) {
    const t = threadByName(f.thread);
    // R11 (vlna 24): označení závitu s toleranční třídou ISO 965 (výchozí 6H)
    const base = t?.name ?? f.thread;
    const name = classInText(base) ? base : withThreadClass(base, f.threadClass?.trim() || defaultThreadClass(true));
    const td = f.threadDepth && f.threadDepth > 0 ? f.threadDepth : 0;
    // vrták na výkres: průměr na tisíciny (jádro D1 6,647), jiný než tabulkový se uvádí vždy
    const drill = `Ø${fmtDrill(holeDrillD({ ...f, kind }))}`;
    const special = f.tapDrill === "minor" || f.tapDrill === "custom";
    // se zahloubením se vrták uvádí vždy (průměr i hloubka od povrchu) – jinak by z popisu nebylo poznat, co se vrtá pod zahloubením
    const withDrill = special || !!headLine;
    // průchozí díra se závitem jen do hloubky (hloubka-závitu): „M8 ↧12“ + „Ø6,8 skrz“ – délka závitu se neztratí
    if (through) lines.push(`${n}${name}${td > 0 ? deep(td) : skrz}`, ...(withDrill || td > 0 ? [`${drill}${skrz}`] : []));
    else if (td > 0 && td < depth - 1e-6) lines.push(`${n}${name}${deep(td)}`, `${drill}${deep(depth)}${bottom}`);
    else if (withDrill) lines.push(`${n}${name}${deep(depth)}`, `${drill}${deep(depth)}${bottom}`);
    else lines.push(`${n}${name}${deep(depth)}${bottom}`);
    if (headLine) lines.push(headLine);
    return lines;
  }
  lines.push(`${n}Ø${fmtDim(f.diameter)}${through ? skrz : deep(depth)}`);
  if (headLine) lines.push(headLine);
  lines[0] += bottom;
  return lines;
}

// ---------------------------------------------------------------- význam kóty (duplicity)

/** Význam délkové kóty: osa ve 3D + interval podél ní – stejná kóta v jiném pohledu má stejný klíč. */
export function linMeaning(cam: Cam, dir: "h" | "v", a: Vec2, b: Vec2, prefix = ""): string {
  let ax: Vec3 = dir === "h" ? cam.x : mul(upOf(cam), -1);
  let ca = dir === "h" ? a[0] : a[1];
  let cb = dir === "h" ? b[0] : b[1];
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(ax[i]) > Math.abs(ax[m]) ? i : m), 0);
  if (ax[k] < 0) {
    ax = mul(ax, -1);
    ca = -ca;
    cb = -cb;
  }
  prefix = prefix.replace(/^\d+× /, "");
  return `L${prefix.startsWith("Ø") || prefix.startsWith("M") ? "d" : ""}:${ax.map((v) => r3(v)).join(",")}:${r3(Math.min(ca, cb))}:${r3(Math.max(ca, cb))}`;
}

// ---------------------------------------------------------------- plánovač

type Ctx = {
  /** řádky tabulky děr listu */
  rows?: DrawingResult["holes"];
  doc: CadDoc;
  g: PartGeom;
  views: PV[];
  lay: DimLayout;
  style: "chain" | "baseline";
  faces?: boolean;
  /** MO28-114: celková délka před ostatními délkami */
  overallFirst?: boolean;
  undercuts?: Undercut[];
  /** sražení ústí děr zapsaná v popisu díry (plochy) */ holeCham?: Set<number>;
  skipped: string[];
  /** významy již zadaných kót */
  seen: Set<string>;
  size: number;
  /** odložené délkové kóty (polohy a rozměry prvků): umístí se najednou od nejkratší (kratší blíž obrysu) */
  queue: { v: PV; req: Omit<LinReq, "view">; what: string; alt?: Partial<Record<Side, { a: Vec2; b: Vec2 }>>; /** rozměr prvního tělesa: pomocný „(…)“, jen když ho ostatní kóty fronty určují (rozhodne flushLin – RES9-PRESAH) */ ref?: { k: number; a: number; b: number } }[];
  /** odložené popisy děr a prvků: umístí se až po délkových kótách (pevné řady mají přednost, popis si najde jiný směr) */
  calls: { req: CallReq; what: string }[];
  noView?: number;
  noRoom: number;
  dropped: string[];
  ovSkipped?: { view: string; dir: "h" | "v"; L: number; text: string }[];
  angSkipped?: NonNullable<SmartReport["angSkipped"]>;
  axSkipped?: NonNullable<SmartReport["axSkipped"]>;
  featSkipped?: string[];
  rot: ViewRotation;
  /** rotační díl: osa a čela (poloha příčných děr podél osy se kótuje od čela, ne od počátku modelu) */
  turn: { ax: GAxis; tMin: number; tMax: number; rMin: number; rMax: number } | null;
  /** funkční rozměry (nikdy pomocná kóta v závorce) */
  functional: number[];
  holes: HoleDimMode;
  /** pohledy se souřadnicovými kótami poloh (body poloh se sbírají a umístí `flushOrd`) / s polohami v tabulce děr */
  ordViews: Set<string>;
  tableViews: Set<string>;
  ord: Map<string, { v: PV; pts: Vec2[] }>;
  ordFailed: string[];
  holeMode: Record<string, "ordinate" | "table" | "edges">;
  /** pohled jediné tabulky děr listu (null = zatím kterýkoli) a počty poloh děr podle pohledu */
  tableOnly: string | null;
  holeN: Record<string, number>;
};

const P = (v: PV, p: Vec3): Vec2 => proj(v.cam, p);
/**
 * Rozsah dílu v pohledu (hrany obrysu pro celkové rozměry a kóty poloh od hrany): rozsah pohledu; u výtahu bez tělesa pružiny
 * vedle desky (`g.springFree`, RES-INT4-SEDLO) obálka dílu bez pružiny promítnutá do pohledu – pohled kreslí i pružinu.
 */
function partExt(c: Pick<Ctx, "g">, v: PV): { x0: number; x1: number; y0: number; y1: number } {
  if (!c.g.springFree?.length || v.brk) return viewExtent(v);
  const [lo, hi] = c.g.bbox;
  const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => P(v, [0, 1, 2].map((k) => ((b >> k) & 1 ? hi[k] : lo[k])) as Vec3));
  return { x0: Math.min(...pts.map((q) => q[0])), x1: Math.max(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), y1: Math.max(...pts.map((q) => q[1])) };
}
const viewAlong = (c: Ctx, dir: Vec3) => c.views.filter((v) => Math.abs(dot(v.cam.d, dir)) > 0.999);
const viewSide = (c: Ctx, dir: Vec3) => c.views.filter((v) => v.key !== "section" && Math.abs(dot(v.cam.d, dir)) < 1e-3);
const VIEW_ORDER = ["front", "top", "left", "right", "bottom", "back", "section"];
const VIEW_KEYS: ViewKey[] = ["front", "back", "left", "right", "top", "bottom"];
/** pohledy, které na listu nejsou a díval by se jimi pozorovatel ve směru `dir` (podle otočených kamer) – rada „zapněte pohled …“ */
function missingViewsAlong(c: Ctx, dir: Vec3, keys = false): string[] {
  const list = VIEW_KEYS.filter((k) => !c.views.some((v) => v.key === k) && Math.abs(Math.abs(dot(camOf(k, c.rot).d, dir)) - 1) < 1e-6);
  return keys ? list : list.map((k) => tr(VIEW_NAME[k]));
}
const byOrder = (a: PV, b: PV) => VIEW_ORDER.indexOf(a.key) - VIEW_ORDER.indexOf(b.key);

/** KT28-10: vynechaná kóta, jejíž rozměr mohou udávat jiné kóty – nepostrádá-li kontrola hotového tělesa nic, hlášení odpadne (skipCovered) */
function skipSoft(c: Ctx, text: string): void {
  c.skipped.push(text);
  (c.featSkipped ??= []).push(text);
}

/** viditelná (ne skrytá) kružnice / oblouk pohledu se středem c a poloměrem r */
function visibleArc(v: PV, c: Vec2, rad: number, tol = 0.02): boolean {
  return (v.ents ?? []).some((e) => e.t === "arc" && !e.hidden && Math.abs(e.r - rad) <= tol + 1e-4 * rad && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= tol + 1e-4 * rad);
}
/** bod leží na viditelné úsečce pohledu (vynášecí čára musí začínat na nakreslené hraně) */
function onVisibleLine(v: PV, p: Vec2, tol = 0.02): boolean {
  return (v.ents ?? []).some((e) => {
    if (e.t !== "line" || e.hidden) return false;
    const dx = e.b[0] - e.a[0];
    const dy = e.b[1] - e.a[1];
    const l2 = dx * dx + dy * dy;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / l2)) : 0;
    return Math.hypot(e.a[0] + u * dx - p[0], e.a[1] + u * dy - p[1]) <= tol;
  });
}
/** R4O1-16: obrys vysunuté skici je v pohledu `v` vidět – kružnice viditelná, u obdélníku / drážky střed některé rovné strany na viditelné hraně */
function outlineVisible(v: PV, sk: Extract<Feature, { type: "sketch" }>, ents: readonly SketchEntity[]): boolean {
  return ents.some((e) => {
    if (e.type === "circle") return visibleArc(v, P(v, sketchPoint(sk.plane, e.cx, e.cy)), e.r);
    // obecný obrys (RES-Z8-OBRYS): střed některé úsečky na viditelné hraně
    const mid = (a: Vec2, b: Vec2) => onVisibleLine(v, P(v, sketchPoint(sk.plane, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)));
    if (e.type === "line") return mid(e.a, e.b);
    if (e.type === "polyline") return e.points.some((p, i) => (i + 1 < e.points.length || e.closed) && mid(p, e.points[(i + 1) % e.points.length]));
    if (e.type !== "rect" && e.type !== "slot") return false;
    const w = e.type === "rect" ? e.w : e.length;
    const h = e.type === "rect" ? e.h : e.width;
    const a = ((e.angle ?? 0) * Math.PI) / 180;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    // středy stran (u drážky jen dlouhé strany – konce jsou oblouky)
    const mids: [number, number][] = [[0, h / 2], [0, -h / 2], ...(e.type === "rect" ? ([[w / 2, 0], [-w / 2, 0]] as [number, number][]) : [])];
    return mids.some(([du, dw]) => onVisibleLine(v, P(v, sketchPoint(sk.plane, e.cx + du * ca - dw * sa, e.cy + du * sa + dw * ca))));
  });
}
function hiddenArc(v: PV, c: Vec2, rad: number, tol = 0.02): boolean {
  return (v.ents ?? []).some((e) => e.t === "arc" && e.hidden && Math.abs(e.r - rad) <= tol && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= tol);
}

/** Přidá délkovou kótu (bez duplicity významu); vrátí umístění nebo null. */
function lin(c: Ctx, v: PV, req: Omit<LinReq, "view">, what: string, alt?: Partial<Record<Side, { a: Vec2; b: Vec2 }>>, quiet = false): { side: Side; row: number } | null | "dup" {
  const span = req.dir === "h" ? Math.abs(req.b[0] - req.a[0]) : Math.abs(req.b[1] - req.a[1]);
  if (span < 1e-3) return "dup";
  const m = linMeaning(v.cam, req.dir, req.a, req.b, req.prefix ?? req.text ?? "") + ownFitKey(req.key);
  if (c.seen.has(m)) return "dup";
  for (const [i, side] of req.sides.entries()) {
    const ab = alt?.[side] ?? { a: req.a, b: req.b };
    // nejnižší řada platí jen pro zamýšlenou (první) stranu – na druhé straně se řady počítají od obrysu (obsazené přeskočí placeLin)
    const res = c.lay.placeLin({ ...req, ...ab, view: v.key, sides: [side], minRow: i === 0 ? req.minRow : 0 });
    if (res) {
      c.seen.add(m);
      return res;
    }
  }
  if (!quiet) {
    skipSoft(c, tr("{0}: nevešlo se čistě na list ({1})", what, tr(VIEW_NAME[v.key] ?? v.key)));
    c.noRoom++;
    c.dropped.push(req.key);
  }
  return null;
}
/** Délková kóta do fronty (bez duplicity významu) – umístí ji `flushLin` společně s ostatními, kratší blíž obrysu. */
function linQ(c: Ctx, v: PV, req: Omit<LinReq, "view">, what: string, alt?: Partial<Record<Side, { a: Vec2; b: Vec2 }>>, ref?: { k: number; a: number; b: number }) {
  const span = req.dir === "h" ? Math.abs(req.b[0] - req.a[0]) : Math.abs(req.b[1] - req.a[1]);
  if (span < 1e-3) return;
  const m = linMeaning(v.cam, req.dir, req.a, req.b, req.prefix ?? req.text ?? "");
  if (c.seen.has(m) || c.queue.some((q) => linMeaning(q.v.cam, q.req.dir, q.req.a, q.req.b, q.req.prefix ?? q.req.text ?? "") === m)) return;
  c.queue.push({ v, req, what, alt, ...(ref ? { ref } : {}) });
}
function flushLin(c: Ctx) {
  // RES9-PRESAH (vlna 24, kolo 11): rozměr prvního tělesa je pomocný „(…)“ jen, když jeho konce spojují ostatní kóty fronty
  // s celkovým rozměrem (výstupek desku prodlužuje); u výstupku přesahujícího desku ho nic jiného neurčí → určující kóta
  for (const q of c.queue) if (q.ref && queuedChain(c, q.ref.k, q.ref.a, q.ref.b)) q.req = { ...q.req, prefix: "(", suffix: ")" };
  const span = (q: Ctx["queue"][number]) => (q.req.dir === "h" ? Math.abs(q.req.b[0] - q.req.a[0]) : Math.abs(q.req.b[1] - q.req.a[1])) * q.v.s;
  const list = c.queue.splice(0).sort((a, b) => span(a) - span(b));
  for (const q of list) lin(c, q.v, q.req, q.what, q.alt);
}
/** popis do fronty – umístí ho `flushCalls` po délkových kótách */
function callQ(c: Ctx, req: CallReq, what: string) {
  c.calls.push({ req, what });
}
/** střed úseku na ose; v přerušeném pohledu střed jeho delší nakreslené části (odkaz nesmí mířit do vynechaného místa, MO28-14) */
function seenMid(v: PV, at: (t: number) => Vec2, t0: number, t1: number): number {
  let parts: [number, number][] = [[Math.min(t0, t1), Math.max(t0, t1)]];
  for (const b of v.brk ?? []) {
    const [u0, u1] = [at(t0)[b.axis], at(t1)[b.axis]];
    if (Math.abs(u1 - u0) < 1e-9) continue;
    const back = (u: number) => t0 + ((u - u0) / (u1 - u0)) * (t1 - t0);
    const [p, q] = [back(b.a), back(b.b)].sort((x, y) => x - y);
    parts = parts.flatMap(([a, z]) => [[a, Math.min(z, p)], [Math.max(a, q), z]] as [number, number][]).filter(([a, z]) => z - a > 1e-6);
  }
  const [a, z] = parts.sort((x, y) => y[1] - y[0] - (x[1] - x[0]) || x[0] - y[0])[0] ?? [t0, t1];
  return (a + z) / 2;
}
function flushCalls(c: Ctx) {
  for (const q of c.calls.splice(0)) call(c, q.req, q.what);
}
function call(c: Ctx, req: CallReq, what: string, quiet = false): boolean {
  const m = `C:${req.lines.join("|")}${req.opp ? `@${req.view}` : ""}${req.own ? `#${req.key}` : ""}`;
  if (c.seen.has(m)) return true;
  if (c.lay.placeCall(req)) {
    c.seen.add(m);
    return true;
  }
  if (quiet) return false;
  c.skipped.push(tr("{0}: popis se nevešel čistě na list ({1})", what, tr(VIEW_NAME[req.view] ?? req.view)));
  c.noRoom++;
  c.dropped.push(req.key);
  return false;
}
const VIEW_NAME: Record<string, string> = { front: "přední", top: "horní", left: "levý", right: "pravý", back: "zadní", bottom: "spodní", section: "řez" };

/** Hlavní osa rotačního dílu (většina ploch souosá, obálka kolmo na osu kruhová) nebo null. */
export function turnedAxis(g: PartGeom): { ax: GAxis; R: number } | null {
  const size = Math.max(1e-6, ...g.bbox[1].map((v, i) => v - g.bbox[0][i]));
  const tol = 1e-4 * size + 1e-4;
  const total = g.cyls.reduce((a, x) => a + x.area, 0) + g.cones.reduce((a, x) => a + x.area, 0) + g.tori.reduce((a, x) => a + x.area, 0) + g.planes.reduce((a, x) => a + x.area, 0) + g.otherArea;
  let best: { ax: GAxis; R: number; area: number } | null = null;
  // MO28-37: vnější plocha smí být i jen z kuželů (gondola, tryska) – dřív se takový díl bral jako hranatý a řez vedl mimo osu
  for (const cy of [...g.cyls, ...g.cones] as (GAxis & { ext: boolean })[]) {
    if (!cy.ext) continue;
    if (best && sameAxis(best.ax, cy, tol)) continue;
    const ax: GAxis = { dir: cy.dir, p: cy.p };
    const k = [0, 1, 2].findIndex((i) => Math.abs(ax.dir[i]) > 0.9999);
    if (k < 0) continue; // jen osy rovnoběžné s osou souřadnic
    const co = (x: GAxis) => sameAxis(ax, x, tol);
    let area = 0;
    let R = 0;
    for (const x of g.cyls) if (co(x)) {
      area += x.area;
      if (x.ext) R = Math.max(R, x.r);
    }
    for (const x of g.cones) if (co(x)) {
      area += x.area;
      if (x.ext) R = Math.max(R, x.r0, x.r1);
    }
    for (const x of g.tori) if (co(x)) area += x.area;
    for (const p of g.planes) if (Math.abs(Math.abs(dot(p.n, ax.dir)) - 1) < 1e-4 && onAxis(ax, p.c).rad < Math.max(tol, 1e-3 * size)) area += p.area;
    // obálka kolmo na osu = kružnice o největším poloměru
    const perp = [0, 1, 2].filter((i) => i !== k);
    const ext = perp.map((i) => g.bbox[1][i] - g.bbox[0][i]);
    const mid = perp.map((i) => (g.bbox[1][i] + g.bbox[0][i]) / 2);
    const round = ext.every((e) => Math.abs(e - 2 * R) <= 0.02 * 2 * R + 1e-3) && perp.every((i, j) => Math.abs(mid[j] - ax.p[i]) <= 0.01 * R + 1e-3);
    if (!round || area / (total || 1) < 0.5) continue;
    if (!best || area > best.area) best = { ax, R, area };
  }
  return best ? { ax: best.ax, R: best.R } : null;
}

/** ozubené kolo: rotační díl, i když většinu povrchu tvoří zuby (osa = směr, kolmo na který je obálka 2 × hlavová kružnice) */
export function gearAxis(g: PartGeom, tips: readonly number[]): ReturnType<typeof turnedAxis> {
  const ext = [0, 1, 2].map((i) => g.bbox[1][i] - g.bbox[0][i]);
  for (const r of tips) {
    const k = [2, 0, 1].find((i) => [0, 1, 2].every((j) => j === i || Math.abs(ext[j] - 2 * r) < 0.02 * r));
    if (k === undefined) continue;
    const p = [0, 1, 2].map((i) => (i === k ? 0 : (g.bbox[0][i] + g.bbox[1][i]) / 2)) as Vec3;
    return { ax: { dir: [0, 1, 2].map((i) => (i === k ? 1 : 0)) as Vec3, p }, R: r };
  }
  return null;
}

/** Celkový plán – vrátí požadavky už umístěné v rozvržení (`out.pads` = kolik místa kóty zabraly vedle pohledů). */
export function planSmartDims(g: PartGeom, doc: CadDoc, d: Pick<DrawingResult, "views" | "sheet" | "texts" | "polys" | "scaleValue"> & Partial<Pick<DrawingResult, "holes">>, opts: SmartOptions = {}, out?: { pads?: DrawingOptions["dimPads"] }): SmartDims {
  // jen pohledy hlavního dílu – pohledy dalších modelů na listu (`m:<id>`) zůstanou v rozvržení jako překážky
  // pomocné pohledy a řezy lomenou čarou (`aux:` / `cut:`) se kótují ručně
  const views = d.views.filter((v): v is PV => !!v.cam && !v.key.startsWith("m:") && !/^(aux|cut):/.test(v.key)).sort(byOrder);
  const size = Math.max(1e-6, ...g.bbox[1].map((v, i) => v - g.bbox[0][i]));
  const lay = new DimLayout(d);
  if (opts.corridors) lay.corridors = true; // vlna 25 kolo 11 (drw): w25drw/overall-corridor.ts
  const uc = opts.faces ? undercuts(g, doc) : [];
  g = withoutUndercuts(g, uc);
  const c: Ctx = { doc, g, views, lay, rows: d.holes, style: opts.style ?? "chain", ...(uc.length ? { undercuts: uc } : {}), ...(opts.faces ? { faces: true } : {}), ...(opts.overallFirst ? { overallFirst: true } : {}), skipped: [], seen: new Set(), size, queue: [], calls: [], noRoom: 0, dropped: [], rot: opts.rotation ?? 0, turn: null, functional: opts.functional ?? [], holes: opts.holes ?? "auto", ordViews: new Set(opts.forceOrd ?? []), tableViews: new Set(opts.forceTable ?? []), ord: new Map(), ordFailed: [], holeMode: {}, tableOnly: opts.tableOnly ?? null, holeN: {} };
  // vlna 26: ozubené kolo, jehož hlavní pohled je v řezu (`výkres auto`), se kótuje jako rotační díl (Ø v řezu, délky podél osy)
  const turned = turnedAxis(g) ?? (views.some((v) => v.sec) ? gearAxis(g, featureNames(doc).teeth.map((t) => t.tip)) : null);
  const holeAxes: GAxis[] = [];
  if (turned) turnedDims(c, turned.ax, turned.R);
  holeDims(c, turned?.ax ?? null, holeAxes, !turned);
  // prvky z vysunutých skic (kapsy, výstupky, drážky): rozměry, poloha, hloubka
  if (!turned) extrudeDims(c);
  if (!turned) boxDims(c);
  if (!turned) shaftThreadDims(c);
  // LT28-29: řada děr prořízlých drážkou – rozteč jednou kótou (w28sedadlo/open-bores.ts)
  if (!turned)
    for (const f of doc.features) {
      const pl = f.type === "cylinder" && f.mode === "cut" && !f.suppressed ? placementOf(f) : null;
      const v = pl && f.type === "cylinder" ? viewAlong(c, pl.dir).sort(byOrder).find((x) => openBoreCentres(x.ents ?? [], f.radius).length) : undefined;
      if (v && f.type === "cylinder") positionDims(c, v, openBoreCentres(v.ents ?? [], f.radius), null);
    }
  // doplňky výkresu, bod 2: kde šikmá plocha začíná – v řadě s ostatními kótami; její úhel doplní w27vykres/slant-dims.ts
  if (!turned)
    for (const s of slantCorners(g, doc, views)) for (const axis of [0, 1] as const) {
      const v = views.find((x) => x.key === s.view)!;
      const e = partExt(c, v);
      // na stranu, kde rohy leží – vynášecí čáry pak nevedou přes celý díl
      const far = s.pts[axis].every((q) => (axis === 0 ? q[1] < (e.y0 + e.y1) / 2 : q[0] > (e.x0 + e.x1) / 2));
      if (s.pts[axis].length) positionDims(c, v, s.pts[axis], null, null, [axis !== 0, axis !== 1], far);
    }
  // MO28-114: krček a hlava zámku na dílu z natočené rotace – šířky mezi souměrnými boky
  if (!turned && doc.features.find((f) => !f.suppressed && f.type !== "sketch" && f.type !== "csys")?.type === "revolve") flankDims(c);
  // souřadnicové kóty poloh (desky s mnoha dírami) v první řadě u obrysu
  flushOrd(c);
  // polohy a rozměry prvků najednou – kratší blíž obrysu, delší vně (vynášecí čáry se nekříží s kótovacími)
  flushLin(c);
  flushCalls(c);
  if (!turned) prismaticDims(c);
  // výsledek: poznámky s id a klíčem `auto`
  if (out) out.pads = c.lay.overhang();
  const annotations = c.lay.placed.map((p) => ({ ...p.ann, id: uid() }) as DrawingAnnotation);
  const perView: Record<string, number> = {};
  for (const a of annotations) if (a.type !== "centerline") perView[a.view] = (perView[a.view] ?? 0) + 1;
  const posSkipped = [...new Set(c.dropped.filter((k) => k.startsWith("pos:")).map((k) => k.split(":")[1]))];
  const table = Object.keys(c.holeMode).find((k) => c.holeMode[k] === "table");
  // souřadnicová kóta udává vzdálenost od počátku přímo (vzdálená hrana = celkový rozměr) – funkční rozměr tím na listu je
  const functional = c.functional.filter((x) => annotations.some((a) => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && a.prefix !== "(" && sameSize(x, Math.abs(a.kind === "horizontal" ? a.b[0] - a.a[0] : a.b[1] - a.a[1]))));
  return {
    gen: smartGenKey(doc, d.views, opts),
    annotations,
    report: {
      kind: turned ? "turned" : "prismatic", perView, skipped: c.skipped, expected: expectedDims(doc, g.bbox).length, noRoom: c.noRoom, ...(c.noView ? { noView: c.noView } : {}), dropped: c.dropped, ...(c.featSkipped?.length ? { featSkipped: c.featSkipped } : {}), ...(c.ovSkipped?.length ? { ovSkipped: c.ovSkipped } : {}), ...(c.angSkipped?.length ? { angSkipped: c.angSkipped } : {}), ...(c.axSkipped?.length ? { axSkipped: c.axSkipped } : {}),
      ...(Object.keys(c.holeMode).length ? { holeMode: c.holeMode } : {}),
      ...(posSkipped.length ? { posSkipped } : {}),
      ...(c.ordFailed.length ? { ordFailed: c.ordFailed } : {}),
      ...(table ? { table } : {}),
      ...(Object.keys(c.holeN).length ? { holeN: c.holeN } : {}),
      ...(functional.length ? { functional } : {}),
    },
  };
}

/** úplné popisy děr pro tabulku velké desky; díra „k ploše“ bez známé hloubky zůstane u popisu z geometrie */
function holeTextsOf(doc: CadDoc, g: PartGeom): HoleText[] {
  const size = Math.max(1e-6, ...g.bbox[1].map((v, i) => v - g.bbox[0][i]));
  return primHoles(doc, g, doc.features.filter((f): f is HoleF => f.type === "hole" && !f.suppressed), 1e-4 * size + 1e-3).holes.flatMap((f) => {
    if (f.end && f.end.kind !== "blind" && f.end.kind !== "throughAll") return [];
    // předepsané uložení patří i do tabulky: „Ø10H7 skrz“
    const fit = doc.functional?.find((m) => m.feature === f.id && /^[A-Za-z]{1,2}\d{1,2}$/.test(m.tol ?? ""))?.tol;
    const text = holeCallout(f, 1).join(" ").replace(/^Ø\d+(?:,\d+)?/, (d) => d + (fit ?? ""));
    const sided = !!holeHeadOf(f)?.d || !(f.end ? f.end.kind === "throughAll" : !(f.depth > 0));
    return featureInstances(doc, f).map((p) => ({ p, dir: drillDir(f), text, sided }));
  });
}

/**
 * Pro jádro (worker): list bez zapečených kót s místem pro kóty + plán Chytrých kót. List a měřítko se volí jako bez kót
 * a místo mezi pohledy a kolem nich se dá podle toho, kolik se vejde. Když se kóty nevejdou, zkusí list s plným místem
 * kolem pohledů (větší formát / menší měřítko) a pak znovu s místem jen tam, kde kóty skutečně jsou; ponechá lepší výsledek.
 * `geom` = geometrický výtah skutečného tvaru, když list kreslí zjednodušený tvar (pružina jako obal vinutí – kótuje se
 * podle skutečné šroubovice, ne podle obalu); jinak výtah kresleného tělesa.
 */
export function makeSmartDrawing(shape: r.Shape3D, doc: CadDoc, meta: DrawingMeta, opts: Partial<DrawingOptions> = {}, extra: Record<string, r.Shape3D> = {}, geom?: PartGeom): DrawingResult & { smart: SmartDims } {
  const g = geom ?? partGeom(shape);
  doc = holesFromMouth(wallHolesThrough(doc, g), g); // MO28-113: díra hlubší než stěna = „skrz“
  meta = { ...meta, holeTexts: holeTextsOf(doc, g) };
  // tabulka děr zapnutá na listu: polohy děr v jejím pohledu jsou v tabulce – kótami se neopakují (auto)
  const sheetTable = opts.holeTable ? holeTableViewOf(shape, meta, opts) : null;
  const tableView = sheetTable && !opts.dimHoles ? sheetTable : null;
  const so: SmartOptions = { style: opts.dimStyle, ...(opts.isoNote && !opts.dimStyle && !opts.dimFunctional?.length ? { faces: true } : {}), rotation: opts.rotation, ...(opts.dimFunctional?.length ? { functional: opts.dimFunctional } : {}), ...(opts.dimHoles ? { holes: opts.dimHoles } : {}), ...(tableView ? { forceTable: [tableView] } : {}) };
  type Res = { d: DrawingResult; smart: SmartDims; pads?: DrawingOptions["dimPads"]; room?: Partial<DrawingOptions> };
  // vlna 26 (`výkres auto`): detaily a izometrie se kladou na volné místo HOTOVÉHO listu – rozvržení pohledů a kót se proto
  // počítá bez nich (jinak by detail na pevném místě kóty posunul nebo vytlačil) a dokreslí se až k vybranému rozvržení
  const late = !!opts.isoNote && ((opts.details?.length ?? 0) > 0 || !!opts.isoAt);
  // detail přidaný na hotový list (`výkres dokótovat`): rozvržení ani kóty se kvůli němu nemění
  const added = !late && !!opts.details?.some((x) => x.after);
  const plan: Partial<DrawingOptions> = late ? { ...opts, details: [], views: { ...defaultDrawingOptions.views, ...opts.views, iso: false } } : added ? { ...opts, details: opts.details!.filter((x) => !x.after) } : opts;
  // rozvržení, které už tento díl má spočítané (MO28-105)
  const trials = Object.keys(extra).length ? null : sheetTrials(shape, JSON.stringify([getLang(), { ...doc, drawings: undefined }, meta, g]));
  setDimLook(opts.dimLook); // u rozvržení z paměti styl kót nenastaví kreslení
  const once = (room: Partial<DrawingOptions>, o: SmartOptions): Res => {
    const all: Partial<DrawingOptions> = { ...plan, dimensions: "none", ...room };
    const draw = () => makeDrawing(shape, meta, all, extra);
    let d: DrawingResult | undefined;
    const planned = (x: DrawingResult) => {
      d = x;
      const out: { pads?: DrawingOptions["dimPads"] } = {};
      return { smart: planSmartDims(g, doc, x, o, out), pads: out.pads };
    };
    try {
      if (trials) return { ...trials.planned(JSON.stringify(all), draw, JSON.stringify(o), planned), room };
      const x = draw();
      return { d: x, ...planned(x), room };
    } catch (e) {
      if (!d) throw e;
      // chyba plánovače nesmí shodit výkres – list bez kót a hlášení ve stavu výkresu
      return { d, smart: { gen: smartGenKey(doc, d.views, so), annotations: [], report: { kind: "prismatic", perView: {}, skipped: [tr("Chytré kóty se nepodařilo vytvořit: {0}", e instanceof Error ? e.message : String(e))], expected: 0, noRoom: 0 } } };
    }
  };
  // polohy děr (B12): nevešly se kóty od hran → souřadnicové kóty; nevešly se ani ty → tabulka děr (list s tabulkou)
  const auto = (so.holes ?? "auto") === "auto";
  const run = (room: Partial<DrawingOptions>, so0: SmartOptions = so): Res => {
    const so = so0;
    let x = once(room, so);
    if (auto) {
      const failed = new Set(x.smart.report.ordFailed ?? []);
      if (x.smart.report.posSkipped?.length) {
        const y = once(room, { ...so, forceOrd: x.smart.report.posSkipped });
        for (const k of y.smart.report.ordFailed ?? []) failed.add(k);
        if (!y.smart.report.ordFailed?.length) x = y;
      }
      if (failed.size) x = once(room, { ...so, forceTable: [...failed, ...(so.forceTable ?? [])] });
    }
    // tabulka děr na listu (polohy v ní) – jedna, v kterémkoli pohledu (i levém / pravém / zadním): zapne se, když ji list
    // nemá nebo ji má pro jiný pohled; víc pohledů v režimu tabulky → tabulka pro ten s nejvíc dírami, ostatní souřadnicově
    const tables = Object.entries(x.smart.report.holeMode ?? {}).filter(([, m]) => m === "table").map(([k]) => k);
    if (tables.length && !(tables.length === 1 && tables[0] === sheetTable)) {
      const n = x.smart.report.holeN ?? {};
      const tv = sheetTable && tables.includes(sheetTable) ? sheetTable : [...tables].sort((a, b) => (n[b] ?? 0) - (n[a] ?? 0))[0];
      x = once({ ...room, holeTable: true, holeTableView: tv as ViewKey }, { ...so, forceTable: [tv], tableOnly: tv });
    }
    // vlna 25 kolo 11 (drw, A18): celková kóta vypadla – znovu s popisy mimo prodloužení hran pohledů (w25drw/overall-corridor.ts)
    if (x.smart.report.ovSkipped?.length && !so.corridors) {
      const y = run(room, { ...so, corridors: true });
      if (y.smart.report.noRoom < x.smart.report.noRoom) x = y;
    }
    // MO28-114: rotační díl bez celkové délky – znovu s celkovou délkou jako první
    const noLen = (r: Res) => !!r.smart.report.dropped?.includes("len:all");
    if (noLen(x) && !so.overallFirst) {
      const y = run(room, { ...so, overallFirst: true });
      if (!noLen(y)) x = y;
    }
    return x;
  };
  // vlna 24, kolo 6 (vd1 – REG4-2-5): text Chytré kóty přes rám listu (deska 140 × 70 v automatickém měřítku 2:1 na A3 –
  // řada kót „30“ vyjela za rám) = kóta, která se nevešla; jako `noRoom` → další pokus s větším místem / menším měřítkem
  const outMemo = new Map<Res, number>();
  const frameOut = (x: Res): number => {
    let n = outMemo.get(x);
    if (n === undefined) {
      n = x.smart.annotations.length && x.d.frameRect ? (sheetOverlaps(withAnnotations(x.d, x.smart.annotations)).byKind["text-frame"] ?? 0) : 0;
      outMemo.set(x, n);
    }
    return n;
  };
  // lepší výsledek: bez varování, méně nevešlých kót (i textů přes rám), menší formát, větší měřítko; při shodě dřívější pokus
  const rank = (x: Res) => [x.d.warnings.length, x.smart.report.noRoom + frameOut(x), x.d.sheet.w * x.d.sheet.h, -x.d.scaleValue];
  let best: Res | null = null;
  const consider = (x: Res): Res => {
    const a = rank(x);
    const b = best ? rank(best) : null;
    const i = b ? a.findIndex((v, k) => Math.abs(v - b[k]) > 1e-9) : -1;
    if (!b || (i >= 0 && a[i] < b[i])) best = x;
    return x;
  };
  const done = () => {
    const b = best!;
    if (late || added) {
      const all: Partial<DrawingOptions> = { ...opts, dimensions: "none", ...b.room };
      const draw = () => makeDrawing(shape, meta, all, extra);
      b.d = trials ? trials.sheet(JSON.stringify(all), draw) : draw();
    }
    // pojistka: pohled v režimu tabulky, jehož díry tabulka na listu nemá → polohy by chyběly beze stopy
    for (const [k, m] of Object.entries(b.smart.report.holeMode ?? {})) if (m === "table" && !b.d.holes?.some((h) => h.view === k)) b.smart.report.skipped.push(tr("polohy děr ({0}): tabulka děr na listu je nemá – kótovat díry souřadnicově", tr(VIEW_NAME[k] ?? k)));
    // Q26-02 (w26koty/auto-clear.ts): kóty, které kontrola listu vzápětí odmítne jako překryv (text přes vlastní vynášecí
    // čáru, přes obrys, jiný text, rám), se přesunou – měřené body a hodnoty zůstávají
    if (b.smart.annotations.length) {
      try {
        const cl = clearAutoOverlaps(b.d, b.smart.annotations, opts);
        if (cl.moved.length) b.smart = { ...b.smart, annotations: cl.anns };
      } catch (bug0) {
        noteBug(bug0, "drawing-dims.done");
        // rozmístění bez přesunu – překryv ohlásí kontrola listu
      }
    }
    return { ...b.d, smart: b.smart };
  };
  if (opts.dimRoom != null) {
    consider(run({ dimRoom: opts.dimRoom, dimRoomMin: 0 }));
    return done();
  }
  for (const room of [10, 24]) {
    const x = consider(run({ dimRoom: room, dimRoomMin: 0 }));
    if (x.smart.report.noRoom || frameOut(x)) continue;
    // kóty se vešly, ale měřítko zmenšil pás razítka (nástrojářská šablona 180×64): ještě s místem jen tam, kde kóty jsou –
    // pohledy se pak často vejdou nad / vedle razítka v původním měřítku (vlna 22, bod 19, kolo 6: dřív 1:2 místo 1:1)
    if (x.d.tbLimited && x.pads) consider(run({ dimRoom: 0, dimRoomMin: -6, dimPads: x.pads }));
    return done();
  }
  const wide = consider(run({ dimRoom: 24, dimRoomMin: undefined }));
  // místo jen tam, kde kóty v předchozím pokusu skutečně jsou (okraj bez kót se smí zmenšit) – často se vejdou na menší formát
  if (wide.pads) consider(run({ dimRoom: 0, dimRoomMin: -6, dimPads: wide.pads }));
  return done();
}

// ---------------------------------------------------------------- rotační díl

type Seg1 = { t0: number; t1: number; r: number; cyl?: GCyl; cone?: GCone };

function turnedDims(c: Ctx, ax: GAxis, Rmax: number) {
  const g = c.g;
  const tol = 1e-4 * c.size + 1e-4;
  const co = (x: GAxis) => sameAxis(ax, x, tol);
  // obrys: vnější válce a kužely souosé s osou
  // VER6-PATNI-KRUZNICE (vlna 24, kolo 10): patní válec ozubení (kolo, řetězka, řemenice) se nekótuje – profil zubů včetně
  // patní kružnice určuje tabulka ozubení / norma; kótuje se hlavová Ø dₐ (a Ø náboje). Totéž pásmo zubů vynechává kontrola
  // kót R8 (dim-brep: featureNames().teeth) – jedna mez pro Chytré kóty, dokótovat i kontrolu
  const roots = featureNames(c.doc).teeth.map((t) => t.root);
  const cyls = g.cyls.filter((x) => x.ext && co(x) && !roots.some((r) => Math.abs(x.r - r) < 0.02));
  const cones = g.cones.filter((x) => x.ext && co(x));
  const segs: Seg1[] = [];
  for (const x of cyls) {
    const hit = segs.find((s) => s.cyl && Math.abs(s.r - x.r) < 1e-3 && s.t0 <= x.t1 + 1e-3 && x.t0 <= s.t1 + 1e-3);
    if (hit) {
      hit.t0 = Math.min(hit.t0, x.t0);
      hit.t1 = Math.max(hit.t1, x.t1);
    } else segs.push({ t0: x.t0, t1: x.t1, r: x.r, cyl: x });
  }
  for (const x of cones) segs.push({ t0: x.t0, t1: x.t1, r: Math.max(x.r0, x.r1), cone: x });
  const allT = [...cyls.flatMap((x) => [x.t0, x.t1]), ...cones.flatMap((x) => [x.t0, x.t1]), ...g.planes.filter((p) => Math.abs(Math.abs(dot(p.n, ax.dir)) - 1) < 1e-4).map((p) => onAxis(ax, p.c).t)];
  const tMin = Math.min(...allT);
  const tMax = Math.max(...allT);
  const radiusAt = (t: number) => Math.max(0, ...segs.filter((s) => s.t0 - 1e-3 <= t && t <= s.t1 + 1e-3).map((s) => (s.cone ? coneR(s.cone, t) : s.r)));
  c.turn = { ax, tMin, tMax, rMin: radiusAt(tMin), rMax: radiusAt(tMax) };
  const sv = viewSide(c, ax.dir)[0];
  if (!sv) {
    c.skipped.push(tr("rotační díl: chybí pohled, ve kterém je osa v rovině průmětu (zapněte přední nebo boční pohled)"));
    return;
  }
  const A = (t: number) => add(ax.p, mul(ax.dir, t));
  const X0 = P(sv, A(0));
  const X1 = P(sv, A(1));
  const horiz = Math.abs(X1[0] - X0[0]) > 0.5;
  const sgn = horiz ? Math.sign(X1[0] - X0[0]) : Math.sign(X1[1] - X0[1]);
  /** bod (poloha t podél osy, radiálně s; s > 0 = dolů / vpravo v pohledu) */
  const Q = (t: number, s: number): Vec2 => {
    const b = P(sv, A(t));
    return horiz ? [b[0], b[1] + s] : [b[0] + s, b[1]];
  };
  const w = (t: number) => sgn * t; // poloha podél osy ve směru rostoucích souřadnic pohledu
  const loSide: Side = horiz ? "left" : "top";
  const hiSide: Side = horiz ? "right" : "bottom";
  const diaDir: "h" | "v" = horiz ? "v" : "h";
  const lenDir: "h" | "v" = horiz ? "h" : "v";
  const lenSides: Side[] = horiz ? ["bottom", "top"] : ["right", "left"];

  // závity (vnější) na této ose
  // poloha a osa i odkazem / libovolným směrem (placements.ts – vyřešené stavbou)
  // prvek Závit i Tažení po šroubovici s katalogovým označením (thread=M18×1,5) – jeden pohled na závit (thread-spec.ts, 22d)
  const thrPl = (f: ThreadView) => placementOf(f) ?? { position: f.position, dir: AXV[f.axis ?? "Z"] ?? [0, 0, 1] };
  const threads = threadsOfFeatures(c.doc.features).filter((f) => !f.internal && Math.abs(Math.abs(dot(thrPl(f).dir, ax.dir)) - 1) < 1e-6 && onAxis(ax, thrPl(f).position).rad < 1e-3);

  // vlna 26 (V26-07): hlavní pohled v řezu osou – průměry děr v řezu (ne na kružnici v čelním pohledu) a blíž obrysu než vnější Ø
  const mainSec = c.views.some((v) => v.sec && Math.abs(dot(v.cam.d, ax.dir)) < 1e-3);
  const plainBores = new Set(c.doc.features.filter((f): f is HoleF => f.type === "hole" && !f.suppressed && sectionBore(c, f, ax)).map((f) => fmtDim(holeR(f))));
  if (mainSec) boreDims();

  // --- průměry: válce seřazené podél osy, přístupné z konce (všechno za nimi je menší) → naskládat na tu stranu
  const cylSegs = segs.filter((s) => s.cyl).sort((a, b) => a.t0 - b.t0);
  const stacks: Record<"lo" | "hi", { s: Seg1; i: number }[]> = { lo: [], hi: [] };
  const interior: { s: Seg1; i: number }[] = [];
  cylSegs.forEach((s, i) => {
    const below = segs.filter((o) => o !== s && o.t1 <= s.t0 + 1e-3);
    const above = segs.filter((o) => o !== s && o.t0 >= s.t1 - 1e-3);
    const clearLo = (sgn > 0 ? below : above).every((o) => o.r <= s.r + 1e-3);
    const clearHi = (sgn > 0 ? above : below).every((o) => o.r <= s.r + 1e-3);
    if (clearLo && clearHi) {
      // obě strany volné: blíž ke konci, při shodě ta s menším počtem
      const dLo = Math.min(Math.abs(w(s.t0) - Math.min(w(tMin), w(tMax))), Math.abs(w(s.t1) - Math.min(w(tMin), w(tMax))));
      const dHi = Math.min(Math.abs(Math.max(w(tMin), w(tMax)) - w(s.t0)), Math.abs(Math.max(w(tMin), w(tMax)) - w(s.t1)));
      (dLo < dHi - 1e-6 || (Math.abs(dLo - dHi) <= 1e-6 && stacks.lo.length <= stacks.hi.length) ? stacks.lo : stacks.hi).push({ s, i });
    } else if (clearLo) stacks.lo.push({ s, i });
    else if (clearHi) stacks.hi.push({ s, i });
    else interior.push({ s, i });
  });
  const diaLabel = (s: Seg1): { prefix: string; suffix?: string; what: string; thread?: ThreadView } => {
    const th = threads.find((f) => {
      const t = threadByName(f.designation);
      return t && Math.abs(t.d / 2 - s.r) < 0.02;
    });
    if (th) {
      const name = threadByName(th.designation)?.name ?? th.designation;
      const m = /^M(\d+(?:[.,]\d+)?)(.*)$/.exec(name);
      // R11 (vlna 24): toleranční třída za označením („M20×1,5-6g“) – součást vygenerované přípony (splitSuffix ji bere jako část Chytrých kót)
      const suffix = `${m?.[2] ?? ""}-${th.cls}`;
      return { prefix: "M", suffix, what: name, thread: th };
    }
    return { prefix: "Ø", what: `Ø${fmtDim(2 * s.r)}` };
  };
  // klíč kóty podle významu (průměr, u závitu označení; stejný průměr vícekrát = pořadí podél osy), ne podle pořadí v seznamu:
  // úpravy kót (tolerance) a smazané kóty se po změně modelu vážou ke kótě téhož významu
  const diaKey = new Map<Seg1, string>();
  // vlna 28 (AG28-02): úseky téhož Ø s různým uložením z modelu mají každý svou kótu
  const fitOf = (s: Seg1) => (s.cyl ? faceFit(c.doc, s.cyl) : undefined);
  const firstOf = (s: Seg1) => cylSegs.find((o) => Math.abs(o.r - s.r) < 1e-3)!;
  for (const s of cylSegs) {
    const lab = diaLabel(s);
    const base = `dia:${lab.thread ? lab.what : r3(2 * s.r)}`;
    let k = base;
    for (let n = 2; [...diaKey.values()].includes(k); n++) k = `${base}#${n}`;
    diaKey.set(s, !lab.thread && fitOf(s) !== fitOf(firstOf(s)) ? `${k}${OWN_FIT}` : k);
  }
  // vlna 26 (B9): shodné průměry (oba konce hřídele) jednou kótou „2× Ø30“ na prvním z nich
  const twins = new Map<Seg1, number>();
  if (c.faces)
    for (const list of [stacks.lo, stacks.hi])
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i].s;
        const first = [...stacks.lo, ...stacks.hi].find((o) => o.s !== s && Math.abs(o.s.r - s.r) < 1e-3 && !diaLabel(o.s).thread && fitOf(o.s) === fitOf(s))?.s;
        if (!first || diaLabel(s).thread || twins.has(s)) continue;
        twins.set(first, (twins.get(first) ?? 1) + (twins.get(s) ?? 1));
        twins.delete(s);
        list.splice(i, 1);
      }
  // MO28-14: stejný průměr i mezi většími osazeními (na druhé straně příruby) patří ke kótě „2× Ø“ – odkaz by šel přes šrafy
  if (c.faces)
    for (let i = interior.length - 1; i >= 0; i--) {
      const s = interior[i].s;
      const first = [...stacks.lo, ...stacks.hi].find((o) => Math.abs(o.s.r - s.r) < 1e-3 && fitOf(o.s) === fitOf(s))?.s;
      if (!first || diaLabel(first).thread || diaLabel(s).thread || s.t1 - s.t0 <= Math.min(8, 0.5 * s.r)) continue;
      twins.set(first, (twins.get(first) ?? 1) + 1);
      interior.splice(i, 1);
    }
  const overflow: { s: Seg1; what: string; thread: boolean; req: Omit<LinReq, "view"> }[] = [];
  for (const key of ["lo", "hi"] as const) {
    const list = stacks[key].sort((a, b) => a.s.r - b.s.r);
    const side = key === "lo" ? loSide : hiSide;
    const other = key === "lo" ? hiSide : loSide;
    let row = 0;
    for (const { s } of list) {
      // konec válce, ze kterého vede vynášecí čára na tuto stranu
      const tEnd = (key === "lo") === sgn > 0 ? s.t0 : s.t1;
      const tEnd2 = tEnd === s.t0 ? s.t1 : s.t0;
      const lab = diaLabel(s);
      const req = { key: diaKey.get(s)!, dir: diaDir, a: Q(tEnd, -s.r), b: Q(tEnd, s.r), sides: [side], prefix: `${twins.has(s) ? `${twins.get(s)}× ` : ""}${lab.prefix}`, ...(lab.suffix ? { suffix: lab.suffix } : {}), minRow: row };
      const res = lin(c, sv, req, lab.what, undefined, true);
      if (res && res !== "dup") row = res.row + 1;
      // na svou stranu se nevešlo: zkusí se druhá strana, až když jsou na ní její vlastní průměry (vně nich)
      if (!res) overflow.push({ s, what: lab.what, thread: !!lab.thread, req: { ...req, a: Q(tEnd2, -s.r), b: Q(tEnd2, s.r), sides: [other], minRow: 0 } });
    }
  }
  for (const { s, what, thread, req } of overflow.sort((a, b) => a.s.r - b.s.r)) {
    if (lin(c, sv, req, what, undefined, true)) continue;
    // ani tam: průměr na kružnici v čelním pohledu (popis s odkazem), jinak hlášení
    const fv = viewAlong(c, ax.dir).find((v) => visibleArc(v, P(v, ax.p), s.r));
    const lines = [thread ? what : `Ø${fmtDim(2 * s.r)}`];
    if (!fv || !call(c, { key: req.key, view: fv.key, tip: P(fv, ax.p), lines, ring: { c: P(fv, ax.p), r: s.r } }, lines[0], true)) {
      skipSoft(c, tr("{0}: nevešlo se čistě na list ({1})", what, tr(VIEW_NAME[sv.key] ?? sv.key)));
      c.noRoom++;
      c.dropped.push(req.key);
    }
  }
  // zápichy a průměry mezi většími osazeními: popis s odkazem na dno
  /** zápich: úzký válec mezi většími průměry – šířka a průměr jednou kótou „1,3 × Ø23,8“ */
  const grooves = c.faces ? interior.map((x) => x.s).filter((s) => !diaLabel(s).thread && s.t1 - s.t0 <= Math.min(8, 0.5 * s.r) && radiusAt(s.t0 - 0.01) > s.r && radiusAt(s.t1 + 0.01) > s.r) : [];
  for (const { s } of interior) {
    const lab = diaLabel(s);
    if (grooves.includes(s)) continue;
    const tm = seenMid(sv, (t) => Q(t, -s.r), s.t0, s.t1);
    // V26-07: zápich podle DIN 509 / DIN 76 poznaný z geometrie nese v popisu označení normy; rádius a výběh určuje norma
    const norm = c.undercuts?.find((u) => u.cyl === s.cyl?.face)?.name ?? null;
    call(c, { key: diaKey.get(s)!, view: sv.key, tip: Q(tm, -s.r), lines: [lab.what, ...(norm ? [norm] : [])], prefer: horiz ? [0, -1] : [1, 0] }, lab.what);
    c.seen.add(linMeaning(sv.cam, diaDir, Q(tm, -s.r), Q(tm, s.r), lab.prefix));
  }

  // --- délky: polohy osazení (rovinné plochy kolmé na osu, s vnějším obrysem) a konce dílu
  const internalR = g.cyls.filter((x) => !x.ext && co(x)).map((x) => x.r);
  const shoulders = g.planes
    .filter((p) => Math.abs(Math.abs(dot(p.n, ax.dir)) - 1) < 1e-4 && onAxis(ax, p.c).rad < Math.max(tol, 1e-3 * Rmax))
    .filter((p) => {
      const radii = p.circles.filter((q) => onAxis(ax, q.c).rad < Math.max(tol, 1e-3 * Rmax)).map((q) => q.r);
      const rout = Math.max(0, ...radii);
      return !(rout > 0 && internalR.some((ri) => Math.abs(ri - rout) < 1e-3)) || rout <= 0;
    })
    .map((p) => onAxis(ax, p.c).t);
  const ts = uniq([tMin, tMax, ...shoulders].filter((t) => t >= tMin - 1e-6 && t <= tMax + 1e-6)).sort((a, b) => w(a) - w(b));
  const lenReq = (t0: number, t1: number, key: string, extra: Partial<LinReq> = {}, at?: number) => {
    const r0 = at ?? radiusAt(t0);
    const r1 = at ?? radiusAt(t1);
    const bot = { a: Q(t0, r0), b: Q(t1, r1) };
    const top = { a: Q(t0, -r0), b: Q(t1, -r1) };
    const alt: Partial<Record<Side, { a: Vec2; b: Vec2 }>> = horiz ? { bottom: bot, top } : { right: bot, left: top };
    return { req: { key, dir: lenDir, ...alt[lenSides[0]]!, sides: lenSides, ...extra } as Omit<LinReq, "view">, alt };
  };
  let lenRows = 0;
  let lenSide: Side | null = null;
  const placeLen = (t0: number, t1: number, key: string, what: string, extra: Partial<LinReq> = {}, at?: number) => {
    const { req, alt } = lenReq(t0, t1, key, extra, at);
    const sides = lenSide ? [lenSide, ...lenSides.filter((s) => s !== lenSide)] : lenSides;
    const res = lin(c, sv, { ...req, ...alt[sides[0]]!, sides, minRow: extra.minRow ?? 0 }, what, alt);
    if (res && res !== "dup") {
      lenSide ??= res.side;
      if (res.side === lenSide) lenRows = Math.max(lenRows, res.row + 1);
    }
    return res;
  };
  const L = Math.abs(tMax - tMin);
  // MO28-114: celková délka nesmí na listu chybět – nevešla-li se jako poslední, dostane vnější řadu dřív než dílčí délky
  if (c.overallFirst && !c.functional.length && c.style !== "baseline" && ts.length > 2) {
    const { req, alt } = lenReq(ts[0], ts[ts.length - 1], "len:all");
    for (const minRow of [3, 2, 1, 0]) if (lin(c, sv, { ...req, minRow }, fmtDim(L), alt, true)) break;
  }
  let refAll = false;
  if (ts.length > 2) {
    if (c.style === "baseline") {
      ts.slice(1).forEach((t, i) => placeLen(ts[0], t, `len:b:${spanKey(ts[0], t)}`, fmtDim(Math.abs(t - ts[0])), { minRow: i }));
    } else if (c.faces && (ts.length > 4 || grooves.length)) faceLens(ts);
    else {
      // řetěz bez uzavření: nejdelší článek, který není funkční, jako pomocná kóta v závorce (funkční rozměry nikdy –
      // B8; jsou-li funkční všechny články, je pomocná celková délka)
      const links = ts.slice(1).map((t, i) => ({ t0: ts[i], t1: t, i, l: Math.abs(t - ts[i]) }));
      const pick = chooseReference(links.map((k) => k.l), L, c.functional);
      refAll = pick.ref === "overall";
      const refLink = typeof pick.ref === "number" ? links[pick.ref] : null;
      if (pick.note) c.skipped.push(pick.note);
      for (const k of links) placeLen(k.t0, k.t1, `len:c:${spanKey(k.t0, k.t1)}`, fmtDim(k.l), k === refLink ? { prefix: "(", suffix: ")" } : {});
      if (refLink) c.seen.add(`ref:${r3(refLink.t0)}:${r3(refLink.t1)}`);
    }
  }
  if (c.style !== "baseline" || ts.length <= 2) placeLen(ts[0], ts[ts.length - 1], "len:all", fmtDim(L), { minRow: lenRows, ...(refAll ? { prefix: "(", suffix: ")" } : {}) });

  /**
   * Vlna 26 (B8): délky od čel k největšímu osazení (tolerance se nesčítají) – vlevo od osazení od levého čela, vpravo od
   * pravého; šířka osazení je pomocná „(15)“. Osazení na kraji (hlava): její výška a ostatní od její dosedací plochy.
   * Zápich má šířku × Ø a polohu hrany blíž k osazení.
   */
  function faceLens(all: number[]) {
    const mid = (i: number) => radiusAt((all[i] + all[i + 1]) / 2);
    const n = all.length - 1;
    let k = 0;
    for (let i = 1; i < n; i++) if (mid(i) > mid(k) + 1e-3) k = i;
    const isG = (i: number) => grooves.find((s) => Math.abs(Math.min(all[i], all[i + 1]) - s.t0) < 1e-3 && Math.abs(Math.max(all[i], all[i + 1]) - s.t1) < 1e-3);
    for (let i = 0; i < n; i++) {
      const s = isG(i);
      if (s) placeLen(all[i], all[i + 1], `len:c:${spanKey(all[i], all[i + 1])}`, fmtDim(s.t1 - s.t0), { suffix: ` × Ø${fmtDim(2 * s.r)}` }, s.r);
    }
    const put = (a: number, b: number, row: number, extra: Partial<LinReq> = {}) => placeLen(a, b, `len:f:${spanKey(a, b)}`, fmtDim(Math.abs(b - a)), { minRow: row, ...extra });
    // polohy: hrana zápichu blíž k osazení, druhou dává šířka
    const left = all.filter((_, i) => i > 0 && i <= k && !isG(i));
    const right = all.filter((_, i) => i > k && i < n && !isG(i - 1)).reverse();
    if (k === 0 || k === n - 1) {
      // hlava na kraji: od její dosedací plochy
      const seat = k === 0 ? all[1] : all[n - 1];
      put(all[k], all[k + 1], 0);
      const rest = k === 0 ? right.filter((t) => t !== seat).reverse() : left.filter((t) => t !== seat).reverse();
      rest.forEach((t, i) => put(seat, t, i + (k ? 1 : 0)));
      return;
    }
    left.forEach((t, i) => put(all[0], t, i));
    right.forEach((t, i) => put(all[n], t, i));
    put(all[k], all[k + 1], 0, { prefix: "(", suffix: ")" });
    c.seen.add(`ref:${r3(all[k])}:${r3(all[k + 1])}`);
  }

  // délka závitu (pokud není totožná s článkem)
  for (const th of threads) {
    const st = onAxis(ax, thrPl(th).position).t;
    const dirSign = Math.sign(dot(thrPl(th).dir, ax.dir)) || 1;
    const t0 = st;
    const t1 = st + dirSign * th.length;
    const same = ts.some((a, i) => ts.some((b, j) => j > i && Math.abs(Math.min(a, b) - Math.min(t0, t1)) < 1e-3 && Math.abs(Math.max(a, b) - Math.max(t0, t1)) < 1e-3));
    if (same) continue;
    const opp = lenSides.filter((s) => s !== lenSide);
    const { req, alt } = lenReq(Math.min(t0, t1), Math.max(t0, t1), `thr:${th.id}`);
    lin(c, sv, { ...req, ...alt[opp[0]]!, sides: [...opp, ...(lenSide ? [lenSide] : [])] }, tr("délka závitu {0}", th.designation), alt);
  }

  // --- sražení (krátké kužely) a jiné kužely
  const chams = new Map<string, { n: number; cone: GCone }>();
  let tapers = 0;
  const taperRadii: number[] = [];
  for (const x of cones) {
    const dl = Math.abs(x.t1 - x.t0);
    const dr = Math.abs(x.r1 - x.r0);
    const ang = (Math.atan2(dr, dl) * 180) / Math.PI;
    // sražení = krátký kužel s normalizovaným úhlem (15° … 60°); ostatní kužely jsou funkční tvar
    const std = [15, 20, 30, 45, 60].some((a) => Math.abs(ang - a) < 0.6);
    if (!std || Math.max(dl, dr) > Math.min(6, (Math.abs(ang - 45) < 0.1 ? 0.25 : 0.15) * Math.max(x.r0, x.r1)) + 1e-6 || dl < 1e-6) {
      tapers++;
      taperRadii.push(...[x.r0, x.r1].filter((r) => r > 0.01));
      continue;
    }
    const label = `${fmtDim(dl)}×${fmtDim(Math.round(ang * 10) / 10)}°`;
    const e = chams.get(label);
    if (e) e.n++;
    else chams.set(label, { n: 1, cone: x });
  }
  for (const [label, { n, cone }] of chams) {
    const tm = (cone.t0 + cone.t1) / 2;
    const rm = (cone.r0 + cone.r1) / 2;
    const toEnd = Math.abs(cone.t0 - tMin) + Math.abs(cone.t1 - tMin) < Math.abs(cone.t0 - tMax) + Math.abs(cone.t1 - tMax) ? -1 : 1;
    const lines = [`${n > 1 ? `${n}× ` : ""}${label}`];
    const prefer: Vec2 = horiz ? [toEnd * sgn, -1] : [1, toEnd * sgn];
    call(c, { key: `cham:${label}`, view: sv.key, tip: Q(tm, -rm), lines, prefer }, lines[0]);
  }
  if (tapers) {
    const text = tr("kuželové plochy ({0}): úhel a průměry kuželů kótujte ručně", tapers);
    c.skipped.push(text);
    (c.angSkipped ??= []).push({ kind: "taper", radii: taperRadii, text });
  }

  // --- zaoblení (anuloidy): R s počtem
  const fils = new Map<string, { n: number; t: number; R: number; r: number }>();
  for (const x of g.tori) {
    if (!co(x)) continue;
    const k = fmtDim(x.r);
    const e = fils.get(k);
    if (e) e.n++;
    else fils.set(k, { n: 1, t: x.t, R: x.R, r: x.r });
  }
  for (const [k, f] of fils) {
    const arc = findArc(sv, Q(f.t, -f.R), f.r);
    const lines = [`${f.n > 1 ? `${f.n}× ` : ""}R${k}`];
    if (!arc) {
      c.skipped.push(tr("{0}: oblouk zaoblení v pohledu nenalezen", lines[0]));
      continue;
    }
    call(c, { key: `fil:${k}`, view: sv.key, tip: arc.mid, lines, prefer: arc.out }, lines[0]);
  }

  // --- vnitřní souosé díry (vrtání): popis v čelním pohledu, kde je kružnice vidět
  if (!mainSec) boreDims();
  function boreDims() {
  const bores = g.cyls.filter((x) => !x.ext && co(x)).sort((a, b) => a.r - b.r);
  const done = new Set<string>();
  // Q26-01 (vlna 26): hloubky stupňů vývrtu, které na sebe navazují přes celý díl, uzavřou s celkovou délkou řetězec (R18b
  // „5 + 10 + 5 = 20“) – nejdelší nefunkční z nich je pomocná „(10)“ jako u vnějších osazení
  const steps = bores.filter((b, i) => bores.findIndex((o) => fmtDim(o.r) === fmtDim(b.r)) === i && b.t1 - b.t0 < tMax - tMin - 1e-3).sort((a, b) => a.t0 - b.t0);
  const chained = steps.length > 1 && Math.abs(steps[0].t0 - tMin) < 1e-3 && Math.abs(steps[steps.length - 1].t1 - tMax) < 1e-3 && steps.every((b, i) => !i || Math.abs(b.t0 - steps[i - 1].t1) < 1e-3);
  const refStep = chained ? chooseReference(steps.map((b) => b.t1 - b.t0), tMax - tMin, c.functional).ref : null;
  const auxStep = typeof refStep === "number" ? steps[refStep] : null;
  for (const b of bores) {
    const k = fmtDim(b.r);
    if (done.has(k)) continue;
    done.add(k);
    // díru z prvku Díra popíše modul děr (hladkou souosou díru dílu v řezu kótuje řez – V26-07)
    if (!(mainSec && plainBores.has(k)) && c.doc.features.some((f) => f.type === "hole" && !f.suppressed && Math.abs(holeR(f) - b.r) < 1e-3 && featureInstances(c.doc, f).some((p) => onAxis(ax, p).rad < 1e-3))) continue;
    // sražené ústí: válec díry končí o sražení dřív, díra přesto jde skrz („Ø60 ↧20“ u kroužku 22 by se četlo jako slepá)
    const mouth = (t: number, end: number) =>
      Math.abs(t - end) < 1e-3 || g.cones.some((x) => co(x) && !x.ext && Math.abs(x.t1 - x.t0) <= b.r / 2 && [[x.t0, x.r0, x.t1, x.r1], [x.t1, x.r1, x.t0, x.r0]].some(([p, rp, q, rq]) => Math.abs(p - t) < 1e-3 && Math.abs(q - end) < 1e-3 && Math.abs(rp - b.r) < 1e-3 && rq > rp));
    const through = mouth(b.t0, tMin) && mouth(b.t1, tMax);
    const depth = Math.abs(b.t1 - b.t0);
    const lines = [`Ø${fmtDim(2 * b.r)}${through ? ` ${tr("skrz")}` : ` ↧${fmtDim(depth)}`}`];
    const fv = mainSec ? null : viewAlong(c, ax.dir).find((v) => visibleArc(v, P(v, ax.p), b.r));
    if (fv) {
      call(c, { key: `bore:${k}`, view: fv.key, tip: P(fv, ax.p), lines, ring: { c: P(fv, ax.p), r: b.r } }, lines[0]);
      continue;
    }
    // řez osou: vrtání je vidět – průměr jako u vnějších válců (vynášecí čáry přes šrafy)
    const sec = c.views.find((v) => (v.key === "section" || v.sec) && Math.abs(dot(v.cam.d, ax.dir)) < 1e-3);
    if (sec) {
      const S0 = P(sec, A(0));
      const S1 = P(sec, A(1));
      const hz = Math.abs(S1[0] - S0[0]) > 0.5;
      const QS = (t: number, sv2: number): Vec2 => {
        const q = P(sec, A(t));
        return hz ? [q[0], q[1] + sv2] : [q[0] + sv2, q[1]];
      };
      // vynášecí čáry od čela, kde díra ústí, na straně kótovací čáry – ne od vzdáleného konce přes celou délku dílu
      // (v polovičním řezu by taková čára v nevyříznuté polovině vypadala jako hrana díry)
      const open = [b.t0, b.t1].filter((t) => Math.abs(t - tMin) < 1e-3 || Math.abs(t - tMax) < 1e-3);
      const ends = open.length ? open : [Math.abs(b.t1 - tMax) < Math.abs(b.t0 - tMin) ? b.t1 : b.t0];
      const at = (t: number) => P(sec, A(t))[hz ? 0 : 1];
      const hiEnd = ends.reduce((m, t) => (at(t) > at(m) ? t : m));
      const loEnd = ends.reduce((m, t) => (at(t) < at(m) ? t : m));
      const hiS: Side = hz ? "right" : "bottom";
      const loS: Side = hz ? "left" : "top";
      const sides: Side[] = at(hiEnd) >= (at(tMin) + at(tMax)) / 2 ? [hiS, loS] : [loS, hiS];
      const pts: Partial<Record<Side, { a: Vec2; b: Vec2 }>> = { [hiS]: { a: QS(hiEnd, -b.r), b: QS(hiEnd, b.r) }, [loS]: { a: QS(loEnd, -b.r), b: QS(loEnd, b.r) } };
      const res = lin(c, sec, { key: `bore:${k}`, dir: hz ? "v" : "h", ...pts[sides[0]]!, sides, prefix: "Ø" }, `Ø${fmtDim(2 * b.r)}`, pts);
      // hloubka: vynášecí čáry jen od hran, které jsou v řezu vidět (v polovičním řezu není dno díry v nevyříznuté polovině)
      if (res && !through) {
        const sr = [-b.r, b.r].find((q) => onVisibleLine(sec, QS(b.t0, q)) && onVisibleLine(sec, QS(b.t1, q)));
        const dSides: Side[] = (sr ?? -1) < 0 ? (hz ? ["top", "bottom"] : ["left", "right"]) : hz ? ["bottom", "top"] : ["right", "left"];
        if (sr != null) lin(c, sec, { key: `bore:${k}:d`, dir: hz ? "h" : "v", a: QS(b.t0, sr), b: QS(b.t1, sr), sides: dSides, ...(b === auxStep ? { prefix: "(", suffix: ")" } : {}) }, fmtDim(depth));
        else {
          const text = tr("{0}: hloubka vrtání není v řezu vidět – kótujte ji ručně", lines[0]);
          c.skipped.push(text);
          (c.featSkipped ??= []).push(text); // určí-li ji jiné kóty (kontrola hotového tělesa nic nepostrádá), poznámka odpadne
        }
      }
      continue;
    }
    const endViews = missingViewsAlong(c, ax.dir);
    c.skipped.push(endViews.length ? tr("vnitřní {0}: v pohledech jen skrytě – zapněte pohled {1} nebo řez osou (výkres řez …)", lines[0], endViews.join(" / ")) : tr("vnitřní {0}: v pohledech jen skrytě – zapněte řez osou (výkres řez …)", lines[0]));
  }
  }
}

/** interval podél osy jako část klíče kóty (nezávislý na pořadí článků) */
const spanKey = (a: number, b: number) => `${r3(Math.min(a, b))}:${r3(Math.max(a, b))}`;
const coneR = (x: GCone, t: number) => (Math.abs(x.t1 - x.t0) < 1e-9 ? Math.max(x.r0, x.r1) : x.r0 + ((x.r1 - x.r0) * (t - x.t0)) / (x.t1 - x.t0));
const holeR = (f: HoleF) => holeDrillD(f) / 2; // u závitové díry vrták podle volby (tabulkový / jádro D1 / zadaný)
/** hladká díra v ose dílu, jehož hlavní pohled je v řezu (vlna 26) – kótuje se průměrem v řezu, ne popisem na kružnici */
const sectionBore = (c: Ctx, f: HoleF, ax: GAxis): boolean =>
  c.views.some((v) => v.sec && Math.abs(dot(v.cam.d, ax.dir)) < 1e-3) && !(f as { thread?: unknown }).thread && !holeHeadOf(f)?.d && featureInstances(c.doc, f).every((p) => onAxis(ax, p).rad < 1e-3) && Math.abs(Math.abs(dot(holeDir(f), ax.dir)) - 1) < 1e-4;
const uniq = (xs: number[]) => xs.filter((x, i) => xs.findIndex((y) => Math.abs(y - x) < 1e-3) === i);

/** oblouk pohledu poloměru r se středem blízko c (zaoblení) → jeho střední bod a směr ven */
function findArc(v: PV, c: Vec2, rad: number): { mid: Vec2; out: Vec2 } | null {
  let best: Extract<ViewEnt, { t: "arc" }> | null = null;
  let bd = Infinity;
  for (const e of v.ents ?? []) {
    if (e.t !== "arc" || e.hidden || Math.abs(e.r - rad) > 0.02 + 0.01 * rad) continue;
    const dd = Math.hypot(e.c[0] - c[0], e.c[1] - c[1]);
    if (dd < bd) {
      bd = dd;
      best = e;
    }
  }
  if (!best || bd > Math.max(0.05, 0.05 * rad) + 0.02) return null;
  const a = best.a0 + best.da / 2;
  const out: Vec2 = [Math.cos(a), Math.sin(a)];
  return { mid: [best.c[0] + best.r * out[0], best.c[1] + best.r * out[1]], out };
}

// ---------------------------------------------------------------- díry (popisy + polohy)

/** Normála plechu rozvinutého až za dírou `f` (null = díl se po ní nerozvíjí). */
function unfoldNormal(doc: CadDoc, f: HoleF): Vec3 | null {
  const i = doc.features.indexOf(f);
  const on = (x: Feature, ext: string) => x.type === "ext" && x.ext === ext && !x.suppressed;
  if (i < 0 || !doc.features.slice(i + 1).some((x) => on(x, "sheet.unfold"))) return null;
  const base = doc.features.find((x) => on(x, "sheet.base"));
  const sk = base?.type === "ext" ? doc.features.find((x) => x.id === base.data.sketchId) : undefined;
  return sk?.type === "sketch" ? planeNormal(sk.plane) : null;
}
type HoleInst = { line: GAxis; head: number; f?: HoleF };
type HoleGroup = { /** řádky popisu pro jednu díru (počet se doplní) */ lines: string[]; f: HoleF; inst: HoleInst[]; dir: Vec3; head: number; /** stejné slepé díry z protějšího čela na týchž osách */ opp?: { f: HoleF; inst: HoleInst[] }[]; /** jedna z více roztečných kružnic stejných děr – popis dostane, i když má stejný text jako jiná („40× Ø11“ na obou přírubách) */ own?: boolean; /** počet děr řady napříč osou dílu (radialRow) – `inst` jsou jen ty ve směru popisu */ row?: number };

/** položky, které mohou ležet na ose (p, dir) – přesnou shodu s tolerancí `tol` ověří volající */
function axisNear<T extends GAxis>(list: readonly T[], tol: number): (p: Vec3, dir: Vec3) => readonly T[] {
  if (tol >= 0.9) return () => list; // rejstřík zaručuje jen okolí 1 mm
  const x = new AxisIndex(list, (a) => a);
  return (p, dir) => x.near(p, dir);
}

function holeDims(c: Ctx, mainAx: GAxis | null, out: GAxis[], positions: boolean) {
  const g = c.g;
  const tol = 1e-4 * c.size + 1e-3;
  // + díry z odebraných válců a vnitřní závity (drawing-prim.ts)
  const prim = primHoles(c.doc, g, c.doc.features.filter((f): f is HoleF => f.type === "hole" && !f.suppressed), tol);
  const holes = mainAx ? prim.holes.filter((f) => !sectionBore(c, f, mainAx)) : prim.holes;
  c.skipped.push(...prim.notes);
  const groups = new Map<string, HoleGroup>();
  const claimed = new Set<GCyl>();
  for (const f of holes) {
    let dir = holeDir(f);
    const rd = holeR(f);
    let cands = g.cyls.filter((x) => !x.ext && Math.abs(x.r - rd) < 1e-3 && Math.abs(Math.abs(dot(x.dir, dir)) - 1) < 1e-4 && !claimed.has(x));
    const exp = featureInstances(c.doc, f);
    const lines: GAxis[] = [];
    // vlna 27 (UK27-02): slepé díry proti sobě na společné ose (M8 z obou čel) – každá skupina si bere válec nejbližší svému
    // bodu a jen úseky do své hloubky; dřív první skupina zabrala i protější a druhá se hlásila „díra v geometrii nenalezena“
    const gap = (x: GCyl, p: Vec3) => {
      const q = onAxis(x, p);
      return q.rad < Math.max(tol, 0.01) ? Math.max(0, Math.min(x.t0, x.t1) - q.t, q.t - Math.max(x.t0, x.t1)) : Infinity;
    };
    const mine = new Set<GCyl>();
    const byAxis = axisNear(cands, tol); // stovky děr se neporovnávají každá s každou (RZ28-08)
    for (const p of exp) {
      const on = byAxis(p, dir).map((x) => ({ x, d: gap(x, p) })).filter((h) => h.d < Infinity).sort((a, b) => a.d - b.d);
      if (!on.length) continue;
      const hit = on[0].x;
      if (!lines.some((l) => sameAxis(l, hit, tol))) lines.push({ dir: hit.dir, p: hit.p });
      for (const h of on) if (!(f.depth > 0) || h.d <= on[0].d + f.depth + 1e-3) mine.add(h.x);
    }
    // rozvinutý plech (prvek Rozvinout až za dírou): díra z příruby leží v rovině plechu jinde a jiným směrem než v zadání
    const flat = lines.length ? null : unfoldNormal(c.doc, f);
    const row = mainAx ? radialRow(g, mainAx, dir, rd, exp, tol) : null;
    for (const x of row ?? []) claimed.add(x);
    if (flat) {
      dir = flat;
      cands = g.cyls.filter((x) => !x.ext && Math.abs(x.r - rd) < 1e-3 && Math.abs(Math.abs(dot(x.dir, flat)) - 1) < 1e-4 && !claimed.has(x));
      for (const x of cands) if (!lines.some((l) => sameAxis(l, x, tol))) lines.push({ dir: x.dir, p: x.p });
    }
    const lineNear = axisNear(lines, tol);
    const onLine = (x: GCyl) => lineNear(x.p, x.dir).some((l) => sameAxis(l, x, tol));
    for (const x of cands) if (flat ? onLine(x) : mine.has(x) || (!(f.depth > 0) && onLine(x))) claimed.add(x);
    if (!lines.length) {
      // AU28-20: díru celou odebral další prvek (výřez, větší díra) – na dílu není, takže na listu nic nechybí
      const at = c.doc.features.findIndex((x) => x.id === f.id);
      if (c.doc.features.slice(at + 1).some((x) => !x.suppressed && (x.type === "hole" || (x as { mode?: string }).mode === "cut" || (x as { op?: string }).op === "cut"))) continue;
      skipSoft(c, tr("{0}: díra v geometrii nenalezena", f.name));
      continue;
    }
    const hd = holeHeadOf(f); // zahloubení (i závitové díry se zahloubením)
    const head = hd && hd.d > 0 ? hd.d / 2 : rd;
    // hloubka ukončení „k ploše / k bodu“ z geometrie (délka válce)
    const cyl = cands.find((x) => sameAxis(x, lines[0], tol));
    const measured = cyl ? Math.abs(cyl.t1 - cyl.t0) + (hd?.kind === "counterbore" ? hd.depth : 0) : undefined;
    const base = holeCallout(f, 1, measured);
    const key = `${base.join("|")}#${dir.map((v) => r3(Math.abs(v))).join()}${row ? `#${f.id}` : ""}`;
    const e = groups.get(key);
    const inst: HoleInst[] = lines.map((l) => ({ line: l, head, f }));
    if (e) {
      const had = axisNear(e.inst.map((y) => y.line), tol);
      const fresh = inst.filter((x) => !had(x.line.p, x.line.dir).some((l) => sameAxis(l, x.line, tol)));
      // vlna 27 (UK27-09): stejné slepé díry z protějšího čela na společných osách nejsou tytéž díry – mají popis v pohledu ze své strany
      if (!fresh.length && f.depth > 0 && drilledFromViewer(f, dir) !== drilledFromViewer(e.f, dir)) {
        // víc skupin z téhož čela (závity na dvou nábojích) = jeden popis s celkovým počtem; druhý se stejným textem by se zahodil
        if (e.opp) e.opp[0].inst.push(...inst);
        else e.opp = [{ f, inst }];
      }
      e.inst.push(...fresh);
    }
    else groups.set(key, { lines: base, f, inst, dir, head, ...(row ? { row: exp.length } : {}) });
    out.push(...lines);
  }
  if (!groups.size) return;
  // stejné díry na několika roztečných kružnicích téže osy (příruba 20× Ø18 a 12× Ø18): každá kružnice má svůj popis s počtem
  // a svůj Ø roztečné kružnice – dohromady by „32× Ø18“ dostalo dvojice souřadnic ke každé díře
  if (mainAx)
    for (const [key, grp] of [...groups]) {
      const rings = ringsAround(grp, mainAx, tol);
      if (!rings) continue;
      const rest = [...groups].slice([...groups.keys()].indexOf(key) + 1);
      groups.delete(key);
      for (const [k] of rest) groups.delete(k);
      rings.forEach((inst, i) => groups.set(`${key}#${i}`, { ...grp, f: inst[0].f ?? grp.f, inst, own: true }));
      for (const [k, x] of rest) groups.set(k, x);
    }
  // polohy děr – po skupinách (stejná rozteč se pozná jen uvnitř skupiny), duplicity hlídá význam kóty
  const center = (v: PV) => (positions ? null : mainAx ? P(v, mainAx.p) : null);
  // rotační díl: osa je datum jen radiálně, podél osy se poloha kótuje od čela (ne od bodu osy v počátku modelu)
  const axialOf = (v: PV): Axial | null => {
    const t = c.turn;
    if (positions || !t) return null;
    const k: 0 | 1 | null = Math.abs(Math.abs(dot(v.cam.x, t.ax.dir)) - 1) < 1e-6 ? 0 : Math.abs(Math.abs(dot(upOf(v.cam), t.ax.dir)) - 1) < 1e-6 ? 1 : null;
    if (k === null) return null;
    const at = (tt: number) => P(v, add(t.ax.p, mul(t.ax.dir, tt)))[k];
    return { axis: k, faces: [{ at: at(t.tMin), r: t.rMin }, { at: at(t.tMax), r: t.rMax }] };
  };
  if (positions) choosePositionMode(c, [...groups.values()]);
  // souřadnicové kóty s více druhy děr v pohledu: značka skupiny (A, B …) u každé díry i v popisu – jinak by z kót nebylo
  // poznat, který popis patří ke které díře (popis má jeden odkaz)
  const ringOf = (grp: HoleGroup, v: PV) => {
    const pts = grp.inst.map((h) => P(v, h.line.p));
    const mid = mainAx && Math.abs(Math.abs(dot(mainAx.dir, grp.dir)) - 1) < 1e-4 ? P(v, mainAx.p) : null;
    const on = pts.length >= 3 ? circleThrough(pts) : null;
    const pattern = c.doc.features.some((p) => p.type === "pattern" && !p.suppressed && p.kind === "circular" && (p.featureIds?.length ? p.featureIds : [p.featureId]).includes(grp.f.id));
    const circ = on && (pattern || evenRing(pts, on.c) || (mid && Math.hypot(mid[0] - on.c[0], mid[1] - on.c[1]) < 1e-3)) ? on : null;
    const angs = circ ? pts.map((q) => Math.atan2(q[1] - circ.c[1], q[0] - circ.c[0])).sort((a, b) => a - b) : [];
    const gaps = angs.map((a, i) => (i ? a - angs[i - 1] : a + 2 * Math.PI - angs[angs.length - 1]));
    return { circ, mid, angs, gaps, equal: !!circ && gaps.every((x) => Math.abs(x - (2 * Math.PI) / pts.length) < 1e-3) };
  };
  const rowKeys = new Set<string>();
  const inView = new Map<string, HoleGroup[]>();
  for (const grp of groups.values()) {
    const v = positions ? groupView(c, grp) : null;
    // „20× Ø18 rovnoměrně“ souřadnicové kóty nemá: místo děr určí popis s roztečnou kružnicí, písmena by jen ležela na ose
    if (v && c.holeMode[v.key] === "ordinate" && !ringOf(grp, v).equal) inView.set(v.key, [...(inView.get(v.key) ?? []), grp]);
  }
  for (const grp of groups.values()) {
    const n = grp.inst.length;
    // řada příčných děr po obvodu: jeden popis s počtem všech, ostatní směry už popis nedostanou
    const label = grp.lines.map((l, i) => (i || (grp.row ?? n) < 2 ? l : `${grp.row ?? n}× ${l}${grp.row ? ` ${tr("rovnoměrně")}` : ""}`));
    const fvs = viewAlong(c, grp.dir).sort(byOrder);
    let fv: PV | null = null;
    let hiddenView: PV | null = null;
    for (const v of fvs) {
      const vis = grp.inst.filter((h) => visibleArc(v, P(v, h.line.p), grp.head) || visibleArc(v, P(v, h.line.p), holeR(grp.f)));
      if (vis.length) {
        fv = v;
        break;
      }
      if (!hiddenView && grp.inst.some((h) => hiddenArc(v, P(v, h.line.p), grp.head) || hiddenArc(v, P(v, h.line.p), holeR(grp.f)))) hiddenView = v;
    }
    let side = "";
    // MO28-31: věnec děr na odvráceném čele, který zakrývá jiná příruba (skrytá kružnice se nekreslí) – pohled ve směru osy na
    // listu je a středy děr v něm mají osové kříže: roztečná kružnice a jeden popis místo desítek souřadnic jednotlivých děr
    const covered = !fv && !hiddenView && mainAx && n >= 3 ? fvs.find((v) => ringOf(grp, v).equal) : undefined;
    hiddenView ??= covered ?? null;
    if (!fv && hiddenView) {
      // díra z protější strany (zespodu) a pohled z té strany na listu není: popis a polohy na skrytých kružnicích
      // s poznámkou strany („ze spodní strany“) – místo vynechání (závity zespodu desky bez pohledu spodní)
      fv = hiddenView;
      // vlna 25 kolo 8 (a21e): díra vrtaná od pozorovatele (čelo se zubením – vstup bez celé kružnice) není „ze spodní strany“
      if (covered || !drilledFromViewer(grp.f, hiddenView.cam.d)) side = sideNote(missingViewsAlong(c, grp.dir, true)[0]);
    }
    // vlna 26: díra v ose dílu (závit, zahloubení) bez čelního pohledu – popis na stěnu díry v řezu
    // LT28-19: totéž u hranolového dílu (dutý válec s vidlicí, vahadlo) – jen když na listu není pohled podél díry a řez její stěnu ukazuje
    const wallIn = (v: PV): { m: Vec2; up: Vec2 } | null => {
      const l = grp.inst[0].line;
      const cy = g.cyls.find((x) => !x.ext && sameAxis(x, l, tol) && Math.abs(x.r - holeR(grp.f)) < 1e-3);
      const at = (f: number): Vec3 => (cy ? add(cy.p, mul(cy.dir, cy.t0 + (cy.t1 - cy.t0) * f)) : l.p);
      for (const f of mainAx ? [0.5] : [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const m = P(v, at(f));
        const e = P(v, add(at(f), grp.dir));
        const up: Vec2 = Math.abs(e[0] - m[0]) > 0.5 ? [0, -1] : [1, 0];
        if (mainAx || onVisibleLine(v, [m[0] + up[0] * holeR(grp.f), m[1] + up[1] * holeR(grp.f)])) return { m, up };
      }
      return null;
    };
    const alongSeen = !mainAx && c.views.some((v) => Math.abs(dot(v.cam.d, grp.dir)) > 0.999);
    const sv = !fv && !alongSeen && n === 1 ? c.views.filter((v) => v.sec && Math.abs(dot(v.cam.d, grp.dir)) < 1e-3).map((v) => ({ v, w: wallIn(v) })).find((x) => x.w) : undefined;
    if (sv?.w) {
      const { m, up } = sv.w;
      // LT28: druhá řada stejných radiálních děr (M8 zevnitř věnce ve dvou rovinách) má stejný popis, ale jiné díry – vlastní klíč,
      // jinak by se zahodil jako už zapsaný a list by nesl jen polovinu děr
      const k0 = `call:${label[0]}`;
      const more = !!grp.row && rowKeys.has(k0);
      const key = more ? `${k0}#${grp.f.id}` : k0;
      rowKeys.add(k0);
      call(c, { key, view: sv.v.key, tip: [m[0] + up[0] * holeR(grp.f), m[1] + up[1] * holeR(grp.f)], lines: label, prefer: up, ...(more ? { own: true } : {}) }, label[0]);
      continue;
    }
    if (!fv) {
      // pohledy ve směru osy díry, které na listu nejsou; šikmá díra (osa mimo směry pohledů) → pomocný pohled
      const want = missingViewsAlong(c, grp.dir);
      const toViewer = mul(grp.dir, -1).map((x) => fmtDim(Math.round(x * 1000) / 1000)).join(" ");
      const text = want.length ? tr("{0}: chybí pohled ve směru osy díry – zapněte pohled {1}", label[0], want.join(" / ")) : tr("{0}: šikmá díra – osa není ve směru žádného pohledu; kótujte ji v pomocném pohledu kolmém na osu (výkres pohled pomocný směr {1}) ručně", label[0], toViewer);
      c.skipped.push(text);
      if (!want.length) (c.angSkipped ??= []).push({ kind: "hole", dir: grp.dir, text });
      else (c.featSkipped ??= []).push(text); // okótuje-li ji řez a kontrola nic nepostrádá, poznámka odpadne (LT28-29)
      continue;
    }
    // kruhové pole: středy na kružnici kolem společného středu
    const pts2 = grp.inst.map((h) => P(fv!, h.line.p));
    // kruhové rozmístění: prvek opakuje kruhové pole, nebo díry leží na kružnici kolem osy rotačního dílu
    const { circ, mid: mainCenter, angs, gaps, equal } = ringOf(grp, fv);
    // odkaz na závit ukazuje na velký průměr (ISO 6410-1), ne na kružnici vrtáku
    const major = holeKindOf(grp.f) === "tapped" ? (threadByName(grp.f.thread)?.d ?? 0) / 2 : 0;
    const rings = grp.inst.map((h) => ({ c: P(fv!, h.line.p), r: Math.max(grp.head, major) }));
    const callLines = [...label];
    // vlna 26 (B6): sražení ústí patří k popisu díry; hrany obrysu mají vlastní popis (edgeFeatureDims)
    const bev = holeBevels(c, grp.inst.map((h) => h.line), tol);
    if (bev) {
      callLines.push(`${bev.per > 1 ? `${bev.per}× ` : ""}${fmtDim(bev.d)}×45°`);
      for (const x of bev.cones) (c.holeCham ??= new Set()).add(x.face);
    }
    if (circ) {
      // rovnoměrně po celém obvodu?
      callLines[0] += ` ${equal ? tr("rovnoměrně") : ""}`.trimEnd();
      const pcdKey = `pcd:${fmtDim(2 * circ.r)}`;
      if (!c.seen.has(pcdKey)) {
        c.seen.add(pcdKey);
        // MT28-14: dopočtený Ø („284,156“) se píše na tolik míst jako ostatní kóty, natočení je pojmenované
        const pcdLines = [`Ø${dimNumber(2 * circ.r, undefined, dimDigits(2 * circ.r))}`];
        if (!equal) {
          const minGap = Math.min(...gaps);
          pcdLines.push(`${fmtDim(Math.round(((minGap * 180) / Math.PI) * 100) / 100)}°`);
        } else {
          // vlna 25 kolo 5 (A15): natočené pole – úhel první díry od osy pohledu místo kót X / Y (w25a21/pcd-angle.ts)
          const a0 = startAngleDeg(angs, n);
          if (a0 !== null) pcdLines.push(tr("první díra {0}° od osy", fmtDim(a0)));
        }
        callQ(c, { key: pcdKey, view: fv.key, tip: circ.c, lines: pcdLines, circle: { c: circ.c, r: circ.r }, ring: { c: circ.c, r: circ.r } }, pcdLines[0]);
      }
      if (!mainCenter || Math.hypot(mainCenter[0] - circ.c[0], mainCenter[1] - circ.c[1]) > 1e-3) positionDims(c, fv, [circ.c], center(fv), axialOf(fv));
    } else positionDims(c, fv, pts2, center(fv), axialOf(fv));
    if (side) callLines.push(side);
    const peers = inView.get(fv.key) ?? [];
    // velká deska: popis nese písmeno, pod kterým jsou díry v tabulce (RZ28-07)
    const row = c.holeMode[fv.key] === "table" && (c.rows?.length ?? 0) > HOLE_SPLIT ? c.rows!.find((h) => h.view === fv!.key && Math.hypot(h.c[0] - rings[0].c[0], h.c[1] - rings[0].c[1]) < 0.02) : undefined;
    const tag = row ? row.tag.replace(/\d+$/, "") : peers.length > 1 && peers.includes(grp) ? kindLetter(peers.indexOf(grp)) : undefined;
    if (tag) callLines[0] += ` (${tag})`;
    // … a plný popis je v tabulce: na desce zůstane jen písmeno a číslo u díry (RZ28-08). Popis s odkazem má dál díra, o které
    // tabulka neříká všechno: tolerance, sražení ústí, roztečná kružnice, vrtání z druhé strany
    const inRows = !!row && !side && !bev && !circ && !grp.opp?.length && rings.every((r) => c.rows!.some((h) => h.text && h.view === fv!.key && Math.hypot(h.c[0] - r.c[0], h.c[1] - r.c[1]) < 0.02));
    if (inRows && !(c.doc.functional ?? []).some((m) => m.feature === grp.f.id && (m.tol || m.kind === "functional"))) continue;
    callQ(c, { key: `hole:${grp.f.id}`, view: fv.key, tip: rings[0].c, lines: callLines, rings, ...(tag && !row ? { tag } : {}), ...(grp.own ? { own: true } : {}) }, callLines[0]);
    for (const o of grp.opp ?? []) {
      const ov = fvs.find((v) => v.key !== fv!.key && o.inst.some((h) => visibleArc(v, P(v, h.line.p), h.head) || visibleArc(v, P(v, h.line.p), holeR(o.f))));
      if (!ov) continue;
      const or = o.inst.map((h) => ({ c: P(ov, h.line.p), r: Math.max(h.head, major) }));
      callQ(c, { key: `hole:${o.f.id}`, view: ov.key, tip: or[0].c, lines: grp.lines.map((l, i) => (i === 0 && or.length > 1 ? `${or.length}× ${l}` : l)), rings: or, opp: true }, callLines[0]);
    }
  }
}

/**
 * MO28: řada stejných děr vrtaných napříč osou rotačního dílu (ústí trysek po obvodu skříně) rovnoměrně po celém obvodu –
 * válce všech děr řady; null = není řada. Každá díra má jiný směr, takže popis dřív počítal jen díry rovnoběžné s pohledem
 * („Ø12 skrz“ a „4× Ø12“ místo „12× Ø12 skrz rovnoměrně“).
 */
function radialRow(g: PartGeom, ax: GAxis, dir: Vec3, r: number, at: readonly Vec3[], tol: number): GCyl[] | null {
  if (at.length < 3 || Math.abs(dot(ax.dir, dir)) > 1e-4) return null;
  const [t0, u] = [onAxis(ax, at[0]), dir];
  const w = cross(ax.dir, u);
  const cyls: GCyl[] = [];
  const angs: number[] = [];
  for (const p of at) {
    const q = onAxis(ax, p);
    if (Math.abs(q.t - t0.t) > tol || Math.abs(q.rad - t0.rad) > tol || q.rad < tol) return null;
    const d = sub(p, add(ax.p, mul(ax.dir, q.t)));
    const hit = g.cyls.filter((x) => !x.ext && Math.abs(x.r - r) < 1e-3 && onAxis(x, p).rad < Math.max(tol, 0.01) && Math.abs(Math.abs(dot(x.dir, d)) - q.rad) < 1e-4 * q.rad);
    if (!hit.length) return null;
    cyls.push(...hit.filter((x) => !cyls.includes(x)));
    angs.push(Math.atan2(dot(d, w), dot(d, u)));
  }
  angs.sort((a, b) => a - b);
  const step = (2 * Math.PI) / at.length;
  return angs.every((a, i) => Math.abs((i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI) - a - step) < 1e-3) ? cyls : null;
}

/**
 * Skupina stejných děr rozložená na roztečné kružnice kolem osy dílu (≥ 2 kružnice, na každé ≥ 3 díry rovnoměrně po obvodu a
 * z jiných prvků modelu); null = zůstává jedna skupina.
 */
function ringsAround(grp: HoleGroup, ax: GAxis, tol: number): HoleInst[][] | null {
  if (grp.opp?.length || Math.abs(Math.abs(dot(ax.dir, grp.dir)) - 1) > 1e-4) return null;
  const at = grp.inst.map((h) => {
    const q = onAxis(ax, h.line.p);
    return { h, r: q.rad, d: sub(h.line.p, add(ax.p, mul(ax.dir, q.t))) };
  });
  const rs: (typeof at)[] = [];
  for (const x of [...at].sort((a, b) => b.r - a.r)) {
    const e = rs.find((l) => Math.abs(l[0].r - x.r) < tol);
    if (e) e.push(x);
    else rs.push([x]);
  }
  if (rs.length < 2) return null;
  const used = new Set<string>();
  for (const l of rs) {
    if (l.length < 3 || l[0].r < tol) return null;
    const ids = new Set(l.map((x) => x.h.f?.id ?? ""));
    if ([...ids].some((id) => used.has(id))) return null;
    ids.forEach((id) => used.add(id));
    const u = mul(l[0].d, 1 / l[0].r);
    const w = cross(ax.dir, u);
    const a = l.map((x) => Math.atan2(dot(x.d, w), dot(x.d, u))).sort((p, q) => p - q);
    const step = (2 * Math.PI) / l.length;
    if (a.some((x, i) => Math.abs((i + 1 < a.length ? a[i + 1] : a[0] + 2 * Math.PI) - x - step) > 1e-3)) return null;
  }
  return rs.map((l) => l.map((x) => x.h));
}

/** sražení 45° na ústích všech děr skupiny, stejná u každé (jinak null – zůstane v popisu sražení) */
function holeBevels(c: Ctx, lines: readonly GAxis[], tol: number): { d: number; per: number; cones: PartGeom["cones"] } | null {
  const ds = c.doc.features.flatMap((f) => (f.type === "chamfer" && !f.suppressed ? [f.distance] : []));
  if (!ds.length) return null;
  const per = lines.map((l) => c.g.cones.filter((x) => !x.ext && sameAxis(x, l, tol) && Math.abs(Math.abs(x.r1 - x.r0) - Math.abs(x.t1 - x.t0)) < 1e-3 && ds.some((d) => Math.abs(Math.abs(x.r1 - x.r0) - d) < 1e-3)));
  const d = per[0]?.[0] ? Math.abs(per[0][0].r1 - per[0][0].r0) : 0;
  if (!d || per.some((l) => l.length !== per[0].length || l.some((x) => Math.abs(Math.abs(x.r1 - x.r0) - d) > 1e-3))) return null;
  return { d: Math.round(d * 1e3) / 1e3, per: per[0].length, cones: per.flat() };
}

/** poznámka strany u díry kótované na skrytých kružnicích (pohled z její strany na listu není) */
function sideNote(view: string | undefined): string {
  const m: Record<string, string> = { bottom: tr("ze spodní strany"), top: tr("z horní strany"), front: tr("z přední strany"), back: tr("ze zadní strany"), left: tr("z levé strany"), right: tr("z pravé strany") };
  return (view && m[view]) || tr("z protější strany");
}

/** pohled, ve kterém jsou díry skupiny vidět kružnicemi (první podle pořadí pohledů; jinak skrytými – díra z protější strany), nebo null */
function groupView(c: Ctx, grp: HoleGroup): PV | null {
  const along = viewAlong(c, grp.dir).sort(byOrder);
  return along.find((v) => grp.inst.some((h) => visibleArc(v, P(v, h.line.p), grp.head) || visibleArc(v, P(v, h.line.p), holeR(grp.f)))) ?? along.find((v) => grp.inst.some((h) => hiddenArc(v, P(v, h.line.p), grp.head) || hiddenArc(v, P(v, h.line.p), holeR(grp.f)))) ?? null;
}

/**
 * Kótování poloh děr hranolového dílu podle pohledu (B12): `kótovat … díry souřadnicově|tabulka|řetězově`; automaticky
 * souřadnicové kóty od ORDINATE_MIN poloh v pohledu – poloha = různá souřadnice x nebo y středu díry (tolik kót by
 * potřebovalo kótování od hran; pravidelná mřížka 5 × 4 = 9 poloh zůstane u roztečí „4× 40“) – nebo když se kóty od hran
 * v prvním průchodu nevešly (`forceOrd`); tabulka děr, když se nevešly ani souřadnicové (`forceTable`). Kruhové pole se
 * počítá jako jeden bod (střed roztečné kružnice).
 */
function choosePositionMode(c: Ctx, groups: HoleGroup[]) {
  const per = new Map<string, Vec2[]>();
  for (const grp of groups) {
    const fv = groupView(c, grp);
    if (!fv) continue;
    const pts = grp.inst.map((h) => P(fv, h.line.p));
    const onCircle = pts.length >= 3 ? circleThrough(pts) : null;
    const circPattern = c.doc.features.some((p) => p.type === "pattern" && !p.suppressed && p.kind === "circular" && (p.featureIds?.length ? p.featureIds : [p.featureId]).includes(grp.f.id));
    const list = per.get(fv.key) ?? [];
    for (const q of onCircle && (circPattern || evenRing(pts, onCircle.c)) ? [onCircle.c] : pts) if (!list.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-3)) list.push(q);
    per.set(fv.key, list);
  }
  for (const [k, list] of per) {
    c.holeN[k] = list.length;
    // tabulka děr je na listu jedna (`tableOnly`) – pohled, pro který není, dostane souřadnicové kóty
    const tableOk = !c.tableOnly || c.tableOnly === k;
    if (c.tableViews.has(k) && tableOk) c.holeMode[k] = "table";
    else if (c.ordViews.has(k) || c.tableViews.has(k) || (c.holes === "table" && !tableOk)) {
      c.tableViews.delete(k);
      c.ordViews.add(k);
      c.holeMode[k] = "ordinate";
    } else if (c.holes === "table") (c.tableViews.add(k), (c.holeMode[k] = "table"));
    else if (c.holes === "ordinate" || (c.holes === "auto" && uniq(list.map((q) => q[0])).length + uniq(list.map((q) => q[1])).length >= ORDINATE_MIN)) (c.ordViews.add(k), (c.holeMode[k] = "ordinate"));
    else c.holeMode[k] = "edges";
  }
}

/**
 * Souřadnicové kóty poloh (B12): v každém pohledu se sebranými body jedna řada hodnot x (pod / nad pohledem) a jedna
 * hodnot y (vlevo / vpravo) od počátku v levém dolním rohu obrysu, „0“ v počátku a vzdálená hrana jako poslední hodnota
 * (celkový rozměr – samostatná kóta celkové délky se pak nekreslí). Nevejdou-li se, automatika přejde na tabulku děr.
 */
function flushOrd(c: Ctx) {
  const freeAx = freeAxes(c.g, splitFreeform(c.g, c.doc)?.general ?? []);
  for (const [key, { v, pts }] of c.ord) {
    const { x0, x1, y0, y1 } = partExt(c, v);
    let ok = true;
    for (const axis of [0, 1] as const) {
      const dir: "h" | "v" = axis === 0 ? "h" : "v";
      const origin: Vec2 = [x0, y1]; // levý dolní roh (y pohledu dolů)
      // MO28-49: kraj je oblá plocha (list lopatky) → počátek ve středu rovinných boků paty, celkový rozměr samostatnou kótou
      const mid = freeAx.map((x) => ({ p: P(v, [0, 1, 2].map((k) => (k === x.k ? (x.lo + x.hi) / 2 : 0)) as Vec3)[axis], on: Math.abs(P(v, [0, 1, 2].map((k) => (k === x.k ? 1 : 0)) as Vec3)[axis]) > 0.999 })).find((x) => x.on);
      if (mid) {
        const o: Vec2 = axis === 0 ? [mid.p, y1] : [x0, mid.p];
        if (c.lay.placeOrdinates({ key: `ord:${key}:${axis}`, view: key, dir, origin: o, pts, sides: axis === 0 ? ["bottom", "top"] : ["left", "right"] })) continue;
      }
      const far: Vec2 = axis === 0 ? [x1, y1] : [x0, y0];
      // rohy obrysu: počátek a vzdálená hrana z té strany, kde bude řada
      const corners: Vec2[] = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
      const res = c.lay.placeOrdinates({ key: `ord:${key}:${axis}`, view: key, dir, origin, pts: [...pts, ...corners], sides: axis === 0 ? ["bottom", "top"] : ["left", "right"] });
      if (res) {
        // vzdálená hrana je poslední souřadnice = celkový rozměr osy (celková kóta by byla duplicitní)
        c.seen.add(linMeaning(v.cam, dir, origin, far));
        continue;
      }
      ok = false;
      // automatika přejde na tabulku děr – jen v pohledu, pro který může být (na listu je jedna)
      if (c.holes === "auto" && (!c.tableOnly || c.tableOnly === key)) continue;
      c.skipped.push(tr("souřadnicové kóty poloh děr se nevešly čistě na list ({0}) – zkuste kótovat díry tabulka nebo větší list", tr(VIEW_NAME[v.key] ?? v.key)));
      c.noRoom++;
      c.dropped.push(`ord:${key}:${axis}`);
    }
    if (!ok && c.holes === "auto" && (!c.tableOnly || c.tableOnly === key)) c.ordFailed.push(key);
  }
  c.ord.clear();
}

/** pět a víc bodů rovnoměrně po kružnici (pravidelný mnohoúhelník) = roztečná kružnice, i když jsou díry modelované jednotlivě */
function evenRing(pts: readonly Vec2[], c: Vec2): boolean {
  if (pts.length < 5) return false;
  const a = pts.map((q) => Math.atan2(q[1] - c[1], q[0] - c[0])).sort((x, y) => x - y);
  return a.every((x, i) => Math.abs((i + 1 < a.length ? a[i + 1] : a[0] + 2 * Math.PI) - x - (2 * Math.PI) / a.length) < 1e-3);
}

/** kružnice přes body (všechny stejně daleko od těžiště) */
function circleThrough(pts: Vec2[]): { c: Vec2; r: number } | null {
  const n = pts.length;
  const cx = pts.reduce((a, p) => a + p[0], 0) / n;
  const cy = pts.reduce((a, p) => a + p[1], 0) / n;
  const rs = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
  const rm = rs.reduce((a, b) => a + b, 0) / n;
  if (rm < 1e-6 || rs.some((x) => Math.abs(x - rm) > 1e-3 * Math.max(1, rm))) return null;
  return { c: [cx, cy], r: rm };
}

/** rotační díl v pohledu: osa obrazu (0 = x, 1 = y) podél osy dílu a čela (souřadnice v pohledu, poloměr obrysu u čela) */
type Axial = { axis: 0 | 1; faces: { at: number; r: number }[] };

/**
 * Kóty poloh bodů v pohledu: souměrné rozmístění → rozteče dvojic od osy souměrnosti (nejmenší nejblíž),
 * jinak od základní hrany (levá / spodní hrana obrysu) od základny nebo řetězově. `center` = střed rotačního dílu (datum
 * radiálně); `axial` = podél osy rotačního dílu se poloha kótuje od bližšího čela.
 */
function positionDims(c: Ctx, v: PV, pts: Vec2[], center: Vec2 | null, axial: Axial | null = null, skip: readonly boolean[] = [], /** kóty nahoře / vpravo od obrysu (body leží u horní / pravé hrany) */ far?: boolean) {
  if (!pts.length) return;
  // desky s mnoha dírami (B12): souřadnicové kóty od základny (umístí flushOrd), nebo polohy v tabulce děr
  if (!center && !axial && c.tableViews.has(v.key)) return;
  if (!center && !axial && c.ordViews.has(v.key)) {
    const e = c.ord.get(v.key) ?? { v, pts: [] };
    e.pts.push(...pts);
    c.ord.set(v.key, e);
    return;
  }
  // skutečný rozsah (přerušený pohled je na listu kratší, souřadnice kót zůstávají skutečné)
  const { x0: vx0, x1: vx1, y0: vy0, y1: vy1 } = partExt(c, v);
  for (const axis of [0, 1] as const) {
    if (skip[axis]) continue; // poloha v této ose je daná jinak (prvek u vzdálené hrany obálky)
    const dir: "h" | "v" = axis === 0 ? "h" : "v";
    const lo = axis === 0 ? vx0 : vy1; // základní hrana: levá / spodní (y dolů → největší y)
    const mid = center ? center[axis] : axis === 0 ? (vx0 + vx1) / 2 : (vy0 + vy1) / 2;
    const vals = uniq(pts.map((p) => p[axis])).sort((a, b) => (axis === 0 ? a - b : b - a));
    const sideList: Side[] = axis === 0 ? (far ? ["top", "bottom"] : ["bottom", "top"]) : far ? ["right", "left"] : ["left", "right"];
    const ptAt = (val: number) => pts.find((p) => Math.abs(p[axis] - val) < 1e-3)!;
    // roh šikmé plochy přesně v půli dílu není souměrnost – potřebuje kótu (díra v půli je na ose)
    const symmetric = !(far !== undefined && vals.every((x) => Math.abs(x - mid) < 1e-3)) && vals.every((x) => vals.some((y) => Math.abs(x + y - 2 * mid) < 1e-3));
    const what = tr("poloha díry");
    if (center && axial?.axis === axis) {
      // od čela bližšího dírám: první od čela, další řetězově (nebo od čela); stejné rozteče jednou kótou „n× rozteč“
      const dist = (f: Axial["faces"][number]) => Math.min(...vals.map((x) => Math.abs(x - f.at)));
      const face = axial.faces.reduce((m, f) => (dist(f) < dist(m) - 1e-9 ? f : m));
      const order = [...vals].filter((x) => Math.abs(x - face.at) > 1e-3).sort((a, b) => Math.abs(a - face.at) - Math.abs(b - face.at));
      const oc = center[1 - axis];
      const facePt = (side: Side): Vec2 => (axis === 0 ? [face.at, side === "top" ? oc - face.r : oc + face.r] : [side === "right" ? oc + face.r : oc - face.r, face.at]);
      const fromFace = (x: number) => {
        const b = ptAt(x);
        const alt = { [sideList[0]]: { a: facePt(sideList[0]), b }, [sideList[1]]: { a: facePt(sideList[1]), b } } as Partial<Record<Side, { a: Vec2; b: Vec2 }>>;
        linQ(c, v, { key: `pos:${v.key}:${axis}:f${r3(face.at)}:${r3(x)}`, dir, a: facePt(sideList[0]), b, sides: sideList }, what, alt);
      };
      const steps = order.slice(1).map((x, i) => Math.abs(x - order[i]));
      if (order.length >= 3 && steps.every((g) => Math.abs(g - steps[0]) < 1e-3)) {
        fromFace(order[0]);
        const total = Math.abs(order[order.length - 1] - order[0]);
        linQ(c, v, { key: `pos:${v.key}:${axis}:p${r3(order[0])}`, dir, a: ptAt(order[0]), b: ptAt(order[1]), sides: sideList, prefix: `${steps.length}× `, suffix: ` (=${fmtDim(total)})` }, what);
        continue;
      }
      order.forEach((x, i) => {
        if (c.style === "baseline" || i === 0) fromFace(x);
        else linQ(c, v, { key: `pos:${v.key}:${axis}:${r3(x)}`, dir, a: ptAt(order[i - 1]), b: ptAt(x), sides: sideList }, what);
      });
      continue;
    }
    // osa souměrnosti (u hranolového dílu se kreslí – souměrné kótování se o ni opírá)
    const symAxis = () => {
      const k = `sym:${v.key}:${axis}:${r3(mid)}`;
      if (center || c.seen.has(k)) return;
      c.seen.add(k);
      const e = 3 / v.s;
      c.lay.placeAxis(k, v.key, axis === 0 ? [mid, vy0 - e] : [vx0 - e, mid], axis === 0 ? [mid, vy1 + e] : [vx1 + e, mid]);
    };
    // stejné rozteče (3 a více): jedna kóta „n× rozteč (=celkem)“ + poloha první od hrany (nebo osa souměrnosti)
    const gaps = vals.slice(1).map((x, i) => Math.abs(x - vals[i]));
    if (vals.length >= 3 && gaps.every((g) => Math.abs(g - gaps[0]) < 1e-3)) {
      const total = Math.abs(vals[vals.length - 1] - vals[0]);
      linQ(c, v, { key: `pos:${v.key}:${axis}:p${r3(vals[0])}`, dir, a: ptAt(vals[0]), b: ptAt(vals[1]), sides: sideList, prefix: `${gaps.length}× `, suffix: ` (=${fmtDim(total)})` }, what);
      if (symmetric) symAxis();
      else if (center) linQ(c, v, { key: `pos:${v.key}:${axis}:c${r3(vals[0])}`, dir, a: axis === 0 ? [mid, center[1]] : [center[0], mid], b: ptAt(vals[0]), sides: sideList }, what);
      else if (Math.abs(vals[0] - lo) > 1e-3) {
        const ep = (side: Side): Vec2 => (axis === 0 ? [lo, side === "top" ? vy0 : vy1] : [side === "right" ? vx1 : vx0, lo]);
        linQ(c, v, { key: `pos:${v.key}:${axis}:${r3(vals[0])}`, dir, a: ep(sideList[0]), b: ptAt(vals[0]), sides: sideList }, what, { [sideList[0]]: { a: ep(sideList[0]), b: ptAt(vals[0]) }, [sideList[1]]: { a: ep(sideList[1]), b: ptAt(vals[0]) } });
      }
      continue;
    }
    if (symmetric) {
      symAxis();
      const pairs = vals.filter((x) => (axis === 0 ? x < mid - 1e-3 : x > mid + 1e-3)).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
      for (const x of pairs) {
        const y = 2 * mid - x;
        const a = ptAt(x);
        const b = ptAt(y);
        linQ(c, v, { key: `pos:${v.key}:${axis}:s${r3(x)}`, dir, a, b, sides: sideList }, what);
      }
      continue;
    }
    if (center) {
      // od středu (rotační díl)
      for (const x of vals) {
        if (Math.abs(x - mid) < 1e-3) continue;
        const p = ptAt(x);
        const a: Vec2 = axis === 0 ? [mid, center[1]] : [center[0], mid];
        linQ(c, v, { key: `pos:${v.key}:${axis}:c${r3(x)}`, dir, a, b: p, sides: sideList }, what);
      }
      continue;
    }
    // od základní hrany: řetězově nebo od základny
    const edgePt = (side: Side): Vec2 => (axis === 0 ? [lo, side === "top" ? vy0 : vy1] : [side === "right" ? vx1 : vx0, lo]);
    let prev: number = lo;
    for (const x of vals) {
      if (Math.abs(x - lo) < 1e-3) continue;
      const b = ptAt(x);
      if (c.style === "baseline" || Math.abs(prev - lo) < 1e-9) {
        const alt = { [sideList[0]]: { a: edgePt(sideList[0]), b }, [sideList[1]]: { a: edgePt(sideList[1]), b } } as Partial<Record<Side, { a: Vec2; b: Vec2 }>>;
        linQ(c, v, { key: `pos:${v.key}:${axis}:${r3(x)}`, dir, a: edgePt(sideList[0]), b, sides: sideList }, what, alt);
      } else {
        const a = ptAt(prev);
        linQ(c, v, { key: `pos:${v.key}:${axis}:${r3(x)}`, dir, a, b, sides: sideList }, what);
      }
      prev = x;
    }
  }
}

// ---------------------------------------------------------------- hranolový díl

function prismaticDims(c: Ctx) {
  const g = c.g;
  const [lo, hi] = g.bbox;
  // hlavní pohled: ten, ve kterém je nejvíc popisů (díry) – jinak přední
  const count = (k: string) => c.lay.placed.filter((p) => p.ann.view === k).length;
  const views = [...c.views].filter((v) => v.key !== "section").sort((a, b) => count(b.key) - count(a.key) || byOrder(a, b));
  const main = views[0];
  if (!main) return;
  // celkové rozměry – každá osa jednou; nejdřív v hlavním pohledu (vnější řada), zbylá osa jinde
  const axes: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const order = [main, ...views.filter((v) => v !== main)];
  const ball = wholeBall(g);
  let round = false; // průměr koule už na listu je
  for (let k = 0; k < 3 && !round; k++) {
    const A = axes[k];
    const L = hi[k] - lo[k];
    if (!(L > 1e-6)) continue;
    // rozměr přes rohy šestihranu plyne z rozměru přes plochy
    if (acrossCorners(g, g.bbox, k)) continue;
    let ok = false;
    let shown: PV | null = null;
    let shownDir: "h" | "v" = "h";
    for (const v of order) {
      const isH = Math.abs(Math.abs(dot(v.cam.x, A)) - 1) < 1e-6;
      const isV = Math.abs(Math.abs(dot(upOf(v.cam), A)) - 1) < 1e-6;
      if (!isH && !isV) continue;
      const dir: "h" | "v" = isH ? "h" : "v";
      const { x0, x1, y0, y1 } = partExt(c, v);
      const sides: Side[] = dir === "h" ? ["bottom", "top"] : ["left", "right"];
      const alt: Partial<Record<Side, { a: Vec2; b: Vec2 }>> =
        dir === "h" ? { bottom: { a: [x0, y1], b: [x1, y1] }, top: { a: [x0, y0], b: [x1, y0] } } : { left: { a: [x0, y1], b: [x0, y0] }, right: { a: [x1, y1], b: [x1, y0] } };
      const used = c.lay.placed.filter((p) => p.ann.view === v.key && p.side && sides.includes(p.side));
      const minRow = used.length ? Math.max(...used.map((p) => (p.row ?? 0) + 1)) : 0;
      if (!shown) {
        shown = v;
        shownDir = dir;
      }
      // tiše: nevejde-li se v tomto pohledu, zkusí se další; hlásí se jen, když se nevešel nikde
      const res = lin(c, v, { key: `ov:${"xyz"[k]}`, dir, ...alt[sides[0]]!, sides, minRow, ...(ball ? { prefix: "SØ" } : {}) }, `${ball ? "SØ" : ""}${fmtDim(L)}`, alt, true);
      if (res) {
        ok = true;
        round = !!ball;
        break;
      }
    }
    if (!ok && shown) {
      const text = tr("{0}: nevešlo se čistě na list ({1})", fmtDim(L), tr(VIEW_NAME[shown.key] ?? shown.key));
      skipSoft(c, text);
      (c.ovSkipped ??= []).push({ view: shown.key, dir: shownDir, L, text });
      c.noRoom++;
    } else if (!ok) c.skipped.push(tr("celkový rozměr {0}: žádný pohled ho neukazuje v pravé délce", fmtDim(L)));
  }
  // zaoblení a sražení hran (prvky Zaoblení / Sražení)
  edgeFeatureDims(c);
}

/** vnější závit na čepu dílu, který není rotační: „M8-6g“ na volném konci čepu a délka závitu (rotační díl viz `turnedDims`) */
function shaftThreadDims(c: Ctx) {
  for (const f of threadsOfFeatures(c.doc.features)) {
    const t = shaftThread(f, c.g.bbox);
    const v = t && viewSide(c, t.dir).find((x) => !x.brk);
    if (!t || !v) continue;
    const [free, root] = [P(v, t.free), P(v, t.root)];
    const horiz = Math.abs(free[0] - root[0]) > Math.abs(free[1] - root[1]);
    const Q = (p: Vec2, s: number): Vec2 => (horiz ? [p[0], p[1] + s] : [p[0] + s, p[1]]);
    const end: Side = horiz ? (free[0] > root[0] ? "right" : "left") : free[1] > root[1] ? "bottom" : "top";
    const back: Side = end === "right" ? "left" : end === "left" ? "right" : end === "bottom" ? "top" : "bottom";
    lin(c, v, { key: `dia:${f.designation}:${f.id}`, dir: horiz ? "v" : "h", a: Q(free, -t.r), b: Q(free, t.r), sides: [end, back], prefix: t.prefix, suffix: t.suffix }, f.designation);
    const sides: Side[] = horiz ? ["bottom", "top"] : ["right", "left"];
    const at = (s: number) => ({ a: Q(free, s), b: Q(root, s) });
    linQ(c, v, { key: `thr:${f.id}`, dir: horiz ? "h" : "v", ...at(t.r), sides }, tr("délka závitu {0}", f.designation), horiz ? { bottom: at(t.r), top: at(-t.r) } : { right: at(t.r), left: at(-t.r) });
  }
}

/** prvek nechaný na ruční kótu (text do „vynecháno“) */
function skipFeat(c: Ctx, text: string) {
  c.skipped.push(text);
  (c.featSkipped ??= []).push(text);
}

/** Kapsy, výstupky a průchozí okna z vysunutých skic (obdélník, kružnice, drážka) v pohledu ve směru vysunutí. */
function extrudeDims(c: Ctx) {
  const feats = c.doc.features;
  const firstSolid = feats.find((f) => !f.suppressed && (f.type === "extrude" || f.type === "box" || f.type === "revolve" || f.type === "cylinder"));
  // rotační prvky hranolového dílu (vybrání, zápichy) Chytré kóty neokótují – řekne se to (Kontrola kót je pak vysvětlená)
  for (const f of feats) if (!f.suppressed && f.type === "revolve" && f !== firstSolid) skipFeat(c, tr("{0}: rotační prvek hranolového dílu kótujte ručně (průměry a délky – nejlépe v řezu osou prvku)", f.name));
  for (const f of feats) {
    if (f.suppressed || f.type !== "extrude" || f === firstSolid) continue;
    const sk = usedSketch(feats, f);
    if (!sk) continue;
    const n = planeNormal(sk.plane);
    const solid = sk.entities.filter((e) => !e.construction);
    bossHeight(c, f, sk, n, solid);
    // R4O1-16: kapsa / výstupek z jedné strany – pohled, kde je obrys prvku vidět (viditelné hrany), ne čárkovaný (kapsa zespodu
    // v pohledu shora, když list má pohled spodní – „↧8“ tam svádí měřit hloubku od horní plochy); obrys vidět v obou (průchozí
    // okno) nebo v žádném → první pohled podle pořadí jako dřív
    const along = viewAlong(c, n).sort(byOrder);
    const v = along.find((x) => outlineVisible(x, sk, solid)) ?? along[0];
    if (solid.length && sk.plane.kind !== "custom" && !(v && outlineVisible(v, sk, solid))) c.noView = (c.noView ?? 0) + 1;
    // co Chytré kóty u vysunutí neokótují, řeknou (Kontrola kót pak nechybí beze stopy)
    if (!v) {
      if (solid.length) c.skipped.push(sk.plane.kind === "custom" && !VIEW_KEYS.some((k) => Math.abs(Math.abs(dot(camOf(k, c.rot).d, n)) - 1) < 1e-6) ? tr("{0}: skica ve šikmé rovině – kótujte obrys v pomocném pohledu kolmém na rovinu skici (výkres pohled pomocný směr {1}) ručně", f.name, n.map((x) => fmtDim(Math.round(x * 1000) / 1000)).join(" ")) : tr("{0}: chybí pohled ve směru vysunutí – zapněte pohled {1}", f.name, missingViewsAlong(c, n).join(" / ") || "—"));
      continue;
    }
    // obecný obrys z úseček, lomených čar a oblouků Chytré kóty kótují (níže); elipsu, spline, mnohoúhelník dál ručně
    if (solid.some((e) => !["circle", "rect", "slot", "polyline", "line", "arc", "point"].includes(e.type))) skipFeat(c, tr("{0}: obrys skici s elipsou, křivkou (spline) nebo mnohoúhelníkem kótujte ručně – výkres kóta …", f.name));
    const blind = !f.extent || f.extent.kind === "blind";
    const dist = f.extent?.kind === "blind" ? f.extent.d : f.distance;
    const depthTxt = f.mode === "cut" && blind ? ` ↧${fmtDim(dist)}` : "";
    for (const e of sk.entities) {
      if (e.construction) continue;
      if (e.type === "circle") {
        const cc = P(v, sketchPoint(sk.plane, e.cx, e.cy));
        // Q26-03: z kružnice skici zbyl na tělese jen oblouk nejvýš 180° (výkroj přes hranu dílu) – kótuje se poloměr „R8“
        // s odkazem na oblouk (ISO 129-1), ne „Ø16“: kontrola kót pak žádá R a dokótovat ho proti popisu Ø odmítl jako duplicitní
        const tolA = 0.02 + 1e-4 * e.r;
        const seen = (v.ents ?? []).filter((x): x is Extract<ViewEnt, { t: "arc" }> => x.t === "arc" && !x.hidden && Math.abs(x.r - e.r) <= tolA && Math.hypot(x.c[0] - cc[0], x.c[1] - cc[1]) <= tolA);
        const part = seen.length && seen.reduce((sum, x) => sum + Math.abs(x.da), 0) <= Math.PI + 1e-6 ? findArc(v, cc, e.r) : null;
        if (part) {
          // kružnice přes roh / výstupek nechá na tělese víc oblouků téhož poloměru – popis nese jejich počet („2× R14,5“)
          // (oblouky navazující koncem na sebe jsou jeden oblouk rozdělený hranou – počítají se jednou)
          const iv = seen.map((x) => (x.da >= 0 ? [x.a0, x.a0 + x.da] : [x.a0 + x.da, x.a0])).sort((p, q) => p[0] - q[0]);
          const TAU = 2 * Math.PI;
          const gap = (a: number, b: number) => Math.abs(((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI);
          let nArc = iv.length;
          for (let i = 0; i < iv.length && nArc > 1; i++) if (gap(iv[i][1], iv[(i + 1) % iv.length][0]) < 1e-3) nArc--;
          const lines = [`${nArc > 1 ? `${nArc}× ` : ""}R${fmtDim(e.r)}${depthTxt}`];
          callQ(c, { key: `ext:${f.id}:${e.id}`, view: v.key, tip: part.mid, lines, prefer: [-part.out[0], -part.out[1]] }, lines[0]);
        } else {
          // Q26-01: stejné kružnice jednoho vysunutí (i opakovaného polem) = jeden popis s počtem „3× Ø4 ↧8“ u nejbližší z nich.
          // Dřív každá kružnice dala tentýž text „Ø4 ↧8“, na list se dostal jednou a bez počtu – kontrola kót pak hlásila
          // „na listu 1× z 3×“ a dokótovat navržené „3× Ø4“ odmítl jako duplicitní
          const same = sk.entities.filter((x): x is Extract<SketchEntity, { type: "circle" }> => !x.construction && x.type === "circle" && Math.abs(x.r - e.r) < 1e-6);
          if (same[0] === e) {
            const n = same.length * Math.max(1, countOf(c.doc, f.id));
            const lines = [`${n > 1 ? `${n}× ` : ""}Ø${fmtDim(2 * e.r)}${depthTxt}`];
            const rings = same.map((x) => ({ c: P(v, sketchPoint(sk.plane, x.cx, x.cy)), r: x.r }));
            callQ(c, { key: `ext:${f.id}:${e.id}`, view: v.key, tip: cc, lines, ...(rings.length > 1 ? { rings } : { ring: rings[0] }) }, lines[0]);
          }
        }
        positionDims(c, v, [cc], null);
      } else if (e.type === "rect" || e.type === "slot") {
        const wdt = e.type === "rect" ? e.w : e.length;
        const hgt = e.type === "rect" ? e.h : e.width;
        const ang = ((e.angle ?? 0) * Math.PI) / 180;
        if (Math.abs(Math.sin(2 * ang)) > 1e-6) {
          skipFeat(c, tr("{0}: natočený obrys kótujte ručně", f.name));
          continue;
        }
        const corners = [
          [e.cx - wdt / 2, e.cy - hgt / 2],
          [e.cx + wdt / 2, e.cy + hgt / 2],
        ].map(([u, w]) => P(v, sketchPoint(sk.plane, u, w)));
        const x0 = Math.min(corners[0][0], corners[1][0]);
        const x1 = Math.max(corners[0][0], corners[1][0]);
        const y0 = Math.min(corners[0][1], corners[1][1]);
        const y1 = Math.max(corners[0][1], corners[1][1]);
        const what = f.name;
        linQ(c, v, { key: `ext:${f.id}:${e.id}:w`, dir: "h", a: [x0, y0], b: [x1, y0], sides: ["top", "bottom"] }, what, { bottom: { a: [x0, y1], b: [x1, y1] } });
        linQ(c, v, { key: `ext:${f.id}:${e.id}:h`, dir: "v", a: [x1, y1], b: [x1, y0], sides: ["right", "left"] }, what, { left: { a: [x0, y1], b: [x0, y0] } });
        // RES9-PRESAH (vlna 24, kolo 11): obdélník u vzdálené hrany obálky (výstupek zarovnaný s hranou nebo přesahující desku)
        // polohu nepotřebuje – určí ji celkový rozměr a šířka obdélníku (jako kvádr u hrany v boxDims); poloha od základní hrany
        // by s nimi uzavřela řetězec (R18b „60 + 40 = 100“)
        const pe = partExt(c, v);
        positionDims(c, v, [[x0, y1], [x1, y0]], null, null, [Math.abs(x1 - pe.x1) < 1e-3, Math.abs(y0 - pe.y0) < 1e-3]);
        if (depthTxt) callQ(c, { key: `ext:${f.id}:${e.id}:d`, view: v.key, tip: [(x0 + x1) / 2, y0], lines: [depthTxt.trim()], prefer: [0.7, -0.7], opp: true }, `${f.name} ${depthTxt.trim()}`);
        if (e.type === "rect" && e.r > 0) {
          const arc = findArc(v, [x1 - e.r, y0 + e.r], e.r);
          const lines = [`4× R${fmtDim(e.r)}`];
          if (arc) callQ(c, { key: `ext:${f.id}:${e.id}:r`, view: v.key, tip: arc.mid, lines, prefer: arc.out }, lines[0]);
        }
      }
    }
    generalProfileDims(c, f, sk, v, depthTxt);
  }
}

/**
 * Obecný obrys skici vysunutí (úsečky, lomené čáry, oblouky – kapsa, výřez, výstupek; RES-Z8-OBRYS, vlna 24 kolo 8): polohy
 * všech vrcholů od základní hrany obrysu dílu (řetězově / od základny podle stylu) – určí polohu každé stěny i délku a šířku
 * obrysu (R8 `skext` řetězem); poloměry oblouků „n× R“ s odkazem na oblouk; hloubka „↧“ neprůchozího odebrání. Dřív se obrys
 * nekótoval vůbec („kótujte ručně“) a výchozí list zůstal ✗, dokud se nespustilo dokótovat.
 */
function generalProfileDims(c: Ctx, f: Extract<Feature, { type: "extrude" }>, sk: Extract<Feature, { type: "sketch" }>, v: PV, depthTxt: string) {
  const ents = sk.entities.filter((e): e is Extract<SketchEntity, { type: "polyline" | "line" | "arc" }> => !e.construction && (e.type === "polyline" || e.type === "line" || e.type === "arc"));
  if (!ents.length) return;
  const at = (p: Vec2) => P(v, sketchPoint(sk.plane, p[0], p[1]));
  const pts: Vec2[] = [];
  const add = (q: Vec2) => {
    if (!pts.some((x) => Math.abs(x[0] - q[0]) < 1e-6 && Math.abs(x[1] - q[1]) < 1e-6)) pts.push(q);
  };
  const arcs = new Map<string, { r: number; c: Vec2; n: number }>();
  const tips: Vec2[] = [];
  for (const e of ents) {
    if (e.type === "line") {
      add(at(e.a));
      add(at(e.b));
      tips.push(at([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]));
    } else if (e.type === "polyline") {
      e.points.forEach((p) => add(at(p)));
      e.points.slice(1).forEach((p, i) => tips.push(at([(e.points[i][0] + p[0]) / 2, (e.points[i][1] + p[1]) / 2])));
    } else {
      add(at(e.a));
      add(at(e.c));
      const cc = circum2(e.a, e.b, e.c);
      if (!cc) continue;
      const r = Math.hypot(e.a[0] - cc[0], e.a[1] - cc[1]);
      const k = fmtDim(r);
      const g = arcs.get(k);
      if (g) g.n++;
      else arcs.set(k, { r, c: at(cc), n: 1 });
    }
  }
  positionDims(c, v, pts, null);
  // výstupek v poli (lopatky kola): popis nese počet všech – dřív jen „R80“ a výkres zůstal „1× z 6×“
  const copies = Math.max(1, countOf(c.doc, f.id));
  for (const [k, g] of arcs) {
    const arc = findArc(v, g.c, g.r);
    const n = g.n * copies;
    const lines = [`${n > 1 ? `${n}× ` : ""}R${k}`];
    if (arc) callQ(c, { key: `ext:${f.id}:arc:${k}`, view: v.key, tip: arc.mid, lines, prefer: arc.out }, lines[0]);
    else skipFeat(c, tr("{0}: oblouk zaoblení v pohledu nenalezen", lines[0])); // MT28-15: R určený v řezu nebo dokótováním poznámku zruší
  }
  // KT28-10: kapsa skicou přesahující díl – odkaz jen na hranu, která na dílu opravdu je
  const tip = tips.find((q) => onVisibleLine(v, q)) ?? tips.find((q) => (v.ents ?? []).some((e) => e.t === "line" && onVisibleLine({ ...v, ents: [{ ...e, hidden: undefined }] }, q))) ?? tips.find((q) => q[0] >= v.x0 && q[0] <= v.x0 + v.w && q[1] >= v.y0 && q[1] <= v.y0 + v.h);
  if (depthTxt && tip) callQ(c, { key: `ext:${f.id}:gd`, view: v.key, tip, lines: [depthTxt.trim()], prefer: [0.7, -0.7], opp: true }, `${f.name} ${depthTxt.trim()}`);
}
/**
 * Výška výstupku / osazení ze skici (vysunutí s přidáním materiálu na desku – RES-INT4-OSAZENI, vlna 24 kolo 8): délka vysunutí
 * v pohledu z boku (vynášecí čáry na základně a čele výstupku), když výstupek celou výšku dílu nepokrývá. Dřív se nekótovala:
 * tloušťka desky byla jen pomocná „(10)“ a R8 hlásil výšku i polohu horní plochy desky.
 */
function flankDims(c: Ctx) {
  for (const { k, lo, hi } of flankPairs(c.g)) {
    for (const v of c.views.filter((x) => x.key !== "section").sort(byOrder)) {
      const axis = axisOf(v.cam.x) === k ? 0 : axisOf(upOf(v.cam)) === k ? 1 : null;
      if (axis === null) continue;
      const at = (t: number) => P(v, [0, 1, 2].map((i) => (i === k ? t : 0)) as Vec3)[axis];
      const [p, q] = [at(lo), at(hi)].sort((a, b) => a - b);
      const [e, f] = [edgeSpan(v, axis, p), edgeSpan(v, axis, q)];
      if (!e || !f) continue;
      const x = partExt(c, v);
      const [m0, m1] = axis ? [x.x0, x.x1] : [x.y0, x.y1];
      // na bližší kraj obrysu, vynášecí čáry pak nevedou přes celý díl
      const near = Math.min(e[0], f[0]) - m0 <= m1 - Math.max(e[1], f[1]);
      const pt = (a: number, r: Vec2): Vec2 => (axis ? [near ? r[0] : r[1], a] : [a, near ? r[0] : r[1]]);
      linQ(c, v, { key: `flank:${k}:${r3(lo)}`, dir: axis ? "v" : "h", a: pt(p, e), b: pt(q, f), sides: [axis ? (near ? "left" : "right") : near ? "top" : "bottom"] }, fmtDim(hi - lo));
      break;
    }
  }
}

function bossHeight(c: Ctx, f: Extract<Feature, { type: "extrude" }>, sk: Extract<Feature, { type: "sketch" }>, n: Vec3, solid: readonly SketchEntity[]) {
  if ((f.mode !== "add" && f.mode !== "new") || f.from || f.dir || f.extent2 || f.thin || f.draftAngle || f.twist || (f.endScale !== undefined && f.endScale !== 1)) return;
  if (f.extent && f.extent.kind !== "blind") return;
  const kd = axisOf(n);
  if (kd < 0 || !solid.length) return;
  const d = f.extent?.kind === "blind" ? f.extent.d : f.distance;
  if (!(d > 0)) return;
  const ts = f.symmetric ? [-d / 2, d / 2] : [0, f.reverse ? -d : d];
  // body obrysu ve skice (rohy obdélníku, krajní body kružnice / drážky, vrcholy lomené čáry, konce úseček a oblouků)
  const uv: Vec2[] = [];
  for (const e of solid) {
    if (e.type === "rect" || e.type === "slot") {
      const w = e.type === "rect" ? e.w : e.length;
      const h = e.type === "rect" ? e.h : e.width;
      const a = ((e.angle ?? 0) * Math.PI) / 180;
      for (const [du, dv] of [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]) uv.push([e.cx + du * Math.cos(a) - dv * Math.sin(a), e.cy + du * Math.sin(a) + dv * Math.cos(a)]);
    } else if (e.type === "circle") uv.push([e.cx - e.r, e.cy], [e.cx + e.r, e.cy], [e.cx, e.cy - e.r], [e.cx, e.cy + e.r]);
    else if (e.type === "polyline") uv.push(...e.points);
    else if (e.type === "line") uv.push(e.a, e.b);
    else if (e.type === "arc") uv.push(e.a, e.b, e.c);
  }
  if (!uv.length) return;
  const pts3 = uv.flatMap(([u, w]) => ts.map((t) => add(sketchPoint(sk.plane, u, w), mul(n, t))));
  const lo = [0, 1, 2].map((k) => Math.max(c.g.bbox[0][k], Math.min(...pts3.map((p) => p[k]))));
  const hi = [0, 1, 2].map((k) => Math.min(c.g.bbox[1][k], Math.max(...pts3.map((p) => p[k]))));
  const eps = 1e-3;
  // výstupek přes celou výšku dílu: výšku nese celkový rozměr
  if (hi[kd] - lo[kd] < eps || (lo[kd] <= c.g.bbox[0][kd] + eps && hi[kd] >= c.g.bbox[1][kd] - eps)) return;
  const corner = (bits: number): Vec3 => [0, 1, 2].map((k) => ((bits >> k) & 1 ? hi[k] : lo[k])) as Vec3;
  const side = [...c.views].filter((v) => v.key !== "section" && (axisOf(v.cam.x) === kd || axisOf(upOf(v.cam)) === kd)).sort(byOrder);
  for (const v of side) {
    const h = axisOf(v.cam.x) === kd;
    const q = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => P(v, corner(b)));
    const x0 = Math.min(...q.map((p) => p[0]));
    const x1 = Math.max(...q.map((p) => p[0]));
    const y0 = Math.min(...q.map((p) => p[1]));
    const y1 = Math.max(...q.map((p) => p[1]));
    // vynášecí čáry na viditelných hranách základny a čela výstupku (strana obrysu výstupku, která je v pohledu vidět)
    const edges: { side: Side; a: Vec2; b: Vec2 }[] = h
      ? [{ side: "top", a: [x0, y0], b: [x1, y0] }, { side: "bottom", a: [x0, y1], b: [x1, y1] }]
      : [{ side: "right", a: [x1, y1], b: [x1, y0] }, { side: "left", a: [x0, y1], b: [x0, y0] }];
    const vis = edges.filter((e) => onVisibleLine(v, e.a) && onVisibleLine(v, e.b));
    if (!vis.length) continue;
    const alt = Object.fromEntries(vis.map((e) => [e.side, { a: e.a, b: e.b }])) as Partial<Record<Side, { a: Vec2; b: Vec2 }>>;
    linQ(c, v, { key: `ext:${f.id}:hgt`, dir: h ? "h" : "v", a: vis[0].a, b: vis[0].b, sides: vis.map((e) => e.side) }, f.name, alt);
    return;
  }
  skipFeat(c, tr("{0}: výška výstupku {1} není v žádném pohledu z boku vidět – kótujte ručně", f.name, fmtDim(hi[kd] - lo[kd])));
}

/** střed kružnice třemi body ve skice (null = body na přímce) */
function circum2(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const s = (p: Vec2) => p[0] * p[0] + p[1] * p[1];
  return [(s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d, (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d];
}

/**
 * Konce `a`, `b` na ose modelu `k` spojené délkovými kótami ve frontě (bez pomocných v závorce a bez rozměrů prvního tělesa,
 * o kterých se teprve rozhoduje) a celkovým rozměrem obálky (ten vždy přidá prismaticDims) – rozměr mezi nimi plyne z ostatních
 * kót (RES9-PRESAH, vlna 24 kolo 11).
 */
function queuedChain(c: Ctx, k: number, a: number, b: number): boolean {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const join = (x: number, y: number) => {
    const [p, q] = [find(r3(x)), find(r3(y))];
    if (p !== q) parent.set(p, q);
  };
  join(c.g.bbox[0][k], c.g.bbox[1][k]);
  for (const { v, req, ref } of c.queue) {
    if (ref || req.prefix === "(") continue;
    const ax: Vec3 = req.dir === "h" ? v.cam.x : mul(upOf(v.cam), -1);
    if (Math.abs(Math.abs(ax[k]) - 1) > 1e-6) continue;
    const at = (p: Vec2) => (req.dir === "h" ? p[0] : p[1]) * ax[k];
    join(at(req.a), at(req.b));
  }
  return find(r3(a)) === find(r3(b));
}

/**
 * Kvádry přidané / odebrané k dílu (osazení, průchozí okna, kapsy z primitiv): rozměry, které
 * nepokryje celkový rozměr (ani průchod skrz těleso), v pohledu, kde je obdélník kvádru vidět viditelnými hranami; poloha od
 * hrany obrysu, není-li kvádr u hrany nebo souměrně; hloubka odebrání „↧“ ve směru pohledu. Co se nikde nepodaří, se hlásí.
 * První těleso dílu (základ, k němuž se další kvádry přidaly) má rozměry, které nepokryje celkový, jako pomocné „(15)“ –
 * plynou z celkového rozměru a osazení (žádný uzavřený řetězec) – ale jen, když je kóty ostatních prvků opravdu určují
 * (`queuedChain`); jinak je rozměr určující (výstupek přesahující desku – RES9-PRESAH).
 */
function boxDims(c: Ctx) {
  const feats = c.doc.features;
  const firstSolid = feats.find((f) => !f.suppressed && (f.type === "extrude" || f.type === "box" || f.type === "revolve" || f.type === "cylinder"));
  const [blo, bhi] = c.g.bbox;
  const eps = 1e-3;
  for (const f of feats) {
    if (f.suppressed || f.type !== "box") continue;
    if (f.dirDef || f.positionRef) {
      skipFeat(c, tr("{0}: natočený kvádr kótujte ručně", f.name));
      continue;
    }
    const lo0 = f.size.map((sz, k) => (f.centered ? f.position[k] - sz / 2 : f.position[k]));
    // v tělese (odebraný kvádr vyčnívá – část mimo těleso se nekótuje)
    const lo = lo0.map((x, k) => Math.max(x, blo[k]));
    const hi = lo0.map((x, k) => Math.min(x + f.size[k], bhi[k]));
    if (hi.some((x, k) => x - lo[k] < eps)) continue;
    // RES9-ZAPUSTENY (vlna 24, kolo 11): přidaný kvádr se stěnou zakrytou jiným materiálem (osazení zapuštěné do desky) se kótuje
    // viditelnou částí – od plochy, ze které vystupuje, k čelu (výška nad deskou); stěna v desce na díle není (jako R8)
    const buried = new Set<number>();
    if (f.mode !== "cut") {
      const spans = ([0, 1, 2] as const).map((k) => visibleBoxSpan(c.g, lo as Vec3, hi as Vec3, k));
      spans.forEach((s, k) => {
        if (s === "buried") buried.add(k);
        if (!s || s === "buried") return;
        lo[k] = s.lo;
        hi[k] = s.hi;
      });
    }
    const covers = (k: number) => lo[k] <= blo[k] + eps && hi[k] >= bhi[k] - eps;
    const need = new Set([0, 1, 2].filter((k) => !covers(k) && !buried.has(k)));
    if (!need.size) continue;
    const corner = (bits: number): Vec3 => [0, 1, 2].map((k) => ((bits >> k) & 1 ? hi[k] : lo[k])) as Vec3;
    // pohledy podle osy pohledu: nejdřív ta, podél které je kvádr „skrz“ (okno je vidět celé), pak ostatní
    const order = [...c.views].filter((v) => v.key !== "section").sort((a, b) => Number(covers(axisOf(b.cam.d))) - Number(covers(axisOf(a.cam.d))) || byOrder(a, b));
    for (const v of order) {
      if (!need.size) break;
      const kd = axisOf(v.cam.d);
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => P(v, corner(b)));
      const x0 = Math.min(...pts.map((q) => q[0]));
      const x1 = Math.max(...pts.map((q) => q[0]));
      const y0 = Math.min(...pts.map((q) => q[1]));
      const y1 = Math.max(...pts.map((q) => q[1]));
      const ext = partExt(c, v);
      let used = false;
      for (const k of [...need]) {
        if (k === kd) continue;
        const h = axisOf(v.cam.x) === k;
        // hrany obdélníku kvádru, které jsou v pohledu nakreslené (viditelně) – na ně vynášecí čáry
        const edges: { side: Side; a: Vec2; b: Vec2 }[] = h
          ? [{ side: "top", a: [x0, y0], b: [x1, y0] }, { side: "bottom", a: [x0, y1], b: [x1, y1] }]
          : [{ side: "left", a: [x0, y1], b: [x0, y0] }, { side: "right", a: [x1, y1], b: [x1, y0] }];
        const vis = edges.filter((e) => onVisibleLine(v, [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) && onVisibleLine(v, e.a) && onVisibleLine(v, e.b));
        if (!vis.length) continue;
        const alt = Object.fromEntries(vis.map((e) => [e.side, { a: e.a, b: e.b }])) as Partial<Record<Side, { a: Vec2; b: Vec2 }>>;
        // RES9-PRESAH (vlna 24, kolo 11): rozměr prvního tělesa je pomocný „(…)“ jen, když ho kóty ostatních prvků spolu s celkovým
        // rozměrem opravdu určují – rozhodne flushLin nad celou frontou (dřív vždy „(100)“, i u výstupku přesahujícího desku, a R8
        // ✗ 100 + poloha plochy X 100)
        linQ(c, v, { key: `box:${f.id}:${"xyz"[k]}`, dir: h ? "h" : "v", a: vis[0].a, b: vis[0].b, sides: vis.map((e) => e.side) }, f.name, alt, f === firstSolid ? { k, a: lo[k], b: hi[k] } : undefined);
        // poloha: od hrany obrysu (kvádr u hrany ani souměrný polohu nepotřebuje)
        const atEdge = lo[k] <= blo[k] + eps || hi[k] >= bhi[k] - eps;
        const sym = Math.abs(lo[k] - blo[k] - (bhi[k] - hi[k])) < eps;
        if (!atEdge && !sym) {
          const e = vis[0];
          const base: Vec2 = h ? [ext.x0, e.a[1]] : [e.a[0], ext.y1];
          const near: Vec2 = h ? [x0, e.a[1]] : [e.a[0], y1];
          linQ(c, v, { key: `box:${f.id}:${"xyz"[k]}:p`, dir: h ? "h" : "v", a: base, b: near, sides: [e.side] }, f.name);
        } else if (!atEdge) {
          // souměrně k obrysu (osazení / okno uprostřed): poloha z osy souměrnosti, jako u souměrných děr (ISO 129-1) – dřív bez
          // osy i bez kóty a R8 hlásil „poloha Kvádr 2 – X 30“ (RES-INT4-OSAZENI, vlna 24 kolo 8)
          const mid = h ? (x0 + x1) / 2 : (y0 + y1) / 2;
          const key = `sym:${v.key}:${h ? 0 : 1}:${r3(mid)}`;
          if (!c.seen.has(key)) {
            c.seen.add(key);
            const g = 3 / v.s;
            c.lay.placeAxis(key, v.key, h ? [mid, ext.y0 - g] : [ext.x0 - g, mid], h ? [mid, ext.y1 + g] : [ext.x1 + g, mid]);
          }
        }
        need.delete(k);
        used = true;
      }
      // hloubka odebrání ve směru pohledu (není-li skrz): popis „↧ h“ u obdélníku
      // kolo 10 (msg2, cizí agent T02): jen když odebrání ústí do plochy, kterou pohled vidí (cam.d míří k pozorovateli) – kapsa
      // shora v předním pohledu dřív dostala „↧20“ = šířku kapsy v Y se značkou hloubky; ta patří jako délka do horního pohledu
      if (used && f.mode === "cut" && need.has(kd) && opensToward(v.cam.d, kd, lo, hi, blo, bhi, eps)) {
        const depth = hi[kd] - lo[kd];
        callQ(c, { key: `box:${f.id}:d`, view: v.key, tip: [(x0 + x1) / 2, y0], lines: [`↧${fmtDim(depth)}`], prefer: [0.7, -0.7], opp: true }, `${f.name} ↧${fmtDim(depth)}`);
        need.delete(kd);
      }
    }
    for (const k of need) {
      const text = tr("{0}: rozměr {1} ({2}) není v žádném pohledu vidět viditelnými hranami – kótujte ručně", f.name, fmtDim(hi[k] - lo[k]), "XYZ"[k]);
      c.skipped.push(text);
      (c.featSkipped ??= []).push(text);
      (c.axSkipped ??= []).push({ featureId: f.id, axis: k as 0 | 1 | 2, lo: lo[k], hi: hi[k], text });
    }
  }
}
/** odebraný kvádr ústí do plochy obálky dílu na straně pozorovatele pohledu (cam.d míří k pozorovateli) */
function opensToward(d: Vec3, kd: number, lo: readonly number[], hi: readonly number[], blo: readonly number[], bhi: readonly number[], eps: number): boolean {
  return d[kd] > 0 ? hi[kd] >= bhi[kd] - eps : lo[kd] <= blo[kd] + eps;
}
/** osa modelu (0 X, 1 Y, 2 Z), se kterou je směr rovnoběžný (jinak −1) */
const axisOf = (d: Vec3) => [0, 1, 2].find((k) => Math.abs(Math.abs(d[k]) - 1) < 1e-6) ?? -1;

/** Zaoblení a sražení hran: jeden popis s počtem hran, odkaz na oblouk / šikmou hranu v pohledu, kde jsou vidět. */
function edgeFeatureDims(c: Ctx) {
  for (const f of c.doc.features) {
    if (f.suppressed || (f.type !== "fillet" && f.type !== "chamfer")) continue;
    // počet z geometrie: plochy zaoblení (část válce / anuloid poloměru R), plochy sražení 45° (u jediného prvku Sražení);
    // výběr hran pravidlem může obsahovat i hrany, na které se prvek nepoužil (švy děr)
    const nEdges = Array.isArray(f.edges) ? f.edges.length : 0;
    let n = nEdges;
    if (f.type === "fillet") {
      const part = c.g.cyls.filter((x) => Math.abs(x.r - f.radius) < 1e-3 && x.area < 0.6 * 2 * Math.PI * x.r * Math.max(1e-9, x.t1 - x.t0)).length + c.g.tori.filter((x) => Math.abs(x.r - f.radius) < 1e-3).length;
      if (part > 0 && c.doc.features.filter((x) => x.type === "fillet" && !x.suppressed && Math.abs(x.radius - f.radius) < 1e-6).length === 1) n = part;
    } else if (c.doc.features.filter((x) => x.type === "chamfer" && !x.suppressed).length === 1) {
      const s2 = Math.SQRT1_2;
      const ch = c.g.planes.filter((p) => p.n.filter((v) => Math.abs(Math.abs(v) - s2) < 1e-4).length === 2).length + c.g.cones.filter((x) => !c.holeCham?.has(x.face)).length;
      if (!ch && c.holeCham?.size) continue; // sražené jsou jen díry – stojí v jejich popisu
      if (ch > 0) n = ch;
    }
    const cnt = n > 1 ? `${n}× ` : "";
    if (f.type === "fillet") {
      // zaoblení se setbackem (vlna 24, kolo 12 – INT3-SETBACK-LIST): tvar rohových přechodů určuje parametr setback – patří
      // do popisu zaoblení („12× R3, setback 6“), jinak R8 hlásí položku setbacku jako chybějící
      const sb = setbackFeatures({ features: [f] })[0];
      const sbOn = !!sb && (c.g.others ? setbackFaces(c.g, sb).length > 0 : setbackPatches(sb));
      const lines = [`${cnt}R${fmtDim(f.radius)}${sbOn ? `, ${setbackText(sb)}` : ""}`];
      let placed = false;
      for (const v of c.views) {
        const arc = (v.ents ?? []).find((e) => e.t === "arc" && !e.hidden && Math.abs(e.r - f.radius) < 0.02 + 0.01 * f.radius && Math.abs(e.da) < Math.PI + 1e-6);
        if (!arc || arc.t !== "arc") continue;
        const a = arc.a0 + arc.da / 2;
        const out: Vec2 = [Math.cos(a), Math.sin(a)];
        placed = call(c, { key: `fil:${f.id}`, view: v.key, tip: [arc.c[0] + arc.r * out[0], arc.c[1] + arc.r * out[1]], lines, prefer: out }, lines[0]);
        break;
      }
      if (!placed && !c.seen.has(`C:${lines.join("|")}`)) c.skipped.push(tr("{0}: oblouk zaoblení v pohledu nenalezen", lines[0]));
    } else {
      const d = f.distance;
      const lines = [`${cnt}${fmtDim(d)}×45°`];
      let placed = false;
      let found: string | null = null;
      for (const v of c.views) {
        const e = (v.ents ?? []).find((x) => x.t === "line" && !x.hidden && Math.abs(Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) - d * Math.SQRT2) < 0.02 && Math.abs(Math.abs(x.b[0] - x.a[0]) - Math.abs(x.b[1] - x.a[1])) < 0.02);
        if (!e || e.t !== "line") continue;
        found ??= v.key;
        const mid: Vec2 = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
        // nevejde-li se popis v tomto pohledu, zkusí se další s touž hranou; „nevešlo se“ jen jednou, když nikde
        placed = call(c, { key: `cham:${f.id}`, view: v.key, tip: mid, lines }, lines[0], true);
        if (placed) break;
      }
      if (!placed && found && !c.seen.has(`C:${lines.join("|")}`)) {
        c.skipped.push(tr("{0}: popis se nevešel čistě na list ({1})", lines[0], tr(VIEW_NAME[found] ?? found)));
        c.noRoom++;
        c.dropped.push(`cham:${f.id}`);
      } else if (!placed && !c.seen.has(`C:${lines.join("|")}`)) c.skipped.push(tr("{0}: sražení v pohledu nenalezeno", lines[0]));
    }
  }
}
