import * as r from "replicad";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Oc = any;

/**
 * Tělesa tvaru jako samostatné argumenty booleovské operace. Díl z více těles je compound; sahají-li jeho tělesa do sebe (trubky
 * rámu ve spoji), je to pro jádro vadný vstup a průnik vrátí PRÁZDNÝ bez chyby – kontrola pak hlásila 0 kolizí u rámu, kterým
 * procházelo sedlo. Samostatné argumenty se protínat smějí.
 */
export function solidArgs(s: unknown, list: { Append(x: unknown): unknown }): void {
  const oc = r.getOC() as Oc;
  const exp = new oc.TopExp_Explorer(s, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let n = 0;
  try {
    for (; exp.More(); exp.Next()) {
      const c = exp.Current();
      list.Append(c);
      c.delete?.();
      n++;
    }
  } finally {
    exp.delete();
  }
  if (!n) list.Append(s);
}
