/**
 * Vlna 28, LT28-02 – zapojení: nádrž → čerpadlo → rozvod s přepouštěcím ventilem a akumulátorem → rozvaděč nebo servoventil →
 * hadice či trubka → škrticí ventil se zpětným → komora s tlumením → píst s hmotou → zpět do nádrže. Jednotky SI, tlaky v zadání
 * jsou přetlaky.
 */
import { tr } from "../i18n";
import { PATM } from "../w28pneu/air";
import { addRam, area, needForce, rubOf, type Ram, type Rub } from "../w28pneu/ram";
import { solveTime, steady } from "../w28pneu/solve";
import { centerOf, IN, OUT, Spool, type Center, type Path } from "../w28pneu/spool";
import { OilNet } from "./net";
import { giveOf, inRow, kOf, modulus, oneWay, orifice, type Gas, type Oil, type Tube } from "./oil";

/** rozvaděč: konstanta jedné hrany m³/(s·√Pa) */
export type Valve = { k: number; /** přestavení s */ shift?: number; center?: Center };
/** servoventil nebo proporcionální ventil: hrana naplno, vlastní frekvence Hz a poměrný útlum šoupátka */
export type Servo = { k: number; f: number; zeta: number };
export type HydRam = Ram & {
  valve: Valve;
  servo?: Servo;
  line?: Tube;
  /** škrticí ventily se zpětným: konstanta při vysouvání a zasouvání; meterIn = škrtí přívod */
  throttle?: { out?: number; in?: number; meterIn?: boolean };
  /** tlumení v koncích: délka m, konstanty jehly */
  cushion?: { l: number; out: number; in: number };
  /** mrtvý objem na každé straně m³ */
  dead?: number;
  /** vnitřní netěsnost m³/(s·Pa) */
  leak?: number;
};
export type Power = {
  /** nastavený tlak Pa: přepouštěcí ventil, nebo regulátor čerpadla */
  p: number;
  /** průtok čerpadla při tomto tlaku m³/s */
  q: number;
  /** regulace na stálý tlak; bez ní čerpadlo dodává pořád a přebytek jde přepouštěcím ventilem */
  comp?: boolean;
  /** účinnost objemová (při nastaveném tlaku) a mechanická */
  etaV: number;
  etaM: number;
  /** odezva regulátoru s */
  tau?: number;
  acc?: { V: number; p0: number; n?: number };
  /** přetlak zpětného vedení Pa */
  back?: number;
};
export type Vary = { air?: number; friction?: number; flow?: number; n?: number };

/** tření, když není zadané: 4 % síly pístu při tlaku čerpadla, 5 % při rozjezdu a 1 % na každých 0,3 m/s (účinnost válce kolem 95 %) */
export const rub = (c: HydRam, p: number): Rub => rubOf(c, p * area(c).a, [0.04, 0.05, 0.01]);
/** ocelová pístnice a píst kg */
export const ownMass = (c: Ram): number => 7850 * (((Math.PI * c.d ** 2) / 4) * (c.stroke + c.D + 0.05) + area(c).a * 0.6 * c.D);
export const moving = (c: HydRam): number => (c.mass ?? 0) + ownMass(c);
const deadOf = (c: HydRam): number => c.dead ?? area(c).a * 0.008;
/** rozvod mezi čerpadlem a rozvaděčem m³ */
const HEADER = 3e-4;
/** přepouštěcí ventil a regulátor začnou pracovat o tento podíl pod nastaveným tlakem */
export const BAND = 0.05;
/** hrana šoupátka s malým přesahem: v nule propouští obě strany 0,2 % */
const edge = (u: number): number => (u + Math.sqrt(u * u + 1.6e-5)) / 2;

