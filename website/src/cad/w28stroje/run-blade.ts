/** Vlna 28, SI28-08 – vrtule a ventilátor od zadání po výsledek: pracovní bod, závislost na postupné rychlosti nebo průtoku, průběh po listu. */
import { num } from "../engine/kv";
import { tr } from "../i18n";
import { waterMu, waterPv, waterRho, G } from "../w28potrubi/fluid";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { n3, watt } from "../w28potrubi/text";
import { along, checkBlades, ducted, propeller, type Blades, type Cut, type Disc, type Duct, type Medium } from "./blade";
import { FOILS } from "./foil";
import { bisect, isa, RAD, SEA, TurboError } from "./gas";
import type { BladeSpec, FanCmd, Goal, PropCmd, Where } from "./parse";
import { bladePicture, pile, triangles } from "./picture";
import { against, degs, loadLine, pct, report, type Mark, type Report, type Size, type Table } from "./report";

const [BLUE, RED, DARK] = ["#1d4ed8", "#E03930", "#272425"];
export function mediumOf(w: Where): Medium & { pv?: number } {
  if (w.water) return { rho: waterRho(w.water.t), mu: waterMu(w.water.t), a: 1480, pv: waterPv(w.water.t) };
  const a = isa(w.h, w.dT);
  return { rho: a.rho, mu: (1.458e-6 * a.T ** 1.5) / (a.T + 110.4), a: a.a };
}
const where = (w: Where, m: Medium): string => (w.water ? tr("voda {0} °C", n3(w.water.t)) : tr("vzduch ve výšce {0} m, hustota {1} kg/m³", Math.round(w.h), n3(m.rho)));
/** zadání → lopatky; co se doplnilo, jde do poznámek */
export function bladesOf(b: BladeSpec, notes: string[]): Blades {
  if (b.from && !b.chord) throw new TurboError(tr("rozměry lopatek se měří z dílu, ale žádný není otevřený"), tr("otevři díl, nebo napiš průměr, tětivy a úhly"));
  const R = b.D! / 2;
  const hub = (b.hub ?? 0.15 * b.D!) / 2;
  if (b.hub === undefined) notes.push(tr("náboj nezadán, počítá se s průměrem {0} mm (15 % průměru)", Math.round(hub * 2000)));
  const foil = b.foil ?? FOILS["clark-y"]();
  if (!b.foil) notes.push(tr("profil nezadán, počítá se s profilem {0}", foil.name));
  const twist = b.pitch
    ? Array.from({ length: 21 }, (_, i) => {
      const r = hub + ((R - hub) * i) / 20;
      return [r, Math.atan(b.pitch! / (2 * Math.PI * r)) + b.set] as const;
    })
    : b.twist!.map(([r, a]) => [r, a + b.set] as const);
  const out: Blades = { n: b.n!, R, hub, chord: b.chord!, twist, foil };
  checkBlades(out);
  return out;
}
/** platnost po listu: podíl listu mimo Re, odtržení, Mach */
function judgeCuts(cuts: readonly Cut[], b: Blades, free: boolean): { marks: Mark[]; doubts: string[] } {
  const marks: Mark[] = [];
  const doubts: string[] = [];
  const total = cuts.reduce((s, c) => s + Math.abs(c.dT), 0) || 1;
  const part = (f: (c: Cut) => boolean) => cuts.filter(f).reduce((s, c) => s + Math.abs(c.dT), 0) / total;
  const top = Math.max(...cuts.map((c) => c.mach));
  if (top >= 1) throw new TurboError(tr("špička lopatky se pohybuje nadzvukově (Mach {0}), program počítá jen podzvukové proudění", top.toFixed(2)), tr("zmenši otáčky, průměr nebo postupnou rychlost"));
  const off = part((c) => c.stalled && c.alpha > 0);
  const neg = part((c) => c.stalled && c.alpha <= 0);
  if (off > 0.25) marks.push({ id: "stall", state: "bad", text: tr("proud je odtržený na {0} tahu listu, zmenši úhel nastavení nebo zvětši postupnou rychlost či průtok", pct(off)) });
  else if (off > 0.03) marks.push({ id: "stall", state: "warn", text: tr("proud se odtrhává na {0} tahu listu", pct(off)) });
  else marks.push({ id: "stall", state: "ok", text: tr("proud na listu drží, k odtržení zbývá {0}°", Math.max(0, Math.min(...cuts.filter((c) => Math.abs(c.dT) > 0.3 * (total / cuts.length)).map((c) => c.spare))).toFixed(1)) });
  if (neg > 0.1) doubts.push(tr("úhel náběhu pod změřeným rozsahem profilu na {0} listu", pct(neg)));
  if (top > 0.75) marks.push({ id: "mach", state: "warn", text: tr("špička má Mach {0}, nad 0,75 roste odpor rázovými vlnami a výpočet je jen orientační", top.toFixed(2)) });
  const re = cuts.map((c) => c.re);
  const out = part((c) => c.re < 0.7 * b.foil.re[0] || c.re > 1.6 * b.foil.re[1]);
  if (out > 0.25) doubts.push(tr("Reynoldsovo číslo {0} až {1} tisíc, profil {2} je změřený od {3} do {4} tisíc", Math.round(Math.min(...re) / 1000), Math.round(Math.max(...re) / 1000), b.foil.name, Math.round(b.foil.re[0] / 1000), Math.round(b.foil.re[1] / 1000)));
  const sig = Math.max(...cuts.map((c) => c.sigma));
  if (!free && sig > 1) doubts.push(tr("lopatky jsou u náboje blíž než jedna tětiva (hustota mříže {0}), vliv sousedů se nepočítá", sig.toFixed(2)));
  return { marks, doubts };
}
const pick = (cuts: readonly Cut[], n = 7): Cut[] => Array.from({ length: n }, (_, i) => cuts[Math.round(((cuts.length - 1) * i) / (n - 1))]);
const cutRows = (cuts: readonly Cut[], R: number): string[][] => pick(cuts).map((c) => [(c.r / R).toFixed(2), n3(c.c * 1000), degs(c.beta), degs(c.alpha), c.cl.toFixed(2), n3(c.re / 1000), c.mach.toFixed(2), n3(c.dT)]);
const cutHead = (): string[] => ["r/R", tr("tětiva [mm]"), tr("úhel nastavení"), tr("úhel náběhu"), "cl", tr("Re [tis.]"), "Mach", tr("tah [N/m]")];
const cutTable = (cuts: readonly Cut[], R: number): Table => ({ title: tr("Po listu"), head: cutHead(), rows: cutRows(cuts, R) });

