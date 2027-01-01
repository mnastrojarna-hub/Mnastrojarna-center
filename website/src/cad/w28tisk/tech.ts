/**
 * Vlna 28, 3T28-01 – technologie 3D tisku a výchozí hodnoty. Jsou to běžné dílenské předpoklady, ne údaje konkrétní tiskárny;
 * každý jde v příkazu i v okně přepsat a výsledek je vypisuje.
 */
export const TECHS = ["fff", "resin", "powder"] as const;
export type Tech = (typeof TECHS)[number];
export type Setup = {
  /** podložka a výška mm */ bed: [number, number, number];
  /** odstup od okraje podložky a mezi kusy mm */ edge: number; gap: number;
  /** výška vrstvy, šířka čáry mm */ layer: number; line: number;
  /** počet obvodových čar, výplň 0–1 */ walls: number; infill: number;
  /** nejmenší sklon stěny od vodorovné, který vyjde bez podpory ° */ angle: number;
  /** nejdelší most bez podpory mm */ bridge: number;
  /** nejtenčí stěna a nejmenší díra mm */ wall: number; hole: number;
  /** obvyklý přídavek na průměr díry mm (jen doporučení) */ advise: number;
  /** podíl materiálu v objemu podpor */ dense: number;
  density: number;
  /** rychlost čáry mm/s */ speed: number;
  /** čas navíc na vrstvu s */ pause: number;
  /** prášek: tuhnutí mm³/s */ melt: number;
};
export const SETUP: Record<Tech, Setup> = {
  fff: { bed: [220, 220, 250], edge: 5, gap: 5, layer: 0.2, line: 0.42, walls: 3, infill: 0.2, angle: 45, bridge: 10, wall: 0.8, hole: 2, advise: 0.2, dense: 0.15, density: 1.24, speed: 60, pause: 2, melt: 0 },
  resin: { bed: [140, 80, 160], edge: 3, gap: 3, layer: 0.05, line: 0, walls: 0, infill: 1, angle: 30, bridge: 0, wall: 0.5, hole: 0.5, advise: 0.1, dense: 0.1, density: 1.15, speed: 0, pause: 8, melt: 0 },
  powder: { bed: [200, 250, 300], edge: 10, gap: 5, layer: 0.1, line: 0, walls: 0, infill: 1, angle: 0, bridge: 0, wall: 0.8, hole: 1.5, advise: 0.2, dense: 0, density: 1, speed: 0, pause: 12, melt: 8 },
};
/** obecné plasty pro strunu, g/cm³ */
export const PLASTICS: Record<string, number> = { pla: 1.24, petg: 1.27, abs: 1.04, asa: 1.07, tpu: 1.21, pa: 1.14, pc: 1.2 };