/** ustálená rychlost bez zátěže při plném otevření: rovnováha sil a průtoků obou hran */
export function freeSpeed(c: HydRam, k: number, p: number, way: "out" | "in"): number {
  const { a, b } = area(c);
  if (c.spring) return (k * Math.sqrt(p)) / a;
  const [s, o] = way === "out" ? [a, b] : [b, a];
  return k * Math.sqrt((p * s) / (s ** 3 + o ** 3));
}
/** objemy obou stran v poloze x m³: komora, mrtvý objem a vedení */
export function volumes(c: HydRam, x: number): [number, number] {
  const { a, b } = area(c);
  const pipe = c.line ? (Math.PI * c.line.d ** 2 * c.line.l) / 4 : 0;
  return [deadOf(c) + pipe + a * x, deadOf(c) + pipe + b * (c.stroke - x)];
}
/** vlastní frekvence válce na sloupcích oleje Hz při zavřeném ventilu (tuhost obou sloupců) */
export function naturalHz(c: HydRam, oil: Oil, x: number, p: number): number {
  const { a, b } = area(c);
  const [va, vb] = volumes(c, x);
  const E = modulus(oil, p + PATM);
  const pipe = c.line ? ((Math.PI * c.line.d ** 2 * c.line.l) / 4) * giveOf(c.line) : 0;
  const stiff = a ** 2 / (va / E + pipe) + (c.spring ? 0 : b ** 2 / (vb / E + pipe));
  return Math.sqrt(stiff / moving(c)) / (2 * Math.PI);
}