export type PropRun = { b: Blades; m: Medium; d: Disc; J: number; ct: number; cp: number; eta: number; sweep: { V: number; T: number; P: number; eta: number }[]; notes: string[] };
export function solveProp(c: PropCmd): PropRun {
  const notes: string[] = [];
  const b = bladesOf(c.blades, notes);
  const m = mediumOf(c.at);
  const n = c.om / (2 * Math.PI);
  const D = 2 * b.R;
  const at = (V: number, k?: number) => propeller(b, V, c.om, m, k);
  const d = at(c.V);
  const [ct, cp] = [d.T / (m.rho * n * n * D ** 4), d.P / (m.rho * n ** 3 * D ** 5)];
  // průběh po postupné rychlosti až k nulovému tahu
  const sweep: PropRun["sweep"] = [];
  const pitch = Math.max(0.3, 2 * Math.PI * 0.75 * Math.tan(Math.max(0.03, along(b.twist, 0.75 * b.R)))) * n * b.R;
  const end = Math.max(1.5 * pitch, 1.1 * c.V);
  for (let i = 0; i <= 24; i++) {
    const V = (end * i) / 24;
    if (Math.hypot(V, c.om * b.R) / m.a >= 0.99) break;
    const q = at(V, i ? 30 : undefined);
    if (q.T <= 0 && V > c.V) break;
    sweep.push({ V, T: q.T, P: q.P, eta: q.T > 0 && q.P > 0 ? (q.T * V) / q.P : 0 });
  }
  return { b, m, d, J: c.V / (n * D), ct, cp, eta: d.T > 0 && d.P > 0 ? (d.T * c.V) / d.P : 0, sweep, notes };
}
const lineChart = (o: Size, x: string, y: string, pts: [number, number][], color: string, mark?: { x: number; y: number; text: string }, extra: Series[] = []) => chartSvg({ x, y, zero: true, width: o.width ?? 560, height: o.height ?? 210, series: [{ color, pts, ...(extra.length ? { name: y } : {}) }, ...extra], ...(mark ? { mark } : {}) });

