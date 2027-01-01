/**
 * Vlna 28, LT28-09 – zadání letadla pro let. TOTO JE ROZHRANÍ pro drak a součinitele (LT28-07, 08): kdo umí vyplnit `Plane`, může letět.
 *
 * Osy zadání jsou stejné jako u draku: X dozadu od přídě, Y doprava, Z nahoru; tady v metrech, kg, radiánech.
 * - `mass`: letadlo bez paliva v nádržích; `I` = kg·m² k jeho těžišti v pořadí xx, yy, zz, xy, xz, yz (deviační ∫xy dm) – přesně
 *   to, co vrací `weigh()` draku, jen těžiště v metrech. Palivo patří do `tanks`, ubývá a posouvá těžiště.
 * - `aero`: součinitele celého letadla ke vztažnému bodu `ref`, jedna sada pro každé Machovo číslo; mezi nimi se prokládá.
 * - Kladná výchylka = odtoková hrana dolů (výškovka, klapky, pravé křidélko), směrovka odtokovou hranou doleva – jako u draku.
 */
import { tr } from "../i18n";
import type { EngineIn } from "../w28stroje/engine";

export type V3 = [number, number, number];
/**
 * Součinitel = síla nebo moment + na čem závisí. Síly CL vztlak, CD odpor, CY boční (v osách proudu, CY po Y letadla); momenty Cl
 * klonivý (+ doprava dolů), Cm klopivý (+ příď nahoru), Cn zatáčivý (+ příď doprava). Přípony: `0` při nulovém úhlu náběhu,
 * `a` na rad úhlu náběhu, `b` na rad vybočení (+ vítr zprava), `q` `ad` na q·c/2V a α̇·c/2V, `p` `r` na p·b/2V a r·b/2V, `M` na
 * jednotku Machova čísla kolem M sady, `de da dr df ds` na rad výškovky, křidélek, směrovky, klapek a rušičů.
 * Odpor: CD0 + CDk·CL² + CDk1·CL + CDa·α + CDM + CDbb·β² + příspěvky výchylek (v absolutní hodnotě) + CDg s podvozkem dole.
 */
export const COEFS = [
  "CL0", "CLa", "CLad", "CLq", "CLM", "CLde", "CLdf", "CLds",
  "CD0", "CDk", "CDk1", "CDa", "CDM", "CDbb", "CDde", "CDdf", "CDds", "CDg",
  "Cm0", "Cma", "Cmad", "Cmq", "CmM", "Cmde", "Cmdf", "Cmds", "Cmg",
  "CYb", "CYp", "CYr", "CYda", "CYdr",
  "Clb", "Clp", "Clr", "Clda", "Cldr",
  "Cnb", "Cnp", "Cnr", "Cnda", "Cndr",
] as const;
export type Coef = (typeof COEFS)[number];
export type AeroPoint = {
  M: number;
  /** úhel náběhu, ve kterém sada platí; nad ním vztlak dál neroste (odtržení) */
  alpha: readonly [number, number];
  c: Partial<Record<Coef, number>>;
  /** součinitele, které se mění s úhlem náběhu: hodnoty v úhlech `a` (rad, vzestupně), mezi nimi přímkou; přednost před `c` */
  tab?: { a: readonly number[]; c: Partial<Record<Coef, readonly number[]>> };
};
export type Aero = {
  S: number;
  b: number;
  /** střední aerodynamická tětiva */
  c: number;
  /** vztažný bod momentů */
  ref: V3;
  /** natočení os, ve kterých jsou součinitele momentů Cl, Cn a rychlosti p, r: 0 = osy letadla, jinak úhel náběhu stabilitních os */
  axes: number;
  sets: readonly AeroPoint[];
  /** největší vybočení, pro které součinitele platí */
  beta: number;
  /** největší výchylka kormidel a klapek rad, pro kterou platí */
  defl?: number;
  /** kritické Machovo číslo = [0] − [1]·|CL|; nad ním vlnový odpor, který součinitele nemají */
  korn?: readonly [number, number];
  /** součinitele neznají odpor vysunutých klapek a podvozku */
  clean?: boolean;
  /** poměrná nejistota součinitelů (0,1 = ±10 %); co chybí, má výchozí hodnotu `UNSURE` v spread.ts */
  unsure?: Partial<Record<Coef, number>>;
};
export type CtrlId = "e" | "a" | "r" | "f" | "s";
export type Ctrl = { min: number; max: number; /** rychlost přestavení rad/s */ rate: number };
export type Engine = {
  at: V3;
  /** `fan` proudový dvouproudový, `prop` vrtule, `plain` stálý tah */
  kind: "fan" | "prop" | "plain";
  /** tah na místě u hladiny moře N */
  T0: number;
  /** vrtule: výkon W a účinnost */
  P?: number;
  eta?: number;
  /** podíl tahu na volnoběh, časová konstanta s a největší změna podílu za sekundu */
  idle: number;
  tau: number;
  rate: number;
  /** spotřeba: proudový a stálý kg/(N·s) na místě u hladiny moře, vrtule kg/J */
  sfc: number;
  /** dvouproudový motor zadaný strojem: tah, spotřeba a otáčky jdou z oběhu, T0, idle a sfc jsou jeho hodnoty na místě */
  cycle?: EngineIn;
};
export type Tank = { at: V3; kg: number };
/** noha podvozku: `at` = spodek kola při úplném vysunutí */
export type Leg = { at: V3; stroke: number; k: number; c: number; brake: boolean; steer: boolean };
/** odkud je údaj: změřený model, výpočet z modelu, zadaný, nebo odhad programu */
export type Source = { key: "mass" | "inertia" | "fuel" | "wing" | "coef" | "drag" | "controls" | "engine" | "legs"; how: "model" | "calc" | "given" | "estimate"; text: string };
export type Plane = {
  name: string;
  /** u letadla z draku: odkud který údaj je */
  from?: readonly Source[];
  mass: { m: number; cog: V3; I: readonly [number, number, number, number, number, number] };
  /** vyprazdňují se v pořadí zápisu; dvojice se stejným číslem `pair` současně */
  tanks: readonly (Tank & { pair?: number })[];
  aero: Aero;
  ctrls: Partial<Record<CtrlId, Ctrl>>;
  engines: readonly Engine[];
  gear: readonly Leg[];
};
/** sada se změněnými součiniteli; zadaná hodnota platí ve všech úhlech náběhu */
export function withCoef(s: AeroPoint, c: AeroPoint["c"]): AeroPoint {
  const tab = s.tab && { a: s.tab.a, c: Object.fromEntries(Object.entries(s.tab.c).filter(([k]) => !(k in c))) };
  return { ...s, c: { ...s.c, ...c }, ...(tab ? { tab } : {}) };
}
/** sada, ve které je jeden součinitel `f`krát větší */
export function scaleCoef(s: AeroPoint, k: Coef, f: number): AeroPoint {
  const t = s.tab?.c[k];
  return { ...s, c: { ...s.c, [k]: (s.c[k] ?? 0) * f }, ...(t ? { tab: { a: s.tab!.a, c: { ...s.tab!.c, [k]: t.map((v) => v * f) } } } : {}) };
}
export const RAD = Math.PI / 180;
export class FlightError extends Error {
  constructor(readonly what: string, readonly fix = "") {
    super(`${tr("let")}: ${what}${fix ? ` – ${fix}` : ""}`);
    this.name = "FlightError";
  }
}

