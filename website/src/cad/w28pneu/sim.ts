/**
 * Vlna 28, LT28-03 – zapojení válce: zdroj (se vzdušníkem) → rozvodič → hadice → škrticí ventil se zpětným → komora s tlumením
 * → píst s hmotou. Jednotky SI, tlaky v zadání jsou přetlaky.
 */
import { tr } from "../i18n";
import { hose as hoseOf, PATM, RHO0, series, type Orifice } from "./air";
import { AirNet, type Heat } from "./net";
import { solveTime, steady } from "./solve";

export const G = 9.80665;
export type Center = "closed" | "vented" | "pressure";
export type CylSpec = {
  /** píst, pístnice, zdvih m */
  D: number;
  d: number;
  stroke: number;
  /** jednočinný: pružina tlačí zpět silou f0 (zasunuto) až f1 (vysunuto) N */
  spring?: { f0: number; f1: number; /** nezadaná, zvolil ji výpočet */ auto?: true };
  /** hmota na pístnici kg; vlastní hmota pístu a pístnice se připočte */
  mass?: number;
  /** sklon osy °: 90 = vysouvá nahoru */
  angle?: number;
  /** pracovní odpor N proti vysouvání (pull = proti zasouvání) */
  load?: { f: number; pull: boolean };
  /** tření N: suché za pohybu, při rozjezdu (bez zadání stejné) */
  friction?: { dry: number; start?: number };
  valve: Orifice & { /** přestavení s */ shift?: number; center?: Center };
  hose?: { d: number; l: number };
  /** škrticí ventily: vodivost C pro vysouvání a zasouvání; meterIn = škrtí přívod místo odvodu */
  throttle?: { out?: number; in?: number; meterIn?: boolean };
  /** tlumení v koncích: délka m a vodivost jehly při vysouvání a zasouvání */
  cushion?: { l: number; out: number; in: number };
  /** mrtvý objem na každé straně m³ */
  dead?: number;
};
export type Supply = { /** přetlak Pa */ p: number; tank?: number; /** přívod ze sítě do vzdušníku */ feed?: Orifice; /** vzdušník bez přívodu */ cut?: boolean };
/** vliv nejistých údajů na výpočet (1 = jmenovitě) */
export type Vary = { heat?: Heat; friction?: number; C?: number };

/** součinitel přestupu tepla do stěny W/(m²·K): řád naměřených hodnot u válců je 20–100 */
export const ALPHA = 50;
export const area = (c: Pick<CylSpec, "D" | "d">): { a: number; b: number } => ({ a: (Math.PI * c.D ** 2) / 4, b: (Math.PI * (c.D ** 2 - c.d ** 2)) / 4 });
/**
 * tření, když není zadané: 5 % síly pístu suché, 6,5 % při rozjezdu a dalších 5 % na každých 0,3 m/s. Řád odpovídá měření válce ⌀32
 * (Nazarov, Weber: Modelling … Pneumatic End-Position Cylinder Cushioning, SICFP 2021, příloha B: rozjezd 25,5 N, při 0,3 m/s asi 70 N z 483 N).
 */
export function frictionOf(c: CylSpec, p: number): { dry: number; start: number; visc: number } {
  const F = p * area(c).a;
  return c.friction ? { dry: c.friction.dry, start: c.friction.start ?? c.friction.dry, visc: 0 } : { dry: 0.05 * F, start: 0.065 * F, visc: (0.05 * F) / 0.3 };
}
/** ocelová pístnice a hliníkový píst kg */
export const ownMass = (c: CylSpec): number => 7850 * ((Math.PI * c.d ** 2) / 4) * (c.stroke + c.D + 0.03) + 2700 * area(c).a * (0.3 * c.D + 0.005);
export const moving = (c: CylSpec): number => (c.mass ?? 0) + ownMass(c);
export const deadOf = (c: CylSpec): number => c.dead ?? area(c).a * 0.008;

