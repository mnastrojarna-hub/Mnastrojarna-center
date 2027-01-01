/** Vlna 28, LT28-02 – hydraulický akumulátor s dusíkem: kolik oleje dá mezi dvěma tlaky a za jak dlouho ho vydá. */
import { tr } from "../i18n";
import { PATM } from "../w28pneu/air";
import { timeCheck } from "../w28pneu/cylinder";
import { solveTime, steady } from "../w28pneu/solve";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { OilNet } from "./net";
import { emptyAt, orifice, stored, type Gas, type Oil } from "./oil";

export type AccIn = {
  V: number;
  /** přetlaky Pa: plnicí, nabito, po vydání */
  p0: number;
  from: number;
  to: number;
  /** 1 = izotermicky, 1,4 = adiabaticky; bez zadání podle doby vydání */
  n?: number;
  /** kudy olej odchází: konstanta clony, nebo stálý průtok */
  k?: number;
  q?: number;
  /** protitlak za clonou Pa */
  back?: number;
  /** potřebný objem m³ a dovolená doba s */
  need?: number;
  limit?: number;
  oil: Oil;
};
export type AccOut = {
  /** exponent použitý ve výsledku */
  n: number;
  /** využitelný objem m³ a jeho meze (adiabaticky – izotermicky) */
  volume: number;
  range: [number, number];
  /** teplota dusíku na konci °C při nabití na 20 °C */
  t2: number;
  time?: number;
  span?: [number, number];
  /** největší průtok m³/s */
  flow?: number;
  /** nejmenší akumulátor pro požadovaný objem m³ */
  size?: number;
  samples: { t: number; p: number; v: number }[];
  checks: Check[];
  notes: string[];
  doubts: string[];
};
/** vydání do minuty se bere bez výměny tepla */
const FAST = 60;
const gasOf = (q: AccIn, n: number): Gas => ({ V: q.V, p0: q.p0 + PATM, full: q.from + PATM, n });
/** olej vydaný mezi tlaky: nabito a vychladlo na `from`, pak polytropa */
export const given = (q: AccIn, n: number): number => {
  const g = gasOf(q, n);
  return stored(g, g.full)[0] - stored(g, Math.max(q.to + PATM, emptyAt(g)))[0];
};
/** vydání do nádrže clonou: čas na tlak `to` a průběh */
export function drain(q: AccIn, n: number, back = (q.back ?? 0) + PATM): { time?: number; flow: number; samples: AccOut["samples"] } {
  return steady(1e-4, (tol, maxSteps) => {
    const g = gasOf(q, n);
    const net = new OilNet(q.oil, q.from);
    const tank = net.fixed(back);
    const acc = net.volume(1e-5, g.full, { gas: g });
    net.link(acc, tank, "valve", (a, b) => orifice(q.k!, a - b));
    const samples: AccOut["samples"] = [];
    const goal = q.to + PATM;
    let time: number | undefined;
    net.watch({ guards: () => [time === undefined ? net.nodes[acc].p - goal : 1], fire: (_i, t) => ((time = t), true) });
    const guess = given(q, n) / orifice(q.k!, Math.max(1e4, goal - back));
    let flow = 0;
    solveTime(net, net.y0, 0, 20 * guess + 1e-3, {
      tol, maxSteps, hmax: guess / 20,
      step: (t, y) => {
        net.read(y);
        const p = net.nodes[acc].p;
        flow = Math.max(flow, orifice(q.k!, p - back));
        samples.push({ t, p, v: stored(g, p)[0] });
      },
    });
    return { ...(time === undefined ? {} : { time }), flow, samples };
  });
}
export function solveAcc(q: AccIn): AccOut {
  if (!(q.to < q.from)) throw new Error(tr("hydraulika: konečný tlak musí být nižší než tlak při nabití"));
  if (!(q.p0 < q.from)) throw new Error(tr("hydraulika: plnicí tlak dusíku musí být nižší než tlak při nabití"));
  const checks: Check[] = [];
  const notes: string[] = [];
  const doubts: string[] = [];
  const time = (n: number): ReturnType<typeof drain> | null => {
    if (q.k !== undefined) return drain(q, n);
    if (q.q === undefined) return null;
    const v = given(q, n);
    const g = gasOf(q, n);
    return { time: v / q.q, flow: q.q, samples: Array.from({ length: 41 }, (_, i) => i / 40).map((s) => {
      const left = stored(g, g.full)[0] - s * v;
      return { t: (s * v) / q.q!, p: g.full * ((g.V - stored(g, g.full)[0]) / (g.V - left)) ** n, v: left };
    }) };
  };
  const [ad, is] = [time(1.4), time(1)];
  const n = q.n ?? ((ad?.time ?? 0) > FAST ? 1 : 1.4);
  const main = n === 1 ? is : n === 1.4 ? ad : time(n);
  const volume = given(q, n);
  const t2 = 293.15 * ((q.to + PATM) / (q.from + PATM)) ** ((n - 1) / n) - 273.15;
  const litres = (v: number) => `${n3(v * 1000)} l`;
  const size = q.need === undefined ? undefined : (q.V * q.need) / given(q, n);
  if (q.need !== undefined) checks.push(volume >= q.need ? { id: "loss", state: "ok", text: tr("akumulátor vydá {0}, potřeba je {1}", litres(volume), litres(q.need)) } : { id: "loss", state: "bad", text: tr("akumulátor vydá jen {0} z potřebných {1}; potřeba je alespoň {2}", litres(volume), litres(q.need), litres(size!)) });
  const span: [number, number] | undefined = main?.time === undefined ? undefined : q.n === undefined ? [Math.min(ad!.time!, is!.time!) * 0.95, Math.max(ad!.time!, is!.time!) * 1.05] : [main.time * 0.95, main.time * 1.05];
  if (q.limit !== undefined) {
    if (main?.time === undefined || !span) throw new Error(tr("hydraulika: k dovolené době zadejte, kudy olej odtéká (clona 5, nebo průtok 60 l/min)"));
    checks.push(timeCheck(tr("vydání oleje"), main.time, span, q.limit));
  }
  // dusík naplní celý akumulátor dřív, než tlak klesne na žádaný
  if (emptyAt(gasOf(q, n)) > q.to + PATM) checks.push({ id: "loss", state: "warn", text: tr("akumulátor se vyprázdní už při {0} bar, níž tlak spadne naráz – snižte plnicí tlak", n3((emptyAt(gasOf(q, n)) - PATM) / 1e5)) });
  else if (q.p0 > 0.9 * q.to) checks.push({ id: "speed", state: "warn", text: tr("plnicí tlak {0} bar je nad 90 % nejnižšího tlaku {1} bar – vak nebo píst bude narážet na ventil", n3(q.p0 / 1e5), n3(q.to / 1e5)) });
  if ((q.from + PATM) / (q.p0 + PATM) > 4) checks.push({ id: "speed", state: "warn", text: tr("tlak při nabití je víc než čtyřnásobek plnicího – vakový akumulátor to běžně nesnese, ověřte v katalogu") });
  if (q.from > 200e5) doubts.push(tr("dusík nad 200 bar se nechová jako ideální plyn"));
  if (q.n === undefined) notes.push(n === 1 ? tr("vydání trvá přes minutu, počítá se se stálou teplotou dusíku (izotermicky)") : tr("počítá se bez výměny tepla (adiabaticky, n 1,4), rychlé vydání do minuty"));
  if (!main) notes.push(tr("odtok nezadaný (clona 5, nebo průtok 60 l/min), doba se nepočítá"));
  if (q.oil.air > 0) notes.push(tr("objem potrubí a stlačení oleje mimo akumulátor se nepočítá"));
  return { n, volume, range: [given(q, 1.4), given(q, 1)], t2, ...(main?.time === undefined ? {} : { time: main.time, span }), ...(main ? { flow: main.flow } : {}), ...(size === undefined ? {} : { size }), samples: main?.samples ?? [], checks, notes, doubts };
}
export const accLimits = (): string => tr("Meze výpočtu: dusík jako ideální plyn do 200 bar, při nabití vyrovnaný na okolní teplotu. Skutečný výsledek leží mezi stavem bez výměny tepla a stálou teplotou.");
