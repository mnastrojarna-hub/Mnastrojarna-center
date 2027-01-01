/**
 * LT28-13 – celý výpočet: obálka násobků → vyvážené vzdušné síly → nosník křídla → napětí ve skříni, průhyb, zvlnění a únava.
 */
import { tr } from "../i18n";
import { breathe } from "../w28rychlost/breathe";
import { n3 } from "../w28potrubi/text";
import { fold } from "../w28potrubi/units";
import { capAt, rootOf, sparsOf } from "../w28drak/box";
import { aeroTable, defaults, isa } from "../w28drak/aero";
import { nameOf, planform, spanOf, type Craft, type Surf, type V3 } from "../w28drak/craft";
import { buildCraft, groupName } from "../w28drak/solids";
import type { Weight } from "../w28drak/weigh";
import { isFuel } from "../w28let/craft";
import { fatigueOf, type SurfaceKind } from "../w28pevnost/fatigue";
import { mechOf, type Mech, type MechGiven } from "../w28pevnost/material";
import { airForces, axisOf, inertia, resultants, wingOf, type Axis, type Force, type Resultant, type WingMass } from "./beam";
import { balanced, type Air } from "./air";
import { bendAt, boxOf, plateCompression, plateShear, shearFlow, type P2, type Props, type Section, type Wall } from "./box";
import { envelope, FT_LB, G, gearForce, HEAVY, touchdown, type Envelope, type Rule } from "./envelope";

/** součinitel bezpečnosti k početnímu zatížení: 25.303, 23.303 */
export const ULT = 1.5;
/** svislá mezera mezi pásnicí a potahem v modelu */
export const PLAY = 4;

export type LoadSet = {
  rule?: Rule; /** m */ h: number; /** EAS m/s */ VC?: number; VD?: number; clMax: number; nPos?: number; nNeg?: number; /** hmotnost pro lehký stav bez paliva se počítá vždy */
  /** kg */ landing?: number; /** zdvih podvozku mm */ stroke?: number; sink?: number; eta: number;
  material?: string; given: MechGiven; /** lety za život; vrub pro únavu */ flights?: number; notch: number; surface: SurfaceKind;
};
export const loadDefaults = (): LoadSet => ({ h: 0, clMax: 1.4, eta: 0.8, given: {}, notch: 3, surface: "machined" });

/** změřený drak: celek a hmoty dílů (těžiště v m) */
export type Weighed = Pick<Weight, "total" | "cog" | "bad"> & { parts: { id: string; name: string; kg: number; given: boolean; at: V3 }[] };
export type CaseId = string;
export type Case = { id: CaseId; kind: "man" | "gust" | "land"; art: string; V: number; n: number; /** podíl hmot: 1 = plné palivo */ fuel: boolean; m: number; U?: number; stall?: boolean; gear?: { /** N na nohu */ F: number; sink: number; stroke: number; /** násobek od podvozku */ n: number } };
export type Stress = { /** nejvyšší tah a tlak v podélném směru */ st: number; sc: number; tau: number; vm: number; /** kritické napětí zvlnění potahu a stojiny */ buckle: number; webBuckle: number; /** rezervy: kluz při početním, pevnost při 1,5násobku, zvlnění */ re: number; rm: number; rb: number };
export type CaseOut = { c: Case; air: Air; /** součet vzdušných sil proti n·tíha [podíl] */ sum: number; r: Resultant[]; s: Stress[]; /** nejnižší rezerva a místo */ rf: number; at: number; why: "re" | "rm"; /** násobek zatížení, při kterém se někde zvlní potah nebo stojina */ rb: number; tip: number; twist: number; w: number[]; ok: boolean };
export type Life = { /** místo (index) a střední napětí při n = 1 a na zemi */ at: number; mean: number; ground: number; flights: number; /** podíl poškození od letu země–vzduch–země */ gag: number; safe: number } | null;
export type WingLoads = { craft: Craft; wing: Surf; set: LoadSet; rule: Rule; env: Envelope; light: Envelope | null; axis: Axis[]; secs: Section[]; props: Props[]; box: boolean; mech: Mech; masses: WingMass[]; cases: CaseOut[]; worst: CaseOut; /** index v cases s největším ohybem v kořeni */ top: CaseOut; life: Life; why: string[]; notes: string[] };

