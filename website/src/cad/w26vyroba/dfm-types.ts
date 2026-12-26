/**
 * Vlna 26, AU26-11 – kontrola vyrobitelnosti dílu: typy, technologie, kontroly a výchozí meze.
 *
 * Tři oddělené kroky:
 *  1. `dfm-kernel.ts` (jádro, worker) vytáhne z tělesa fakta – válce, roviny, hrany, tloušťky, přístupnost. Na mezích nezávisí.
 *  2. `dfm-check.ts` (čistá funkce) porovná fakta s mezemi zvolené technologie. Změna meze tedy nic nepočítá znovu v jádře.
 *  3. `dfm-text.ts` nálezy popíše (co, kde, proč, návrh opravy) – stejně v panelu, konzoli, CLI i MCP.
 *
 * Nález je upozornění: nic neblokuje, nemění model ani stav předání. Výsledek nikdy neříká „vyrobitelné“, jen „kontrola
 * nenašla“ s výčtem, co se kontrolovalo; co kontrola určit neumí, vypíše zvlášť.
 */
import type { PartGeom } from "../drawing-dims-geom";
import type { MeasureCyl } from "../measure";
import type { Vec3 } from "../types";

export const DFM_TECHS = ["machining", "wire", "laser", "sheet", "print"] as const;
export type DfmTech = (typeof DFM_TECHS)[number];

export const DFM_CHECKS = [
  "hole.deep", "hole.small", "hole.edge", "corner.sharp", "corner.deep", "wall.thin", "thread.runout", "thread.deep", "face.hidden",
  "wire.shape", "wire.corner", "wire.start",
  "laser.shape", "laser.thick", "laser.hole", "laser.edge",
  "bend.radius", "bend.hole", "bend.flange",
  "print.wall", "print.hole", "print.overhang",
  "tolerance",
] as const;
export type DfmCheckId = (typeof DFM_CHECKS)[number];

/** co se u které technologie kontroluje (pořadí = pořadí výpisu) */
export const CHECKS_OF: Record<DfmTech, readonly DfmCheckId[]> = {
  machining: ["hole.deep", "hole.small", "hole.edge", "corner.sharp", "corner.deep", "wall.thin", "thread.runout", "thread.deep", "face.hidden", "tolerance"],
  wire: ["wire.shape", "wire.corner", "wire.start", "wall.thin", "tolerance"],
  laser: ["laser.shape", "laser.thick", "laser.hole", "laser.edge", "tolerance"],
  sheet: ["bend.radius", "bend.hole", "bend.flange", "laser.thick", "laser.hole", "laser.edge", "tolerance"],
  print: ["print.wall", "print.hole", "print.overhang", "face.hidden", "tolerance"],
};

/**
 * Výchozí meze. Zdůvodnění každé hodnoty je v návodu (kapitola „Kontrola vyrobitelnosti“). `unit`: x = násobek, mm, deg, it.
 * Meze jsou schválně mírné: kontrola má najít zjevné potíže, ne kárat běžný díl.
 */
export const DFM_LIMITS = {
  holeDepth: { def: 10, unit: "x", min: 1, max: 100, checks: ["hole.deep"] },
  holeMin: { def: 1, unit: "mm", min: 0.05, max: 50, checks: ["hole.small"] },
  holeEdge: { def: 0.25, unit: "x", min: 0, max: 5, checks: ["hole.edge"] },
  wallMin: { def: 1, unit: "mm", min: 0.05, max: 50, checks: ["wall.thin", "hole.edge"] },
  cornerDepth: { def: 6, unit: "x", min: 1, max: 50, checks: ["corner.deep"] },
  threadRunout: { def: 2.5, unit: "x", min: 0, max: 20, checks: ["thread.runout"] },
  threadDepth: { def: 4, unit: "x", min: 1, max: 20, checks: ["thread.deep"] },
  wireRadius: { def: 0.16, unit: "mm", min: 0.01, max: 5, checks: ["wire.corner"] },
  wireStart: { def: 1, unit: "mm", min: 0.1, max: 20, checks: ["wire.start"] },
  laserThick: { def: 25, unit: "mm", min: 0.5, max: 200, checks: ["laser.thick"] },
  laserHole: { def: 1, unit: "x", min: 0.05, max: 10, checks: ["laser.hole"] },
  laserEdge: { def: 1, unit: "x", min: 0, max: 10, checks: ["laser.edge"] },
  bendRadius: { def: 1, unit: "x", min: 0, max: 20, checks: ["bend.radius"] },
  bendHole: { def: 2, unit: "x", min: 0, max: 20, checks: ["bend.hole"] },
  bendFlange: { def: 4, unit: "x", min: 0, max: 30, checks: ["bend.flange"] },
  printWall: { def: 1, unit: "mm", min: 0.1, max: 50, checks: ["print.wall"] },
  printHole: { def: 2, unit: "mm", min: 0.1, max: 50, checks: ["print.hole"] },
  printAngle: { def: 45, unit: "deg", min: 0, max: 90, checks: ["print.overhang"] },
  itMachining: { def: 6, unit: "it", min: 1, max: 18, checks: ["tolerance"] },
  itWire: { def: 6, unit: "it", min: 1, max: 18, checks: ["tolerance"] },
  itLaser: { def: 13, unit: "it", min: 1, max: 18, checks: ["tolerance"] },
  itSheet: { def: 13, unit: "it", min: 1, max: 18, checks: ["tolerance"] },
  itPrint: { def: 13, unit: "it", min: 1, max: 18, checks: ["tolerance"] },
} as const satisfies Record<string, { def: number; unit: "x" | "mm" | "deg" | "it"; min: number; max: number; checks: readonly DfmCheckId[] }>;
export type DfmLimitKey = keyof typeof DFM_LIMITS;
export type DfmLimits = Record<DfmLimitKey, number>;
export const LIMIT_KEYS = Object.keys(DFM_LIMITS) as DfmLimitKey[];

