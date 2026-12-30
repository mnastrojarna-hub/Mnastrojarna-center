/**
 * Rychlý objem tělesa jednou (VE28-13): při stavbě se tentýž výsledek operace měřil až čtyřikrát (sjednocení ploch, úběr díry,
 * podpis prvku). Hodnota se drží u objektu tělesa, zmizí s ním. Jen pro srovnání před / po operaci – metriky dílu měří build.ts.
 */
import * as r from "replicad";

const known = new WeakMap<object, number>();

export function quickVolume(shape: r.AnyShape): number {
  const had = known.get(shape);
  if (had !== undefined) return had;
  const v = r.measureVolume(shape as r.Shape3D);
  known.set(shape, v);
  return v;
}
