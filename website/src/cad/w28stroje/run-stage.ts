/** Vlna 28, SI28-08 – kompresor, turbína a čerpadlo od zadání po výsledek: trojúhelníky po stupních, mapa podle průtoku a otáček, odtržení, kavitace. */
import { num } from "../engine/kv";
import { tr } from "../i18n";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { G } from "../w28potrubi/fluid";
import { bar, n3, watt } from "../w28potrubi/text";
import { axial, type AxIn, type AxOut } from "./axial";
import { RAD, TurboError, type Gas } from "./gas";
import type { Goal } from "./parse";
import { channelPicture, pile, triangles } from "./picture";
import { gulich, pump, type PumpIn } from "./pump";
import { radial, type RadIn, type RadLoss, type RadOut } from "./radial";
import { against, degs, loadLine, pct, report, type Mark, type Report, type Size } from "./report";
import { turbine, type TuIn, type TuOut } from "./turbine";

const COL = ["#1d4ed8", "#0f8a5f", "#E03930", "#8795a5"];
const rpm = (om: number): string => `${n3((om * 30) / Math.PI)} ot/min`;
const inlet = (g: Gas, T0: number, p0: number): string => tr("{0}, na vstupu {1} K a {2} (celkový stav)", g.name, n3(T0), bar(p0));
/** řada po průtoku a otáčkách; body, které neprojdou, v grafu chybí */
function map<T>(m: number, om: number, run: (m: number, om: number) => T | null): { k: number; pts: { m: number; r: T }[] }[] {
  return [0.8, 0.9, 1].map((k) => ({
    k,
    pts: Array.from({ length: 49 }, (_, i) => m * (0.4 + 0.025 * i)).flatMap((x) => {
      try {
        const r = run(x, om * k);
        return r ? [{ m: x, r }] : [];
      } catch (e) {
        if (e instanceof TurboError) return [];
        throw e;
      }
    }),
  }));
}
const curves = <T>(a: ReturnType<typeof map<T>>, y: (r: T) => number): Series[] => a.map((q, i) => ({ name: tr("{0} % otáček", Math.round(q.k * 100)), color: COL[i], pts: q.pts.map((p) => [p.m, y(p.r)]) }));
const duo = (o: Size, x: string, ys: [string, Series[], { x: number; y: number; text: string }][]) => pile(ys.map(([y, series, mark]) => chartSvg({ x, y, series: [...series, { color: "none", pts: [[mark.x, mark.y]] }], mark, width: o.width ?? 560, height: o.height ?? 230 })));

