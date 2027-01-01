/** Vlna 28, SI28-08 – dvouproudový motor od zadání po výsledek: návrhový bod, části z rozměrů, let ve výšce, tabulka pro let letadla. */
import { num } from "../engine/kv";
import { tr } from "../i18n";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { bar, n3, watt } from "../w28potrubi/text";
import { axial } from "./axial";
import { engine, type Engine, type EngineIn, type Point } from "./engine";
import { deck, type DeckRow } from "./flight";
import { AIR, BURNT, isa, TurboError } from "./gas";
import type { EnginePart, Goal, PartWhat, TurboCmd } from "./parse";
import { enginePicture, pile } from "./picture";
import { radial } from "./radial";
import { against, pct, report, type Mark, type Report, type Table } from "./report";
import { axialMarks, radialMarks, turbineMarks } from "./run-stage";
import { turbine } from "./turbine";

export const partName = (w: PartWhat): string => ({ fan: tr("dmychadlo"), lp: tr("nízkotlaký kompresor"), hp: tr("vysokotlaký kompresor"), hpt: tr("vysokotlaká turbína"), lpt: tr("nízkotlaká turbína") })[w];
type Cmd = Extract<TurboCmd, { k: "engine" }>;
export type Built = { g: Engine; marks: Mark[]; facts: string[]; doubts: string[] };
/** části zadané rozměry se spočítají ve stavu, který je v motoru čeká, a jejich stlačení a účinnosti nahradí zadaná čísla */
export function buildEngine(c: Cmd): Built {
  const e: EngineIn = { ...c.in };
  const has = (w: PartWhat) => c.parts.find((p) => p.what === w);
  const facts: string[] = [];
  const doubts: string[] = [];
  const marks: Mark[] = [];
  if (new Set(c.parts.map((p) => p.what)).size !== c.parts.length) throw new TurboError(tr("některá část motoru je zadaná dvakrát"));
  const named = <T>(w: PartWhat, f: () => T): T => {
    try {
      return f();
    } catch (x) {
      if (!(x instanceof TurboError)) throw x;
      throw new TurboError(`${partName(w)}: ${x.message.replace(/^[^:]+: /, "")}`);
    }
  };
  const press = (p: EnginePart, T0: number, p0: number, m: number): { pr: number; poly: number; P: number } =>
    named(p.what, () => {
      if (p.cmd.k === "turbine") throw new TurboError(tr("do této části patří kompresor"));
      const q = { ...p.cmd.in, gas: AIR(), T0, p0, m };
      const r = p.cmd.k === "axial" ? axial(q as Parameters<typeof axial>[0]) : radial(q as Parameters<typeof radial>[0]);
      const top = "stages" in r ? r.mach : Math.max(r.in.mach, r.out.mach);
      if (top >= 1) throw new TurboError(tr("proud v lopatkách je nadzvukový (Mach {0}), program počítá jen podzvukové proudění", top.toFixed(2)));
      const mk = ("stages" in r ? axialMarks(r) : radialMarks(r))[0];
      marks.push({ ...mk, text: `${partName(p.what)}: ${mk.text}` });
      facts.push(tr("{0} z rozměrů: stlačení {1}, účinnost stupňů {2}, příkon {3}, otáčky {4} ot/min.", partName(p.what), n3(r.pr), pct(r.poly), watt(r.P), n3((p.cmd.in.om * 30) / Math.PI)));
      return { pr: r.pr, poly: r.poly, P: r.P };
    });
  const air = isa(e.h);
  const T2 = air.T * (1 + 0.2 * e.M ** 2);
  const p2 = air.p * (T2 / air.T) ** 3.5 * e.pd;
  const mc = e.m / (1 + e.bpr);
  const fan = has("fan");
  if (fan) {
    const r = press(fan, T2, p2, e.m);
    [e.fpr, e.eF] = [r.pr, r.poly];
  }
  const T13 = T2 * e.fpr ** (1 / 3.5 / e.eF);
  const lp = has("lp");
  if (lp) {
    const r = press(lp, T13, p2 * e.fpr, mc);
    e.lpr = e.fpr * r.pr;
    e.eL = Math.log(e.lpr) / 3.5 / Math.log((T13 * r.pr ** (1 / 3.5 / r.poly)) / T2);
  } else if (fan && !e.lpr) e.eL = e.eF;
  const lpr = e.lpr || e.fpr;
  const hp = has("hp");
  if (hp) {
    const r = press(hp, T2 * lpr ** (1 / 3.5 / e.eL), p2 * lpr, mc);
    e.opr = lpr * r.pr;
    e.eH = r.poly;
  }
  let g = engine(e);
  for (const w of ["hpt", "lpt"] as const) {
    const p = has(w);
    if (!p || p.cmd.k !== "turbine") continue;
    const at = g.design.stations.find((s) => s.id === (w === "hpt" ? "4" : "45"))!;
    const q = { ...p.cmd.in, gas: BURNT(), T0: at.T, p0: at.p, m: at.m };
    const r = named(w, () => turbine(q));
    if (r.mach >= 1) throw new TurboError(`${partName(w)}: ${tr("proud v lopatkách je nadzvukový (Mach {0}), program počítá jen podzvukové proudění", r.mach.toFixed(2))}`);
    const need = w === "hpt" ? g.design.work.thp : g.design.work.tlp;
    const poly = Math.log(r.T0 / q.T0) / (0.24981 * Math.log(r.p0 / q.p0));
    const mk = turbineMarks(r)[0];
    marks.push({ ...mk, text: `${partName(w)}: ${mk.text}` });
    const gap = r.P / need - 1;
    marks.push({ id: "balance", state: Math.abs(gap) < 0.03 ? "ok" : "bad", text: tr("{0} dává {1}, hřídel potřebuje {2}", partName(w), watt(r.P), watt(need)) });
    facts.push(tr("{0} z rozměrů: účinnost stupňů {1}, tlakový spád {2}.", partName(w), pct(poly), n3(r.er)));
    if (w === "hpt") e.eTH = Math.min(0.99, poly);
    else e.eTL = Math.min(0.99, poly);
    g = engine(e);
  }
  const same = (a: PartWhat, b: PartWhat) => {
    const [x, y] = [has(a), has(b)];
    if (x && y && Math.abs(x.cmd.in.om / y.cmd.in.om - 1) > 0.005) marks.push({ id: "shaft", state: "bad", text: tr("{0} a {1} jsou na jednom hřídeli, ale mají jiné otáčky", partName(a), partName(b)) });
  };
  same("hp", "hpt"), same("fan", "lp"), same("fan", "lpt"), same("lp", "lpt");
  return { g, marks, facts, doubts };
}
const HS = [0, 3000, 6000, 9000, 11_000];
const COL = ["#272425", "#1d4ed8", "#0f8a5f", "#d08a00", "#E03930"];
const sfcText = (v: number): string => `${n3(v * 1e6)} g/(kN·s)`;
const off = (v: number): string => `${v >= 0 ? "+" : "−"}${Math.abs(100 * v).toFixed(0)} %`;
const deckTable = (rows: readonly DeckRow[]): Table => ({ title: tr("Plný tah"), head: [tr("výška [m]"), "Mach", tr("tah [kN]"), tr("palivo [kg/s]"), "N1 [%]", tr("před turbínou [K]"), tr("vzorec letu: tah"), tr("vzorec letu: spotřeba")], rows: rows.map((r) => [String(r.h), r.M.toFixed(1), n3(r.F / 1000), n3(r.mf), r.N1.toFixed(0), r.T4.toFixed(0), off(r.dF), off(r.dB)]) });

