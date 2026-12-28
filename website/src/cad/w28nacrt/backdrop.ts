/** NA28-01: obraz modelu pod skicou – šedý stín tělesa, plocha v rovině skici a hrany. Jen čísla, bez jádra a bez DOM. */
import { planeBasis } from "../defaults";
import type { MeshData, SketchPlane, Vec2 } from "../types";

/** nad tolik trojúhelníků se stín celého tělesa nekreslí (zůstane plocha v rovině skici a hrany) */
export const SHADE_MAX = 60_000;
const FLAT = 0.01;

export type Backdrop = { shade: string; face: string; lines: string; flat: string; bounds: Vec2[] };

export function backdropOf(m: Pick<MeshData, "vertices" | "triangles" | "lines">, plane: SketchPlane): Backdrop {
  const b = planeBasis(plane);
  const loc = (src: ArrayLike<number>, i: number): [number, number, number] => {
    const d = [src[3 * i] - b.origin[0], src[3 * i + 1] - b.origin[1], src[3 * i + 2] - b.origin[2]];
    const on = (v: readonly number[]) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    return [on(b.x), on(b.y), on(b.n)];
  };
  const f = (p: readonly number[]) => `${+p[0].toFixed(3)},${+p[1].toFixed(3)}`;
  const n = m.vertices.length / 3;
  const P = Array.from({ length: n }, (_, i) => loc(m.vertices, i));
  // záběr: plocha v rovině skici, bez ní celý model
  const on = P.filter((p) => Math.abs(p[2]) < FLAT);
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of on.length > 2 ? on : P) [x0, y0, x1, y1] = [Math.min(x0, p[0]), Math.min(y0, p[1]), Math.max(x1, p[0]), Math.max(y1, p[1])];
  const shade: string[] = [];
  const face: string[] = [];
  const all = m.triangles.length / 3 <= SHADE_MAX;
  for (let i = 0; i + 2 < m.triangles.length; i += 3) {
    const [p, q, s] = [P[m.triangles[i]], P[m.triangles[i + 1]], P[m.triangles[i + 2]]];
    const area = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
    if (Math.abs(area) < 1e-9) continue;
    const flat = Math.abs(p[2]) < FLAT && Math.abs(q[2]) < FLAT && Math.abs(s[2]) < FLAT;
    if (!flat && (!all || area < 0)) continue; // odvrácená strana kryje totéž
    // všechny stejným směrem: jedna cesta s pravidlem nonzero se překrytím neztmaví
    (flat ? face : shade).push(`M${f(p)}L${f(area > 0 ? q : s)}L${f(area > 0 ? s : q)}Z`);
  }
  const lines: string[] = [];
  const inPlane: string[] = [];
  for (let i = 0; i + 1 < m.lines.length / 3; i += 2) {
    const [p, q] = [loc(m.lines, i), loc(m.lines, i + 1)];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6) continue;
    (Math.abs(p[2]) < FLAT && Math.abs(q[2]) < FLAT ? inPlane : lines).push(`M${f(p)}L${f(q)}`);
  }
  return { shade: shade.join(""), face: face.join(""), lines: lines.join(""), flat: inPlane.join(""), bounds: x1 >= x0 ? [[x0, y0], [x1, y1]] : [] };
}
