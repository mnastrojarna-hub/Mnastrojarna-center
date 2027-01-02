/**
 * Vlna 28, LT28-06 – zápis soustavy: prvky se jménem, které se odkazují jeden na druhý (`u`, `M.x`, `V.pa`). Vše v SI, úhly v rad.
 * Řízení, mechanika, tekutiny a obvody jsou v jednom seznamu a počítají se najednou. Vlastní výpočet odjinud (let letadla,
 * LT28-09 a 10) se připojí jako prvek `model`: čte signály, drží své stavy, vrací výstupy a může táhnout za tělesa.
 */
import type { Oil } from "../w28hydro/oil";
import type { HydRam, Power } from "../w28hydro/sim";
import type { Net } from "../w28obvody/net";
import type { CylSpec, Supply } from "../w28pneu/sim";

/** rozměr signálu; "" = neznámý (za regulátorem, přenosem) */
export type Dim = "" | "m" | "m/s" | "m/s2" | "rad" | "rad/s" | "rad/s2" | "N" | "Nm" | "Pa" | "V" | "A" | "s";
/** vstup prvku: jméno signálu, nebo číslo */
export type Arg = string | number;
export type Jump = { a: number; b: number; /** podmínka */ when?: string; /** čas ve stavu s */ after?: number };
/** těleso z otevřeného dílu: jméno a osa; číslo doplní `mass.ts` před výpočtem */
export type FromPart = { part: string; axis?: "x" | "y" | "z" };

/** vlastní model s vlastními stavy */
export interface Custom {
  /** počáteční stavy a jejich řád velikosti */
  y0: readonly number[];
  scale: readonly number[];
  /** řád stavů se nezmenšuje podle hrubého běhu: model má zlomy, které přísnější míra jen zdržuje */
  coarse?: boolean;
  outputs: readonly { key: string; dim: Dim }[];
  /** výstupy závisejí přímo na vstupech (ne jen na stavech); seznam = jen vyjmenované */
  direct?: boolean | readonly string[];
  out(t: number, y: ArrayLike<number>, u: ArrayLike<number>, to: Float64Array): void;
  rate(t: number, y: ArrayLike<number>, u: ArrayLike<number>, dy: Float64Array): void;
  /** hlídače: záporná hodnota = událost; `fire` smí změnit stav */
  guards?(t: number, y: ArrayLike<number>, u: ArrayLike<number>): number[];
  fire?(i: number, t: number, y: Float64Array, u: ArrayLike<number>): void;
  /** energie J uložená a výkon W dodaný zvenčí (bez práce sil na připojených tělesech); ztráta W */
  energy?(y: ArrayLike<number>): number;
  power?(t: number, y: ArrayLike<number>, u: ArrayLike<number>): { in: number; loss: number };
}

export type SignalEl =
  | { k: "const"; v: number; dim: Dim }
  | { k: "step"; v: number; from: number; t: number; dim: Dim }
  /** přímka z `from` na `v` za čas T od okamžiku t */
  | { k: "ramp"; v: number; from: number; T: number; t: number; dim: Dim }
  | { k: "sine"; a: number; f: number; off: number; ph: number; dim: Dim }
  /** body čas : hodnota, mezi nimi přímka */
  | { k: "series"; pts: readonly (readonly [number, number])[]; dim: Dim }
  /** hodnota zvenčí: mění se za běhu přes `Sim.set` */
  | { k: "input"; v: number; dim: Dim }
  | { k: "sum"; in: readonly { s: Arg; m: 1 | -1; /** rozměr čísla */ dim?: Dim }[] }
  | { k: "mul"; in: readonly Arg[] }
  | { k: "div"; a: Arg; b: Arg }
  | { k: "gain"; in: string; K: number; off: number }
  | { k: "func"; in: string; f: "abs" | "sqrt" | "sin" | "cos" | "square" | /** úhel do −180° až 180° */ "wrap" }
  | { k: "int"; in: string; y0: number; lo: number; hi: number }
  | { k: "der"; in: string; T: number }
  /** přenos: čitatel a jmenovatel od nejvyšší mocniny */
  | { k: "tf"; in: string; num: readonly number[]; den: readonly number[] }
  | { k: "limit"; in: string; lo: number; hi: number }
  | { k: "slew"; in: string; rate: number; /** časová konstanta, se kterou vstup dohání (servo); bez ní ho sleduje téměř přesně */ T?: number }
  | { k: "dead"; in: string; d: number }
  | { k: "play"; in: string; d: number }
  | { k: "delay"; in: string; T: number }
  | { k: "relay"; in: string; on: number; off: number; hi: number; lo: number }
  | { k: "table"; in: string; pts: readonly (readonly [number, number])[]; /** rozměr vstupu a výstupu, jsou-li zapsané */ xdim?: Dim; dim?: Dim }
  | { k: "map"; a: string; b: string; xs: readonly number[]; ys: readonly number[]; z: readonly (readonly number[])[] }
  | { k: "cmp"; a: string; op: ">" | "<"; b: Arg; /** rozměr čísla */ dim?: Dim }
  | { k: "and" | "or"; in: readonly string[] }
  | { k: "not"; in: string }
  | { k: "switch"; c: string; a: Arg; b: Arg }
  | { k: "latch"; set: string; reset: string }
  | { k: "timer"; in: string; T: number }
  | { k: "states"; from: number; jumps: readonly Jump[] }
  | { k: "pid"; in: string; P: number; I: number; D: number; Tf: number; lo: number; hi: number; /** perioda vzorkování s; bez ní spojitý */ Ts?: number }
  | { k: "hold"; in: string; Ts: number }
  /** číslicový přenos v z⁻¹: od nejnovějšího vzorku */
  | { k: "ztf"; in: string; num: readonly number[]; den: readonly number[]; Ts: number };