/** hmoty na pravém křídle z modelu: co má těžiště vně trupu */
export function wingMasses(c: Craft, f: Surf, w: Weighed, fuel = true): WingMass[] {
  const groups = new Map(buildCraft(c).components!.map((q) => [q.id, q.group]));
  const root = (f.at[1] + rootOf(c, f)) / 1000;
  const end = (f.at[1] + spanOf(f)) / 1000;
  const tank = new Set(c.masses.filter((q) => isFuel(q.id)).map((q) => fold(nameOf(q.id))));
  const out: WingMass[] = [];
  for (const p of w.parts) {
    if (!(p.at[1] > root)) continue;
    const g = groups.get(p.id);
    if (g === groupName("tail") || g === groupName("body")) continue;
    const full = tank.has(fold(p.name.replace(/ \(\d+\)$/, "")));
    if (full && !fuel) continue;
    // palivo je v nádrži kolem svého těžiště, ne v jednom bodě
    const half = Math.min(p.at[1] - root, 0.95 * end - p.at[1]);
    out.push({ name: p.name, kg: p.kg, at: p.at, ...(g === groupName("wing") ? { chord: true } : full && half > 0.1 ? { y: [p.at[1] - half, p.at[1] + half] as [number, number] } : {}) });
  }
  return out;
}

/** průřez kolmo k ose: šířky se zkrátí kosinem šípu; `t` = podíl délky od trupu ke konci */
export function sectionAt(f: Surf, a: Axis, t: number): Section {
  const [x0, x1] = sparsOf(f);
  const b = f.box;
  const K = 14;
  const edge = (up: boolean): P2[] => Array.from({ length: K + 1 }, (_, i): P2 => {
    const p = a.cut.p(x0 + ((x1 - x0) * i) / K, up);
    return [p[0] * a.cos, p[1] + (up ? -1 : 1) * (f.skin / 2)];
  });
  const [U, D] = [edge(true), edge(false)];
  const web = (p: P2, q: P2): P2[] => Array.from({ length: 7 }, (_, i) => [p[0] + ((q[0] - p[0]) * i) / 6, p[1] + ((q[1] - p[1]) * i) / 6]);
  const tw = b?.web ?? f.skin;
  const extra = b?.str ? b.str.A / b.str.pitch : 0;
  const walls: Wall[] = [
    { pts: U, t: f.skin, extra, kind: "up" }, { pts: web(U[K], D[K]), t: tw, kind: "web" },
    { pts: [...D].reverse(), t: f.skin, extra, kind: "low" }, { pts: web(D[0], U[0]), t: tw, kind: "web" },
  ];
  const caps = b
    ? ([[U[0], -1], [U[K], -1], [D[K], 1], [D[0], 1]] as [P2, number][]).map(([p, k]) => {
        const [w, h] = capAt(f, t);
        const z = p[1] + k * (f.skin / 2 + PLAY + h / 2);
        return { at: [p[0], z] as P2, A: w * h, I: (w * h ** 3) / 12, edge: z - (k * h) / 2 };
      })
    : [];
  return { walls, caps };
}

