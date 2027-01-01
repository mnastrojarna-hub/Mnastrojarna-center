/**
 * Stovky děr naráz (vlna 28, VE28-13 / RZ28-08). Každá díra stála tři práce úměrné celému tělesu – řez, kontrolu platnosti a
 * objem; deska se 300 dírami se tak stavěla minutu a čas rostl s druhou mocninou. Souvislý úsek děr, které na sebe ani na okraje
 * tělesa nepůsobí, se proto vyřízne jednou operací a kontroluje jednou (řídí to build.ts).
 *
 * Aby stav každého prvku i pořadí ploch zůstaly jako při řezání po jedné, bere se jen díra, jejíž účinek jde spočítat předem:
 * kolem její osy (poloměr nástroje + `GAP`) neleží žádná hrana a žádná jiná plocha než roviny kolmé k ose, takže vrták prochází
 * střídavě vzduchem a materiálem v kolmých řezech. Z profilu nástroje pak plyne úběr i počet nových ploch, bez jádra. Díra
 * přes okraj, do jiné díry, na šikmé ploše, začínající pod povrchem jen o vlas… se staví samostatně jako dřív.
 */
import * as r from "replicad";
import type { Axis, Vec3 } from "../types";
import { compositionOf, isValidShape, signatureOf, type ShapeSignature } from "../check";
import { cutAll } from "../fastbool";
import { maxVertexTolerance } from "../shape-health";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;
/** nejmenší volné místo kolem nástroje (mm) – od hran a ostatních ploch tělesa i od sousední díry */
const GAP = 0.05;
/** rozdíl výšek, pod kterým se dvě roviny berou jako totožné; mezi ním a `NEAR` se účinek nepředpovídá */
const SAME = 1e-7;
const NEAR = 1e-3;
/** kratší řada děr se staví po jedné (stav po každém prvku pro výběr a navázání stavby) */
export const BATCH_MIN = 8;
/** kolik děr nejvýš vezme jeden řez: po každém řezu se uloží stav, takže změna uprostřed nestaví všechno znovu */
export const batchSize = (faces: number) => (faces < 400 ? 64 : 128);
/**
 * nad kolik ploch se platnost po společném řezu nekontroluje: kontrola tisíce obrysů v jedné ploše roste s druhou mocninou. Stavba po
 * jedné ji vynechává už nad 400 plochami; platí závěrečná kontrola dílu a stav prvku to říká („nezkontrolováno“).
 */
const CHECK_FACES = 1000;
/** jen pro srovnávací zkoušky: vypnutí dávky */
export const holeBatch = { on: true };

type Box2 = [number, number, number, number];
type Circle = { c: [number, number]; r: number };
type FlatEdge = { box: Box2; line?: [number, number, number, number]; circle?: Circle };
type Cap = { t: number; box: Box2; face: r.Face; edges: FlatEdge[] };
/** co je potřeba vědět o tělese před řadou děr (osa `k`, příčné souřadnice `u`, `v`); `taken` = kruhy už vzatých děr */
export type HolePlan = { body: Shape; axis: Axis; caps: Cap[]; walls: { box: Box2; face: r.Face }[]; taken: Circle[] };
/** účinek jedné díry: úběr (mm³) a počet nových ploch */
export type HoleEffect = { removed: number; faces: number };

const AX: Record<Axis, [number, number, number]> = { X: [1, 2, 0], Y: [0, 2, 1], Z: [0, 1, 2] };
const flat = (b: [Vec3, Vec3], [u, v]: number[]): Box2 => [b[0][u], b[0][v], b[1][u], b[1][v]];
/** vzdálenost bodu od obdélníku (uvnitř 0) */
const boxDist = (b: Box2, x: number, y: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));