export function runEngine(c: Cmd, goals: readonly Goal[]): Report {
  const b = buildEngine(c);
  const { g } = b;
  const fly = c.fly;
  const air = fly ? isa(fly.h, fly.dT) : isa(g.in.h);
  const V = fly ? (fly.V ?? (fly.M ?? 0) * air.a) : g.in.M * air.a;
  if (V / air.a >= 1) throw new TurboError(tr("program počítá jen podzvukový let, Mach pod 1"));
  const p: Point = fly ? g.at(air, V, fly.x) : g.design;
  const d = deck(g, HS, [0, 0.4, 0.8]);
  const marks = [...b.marks];
  const doubts = [...b.doubts];
  if (p.F <= 0) marks.push({ id: "thrust", state: "bad", text: tr("motor v tomto bodě netáhne, brzdí {0} N", n3(-p.F)) });
  marks.push(...against(goals, { thrust: p.F, sfc: p.F > 0 ? p.sfc : undefined, eta: V > 0 ? p.eta0 : undefined, ratio: p.opr }));
  if (p.N1 < 60) doubts.push(tr("otáčky dmychadla {0} %, pod 60 % turbíny nedrží stálý spád", p.N1.toFixed(0)));
  if (V / air.a > 0.9) doubts.push(tr("Mach {0} je nad 0,9, rázové vlny na vstupu výpočet nemá", (V / air.a).toFixed(2)));
  const worst = d.rows.reduce((m, r) => Math.max(m, Math.abs(r.dF)), 0);
  const worstB = d.rows.reduce((m, r) => Math.max(m, Math.abs(r.dB)), 0);
  const f = d.engine;
  const line = `motor ${Math.round(f.T0)} N spotřeba ${Number((f.sfc * 1e6).toPrecision(4))} g/kNs volnoběh ${Number((100 * f.idle).toFixed(1))} %`;
  const st = (id: string) => p.stations.find((s) => s.id === id)!;
  let sweep: { M: number; h: number; F: number; sfc: number }[] | undefined;
  const all = () => (sweep ??= HS.flatMap((h) => Array.from({ length: 9 }, (_, i) => i * 0.11).flatMap((M) => {
    const a = isa(h);
    const q = g.at(a, M * a.a, 1);
    return q.F > 0 ? [{ M, h, F: q.F, sfc: q.sfc }] : [];
  })));
  const lines = (y: (q: { F: number; sfc: number }) => number): Series[] => HS.map((h, i) => ({ name: `${n3(h / 1000)} km`, color: COL[i], pts: all().filter((q) => q.h === h).map((q) => [q.M, y(q)]) }));
  const where = fly ? tr("let ve výšce {0} m, Mach {1}, páka {2}", Math.round(fly.h), (V / air.a).toFixed(2), pct(fly.x)) : tr("návrhový bod: výška {0} m, Mach {1}", Math.round(g.in.h), g.in.M.toFixed(2));
  return report({
    title: tr("Dvouproudový motor"),
    kv: [["machine", "turbofan"], ["h", num(fly ? fly.h : g.in.h, 1, "m")], ["mach", num(V / air.a, 4)], ["v", num(V, 2, "m/s")], ["thrust", num(p.F, 2, "N")], ["thrust.core", num(p.Fcore, 2, "N")], ["thrust.fan", num(p.Ffan, 2, "N")], ["fuel", num(p.mf, 5, "kg/s")], ["sfc", num(p.F > 0 ? p.sfc * 1e6 : undefined, 3, "g/kNs")], ["n1", num(p.N1, 2)], ["n2", num(p.N2, 2)], ["m", num(p.m0, 3, "kg/s")], ["bpr", num(p.bpr, 3)], ["fpr", num(p.fpr, 4)], ["opr", num(p.opr, 3)], ["t4", num(p.T4, 1, "K")], ["eta.thermal", num(p.etaT, 4)], ["eta.prop", num(V > 0 ? p.etaP : undefined, 4)], ["eta", num(V > 0 ? p.eta0 : undefined, 4)], ["thrust.sl", num(f.T0, 1, "N")], ["sfc.sl", num(f.sfc * 1e6, 3, "g/kNs")], ["idle.sl", num(f.idle, 4)], ["let.thrust.error", num(worst, 3)], ["let.fuel.error", num(worstB, 3)], ["energy.error", num(Math.abs(p.energy), 6)]],
    marks, doubts,
    rows: [
      [tr("Tah"), `${n3(p.F / 1000)} kN (${tr("jádro {0} kN, obtok {1} kN", n3(p.Fcore / 1000), n3(p.Ffan / 1000))})`], [tr("Palivo"), `${n3(p.mf)} kg/s (${n3(p.mf * 3600)} kg/h)`], [tr("Měrná spotřeba"), p.F > 0 ? sfcText(p.sfc) : tr("netáhne")], [tr("Otáčky dmychadla a jádra"), `${p.N1.toFixed(1)} %, ${p.N2.toFixed(1)} %`],
      [tr("Průtok vzduchu, obtokový poměr"), `${n3(p.m0)} kg/s, ${n3(p.bpr)}`], [tr("Stlačení dmychadla a celkové"), `${n3(p.fpr)}, ${n3(p.opr)}`], [tr("Před turbínou a za ní"), `${Math.round(p.T4)} K, ${Math.round(st("5").T)} K`], [tr("Za kompresorem"), `${Math.round(st("3").T)} K, ${bar(st("3").p)}`],
      [tr("Trysky: jádro a obtok"), `${n3(p.v9)} m/s${p.choked[0] ? ` (${tr("ucpaná")})` : ""}, ${n3(p.v19)} m/s${p.choked[1] ? ` (${tr("ucpaná")})` : ""}`], [tr("Tepelná účinnost"), pct(p.etaT)], ...(V > 0 ? [[tr("Pohonná a celková účinnost"), `${pct(p.etaP)}, ${pct(p.eta0)}`]] : []),
    ],
    tables: [deckTable(d.rows)],
    facts: [...b.facts, ...(p.cap ? [p.cap === "T4" ? tr("Plný tah omezuje teplota před turbínou {0} K.", Math.round(p.T4)) : tr("Plný tah omezují otáčky dmychadla {0} %.", n3(g.in.Nmax))] : [])],
    notes: [where, tr("Vzorec, kterým let letadla počítá dvouproudový motor, se od tohoto oběhu liší v tahu nejvýš o {0} a ve spotřebě o {1}.", pct(worst), pct(worstB)),
      tr("Meze výpočtu: oběh se stálými vlastnostmi vzduchu a spalin, bez odběru vzduchu a chlazení lopatek; mimo návrh turbíny drží spád a stupně účinnost, zrychlování motoru se nepočítá. Jen podzvukový let.")],
    hand: [...(c.text ? [{ to: tr("Pro let a kabinu: tah, spotřeba a otáčky přímo z oběhu"), line: `motor stroj [${c.text}]` }] : []), { to: tr("Pro let jen vzorcem: tah na místě a spotřeba"), line }],
    picture: (o = {}) => enginePicture(p.stations, p.bpr, o.width),
    chart: (o = {}) => pile([
      chartSvg({ x: "Mach", y: tr("plný tah [kN]"), zero: true, series: lines((q) => q.F / 1000), width: o.width ?? 560, height: o.height ?? 250 }),
      chartSvg({ x: "Mach", y: `${tr("měrná spotřeba")} [g/(kN·s)]`, series: lines((q) => q.sfc * 1e6), width: o.width ?? 560, height: o.height ?? 250 }),
    ]),
  });
}