export const axialMarks = (r: AxOut): Mark[] => {
  const rows = r.stages.flatMap((s, i) => [["R", s.rotor], ["S", s.stator]].map(([k, q]) => ({ name: `${k}${i + 1}`, q: q as AxOut["stages"][number]["rotor"] })));
  const bad = rows.filter(({ q }) => q.df > 0.6 || q.haller < 0.65 || q.deq > 2.2);
  const warn = rows.filter(({ q }) => q.df > 0.53 || q.haller < 0.72 || Math.abs(q.i) > 8 * RAD);
  const say = (a: typeof rows) => a.map(({ name, q }) => tr("{0} (difuze {1}, zpomalení {2}, náběh {3})", name, q.df.toFixed(2), q.haller.toFixed(2), degs(q.i))).join("; ");
  return [bad.length ? { id: "stall", state: "bad", text: tr("proud se v mřížích odtrhne: {0}", say(bad)) } : warn.length ? { id: "stall", state: "warn", text: tr("malá rezerva do odtržení: {0}", say(warn)) } : { id: "stall", state: "ok", text: tr("bez odtržení: difuzní součinitel nejvýš {0} (mez 0,6), zpomalení nejméně {1} (mez 0,72)", Math.max(...rows.map((x) => x.q.df)).toFixed(2), Math.min(...rows.map((x) => x.q.haller)).toFixed(2)) }];
};
const fast = (M: number): { marks: Mark[]; doubts: string[] } => {
  if (M >= 1) throw new TurboError(tr("proud v lopatkách je nadzvukový (Mach {0}), program počítá jen podzvukové proudění", M.toFixed(2)), tr("zmenši otáčky, průtok nebo zvětši průřez"));
  return { marks: [], doubts: M > 0.8 ? [tr("Mach v lopatkách {0}, nad 0,8 rostou ztráty rázovými vlnami, které výpočet nemá", M.toFixed(2))] : [] };
};
export function runAxial(q: AxIn, goals: readonly Goal[]): Report {
  const r = axial(q);
  const f = fast(r.mach);
  const marks = [...axialMarks(r), ...against(goals, { power: r.P, eta: r.eta, ratio: r.pr })];
  const solid = Math.max(...r.stages.flatMap((s) => [s.rotor.sigma, s.stator.sigma]));
  if (solid > 2.2 || Math.min(...r.stages.flatMap((s) => [s.rotor.sigma, s.stator.sigma])) < 0.5) f.doubts.push(tr("hustota mříže {0} je mimo rozsah korelací 0,5 až 2,2", n3(solid)));
  let grid: ReturnType<typeof map<AxOut>> | undefined;
  const all = () => (grid ??= map(q.m, q.om, (m, om) => {
    const x = axial({ ...q, m, om });
    return x.mach < 1 && x.pr > 1 && axialMarks(x)[0].state !== "bad" ? x : null;
  }));
  const N = r.stages.length;
  const d = (k: number): [number, number] => [0, 1].map((i) => q.from[i] + ((q.to[i] - q.from[i]) * k) / (2 * N)) as [number, number];
  return report({
    title: tr("Osový kompresor"),
    kv: [["machine", "axial-compressor"], ["stages", String(N)], ["rpm", num((q.om * 30) / Math.PI, 1, "rpm")], ["m", num(q.m, 4, "kg/s")], ["pr", num(r.pr, 4)], ["eta", num(r.eta, 4)], ["eta.poly", num(r.poly, 4)], ["power", num(r.P / 1000, 3, "kW")], ["T.out", num(r.T0, 2, "K")], ["p.out", num(r.p0 / 1e5, 4, "bar")], ["df.max", num(Math.max(...r.stages.flatMap((s) => [s.rotor.df, s.stator.df])), 3)], ["haller.min", num(Math.min(...r.stages.flatMap((s) => [s.rotor.haller, s.stator.haller])), 3)], ["mach.max", num(r.mach, 3)], ["pr.stages", r.stages.map((s) => s.pr.toFixed(4)).join(",")]],
    marks, doubts: f.doubts,
    rows: [[tr("Stlačení"), n3(r.pr)], [tr("Účinnost (izoentropická)"), pct(r.eta)], [tr("Účinnost stupňů (polytropická)"), pct(r.poly)], [tr("Příkon"), watt(r.P)], [tr("Na výstupu"), `${n3(r.T0)} K, ${bar(r.p0)}`], [tr("Otáčky a průtok"), `${rpm(q.om)}, ${n3(q.m)} kg/s`]],
    tables: [{ title: tr("Po stupních"), head: [tr("Stupeň"), tr("stlačení"), tr("účinnost"), tr("proud β1/β2"), tr("náběh"), tr("difuze rotor/stator"), tr("zpomalení rotor/stator"), tr("reakce"), "φ", "ψ"], rows: r.stages.map((s, i) => [String(i + 1), s.pr.toFixed(3), pct(s.eta), `${degs(s.rotor.beta1)}/${degs(s.rotor.beta2)}`, degs(s.rotor.i), `${s.rotor.df.toFixed(2)}/${s.stator.df.toFixed(2)}`, `${s.rotor.haller.toFixed(2)}/${s.stator.haller.toFixed(2)}`, pct(s.react), s.phi.toFixed(2), s.psi.toFixed(2)]) }],
    notes: [inlet(q.gas, q.T0, q.p0), ...(q.flow ? [tr("Úhly jsou brané jako úhly proudu, bez opravy pootočení.")] : []), tr("Meze výpočtu: střední průměr, ztráty profilu podle Lieblena, stěn a druhotného proudění podle Howella, spáry podle Vavry, pootočení podle Cartera; bez rázových vln. Sledované meze odtržení jsou návrhové, skutečná mez pumpování se musí změřit. S měřením celého kompresoru se výpočet zatím neporovnal.")],
    picture: (o = {}) => pile([
      channelPicture(r.stages.flatMap((s, i) => [{ name: `R${i + 1}`, hub: d(2 * i)[0], tip: d(2 * i)[1], v: s.rotor.df, bad: s.rotor.df > 0.6 || s.rotor.haller < 0.65 }, { name: `S${i + 1}`, hub: d(2 * i + 1)[0], tip: d(2 * i + 1)[1], v: s.stator.df, bad: s.stator.df > 0.6 || s.stator.haller < 0.65 }]), tr("difuzní součinitel"), o.width),
      triangles([...new Set([0, N - 1])].flatMap((i) => [{ name: tr("stupeň {0}, před rotorem", i + 1), t: r.stages[i].in }, { name: tr("stupeň {0}, za rotorem", i + 1), t: r.stages[i].out }]), o.width),
    ]),
    chart: (o = {}) => duo(o, tr("průtok [kg/s]"), [[tr("stlačení"), curves(all(), (x) => x.pr), { x: q.m, y: r.pr, text: n3(r.pr) }], [tr("účinnost [%]"), curves(all(), (x) => 100 * x.eta), { x: q.m, y: 100 * r.eta, text: pct(r.eta) }]]),
  });
}
const lossName = (id: RadLoss["id"]): string => ({ incidence: tr("náraz na vstupu"), loading: tr("zatížení lopatek"), friction: tr("tření v kole"), gap: tr("spára"), wake: tr("úplav za kolem"), recirc: tr("zpětné proudění"), disc: tr("tření kotouče"), diffuser: tr("bezlopatkový difuzor"), vaned: tr("difuzor a výstup") })[id];
export const radialMarks = (r: RadOut): Mark[] => {
  const a = r.diffuser.alpha / RAD;
  const txt = tr("zatížení lopatek {0}, zpomalení v kole {1}, náběh {2}, proud do difuzoru {3}° od poloměru", r.df.toFixed(2), r.haller.toFixed(2), degs(r.in.i), a.toFixed(0));
  return [r.df > 0.75 || r.haller < 0.4 || a > 80 || Math.abs(r.in.i) > 15 * RAD ? { id: "stall", state: "bad", text: tr("proud se odtrhne: {0}", txt) } : r.df > 0.6 || r.haller < 0.5 || a > 76 || Math.abs(r.in.i) > 8 * RAD ? { id: "stall", state: "warn", text: tr("malá rezerva do odtržení: {0}", txt) } : { id: "stall", state: "ok", text: tr("bez odtržení: {0}", txt) }];
};
export function runRadial(q: RadIn, goals: readonly Goal[]): Report {
  const r = radial(q);
  const f = fast(Math.max(r.in.mach, r.out.mach));
  if (q.b1 === undefined) f.doubts.push(tr("úhel lopatky na vstupu nezadán, náraz na vstupu se neposoudil"));
  const marks = [...radialMarks(r), ...against(goals, { power: r.P, eta: r.eta, ratio: r.pr })];
  let grid: ReturnType<typeof map<RadOut>> | undefined;
  const all = () => (grid ??= map(q.m, q.om, (m, om) => {
    const x = radial({ ...q, m, om });
    return x.in.mach < 1 && x.out.mach < 1 && x.pr > 1 && radialMarks(x)[0].state !== "bad" ? x : null;
  }));
  const tri = [{ name: tr("vstup, špička"), t: { U: r.in.U, ca: r.in.ca, cu: r.in.cu, wu: r.in.wu } }, { name: tr("výstup kola"), t: { U: r.out.U, ca: r.out.cm, cu: r.out.cu, wu: r.out.wu } }];
  return report({
    title: tr("Odstředivý kompresor"),
    kv: [["machine", "centrifugal-compressor"], ["d2", num(q.D2 * 1000, 2, "mm")], ["rpm", num((q.om * 30) / Math.PI, 1, "rpm")], ["m", num(q.m, 4, "kg/s")], ["pr", num(r.pr, 4)], ["eta", num(r.eta, 4)], ["pr.rotor", num(r.prRotor, 4)], ["eta.rotor", num(r.etaRotor, 4)], ["power", num(r.P / 1000, 3, "kW")], ["T.out", num(r.T0, 2, "K")], ["p.out", num(r.p0 / 1e5, 4, "bar")], ["u2", num(r.U2, 2, "m/s")], ["slip", num(r.slip, 4)], ["df", num(r.df, 3)], ["mach.in", num(r.in.mach, 3)], ["mach.out", num(r.out.mach, 3)]],
    marks, doubts: f.doubts,
    rows: [[tr("Stlačení"), n3(r.pr)], [tr("Účinnost (izoentropická)"), pct(r.eta)], [tr("Samotné kolo"), `${n3(r.prRotor)}, ${pct(r.etaRotor)}`], [tr("Příkon"), watt(r.P)], [tr("Na výstupu"), `${n3(r.T0)} K, ${bar(r.p0)}`], [tr("Obvodová rychlost kola"), `${n3(r.U2)} m/s`], [tr("Skluz (Wiesner)"), r.slip.toFixed(3)]],
    facts: [`${tr("Ztráty z práce kola")}: ${r.losses.filter((l) => l.dh > 1e-4 * r.U2 ** 2).map((l) => `${lossName(l.id)} ${pct(l.dh / (r.work * r.U2 ** 2))}`).join(", ")}`],
    notes: [inlet(q.gas, q.T0, q.p0), tr("Meze výpočtu: střední průměr, soubor ztrát Oh, Yoon a Chung, difuzor zjednodušeně. Proti třem změřeným kolům 108 až 164 mm výpočet nadhodnotil stlačení o 4 až 7 % a účinnost o 3 až 5 bodů; mez pumpování se musí změřit.")],
    picture: (o = {}) => triangles(tri, o.width),
    chart: (o = {}) => duo(o, tr("průtok [kg/s]"), [[tr("stlačení"), curves(all(), (x) => x.pr), { x: q.m, y: r.pr, text: n3(r.pr) }], [tr("účinnost [%]"), curves(all(), (x) => 100 * x.eta), { x: q.m, y: 100 * r.eta, text: pct(r.eta) }]]),
  });
}
export const turbineMarks = (r: TuOut): Mark[] => {
  const worst = r.stages.map((s, i) => ({ i, z: Math.max(...s.zweifel), inc: s.i, re: s.react }));
  const bad = worst.filter((s) => s.z > 1.3 || s.inc > 25 * RAD || s.re < -0.05);
  const warn = worst.filter((s) => s.z > 1.05 || s.inc > 12 * RAD || s.inc < -40 * RAD || s.re < 0.05);
  const say = (a: typeof worst) => a.map((s) => tr("stupeň {0} (zatížení {1}, náběh {2}, reakce {3})", s.i + 1, s.z.toFixed(2), degs(s.inc), pct(s.re))).join("; ");
  return [bad.length ? { id: "stall", state: "bad", text: tr("proud se v mřížích odtrhne: {0}", say(bad)) } : warn.length ? { id: "stall", state: "warn", text: tr("malá rezerva do odtržení: {0}", say(warn)) } : { id: "stall", state: "ok", text: tr("bez odtržení: zatížení lopatek podle Zweifela nejvýš {0} (mez 1,05)", Math.max(...worst.map((s) => s.z)).toFixed(2)) }];
};
export function runTurbine(q: TuIn, goals: readonly Goal[]): Report {
  const r = turbine(q);
  const f = fast(r.mach);
  const marks = [...turbineMarks(r), ...against(goals, { power: r.P, eta: r.eta, ratio: r.er })];
  const reMin = Math.min(...r.stages.map((s) => s.re));
  if (reMin < 2e4) f.doubts.push(tr("Reynoldsovo číslo mříží {0} tisíc je pod rozsahem korelace", n3(reMin / 1000)));
  let grid: ReturnType<typeof map<TuOut>> | undefined;
  const all = () => (grid ??= map(q.m, q.om, (m, om) => {
    const x = turbine({ ...q, m, om });
    return x.mach < 1 ? x : null;
  }));
  const N = r.stages.length;
  const d = (k: number): [number, number] => [0, 1].map((i) => q.from[i] + ((q.to[i] - q.from[i]) * k) / (2 * N)) as [number, number];
  return report({
    title: tr("Osová turbína"),
    kv: [["machine", "axial-turbine"], ["stages", String(N)], ["rpm", num((q.om * 30) / Math.PI, 1, "rpm")], ["m", num(q.m, 4, "kg/s")], ["er", num(r.er, 4)], ["eta", num(r.eta, 4)], ["eta.ts", num(r.ets, 4)], ["power", num(r.P / 1000, 3, "kW")], ["T.out", num(r.T0, 2, "K")], ["p.out", num(r.p0 / 1e5, 4, "bar")], ["p.static.out", num(r.p / 1e5, 4, "bar")], ["mach.max", num(r.mach, 3)], ["reaction", r.stages.map((s) => s.react.toFixed(3)).join(",")]],
    marks, doubts: f.doubts,
    rows: [[tr("Výkon"), watt(r.P)], [tr("Tlakový spád (celkový tlak)"), n3(r.er)], [tr("Účinnost mezi celkovými stavy"), pct(r.eta)], [tr("Účinnost, když se výstupní rychlost ztratí"), pct(r.ets)], [tr("Na výstupu"), `${n3(r.T0)} K, ${bar(r.p0)}`], [tr("Otáčky a průtok"), `${rpm(q.om)}, ${n3(q.m)} kg/s`]],
    tables: [{ title: tr("Po stupních"), head: [tr("Stupeň"), tr("spád"), tr("účinnost"), tr("proud α2"), tr("proud β2/β3"), tr("náběh"), tr("reakce"), tr("zatížení"), "Mach", "ψ"], rows: r.stages.map((s, i) => [String(i + 1), s.er.toFixed(3), pct(s.eta), degs(s.alpha2), `${degs(s.beta2)}/${degs(s.beta3)}`, degs(s.i), pct(s.react), s.zweifel.map((z) => z.toFixed(2)).join("/"), s.mach.map((m) => m.toFixed(2)).join("/"), s.psi.toFixed(2)]) }],
    notes: [inlet(q.gas, q.T0, q.p0), tr("Výstupní úhly mříží jsou úhly proudu, zhruba arccos(hrdlo / rozteč)."), tr("Meze výpočtu: střední průměr, ztráty podle Soderberga, spára podle Kackera a Okapuua, bez chlazení lopatek a bez ucpaných mříží. Proti změřené dvoustupňové turbíně vyšla účinnost o 2 až 3 body nižší.")],
    hand: [{ to: tr("Pro příkaz soustava (moment turbíny)"), line: `Mt = konst ${Number((r.P / q.om).toPrecision(5))}; Z = moment R Mt` }],
    picture: (o = {}) => pile([
      channelPicture(r.stages.flatMap((s, i) => [{ name: `S${i + 1}`, hub: d(2 * i)[0], tip: d(2 * i)[1], v: s.mach[0], bad: s.zweifel[0] > 1.3 }, { name: `R${i + 1}`, hub: d(2 * i + 1)[0], tip: d(2 * i + 1)[1], v: s.mach[1], bad: s.zweifel[1] > 1.3 || s.i > 25 * RAD }]), tr("Mach za mříží"), o.width),
      triangles([...new Set([0, N - 1])].flatMap((i) => [{ name: tr("stupeň {0}, před rotorem", i + 1), t: r.stages[i].in }, { name: tr("stupeň {0}, za rotorem", i + 1), t: r.stages[i].out }]), o.width),
    ]),
    chart: (o = {}) => duo(o, tr("průtok [kg/s]"), [[tr("výkon [kW]"), curves(all(), (x) => x.P / 1000), { x: q.m, y: r.P / 1000, text: watt(r.P) }], [tr("účinnost [%]"), curves(all(), (x) => 100 * x.eta), { x: q.m, y: 100 * r.eta, text: pct(r.eta) }]]),
  });
}
export function runPump(p: PumpIn, water: string, npsh: number | undefined, goals: readonly Goal[]): Report {
  const r = pump(p);
  const have = npsh ?? r.npsha;
  const marks: Mark[] = [];
  const x = p.q / r.q0;
  // neurčitost λw 0,1 až 0,3 dá rozmezí potřebného NPSH
  if (have === undefined) marks.push({ id: "cavitation", state: "warn", text: tr("kavitace neposouzena, chybí poměry v sání (npsh, nebo hladina, tlak a ztráta)") });
  else if (have < r.npshRange[0]) marks.push({ id: "cavitation", state: "bad", text: tr("kavitace: k dispozici {0} m, potřeba {1} až {2} m", n3(have), n3(r.npshRange[0]), n3(r.npshRange[1])) });
  else if (have < 1.2 * r.npshRange[1]) marks.push({ id: "cavitation", state: "warn", text: tr("malá rezerva do kavitace: k dispozici {0} m, potřeba {1} až {2} m", n3(have), n3(r.npshRange[0]), n3(r.npshRange[1])) });
  else marks.push({ id: "cavitation", state: "ok", text: tr("bez kavitace: k dispozici {0} m, potřeba nejvýš {1} m", n3(have), n3(r.npshRange[1])) });
  marks.push(Math.abs(r.in.i) > 12 * RAD || x < 0.5 ? { id: "stall", state: "bad", text: tr("proud se na vstupu lopatek odtrhne, náběh {0}", degs(r.in.i)) } : Math.abs(r.in.i) > 6 * RAD ? { id: "stall", state: "warn", text: tr("velký náběh na vstupu lopatek {0}", degs(r.in.i)) } : { id: "stall", state: "ok", text: tr("náběh na vstupu lopatek {0}", degs(r.in.i)) });
  if (r.sag) marks.push({ id: "stall", state: "warn", text: tr("dopravní výška směrem k zavřenému výtlaku klesá, chod může být nestabilní") });
  marks.push(...against(goals, { head: r.H, power: r.P, eta: r.eta, dp: r.H * p.rho * G }));
  const torque = r.P / p.om;
  const ref = gulich(p.q, r.nq);
  return report({
    title: tr("Odstředivé čerpadlo"),
    kv: [["machine", "centrifugal-pump"], ["d2", num(p.D2 * 1000, 2, "mm")], ["rpm", num((p.om * 30) / Math.PI, 1, "rpm")], ["q", num(p.q * 60_000, 3, "l/min")], ["head", num(r.H, 4, "m")], ["dp", num((r.H * p.rho * G) / 1e5, 4, "bar")], ["power", num(r.P, 2, "W")], ["torque", num(torque, 3, "Nm")], ["eta", num(r.eta, 4)], ["eta.h", num(r.etaH, 4)], ["eta.v", num(r.etaV, 4)], ["head.euler", num(r.euler, 4, "m")], ["slip", num(r.slip, 4)], ["q.best", num(r.q0 * 60_000, 3, "l/min")], ["nq", num(r.nq, 2)], ["npsh.r", num(r.npshr, 3, "m")], ["npsh.r.min", num(r.npshRange[0], 3, "m")], ["npsh.r.max", num(r.npshRange[1], 3, "m")], ["npsh.a", num(have, 3, "m")]],
    marks, doubts: r.limits,
    rows: [[tr("Dopravní výška"), `${n3(r.H)} m (${bar(r.H * p.rho * G)})`], [tr("Příkon na hřídeli"), watt(r.P)], [tr("Účinnost"), pct(r.eta)], [tr("Krouticí moment"), `${n3(torque)} N·m`], [tr("Průtok bez nárazu na vstupu"), `${n3(r.q0 * 60_000)} l/min`], [tr("Rychloběžnost nq"), n3(r.nq)], [tr("Potřebné NPSH"), tr("{0} m (rozmezí {1} až {2})", n3(r.npshr), n3(r.npshRange[0]), n3(r.npshRange[1]))], [tr("Dostupné NPSH"), have === undefined ? tr("nezadáno") : `${n3(have)} m`]],
    facts: [tr("Teoretická výška kola {0} m, skluz {1}, hydraulická účinnost {2}, objemová {3}, tření kotoučů {4}.", n3(r.euler), r.slip.toFixed(3), pct(r.etaH), pct(r.etaV), watt(r.disc)), tr("Běžné čerpadlo této velikosti a rychloběžnosti má podle Gülicha účinnost kolem {0}.", pct(ref))],
    notes: [water, tr("Meze výpočtu: střední proudnice, skluz podle Wiesnera, ztráty podle korelací Gülicha pro čerpadla se spirálou, voda a řídké kapaliny. Potřebné NPSH platí pro pokles výšky o 3 %, první bubliny vznikají dřív. Konkrétní čerpadlo se od výpočtu liší o jednotky procent výšky a musí se změřit.")],
    hand: [{ to: tr("Pro příkaz soustava (moment čerpadla podle otáček)"), line: loadLine(p.om, torque) }],
    picture: (o = {}) => triangles([{ name: tr("vstup lopatek"), t: { U: r.in.U, ca: r.in.cm, cu: 0, wu: r.in.U } }, { name: tr("výstup kola"), t: { U: r.out.U, ca: r.out.cm, cu: r.out.cu, wu: r.out.wu } }], o.width),
    chart: (o = {}) => duo(o, tr("průtok [l/min]"), [
      [tr("dopravní výška [m]"), [{ color: COL[0], pts: r.curve.map((c) => [c.q * 60_000, c.H]) }], { x: p.q * 60_000, y: r.H, text: `${n3(r.H)} m` }],
      [tr("účinnost [%]"), [{ color: COL[2], pts: r.curve.map((c) => [c.q * 60_000, 100 * c.eta]) }], { x: p.q * 60_000, y: 100 * r.eta, text: pct(r.eta) }],
      [tr("potřebné NPSH [m]"), [{ color: COL[1], pts: r.curve.map((c) => [c.q * 60_000, c.npshr]) }], { x: p.q * 60_000, y: r.npshr, text: `${n3(r.npshr)} m` }],
    ]),
  });
}
