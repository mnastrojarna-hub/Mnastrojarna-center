/** Vlna 28, LT28-04 – obvod jako seznam prvků mezi uzly (veličiny v SI). Bez závislosti na okně a příkazech. */
export type Source =
  | { k: "dc"; v: number }
  /** efektivní hodnota, kmitočet, fáze ve stupních (sinus), stejnosměrná složka */
  | { k: "sin"; rms: number; f: number; ph: number; off: number }
  | { k: "step"; v: number; t: number }
  | { k: "rect"; v: number; f: number; duty: number; /** posunutí náběžné hrany [s] */ t0?: number };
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
  | (Two & { k: "A"; c: string; p: number; u: number; i: number; w: number; cos: number; over?: number; start?: number; load: { nm: number } | { pct: number } })
  // ── elektronika (LT28-05)
  /** dioda a = anoda, b = katoda; `bv` = průraz (Zenerova): napětí, proud a dynamický odpor v tom bodě */
  | (Two & Limits & { k: "D"; is: number; n: number; rs: number; bv?: { v: number; i: number; r: number }; led?: boolean })
  /** bipolární tranzistor a = kolektor, b = báze, c = emitor; pol 1 = NPN, −1 = PNP; va = Earlyho napětí */
  | (Two & Limits & { k: "Q"; c: string; pol: 1 | -1; is: number; bf: number; br: number; va: number })
  /** MOSFET a = D, b = G, c = S; pol 1 = N, −1 = P; i = k/2·(Ugs − Uth)² */
  | (Two & Limits & { k: "N"; c: string; pol: 1 | -1; vth: number; kp: number; lam: number })
  /** zesilovač nebo komparátor a = +, b = −, c = výstup (proti zemi) */
  | (Two & { k: "O"; c: string; gain: number; lo: number; hi: number; gbw: number; sr: number; ro: number; cmp?: boolean })
  /** číslicový blok: vstupy s prahem, výstupy jako zdroje s odporem; a = první výstup, b = zem */
  | (Two & { k: "X"; fn: Fn; ins: string[]; outs: string[]; hi: number; lo: number; tp: number; ro: number; mod?: number; time?: number; bits?: number; ts?: number; pid?: { sp: number | string; kp: number; ti: number; td: number } });
/** dovolený proud a ztrátový výkon součástky */
type Limits = { imax?: number; pmax?: number };
export type Gate = "and" | "or" | "nand" | "nor" | "xor" | "xnor" | "not" | "buf";
export type Fn = Gate | "dko" | "jkko" | "rsko" | "tko" | "count" | "ton" | "tof" | "tp" | "ad" | "da" | "pid" | "out";
/** podmínka programu: součet součinů porovnání; `of` = uzel, `t` (čas ve stavu), nebo převodník */
export type Test = { of: string; op: "<" | ">" | "<=" | ">=" | "="; v: number };
export type Program = { ts: number; states: { name: string; set: [string, number][] }[]; moves: { from: string; to: string; when: Test[][] }[] };
export type Kind = El["k"];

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
  /** frekvenční charakteristika: od, do [Hz], výstupní uzel, vstupní zdroj */
  sweep?: { from: number; to: number; out?: string; src?: string };
  program?: Program;
  /** co zápis převedl sám (snímače), pro výpis předpokladů */
  info?: string[];
  /** kapacita spojů uzlů polovodičů k zemi [F]; přidá se, když se obvod bez ní překlápí nekonečně rychle */
  stray?: number;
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
export const nodesOf = (e: El): string[] => (e.k === "T" ? [e.a, e.b, e.c, e.d] : e.k === "X" ? [...e.ins, ...e.outs] : e.k === "A" || e.k === "Q" || e.k === "N" || e.k === "O" ? [e.a, e.b, e.c] : [e.a, e.b]);
/** součástky s křivou charakteristikou – řeší je Newtonova metoda */
export const isCurved = (e: El): e is Extract<El, { k: "D" | "Q" | "N" | "O" }> => e.k === "D" || e.k === "Q" || e.k === "N" || e.k === "O";
export const isLogic = (e: El): e is Extract<El, { k: "X" }> => e.k === "X";
/** dodává energii do obvodu (zesilovače a číslicové bloky ze svého napájení, které se nekreslí) */
export const feeds = (k: Kind): boolean => k === "U" || k === "I" || k === "O" || k === "X";
export const isAc = (e: El): e is El & { k: "U" | "I"; src: Extract<Source, { k: "sin" }> } => (e.k === "U" || e.k === "I") && e.src.k === "sin";

/** hodnota zdroje v čase t; úroveň skoku a obdélníku se čte v čase `seg` (střed úseku mezi skoky), takže na hraně není sporná */
export function sourceAt(s: Source, t: number, seg = t): number {
  if (s.k === "dc") return s.v;
  if (s.k === "sin") return s.off + s.rms * Math.SQRT2 * Math.sin(2 * Math.PI * s.f * t + (s.ph * Math.PI) / 180);
  if (s.k === "step") return seg >= s.t ? s.v : 0;
  const u = (seg - (s.t0 ?? 0)) * s.f;
  return u - Math.floor(u) < s.duty ? s.v : 0;
}
export const sourceSize = (s: Source): number => (s.k === "sin" ? s.rms + Math.abs(s.off) : Math.abs(s.v));
