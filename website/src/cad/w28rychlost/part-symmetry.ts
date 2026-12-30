/**
 * VE28-09: souměrnost dílu kolem osy podle jeho postupu. Disk s 72 drážkami vypadá z každé lopatky stejně, a tak se dvojice
 * lopatka × disk spočítá jednou a ne dvaasedmdesátkrát.
 *
 * Bere se jen to, co je z postupu jisté: rotace o 360° kolem osy, souosý válec / kužel / trubka a prvek, který hned za ním
 * rozkopíruje kruhové pole 360° kolem téže osy. Cokoli jiného (zaoblení, výběr plochy, výrazy, stavy…) = souměrnost neznámá.
 */
import type { CadDoc, Feature, Vec3 } from "../types";

/** osa rovnoběžná s X / Y / Z (0–2) procházející počátkem dílu; `n` = počet stejných výsečí, 0 = plně rotační */
export type PartSymmetry = { axis: 0 | 1 | 2; n: number; /** kam sahají rozkopírované prvky; mimo ně je díl plně rotační */ zones?: Zone[] };
type Zone = { count: number; /** rozsah podél osy a od osy */ along: [number, number]; out: [number, number] };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const AXES = ["X", "Y", "Z"];
const only = (f: object, keys: string[]) => Object.entries(f).every(([k, v]) => v === undefined || keys.includes(k));
const BASE = ["id", "name", "type", "mode", "suppressed", "rolled"];
const onAxis = (p: Vec3, axis: number) => p.every((v, i) => i === axis || v === 0);

/** osa, kolem které je prvek sám plně rotační; null = není */
function turned(f: Feature): number | null {
  if (f.type === "revolve") {
    if (!only(f, [...BASE, "sketchId", "angle", "axis", "axisDef"]) || f.angle !== 360 || f.axisDef?.kind !== "global") return null;
    return AXES.indexOf(f.axisDef.axis);
  }
  if (f.type === "cylinder" || f.type === "cone" || f.type === "tube") {
    const axis = AXES.indexOf(f.axis);
    return only(f, [...BASE, "position", "axis", "radius", "radius1", "radius2", "outer", "inner", "height"]) && onAxis(f.position, axis) ? axis : null;
  }
  return null;
}

/** obálka prvku před rozkopírováním; null = neznámá (sahá kamkoli) */
function reachOf(f: Feature): [Vec3, Vec3] | null {
  if (!("position" in f) || ("dirDef" in f && f.dirDef) || ("positionRef" in f && f.positionRef)) return null;
  const p = f.position as Vec3;
  const box = (d: (i: number) => [number, number]): [Vec3, Vec3] => [[0, 1, 2].map((i) => p[i] + Math.min(...d(i)) - 0.01) as Vec3, [0, 1, 2].map((i) => p[i] + Math.max(...d(i)) + 0.01) as Vec3];
  if (f.type === "box") return box((i) => [-Math.abs(f.size[i]), Math.abs(f.size[i])]); // rohem i středem
  if (f.type === "sphere") return box(() => [-f.radius, f.radius]);
  if (f.type === "cylinder" || f.type === "cone" || f.type === "tube") {
    const R = f.type === "cylinder" ? f.radius : f.type === "tube" ? Math.max(f.outer, f.inner) : Math.max(f.radius1, f.radius2);
    return box((i) => (AXES[i] === f.axis ? [0, f.height] : [-R, R]));
  }
  if (f.type === "hole" && !f.thread && !f.points?.length) {
    const R = Math.max(f.diameter, f.cbDiameter || 0, f.csDiameter ?? 0) / 2;
    return box((i) => (AXES[i] === f.axis ? [-Infinity, Infinity] : [-R, R])); // hloubka a konec díry se neřeší
  }
  return null;
}

/** nejmenší a největší vzdálenost obdélníku [a0, a1] × [b0, b1] od počátku */
const ringOf = (a0: number, a1: number, b0: number, b1: number): [number, number] => [
  Math.hypot(Math.max(0, a0, -a1), Math.max(0, b0, -b1)),
  Math.hypot(Math.max(Math.abs(a0), Math.abs(a1)), Math.max(Math.abs(b0), Math.abs(b1))),
];

function zoneOf(f: Feature, axis: number, count: number): Zone {
  const b = reachOf(f);
  const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
  return b ? { count, along: [b[0][axis], b[1][axis]], out: ringOf(b[0][u], b[1][u], b[0][v], b[1][v]) } : { count, along: [-Infinity, Infinity], out: [0, Infinity] };
}

/**
 * Souměrnost, jak ji vidí druhý díl s obálkou `box` (ve svých osách): prvky, na které nedosáhne, pro něj neexistují. Skříň
 * s 40 otvory v přírubě je pro 78 lopatek uprostřed hladký prstenec – spočítá se jedna lopatka místo 78.
 */
