/**
 * MO28-06: barevná mapa výseku rozkopírovaná na celý rotující díl – výsek a jeho zrcadlo dokola osy. Roviny řezu se nekreslí
 * (uvnitř dílu nejsou), plochy kopií mají čísla skutečných ploch dílu, aby šly v obarveném modelu vybrat.
 */
import type { StrengthOut } from "./job";
import type { V3 } from "./mesh";
import type { Sector } from "./sector";

type Map3 = NonNullable<StrengthOut["map"]>;
/** víc trojúhelníků by 3D okno zbytečně brzdilo; pak se kreslí jeden trojúhelník místo čtyř */
export const MAP_LIMIT = 300_000;

const TAU = 2 * Math.PI;
const gap = (a: number, b: number) => Math.abs(((((a - b + Math.PI) % TAU) + TAU) % TAU) - Math.PI);

export function wholeMap(m: Map3, s: Sector, n: number, p: V3, d: V3): Map3 {
  const nv = m.x.length / 3;
  const nt = m.t.length;
  const copies = 2 * n;
  const out: Map3 = { x: new Float32Array(3 * nv * copies), t: new Uint32Array(nt * copies), vm: new Float32Array(nv * copies), u: new Float32Array(3 * nv * copies), g: new Int32Array(m.g.length * copies) };
  /** plocha téže skupiny, jejíž těžiště leží v daném úhlu */
  const faceAt = (f: number, turn: (a: number) => number): number => {
    const g = s.group[f] ?? -1;
    if (g < 0) return f;
    const want = turn(s.at[f]);
    let best = f;
    for (let k = 0; k < s.group.length; k++) if (s.group[k] === g && gap(s.at[k], want) < gap(s.at[best], want)) best = k;
    return best;
  };
  for (let c = 0; c < copies; c++) {
    const mirror = c % 2 === 1;
    const a = Math.floor(c / 2) * (TAU / n);
    // zrcadlo podle první roviny výseku (úhel a0), potom pootočení: úhel → ±úhel + posun
    const shift = mirror ? 2 * s.a0 + a : a;
    const [co, si] = [Math.cos(shift), Math.sin(shift)];
    const put = (src: Float32Array, to: Float32Array, i: number, o: V3) => {
      const v = [src[3 * i] - o[0], src[3 * i + 1] - o[1], src[3 * i + 2] - o[2]];
      const dot = (e: V3) => v[0] * e[0] + v[1] * e[1] + v[2] * e[2];
      const [x, y0, z] = [dot(s.e1), dot(s.e2), dot(d)];
      const y = mirror ? -y0 : y0;
      const [X, Y] = [co * x - si * y, si * x + co * y];
      for (let k = 0; k < 3; k++) to[3 * (c * nv + i) + k] = o[k] + X * s.e1[k] + Y * s.e2[k] + z * d[k];
    };
    for (let i = 0; i < nv; i++) {
      put(m.x, out.x, i, p);
      put(m.u, out.u, i, [0, 0, 0]);
      out.vm[c * nv + i] = m.vm[i];
    }
    for (let i = 0; i < nt; i += 3) {
      out.t[c * nt + i] = c * nv + m.t[i];
      out.t[c * nt + i + 1] = c * nv + m.t[i + (mirror ? 2 : 1)];
      out.t[c * nt + i + 2] = c * nv + m.t[i + (mirror ? 1 : 2)];
    }
    for (let i = 0; i < m.g.length; i += 3) {
      const o = c * m.g.length + i;
      out.g[o] = c * nt + m.g[i];
      out.g[o + 1] = m.g[i + 1];
      out.g[o + 2] = faceAt(m.g[i + 2], (q) => (mirror ? -q : q) + shift);
    }
  }
  return out;
}