function stressOf(f: Surf, mech: Mech, a: Axis, sec: Section, q: Props, r: Resultant): Stress {
  // střed osy nosníku je uprostřed skříně, moment a síla se vztahují k němu
  const mid = (sec.walls[0].pts[0][0] + sec.walls[1].pts[0][0]) / 2;
  const flow = shearFlow(sec, q, r.V, mid, r.T * 1000);
  const M = r.M * 1000;
  const sN = r.N / q.A;
  let [st, sc, tau, vm] = [0, 0, 0, 0];
  let [pc, pt] = [0, 0];
  for (const e of flow.q) {
    const w = sec.walls[e.wall];
    const t = Math.abs(e.q) / w.t;
    for (const p of [e.a, e.b]) {
      const s = bendAt(q, M, p) + sN;
      [st, sc] = [Math.max(st, s), Math.min(sc, s)];
      vm = Math.max(vm, Math.sqrt(s * s + 3 * t * t));
      if (w.kind !== "web") pc = Math.min(pc, s);
    }
    if (w.kind === "web") pt = Math.max(pt, t);
    tau = Math.max(tau, t);
  }
  for (const c of sec.caps) {
    const s = bendAt(q, M, [c.at[0], c.edge]) + sN;
    [st, sc, vm] = [Math.max(st, s), Math.min(sc, s), Math.max(vm, Math.abs(s))];
  }
  const ribs = f.box?.rib.pitch ?? Infinity;
  const width = Math.abs(sec.walls[1].pts[0][0] - sec.walls[0].pts[0][0]);
  const buckle = plateCompression(mech.E, mech.nu, f.skin, Math.min(ribs, f.box?.str?.pitch ?? width));
  const depth = Math.max(...[1, 3].map((i) => Math.hypot(sec.walls[i].pts[6][0] - sec.walls[i].pts[0][0], sec.walls[i].pts[6][1] - sec.walls[i].pts[0][1])));
  const webBuckle = plateShear(mech.E, mech.nu, f.box?.web ?? f.skin, depth, ribs === Infinity ? 20 * depth : ribs);
  // zvlnění tlakem a smykem dohromady: potah (σ/σkr), stojina τ/τkr
  const load = Math.max(-pc / buckle, pt / webBuckle);
  return { st, sc, tau, vm, buckle, webBuckle, re: mech.re ? mech.re / vm : Infinity, rm: mech.rm ? mech.rm / (ULT * vm) : Infinity, rb: load > 0 ? 1 / load : Infinity };
}

/** průhyb nosníku a zkrut konce [mm, rad] od kořene: w'' = M·Izz/(E·(Ixx·Izz − Ixz²)), θ' = zkrut buňky */
export function bentShape(ax: Axis[], q: Props[], sec: Section[], r: Resultant[], m: Mech): { w: number[]; twist: number } {
  const GG = m.E / (2 * (1 + m.nu));
  const k = r.map((x, i) => (x.M * 1000 * q[i].Izz) / (m.E * (q[i].Ixx * q[i].Izz - q[i].Ixz ** 2)));
  const t = r.map((x, i) => shearFlow(sec[i], q[i], x.V, (sec[i].walls[0].pts[0][0] + sec[i].walls[1].pts[0][0]) / 2, x.T * 1000).twist / GG);
  const w = [0];
  let [slope, turn] = [0, 0];
  for (let i = 1; i < ax.length; i++) {
    const d = Math.hypot(...ax[i].p.map((v, j) => v - ax[i - 1].p[j])) * 1000;
    // křivost v dílku přímkově
    w.push(w[i - 1] + slope * d + ((2 * k[i - 1] + k[i]) * d * d) / 6);
    slope += ((k[i - 1] + k[i]) * d) / 2;
    turn += ((t[i - 1] + t[i]) * d) / 2;
  }
  return { w, twist: turn };
}

/**
 * Spektrum TWIST (de Jonge a kol., NLR TR 73029, 1973): dolní strana kořene křídla dopravního letounu, blok 4 000 letů
 * (deset typů letu 1, 1, 3, 9, 24, 60, 181, 420, 1090, 2211). Amplituda jako násobek středního napětí za letu a počet cyklů v bloku;
 * jeden let má navíc cyklus země–vzduch–země. Četnosti (součet 398 665) a typy letu: Fibers 2022, 10(12), 105, tab. 1 (volně
 * přístupné). Největší stupeň 1,6 uvádí víc veřejných zdrojů; ostatní velikosti jsou NEOVĚŘENÉ, proto program počet letů neukazuje.
 */
export const TWIST: readonly [number, number][] = [[1.6, 1], [1.5, 2], [1.3, 5], [1.15, 18], [0.995, 52], [0.84, 152], [0.685, 800], [0.53, 4170], [0.375, 34_800], [0.222, 358_665]];
export const TWIST_FLIGHTS = 4_000;
/** rozptyl únavy: výpočtový život se dělí pěti */
export const SCATTER = 5;