export function symmetryNear(m: readonly number[], s: PartSymmetry, box: readonly [Vec3, Vec3], turnedSide = false): PartSymmetry {
  if (!s.n || !s.zones?.length) return s;
  const q = turnedSide ? inverse(m) : m;
  const [u, v] = [(s.axis + 1) % 3, (s.axis + 2) % 3];
  const at = (k: number, p: Vec3) => q[k * 3] * p[0] + q[k * 3 + 1] * p[1] + q[k * 3 + 2] * p[2] + q[9 + k];
  const c = box[0].map((x, i) => (x + box[1][i]) / 2) as Vec3;
  const along: [number, number] = [Infinity, -Infinity];
  let far = 0;
  for (let i = 0; i < 8; i++) {
    const p = [box[i & 1][0], box[(i >> 1) & 1][1], box[(i >> 2) & 1][2]] as Vec3;
    const a = at(s.axis, p);
    along[0] = Math.min(along[0], a);
    along[1] = Math.max(along[1], a);
    far = Math.max(far, Math.hypot(at(u, p) - at(u, c), at(v, p) - at(v, c)));
  }
  const mid = Math.hypot(at(u, c), at(v, c));
  const hit = s.zones.filter((z) => z.along[0] <= along[1] + 0.01 && z.along[1] >= along[0] - 0.01 && z.out[0] <= mid + far + 0.01 && z.out[1] >= mid - far - 0.01);
  return hit.length === s.zones.length ? s : { axis: s.axis, n: hit.reduce((n, z) => (n ? gcd(n, z.count) : z.count), 0) };
}

export function partSymmetry(doc: CadDoc): PartSymmetry | null {
  if (Object.keys(doc.bindings ?? {}).length || doc.activeConfig) return null;
  const list = doc.features.filter((f) => !f.suppressed && !f.rolled && f.type !== "sketch");
  let axis = -1;
  let n = 0;
  const zones: Zone[] = [];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (f.body) return null;
    const t = turned(f);
    if (t !== null) {
      if (axis >= 0 && t !== axis) return null;
      axis = t;
      continue;
    }
    // prvek mimo osu musí hned další prvek rozkopírovat dokola
    const p = list[++i];
    if (axis < 0 || !["extrude", "hole", "box", "cylinder", "cone", "tube", "sphere"].includes(f.type)) return null;
    if (!p || p.type !== "pattern" || p.kind !== "circular" || p.featureId !== f.id || p.body) return null;
    if (!only(p, [...BASE, "featureId", "kind", "count", "angle", "axis", "center"])) return null;
    if (p.angle !== 360 || AXES.indexOf(p.axis) !== axis || !onAxis(p.center, axis) || !Number.isInteger(p.count) || p.count < 2) return null;
    n = n ? gcd(n, p.count) : p.count;
    zones.push(zoneOf(f, axis, p.count));
  }
  return axis < 0 ? null : { axis: axis as 0 | 1 | 2, n, ...(zones.length ? { zones } : {}) };
}

const inverse = (m: readonly number[]): number[] => {
  const R = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  return [...R, ...[0, 1, 2].map((i) => -(R[i * 3] * m[9] + R[i * 3 + 1] * m[10] + R[i * 3 + 2] * m[11]))];
};

/**
 * Klíč polohy `m` (12 čísel: otočení po řádcích, posun; nezaokrouhlená – otočení by chybu na velkém průměru zvětšilo) tělesa vůči souměrnému dílu: polohy lišící se jen otočením o celou
 * výseč mají klíč stejný. `turnedSide` = souměrné je umístěné těleso (B), ne to, v jehož souřadnicích poloha je (A).
 */
export function symmetricKey(m: readonly number[], s: PartSymmetry, turnedSide = false): string | null {
  if (s.n === 1) return null;
  const q = turnedSide ? inverse(m) : [...m];
  const [u, v] = [(s.axis + 1) % 3, (s.axis + 2) % 3];
  // sloupce matice: posun a směry os umístěného tělesa; natočení se čte z prvního, který neleží v ose
  const cols: [number, number][] = [[q[9 + u], q[9 + v]], ...[0, 1, 2].map((j) => [q[u * 3 + j], q[v * 3 + j]] as [number, number])];
  const c = cols.find(([a, b]) => Math.hypot(a, b) > 1e-2);
  if (!c) return null;
  const step = s.n ? (2 * Math.PI) / s.n : 0;
  const at = Math.atan2(c[1], c[0]);
  // o vlas pod hranicí výseče = na hranici (zaokrouhlení polohy)
  const turn = step ? Math.floor(at / step + 1e-6) * step : at;
  const [co, si] = [Math.cos(turn), Math.sin(turn)];
  const spin = (a: number, b: number): [number, number] => [co * a + si * b, co * b - si * a];
  const out = [...q];
  for (let j = 0; j < 3; j++) [out[u * 3 + j], out[v * 3 + j]] = spin(q[u * 3 + j], q[v * 3 + j]);
  [out[9 + u], out[9 + v]] = spin(q[9 + u], q[9 + v]);
  return `${s.n}:${out.map((x) => Math.round(x * 1e7) || 0).join(",")}`;
}