/** hmotnost, těžiště a tenzor v osách zadání po spálení `burned` kg */
export type Load = { m: number; cog: V3; I: [number, number, number, number, number, number]; fuel: number };
export function loadAt(p: Plane, burned: number): Load {
  const left = p.tanks.map((t) => t.kg);
  let rest = Math.max(0, burned);
  for (let i = 0; i < left.length && rest > 0; ) {
    // společně vyprazdňovaná skupina
    let j = i + 1;
    while (j < left.length && p.tanks[i].pair !== undefined && p.tanks[j].pair === p.tanks[i].pair) j++;
    const all = left.slice(i, j).reduce((a, b) => a + b, 0);
    const k = all > 0 ? Math.max(0, 1 - rest / all) : 0;
    for (let q = i; q < j; q++) left[q] *= k;
    rest -= all;
    i = j;
  }
  const fuel = left.reduce((a, b) => a + b, 0);
  const m = p.mass.m + fuel;
  const cog = [0, 1, 2].map((k) => (p.mass.m * p.mass.cog[k] + p.tanks.reduce((s, t, i) => s + left[i] * t.at[k], 0)) / m) as V3;
  const I: Load["I"] = [...p.mass.I];
  const add = (kg: number, at: V3) => {
    const [x, y, z] = [at[0] - cog[0], at[1] - cog[1], at[2] - cog[2]];
    I[0] += kg * (y * y + z * z);
    I[1] += kg * (x * x + z * z);
    I[2] += kg * (x * x + y * y);
    I[3] += kg * x * y;
    I[4] += kg * x * z;
    I[5] += kg * y * z;
  };
  add(p.mass.m, p.mass.cog);
  p.tanks.forEach((t, i) => add(left[i], t.at));
  return { m, cog, I, fuel };
}

/** co je v zadání špatně, než se začne počítat */
export function checkPlane(p: Plane): void {
  const bad = (what: string, fix = ""): never => {
    throw new FlightError(what, fix);
  };
  const { aero: a, mass: q } = p;
  if (!(q.m > 0)) bad(tr("hmotnost musí být větší než nula"));
  if (!(a.S > 0 && a.b > 0 && a.c > 0)) bad(tr("plocha, rozpětí a tětiva křídla musí být větší než nula"));
  const [x, y, z, xy, xz, yz] = q.I;
  const det = x * (y * z - yz * yz) - xy * (xy * z + yz * xz) - xz * (xy * yz + y * xz);
  if (!(x > 0 && y > 0 && z > 0 && x * y > xy * xy && det > 0)) bad(tr("momenty setrvačnosti nedávají skutečné těleso"), tr("zkontroluj Ixx, Iyy, Izz a deviační momenty"));
  if (x + y < z * 0.999 || y + z < x * 0.999 || x + z < y * 0.999) bad(tr("momenty setrvačnosti nedávají skutečné těleso: součet dvou musí být větší než třetí"));
  if (!a.sets.length) bad(tr("chybí součinitele letadla"), tr("napiš třeba: součinitele CL0 0.3 CLa 5.5 CD0 0.02 CDk 0.045 Cma -1.2"));
  for (let i = 1; i < a.sets.length; i++) if (!(a.sets[i].M > a.sets[i - 1].M)) bad(tr("sady součinitelů musí jít podle Machova čísla vzestupně a neopakovat se"));
  for (const s of a.sets) {
    if (!(s.alpha[1] > s.alpha[0])) bad(tr("rozsah úhlu náběhu je obráceně"));
    if (s.tab && (s.tab.a.length < 2 || s.tab.a.length !== a.sets[0].tab?.a.length || s.tab.a.some((v, i) => v !== a.sets[0].tab!.a[i]))) bad(tr("sady součinitelů musí mít stejné úhly náběhu"));
    if (s.M >= 1) bad(tr("nadzvukový let program nepočítá"));
  }
}