/** poškození jednoho cyklu mezi napětím lo a hi podle Goodmana a přímky S-N z modulu pevnosti; vrub násobí amplitudu */
function damage(m: Mech, lo: number, hi: number, notch: number, surface: SurfaceKind, size: number): number {
  const [amp, mean] = [((hi - lo) / 2) * notch, Math.max(0, (hi + lo) / 2)];
  if (!m.rm || mean >= m.rm) return Infinity;
  const r = fatigueOf(m, { stress: amp / (1 - mean / m.rm), load: "reversed", tension: true, surface, size });
  return r ? 1 / r.cycles : Infinity;
}
export function lifeOf(m: Mech, mean: number, ground: number, notch: number, surface: SurfaceKind, size: number): { flights: number; gag: number } | null {
  if (!m.rm || !m.fatigue || !(mean > 0)) return null;
  const gusts = TWIST.reduce((v, [k, n]) => v + n * damage(m, mean * (1 - k), mean * (1 + k), notch, surface, size), 0) / TWIST_FLIGHTS;
  // vrchol letu, který se vyskytne průměrně jednou za let: z kumulativní četnosti spektra
  let [n, peak] = [0, TWIST[TWIST.length - 1][0]];
  for (const [k, c] of TWIST) if ((n += c) >= TWIST_FLIGHTS) { peak = k; break; }
  const gag = damage(m, Math.min(ground, mean * (1 - peak)), mean * (1 + peak), notch, surface, size);
  const d = gusts + gag;
  return { flights: d > 0 ? 1 / d : Infinity, gag: d > 0 ? gag / d : 0 };
}

/** průřezy skříně ve všech místech nosníku */
export function sectionsOf(f: Surf, ax: readonly Axis[]): { secs: Section[]; props: Props[] } {
  const L = ax[ax.length - 1].s - ax[0].s;
  const secs = ax.map((q) => sectionAt(f, q, (q.s - ax[0].s) / L));
  return { secs, props: secs.map(boxOf) };
}