export type Placed = { slide: number; extra: (x: number) => number; a: number; b: number; spool: Spool; /** stav servoventilu */ u?: number; spec: HydRam };
export type Plan = { spec: HydRam; side: "in" | "out"; from?: number; /** řízení polohy: žádaná poloha m v čase a zesílení 1/s */ goal?: { at: (t: number) => number; gain: number }; /** povel servoventilu −1 až 1 odjinud (systémová simulace) */ drive?: () => number };
export type Plant = { net: OilNet; tank: number; src: number; cyl: Placed[]; /** přetlak rozvodu na začátku */ start: number };
/** soustava: společné čerpadlo a válce */
export function build(cyls: readonly Plan[], s: Power, fluid: Oil, v: Vary = {}, p0?: number): Plant {
  const oil: Oil = { ...fluid, air: fluid.air * (v.air ?? 1) };
  const set = s.p + PATM;
  const back = (s.back ?? 0) + PATM;
  const net = new OilNet(oil, s.p);
  const kq = v.flow ?? 1;
  const tank = net.fixed(back);
  const g: Gas | undefined = s.acc && { V: s.acc.V, p0: s.acc.p0 + PATM, full: set, n: s.acc.n ?? v.n ?? 1.4 };
  const ps = p0 ?? set;
  const src = net.volume(HEADER, ps, { gas: g });
  const gross = (kq * s.q) / s.etaV;
  const slip = (gross - kq * s.q) / (set - back);
  const width = BAND * s.p;
  const need = (p: number) => Math.min(1, Math.max(0, (set - p) / width));
  const turn = s.comp ? net.dynamics([need(ps)], [1], (_t, y, dy, i) => void (dy[i] = (need(net.nodes[src].p) - y[i]) / (s.tau ?? 0.03))) : -1;
  const shaft = net.meter("shaft");
  const stroke = (y: Float64Array) => (turn < 0 ? 1 : y[turn]);
  net.link(tank, src, "pump", (a, b, _t, y) => Math.max(0, gross * stroke(y) - slip * (b - a)));
  net.tally((_t, y, dy) => void (dy[shaft] = (gross * stroke(y) * (net.nodes[src].p - back)) / s.etaM));
  // přepouštěcí ventil; u regulovaného čerpadla jen pojistka o 10 % výš
  const crack = (s.comp ? 1.1 : 1 - BAND) * s.p + back;
  const soft = 2e-3 * s.p;
  net.link(src, tank, "relief", (a) => ((kq * s.q) / width) * ((a - crack + Math.sqrt((a - crack) ** 2 + soft ** 2)) / 2));
  const cyl = cyls.map(({ spec: c, side, from, goal, drive }): Placed => {
    const { a: A, b: B } = area(c);
    const out = side === "out";
    const x0 = from ?? (out ? c.stroke : 0);
    const { slide, extra } = addRam(net, c, moving(c), rub(c, s.p), x0, v.friction);
    const sl = net.slides[slide];
    const spool = new Spool(c.valve.shift ?? 0, out ? OUT : IN);
    net.watch({ guards: () => [], fire: () => {}, next: (t) => spool.next(t) });
    const t = c.line;
    const half = t ? (Math.PI * t.d ** 2 * t.l) / 8 : 0;
    const give = t ? half * giveOf(t) : 0;
    const k = (c.servo?.k ?? c.valve.k) * kq;
    let u = -1;
    let hold: [number, number] | null = null;
    if ((goal || drive) && c.servo) {
      const w = 2 * Math.PI * c.servo.f;
      const z = c.servo.zeta;
      const want = (time: number, x: number): number => {
        if (!goal) return Math.min(1, Math.max(-1, drive!()));
        const e = goal.at(time) - x;
        return Math.min(1, Math.max(-1, (goal.gain * e) / freeSpeed(c, c.servo!.k, s.p - (s.back ?? 0), e > 0 ? "out" : "in")));
      };
      u = net.dynamics([0, 0], [1e-2, 1e-2 * w], (time, y, dy, i) => {
        dy[i] = y[i + 1];
        dy[i + 1] = w * w * (want(time, y[sl.i]) - y[i]) - 2 * z * w * y[i + 1];
      });
      // klid na začátku: komory drží zátěž a dohromady mají tlak zdroje (obě hrany pootevřené stejně)
      const pull = -extra(x0);
      const pa = Math.min(ps, Math.max(back, (pull + (ps + back) * B) / (A + B)));
      hold = [pa, Math.min(ps, Math.max(back, ps + back - pa))];
    }
    const open = (q: Path, time: number, y: Float64Array): number => (u < 0 ? spool.open(q, time) : edge(q === 0 || q === 3 ? y[u] : -y[u]));
    // ventil → (vedení) → (škrticí ventil, tlumení) → komora; kde nic není, uzly splývají
    const sidePort = (face: 1 | -1, p: number, pa: Path, ar: Path, thr: number | undefined): number => {
      const S = face > 0 ? A : B;
      const q = c.cushion;
      const split = thr !== undefined || !!q;
      const chamber = net.volume(deadOf(c) + (split ? 0 : half), p, { give: split ? 0 : give, face: { slide, area: S, rim: 0, sign: face } });
      let port = chamber;
      if (split) {
        port = net.volume(half || 2e-5, p, { give });
        const free = 3 * k;
        const lim = thr === undefined ? free : thr * kq;
        const [ab, ba] = c.throttle?.meterIn ? [lim, free] : [free, lim];
        const needle = q && inRow(ba, (face > 0 ? q.in : q.out) * kq);
        net.link(port, chamber, "choke", (a, b, _time, y) => {
          if (!q) return oneWay(ab, ba, a - b);
          // na začátku tlumení se průchod na prvních 20 % délky přivírá, pak odchází olej jen jehlou
          const x = y[sl.i];
          const left = Math.min(1, Math.max(0, ((face > 0 ? x : c.stroke - x) / q.l - 0.8) / 0.2));
          return oneWay(ab, needle! + (ba - needle!) * left * left, a - b);
        });
      }
      let gate = port;
      if (t) {
        gate = net.volume(half, p, { give });
        net.pipe(gate, port, t);
      }
      net.link(src, gate, "valve", (a, b, time, y) => orifice(k * open(pa, time, y), a - b));
      net.link(gate, tank, "valve", (a, b, time, y) => orifice(k * open(ar, time, y), a - b));
      return chamber;
    };
    const a = sidePort(1, hold?.[0] ?? (out ? ps : back), 0, 1, c.throttle?.in);
    const b = c.spring ? tank : sidePort(-1, hold?.[1] ?? (out ? back : ps), 2, 3, c.throttle?.out);
    if (c.leak && !c.spring) net.link(a, b, "leak", (p, q) => c.leak! * (p - q));
    else if (c.leak) net.link(a, tank, "leak", (p, q) => c.leak! * (p - q));
    return { slide, extra, a, b, spool, ...(u < 0 ? {} : { u }), spec: c };
  });
  return { net, tank, src, cyl, start: ps - PATM };
}

