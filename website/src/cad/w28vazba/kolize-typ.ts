/** ZV28-05: proč se dva díly kříží a co s tím – tvar odpovědi jádra (`clashAdvice`), čistě data. */
import type { Vec3 } from "../types";

/** nejspíš příčina; `args` jsou čísla do věty (mm, °) v pořadí podle kolize-text.ts */
export type ClashCause =
  | "duplicate" // tentýž díl dvakrát na stejném místě
  | "gear" // ozubená kola blíž, než je součet roztečných poloměrů
  | "head" // hlava nemá zahloubení
  | "oversize" // hřídel větší než díra
  | "bottom" // dřík delší než slepá díra
  | "offaxis" // hřídel a díra mají osy vedle sebe
  | "nohole" // v dílu díra pro hřídel chybí
  | "turned" // díl pootočený o pár stupňů
  | "inside" // díl celý uvnitř druhého
  | "small" // přesah pod 0,1 mm
  | "pushed"; // zasunutý díl

/** plocha dílu, která se průniku dotýká: číslo jako v `sestava plochy` (F12; 0 = neznámé), druh a rozměr nebo směr ve světě */
export type ClashFace = { n: number; kind: "plane" | "cylinder"; dir?: Vec3; d?: number; bore?: boolean };

/** rada, kterou jádro přepočítalo: po provedení se dvojice neprotíná; `comp` = cesta komponenty */
export type ClashFix =
  | { kind: "move"; comp: string[]; by: Vec3 }
  | { kind: "turn"; comp: string[]; rotation: Vec3; by?: Vec3 }
  | { kind: "remove"; comp: string[] }
  /** vrtání v souřadnicích dílu `comp` od bodu `at` směrem `dir` do hloubky `depth` */
  | { kind: "hole"; comp: string[]; d: number; depth: number; at: Vec3; dir: Vec3 };

export type ClashAdvice = {
  aPath: string[];
  bPath: string[];
  cause: ClashCause;
  args: number[];
  facesA: ClashFace[];
  facesB: ClashFace[];
  /** nejkratší cesta ven [mm] (posun, který dvojici opravdu rozdělí); chybí = nenašla se */
  out?: number;
  /** ověřené rady: první doporučená; prázdné = žádná vyzkoušená kolizi neodstranila */
  fixes: ClashFix[];
  /** po radě by díl narazil do těchto dílů (cesty) */
  hits?: string[][];
};