function circleOf(e: r.Edge, [u, v]: number[]): Circle | undefined {
  const at = (t: number): [number, number] => {
    const p = e.pointAt(t).toTuple();
    return [p[u], p[v]];
  };
  const [a, b, c] = [at(0), at(1 / 3), at(2 / 3)];
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return undefined;
  const [sa, sb, sc] = [a, b, c].map((p) => p[0] * p[0] + p[1] * p[1]);
  const x = (sa * (b[1] - c[1]) + sb * (c[1] - a[1]) + sc * (a[1] - b[1])) / d;
  const y = (sa * (c[0] - b[0]) + sb * (a[0] - c[0]) + sc * (b[0] - a[0])) / d;
  return { c: [x, y], r: Math.hypot(a[0] - x, a[1] - y) };
}
function flatEdge(e: r.Edge, uv: number[]): FlatEdge {
  const box = flat(e.boundingBox.bounds as [Vec3, Vec3], uv);
  if (e.geomType === "LINE") {
    const [p, q] = [e.startPoint.toTuple(), e.endPoint.toTuple()];
    return { box, line: [p[uv[0]], p[uv[1]], q[uv[0]], q[uv[1]]] };
  }
  return e.geomType === "CIRCLE" ? { box, circle: circleOf(e, uv) } : { box };
}
/** nejmenší vzdálenost bodu od hrany (dolní odhad; u oblouku od celé kružnice) */
function edgeDist(e: FlatEdge, x: number, y: number): number {
  const far = boxDist(e.box, x, y);
  if (e.line) {
    const [ax, ay, bx, by] = e.line;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2)) : 0;
    return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
  }
  return e.circle ? Math.max(far, Math.abs(Math.hypot(x - e.circle.c[0], y - e.circle.c[1]) - e.circle.r)) : far;
}

/** Rozbor tělesa pro řadu děr ve směru `axis`; `null` = na tomhle tělese se díry staví po jedné. */
export function holePlan(body: Shape, axis: Axis): HolePlan | null {
  try {
    const comp = compositionOf(body);
    if (comp.solids !== 1 || comp.free) return null;
    const uv = AX[axis];
    const k = uv[2];
    const plan: HolePlan = { body, axis, caps: [], walls: [], taken: [] };
    for (const face of body.faces) {
      const b = face.boundingBox.bounds as [Vec3, Vec3];
      const box = flat(b, uv);
      if (face.geomType === "PLANE" && b[1][k] - b[0][k] < SAME) plan.caps.push({ t: (b[0][k] + b[1][k]) / 2, box, face, edges: face.edges.map((e) => flatEdge(e, uv)) });
      else plan.walls.push({ box, face });
    }
    return plan;
  } catch (e) {
    noteBug(e, "hole-batch.holePlan");
    return null;
  }
}

/** výšky, ve kterých osa díry prochází povrchem (vzestupně); `null` = v okolí osy je něco jiného než kolmé roviny */
function levels(plan: HolePlan, x: number, y: number, R: number): number[] | null {
  const free = R + GAP;
  const point = (t: number): Vec3 => {
    const p: Vec3 = [0, 0, 0];
    const [u, v, k] = AX[plan.axis];
    p[u] = x;
    p[v] = y;
    p[k] = t;
    return p;
  };
  if (plan.taken.some((o) => Math.hypot(o.c[0] - x, o.c[1] - y) < o.r + free)) return null;
  const near = plan.walls.filter((w) => boxDist(w.box, x, y) < free);
  if (near.length > 6) return null;
  if (near.length) {
    // plocha, jejíž obalový kvádr osu míjí málo nebo ji obklopuje (stěna velkého otvoru): rozhodne skutečná vzdálenost od osy
    const [lo, hi] = plan.body.boundingBox.bounds as [Vec3, Vec3];
    const k = AX[plan.axis][2];
    const line = r.makeLine(point(lo[k] - 1), point(hi[k] + 1));
    try {
      if (near.some((w) => !(r.measureDistanceBetween(line, w.face) >= free))) return null;
    } finally {
      line.delete();
    }
  }
  const out: number[] = [];
  for (const cap of plan.caps) {
    if (boxDist(cap.box, x, y) >= free) continue;
    if (cap.edges.some((e) => boxDist(e.box, x, y) < free && edgeDist(e, x, y) < free)) return null;
    if (boxDist(cap.box, x, y) > 0) continue;
    const v = r.makeVertex(point(cap.t));
    try {
      if (r.measureDistanceBetween(v, cap.face) < 1e-6) out.push(cap.t);
    } finally {
      v.delete();
    }
  }
  out.sort((a, b) => a - b);
  return out.length % 2 || out.some((t, i) => i && t - out[i - 1] < NEAR) ? null : out;
}

/** místo, které díra v rovině kolmé k ose zabere */
export const holeCircle = (plan: HolePlan, profile: [number, number][], at: Vec3): Circle => ({ c: [at[AX[plan.axis][0]], at[AX[plan.axis][1]]], r: Math.max(...profile.map((p) => p[0])) });