export type BodyEl = {
  k: "mass";
  rot: boolean;
  m: number;
  from?: FromPart;
  x0: number;
  v0: number;
  /** suché tření za pohybu a při rozjezdu, N nebo N·m */
  dry: number;
  hold: number;
  lo: number;
  hi: number;
  /** odskok od dorazu 0–1 */
  e: number;
  /** sklon dráhy v rad: kladný = poloha roste nahoru; jen posuv */
  tilt: number;
  /** pevně spojené s tělesem */
  on?: string;
};
export type MechEl =
  | BodyEl
  /** převod bez vůle: poloha = poloha `of` × r; m = hmota nebo moment setrvačnosti na tomto konci */
  | { k: "gear"; of: string; r: number; rot: boolean; m: number; dry: number; /** páka: platí pro malé natočení */ lever?: true }
  | { k: "spring"; a: string; b?: string; c: number; x0: number; pre: number }
  | { k: "damper"; a: string; b?: string; c: number; quad: boolean }
  /** pružný doraz: stlačuje se, když poloha (rozdíl poloh) přejde mez */
  | { k: "stopper"; a: string; b?: string; at: number; side: 1 | -1; c: number; d: number }
  | { k: "force"; on: string; v: Arg };
export type PlantEl =
  | { k: "circuit"; net: Net; /** řízené zdroje a spínače: jméno prvku → signál */ ctl: Readonly<Record<string, string>> }
  | { k: "motor"; net: Net; ctl: Readonly<Record<string, string>> }
  | { k: "hydro"; c: HydRam; s: Power; oil: Oil; u: string; x0: number; /** společné čerpadlo s jiným válcem */ with?: string }
  | { k: "pneu"; c: CylSpec; s: Supply; u: string; x0: number; /** proporcionální ventil */ prop: boolean; with?: string }
  | { k: "model"; in: readonly Arg[]; make: () => Custom };
export type El = { name: string } & (SignalEl | MechEl | PlantEl);

/** dovolená odchylka a přejezd; `rel` = poměrně ke změně od začátku */
export type Near = { v: number; rel: boolean };
export type Goal = { s: string; to: number; band: Near; by?: number; over?: Near };
export type Bound = { s: string; max?: number; min?: number };
export type Sys = {
  els: readonly El[];
  time: number;
  goals: readonly Goal[];
  bounds: readonly Bound[];
  /** co vykreslit; prázdné = vybere program */
  show: readonly string[];
};

/** chyba zadání: který prvek, co je špatně a co s tím */
export class SysError extends Error {
  constructor(
    readonly where: string,
    readonly what: string,
    readonly fix = "",
  ) {
    super(`${where ? `${where}: ` : ""}${what}${fix ? ` – ${fix}` : ""}`);
    this.name = "SysError";
  }
}
export const id = (s: string): string => s.toLowerCase();
/** rozměr polohy, rychlosti a zrychlení tělesa */
export const moveDim = (rot: boolean, key: "x" | "v" | "a"): Dim => ({ x: rot ? "rad" : "m", v: rot ? "rad/s" : "m/s", a: rot ? "rad/s2" : "m/s2" })[key] as Dim;
export const derived = (d: Dim): Dim => (({ m: "m/s", "m/s": "m/s2", rad: "rad/s", "rad/s": "rad/s2" }) as Partial<Record<Dim, Dim>>)[d] ?? "";
export const integrated = (d: Dim): Dim => (({ "m/s": "m", "m/s2": "m/s", "rad/s": "rad", "rad/s2": "rad/s" }) as Partial<Record<Dim, Dim>>)[d] ?? "";

/** rozměr síly pružiny, tlumiče, dorazu nebo zadané síly `jméno.F`: na otáčivém tělese moment, na posuvném síla */
export function pullDim(e: El, els: readonly El[]): Dim {
  const on = e.k === "force" ? e.on : e.k === "spring" || e.k === "damper" || e.k === "stopper" ? e.a : undefined;
  if (on === undefined) return "";
  const base = on.toLowerCase().split(".")[0];
  const b = els.find((q) => q.name.toLowerCase() === base);
  if (!b) return "";
  const rot = b.k === "mass" || b.k === "gear" ? b.rot : b.k === "motor" || b.k === "circuit";
  return rot ? "Nm" : "N";
}
