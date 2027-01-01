/**
 * MO28-105: leží rovinná plocha kolmo ke směru `n`? Normála roviny je všude stejná a čte se hned, kdežto těžiště plochy jádro
 * integruje přes celý obrys – u skříně s 244 plochami stálo hledání řezných ploch 9 s, přitom kolmých je jen pár.
 */
import type * as r from "replicad";
import type { Vec3 } from "../types";

export function facing(f: r.Face, n: Vec3): boolean {
  const q = f.normalAt();
  const c = q.x * n[0] + q.y * n[1] + q.z * n[2];
  q.delete();
  return Math.abs(Math.abs(c) - 1) <= 2e-6;
}
