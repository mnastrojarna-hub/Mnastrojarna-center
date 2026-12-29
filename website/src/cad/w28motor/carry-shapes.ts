/**
 * Vlna 28 (MO28-17): tělesa přes výměnu jádra. Když po výkresu nebo kontrole naroste halda OCCT nad mez, jádro se vymění za
 * čisté (w27hlaseni31/kernel-renew.ts) a mezipaměť stavby s ním zanikla – skříň motoru se pak pro každou kontrolu výstupu
 * stavěla znovu od nuly (70 s). Tělesa se proto před výměnou zapíší do jednoho složeného tvaru (společné plochy zůstanou
 * společné) a v novém jádře se z něj načtou.
 */
import * as r from "replicad";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** delší zápis se nepřenáší – postavení znovu je levnější než paměť */
const MAX_CHARS = 200_000_000;

/** tělesa tvaru; null = tvar nese i volné plochy nebo hrany (nepřenáší se) */
function solids(shape: r.AnyShape): r.AnyShape[] | null {
  const oc = r.getOC() as any;
  const T = oc.TopAbs_ShapeEnum;
  const ex = new oc.TopExp_Explorer(shape.wrapped, T.TopAbs_FACE, T.TopAbs_SOLID);
  const loose = ex.More();
  ex.Init(shape.wrapped, T.TopAbs_SOLID, T.TopAbs_SHAPE);
  const out: r.AnyShape[] = [];
  for (; ex.More(); ex.Next()) out.push(r.cast(ex.Current()) as r.AnyShape);
  ex.delete();
  return loose || !out.length ? null : out;
}

/** zapíše tvary; výsledek je po načtení v novém jádře vrátí ve stejném pořadí. null = nejde o tělesa, nebo je zápis moc dlouhý */
export function packShapes(list: r.AnyShape[]): (() => r.AnyShape[]) | null {
  const parts = list.map((s) => ({ s: solids(s), single: (s as unknown) instanceof r.Solid }));
  if (!list.length || parts.some((p) => !p.s)) return null;
  const all = r.makeCompound(parts.flatMap((p) => p.s!)) as r.AnyShape;
  const text = all.serialize();
  all.delete();
  const plan = parts.map((p) => ({ n: p.s!.length, single: p.single }));
  if (text.length > MAX_CHARS) return null;
  return () => {
    const whole = r.deserializeShape(text) as r.AnyShape;
    const back = solids(whole) ?? [];
    whole.delete();
    if (back.length !== plan.reduce((a, p) => a + p.n, 0)) throw new Error("carry-shapes");
    let at = 0;
    return plan.map((p) => {
      const own = back.slice(at, (at += p.n));
      return p.single ? own[0] : (r.makeCompound(own) as r.AnyShape);
    });
  };
}