export type Sample = { t: number; x: number; v: number; pa: number; pb: number; ps: number; u?: number };
export type Energy = {
  /** příkon na hřídeli čerpadla, užitečná práce (odpor a zvednutí) J */
  shaft: number;
  work: number;
  /** ztráty v teplo J: čerpadlo, přepouštěcí ventil, rozvaděč, škrcení a tlumení, vedení, netěsnost, tření pístu a doraz */
  pump: number;
  relief: number;
  valve: number;
  choke: number;
  line: number;
  leak: number;
  friction: number;
};
export const heatOf = (e: Energy): number => e.pump + e.relief + e.valve + e.choke + e.line + e.leak + e.friction;
export type Course = {
  samples: Sample[];
  /** největší rychlost, která vydrží aspoň 3 % pohybu (bez kmitů) m/s */
  vmax: number;
  /** jak dlouho byl v plněné komoře podtlak přes 0,3 bar s */
  suck: number;
  /** největší přetlak v komorách a nejmenší v plněné komoře Pa; nejnižší tlak čerpadla */
  peak: number;
  dip: number;
  low: number;
  energy: Energy;
  /** chyba bilance oleje (poměrně k objemu soustavy) a energie (poměrně k příkonu) */
  leakOil: number;
  leakEnergy: number;
  /** tlak rozvodu na konci Pa abs. */
  ps: number;
  /** příkon na hřídeli na konci (píst stojí) W */
  idle: number;
  steps: number;
};
type Meters = { rub: number; load: number };
/** měřidla práce odporu a tření pístu */
function pistonMeters(p: Plant, s: Power, kf: number): Meters[] {
  return p.cyl.map((q) => {
    const c = q.spec;
    const fr = rub(c, s.p);
    const sl = p.net.slides[q.slide];
    const m = { rub: p.net.meter(`rub${q.slide}`), load: p.net.meter(`load${q.slide}`) };
    p.net.tally((_t, y, dy) => {
      const v = sl.dir ? Math.abs(y[sl.i + 1]) : 0;
      dy[m.rub] = (kf * fr.dry + kf * fr.visc * v) * v;
      if (c.load && (sl.dir < 0) === c.load.pull) dy[m.load] = c.load.f * v;
    });
    return m;
  });
}
/** největší střední rychlost v okně 3 % doby pohybu */
function lasting(s: readonly Sample[]): number {
  const go = s.filter((q) => q.v);
  if (go.length < 2) return 0;
  const w = 0.03 * (go[go.length - 1].t - go[0].t);
  let best = 0;
  for (let i = 0, k = 0; i < go.length; i++) {
    while (go[i].t - go[k].t > w) k++;
    const from = go[Math.max(0, k - 1)];
    if (go[i].t - from.t >= w) best = Math.max(best, Math.abs(go[i].x - from.x) / (go[i].t - from.t));
  }
  return best;
}
/** běh soustavy s měřením; `stop` po každém kroku rozhodne o konci. První válec se zaznamenává. */
export function course(p: Plant, s: Power, o: { tol: number; maxSteps: number; horizon: number; hmax?: number; friction?: number; stop: (t: number, y: Float64Array, calm: boolean) => boolean }): Course & { y: Float64Array } {
  const { net, src, cyl } = p;
  const q = cyl[0];
  const sl = net.slides[q.slide];
  const piston = pistonMeters(p, s, o.friction ?? 1);
  const samples: Sample[] = [];
  const oil0 = net.oilSum(Float64Array.from(net.y0));
  const size = net.nodes.reduce((a, n) => a + n.vol, 0);
  const e0 = net.energy(Float64Array.from(net.y0));
  const x0 = cyl.map((c) => net.y0[net.slides[c.slide].i]);
  let [suck, peak, dip, low, leakOil] = [0, 0, 0, Infinity, 0];
  let last: { t: number; p: number[] } | null = null;
  const end = solveTime(net, net.y0, 0, o.horizon, {
    tol: o.tol, maxSteps: o.maxSteps, hmax: o.hmax ?? o.horizon / 200,
    step: (t, y) => {
      net.read(y);
      const v = y[sl.i + 1];
      const [pa, pb, ps] = [net.nodes[q.a].p, net.nodes[q.b].p, net.nodes[src].p];
      samples.push({ t, x: y[sl.i], v, pa, pb, ps, ...(q.u === undefined ? {} : { u: y[q.u] }) });
      for (const c of cyl) {
        for (const n of c.spec.spring ? [c.a] : [c.a, c.b]) peak = Math.max(peak, net.nodes[n].p - PATM);
        // podtlak se hlídá v komoře, která se plní: píst utíká oleji
        const dir = net.slides[c.slide].dir;
        if (!dir || (dir < 0 && c.spec.spring)) continue;
        const fill = net.nodes[dir > 0 ? c.a : c.b].p - PATM;
        dip = Math.min(dip, fill);
        if (last && fill < -3e4) suck += t - last.t;
      }
      low = Math.min(low, ps - PATM);
      leakOil = Math.max(leakOil, Math.abs(net.oilSum(y) - oil0) / size);
      // klid: tlaky se za vteřinu nezmění o tisícinu
      const now = net.nodes.map((n) => n.p);
      const calm = !!last && t > last.t && now.every((x, i) => Math.abs(x - last!.p[i]) < 1e-3 * s.p * (t - last!.t));
      if (!last || t > last.t) last = { t, p: now };
      return o.stop(t, y, calm && net.slides.every((z) => !z.dir));
    },
  });
  const y = end.y;
  net.read(y);
  const got = (k: string) => net.spent(k, y);
  const e: Energy = {
    shaft: got("shaft"), pump: got("shaft") + got("pump"), relief: got("relief"), valve: got("valve"), choke: got("choke"), line: got("line"), leak: got("leak"),
    work: 0, friction: 0,
  };
  let [kin, air] = [0, 0];
  cyl.forEach((c, i) => {
    const z = net.slides[c.slide];
    const x = y[z.i];
    const hits = z.hits.reduce((a, h) => a + 0.5 * z.s.m * h.v ** 2, 0);
    kin += 0.5 * z.s.m * y[z.i + 1] ** 2;
    // práce proti tíze a pružině (lineární v poloze); okolní tlak na pístnici je zvlášť, ta se při zpětném zdvihu vrátí
    const all = -((c.extra(x0[i]) + c.extra(x)) / 2) * (x - x0[i]);
    const s1 = area(c.spec);
    const own = PATM * (c.spec.spring ? s1.a : s1.a - s1.b) * (x - x0[i]);
    air += own;
    e.work += y[piston[i].load] + all - own;
    e.friction += y[piston[i].rub] + hits;
  });
  const bal = -got("pump") - (e.relief + e.valve + e.choke + e.line + e.leak + e.friction + e.work + air + kin + net.energy(y) - e0);
  const sDy = new Float64Array(y.length);
  net.rhs(end.t, y, sDy);
  return {
    samples, vmax: lasting(samples), suck, peak, dip, low, energy: e, leakOil, leakEnergy: Math.abs(bal) / Math.max(1, e.shaft, Math.abs(e.work)), ps: net.nodes[src].p,
    idle: sDy[net.meter("shaft")], steps: end.steps, y,
  };
}

