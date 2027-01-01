/**
 * Vlna 28, LT28-10 – řízení letadla: cesta povelu (táhla nebo signál), pohon kormidel (rukou, nebo hydraulické válce na dvou a více
 * okruzích), závěsový moment a porucha okruhu. Hydraulika bere olej, akumulátor a hrany ventilu z LT28-02.
 *
 * Válec je tu zjednodušený: olej v něm je nestlačitelný a hmotnost kormidla se zanedbává, takže rychlost plyne přímo z rovnováhy sil a
 * průtoku hranami. Vlastní kmit válce na oleji (desítky Hz) tak chybí, pro let je nepodstatný; úplná síť z LT28-02 slouží ve
 * zkouškách jako měřítko.
 */
import { tr } from "../i18n";
import { PATM } from "../w28pneu/air";
import { modulus, orifice, stored, type Gas, type Oil } from "../w28hydro/oil";
import type { Custom } from "../w28soustava/model";
import { FlightError, type Ctrl, type Plane } from "./plane";

export type Axis = "e" | "a" | "r";
export const AXES: readonly Axis[] = ["e", "a", "r"];
/**
 * Závěs kormidla (celé osy, tedy obou polovin dohromady): plocha a tětiva za závěsem, součinitele závěsového momentu na radián úhlu
 * náběhu (u směrovky vybočení) a výchylky. Moment = q·S·c·(Cha·α + Chd·δ), kladný zvětšuje výchylku.
 */
export type Hinge = { S: number; c: number; Cha: number; Chd: number };
export type Circuit = {
  /** nastavený přetlak Pa a průtok čerpadla m³/s */
  p: number;
  q: number;
  /** akumulátor: objem m³ a plnicí přetlak Pa */
  acc?: { V: number; p0: number };
  /** kdy okruh praskne s */
  fail?: number;
};
/** válce jedné osy: na každém okruhu ze seznamu jeden, táhnou za společnou páku */
export type Ram = {
  /** účinná plocha jednoho válce m² (stejná na obě strany) a rameno m */
  A: number;
  arm: number;
  on: readonly number[];
  /** rychlost přestavení naprázdno rad/s – z ní plyne velikost ventilu */
  rate: number;
  /** ventil: vlastní kmitočet Hz, poměrný útlum; zesílení polohové smyčky 1/s */
  f: number;
  zeta: number;
  gain: number;
};
export type Rig = {
  path: { k: "cable"; /** vůle na kormidle rad */ play: number; /** tuhost táhel N·m/rad na kormidle */ stiff: number } | { k: "signal"; delay: number };
  drive: "hand" | "ram";
  hinge: Record<Axis, Hinge>;
  rams: Record<Axis, Ram>;
  circuits: readonly Circuit[];
  /** ruční řízení: dráha řídidla m na celý rozsah kormidla a síla, kterou pilot krátce vyvine N */
  hand: Record<Axis, { travel: number; force: number }>;
  /** tlumič vybočení */
  damper?: boolean;
  pilot?: Pilot;
};
/** autopilot: co drží; NaN = hodnotu ze začátku letu */
export type Pilot = { h?: number; psi?: number; V?: number; /** největší náklon rad a svislá rychlost m/s */ bank: number; climb: number; /** kdy se nové hodnoty nastaví s */ t: number };

const AIR: Oil = { K: 1.4e9, air: 0.01, rho: 870, mu: 0.012 };
/** objem potrubí okruhu m³ – poddajnost, když akumulátor chybí nebo došel */
const PIPES = 0.01;
/** doba náběhu regulátoru čerpadla s a pokles tlaku, při kterém dává plný průtok */
const TAU = 0.05;
const BAND = 0.05;
/** prasklý okruh ztrácí při plném tlaku pětinásobek průtoku čerpadla */
const BURST = 5;
/** kolem nulového otevření přechází vliv směru zátěže plynule */
const LAP = 0.01;
const smooth = (v: number): number => ((s) => s * s * (3 - 2 * s))(Math.min(1, Math.max(0, v)));
/** pod desetinou tlaku se válec propojí do obtoku a jen tlumí, nad pětinou pracuje */
const live = (p: number, set: number): number => smooth((p / set - 0.1) / 0.1);

