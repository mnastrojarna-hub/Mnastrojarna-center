/**
 * Vlna 28, LT28-09 – letadlo jako prvek `model` systémové simulace (LT28-06): výchylky, plyn a brzdy jsou signály, polohu, úhly a
 * přetížení z něj berou regulátory. Serva a hydraulika (LT28-10) se tak počítají s letem najednou.
 */
import type { Custom, Dim } from "../w28soustava/model";
import { spin } from "./force";
import { AT, Body, INPUTS, NEUTRAL, type Env, type Inputs, type Tell } from "./body";
import type { Plane } from "./plane";

/** veličiny, které letadlo vydává; jednotka v SI, úhly v rad */
export const OUT: readonly { key: string; dim: Dim; unit: string }[] = [
  { key: "north", dim: "m", unit: "m" }, { key: "east", dim: "m", unit: "m" }, { key: "h", dim: "m", unit: "m" }, { key: "agl", dim: "m", unit: "m" },
  { key: "V", dim: "m/s", unit: "m/s" }, { key: "cas", dim: "m/s", unit: "m/s" }, { key: "mach", dim: "", unit: "" }, { key: "gs", dim: "m/s", unit: "m/s" }, { key: "vz", dim: "m/s", unit: "m/s" },
  { key: "alpha", dim: "rad", unit: "rad" }, { key: "beta", dim: "rad", unit: "rad" }, { key: "phi", dim: "rad", unit: "rad" }, { key: "theta", dim: "rad", unit: "rad" }, { key: "psi", dim: "rad", unit: "rad" }, { key: "gamma", dim: "rad", unit: "rad" }, { key: "track", dim: "rad", unit: "rad" },
  { key: "p", dim: "rad/s", unit: "rad/s" }, { key: "q", dim: "rad/s", unit: "rad/s" }, { key: "r", dim: "rad/s", unit: "rad/s" },
  { key: "mass", dim: "", unit: "kg" }, { key: "fuel", dim: "", unit: "kg" }, { key: "thrust", dim: "N", unit: "N" }, { key: "flow", dim: "", unit: "kg/s" }, { key: "qS", dim: "N", unit: "N" },
  { key: "over", dim: "rad", unit: "rad" }, { key: "leg", dim: "m", unit: "m" }, { key: "lat", dim: "rad", unit: "rad" }, { key: "lon", dim: "rad", unit: "rad" },
  { key: "nx", dim: "", unit: "g" }, { key: "ny", dim: "", unit: "g" }, { key: "nz", dim: "", unit: "g" },
  // tlak vzduchu (výškoměr) a úhel náběhu, nad kterým vztlak dál neroste
  { key: "ps", dim: "Pa", unit: "Pa" }, { key: "amax", dim: "rad", unit: "rad" }, { key: "amin", dim: "rad", unit: "rad" },
  { key: "CL", dim: "", unit: "" }, { key: "CD", dim: "", unit: "" },
];
/** závisejí přímo na výchylkách */
const DIRECT = ["nx", "ny", "nz", "CL", "CD"];
const pick = (t: Tell, b: Body, y: ArrayLike<number>): number[] => [
  y[0], y[1], t.h, t.h - b.env.ground, t.V, t.cas, t.M, t.gs, t.climb, t.alpha, t.beta, t.phi, t.th, t.psi, Math.atan2(t.climb, t.gs), Math.atan2(t.ve, t.vn),
  y[10], y[11], y[12], t.m, t.fuel, t.T, t.flow, 0.5 * b.air.rho * t.V ** 2 * b.p.aero.S, t.over, b.legs.length ? Math.max(...b.legs) : 0, t.lat, t.lon, t.nx, t.ny, t.nz, b.air.p, b.table.amax, b.table.amin, b.aero.CL, b.aero.CD,
];
export const engineKey = (i: number): string => `N${i + 1}`;
/** tah motoru N */
export const thrustKey = (i: number): string => `T${i + 1}`;
/** otáčky dmychadla a jádra motoru zadaného strojem, 1 = návrhový bod */
export const spinKeys = (p: Plane): { i: number; fan: string; core: string }[] => p.engines.flatMap((e, i) => (e.cycle ? [{ i, fan: `fan${i + 1}`, core: `core${i + 1}` }] : []));

export function flightModel(p: Plane, env: Env, y0: ArrayLike<number>): Custom {
  const b = new Body(p, env);
  const n = p.engines.length;
  const turns = spinKeys(p);
  const u: Inputs = { ...NEUTRAL };
  const put = (v: ArrayLike<number>) => INPUTS.forEach((k, i) => (u[k] = v[i]));
  const scale = Array.from({ length: b.n }, (_, i) => (i < AT.v ? 10 : i < AT.q ? 10 : i < AT.w ? 1 : i < AT.n ? 0.1 : i < AT.n + n ? 1 : 1000));
  const fuel = p.tanks.length ? b.load.fuel : Infinity;
  const mid = new Float64Array(b.n);
  const off = new Set<number>();
  let empty = false;
  return {
    y0: Array.from(y0), scale,
    outputs: [...OUT.map(({ key, dim }) => ({ key, dim })), ...p.engines.map((_, i) => ({ key: engineKey(i), dim: "" as const })), ...p.engines.map((_, i) => ({ key: thrustKey(i), dim: "N" as const })), ...turns.flatMap((q) => [q.fan, q.core].map((key) => ({ key, dim: "" as const })))],
    direct: DIRECT,
    out(t, y, v, to) {
      put(v);
      b.run(t, y, u);
      pick(b.tell(y), b, y).forEach((q, i) => (to[i] = q));
      for (let i = 0; i < n; i++) (to[OUT.length + i] = y[AT.n + i]), (to[OUT.length + n + i] = b.each[i]);
      turns.forEach((q, k) => ([to[OUT.length + 2 * n + 2 * k], to[OUT.length + 2 * n + 2 * k + 1]] = spin(p.engines[q.i], b.air, b.aero.V, y[AT.n + q.i])!));
    },
    rate(t, y, v, dy) {
      put(v);
      b.rate(t, y, u, dy);
    },
    // vyprázdnění nádrží a výpadek motoru mění pravou stranu skokem
    guards: (t, y) => [fuel === Infinity ? 1 : fuel - y[AT.n + n], ...p.engines.map((_, i) => (env.fail?.[i] === undefined || off.has(i) ? 1 : env.fail[i]! - t))].map((g, i) => (i === 0 && empty ? 1 : g)),
    fire(i) {
      if (i) off.add(i - 1);
      else empty = true;
    },
    energy: (y) => b.energy(y),
    power(t, y, v) {
      put(v);
      b.run(t, y, u);
      const { thrust, aero, gear } = b.work;
      const w = aero + gear;
      // spálené palivo odnáší svou pohybovou a polohovou energii
      let gone = 0;
      if (b.flow) {
        for (let i = 0; i < mid.length; i++) mid[i] = y[i];
        const e0 = b.energy(mid);
        mid[AT.n + n] += 1;
        gone = (e0 - b.energy(mid)) * b.flow;
      }
      return { in: thrust, loss: gone - w };
    },
  };
}