export type Stroke = Course & {
  way: "out" | "in";
  done: boolean;
  start?: number;
  time?: number;
  x: number;
  vmean?: number;
  impact?: number;
  stop?: { at: number; over: number };
};
export type StrokeOpts = { way: "out" | "in"; vary?: Vary; tol?: number; horizon?: number; p0?: number; stopAt?: number; /** výchozí poloha m */ from?: number };
/** jeden zdvih od povelu po dojezd a uklidnění tlaků */
export const stroke = (c: HydRam, s: Power, oil: Oil, o: StrokeOpts): Stroke => steady(o.tol ?? 1e-4, (tol, maxSteps) => strokeOnce(c, s, oil, o, tol, maxSteps));
function strokeOnce(c: HydRam, s: Power, oil: Oil, o: StrokeOpts, tol: number, maxSteps: number): Stroke {
  const out = o.way === "out";
  const p = build([{ spec: c, side: out ? "in" : "out", from: o.from }], s, oil, o.vary, o.p0);
  const q = p.cyl[0];
  const sl = p.net.slides[q.slide];
  q.spool.set(0, out ? OUT : IN);
  let halted: number | null = null;
  if (o.stopAt !== undefined) {
    const at = o.stopAt;
    p.net.watch({
      guards: (_t, y) => [halted !== null ? 1 : out ? at - y[sl.i] : y[sl.i] - at],
      fire: (_i, t) => {
        halted = t;
        q.spool.set(t, centerOf(c.valve.center ?? "closed"));
      },
    });
  }
  const { y, ...r } = course(p, s, {
    tol, maxSteps, horizon: o.horizon ?? 120, hmax: Math.min(0.2, (o.horizon ?? 120) / 200), friction: o.vary?.friction,
    stop: (t, z, calm) => {
      if (q.spool.next(t) < Infinity) return false;
      const hit = sl.hits.find((h) => h.end === (out ? "out" : "in"));
      if (hit && halted === null) return !sl.dir && (calm || t > 1.15 * hit.t + 0.05);
      return calm && (halted === null ? t > 0.05 : t > halted + 0.02) && (sl.start !== null || sl.atEnd(z[sl.i]) !== null);
    },
  });
  const hit = sl.hits.filter((h) => h.end === (out ? "out" : "in"));
  const done = hit.length > 0 && halted === null;
  const time = done ? hit[0].t : undefined;
  const x = y[sl.i];
  return {
    ...r, way: o.way, done, x,
    ...(sl.start === null ? {} : { start: sl.start }),
    ...(time === undefined ? {} : { time, vmean: c.stroke / (time - sl.start!), impact: hit[0].v }),
    ...(o.stopAt !== undefined && halted !== null ? { stop: { at: x, over: Math.abs(x - o.stopAt) } } : {}),
  };
}
/** přetlak potřebný k rozjezdu Pa */
export function needPressure(c: HydRam, s: Power, way: "out" | "in"): number {
  const { a, b } = area(c);
  const f = needForce(c, moving(c), rub(c, s.p), way) + (s.back ?? 0) * (way === "out" ? (c.spring ? 0 : b) : a);
  return f / (way === "out" ? a : b);
}
export const checkSpec = (c: HydRam): void => {
  if (!(c.d < c.D)) throw new Error(tr("hydraulika: pístnice musí být tenčí než píst"));
  if (c.cushion && c.cushion.l >= c.stroke) throw new Error(tr("hydraulika: tlumení je delší než zdvih"));
};
/** hrana rozvaděče, když není zadaná: 5 bar při průtoku čerpadla */
export const plainValve = (q: number): number => kOf(q, 5e5);
