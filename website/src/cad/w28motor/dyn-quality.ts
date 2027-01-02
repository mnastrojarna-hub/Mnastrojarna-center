/**
 * KT28: kdy výsledku dynamiky věřit. Výpočet si krok u rychlého mechanismu dělí sám (motion-dynamic.ts `sub`); když ani nejjemnější
 * dělení nestačí nebo těleso mezi kroky přeskočilo do jiné polohy, výsledek NENÍ použitelný (⚠ motion.step-coarse, stav conflict).
 * Bez motorů se navíc hlídá energie: změna přes 5 % mimo dorazy znamená, že síly a rychlosti nesedí (⚠ motion.energy-drift).
 */
import type { DynResult } from "../motion-dynamic";
import type { MotionResult } from "../motion";
import { motorNum, type MotorNote } from "../motor-model";
import { tr } from "../i18n";

const DRIFT_MAX = 0.05;
/** zanedbatelná energie [J] – u klidového děje je i nepatrný rozdíl v procentech velký */
const REF_MIN = 1e-3;

export const dynCoarse = (res: MotionResult | null | undefined) => (res as DynResult | null | undefined)?.dynamic?.sub?.coarse ?? null;

export function dynQualityNotes(res: MotionResult | null | undefined): MotorNote[] {
  const d = (res as DynResult | null | undefined)?.dynamic;
  if (!d) return [];
  const c = d.sub?.coarse;
  const next = motorNum(d.dt / 10, 6); // desetina kroku v sekundách – tak ji bere příkaz „pohyb dynamika krok“
  if (c) {
    const args = [String(c.n), motorNum(c.t, 4), next];
    return [{ code: "motion.step-coarse", args, text: tr("výpočet dynamiky je od t = {1} s nespolehlivý: mechanismus se pohybuje na zvolený krok příliš rychle a těleso mohlo přeskočit do jiné polohy (kroků {0}) – výsledek nepoužívejte; zmenšete krok (pohyb dynamika krok {2}), sílu nebo dobu studie", ...args) }];
  }
  const e = d.energy;
  if (e.drift !== null && e.drift > DRIFT_MAX && (e.ref ?? e.kinMax) > REF_MIN) {
    const args = [motorNum(e.drift * 100, 1), next];
    // mechanismus vazby nedrží: menší krok nepomůže, příčina je v sestavě
    if (res?.conflictSteps) return [{ code: "motion.energy-drift", args, text: tr("energie dynamiky nesedí o {0} %, protože mechanismus nedrží vazby ({1} kroků) – výsledek nepoužívejte; menší krok nepomůže, nejdřív opravte vazby (sestava vazby)", args[0], res.conflictSteps) }];
    return [{ code: "motion.energy-drift", args, text: tr("energie dynamiky nesedí o {0} % – rychlosti a síly nejsou spolehlivé; zmenšete krok (pohyb dynamika krok {1})", ...args) }];
  }
  return [];
}