/** hrana ventilu m³/(s·√Pa), se kterou válec naprázdno dosáhne zadané rychlosti */
export const edgeOf = (r: Ram, p: number): number => (r.A * r.rate * r.arm) / Math.sqrt(p / 2);
/**
 * Rychlost pístu m/s při otevření `s` a zátěži F (kladná táhne do kladné polohy). Na každé hraně je polovina volného tlaku, všechny
 * válce osy jdou stejně rychle a válec bez tlaku klade odpor obtoku. Zavřený ventil a zpětný ventil drží i zátěž větší než síla válců;
 * bez tlaku ve všech okruzích se píst posouvá se zátěží proti odporu obtoků.
 */
export function ramSpeed(r: Ram, k: number, s: number, F: number, p: readonly number[], set: readonly number[]): number {
  let [push, n, by] = [0, 0, 0];
  for (const i of r.on) {
    const w = live(p[i], set[i]);
    push += w * p[i] * r.A;
    n += w;
    by += 1 - w;
  }
  const on = smooth(n);
  const A3 = r.A ** 3;
  const free = on < 1 ? orifice(k, F / (r.A * Math.max(by, 1e-3))) / r.A : 0;
  if (!on) return free;
  const sigma = s / Math.sqrt(s * s + LAP * LAP);
  return on * s * k * Math.sqrt(Math.max(0, push + sigma * F) / (A3 * (2 * n + by * s * s))) + (1 - on) * free;
}
export const hingeMoment = (h: Hinge, axis: Axis, q: number, alpha: number, beta: number, d: number): number => q * h.S * h.c * ((axis === "e" ? h.Cha * alpha : axis === "r" ? -h.Cha * beta : 0) + h.Chd * d);
/** největší moment, který válce osy udrží N·m */
export const capacity = (r: Rig, x: Axis, p: readonly number[] = r.circuits.map((c) => c.p)): number => r.rams[x].on.reduce((s, i) => s + p[i], 0) * r.rams[x].A * r.rams[x].arm;
export const letter = (i: number): string => "ABC"[i] ?? String(i + 1);

/** signály prvku řízení: výchylka, závěsový moment, síla na řídidle, tlak okruhů */
export const rigOutputs = (r: Rig): string[] => [...AXES, ...AXES.map((x) => `M${x}`), ...AXES.map((x) => `F${x}`), ...r.circuits.map((_, i) => `p${letter(i)}`)];
/**
 * Kormidla jako prvek soustavy. Vstupy: povely e, a, r za cestou řízení, pak dynamický tlak × plocha křídla, úhel náběhu a vybočení letadla.
 * `d0` = vyvážené výchylky; u ručního řízení je v nich síla na řídidle vynulovaná vyvážením.
 */
