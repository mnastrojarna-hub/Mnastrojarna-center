/**
 * Vlna 28, LT28-11 – co ukazují přístroje. Jediný vstup je záznam letu (sloupce v SI), ze kterého čte živé okno, přehrávání, obrázek i
 * textový výpis. Co v záznamu není, je `undefined` a všude se ukáže jako „bez údaje“; nic se nedomýšlí.
 */
import { tr } from "../i18n";
import { G0, isa, RGAS } from "../w28let/atmos";
import type { FlightLog } from "../w28let/log";
import type { Bound } from "../w28let/parse";
import { RAD } from "../w28let/plane";
import { shown, signalName } from "../w28let/result";

/** standardní tlak u hladiny moře Pa */
export const STD = 101325;
/** tlaková výška m: výška ve standardní atmosféře, ve které je tlak `p` Pa (ISO 2533, po vrstvách) */
export function pressureAltitude(p: number): number {
  if (!(p > 0)) return NaN;
  let [h0, l] = [0, -0.0065];
  for (const [h, k] of [[11_000, 0], [20_000, 0.001], [32_000, 0.0028]]) if (p < isa(h).p) [h0, l] = [h, k];
  const b = isa(h0);
  return l ? h0 + (b.T / l) * ((p / b.p) ** ((-RGAS * l) / G0) - 1) : h0 - ((RGAS * b.T) / G0) * Math.log(p / b.p);
}
/** údaj výškoměru: při nastaveném tlaku `qnh` ukazuje v místě s tímto tlakem nulu */
export const indicated = (ps: number, qnh: number): number => pressureAltitude(ps) - pressureAltitude(qnh);

const TURNS = new Set(["phi", "psi", "track", "lon"]);
/** platí do další změny, neprokládá se */
const HELD = new Set(["ap", "aph", "appsi", "apV"]);
export type Get = (key: string) => number | undefined;
/** čtení záznamu v čase; řádek se hledá jednou pro všechny veličiny */
export class Tape {
  private ix: Map<string, number>;
  /** motory a okruhy, které v záznamu jsou */
  readonly engines: string[];
  readonly circuits: string[];
  constructor(readonly log: FlightLog) {
    this.ix = new Map(log.cols.map((c, i) => [c.key, i]));
    const many = (re: RegExp) => log.cols.map((c) => re.exec(c.key)?.[1]).filter((m) => m !== undefined);
    this.engines = many(/^N(\d+)$/);
    this.circuits = many(/^p([ABC])$/);
  }
  get end(): number {
    return this.log.rows.at(-1)?.[0] ?? 0;
  }
  at(t: number): Get {
    const { rows } = this.log;
    let [a, b] = [0, rows.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (rows[m][0] <= t) a = m;
      else b = m;
    }
    if (b > a && t >= rows[b][0]) a = b;
    const [x, y] = [rows[a], rows[b]];
    const w = y[0] > x[0] ? Math.min(1, Math.max(0, (t - x[0]) / (y[0] - x[0]))) : 0;
    const half = (k: string) => {
      const i = this.ix.get(k);
      const d = i === undefined ? 0 : y[i] - x[i];
      return Math.abs(d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) > Math.PI / 2;
    };
    // průlet svislou polohou: náklon i kurz přeskočí o půl otáčky, mezi řádky se neprokládají
    const flip = half("phi") && half("psi");
    return (key) => {
      const i = this.ix.get(key);
      if (i === undefined || !Number.isFinite(x[i])) return undefined;
      if (HELD.has(key)) return x[i];
      let d = y[i] - x[i];
      if (TURNS.has(key)) {
        if (flip) return w < 0.5 ? x[i] : y[i];
        d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      }
      return x[i] + w * d;
    };
  }
}

export type Warn = { id: string; level: "warn" | "caution"; text: string };
type N = number | undefined;
export type Readings = {
  t: number;
  /** přístrojová rychlost m/s a Machovo číslo */
  ias: N; mach: N;
  /** údaj výškoměru při nastaveném tlaku, tlaková výška, výška nad zemí m */
  alt: N; std: N; agl: N; qnh: number;
  vs: N;
  /** kurz 0 až 2π (zeměpisný), podélný sklon, náklon rad */
  hdg: N; pitch: N; roll: N;
  /** rychlost zatáčení rad/s (+ vpravo) a výchylka kuličky rad (+ vpravo) */
  turn: N; ball: N;
  alpha: N; amax: N; nz: N;
  /** podíl největšího tahu, tah N, otáčky dmychadla a jádra proti návrhovým (jen motor zadaný strojem) */
  engines: { n: N; thrust: N; fan: N; core: N }[];
  fuel: { kg: N; share: N; flow: N; /** na jak dlouho s */ last: N } | undefined;
  circuits: { p: N; set: N }[];
  /** výchylky rad a jejich rozsah */
  surf: Record<"e" | "a" | "rud" | "f" | "s", { v: N; lim?: [number, number] }>;
  gear: N; thr: N; brk: N;
  levers: Record<"stick" | "wheel" | "pedals" | "trim", N>;
  ap: { on: boolean; speed: boolean; h: N; psi: N; V: N } | undefined;
  warn: Warn[];
  /** proč je údaj jen orientační */
  doubts: string[];
};
export type ReadOpts = { qnh?: number; bounds?: readonly Bound[] };
const TWO = 2 * Math.PI;

