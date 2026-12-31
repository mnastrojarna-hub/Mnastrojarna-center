/**
 * Vlna 27 (MG27-06): velká sestava ve výkresu po dílech. Tělesa sestavy sdílejí geometrii (díl je jednou, v sestavě jen s jinou
 * polohou); projekce, obálky, kružnice i síť se počítají jednou na díl a na výskyty se jen přenesou. Celá sestava v jednom
 * výpočtu skrytých hran jádra u 1 900 těles neskončila ani za 25 minut (každá hrana proti každé ploše).
 */
import * as r from "replicad";
import { fastBounds } from "../fastbox";
import type { Vec3 } from "../types";
import { plainMesh, type PlainMesh } from "../w28rychlost/plain-mesh";
import { BIG_SOLIDS } from "./progress";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;
type Topo = { Location: () => Loc; Located: (l: Loc, raise: boolean) => Topo; IsPartner: (o: Topo) => boolean; delete?: () => void };
type Loc = { Transformation: () => { Value: (i: number, j: number) => number }; IsIdentity: () => boolean };
type Box3 = [Vec3, Vec3];

/** geometrie dílu v jeho vlastních souřadnicích, společná všem výskytům */
export type PartShape = { local: Shape; /** výtahy podle natočení: hodnota a posun výskytu, na kterém vznikla */ memo: Map<string, { v: unknown; t: Vec3 }>; /** dovolená odchylka čar průmětu podle velikosti sestavy (mm) */ line?: number; /** co je na listu sestavy kratší, zmizí pod perem (mm) – w28vykresy2/whole-edges.ts */ dot?: number; mesh?: { v: Float32Array; t: Uint32Array; tol: number } };
/** výskyt tělesa: x = R·q + t */
export type Occ = { part: PartShape; solid: Shape; /** otisk natočení */ turn: string; R: number[]; t: Vec3; box: Box3 };

let limit = BIG_SOLIDS;
/** testy: porovnání obou cest na téže sestavě */
export const setBigSolids = (n: number | null): void => void (limit = n ?? BIG_SOLIDS);

const memo = new WeakMap<object, Occ[] | null>();
const wrap = (s: Shape) => (s as unknown as { wrapped: Topo }).wrapped;

/** výtah z tělesa výskytu, počítaný jednou na díl a natočení; druhá hodnota = posun, o který se přenese na tento výskyt */
export function perTurn<T>(o: Occ, name: string, f: (solid: Shape) => T): [T, Vec3] {
  const k = `${name}|${o.turn}`;
  let m = o.part.memo.get(k);
  if (!m) o.part.memo.set(k, (m = { v: f(o.solid), t: o.t }));
  return [m.v as T, [o.t[0] - m.t[0], o.t[1] - m.t[1], o.t[2] - m.t[2]]];
}

/** od kolika ploch volného tvaru (lopatky, výlisky) se i menší sestava kreslí po dílech */
const FREE_FACES = 20;
/**
 * MO28-49: sestava s mnoha plochami volného tvaru. Společný výpočet skrytých hran přes jádro u ní ztrácel obrysy (kolo ventilátoru
 * bez náběžných hran lopatek) a potřeboval přes 6 GB paměti; po dílech se spočítá jednou a obrys má úplný.
 */
function freeform(solids: Shape[]): boolean {
  if (solids.length < 4) return false;
  const seen: { w: Topo; n: number }[] = [];
  let sum = 0;
  for (const s of solids) {
    const w = wrap(s);
    let hit = seen.find((x) => x.w.IsPartner(w));
    if (!hit) seen.unshift((hit = { w, n: s.faces.filter((f) => /BSPLINE|BEZIER|OFFSET|OTHER/.test(String(f.geomType))).length }));
    sum += hit.n;
    if (sum >= FREE_FACES) return true;
  }
  return false;
}

