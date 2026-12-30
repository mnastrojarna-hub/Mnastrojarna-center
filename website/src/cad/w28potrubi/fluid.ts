/**
 * Vlna 28, SI28-02 – vlastnosti kapalin a plynů pro výpočet potrubí a hydrauliky. Jednotky SI (kg/m³, Pa·s, Pa), teplota °C.
 *
 * Voda: hustota Kell 1975, viskozita IAPWS 2008 (kapalná voda při 0,1 MPa), tlak páry Wagner a Pruß 1993. Olej: jmenovitá viskozita
 * při 40 °C je dána třídou (ISO 3448), závislost na teplotě podle Walthera (ASTM D341) pro viskozitní index asi 100. Vzduch:
 * ideální plyn, viskozita Sutherland. Co není v rozsahu platnosti, skončí chybou, ne odhadem.
 */
import { tr } from "../i18n";

export type FluidSpec =
  | { kind: "water" | "air"; t?: number }
  | { kind: "oil"; vg?: number; t?: number }
  /** vlastní kapalina: hustota a viskozita dynamická (mu) nebo kinematická (nu, m²/s) */
  | { kind: "liquid"; t?: number; rho?: number; mu?: number; nu?: number }
  /** vlastní plyn: molární hmotnost g/mol */
  | { kind: "gas"; t?: number; M?: number; mu?: number };

export type Fluid = {
  name: string;
  t: number;
  /** měrná plynová konstanta J/(kg·K) – jen plyn; hustota plynu závisí na tlaku */
  R?: number;
  /** hustota kapaliny kg/m³ (plyn: při 1,01325 bar) */
  rho: number;
  mu: number;
  /** poměr měrných tepel – rychlost zvuku */
  kappa?: number;
  /** tlak nasycených par Pa; chybí = neznámý */
  pv?: number;
  /** doporučená největší rychlost m/s: sání a ostatní potrubí */
  vmax: [number, number];
  /** co program doplnil sám – vypíše se */
  notes: string[];
};

export const PATM = 101_325;
export const G = 9.80665;
const K0 = 273.15;
/** typické viskozity oleje HM / HLP při 100 °C [mm²/s] podle třídy ISO VG (viskozitní index asi 100) */
const VG100: Record<number, number> = { 10: 2.6, 15: 3.4, 22: 4.3, 32: 5.4, 46: 6.8, 68: 8.7, 100: 11.2, 150: 14.8, 220: 19.0, 320: 24.0, 460: 30.5 };
export const VG = Object.keys(VG100).map(Number);

const bad = (s: string): never => {
  throw new Error(s);
};

export function waterRho(t: number): number {
  return (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2 - 46.170461e-6 * t ** 3 + 105.56302e-9 * t ** 4 - 280.54253e-12 * t ** 5) / (1 + 16.87985e-3 * t);
}
export function waterMu(t: number): number {
  const x = (t + K0) / 300;
  return 1e-6 * (280.68 * x ** -1.9 + 511.45 * x ** -7.7 + 61.131 * x ** -19.6 + 0.45903 * x ** -40);
}
export function waterPv(t: number): number {
  const T = t + K0;
  const v = 1 - T / 647.096;
  return 22.064e6 * Math.exp((647.096 / T) * (-7.85951783 * v + 1.84408259 * v ** 1.5 - 11.7866497 * v ** 3 + 22.6807411 * v ** 3.5 - 15.9618719 * v ** 4 + 1.80122502 * v ** 7.5));
}
/** kinematická viskozita oleje [mm²/s] */
export function oilNu(vg: number, t: number): number {
  const w = (v: number) => Math.log10(Math.log10(v + 0.7));
  const [x40, x100] = [Math.log10(40 + K0), Math.log10(100 + K0)];
  const m = (w(vg) - w(VG100[vg])) / (x100 - x40);
  return 10 ** (10 ** (w(vg) - m * (Math.log10(t + K0) - x40))) - 0.7;
}

export function fluidOf(s: FluidSpec): Fluid {
  const notes: string[] = [];
  const temp = (def: number, lo: number, hi: number): number => {
    if (s.t === undefined) notes.push(tr("teplota nezadána, počítá se s {0} °C", def));
    const t = s.t ?? def;
    if (t < lo || t > hi) bad(tr("potrubí: vlastnosti „{0}“ program zná od {1} do {2} °C", label(s), lo, hi));
    return t;
  };
  switch (s.kind) {
    case "water": {
      const t = temp(20, 0, 100);
      return { name: label(s), t, rho: waterRho(t), mu: waterMu(t), pv: waterPv(t), vmax: [1.5, 3], notes };
    }
    case "oil": {
      const vg = s.vg ?? bad(tr("potrubí: u oleje chybí třída viskozity – např. olej 46 (ISO VG {0})", VG.join(", ")));
      if (!VG100[vg]) bad(tr("potrubí: olej ISO VG {0} program nezná – má {1}", vg, VG.join(", ")));
      const t = temp(40, -10, 120);
      const rho = 870 * (1 - 0.00065 * (t - 15));
      notes.push(tr("olej: běžný hydraulický olej s viskozitním indexem 100 a hustotou 870 kg/m³ při 15 °C; přesné hodnoty jsou v listu výrobce"));
      return { name: label(s), t, rho, mu: oilNu(vg, t) * 1e-6 * rho, vmax: [1.2, 5], notes };
    }
    case "air": {
      const t = temp(20, -50, 300);
      const T = t + K0;
      const R = 287.05;
      return { name: label(s), t, R, rho: PATM / (R * T), mu: (1.458e-6 * T ** 1.5) / (T + 110.4), kappa: 1.4, vmax: [15, 15], notes };
    }
    case "liquid": {
      const rho = s.rho ?? bad(tr("potrubí: vlastní kapalina potřebuje hustotu (hustota 1100)"));
      const mu = s.mu ?? (s.nu !== undefined ? s.nu * rho : bad(tr("potrubí: vlastní kapalina potřebuje viskozitu (viskozita 5 cP nebo 5 mm2/s)")));
      return { name: label(s), t: s.t ?? NaN, rho, mu, vmax: [1.5, 3], notes };
    }
    case "gas": {
      const M = s.M ?? bad(tr("potrubí: vlastní plyn potřebuje molární hmotnost (molární 28 v g/mol)"));
      const mu = s.mu ?? bad(tr("potrubí: vlastní plyn potřebuje viskozitu (viskozita 0.0176 cP)"));
      const t = temp(20, -50, 300);
      const R = 8314.46 / M;
      return { name: label(s), t, R, rho: PATM / (R * (t + K0)), mu, kappa: 1.3, vmax: [15, 15], notes };
    }
  }
}
export function label(s: FluidSpec): string {
  return s.kind === "water" ? tr("voda") : s.kind === "air" ? tr("vzduch") : s.kind === "oil" ? tr("olej ISO VG {0}", s.vg ?? "?") : s.kind === "gas" ? tr("vlastní plyn") : tr("vlastní kapalina");
}
/** hustota při absolutním tlaku */
export const rhoAt = (f: Fluid, pabs: number): number => (f.R ? pabs / (f.R * (f.t + K0)) : f.rho);
export const soundOf = (f: Fluid): number => (f.R ? Math.sqrt((f.kappa ?? 1.4) * f.R * (f.t + K0)) : Infinity);