export function rigModel(r: Rig, S: number, ctrls: Record<Axis, Ctrl>, d0: Record<Axis, number>, start: { q: number; alpha: number; beta: number }): Custom {
  const ram = r.drive === "ram";
  const N = ram ? 3 : 1;
  const nc = ram ? r.circuits.length : 0;
  const set = r.circuits.map((c) => c.p);
  const k = AXES.map((x) => edgeOf(r.rams[x], set[r.rams[x].on[0]] ?? 2e7));
  const gas = r.circuits.map((c): Gas | undefined => c.acc && { V: c.acc.V, p0: c.acc.p0 + PATM, full: c.p + PATM, n: 1.4 });
  const gone = r.circuits.map(() => false);
  const at = (i: number) => 9 + 2 * i;
  const trimQ = { ...start };
  const moment = (i: number, u: ArrayLike<number>, d: number): number => {
    const x = AXES[i];
    const m = hingeMoment(r.hinge[x], x, u[3] / S, u[4], u[5], d);
    return ram ? m : m - (u[3] / S / Math.max(trimQ.q, 1e-9)) * (trimQ.q > 0 ? hingeMoment(r.hinge[x], x, trimQ.q, trimQ.alpha, trimQ.beta, d0[x]) : 0);
  };
  const reach = AXES.map((x) => r.hand[x].travel / (ctrls[x].max - ctrls[x].min));
  const pressures = (y: ArrayLike<number>) => r.circuits.map((_, i) => (ram ? Math.max(0, y[at(i)]) : 0));
  /** kam ručně ovládané kormidlo dojde: protažení táhel a největší síla pilota */
  const held = (i: number, u: ArrayLike<number>): number => {
    const x = AXES[i];
    const m0 = moment(i, u, 0);
    const m1 = moment(i, u, 1) - m0;
    const K = r.path.k === "cable" ? r.path.stiff : Infinity;
    let d = (u[i] + m0 / K) / (1 - m1 / K);
    const top = r.hand[x].force * reach[i];
    const now = m0 + m1 * d;
    if (Math.abs(now) > top && m1) d = (Math.sign(now) * top - m0) / m1;
    return Math.min(ctrls[x].max, Math.max(ctrls[x].min, d));
  };
  return {
    y0: [...AXES.flatMap((x) => (ram ? [d0[x], 0, 0] : [d0[x]])), ...(ram ? r.circuits.flatMap((c) => [c.p, 0]) : [])],
    scale: [...AXES.flatMap((x) => (ram ? [0.05, 0.05, 2 * Math.PI * r.rams[x].f * 0.05] : [0.05])), ...(ram ? r.circuits.flatMap((c) => [c.p, c.q]) : [])],
    coarse: true,
    outputs: rigOutputs(r).map((key) => ({ key, dim: key.length === 1 ? "rad" : key[0] === "M" ? "Nm" : key[0] === "F" ? "N" : "Pa" } as const)),
    direct: rigOutputs(r).filter((q) => q[0] === "M" || q[0] === "F"),
    out(_t, y, u, to) {
      AXES.forEach((_, i) => {
        const d = y[i * N];
        const m = moment(i, u, d);
        to[i] = d;
        to[3 + i] = m;
        // přitažený nebo vpravo vychýlený knipl je záporná výchylka, síla pilota je kladná
        to[6 + i] = ram ? 0 : m / reach[i];
      });
      pressures(y).forEach((p, i) => (to[9 + i] = p));
    },
    rate(_t, y, u, dy) {
      const p = pressures(y);
      const use = r.circuits.map(() => 0);
      AXES.forEach((x, i) => {
        if (!ram) return void (dy[i] = (held(i, u) - y[i]) / 0.05);
        const q = r.rams[x];
        const [d, s, ds] = [y[3 * i], y[3 * i + 1], y[3 * i + 2]];
        const want = Math.min(1, Math.max(-1, (q.gain * (u[i] - d)) / q.rate));
        const w = 2 * Math.PI * q.f;
        dy[3 * i + 1] = ds;
        dy[3 * i + 2] = w * w * (want - s) - 2 * q.zeta * w * ds;
        const v = ramSpeed(q, k[i], s, moment(i, u, d) / q.arm, p, set);
        const rate = v / q.arm;
        // doraz kormidla
        const stop = rate > 0 ? smooth((ctrls[x].max - d) / 1e-3 + 1) : smooth((d - ctrls[x].min) / 1e-3 + 1);
        dy[3 * i] = rate * stop;
        for (const c of q.on) use[c] += Math.sqrt(v * v + 1e-10) * q.A * live(p[c], set[c]) * stop;
      });
      if (!ram) return;
      r.circuits.forEach((c, i) => {
        const pump = y[at(i) + 1];
        const abs = p[i] + PATM;
        const soft = PIPES / modulus(AIR, abs) + (gas[i] ? stored(gas[i]!, abs)[1] : 0);
        const loss = gone[i] ? orifice((BURST * c.q) / Math.sqrt(c.p), p[i] - 1) : 0;
        const need = gone[i] ? 0 : Math.min(1, Math.max(0, (c.p - p[i]) / (BAND * c.p)));
        dy[at(i)] = (pump - use[i] - loss) / soft;
        dy[at(i) + 1] = (need * c.q - pump) / TAU;
      });
    },
    guards: (t) => (ram ? r.circuits.map((c, i) => (c.fail === undefined || gone[i] ? 1 : c.fail - t)) : [1]),
    fire(i) {
      gone[i] = true;
    },
  };
}

