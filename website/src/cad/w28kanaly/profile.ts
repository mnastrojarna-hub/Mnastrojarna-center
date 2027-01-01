/**
 * Vlna 28, SI28-05 – rozložení rychlosti ve vstupním otvoru: ustálené proudění dlouhým kanálem téhož průřezu (Poissonova rovnice
 * v průřezu), u turbulentního proudu zploštělé na sedminu mocniny. Vrací násobek střední rychlosti v bodě otvoru.
 */
import type { V3 } from "../w28tunel/job";
import type { Opening } from "./openings";

export function profileOf(o: Opening, turbulent: boolean): (p: V3) => number {
  const n = o.out;
  const far = o.loop.reduce((a, p) => (Math.hypot(...p.map((v, i) => v - o.at[i])) > Math.hypot(...a.map((v, i) => v - o.at[i])) ? p : a));
  const e = far.map((v, i) => v - o.at[i]);
  const l = Math.hypot(...e);
  const u = e.map((v) => v / l) as V3;
  const w: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const flat = (p: V3): [number, number] => [p.reduce((a, v, i) => a + (v - o.at[i]) * u[i], 0), p.reduce((a, v, i) => a + (v - o.at[i]) * w[i], 0)];
  const poly = o.loop.map(flat);
  const inside = (x: number, y: number) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > y !== poly[j][1] > y && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c;
    return c;
  };
  const M = 61;
  const s = (2.04 * l) / (M - 1);
  const at = (i: number) => (i - (M - 1) / 2) * s;
  const on = new Uint8Array(M * M);
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) on[j * M + i] = inside(at(i), at(j)) ? 1 : 0;
  const f = new Float64Array(M * M);
  for (let k = 0; k < 400; k++)
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) if (on[j * M + i]) {
      const q = j * M + i;
      f[q] += 1.88 * ((f[q - 1] + f[q + 1] + f[q - M] + f[q + M] + 1) / 4 - f[q]);
    }
  if (turbulent) {
    const top = f.reduce((a, b) => Math.max(a, b), 0);
    for (let q = 0; q < f.length; q++) f[q] = (Math.max(0, f[q]) / top) ** (1 / 7);
  }
  const mean = (f.reduce((a, b) => a + b, 0) * s * s) / o.area;
  return (p) => {
    const [x, y] = flat(p).map((v) => v / s + (M - 1) / 2);
    const [i, j] = [Math.floor(x), Math.floor(y)];
    if (i < 0 || j < 0 || i >= M - 1 || j >= M - 1) return 0;
    const [a, b] = [x - i, y - j];
    const q = j * M + i;
    return ((1 - b) * ((1 - a) * f[q] + a * f[q + 1]) + b * ((1 - a) * f[q + M] + a * f[q + M + 1])) / mean;
  };
}
