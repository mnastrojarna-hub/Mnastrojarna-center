/**
 * VE28-09: souměrnost dílu kolem osy podle jeho postupu. Disk s 72 drážkami vypadá z každé lopatky stejně, a tak se dvojice
 * lopatka × disk spočítá jednou a ne dvaasedmdesátkrát.
 *
 * Bere se jen to, co je z postupu jisté: rotace o 360° kolem osy, souosý válec / kužel / trubka a prvek, který hned za ním
 * rozkopíruje kruhové pole 360° kolem téže osy. Cokoli jiného (zaoblení, výběr plochy, výrazy, stavy…) = souměrnost neznámá.
 */
import type { CadDoc, Feature, Vec3 } from "../types";

/** osa rovnoběžná s X / Y / Z (0–2) procházející počátkem dílu; `n` = počet stejných výsečí, 0 = plně rotační */
export type PartSymmetry = { axis: 0 | 1 | 2; n: number };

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

export function partSymmetry(doc: CadDoc): PartSymmetry | null {
  if (Object.keys(doc.bindings ?? {}).length || doc.activeConfig) return null;
  const list = doc.features.filter((f) => !f.suppressed && !f.rolled && f.type !== "sketch");
  let axis = -1;
  let n = 0;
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
    if (n === 1) return null;
  }
  return axis < 0 ? null : { axis: axis as 0 | 1 | 2, n };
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
  return out.map((x) => Math.round(x * 1e7) || 0).join(",");
}
