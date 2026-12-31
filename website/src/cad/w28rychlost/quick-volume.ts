/**
 * Rychlý objem tělesa jednou (VE28-13): při stavbě se tentýž výsledek operace měřil až čtyřikrát (sjednocení ploch, úběr díry,
 * podpis prvku). Hodnota se drží u objektu tělesa, zmizí s ním. Jen pro srovnání před / po operaci – metriky dílu měří build.ts.
 *
 * MO28-02: plochy z hladkých křivek (lopatka) jádro integruje o desítky procent vedle – prvek „Přidat“ pak ve stromu hlásil
 * „úběr“ a „Odebrat“ „přidáno“. Měří se stejně jako objem dílu (`volumeOf`), tělesa bez takových ploch dál jádrem.
 */
import * as r from "replicad";
import { noteBug } from "../w28hlaseni/quiet";
import { splineMass } from "../w28motor/spline-mass";

const known = new WeakMap<object, number>();
const kernel = new WeakMap<object, number>();

/**
 * Objem přímo z jádra. U složitého okraje se mezi stejnými tělesy liší – sloučení ploch (fastbool.ts) to bere jako poplach
 * k přesné kontrole; přesný objem by vadné sloučení (dva kroužky přes pól koule) nechal bez kontroly.
 */
export function kernelVolume(shape: r.AnyShape): number {
  let v = kernel.get(shape);
  if (v === undefined) kernel.set(shape, (v = r.measureVolume(shape as r.Shape3D)));
  return v;
}

export function quickVolume(shape: r.AnyShape): number {
  const had = known.get(shape);
  if (had !== undefined) return had;
  let v: number | undefined;
  try {
    v = splineMass(shape)?.volume;
  } catch (e) {
    noteBug(e, "quick-volume");
  }
  v ??= kernelVolume(shape);
  known.set(shape, v);
  return v;
}