/** výskyty těles velké sestavy (pořadí = `shape.solids`); null = malý tvar. `kin` = výskyty tvaru, ze kterého vznikl řezem. */
export function occsOf(shape: Shape, kin?: readonly Occ[]): Occ[] | null {
  const hit = memo.get(shape);
  if (hit !== undefined) return hit;
  let solids: Shape[] = [];
  try {
    solids = ((shape as unknown as { solids?: Shape[] }).solids ?? []) as Shape[];
  } catch (bug0) {
    noteBug(bug0, "parts.occsOf");
    /* tvar bez těles */
  }
  if (!kin && solids.length < limit && !(limit === BIG_SOLIDS && freeform(solids))) {
    memo.set(shape, null);
    return null;
  }
  const parts: PartShape[] = [...new Set((kin ?? []).map((o) => o.part))];
  const oc = r.getOC() as unknown as { TopLoc_Location: new () => Loc & { delete(): void } };
  const id = new oc.TopLoc_Location();
  const out = solids.map((solid): Occ => {
    const w = wrap(solid);
    const T = w.Location().Transformation();
    const R = [1, 2, 3].flatMap((i) => [1, 2, 3].map((j) => T.Value(i, j)));
    const t = [1, 2, 3].map((i) => T.Value(i, 4)) as Vec3;
    let at = parts.findIndex((p) => wrap(p.local).IsPartner(w));
    if (at < 0) at = parts.push({ local: r.cast(w.Located(id, false) as never) as unknown as Shape, memo: new Map() }) - 1;
    const part = parts[at];
    if (at) parts.unshift(...parts.splice(at, 1)); // stejné díly bývají za sebou
    const o: Occ = { part, solid, turn: R.map((x) => x.toFixed(9)).join(), R, t, box: [t, t] };
    const [b, d] = perTurn(o, "box", (q) => fastBounds(q) as Box3);
    return { ...o, box: b.map((c) => c.map((x, i) => x + d[i])) as Box3 };
  });
  id.delete();
  // list sestavy: 1/20 000 její velikosti je na papíře pod setinou milimetru; díly z řezu berou totéž
  const at = (f: (...v: number[]) => number, side: 0 | 1, k: number) => out.reduce((m, o) => f(m, o.box[side][k]), side ? -Infinity : Infinity);
  const size = Math.hypot(...[0, 1, 2].map((k) => at(Math.max, 1, k) - at(Math.min, 0, k)));
  const line = kin?.[0]?.part.line ?? Math.min(0.05, size / 20000);
  const dot = kin?.[0]?.part.dot ?? size / 4000;
  for (const o of out) [o.part.line, o.part.dot] = [o.part.line ?? line, o.part.dot ?? dot];
  memo.set(shape, out);
  return out;
}

/** obálka velké sestavy z obálek výskytů (jinak přesná obálka jádra) */
export function shapeBox(shape: Shape): Box3 {
  const occ = occsOf(shape);
  if (!occ?.length) return shape.boundingBox.bounds as Box3;
  return [[0, 1, 2].map((k) => Math.min(...occ.map((o) => o.box[0][k]))) as Vec3, [0, 1, 2].map((k) => Math.max(...occ.map((o) => o.box[1][k]))) as Vec3];
}

function coarseMesh(s: Shape, tolerance: number): PlainMesh {
  const copy = r.deserializeShape(s.serialize()) as Shape;
  try {
    (r.getOC() as unknown as { BRepTools: { Clean(s: unknown, force: boolean): void } }).BRepTools.Clean(copy.wrapped, true);
    return plainMesh(copy, tolerance, 1);
  } finally {
    copy.delete();
  }
}
/** síť dílu (jednou): odchylka podle velikosti dílu */
export function meshOf(p: PartShape): NonNullable<PartShape["mesh"]> {
  if (p.mesh) return p.mesh;
  const [lo, hi] = fastBounds(p.local);
  // MO28-100: dlouhý hřídel měl podle své délky síť ±2,5 mm a zakrýval do 5 mm: v sestavě zmizelo osazení uvnitř vrtání a naopak
  // prosvítaly šrouby za ním. Víc než zlomek toho, co na listu zmizí pod perem, se síť odchýlit nesmí.
  const tol = Math.max(0.02, Math.min(Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 1500, (p.dot ?? Infinity) / 3));
  // u velké sestavy rozhoduje jen odchylka v milimetrech: ostrá hrana lopatky dělená po úhlu dávala 13 000 trojúhelníků na kus.
  // Jemnější síť, kterou na tělese nechalo zobrazení, by si jádro ponechalo – proto na čisté kopii; tělesu zůstane jeho síť.
  const m = (p.line ?? 0) >= 0.02 ? coarseMesh(p.local, tol) : plainMesh(p.local, tol, 0.3);
  return (p.mesh = { v: m.vertices, t: m.triangles, tol });
}

/** směr v souřadnicích dílu (Rᵀ·v) */
export const toLocal = (o: Pick<Occ, "R">, v: Vec3): Vec3 => [0, 1, 2].map((j) => o.R[j] * v[0] + o.R[3 + j] * v[1] + o.R[6 + j] * v[2]) as Vec3;