/** běžný tlak v letadlových okruzích Pa (3000 psi) */
export const PSET = 207e5;
/** co z řízení je zadané; zbytek dopočítá `rigFor` */
export type Given = {
  path: "cable" | "signal"; drive: Rig["drive"];
  delay?: number; play?: number; stiff?: number;
  circuits: readonly (Partial<Circuit> | undefined)[];
  hinge: Partial<Record<Axis, Partial<Hinge>>>;
  rams: Partial<Record<Axis, Partial<Ram>>>;
  damper?: boolean; pilot?: Pilot;
};
/** návrhový dynamický tlak: proudové letadlo 10 kPa, jinak 3 kPa */
export const designQ = (p: Plane): number => (p.engines.some((e) => e.kind === "fan") ? 10_000 : 3_000);
/**
 * Řízení dopočítané z velikosti letadla: kormidla jako obvyklé podíly křídla, válce tak velké, aby všechny okruhy společně udržely
 * plnou výchylku při návrhovém dynamickém tlaku, čerpadlo a akumulátor podle spotřeby válců.
 */
export function rigFor(p: Plane, g: Given): Rig {
  const { S, c } = p.aero;
  const q = designQ(p);
  const [Cha, Chd] = [-0.2, -0.55];
  const part = { e: [0.055, 0.2], a: [0.03, 0.11], r: [0.04, 0.26] } as const;
  const hinge = Object.fromEntries(AXES.map((x) => [x, { S: part[x][0] * S, c: part[x][1] * c, Cha, Chd, ...g.hinge[x] }])) as Rig["hinge"];
  const n = Math.max(2, g.circuits.length);
  const first = Array.from({ length: n }, (_, i) => ({ p: PSET, ...g.circuits[i] }));
  const rams = {} as Rig["rams"];
  const full = {} as Record<Axis, number>;
  for (const x of AXES) {
    const lim = p.ctrls[x];
    if (!lim) throw new FlightError(tr("řízení potřebuje rozsah výškovky, křidélek a směrovky"), tr("napiš třeba: výškovka meze -25 20"));
    const h = hinge[x];
    full[x] = q * h.S * h.c * Math.abs(h.Chd) * Math.max(-lim.min, lim.max);
    const r = g.rams[x] ?? {};
    const on = r.on ?? first.map((_, i) => i);
    const arm = r.arm ?? 0.08 * h.c;
    for (const i of on) if (i >= n) throw new FlightError(tr("okruh {0} není zadaný", letter(i)));
    rams[x] = { A: full[x] / (arm * on.reduce((a, i) => a + first[i].p, 0)), rate: 1.25 * Math.min(lim.rate, 40 * (Math.PI / 180)), f: 20, zeta: 0.7, gain: 20, ...r, arm, on };
  }
  const circuits = first.map((c, i): Circuit => {
    const need = AXES.reduce((a, x) => a + (rams[x].on.includes(i) ? rams[x].A * rams[x].arm * rams[x].rate : 0), 0);
    const flow = c.q ?? Math.max(1e-5, 0.7 * need);
    return { ...c, q: flow, acc: c.acc ?? { V: 2.5 * flow, p0: 0.5 * c.p } };
  });
  return {
    path: g.path === "cable" ? { k: "cable", play: g.play ?? 0, stiff: g.stiff ?? 15 * full.e } : { k: "signal", delay: g.delay ?? 0.04 },
    drive: g.drive, hinge, rams, circuits,
    hand: { e: { travel: 0.35, force: 330 }, a: { travel: 0.5, force: 220 }, r: { travel: 0.16, force: 670 } },
    ...(g.damper ? { damper: true } : {}), ...(g.pilot ? { pilot: g.pilot } : {}),
  };
}
export function checkRig(r: Rig): void {
  const bad = (what: string, fix = ""): never => {
    throw new FlightError(what, fix);
  };
  for (const x of AXES) if (r.hinge[x].Chd >= 0) bad(tr("součinitel Chd musí být záporný: proud vrací kormidlo zpět"));
  if (r.drive === "ram") for (const [i, c] of r.circuits.entries()) if (!(c.p > 0 && c.q > 0)) bad(tr("okruh {0}: tlak a průtok musí být větší než nula", letter(i)));
  if (r.drive === "hand" && r.circuits.some((c) => c.fail !== undefined)) bad(tr("ruční řízení hydraulický okruh nemá"), tr("napiš třeba: řízení signál"));
}