/** rozvodič: otevření průchodů zdroj→A, A→výfuk, zdroj→B, B→výfuk; v první půlce přestavení zavírá staré, v druhé otevírá nové */
type Path = 0 | 1 | 2 | 3;
export class Spool {
  private from: readonly number[];
  private to: readonly number[];
  private at = -Infinity;
  constructor(readonly shift: number, start: readonly number[]) {
    this.from = this.to = start;
  }
  open(k: Path, t: number): number {
    const [a, b] = [this.from[k], this.to[k]];
    if (a === b) return a;
    const s = this.shift ? (t - this.at) / this.shift : t >= this.at ? 1 : 0;
    const part = Math.min(1, Math.max(0, b > a ? 2 * s - 1 : 2 * s));
    return a + (b - a) * part;
  }
  set(t: number, to: readonly number[]): void {
    this.from = ([0, 1, 2, 3] as Path[]).map((k) => this.open(k, t));
    this.to = to;
    this.at = t;
  }
  next(t: number): number {
    for (const q of [this.at, this.at + this.shift / 2, this.at + this.shift]) if (q > t) return q;
    return Infinity;
  }
}
export const OUT = [1, 0, 0, 1] as const;
export const IN = [0, 1, 1, 0] as const;
export const centerOf = (c: Center): readonly number[] => ({ closed: [0, 0, 0, 0], vented: [0, 1, 0, 1], pressure: [1, 0, 1, 0] })[c];

export type Placed = { slide: number; a: number; b: number; spool: Spool; spec: CylSpec };
/** soustava: společný zdroj a válce; `side` = počáteční poloha každého válce */
export function build(cyls: readonly { spec: CylSpec; side: "in" | "out"; from?: number }[], s: Supply, tank0: number | undefined, v: Vary): { net: AirNet; src: number; atm: number; sup: number; cyl: Placed[] } {
  const net = new AirNet(v.heat ?? ALPHA);
  const kc = v.C ?? 1;
  const O = (o: Orifice): Orifice => ({ C: o.C * kc, b: o.b });
  const P = s.p + PATM;
  const atm = net.fixed(PATM);
  const src = net.fixed(P);
  let sup = src;
  if (s.tank !== undefined || s.feed) {
    const V = s.tank ?? 1e-4;
    sup = net.volume(V, 5.5 * V ** (2 / 3), tank0 ?? P);
    if (!s.cut && s.feed) net.link(src, sup, O(s.feed));
  }
  const p0 = tank0 ?? P;
  const cyl = cyls.map(({ spec: c, side, from }): Placed => {
    const { a: A, b: B } = area(c);
    const out = side === "out";
    const fr = frictionOf(c, s.p);
    const kf = v.friction ?? 1;
    const load = c.load;
    const m = moving(c);
    const pushed = load && !load.pull ? load.f : 0;
    const pulled = load?.pull ? load.f : 0;
    const weight = m * G * Math.sin(((c.angle ?? 0) * Math.PI) / 180);
    const sp = c.spring;
    // okolní tlak na pístnici; u jednočinného válce na celou druhou stranu
    const atmos = -PATM * (sp ? A : A - B);
    const slide = net.slide(
      { m, stroke: c.stroke, slideOut: pushed + kf * fr.dry, slideIn: pulled + kf * fr.dry, holdOut: pushed + kf * fr.start, holdIn: pulled + kf * fr.start, visc: kf * fr.visc },
      from ?? (out ? c.stroke : 0),
      (x) => atmos - weight - (sp ? sp.f0 + ((sp.f1 - sp.f0) * x) / c.stroke : 0),
    );
    const sl = net.slides[slide];
    const spool = new Spool(c.valve.shift ?? 0, out ? OUT : IN);
    net.watch({ guards: () => [], fire: () => {}, next: (t) => spool.next(t) });
    const rim = Math.PI * c.D;
    const dead = deadOf(c);
    const V = O(c.valve);
    // ventil → (hadice) → (škrticí ventil, tlumení) → komora; kde nic není, uzly splývají
    const sidePort = (face: 1 | -1, p: number, pa: Path, ar: Path, thr: number | undefined): number => {
      const S = face > 0 ? A : B;
      const h = c.hose;
      const pipe = h && O(hoseOf(h.d, h.l));
      const half = h ? (Math.PI * h.d ** 2 * h.l) / 8 : 0;
      const skin = h ? (Math.PI * h.d * h.l) / 2 : 0;
      const q = c.cushion;
      const split = thr !== undefined || !!q;
      const chamber = net.volume(dead + (split ? 0 : half), 2 * S + (split ? 0 : skin), p, { slide, area: S, rim, sign: face });
      let port = chamber;
      if (split) {
        // uzel před škrticím ventilem: druhá půlka hadice, nebo malý objem šroubení
        port = net.volume(half || dead * 0.1, skin || 0.1 * S, p, undefined, S * c.stroke);
        const free: Orifice = { C: 3 * V.C, b: 0.4 };
        const lim = thr === undefined ? free : O({ C: thr, b: 0.3 });
        const meterIn = !!c.throttle?.meterIn;
        const [ab, ba] = [meterIn ? lim : free, meterIn ? free : lim];
        if (!q) net.link(port, chamber, ab, { back: ba });
        else {
          // v posledním úseku odchází vzduch jen jehlou
          const shut = { on: false };
          const needle = series(ba, O({ C: face > 0 ? q.in : q.out, b: 0.3 }));
          const at = (y: Float64Array) => (face > 0 ? y[sl.i] - q.l : c.stroke - q.l - y[sl.i]);
          net.watch({ guards: (_t, y) => [shut.on ? -at(y) : at(y)], fire: (_i, _t, y) => void (shut.on = at(y) < 0) });
          net.link(port, chamber, ab, { back: ba, open: (_t, back) => (back && shut.on ? needle.C / ba.C : 1) });
        }
      }
      let gate = port;
      if (pipe) {
        gate = net.volume(half, skin, p, undefined, S * c.stroke);
        net.link(gate, port, pipe);
      }
      net.link(sup, gate, V, { open: (t) => spool.open(pa, t) });
      net.link(gate, atm, V, { open: (t) => spool.open(ar, t) });
      return chamber;
    };
    const a = sidePort(1, out ? p0 : PATM, 0, 1, c.throttle?.in === undefined ? undefined : c.throttle.in);
    const b = sp ? atm : sidePort(-1, out ? PATM : p0, 2, 3, c.throttle?.out);
    return { slide, a, b, spool, spec: c };
  });
  return { net, src, atm, sup, cyl };
}

