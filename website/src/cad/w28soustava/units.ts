/** Vlna 28, LT28-06 – čísla s jednotkou v zápisu soustavy a převod výsledků do jednotek, ve kterých je strojař čte. */
import { n3 } from "../w28potrubi/text";
import type { Dim } from "./model";

export type Kind = Dim | "Hz" | "%" | "kg" | "J" | "k" | "kt" | "c" | "c2" | "ct" | "1";
/** rozměr signálu; tuhost, tlumení, hmotnost a poměr signálem nejsou */
export const signalDim = (k: Kind | undefined): Dim => (k && !["Hz", "%", "kg", "J", "k", "kt", "c", "c2", "ct", "1"].includes(k) ? (k as Dim) : "");
const T: Record<string, [number, Kind]> = {
  m: [1, "m"], mm: [1e-3, "m"], cm: [1e-2, "m"], km: [1e3, "m"], "µm": [1e-6, "m"], "μm": [1e-6, "m"], um: [1e-6, "m"],
  "m/s": [1, "m/s"], "mm/s": [1e-3, "m/s"], "m/min": [1 / 60, "m/s"], "km/h": [1 / 3.6, "m/s"], "m/s2": [1, "m/s2"], "m/s²": [1, "m/s2"],
  "°": [Math.PI / 180, "rad"], deg: [Math.PI / 180, "rad"], rad: [1, "rad"],
  "rad/s": [1, "rad/s"], "°/s": [Math.PI / 180, "rad/s"], "deg/s": [Math.PI / 180, "rad/s"], "ot/min": [Math.PI / 30, "rad/s"], rpm: [Math.PI / 30, "rad/s"], "1/min": [Math.PI / 30, "rad/s"], "u/min": [Math.PI / 30, "rad/s"], "U/min": [Math.PI / 30, "rad/s"],
  "rad/s2": [1, "rad/s2"], "rad/s²": [1, "rad/s2"],
  N: [1, "N"], kN: [1e3, "N"], Nm: [1, "Nm"], "N·m": [1, "Nm"], "N.m": [1, "Nm"], kNm: [1e3, "Nm"], Ncm: [1e-2, "Nm"], mNm: [1e-3, "Nm"],
  bar: [1e5, "Pa"], Pa: [1, "Pa"], kPa: [1e3, "Pa"], MPa: [1e6, "Pa"],
  V: [1, "V"], mV: [1e-3, "V"], kV: [1e3, "V"], A: [1, "A"], mA: [1e-3, "A"],
  s: [1, "s"], ms: [1e-3, "s"], min: [60, "s"], Hz: [1, "Hz"], kHz: [1e3, "Hz"], "%": [0.01, "%"],
  kg: [1, "kg"], g: [1e-3, "kg"], t: [1e3, "kg"],
  kgm2: [1, "J"], "kg·m2": [1, "J"], "kg.m2": [1, "J"], "kg·m²": [1, "J"], kgcm2: [1e-4, "J"], gm2: [1e-3, "J"],
  "N/m": [1, "k"], "N/mm": [1e3, "k"], "kN/mm": [1e6, "k"], "kN/m": [1e3, "k"], "Nm/rad": [1, "kt"], "Nm/°": [180 / Math.PI, "kt"],
  "Ns2/m2": [1, "c2"], "Ns²/m²": [1, "c2"], "N·s²/m²": [1, "c2"], "kNs2/m2": [1e3, "c2"], "kNs²/m²": [1e3, "c2"],
  "Ns/m": [1, "c"], "kNs/m": [1e3, "c"], "N.s/m": [1, "c"], "N·s/m": [1, "c"], "Nms/rad": [1, "ct"], "N.m.s/rad": [1, "ct"], Nms: [1, "ct"],
};
const at = (u: string): [number, Kind] | undefined => (Object.hasOwn(T, u) ? T[u] : undefined);
const NUM = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?)(\D.*)?$/i;
export const isNum = (s: string | undefined): boolean => !!s && NUM.test(s.replace(/^−/, "-"));
export type Read = { v: number; kind?: Kind; next: number; /** jednotka, kterou neznáme */ bad?: string };
/** číslo na místě i, s jednotkou přilepenou nebo za mezerou */
export function readNum(w: readonly string[], i: number): Read | null {
  const m = NUM.exec((w[i] ?? "").replace(/^−/, "-"));
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  const glued = m[2];
  if (glued) {
    const u = at(glued);
    return u ? { v: v * u[0], kind: u[1], next: i + 1 } : { v: NaN, next: i + 1, bad: glued };
  }
  const u = w[i + 1] === undefined ? undefined : at(w[i + 1]);
  return u ? { v: v * u[0], kind: u[1], next: i + 2 } : { v, next: i + 1 };
}
export const unitKind = (u: string | undefined): [number, Kind] | undefined => (u === undefined ? undefined : at(u));
/** zobrazení: násobek ze SI, jednotka v textu a ve strojovém řádku */
export function shown(d: Dim): { k: number; u: string; kv: string } {
  switch (d) {
    case "m": return { k: 1e3, u: "mm", kv: "mm" };
    case "rad": return { k: 180 / Math.PI, u: "°", kv: "deg" };
    case "rad/s": return { k: 30 / Math.PI, u: "ot/min", kv: "rpm" };
    case "Pa": return { k: 1e-5, u: "bar", kv: "bar" };
    case "Nm": return { k: 1, u: "N·m", kv: "Nm" };
    case "m/s2": return { k: 1, u: "m/s²", kv: "m/s2" };
    case "rad/s2": return { k: 1, u: "rad/s²", kv: "rad/s2" };
    default: return { k: 1, u: d, kv: d };
  }
}
/** hodnota i s jednotkou; zbytky po zaokrouhlení proti rozsahu `size` se píší jako nula */
export function say(v: number, d: Dim, size = 0): string {
  const s = shown(d);
  return `${n3(Math.abs(v) < 1e-6 * size ? 0 : v * s.k)}${s.u ? (s.u === "°" ? "°" : ` ${s.u}`) : ""}`;
}
