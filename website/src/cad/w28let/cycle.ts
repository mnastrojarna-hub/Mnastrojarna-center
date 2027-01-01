/**
 * Vlna 28, LT28-09 a SI28-08 – dvouproudový motor letadla přímo z oběhu (w28stroje/engine). Plyn v oběhu má stálé vlastnosti, takže tah
 * a palivo jsou úměrné tlaku vzduchu a zbývá závislost na teplotě, Machově čísle a podílu tahu. Ta se počítá po uzlech sítě, až když
 * tam letadlo doletí, a mezi uzly se prokládá; oběh v každém kroku výpočtu by let zdržel stokrát.
 */
import { tr } from "../i18n";
import { engine, type Engine as Cycle, type EngineIn } from "../w28stroje/engine";
import { flightEngine } from "../w28stroje/flight";
import { TurboError } from "../w28stroje/gas";
import { parseTurboLine } from "../w28stroje/parse";
import { buildEngine } from "../w28stroje/run-engine";
import type { Air } from "./atmos";
import { FlightError } from "./plane";

const [DT, DM] = [10, 0.08];
const [T0, T1] = [180, 330];
/** nad Mach 0,96 oběh neplatí, drží se poslední hodnota */
const M1 = 0.96;
/** uzel: největší tah na Pa a křivka od něj k volnoběhu – podíl tahu, palivo na Pa, otáčky obou hřídelů v % */
type Node = { F: number; s: number[]; mf: number[]; n1: number[]; n2: number[] };
export type Deck = { T0: number; sfc: number; idle: number; thrust: (air: Air, V: number) => number; /** palivo kg/s při podílu největšího tahu */ burn: (air: Air, V: number, share: number) => number; /** otáčky dmychadla a jádra, 1 = návrhový bod */ spin: (air: Air, V: number, share: number) => [number, number] };

const at = (c: readonly number[], s: readonly number[], x: number): number => {
  if (x >= s[0]) return c[0];
  let i = 1;
  while (i < s.length - 1 && s[i] > x) i++;
  if (x <= s[i]) return c[i];
  return c[i] + ((x - s[i]) / (s[i - 1] - s[i])) * (c[i - 1] - c[i]);
};
function node(g: Cycle, T: number, M: number): Node {
  const p = 50_000;
  const air = { T, p, rho: p / (287.05 * T), a: Math.sqrt(1.4 * 287.05 * T) };
  const V = M * air.a;
  const top = g.at(air, V, 1);
  const n: Node = { F: top.F / p, s: [1], mf: [top.mf / p], n1: [top.N1], n2: [top.N2] };
  if (!(top.F > 0)) return { ...n, F: 0 };
  for (let T4 = top.T4 * 0.96; T4 > 300; T4 *= 0.96) {
    let q;
    try {
      q = g.run(air, V, T4);
    } catch (e) {
      // pod nejmenším výkonem už oběh rovnováhu nemá, křivka tam končí
      if (!(e instanceof TurboError)) throw e;
      break;
    }
    if (q.N1 < g.in.idle || q.F <= 0 || q.F / top.F >= n.s[n.s.length - 1]) break;
    n.s.push(q.F / top.F), n.mf.push(q.mf / p), n.n1.push(q.N1), n.n2.push(q.N2);
  }
  return n;
}
export function makeDeck(e: EngineIn): Deck {
  const g = engine(e);
  const sea = flightEngine(g);
  const grid = new Map<number, Node>();
  const get = (i: number, j: number): Node => {
    const k = 100 * i + j;
    let n = grid.get(k);
    if (!n) grid.set(k, (n = node(g, T0 + i * DT, j * DM)));
    return n;
  };
  const mix = (air: Air, V: number, f: (n: Node) => number): number => {
    const x = (Math.min(T1 - 1e-6, Math.max(T0, air.T)) - T0) / DT;
    const y = Math.min(M1 - 1e-9, Math.max(0, V / air.a)) / DM;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, w] = [x - i, y - j];
    return (1 - u) * ((1 - w) * f(get(i, j)) + w * f(get(i, j + 1))) + u * ((1 - w) * f(get(i + 1, j)) + w * f(get(i + 1, j + 1)));
  };
  // pod volnoběhem motor dobíhá: palivo i otáčky klesají k nule s tahem
  const low = (s: number) => (sea.idle > 0 ? Math.min(1, Math.max(0, s / sea.idle)) : 1);
  return {
    T0: sea.T0, sfc: sea.sfc, idle: sea.idle,
    thrust: (air, V) => air.p * mix(air, V, (n) => n.F),
    burn: (air, V, s) => (s > 0 ? low(s) * air.p * mix(air, V, (n) => at(n.mf, n.s, s)) : 0),
    spin: (air, V, s) => (s > 0 ? [low(s) * mix(air, V, (n) => at(n.n1, n.s, s)) * 0.01, low(s) * mix(air, V, (n) => at(n.n2, n.s, s)) * 0.01] : [0, 0]),
  };
}
const kept = new Map<string, Deck>();
/** táž zadání podle objektu: let se ptá v každém kroku */
const quick = new WeakMap<EngineIn, Deck>();
/** tabulka motoru; stejné motory letadla ji sdílejí */
export function deckOf(e: EngineIn): Deck {
  const was = quick.get(e);
  if (was) return was;
  const k = JSON.stringify(e);
  let d = kept.get(k);
  if (!d) {
    if (kept.size > 7) kept.delete(kept.keys().next().value!);
    kept.set(k, (d = makeDeck(e)));
  }
  quick.set(e, d);
  return d;
}
/** zadání z hranatých závorek `motor stroj [průtok 120 kg/s obtok 5 …]`: totéž, co smí být za `stroj motor` */
export function readCycle(text: string): { cycle: EngineIn; notes: string[] } {
  try {
    const c = parseTurboLine(`stroj motor ${text}`)!;
    if (c.k !== "engine") throw new TurboError(tr("čekám dvouproudový motor"));
    if (c.fly || c.goals.length) throw new TurboError(tr("výšku, rychlost a meze určuje let, do závorek patří jen motor"));
    const b = buildEngine(c);
    const bad = b.marks.find((m) => m.state === "bad");
    if (bad) throw new TurboError(bad.text);
    return { cycle: b.g.in, notes: [...b.facts, ...b.marks.filter((m) => m.state === "warn").map((m) => m.text), ...b.doubts] };
  } catch (e) {
    if (!(e instanceof TurboError)) throw e;
    throw new FlightError(tr("motor ze stroje: {0}", e.message.replace(/^[^:]+: /, "")));
  }
}
