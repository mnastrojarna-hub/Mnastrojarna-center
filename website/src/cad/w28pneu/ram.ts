/** Vlna 28, LT28-02 a LT28-03 – mechanika válce společná pro vzduch i olej: plochy, hmota, tíha, pružina, zátěž a tření. */
import { PATM } from "./air";
import type { Plant } from "./plant";

export const G = 9.80665;
export type Ram = {
  /** píst, pístnice, zdvih m */
  D: number;
  d: number;
  stroke: number;
  /** jednočinný: pružina tlačí zpět silou f0 (zasunuto) až f1 (vysunuto) N */
  spring?: { f0: number; f1: number; /** nezadaná, zvolil ji výpočet */ auto?: true };
  /** hmota na pístnici kg; vlastní hmota pístu a pístnice se připočte */
  mass?: number;
  /** sklon osy °: 90 = vysouvá nahoru */
  angle?: number;
  /** pracovní odpor N proti vysouvání (pull = proti zasouvání) */
  load?: { f: number; pull: boolean };
  /** tření N: suché za pohybu, při rozjezdu (bez zadání stejné) */
  friction?: { dry: number; start?: number; /** přírůstek s rychlostí N·s/m */ visc?: number };
};
export type Rub = { dry: number; start: number; visc: number };
export const area = (c: Pick<Ram, "D" | "d">): { a: number; b: number } => ({ a: (Math.PI * c.D ** 2) / 4, b: (Math.PI * (c.D ** 2 - c.d ** 2)) / 4 });
/** zadané tření, jinak odhad z plné síly pístu F: podíl za pohybu, při rozjezdu a přírůstek na každých 0,3 m/s */
export const rubOf = (c: Ram, F: number, part: readonly [number, number, number]): Rub =>
  c.friction ? { dry: c.friction.dry, start: c.friction.start ?? c.friction.dry, visc: c.friction.visc ?? 0 } : { dry: part[0] * F, start: part[1] * F, visc: (part[2] * F) / 0.3 };
export const weightOf = (c: Ram, m: number): number => m * G * Math.sin(((c.angle ?? 0) * Math.PI) / 180);

/** píst s hmotou `m` v soustavě; `kf` násobí tření. Okolní tlak působí na pístnici, u jednočinného na celou druhou stranu. */
export function addRam(net: Plant, c: Ram, m: number, fr: Rub, x0: number, kf = 1): { slide: number; extra: (x: number) => number } {
  const { a: A, b: B } = area(c);
  const pushed = c.load && !c.load.pull ? c.load.f : 0;
  const pulled = c.load?.pull ? c.load.f : 0;
  const weight = weightOf(c, m);
  const sp = c.spring;
  const atmos = -PATM * (sp ? A : A - B);
  const extra = (x: number): number => atmos - weight - (sp ? sp.f0 + ((sp.f1 - sp.f0) * x) / c.stroke : 0);
  const slide = net.slide(
    { m, stroke: c.stroke, slideOut: pushed + kf * fr.dry, slideIn: pulled + kf * fr.dry, holdOut: pushed + kf * fr.start, holdIn: pulled + kf * fr.start, visc: kf * fr.visc },
    x0,
    extra,
  );
  return { slide, extra };
}
/** síla, kterou musí tlak v komoře dát při rozjezdu N */
export function needForce(c: Ram, m: number, fr: Rub, way: "out" | "in"): number {
  const w = weightOf(c, m);
  return Math.max(0, way === "out" ? fr.start + w + (c.load && !c.load.pull ? c.load.f : 0) + (c.spring?.f0 ?? 0) : fr.start - w + (c.load?.pull ? c.load.f : 0));
}