/**
 * Účinek díry s profilem nástroje `profile` (poloměr, výška od bodu ve směru vrtání) v bodě `at` ve směru `dir` osy desky, nebo
 * `null`, když se předem říct nedá. `inside` = zadaný bod leží v materiálu. Místo díry si volající zapíše do `plan.taken`.
 */
export function holeEffect(plan: HolePlan, profile: [number, number][], at: Vec3, dir: 1 | -1, lift: number): (HoleEffect & { inside: boolean }) | null {
  const [u, v, k] = AX[plan.axis];
  const cuts = levels(plan, at[u], at[v], Math.max(...profile.map((p) => p[0])));
  if (!cuts) return null;
  const ts = cuts.map((t) => (t - at[k]) * dir).sort((a, b) => a - b);
  const solid: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) solid.push([ts[i], ts[i + 1]]);
  if (ts.some((t) => Math.abs(t + lift) < 1e-5)) return null;
  let removed = 0;
  let faces = 0;
  for (let i = 1; i < profile.length; i++) {
    const [r0, t0] = profile[i - 1];
    const [r1, t1] = profile[i];
    if (Math.abs(t1 - t0) < 1e-9) {
      // čelo nástroje nebo osazení: v rovině tělesa se plochy slijí – předem se neříká
      if (ts.some((t) => Math.abs(t - t0) < NEAR)) return null;
      if (Math.abs(r1 - r0) > 1e-9 && solid.some(([a, b]) => t0 > a && t0 < b)) faces++;
      continue;
    }
    if (t1 < t0) return null;
    // bod profilu smí ležet přesně v povrchu (kuželové zahloubení začíná na ploše), špička vrtáku ne
    if (ts.some((t) => ([[r0, t0], [r1, t1]] as const).some(([rq, q]) => Math.abs(t - q) < NEAR && (Math.abs(t - q) > SAME || rq < NEAR)))) return null;
    for (const [a, b] of solid) {
      const lo = Math.max(a, t0);
      const hi = Math.min(b, t1);
      if (hi - lo <= SAME) continue;
      const rr = (t: number) => r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
      const [p, q] = [rr(lo), rr(hi)];
      removed += (Math.PI * (hi - lo) * (p * p + p * q + q * q)) / 3;
      faces++;
    }
  }
  return { removed, faces, inside: solid.some(([a, b]) => -lift > a && -lift < b) };
}

/**
 * Vyřízne nástroje jednou operací a ověří výsledek proti předpovědi: jedno platné těleso (do `CHECK_FACES` ploch), přesně tolik ploch a takový úbytek, jaký
 * mají díry dohromady dát. `null` = něco nesedí a díry se musí postavit po jedné.
 */
export function cutHoles(body: Shape, before: ShapeSignature, tools: Shape[], effects: HoleEffect[]): { shape: Shape; sig: ShapeSignature } | null {
  const removed = effects.reduce((s, e) => s + e.removed, 0);
  const faces = effects.reduce((s, e) => s + e.faces, before.faces);
  const least = Math.min(...effects.map((e) => e.removed));
  let out: Shape | null = null;
  let rest: Shape | null = null;
  let ok = false;
  try {
    // Jádro řadí plochy děr podle polohy v obalu celé řady a díru přesně v ose desky zařadí podle zaokrouhlení, které se u čerstvé
    // a starší hrany liší. Poslední díra proto jde zvlášť: čísla ploch i STEP pak vyjdou stejně jako při stavbě po jedné.
    if (tools.length > 1) rest = cutAll(body, tools.slice(0, -1));
    out = cutAll(rest ?? body, tools.slice(-1));
    const sig = signatureOf(out)!;
    const comp = compositionOf(out);
    ok =
      comp.solids === 1 &&
      !comp.free &&
      sig.faces === faces &&
      Math.abs(before.volume - sig.volume - removed) <= Math.min(0.2 * least, Math.max(1e-4 * removed, 1e-9 * before.volume)) &&
      maxVertexTolerance(out) <= Math.max(5e-4, maxVertexTolerance(body)) &&
      (sig.faces > CHECK_FACES || isValidShape(out));
    return ok ? { shape: out, sig } : null;
  } catch (e) {
    noteBug(e, "hole-batch.cutHoles");
    return null; // jádro společný řez nezvládlo – po jedné díře se ukáže, která za to může
  } finally {
    rest?.delete();
    if (!ok) out?.delete();
  }
}