export async function wingLoads(c: Craft, w: Weighed, set: LoadSet): Promise<WingLoads> {
  const f = wingOf(c);
  if (!f) throw new Error(tr("zatížení: drak nemá křídlo"));
  if (w.bad.length) throw new Error(tr("zatížení: drak má neplatné díly ({0}); oprav je v zadání draku", w.bad.join(", ")));
  const mech = mechOf({ material: c.material, ...(set.material ? { materialName: set.material } : {}) }, set.given);
  if (!mech) throw new Error(tr("zatížení: pro materiál „{0}“ nejsou údaje; zadej E=, Re= a Rm=", set.material ?? c.material));
  const rule: Rule = set.rule ?? (w.total > HEAVY ? "25" : "23");
  const pf = planform(c, f);
  const [S, mac] = [pf.area / 1e6, pf.mac / 1000];
  const why: string[] = [];
  const notes: string[] = [];
  const cg = w.cog as V3;
  const fuelKg = c.masses.filter((q) => isFuel(q.id)).reduce((v, q) => v + q.kg, 0);
  const wet = wingMasses(c, f, w, true);
  const dry = wingMasses(c, f, w, false);
  // rychlosti: bez zadání podle plošného zatížení (23.335) a VC = 0,8 VD (25.335, 23.335)
  const VC = set.VC ?? (set.VD ? 0.8 * set.VD : Math.round(33 * Math.sqrt((w.total / S) * FT_LB) * 0.514444));
  const VD = set.VD ?? VC / 0.8;
  if (!(VD > VC)) throw new Error(tr("zatížení: rychlost VD {0} m/s musí být větší než VC {1} m/s", Math.round(VD), Math.round(VC)));
  const air = isa(set.h);
  const mach = VC / Math.sqrt(air.rho / 1.225) / air.a;
  const slope = aeroTable(c, { ...defaults(), alphas: [2], mach: Math.min(mach, 0.9), h: set.h, ref: cg }).table;
  const a = slope.at.d.a.CL;
  const geo = { rule, S, c: mac, a, h: set.h, clMax: set.clMax, clMin: -0.7 * set.clMax, VC, VD, ...(set.nPos ? { nPos: set.nPos } : {}), ...(set.nNeg ? { nNeg: set.nNeg } : {}) };
  const env = envelope({ ...geo, m: w.total });
  const light = fuelKg > 0.02 * w.total ? envelope({ ...geo, m: w.total - fuelKg }) : null;
  const list: Case[] = env.points.map((p) => ({ id: p.id, kind: p.kind, art: p.art, V: p.V, n: p.n, fuel: true, m: w.total, ...(p.U ? { U: p.U } : {}), ...(p.stall ? { stall: true } : {}) }));
  // bez paliva křídlo nic neodlehčuje a poryv zvedne lehké letadlo víc
  if (light) for (const p of light.points) if (p.n > 1 && p.id !== "D") list.push({ id: `${p.id}0`, kind: p.kind, art: p.art, V: p.V, n: p.n, fuel: false, m: light.m, ...(p.U ? { U: p.U } : {}), ...(p.stall ? { stall: true } : {}) });
  const mains = c.gears.filter((g) => g.at[1]);
  const mLand = Math.min(w.total, set.landing ?? w.total - 0.7 * fuelKg);
  if (mains.length) {
    const stroke = (set.stroke ?? Math.max(100, 0.42 * mains[0].d)) / 1000;
    for (const [id, m, heavy] of (mLand < 0.995 * w.total ? [["L", mLand, false], ["LT", w.total, true]] : [["L", w.total, rule === "25"]]) as [string, number, boolean][]) {
      const t = touchdown(rule, m, S, heavy);
      const v = set.sink ?? t.v;
      let F = gearForce(m, v, stroke, set.eta, t.lift);
      if (rule === "23") F = Math.max(F, 2 * m * G, (2.67 - t.lift) * m * G);
      const n = F / (m * G) + t.lift;
      const V = 1.3 * Math.sqrt((2 * m * G) / (1.225 * S * 1.35 * set.clMax));
      list.push({ id, kind: "land", art: t.art, V, n, fuel: id === "LT", m, gear: { F: F / 2 / mains.length, sink: v, stroke: stroke * 1000, n: F / (m * G) } });
    }
  }
  const ax = axisOf(c, f);
  const { secs, props } = sectionsOf(f, ax);
  const root = ax[0].p[1];
  const solve = (k: Case): CaseOut => {
    const lift = k.kind === "land" ? touchdown(rule, k.m, S, false).lift : k.n;
    const q = balanced(c, cg, k.V, k.kind === "land" ? 0 : set.h, lift * k.m * G);
    const forces: Force[] = [...airForces(q.strips), ...inertia(c, f, k.fuel ? wet : dry, k.n)];
    // palivo, které při přistání ještě zbývá
    if (k.id === "L" && fuelKg) forces.push(...inertia(c, f, wet.filter((m) => m.y).map((m) => ({ ...m, kg: (m.kg * (k.m - (w.total - fuelKg))) / fuelKg })), k.n));
    if (k.gear) for (const g of mains) if (g.at[1] / 1000 > root) forces.push({ at: [g.at[0] / 1000, g.at[1] / 1000, g.at[2] / 1000], f: [0, 0, k.gear.F] });
    const r = resultants(ax, forces);
    const s = r.map((x, i) => stressOf(f, mech, ax[i], secs[i], props[i], x));
    let [rf, rb, at, reason] = [Infinity, Infinity, 0, "re" as CaseOut["why"]];
    // poslední kousek u konce křídla nese skoro nic a průřez je tam nejtenčí
    s.forEach((x, i) => {
      if (i === s.length - 1) return;
      rb = Math.min(rb, x.rb);
      for (const key of ["re", "rm"] as const) if (x[key] < rf) [rf, at, reason] = [x[key], i, key];
      if (rf === Infinity && x.vm > s[at].vm) at = i;
    });
    const bent = bentShape(ax, props, secs, r, mech);
    return { c: k, air: q, sum: q.lift / (lift * k.m * G) - 1, r, s, rf, rb, at, why: reason, tip: bent.w[bent.w.length - 1], twist: bent.twist, w: bent.w, ok: q.ok && !k.stall };
  };
  const cases: CaseOut[] = [];
  for (const k of list) {
    await breathe();
    cases.push(solve(k));
  }
  const worst = cases.reduce((b, q) => (q.rf < b.rf || (b.rf === Infinity && q.s[q.at].vm > b.s[b.at].vm) ? q : b));
  const top = cases.reduce((b, q) => (Math.abs(q.r[0].M) > Math.abs(b.r[0].M) ? q : b));

  // únava dolního potahu: let při n = 1 a stání na podvozku
  let life: Life = null;
  const one = solve({ id: "1g", kind: "man", art: "", V: VC, n: 1, fuel: true, m: w.total });
  const stand = resultants(ax, [...inertia(c, f, wet, 1), ...mains.filter((g) => g.at[1] / 1000 > root).map((g): Force => ({ at: [g.at[0] / 1000, g.at[1] / 1000, g.at[2] / 1000], f: [0, 0, (0.92 * w.total * G) / 2 / mains.length] }))]).map((x, i) => stressOf(f, mech, ax[i], secs[i], props[i], x));
  ax.forEach((_, i) => {
    const q = lifeOf(mech, one.s[i].st, stand[i].sc, set.notch, set.surface, 2 * f.skin);
    if (q && i < ax.length - 1 && (!life || q.flights < life.flights)) life = { at: i, mean: one.s[i].st, ground: stand[i].sc, ...q, safe: q.flights / SCATTER };
  });

  const n2 = (v: number) => n3(v);
  if (!set.VC && !set.VD) notes.push(tr("Rychlost VC {0} m/s je odhad z plošného zatížení (33·√(W/S) uzlů, 23.335), VD = VC/0,8; pro posouzení zadejte vlastní.", n2(VC)));
  if (fuelKg && !set.landing) notes.push(tr("Přistávací hmotnost {0} t = vzletová bez 70 % paliva; jinou zadejte slovem přistání.", n2(mLand / 1000)));
  if (mains.length && !set.stroke) notes.push(tr("Stlačení tlumiče s pneumatikou {0} mm je odhad z průměru kola.", n2(Math.max(100, 0.42 * mains[0].d))));
  if (!mains.length) notes.push(tr("Drak nemá hlavní podvozek na křídle ani na trupu mimo osu; přistání se nepočítalo."));
  if (!mech.re || !mech.rm) why.push(tr("pro materiál „{0}“ program nezná mez kluzu a pevnosti; bez nich vypíše jen napětí, zadej materiál nebo Re= a Rm=", mech.name));
  const rb = Math.min(...cases.map((q) => q.rb));
  if (rb < 1) why.push(tr("potah nebo stojina se začne vlnit už při {0} % zatížení; pevnost po zvlnění výpočet nemá, pomohou hustší žebra, podélníky nebo silnější plech", n2(100 * rb)));
  if (!worst.air.trimmed) why.push(tr("letoun nemá výškovku, síly nejsou vyvážené v klopení"));
  for (const q of new Set([worst, top])) {
    if (q.air.clTop > 1.2) why.push(tr("v případu {0} je místní vztlak {1} nad 1,2: proud se může odtrhávat a rozložení vztlaku se změní", q.c.id, n2(q.air.clTop)));
    if (Math.abs(q.air.de) > 15) why.push(tr("v případu {0} je výškovka vychýlená o {1}°, nad 15° mříž účinek přeceňuje", q.c.id, n2(Math.abs(q.air.de))));
  }
  const mD = VD / Math.sqrt(air.rho / 1.225) / air.a;
  const korn = slope.limits.korn[0] - slope.limits.korn[1] * 0.4;
  if (mD > korn) why.push(tr("rychlost VD je Mach {0}, nad odhadem kritického {1}: rázové vlny a změnu rozložení vztlaku výpočet nemá", n2(mD), n2(korn)));
  if (!f.box) why.push(tr("křídlo nemá zadané nosníky; za skříň se bere potah mezi 15 a 60 % hloubky se stojinami z potahu"));
  return { craft: c, wing: f, set, rule, env, light, axis: ax, secs, props, box: !!f.box, mech, masses: wet, cases, worst, top, life, why, notes };
}