/** meze s výchozími hodnotami; neplatná nebo cizí uložená hodnota se nepoužije */
export function limitsOf(over: Partial<Record<string, unknown>> | undefined | null): DfmLimits {
  const out = {} as DfmLimits;
  for (const k of LIMIT_KEYS) {
    const v = over?.[k];
    out[k] = typeof v === "number" && Number.isFinite(v) && v >= DFM_LIMITS[k].min && v <= DFM_LIMITS[k].max ? v : DFM_LIMITS[k].def;
  }
  return out;
}

/** meze, které se u technologie uplatní (panel ukazuje jen je) */
export const limitsOfTech = (t: DfmTech): DfmLimitKey[] =>
  LIMIT_KEYS.filter((k) => (k.startsWith("it") ? k.toLowerCase() === `it${t}` : (DFM_LIMITS[k].checks as readonly DfmCheckId[]).some((c) => CHECKS_OF[t].includes(c))) && !(k === "wallMin" && t !== "machining" && t !== "wire"));

/* ───────────────────────── fakta z jádra ───────────────────────── */

/** přímá hrana mezi dvěma plochami: `conv` 1 vypuklá, −1 vydutá, 0 hladký přechod */
export type DfmEdge = {
  i: number;
  faces: [number, number];
  conv: 1 | 0 | -1;
  a: Vec3;
  b: Vec3;
  len: number;
  /** vydutá hrana: jde vyrobit rotačním nástrojem, který přijede zvenku podél jedné z ploch (false = zůstane rádius) */
  open?: boolean;
  /** vydutá hrana v drážce otevřené do souosého otvoru (pero v náboji) – protahuje se / obráží */
  broach?: boolean;
  /** hladký přechod ohyb → rovina: dosah rovné části od hrany [mm] */
  reach?: number;
};
/** nejmenší tloušťka materiálu mezi dvěma plochami */
export type DfmThin = { a: number; b: number; t: number; at: Vec3 };
/** přístupnost plochy: 0 vidět zvenku, 1 jen zahnutým / T nástrojem, 2 z žádného směru */
export type DfmSight = 0 | 1 | 2;

export type DfmFacts = {
  geom: PartGeom;
  holes: MeasureCyl[];
  edges: DfmEdge[];
  thin: DfmThin[];
  sight: (DfmSight | null)[];
  /** částečné vnitřní válce (rohy kapes): dostupné jen podél vlastní osy */
  axial: number[];
  /** vzorový bod na ploše (kam ukázat) */
  at: (Vec3 | null)[];
  /** plochy vnitřních plášťů (uzavřené dutiny) */
  cavity: number[];
  solids: number;
  /** proč se část faktů nezjistila (`faces` = příliš mnoho ploch, `mesh` = síť selhala) */
  why?: "faces" | "mesh" | "empty";
  ms: number;
};

/* ───────────────────────── výsledek ───────────────────────── */

export type DfmFinding = {
  /** pořadí ve výpisu (N1, N2, …) */
  n: number;
  check: DfmCheckId;
  /** plochy modelu (index od 0) – klik v panelu je vybere */
  faces: number[];
  at: Vec3 | null;
  /** kolikrát se tentýž nález opakuje (stejné díry) */
  count: number;
  /** čísla a názvy do textu */
  v: Record<string, number | string>;
};
export type DfmState = "clean" | "found" | "undetermined" | "none";
/** `none` = díl nemá, co by se kontrolovalo (žádný závit); `why` = důvod neurčitelné části (i vedle nálezů) */
export type DfmCheckResult = { id: DfmCheckId; state: DfmState; n: number; why?: DfmWhy[] };
export type DfmWhy = { code: "freeform" | "faces" | "mesh" | "weld" | "thread-depth" | "thread-pos" | "thread-model" | "tol-size" | "sheet-t" | "bends" | "none-tol"; v?: string | number };
export type DfmReport = { tech: DfmTech; auto: boolean; limits: DfmLimits; checks: DfmCheckResult[]; findings: DfmFinding[] };