export type Sample = { t: number; x: number; v: number; pa: number; pb: number; ps: number };
export type Stroke = {
  way: "out" | "in";
  /** dojel do konce */
  done: boolean;
  /** rozjezd, doba zdvihu s (od povelu) */
  start?: number;
  time?: number;
  /** poloha na konci m (když nedojel) */
  x: number;
  /** největší rychlost, střední rychlost a rychlost dopadu m/s */
  vmax: number;
  vmean?: number;
  impact?: number;
  /** odskok v tlumení: o kolik se píst před koncem vrátil m */
  bounce: number;
  /** největší přetlak v brzdicí komoře Pa */
  peak: number;
  /** vzduch odebraný ze zdroje kg */
  air: number;
  /** chyba bilance hmoty vzduchu (poměrně) */
  leak: number;
  /** tlak vzdušníku na konci Pa abs. */
  tank: number;
  samples: Sample[];
  steps: number;
  /** zastavení v poloze: kde opravdu stál */
  stop?: { at: number; over: number };
};
export type StrokeOpts = { way: "out" | "in"; vary?: Vary; tol?: number; horizon?: number; tank0?: number; /** 5/3: povel do střední polohy v místě m */ stopAt?: number };

/** jeden zdvih od povelu po dojezd a vyrovnání tlaků */
export const stroke = (c: CylSpec, s: Supply, o: StrokeOpts): Stroke => steady(o.tol ?? 1e-4, (tol, maxSteps) => strokeOnce(c, s, o, tol, maxSteps));
function strokeOnce(c: CylSpec, s: Supply, o: StrokeOpts, tol: number, maxSteps: number): Stroke {
  const out = o.way === "out";
  const { net, src, sup, cyl } = build([{ spec: c, side: out ? "in" : "out" }], s, o.tank0, o.vary ?? {});
  const q = cyl[0];
  const sl = net.slides[q.slide];
  q.spool.set(0, out ? OUT : IN);
  const horizon = o.horizon ?? 60;
  const samples: Sample[] = [];
  const dy = new Float64Array(net.y0.length);
  const m0 = net.mass(net.y0);
  let [vmax, peak, leak, bounce, far, halted] = [0, 0, 0, 0, 0, false];
  if (o.stopAt !== undefined) {
    const at = o.stopAt;
    net.watch({
      guards: (_t, y) => [halted ? 1 : out ? at - y[sl.i] : y[sl.i] - at],
      fire: (_i, t) => {
        halted = true;
        q.spool.set(t, centerOf(c.valve.center ?? "closed"));
      },
    });
  }
  const end = solveTime(net, net.y0, 0, horizon, {
    tol,
    maxSteps,
    hmax: horizon / 200,
    step: (t, y) => {
      net.read(y);
      const v = y[sl.i + 1];
      const p = [net.nodes[q.a].p, net.nodes[q.b].p];
      samples.push({ t, x: y[sl.i], v, pa: p[0], pb: p[1], ps: net.nodes[sup].p });
      vmax = Math.max(vmax, out ? v : -v);
      const gone = out ? y[sl.i] : c.stroke - y[sl.i];
      far = Math.max(far, gone);
      if (!sl.hits.length && !halted) bounce = Math.max(bounce, far - gone);
      peak = Math.max(peak, p[out ? 1 : 0] - PATM);
      leak = Math.max(leak, Math.abs(net.mass(y) - m0) / m0);
      if (sl.dir || t <= (c.valve.shift ?? 0) + 1e-9 || q.spool.next(t) < Infinity) return;
      const r = net.rate(t, y, dy);
      const arrived = sl.atEnd(y[sl.i]) === (out ? "out" : "in");
      return r < (arrived ? Math.min(0.5, 0.05 / Math.max(t, 1e-3)) : 1e-3);
    },
  });
  const x = end.y[sl.i];
  const hit = sl.hits.filter((h) => h.end === (out ? "out" : "in"));
  const done = hit.length > 0 && !halted;
  const time = done ? hit[0].t : undefined;
  return {
    way: o.way, done, x, vmax, bounce, peak, leak, samples,
    ...(sl.start === null ? {} : { start: sl.start }),
    ...(time === undefined ? {} : { time, vmean: c.stroke / (time - sl.start!), impact: hit[0].v }),
    air: -end.y[net.nodes[src].i] + (sup === src ? 0 : net.y0[net.nodes[sup].i] - end.y[net.nodes[sup].i]),
    tank: net.nodes[sup].p,
    steps: end.steps,
    ...(o.stopAt !== undefined && halted ? { stop: { at: x, over: Math.abs(x - o.stopAt) } } : {}),
  };
}
/** hmotnost vzduchu kg → m³ při 20 °C a 1 bar */
export const anr = (m: number): number => m / RHO0;
/** plný přetlak nutný proti zátěži při daném směru Pa (bez tlumení a proudění) – proč válec stojí */
export function needPressure(c: CylSpec, p: number, way: "out" | "in"): number {
  const { a, b } = area(c);
  const fr = frictionOf(c, p).start;
  const w = moving(c) * G * Math.sin(((c.angle ?? 0) * Math.PI) / 180);
  const f = way === "out" ? fr + w + (c.load && !c.load.pull ? c.load.f : 0) + (c.spring?.f0 ?? 0) : fr - w + (c.load?.pull ? c.load.f : 0);
  return Math.max(0, f) / (way === "out" ? a : b);
}
export const checkSpec = (c: CylSpec): void => {
  if (!(c.d < c.D)) throw new Error(tr("pneumatika: pístnice musí být tenčí než píst"));
  if (c.cushion && c.cushion.l >= c.stroke) throw new Error(tr("pneumatika: tlumení je delší než zdvih"));
};
