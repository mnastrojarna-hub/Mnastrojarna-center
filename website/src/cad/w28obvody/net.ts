/** Vlna 28, LT28-04 – obvod jako seznam prvků mezi uzly (veličiny v SI). Bez závislosti na okně a příkazech. */
export type Source =
  | { k: "dc"; v: number }
  /** efektivní hodnota, kmitočet, fáze ve stupních (sinus), stejnosměrná složka */
  | { k: "sin"; rms: number; f: number; ph: number; off: number }
  | { k: "step"; v: number; t: number }
  | { k: "rect"; v: number; f: number; duty: number };
type Two = { name: string; a: string; b: string };
export type FuseType = "B" | "C" | "D" | "gG";
export type El =
  | (Two & { k: "U"; src: Source; r: number; l: number })
  | (Two & { k: "I"; src: Source })
  | (Two & { k: "R"; r: number })
  | (Two & { k: "L"; l: number; r: number; i0: number })
  | (Two & { k: "C"; c: number; v0: number })
  /** spotřebič ze štítku: činný příkon, napětí, účiník (R a L v sérii) */
  | (Two & { k: "Z"; p: number; u: number; cos: number })
  | (Two & { k: "S"; on: boolean; at: { t: number; on: boolean }[]; r: number })
  | (Two & { k: "F"; type: FuseType; In: number; r: number })
  /** délka v m (už násobená počtem žil ve smyčce), průřez v mm², teplota jádra °C, dovolený proud z tabulky uložení */
  | (Two & { k: "W"; len: number; S: number; mat: "Cu" | "Al"; T: number; Iz?: number })
  /** ideální transformátor: primár a–b, sekundár c–d, n = U primáru / U sekundáru */
  | (Two & { k: "T"; c: string; d: string; n: number })
  | (Two & { k: "M"; r: number; l: number; km: number; J: number; load: number; b0: number; nameplate?: { u: number; i: number } })
  /** asynchronní motor trojfázový: a, b, c = svorky U, V, W */
  | (Two & { k: "A"; c: string; p: number; u: number; i: number; w: number; cos: number; over?: number; start?: number; load: { nm: number } | { pct: number } });
export type Kind = El["k"];

/** prvek, který přidá nelineární člen (LT28-05: dioda, tranzistor): přičte f(x) a ∂f/∂x do soustavy A·x + f(x) = b */
export type Nonlinear = (x: Float64Array, addF: (row: number, f: number) => void, addJ: (row: number, col: number, g: number) => void) => void;

export type Net = {
  els: El[];
  ground: string;
  /** konec výpočtu v čase [s]; bez něj ustálený stav */
  time?: number;
  /** výpočet v čase začne z ustáleného stavu místo z klidu */
  steady?: boolean;
  /** dovolený úbytek napětí ve vedení [%] */
  drop?: number;
  /** uzel, ve kterém se posuzuje zkrat proti nule; nejdelší dovolený čas vypnutí [s] */
  short?: string;
  trip?: number;
  /** teplota okolí vodičů [°C] */
  ambient: number;
  nonlinear?: (index: (node: string) => number) => Nonlinear[];
};
/** chyba zadání: kde je, co je špatně a co s tím */
export class CircuitError extends Error {
  constructor(
    readonly where: string,
    readonly what: string,
    readonly fix: string,
  ) {
    super(`${where}: ${what}${fix ? ` – ${fix}` : ""}`);
    this.name = "CircuitError";
  }
}
export const nodesOf = (e: El): string[] => (e.k === "T" ? [e.a, e.b, e.c, e.d] : e.k === "A" ? [e.a, e.b, e.c] : [e.a, e.b]);
export const isAc = (e: El): e is El & { k: "U" | "I"; src: Extract<Source, { k: "sin" }> } => (e.k === "U" || e.k === "I") && e.src.k === "sin";

/** hodnota zdroje v čase t; úroveň skoku a obdélníku se čte v čase `seg` (střed úseku mezi skoky), takže na hraně není sporná */
export function sourceAt(s: Source, t: number, seg = t): number {
  if (s.k === "dc") return s.v;
  if (s.k === "sin") return s.off + s.rms * Math.SQRT2 * Math.sin(2 * Math.PI * s.f * t + (s.ph * Math.PI) / 180);
  if (s.k === "step") return seg >= s.t ? s.v : 0;
  return seg * s.f - Math.floor(seg * s.f) < s.duty ? s.v : 0;
}
export const sourceSize = (s: Source): number => (s.k === "sin" ? s.rms + Math.abs(s.off) : Math.abs(s.v));
