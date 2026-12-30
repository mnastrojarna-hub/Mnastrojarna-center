/** Těleso v umístění komponenty (vyňato z asm-kernel.ts, VE28-11: měření a odkazy kvůli němu nemusí stahovat sestavy). */
import * as r from "replicad";
import type { Placement } from "../types";

type Shape = r.Shape3D;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Oc = any;
type Trsf = { delete(): void; PreMultiply(t: Trsf): void };

/**
 * Transformace umístění komponenty v OCCT: nejdřív natočení kolem Z, pak Y, pak X (počátek), nakonec posun – stejné pořadí jako
 * dřívější řetěz `rotate`/`translate` z replicadu, ale jako jedna `gp_Trsf` (volající ji smaže).
 */
function trsfOf(p: Placement): Trsf {
  const oc = r.getOC() as Oc;
  const t = new oc.gp_Trsf() as Trsf;
  const [rx, ry, rz] = p.rotation;
  const rot = (deg: number, d: [number, number, number]) => {
    if (!deg) return;
    const o = new oc.gp_Pnt(0, 0, 0);
    const dir = new oc.gp_Dir(d[0], d[1], d[2]);
    const ax = new oc.gp_Ax1(o, dir);
    const q = new oc.gp_Trsf();
    q.SetRotation(ax, (deg * Math.PI) / 180);
    t.PreMultiply(q);
    q.delete();
    ax.delete();
    dir.delete();
    o.delete();
  };
  rot(rz, [0, 0, 1]);
  rot(ry, [0, 1, 0]);
  rot(rx, [1, 0, 0]);
  if (p.position.some((v) => v)) {
    const v = new oc.gp_Vec(p.position[0], p.position[1], p.position[2]);
    const q = new oc.gp_Trsf();
    q.SetTranslation(v);
    t.PreMultiply(q);
    q.delete();
    v.delete();
  }
  return t;
}

/**
 * Těleso komponenty v jejím umístění: tatáž geometrie jako díl, jen s polohou (TopLoc_Location), volající výsledek smaže.
 * Bez kopie geometrie: kopie přes BRepBuilderAPI_Transform (dřívější replicad `rotate`/`translate`, i vlastní se smazáním builderu)
 * nechává v haldě WASM ~60–90 kB na kopii (sonda: 5 000 kopií šroubu M10 → +435 MB živé haldy, s polohou beze změny v mezích měření) – export sestavy,
 * výkres a měření v sestavě by v dlouhém sezení (serve) rostly s každým voláním. Sdílení geometrie s dílem je totéž, co dřív dělala
 * nulová poloha (`clone()`); OCCT (síť, STEP, HLR, booleovské operace, GProp) polohu tvarů respektuje.
 */
export function placed(s: Shape, p: Placement): Shape {
  const [rx, ry, rz] = p.rotation;
  if (!rx && !ry && !rz && !p.position.some((v) => v)) return s.clone() as Shape;
  const oc = r.getOC() as Oc;
  const t = trsfOf(p);
  const loc = new oc.TopLoc_Location(t);
  const moved = s.wrapped.Moved(loc, false);
  try {
    return r.cast(moved) as Shape;
  } finally {
    moved.delete();
    loc.delete();
    t.delete();
  }
}
