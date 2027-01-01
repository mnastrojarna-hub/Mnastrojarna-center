/**
 * MO28-105: začínají všechny díry ve vzduchu? Jádro zjišťuje „bod uvnitř tělesa“ po jednom bodu a u skříně s řadou 72 děr to
 * trvalo 19 s; vzdálenost od samotného povrchu (skořepiny) je přitom hotová za zlomek. Rozhodne se tedy z povrchu:
 *  - bod díry leží uvnitř některé plochy, která je ve směru z materiálu ven obrácená proti vrtání,
 *  - a úsečka z místa těsně nad plochou ke zkoušenému bodu už povrch nikde nepotká – konec je na téže straně jako začátek.
 * Cokoli jiného (hrana, díra šikmo, víc těles) = `false` a rozhodne přesný dotaz na těleso.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/* eslint-disable @typescript-eslint/no-explicit-any */
type OC = any;
const add = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** úsečka začíná tak blízko plochy [mm], aby se mezi plochu a začátek nic nevešlo */
const NEAR = 1e-3;
/** nejvýš tak daleko [mm] smí být bod díry od plochy (klikaný bod je zaokrouhlený na 5 míst) – začátek úsečky je pak jistě nad ní */
const ON = 2e-4;

export function startsInAir(solids: readonly r.AnyShape[], pts: readonly Vec3[], up: Vec3, lift: number): boolean {
  if (solids.length !== 1 || lift <= 2 * NEAR) return false;
  const oc: OC = r.getOC();
  const T = oc.TopAbs_ShapeEnum;
  const trash: { delete(): void }[] = [];
  const own = <X extends { delete(): void }>(x: X): X => (trash.push(x), x);
  try {
    const body = solids[0].wrapped as OC;
    if (body.ShapeType() !== T.TopAbs_SOLID || body.Orientation() !== oc.TopAbs_Orientation.TopAbs_FORWARD) return false;
    const shells: r.AnyShape[] = []; // makeCompound obaly uvolní
    const ex = own(new oc.TopExp_Explorer(body, T.TopAbs_SHELL, T.TopAbs_SHAPE));
    for (; ex.More(); ex.Next()) shells.push(r.cast(own(ex.Current())));
    const skin = own(r.makeCompound(shells)).wrapped;
    // 1. úsečky nad body povrch neprotnou
    const rays = own(r.makeCompound(pts.map((p) => r.makeLine(add(p, up, NEAR), add(p, up, lift))))).wrapped;
    const gap = own(new oc.BRepExtrema_DistShapeShape(rays, skin));
    if (!gap.IsDone() || !(gap.Value() > 1e-6)) return false;
    // 2. pod každou úsečkou je plocha obrácená ven stejným směrem
    for (const p of pts) {
      const d = own(new oc.BRepExtrema_DistShapeShape(own(r.makeVertex(p)).wrapped, skin));
      if (!d.IsDone() || !(d.Value() < ON) || d.NbSolution() !== 1) return false;
      const on = own(d.SupportOnShape2(1));
      if (on.ShapeType() !== T.TopAbs_FACE) return false; // hrana nebo vrchol
      const face = own(r.cast(on) as unknown as r.Face);
      const n = own(face.normalAt(p));
      if (!(n.x * up[0] + n.y * up[1] + n.z * up[2] > 0.5)) return false;
    }
    return true;
  } catch (bug0) {
    noteBug(bug0, "hole-start.startsInAir");
    return false;
  } finally {
    for (const x of trash.reverse()) x.delete();
  }
}