export function readingsAt(tape: Tape, t: number, o: ReadOpts = {}): Readings {
  const g = tape.at(t);
  const { info } = tape.log;
  const qnh = o.qnh ?? STD;
  const ps = g("ps");
  const [phi, th, psi] = [g("phi"), g("theta"), g("psi")];
  const [q, r, ny, nz] = [g("q"), g("r"), g("ny"), g("nz")];
  const up = th === undefined ? 0 : Math.cos(th);
  const [cas, alpha, amax] = [g("cas"), g("alpha"), g("amax")];
  const engines = tape.engines.map((i) => ({ n: g(`N${i}`), thrust: g(`T${i}`), fan: g(`fan${i}`), core: g(`core${i}`) }));
  const [kg, flow] = [g("fuel"), g("flow")];
  const full = info?.fuel;
  const has = full === undefined ? (kg ?? 0) > 0 : full > 0;
  const range = (k: string) => (info?.ctrls[k] ? { lim: info.ctrls[k] } : {});
  const ap = g("ap");
  const out: Readings = {
    t, ias: cas, mach: g("mach"), qnh,
    alt: ps === undefined ? undefined : indicated(ps, qnh), std: ps === undefined ? undefined : pressureAltitude(ps), agl: g("agl"), vs: g("vz"),
    hdg: psi === undefined || up < 0.03 ? undefined : ((psi % TWO) + TWO) % TWO, pitch: th, roll: phi,
    turn: phi === undefined || q === undefined || r === undefined || up < 0.05 ? undefined : (q * Math.sin(phi) + r * Math.cos(phi)) / up,
    // kulička se ustálí ve směru zdánlivé tíže; v beztíži a při obrácené tíži neukazuje nic
    ball: ny === undefined || nz === undefined || nz < 0.05 ? undefined : Math.atan2(-ny, nz),
    alpha, amax, nz, engines,
    fuel: has ? { kg, share: full && kg !== undefined ? kg / full : undefined, flow, last: kg !== undefined && flow ? kg / flow : undefined } : undefined,
    circuits: tape.circuits.map((c, i) => ({ p: g(`p${c}`), set: info?.circuits[i] })),
    surf: { e: { v: g("e"), ...range("e") }, a: { v: g("a"), ...range("a") }, rud: { v: g("rud"), ...range("rud") }, f: { v: g("f"), ...range("f") }, s: { v: g("s"), ...range("s") } },
    gear: info && !info.gear ? undefined : g("gear"), thr: g("thr"), brk: g("brk"),
    levers: { stick: g("kstick"), wheel: g("kwheel"), pedals: g("kpedals"), trim: g("ktrim") },
    ap: ap === undefined ? undefined : { on: (ap & 1) > 0, speed: (ap & 2) > 0, h: g("aph"), psi: g("appsi"), V: g("apV") },
    warn: [], doubts: [],
  };
  warnings(out, g, tape.log, o.bounds ?? []);
  return out;
}
/** málo paliva: na méně než půl hodiny při současné spotřebě */
export const LOW = 1800;
function warnings(r: Readings, g: Get, log: FlightLog, bounds: readonly Bound[]): void {
  const add = (level: Warn["level"], id: string, text: string) => void r.warn.push({ id, level, text });
  const leg = g("leg");
  const flying = (r.ias ?? 0) > 15 && !(leg !== undefined && leg > 0);
  if (flying && r.alpha !== undefined && r.amax !== undefined) {
    if (r.alpha >= r.amax) add("warn", "stall", tr("PŘETAŽENÍ – potlačte"));
    else if (r.alpha > r.amax - 2 * RAD) add("caution", "stall.near", tr("blízko přetažení"));
  }
  for (const b of bounds) {
    const v = g(b.key);
    if (v === undefined) continue;
    if (b.max !== undefined && v > b.max) add("warn", `bound.${b.key}`, tr("{0} {1}, nejvýš {2}", signalName(b.key), shown(b.key, v), shown(b.key, b.max)));
    if (b.min !== undefined && v < b.min) add("warn", `bound.${b.key}`, tr("{0} {1}, nejméně {2}", signalName(b.key), shown(b.key, v), shown(b.key, b.min)));
  }
  r.circuits.forEach((c, i) => {
    if (c.p !== undefined && c.set && c.p < 0.5 * c.set) add("warn", `pressure.${"ABC"[i]}`, tr("okruh {0} ztratil tlak", "ABC"[i]));
  });
  if (r.fuel?.kg !== undefined && r.fuel.kg <= 0) add("warn", "fuel", tr("palivo došlo"));
  else if (r.fuel?.last !== undefined && r.fuel.last < LOW) add("caution", "fuel.low", tr("málo paliva: na {0} min", String(Math.floor(r.fuel.last / 60))));
  r.engines.forEach((e, i) => {
    const idle = log.info?.engines[i]?.idle;
    if (e.n !== undefined && idle && e.n < 0.5 * idle) add("warn", `engine.${i + 1}`, tr("motor {0} netáhne", String(i + 1)));
  });
  if (flying && log.info?.gear && (r.agl ?? Infinity) < 150 && (r.vs ?? 0) < -1 && (r.gear ?? 1) < 0.99) add("warn", "gear", tr("podvozek není dole"));
  if (flying && r.alpha !== undefined && r.amax !== undefined && (r.alpha > r.amax || r.alpha < (g("amin") ?? -Infinity))) r.doubts.push(tr("odtržení proudu"));
  if ((r.mach ?? 0) > 0.85) r.doubts.push(tr("okolozvuková rychlost"));
  const beta = g("beta");
  if (flying && log.info && beta !== undefined && Math.abs(beta) > log.info.beta) r.doubts.push(tr("velké vybočení"));
}
