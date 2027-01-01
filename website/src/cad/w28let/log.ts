/**
 * Vlna 28, LT28-09 – záznam letu: veličiny v čase v SI, ze kterých poběží přístroje (LT28-11) a pohyb sestavy ve 3D. Samostatný soubor
 * JSON; nové sloupce se smí přidávat, `version` se zvýší jen při změně významu.
 */
import { loadAt, type Plane, type V3 } from "./plane";
import type { Event, Flight } from "./job";
import { C, P } from "./job";
import type { Sim } from "../w28soustava/sim";
import { engineKey, OUT, spinKeys, thrustKey } from "./plant";
import { AXES, rigOutputs, type Rig } from "./rig";

export type FlightLog = {
  format: "mcad-flight";
  version: 1;
  plane: string;
  /** co je nula polohy a směr os: sever, východ od místa startu, výška nad mořem */
  cols: { key: string; unit: string }[];
  rows: number[][];
  events: Event[];
  /** rozsahy pro přístroje; starší záznam je nemá */
  info?: LogInfo;
};
export type LogInfo = { /** plné nádrže kg */ fuel: number; engines: { kind: string; idle: number }[]; gear: boolean; /** největší vybočení, pro které součinitele platí */ beta: number; ctrls: Record<string, [number, number]>; /** nastavený tlak okruhů Pa */ circuits: number[] };
const MAX = 3000;
const CONTROLS: readonly (readonly [string, string, string])[] = [["e", "e", "rad"], ["a", "a", "rad"], ["rud", "r", "rad"], ["f", "f", "rad"], ["s", "s", "rad"], ["thr", "thr", ""], ["brk", "brk", ""], ["gear", "gear", ""]];
/** řízení: povely kormidel, závěsové momenty, síly na řídidlech a tlak okruhů; jen když je řízení zadané */
const wired = (r: Rig): [string, string, string][] => [
  ...AXES.map((x): [string, string, string] => [x === "r" ? "rc" : `${x}c`, `${x}_l`, "rad"]),
  ...rigOutputs(r).filter((k) => k.length > 1).map((k): [string, string, string] => [k, `${C}.${k}`, k[0] === "M" ? "N·m" : k[0] === "F" ? "N" : "Pa"]),
];
/** sloupce záznamu: jméno, signál v soustavě a jednotka */
export const logCols = (p: Plane, rig?: Rig): { key: string; ref: string; unit: string }[] => [
  ...OUT.filter((o) => !["over", "qS", "mass"].includes(o.key)).map((o) => ({ key: o.key, ref: `${P}.${o.key}`, unit: o.unit })),
  ...p.engines.map((_, i) => ({ key: engineKey(i), ref: `${P}.${engineKey(i)}`, unit: "" })),
  ...p.engines.map((_, i) => ({ key: thrustKey(i), ref: `${P}.${thrustKey(i)}`, unit: "N" })),
  ...spinKeys(p).flatMap((q) => [q.fan, q.core].map((key) => ({ key, ref: `${P}.${key}`, unit: "" }))),
  ...[...CONTROLS, ...(rig ? wired(rig) : [])].map(([key, ref, unit]) => ({ key, ref, unit })),
];
/** rozsahy, ke kterým se údaje vztahují */
export const logInfo = (p: Plane, rig?: Rig): LogInfo => ({
  fuel: p.tanks.reduce((a, t) => a + t.kg, 0), engines: p.engines.map((e) => ({ kind: e.kind, idle: e.idle })), gear: p.gear.length > 0, beta: p.aero.beta,
  ctrls: Object.fromEntries((["e", "a", "r", "f", "s"] as const).filter((k) => p.ctrls[k]).map((k) => [k === "r" ? "rud" : k, [p.ctrls[k]!.min, p.ctrls[k]!.max]])),
  circuits: rig?.drive === "ram" ? rig.circuits.map((c) => c.p) : [],
});
/** řádky průběhu soustavy jako řádky záznamu */
export function rowMaker(sim: Sim, p: Plane, rig?: Rig): (t: number, r: ArrayLike<number>) => number[] {
  const slots = logCols(p, rig).map((c) => sim.slot(c.ref));
  const fuel = sim.slot(`${P}.fuel`);
  const full = loadAt(p, 0).fuel;
  return (t, r) => [t, ...slots.map((s) => r[s]), ...loadAt(p, full - r[fuel]).cog].map((v) => Number(v.toPrecision(8)));
}
export const emptyLog = (p: Plane, rig?: Rig): FlightLog => ({
  format: "mcad-flight", version: 1, plane: p.name, info: logInfo(p, rig), rows: [], events: [],
  cols: [{ key: "t", unit: "s" }, ...logCols(p, rig).map(({ key, unit }) => ({ key, unit })), ...["cgx", "cgy", "cgz"].map((key) => ({ key, unit: "m" }))],
});
export function logOf(f: Flight, p: Plane, rig?: Rig): FlightLog {
  const { sim } = f;
  const row = rowMaker(sim, p, rig);
  const step = Math.max(0, f.end / MAX);
  const rows: number[][] = [];
  let last = -Infinity;
  sim.ts.forEach((t, i) => {
    if (t - last < step && i < sim.ts.length - 1) return;
    last = t;
    rows.push(row(t, sim.rows[i]));
  });
  return { ...emptyLog(p, rig), rows, events: f.events };
}
/** řádky záznamu kolem okamžiku a poměr mezi nimi */
function around(l: FlightLog, t: number): [number[], number[], number] {
  let [a, b] = [0, l.rows.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (l.rows[m][0] <= t) a = m;
    else b = m;
  }
  const [x, y] = [l.rows[a], l.rows[b]];
  return [x, y, y[0] > x[0] ? Math.min(1, Math.max(0, (t - x[0]) / (y[0] - x[0]))) : 0];
}
const turns = new Set(["phi", "psi", "track", "lon"]);
/** hodnota veličiny v čase; úhly jdou kratší cestou přes ±180° */
export function valueAt(l: FlightLog, key: string, t: number): number {
  const i = l.cols.findIndex((c) => c.key === key);
  if (i < 0) throw new Error(`flight log: ${key}`);
  const [a, b, w] = around(l, t);
  let d = b[i] - a[i];
  if (turns.has(key)) d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
  return a[i] + w * d;
}
/**
 * Poloha modelu ve 3D: matice 3 × 4 po řádcích (mm) z os modelu letadla (X dozadu od přídě, Y doprava, Z nahoru) do prostoru
 * X východ, Y sever, Z nahoru s počátkem na zemi pod místem startu v nulové nadmořské výšce.
 */
export function poseAt(l: FlightLog, t: number): number[] {
  const v = (k: string) => valueAt(l, k, t);
  const [f, h, s] = [v("phi"), v("theta"), v("psi")];
  const [sf, cf, st, ct, sp, cp] = [Math.sin(f), Math.cos(f), Math.sin(h), Math.cos(h), Math.sin(s), Math.cos(s)];
  // osy letadla (vpřed, doprava, dolů) v osách sever, východ, dolů
  const fwd: V3 = [ct * cp, ct * sp, -st];
  const right: V3 = [sf * st * cp - cf * sp, sf * st * sp + cf * cp, sf * ct];
  const down: V3 = [cf * st * cp + sf * sp, cf * st * sp - sf * cp, cf * ct];
  const world = (q: V3): V3 => [q[1], q[0], -q[2]];
  const [x, y, z] = [world(fwd).map((c) => -c), world(right), world(down).map((c) => -c)];
  const at = [v("east"), v("north"), v("h")];
  const g = [v("cgx"), v("cgy"), v("cgz")];
  return [0, 1, 2].flatMap((i) => [x[i], y[i], z[i], 1000 * (at[i] - x[i] * g[0] - y[i] * g[1] - z[i] * g[2])].map((c) => c + 0));
}