export function runProp(c: PropCmd, goals: readonly Goal[]): Report {
  const r = solveProp(c);
  const { b, m, d } = r;
  const j = judgeCuts(d.cuts, b, true);
  const marks: Mark[] = [...j.marks];
  if (d.T <= 0) marks.push({ id: "thrust", state: "bad", text: tr("vrtule při této rychlosti netáhne, brzdí {0} N", n3(-d.T)) });
  marks.push(...against(goals, { thrust: d.T, power: d.P, eta: c.V > 0 ? r.eta : undefined }));
  // ideální disk: nejmenší možný výkon pro daný tah (Rankine a Froude)
  const vi = -c.V / 2 + Math.sqrt(c.V ** 2 / 4 + Math.max(0, d.T) / (2 * m.rho * Math.PI * b.R ** 2));
  const ideal = d.T > 0 ? d.T * (c.V + vi) : 0;
  const best = r.sweep.reduce((a, s) => (s.eta > a.eta ? s : a), r.sweep[0]);
  const t0 = r.sweep[0];
  const torque = d.P / c.om;
  const line = loadLine(c.om, torque);
  // let počítá tah na místě a výkon u hladiny moře, s hustotou je zmenší sám
  const sigma = m.rho / 1.225;
  const motor = d.T > 0 && t0.T > 0 && r.eta > 0.05 ? `motor ${Math.round(t0.T / Math.cbrt(sigma))} N vrtule ${Number((d.P / sigma / 1000).toPrecision(4))} kW účinnost ${Number((100 * r.eta).toFixed(1))} %` : "";
  const notes = [
    ...r.notes, where(c.at, m),
    tr("Profil {0}, změřená data: {1}.", b.foil.name, b.foil.source),
    tr("Meze výpočtu: lopatkové elementy s hybností, ztráta na špičce a u náboje podle Prandtla, osové přitékání, tuhý list, bez vlivu trupu a bez zúžení proudu za vrtulí. Proti změřeným vrtulím 229 mm se tah liší na místě o −3 až +10 %, za letu do 20 %, příkon do 15 %; u jednoho rotoru s širokým listem na místě výpočet tah nadhodnotil až o 43 %."),
  ];
  return report({
    title: tr("Vrtule"),
    kv: [["machine", "propeller"], ["d", num(2000 * b.R, 2, "mm")], ["blades", String(b.n)], ["foil", b.foil.id], ["rpm", num((c.om * 30) / Math.PI, 2, "rpm")], ["v", num(c.V, 3, "m/s")], ["rho", num(m.rho, 4, "kg/m3")], ["thrust", num(d.T, 4, "N")], ["power", num(d.P, 3, "W")], ["torque", num(torque, 4, "Nm")], ["eta", num(r.eta, 4)], ["j", num(r.J, 4)], ["ct", num(r.ct, 5)], ["cp", num(r.cp, 5)], ["thrust.static", num(t0.T, 3, "N")], ["power.static", num(t0.P, 2, "W")], ["eta.best", num(best.eta, 4)], ["v.best", num(best.V, 2, "m/s")], ["power.ideal", num(ideal, 2, "W")], ["mach.tip", num(Math.max(...d.cuts.map((q) => q.mach)), 3)], ["stalled", num(d.cuts.filter((q) => q.stalled).length / d.cuts.length, 3)]],
    marks, doubts: [...j.doubts, ...(c.blades.doubts ?? [])],
    rows: [
      [tr("Tah"), `${n3(d.T)} N`], [tr("Příkon na hřídeli"), watt(d.P)], [tr("Krouticí moment"), `${n3(torque)} N·m`], [tr("Účinnost"), c.V > 0 ? pct(r.eta) : tr("na místě se neurčuje")],
      [tr("Poměrný postup V/(n·D)"), n3(r.J)], [tr("Součinitele tahu a příkonu"), `cT ${r.ct.toFixed(4)}, cP ${r.cp.toFixed(4)}`], [tr("Na místě"), `${n3(t0.T)} N, ${watt(t0.P)}`], [tr("Nejlepší účinnost"), tr("{0} při {1} m/s", pct(best.eta), n3(best.V))], [tr("Nejmenší možný příkon pro tento tah"), watt(ideal)],
    ],
    tables: [cutTable(d.cuts, b.R)], notes,
    hand: [{ to: tr("Pro příkaz soustava (moment vrtule podle otáček)"), line }, ...(motor ? [{ to: tr("Pro příkaz let"), line: motor }] : [])],
    picture: (o = {}) => pile([bladePicture(d.cuts.map((q) => ({ r: q.r, c: q.c, v: q.alpha / RAD, bad: q.stalled })), b.R, `${tr("úhel náběhu")} [°]`, o.width), triangles([pick(d.cuts, 5)[1], pick(d.cuts, 5)[3]].map((q) => ({ name: `r ${Math.round(q.r * 1000)} mm`, t: { U: c.om * q.r, ca: q.va, cu: c.om * q.r - q.vt, wu: q.vt } })), o.width)]),
    chart: (o = {}) => pile([
      lineChart(o, tr("postupná rychlost [m/s]"), tr("tah [N]"), r.sweep.map((s) => [s.V, s.T]), BLUE, { x: c.V, y: d.T, text: `${n3(d.T)} N` }),
      lineChart(o, tr("postupná rychlost [m/s]"), tr("účinnost [%]"), r.sweep.map((s) => [s.V, 100 * s.eta]), RED, c.V > 0 ? { x: c.V, y: 100 * r.eta, text: pct(r.eta) } : undefined),
      lineChart(o, tr("poloměr [mm]"), tr("tah na délku listu [N/m]"), d.cuts.map((q) => [q.r * 1000, q.dT]), DARK),
    ]),
  });
}

