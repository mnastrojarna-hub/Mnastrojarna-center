/**
 * Smlouva operace jádra `clearance` (vlna 22, bod 6 – vůle a spojitá kontrola kolizí v pohybu): požadavek a odpověď bez
 * závislosti na OCCT, sdílené hlavním vláknem (cad/motion-clearance.ts) a jádrem (cad/clearance-kernel.ts).
 *
 * Sestava se posílá jednou (poloha 0 = umístění komponent v dokumentu); další polohy (`poses`) jsou jen umístění komponent nejvyšší
 * úrovně – listy podsestav se pohnou s nimi (tuhá podsestava, stejně jako v pohybové studii).
 */
import type { CadDoc, Placement, Vec3 } from "./types";
import type { SpinAxis, SpinRange } from "./w28pohyb/spin-proof";

/** umístění komponent nejvyšší úrovně (id → umístění); chybějící komponenta = umístění z dokumentu */
export type ClrPose = Record<string, Placement>;

/** dvojice komponent nejvyšší úrovně (id) */
export type ClrPair = { a: string; b: string };

export type ClrReq = {
  /** sestava v poloze 0 (geometrie dílů a umístění) */
  doc: CadDoc;
  /** další polohy (index 1…; `pose: 0` = dokument) */
  poses?: ClrPose[];
  /** místní obálky komponent nejvyšší úrovně (koule a kvádr ve vlastních souřadnicích komponenty) */
  local?: string[];
  /**
   * body obálky komponent pro mez posunu (vlna 24, kolo 11 – RES10-XD-SPOJITE): vrcholy sítí hrubé fáze, jsou-li v mezipaměti
   * jádra (nové sítě se kvůli tomu nepočítají), jinak rohy kvádrů listů
   */
  hull?: string[];
  /** osa rotačního tělesa komponenty (vlna 27 – w27hlaseni31/revolve-kernel.ts); null = natočení tvar mění */
  revolve?: string[];
  /** otáčí-li se B vůči A jen kolem osy `axis`: v jakém rozsahu natočení kolem `at` [rad] do sebe nezajedou (w28pohyb/spin-proof.ts) */
  spin?: (ClrPair & { axis: SpinAxis; at: number })[];
  /** nejmenší vzdálenost dvojice v poloze `pose`; nad `cutoff` stačí dolní mez z obálek (přesně se nepočítá) */
  dist?: (ClrPair & { pose: number; cutoff?: number })[];
  /**
   * spojitá kontrola úseku `from` → `to`: je-li vzájemný pohyb dvojice čistý posuv, nejmenší vzdálenost A od dráhy B
   * (B ∪ hranoly ploch B posunuté o vektor) – přesná nejmenší vůle po celé přímé dráze
   */
  sweep?: (ClrPair & {
    from: number;
    to: number;
    cutoff?: number;
    /** dvojice je na koncích úseku v dotyku (klouže po ploše) – rozhodne zmenšená dráha */
    touch?: boolean;
    /** dohledat polohu minima na dráze (zlomek `s` úseku) a body A a B v té poloze (vůle mezi kroky – kolo 6) */
    locate?: boolean;
  })[];
};

/**
 * Vzdálenost dvojice: `d` ≥ 0 (0 = dotyk nebo průnik), `exact` = přesně z jádra (false = jen dolní mez z obálek – vzdálenost je
 * nejméně `d`), `inside` = jedno těleso uvnitř druhého / průnik, body ve světě (`p1` na A, `p2` na B), cesty listů minima.
 */
export type ClrDist = { d: number; exact: boolean; inside?: boolean; p1?: Vec3; p2?: Vec3; aPath?: string[]; bPath?: string[] };
/** spojitá kontrola úseku: `ok` = vzájemný pohyb je čistý posuv a dráha se spočítala (jinak `d` nic neříká); `v` = vektor posuvu B vůči A (svět) */
export type ClrSweep = ClrDist & {
  ok: boolean;
  v?: Vec3;
  /** dotyk s dráhou: 0 = jen klouzání po ploše (dráha B zmenšeného o toleranci dotyku se A nedotkne), ∞ = B zajede do A */
  pen?: number;
  /** (`locate`) poloha minima na dráze: zlomek úseku 0…1; `p1`/`p2` jsou pak body A a B v té poloze (ne na hranolu dráhy) */
  s?: number;
};
/** místní obálka komponenty: kvádr a opsaná koule ve vlastních souřadnicích komponenty nejvyšší úrovně; null = bez tělesa */
export type ClrLocal = { box: [Vec3, Vec3]; c: Vec3; r: number } | null;

/**
 * body obálky komponenty: tělesa komponenty leží v konvexním obalu bodů `pts` (x, y, z po trojicích, vlastní souřadnice
 * komponenty nejvyšší úrovně) zvětšeném o `pad` [mm] (mez odchylky sítě + zaokrouhlení bodů do mřížky); null = bez tělesa
 */
export type ClrHull = { pts: number[]; pad: number } | null;

export type ClrRes = { local?: Record<string, ClrLocal>; dist?: ClrDist[]; sweep?: ClrSweep[]; hull?: Record<string, ClrHull>; revolve?: Record<string, ClrRevolve>; spin?: ClrSpin[] };
/** rozsah natočení bez průniku; null = nelze zaručit ani na začátku */
export type ClrSpin = { free: SpinRange | null };
/** osa rotačního tělesa ve vlastních souřadnicích komponenty: bod a jednotkový směr */
export type ClrRevolve = { c: Vec3; u: Vec3 } | null;
