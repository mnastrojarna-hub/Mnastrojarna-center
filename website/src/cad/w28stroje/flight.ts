/**
 * Vlna 28, SI28-08 – motor pro let letadla (LT28-09). `flightEngine` má stejné vstupy jako tah a spotřeba v `let`: vzduch {T, p, rho, a},
 * rychlost m/s, tah N; vrací tah N a spotřebu kg/s přímo z oběhu. Příkaz `let` zná dvouproudový motor jen vzorcem (tah na místě, spotřeba, volnoběh),
 * proto se k němu dopočítá i nejlepší řádek a skutečná odchylka toho vzorce od oběhu.
 */
import type { Engine, Point } from "./engine";
import { isa, SEA, TurboError, type Air } from "./gas";

export type FlightEngine = { kind: "fan"; T0: number; idle: number; /** kg/(N·s) na místě u hladiny */ sfc: number; thrustMax: (air: Air, V: number) => number; burn: (air: Air, V: number, T: number) => number };
/** vzorec letu: pokles tahu dvouproudového motoru s výškou a Machem a růst spotřeby */
export function simpleThrust(T0: number, air: Air, V: number): number {
  const M = V / air.a;
  const q = 1 + 0.2 * M * M;
  const th = (air.T / SEA.T) * q;
  return T0 * (air.p / SEA.p) * q ** 3.5 * Math.max(0.05, 1 - 0.49 * (M * M + 1e-6) ** 0.25 - (th > 1.05 ? (3 * (th - 1.05)) / (1.5 + M) : 0));
}
export const simpleBurn = (sfc: number, air: Air, V: number, T: number): number => sfc * (1 + 1.2 * (V / air.a)) * Math.sqrt(air.T / SEA.T) * T;

export function flightEngine(g: Engine): FlightEngine {
  const sl = isa(0);
  const top = g.at(sl, 0, 1);
  const low = g.at(sl, 0, 0);
  /** poloha páky pro žádaný tah */
  const lever = (air: Air, V: number, T: number): Point => {
    const full = g.at(air, V, 1);
    if (T >= full.F) return full;
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 22; i++) {
      const x = (lo + hi) / 2;
      if (g.at(air, V, x).F > T) hi = x;
      else lo = x;
    }
    return g.at(air, V, hi);
  };
  return { kind: "fan", T0: top.F, idle: Math.max(0, low.F / top.F), sfc: top.sfc, thrustMax: (air, V) => Math.max(0, g.at(air, V, 1).F), burn: (air, V, T) => lever(air, V, T).mf };
}
export type DeckRow = { h: number; M: number; F: number; mf: number; sfc: number; N1: number; T4: number; /** vzorec letu proti oběhu */ dF: number; dB: number };
/** tabulka plného tahu po výškách a Machu a odchylka jednoduchého vzorce letu */
export function deck(g: Engine, hs: readonly number[], Ms: readonly number[]): { rows: DeckRow[]; engine: FlightEngine; miss: number } {
  const f = flightEngine(g);
  let miss = 0;
  const rows = hs.flatMap((h) =>
    Ms.flatMap((M): DeckRow[] => {
      const air = isa(h);
      try {
        const p = g.at(air, M * air.a, 1);
        return [{ h, M, F: p.F, mf: p.mf, sfc: p.sfc, N1: p.N1, T4: p.T4, dF: simpleThrust(f.T0, air, M * air.a) / p.F - 1, dB: simpleBurn(f.sfc, air, M * air.a, p.F) / p.mf - 1 }];
      } catch (e) {
        if (!(e instanceof TurboError)) throw e;
        miss++;
        return [];
      }
    }),
  );
  return { rows, engine: f, miss };
}