export type FanRun = { b: Blades; m: Medium & { pv?: number }; d: Duct; q: number; curve: { q: number; dp: number; eta: number; P: number }[]; notes: string[]; gulp: number };
export function solveFan(c: FanCmd): FanRun {
  const notes: string[] = [];
  const b = bladesOf({ ...c.blades, hub: c.blades.hub ?? 0.4 * (c.blades.D ?? 0) }, notes);
  if (c.blades.hub === undefined) notes.push(tr("náboj nezadán, počítá se s průměrem {0} mm (40 % průměru)", Math.round(b.hub * 2000)));
  const m = mediumOf(c.at);
  const at = (q: number, n?: number) => ducted(b, q, c.om, m, c.recover, n);
  const area = Math.PI * (b.R ** 2 - b.hub ** 2);
  const qMax = area * c.om * b.R * Math.tan(Math.max(0.1, along(b.twist, b.R) + 0.12));
  const curve = Array.from({ length: 26 }, (_, i) => {
    const q = qMax * (0.15 + (1.15 * i) / 25);
    const d = at(q, 24);
    return { q, dp: d.dp, P: d.P, eta: d.P > 0 ? (d.dp * q) / d.P : 0 };
  }).filter((p) => p.dp > 0);
  let q = c.q!;
  if (c.net) {
    const k = c.net.dp / c.net.q ** 2;
    const f = (x: number) => at(x).dp - k * x * x;
    // nejvyšší průtok, kde charakteristika protne síť
    let hi = qMax * 1.4;
    let lo = hi;
    while (lo > 0.05 * qMax && f(lo) < 0) [hi, lo] = [lo, lo * 0.97];
    if (f(lo) < 0) throw new TurboError(tr("ventilátor tlak sítě nepřekoná při žádném průtoku"), tr("zvětši otáčky nebo úhly lopatek, nebo zmenši odpor sítě"));
    q = lo === hi ? lo : bisect(f, lo, hi);
  }
  const d = at(q);
  const w = d.cuts.reduce((a, x) => (x.w > a.w ? x : a), d.cuts[0]);
  return { b, m, d, q, curve, notes, gulp: (1.1 * w.va ** 2 + 0.3 * w.w ** 2) / (2 * G) };
}
export function runFan(c: FanCmd, goals: readonly Goal[]): Report {
  const r = solveFan(c);
  const { b, m, d, q } = r;
  const j = judgeCuts(d.cuts, b, false);
  const eta = d.P > 0 ? (d.dp * q) / d.P : 0;
  const marks: Mark[] = [...j.marks];
  if (d.dp <= 0) marks.push({ id: "thrust", state: "bad", text: tr("kolo při tomto průtoku tlak nezvyšuje") });
  if (m.pv !== undefined) marks.push((SEA.p - m.pv) / (m.rho * G) > 1.3 * r.gulp ? { id: "cavitation", state: "ok", text: tr("bez kavitace: z hladiny ve výšce kola je k dispozici {0} m, potřeba {1} m", n3((SEA.p - m.pv) / (m.rho * G)), n3(r.gulp)) } : { id: "cavitation", state: "bad", text: tr("kavitace: potřeba {0} m, z hladiny ve výšce kola je k dispozici {1} m", n3(r.gulp), n3((SEA.p - m.pv) / (m.rho * G))) });
  marks.push(...against(goals, { thrust: d.T, power: d.P, eta, dp: d.dp, head: d.dp / (m.rho * G) }));
  const swirl = d.cuts.reduce((s, x) => s + (c.om * x.r - x.vt) * 2, 0) / d.cuts.length;
  const at75 = pick(d.cuts, 5);
  const torque = d.P / c.om;
  const air = !c.at.water;
  const kpa = (v: number) => (Math.abs(v) >= 10_000 ? `${n3(v / 1e5)} bar` : `${n3(v)} Pa`);
  const line = loadLine(c.om, torque);
  return report({
    title: tr("Ventilátor v plášti"),
    kv: [["machine", "fan"], ["d", num(2000 * b.R, 2, "mm")], ["hub", num(2000 * b.hub, 2, "mm")], ["blades", String(b.n)], ["foil", b.foil.id], ["rpm", num((c.om * 30) / Math.PI, 2, "rpm")], ["q", num(q, 5, "m3/s")], ["dp", num(d.dp, 2, "Pa")], ["power", num(d.P, 2, "W")], ["torque", num(torque, 4, "Nm")], ["eta", num(eta, 4)], ["thrust", num(d.T, 2, "N")], ["swirl", num(swirl, 3, "m/s")], ["mach.tip", num(Math.max(...d.cuts.map((x) => x.mach)), 3)], ["npsh.r", num(air ? undefined : r.gulp, 3, "m")]],
    marks, doubts: [...j.doubts, ...(c.blades.doubts ?? [])],
    rows: [[tr("Průtok"), `${n3(q)} m³/s (${n3(q * 3600)} m³/h)`], [tr("Zvýšení tlaku"), kpa(d.dp)], [tr("Příkon na hřídeli"), watt(d.P)], [tr("Účinnost kola"), pct(eta)], [tr("Krouticí moment"), `${n3(torque)} N·m`], [tr("Osová rychlost"), `${n3(d.cuts[0].va)} m/s`], [tr("Rotace za kolem"), `${n3(swirl)} m/s`]],
    tables: [cutTable(d.cuts, b.R)],
    notes: [...r.notes, where(c.at, m), tr("Profil {0}, změřená data: {1}.", b.foil.name, b.foil.source), c.recover ? tr("Rozváděč vrací {0} rotace do tlaku.", pct(c.recover)) : tr("Rotace za kolem se počítá jako ztracená; rozváděcí lopatky ji zčásti vrátí (slovo rozváděč)."),
      tr("Meze výpočtu: lopatkové elementy v plášti bez spáry, osová rychlost po poloměru stejná, bez ztrát na vstupu, v kanálu a v motoru. Skutečný ventilátor má tlak i účinnost nižší.")],
    hand: [{ to: tr("Pro příkaz soustava (moment ventilátoru podle otáček)"), line }],
    picture: (o = {}) => pile([bladePicture(d.cuts.map((x) => ({ r: x.r, c: x.c, v: x.alpha / RAD, bad: x.stalled })), b.R, `${tr("úhel náběhu")} [°]`, o.width), triangles([at75[0], at75[4]].map((x) => ({ name: `r ${Math.round(x.r * 1000)} mm`, t: { U: c.om * x.r, ca: x.va, cu: 2 * (c.om * x.r - x.vt), wu: c.om * x.r - 2 * (c.om * x.r - x.vt) } })), o.width)]),
    chart: (o = {}) => pile([
      lineChart(o, tr("průtok [m³/s]"), tr("tlak [Pa]"), r.curve.map((p) => [p.q, p.dp]), BLUE, { x: q, y: d.dp, text: kpa(d.dp) }, c.net ? [{ name: tr("síť"), color: DARK, pts: r.curve.map((p) => [p.q, (c.net!.dp * p.q ** 2) / c.net!.q ** 2]) }] : []),
      lineChart(o, tr("průtok [m³/s]"), tr("účinnost [%]"), r.curve.map((p) => [p.q, 100 * p.eta]), RED, { x: q, y: 100 * eta, text: pct(eta) }),
    ]),
  });
}
