/**
 * Vlna 28, MO28-08 – odhad únavy z největšího napětí (Shigley: Mechanical Engineering Design, kap. 6).
 *
 * Mez únavy = k · Rm hladké tyče × povrch × velikost × spolehlivost 99 %, střední napětí podle Goodmana, mezi 10³ cykly
 * (0,9 Rm) a mezí únavy přímka v logaritmických osách. Je to odhad pro návrh: nenahrazuje zkoušku ani posouzení normou.
 */
import type { Mech } from "./material";

export type SurfaceKind = "polished" | "ground" | "machined" | "rolled" | "forged";
/** součinitel povrchu a · Rm^b */
const SURFACE: Record<SurfaceKind, [number, number]> = { polished: [1, 0], ground: [1.58, -0.085], machined: [4.51, -0.265], rolled: [57.7, -0.718], forged: [272, -0.995] };
const RELIABILITY_99 = 0.814;
const F0 = 0.9;

export type FatigueIn = { /** největší redukované napětí MPa */ stress: number; /** střídavé (R = −1) nebo míjivé (0 → max) */ load: "pulsating" | "reversed"; /** tahové (true) nebo tlakové místo – tlak střední napětí nezhoršuje */ tension: boolean; surface: SurfaceKind; /** charakteristický průměr mm */ size: number };
export type Fatigue = { /** mez únavy dílu MPa */ limit: number; amp: number; mean: number; /** bezpečnost proti mezi únavy (Goodman) */ safety: number; /** odhad počtu cyklů; Infinity = pod mezí únavy */ cycles: number; /** počet cyklů, pro který mez platí */ at: number; endless: boolean };

export function sizeFactor(d: number): number {
  const x = Math.min(254, Math.max(2.79, d));
  return Math.min(1, x <= 51 ? 1.24 * x ** -0.107 : 1.51 * x ** -0.157);
}

export function fatigueOf(m: Pick<Mech, "rm" | "fatigue">, i: FatigueIn): Fatigue | null {
  const { rm, fatigue: f } = m;
  if (!rm || !f) return null;
  const [a, b] = SURFACE[i.surface];
  const limit = Math.min(f.cap, f.k * rm) * Math.min(1, a * rm ** b) * sizeFactor(i.size) * RELIABILITY_99;
  const amp = i.load === "reversed" ? i.stress : i.stress / 2;
  const mean = i.load === "reversed" || !i.tension ? 0 : i.stress / 2;
  const out = { limit, amp, mean, at: f.n, endless: f.endless, safety: 1 / (amp / limit + mean / rm) };
  if (mean >= rm) return { ...out, cycles: 0 };
  const eq = amp / (1 - mean / rm);
  if (eq <= limit) return { ...out, cycles: Infinity };
  const slope = Math.log10((F0 * rm) / limit) / (Math.log10(f.n) - 3);
  return { ...out, cycles: eq >= F0 * rm ? Math.min(1e3, 1e3 * ((F0 * rm) / eq) ** (1 / slope)) : 1e3 * ((F0 * rm) / eq) ** (1 / slope) };
}
