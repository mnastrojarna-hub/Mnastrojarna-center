/**
 * Údaj plochy přežije i posunutí plochy (BD28-01): značka si pamatuje prvek, který plochu vytvořil, a polohy jeho ostatních
 * ploch téhož směru (rovnoběžné roviny, souosé válce). Po změně modelu se plocha najde, jen když u téhož prvku zbyla jediná
 * plocha, která nesedí na zapamatované sousedy – jinak zůstane „nedohledáno“. Nikdy nejbližší podobná.
 */
import type { FaceLite } from "../agent";
import type { CadDoc, FunctionalMark, Vec3 } from "../types";
import { offAxis, sameCylinder } from "./spec";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TOL = 0.005;
type Owner = { featureId: string; faces: number[]; exact: boolean } | null;
export type OwnerOf = (d: CadDoc, index: number) => Promise<Owner>;

/** plochy téhož druhu a směru: rovina → posunutí podél normály, válec → poloměr */
function rows(faces: readonly FaceLite[], own: ReadonlySet<number>, like: { n: Vec3 } | { o: Vec3; d: Vec3; inner?: boolean }): { v: number; faces: number[] }[] {
  const out: { v: number; faces: number[] }[] = [];
  for (const f of faces) {
    if (!own.has(f.index)) continue;
    let v: number | null = null;
    if ("n" in like) v = f.planar && f.normal && f.center && dot(f.normal, like.n) > 0.99999 ? dot(f.center, like.n) : null;
    else if (f.cyl && !f.cyl.cone && f.cyl.inner === like.inner && Math.abs(dot(f.cyl.d, like.d)) > 0.99999 && offAxis(f.cyl.o, like.o, like.d) < 0.01) v = f.cyl.r;
    if (v === null) continue;
    const g = out.find((x) => Math.abs(x.v - v!) < TOL);
    if (g) g.faces.push(f.index);
    else out.push({ v, faces: [f.index] });
  }
  return out;
}

/** co si značka zapamatuje; undefined = plochu nejde k prvku přiřadit */
export async function ownOf(d: CadDoc, index: number, faces: readonly FaceLite[], owner: OwnerOf): Promise<FunctionalMark["own"]> {
  const f = faces.find((x) => x.index === index);
  if (!f || !((f.planar && f.normal && f.center) || (f.cyl && !f.cyl.cone))) return undefined;
  const o = await owner(d, index);
  if (!o?.exact) return undefined;
  const like = f.planar ? { n: f.normal! } : { o: f.cyl!.o, d: f.cyl!.d, inner: f.cyl!.inner };
  const v = f.planar ? dot(f.center!, f.normal!) : f.cyl!.r;
  return { feature: o.featureId, sib: rows(faces, new Set(o.faces), like).filter((x) => Math.abs(x.v - v) >= TOL).map((x) => Math.round(x.v * 1e4) / 1e4) };
}

/** číslo plochy v nynějším modelu, nebo null */
export async function followFace(d: CadDoc, m: FunctionalMark, faces: readonly FaceLite[], owner: OwnerOf): Promise<number | null> {
  if (!m.own || !m.geom || m.geom.t === "other" || !d.features.some((f) => f.id === m.own!.feature && !f.suppressed)) return null;
  const like = m.geom.t === "plane" ? { n: unit(m.geom.n) } : { o: m.geom.c, d: unit(m.geom.axis), inner: undefined as boolean | undefined };
  // dutá / plná strana válce se pozná ze značky: tolerance díry má velké písmeno – jinak musí být jen jedna z nich
  const sides = m.geom.t === "plane" ? [like] : [true, false].map((inner) => ({ ...like, inner }));
  const all = new Set(faces.map((f) => f.index));
  const hits: number[][] = [];
  for (const side of sides) {
    const cand = rows(faces, all, side as Parameters<typeof rows>[2]).flatMap((x) => x.faces);
    if (cand.length > 60) return null;
    let own: number[] | null = null;
    for (const i of cand) {
      const o = await owner(d, i);
      if (o?.exact && o.featureId === m.own.feature) {
        own = o.faces;
        break;
      }
    }
    if (!own) continue;
    const left = rows(faces, new Set(own), side as Parameters<typeof rows>[2]);
    // soused musí být na svém místě; chybí-li některý, změnilo se víc ploch a pořadí nejde ověřit
    if (!m.own.sib.every((s) => left.some((x) => Math.abs(x.v - s) < TOL))) continue;
    for (const x of left) if (!m.own.sib.some((s) => Math.abs(x.v - s) < TOL)) hits.push(x.faces);
  }
  if (hits.length !== 1) return null;
  const [l] = hits;
  // dvě oddělené plochy na téže rovině = nejde rozhodnout; půlky jednoho válce jsou jedna plocha
  return l.length === 1 || (m.geom.t === "cyl" && sameCylinder(faces, l[0]).length === l.length) ? l[0] : null;
}
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
