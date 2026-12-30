/**
 * SI28-03: tepelná vodivost a měrné teplo materiálů při 20 °C (EN 1993-1-2, EN 1999-1-2, EN 1561, EN 1563, EN 10088-1, datové listy).
 * Jsou to typické hodnoty třídy nebo značky; skutečná vodivost slitiny a tepelně zpracovaného dílu bývá o 5–15 % jiná.
 * Kde se značky jedné třídy liší několikrát (nástrojové oceli, titan), bere se jen známá značka – jinak program požádá o lambda=.
 */
import type { MassSource } from "../mass-model";
import { mechOf, type MechGiven } from "../w28pevnost/material";

export type HeatGiven = { /** W/(m·K) */ lambda?: number; /** J/(kg·K) */ c?: number };
export type Therm = { lambda: number; c: number; /** kg/m³ */ rho: number; name: string; cls: string; /** hodnoty zadal uživatel */ given: boolean; /** nad touto teplotou °C už hodnoty pro 20 °C neplatí */ warm: number; /** plast – měkne a teče */ soft: boolean };

/** třída → λ W/(m·K), c J/(kg·K), mez platnosti °C */
const CLASS: Record<string, [number, number, number]> = {
  ocel: [50, 470, 200],
  nerez: [15, 500, 300],
  hlinik: [160, 900, 100],
  mosaz: [120, 380, 150],
  med: [390, 385, 150],
  bronz: [60, 380, 150],
  litina: [48, 500, 200],
  zinek: [110, 420, 80],
  in718: [11.4, 435, 400],
  in625: [9.8, 410, 400],
  sklo: [1, 800, 150],
  pom: [0.31, 1470, 60],
  pa6: [0.28, 1700, 50],
  "pe-hd": [0.45, 1900, 45],
  pp: [0.22, 1700, 50],
  pvc: [0.17, 950, 45],
  pmma: [0.19, 1470, 50],
  pc: [0.2, 1200, 80],
  abs: [0.17, 1400, 60],
  pet: [0.28, 1100, 60],
};
/** značka → λ, c */
const GRADES: [RegExp, number, number][] = [
  [/^(csn)?12050|^c45|^1\.0503|^1\.1191/, 46, 470],
  [/^42crmo4|^1\.7225|^34crnimo6|^1\.6582|^30crnimo8|^1\.6580|^51crv4|^1\.8159/, 42, 470],
  [/^1\.2311|^40crmnmo7|^1\.2312|^1\.2738/, 34, 460],
  [/^1\.2343|^1\.2344|^x3[78]crmov51/, 25, 460],
  [/^1\.2379|^x153crmov12/, 20, 460],
  [/^1\.2842|^90mncrv8/, 33, 460],
  [/^1\.1730|^c45u/, 50, 470],
  [/^1\.4016|^1\.4021|^1\.4034|^1\.4112|^1\.4104|^1\.4305f/, 26, 460],
  [/^(enaw)?6082/, 175, 900],
  [/^(enaw)?6060/, 200, 900],
  [/^(enaw)?6061/, 167, 900],
  [/^(enaw)?7075/, 130, 960],
  [/^(enaw)?2024/, 121, 880],
  [/^(enaw)?5083/, 117, 900],
  [/^(enaw)?5754/, 135, 900],
  [/^(enaw)?1050/, 229, 900],
  [/^ti6al4v|^3\.7165|^3\.7164|^tigr(ade)?5/, 6.7, 530],
  [/^tigr(ade)?2|^3\.7035/, 21, 520],
  [/^(en)?gjl/, 48, 500],
  [/^(en)?gjs40015|^ggg40|^0\.7040/, 36, 515],
  [/^(en)?gjs5007|^ggg50|^0\.7050/, 35, 515],
  [/^(en)?gjs7002|^ggg70|^0\.7070/, 31, 515],
];
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s/_-]/g, "");

/** `lambda` nebo `c` neznámé = null; hustota se bere z dílu */
export function thermOf(d: MassSource, given: HeatGiven & MechGiven = {}): Therm | null {
  // z pevnosti se bere jen označení, třída a hustota – modul se dosadí, aby prošel i materiál bez něj
  const m = mechOf(d, { ...given, E: given.E ?? 1 });
  if (!m) return null;
  const c = plain(m.name);
  const g = GRADES.find(([re]) => re.test(c));
  const own = ["1.2311", "1.2343", "1.2738", "1.1730", "1.7131"].includes(m.cls) ? "ocel" : m.cls;
  const k = CLASS[own];
  // jiná nástrojová ocel: od 20 do 50 W/(m·K), typická hodnota by lhala
  const vague = own === "titan" || own === "hss" || /^1\.2\d{3}/.test(c) || m.cls === "1.2516";
  const lambda = given.lambda ?? g?.[1] ?? (vague ? undefined : k?.[0]);
  const cp = given.c ?? g?.[2] ?? (own === "hss" || own === "titan" ? { hss: 430, titan: 525 }[own] : k?.[1]) ?? (vague ? 460 : undefined);
  if (!lambda || !cp) return null;
  const soft = lambda < 0.6 && own !== "sklo";
  return { lambda, c: cp, rho: m.rho, name: m.name, cls: m.cls, given: given.lambda !== undefined, warm: k?.[2] ?? 200, soft };
}
