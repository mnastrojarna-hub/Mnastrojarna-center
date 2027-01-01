/** Vlna 28, LT28-03 – plnění a vyprázdnění nádoby přes trysku, ventil nebo hadici. Jednotky SI, tlaky v zadání jsou přetlaky. */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { bar } from "../w28potrubi/text";
import { ms as seconds, spread } from "./cylinder";
import { PATM, T0, type Orifice, massFlow } from "./air";
import { AirNet, type Heat } from "./net";
import { anr } from "./sim";
import { solveTime } from "./solve";

export type TankIn = {
  V: number;
  fill: boolean;
  /** přetlak zdroje (plnění) a počáteční přetlak v nádobě */
  p: number;
  from?: number;
  /** cílový přetlak */
  to?: number;
  o: Orifice;
  /** součinitel přestupu tepla; 0 = bez výměny, Infinity = stálá teplota */
  heat?: Heat;
  /** dovolený čas */
  limit?: number;
};
/**
 * Přestup tepla do stěny nádoby W/(m²·K) a jeho rozsah, zvolené podle měření (Dutton, Coverdill: Experiments to Study the Gaseous
 * Discharge and Filling of Vessels, Int. J. Engng Ed. 13, 1997): při plnění proud vzduchu stěnu ofukuje, při vyprázdnění ne.
 */
export const TANK_HEAT = { fill: [150, 30, Infinity], empty: [20, 5, 100] } as const;
export type TankOut = { time?: number; to: number; t2: number; flow: number; air: number; leak: number; samples: { t: number; p: number; T: number }[] };
/** cíl, když není zadaný: 95 % rozdílu – k úplnému vyrovnání se tlak jen blíží */
export const targetOf = (q: TankIn): number => q.to ?? (q.fill ? (q.from ?? 0) + 0.95 * (q.p - (q.from ?? 0)) : 0.05 * q.p);

export function solveTank(q: TankIn, o: { heat?: Heat; C?: number; tol?: number } = {}): TankOut {
  const heat = o.heat ?? q.heat ?? TANK_HEAT[q.fill ? "fill" : "empty"][0];
  const net = new AirNet(heat);
  const P = q.p + PATM;
  const start = q.fill ? (q.from ?? 0) + PATM : P;
  const goal = targetOf(q) + PATM;
  const far = net.fixed(q.fill ? P : PATM);
  const or: Orifice = { C: q.o.C * (o.C ?? 1), b: q.o.b };
  // válcová nádoba s délkou 2,5 průměru
  const d = (q.V / (0.625 * Math.PI)) ** (1 / 3);
  const n = net.volume(q.V, 3 * Math.PI * d * d, start);
  net.link(far, n, or);
  const samples: TankOut["samples"] = [];
  let hit: number | undefined;
  net.watch({ guards: (_t, y) => (net.read(y), [q.fill ? goal - net.nodes[n].p : net.nodes[n].p - goal]), fire: (_i, t) => ((hit = t), true) });
  // čas kritického plnění je měřítko; desetinásobek stačí i na dojezd k 99,9 %
  const tau = q.V / (or.C * 1e5);
  let leak = 0;
  const m0 = net.mass(net.y0);
  const end = solveTime(net, net.y0, 0, 30 * tau, {
    tol: o.tol ?? 1e-5, hmax: tau / 20,
    step: (t, y) => {
      net.read(y);
      samples.push({ t, p: net.nodes[n].p, T: net.nodes[n].t });
      leak = Math.max(leak, Math.abs(net.mass(y) - m0) / m0);
    },
  });
  net.read(end.y);
  const flow = massFlow(or, Math.max(P, start), T0, q.fill ? start : PATM, T0);
  return { time: hit, to: goal, t2: net.nodes[n].t, flow, air: anr(Math.abs(end.y[net.nodes[far].i])), leak, samples };
}

export type TankResult = TankOut & { range: [number, number]; checks: Check[]; doubts: string[] };
/** výpočet s rozptylem podle výměny tepla a vodivosti ±10 % */
export function runTank(q: TankIn): TankResult {
  const from = q.fill ? (q.from ?? 0) : q.p;
  const to = targetOf(q);
  if (q.fill ? to >= q.p || to <= from : to >= from || to <= 0) throw new Error(tr("pneumatika: tlak v nádobě nemůže z {0} dojít na {1} (zdroj nebo okolí má {2})", bar(from), bar(to), bar(q.fill ? q.p : 0)));
  const r = solveTank(q);
  const near = TANK_HEAT[q.fill ? "fill" : "empty"];
  const all = [...(q.heat === undefined ? [{ heat: near[1] }, { heat: near[2] }] : []), { C: 0.9 }, { C: 1.1 }].map((o) => solveTank(q, o).time);
  const range = spread(r.time!, all);
  const checks: Check[] = [];
  const s = (v: number) => seconds(v);
  if (q.limit !== undefined) {
    const t = r.time!;
    if (t > q.limit) checks.push({ id: "loss", state: "bad", text: tr("trvá {0}, dovoleno je {1}", s(t), s(q.limit)) });
    else if (range[1] > q.limit) checks.push({ id: "loss", state: "warn", text: tr("trvá {0} z dovolených {1}, ale nejistota sahá do {2}", s(t), s(q.limit), s(range[1])) });
    else checks.push({ id: "loss", state: "ok", text: tr("trvá {0} z dovolených {1}", s(t), s(q.limit)) });
  }
  return { ...r, range, checks, doubts: q.p > 12e5 ? [tr("tlak nad 12 bar")] : [] };
}
