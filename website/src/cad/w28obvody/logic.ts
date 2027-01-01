/**
 * Vlna 28, LT28-05 – číslicové bloky a řídicí program. Vstup je 1 nad 60 % a 0 pod 40 % rozsahu (mezi tím drží), výstup je zdroj
 * s odporem a zpožděním. Převodníky, regulátor a program pracují jen v okamžicích vzorkování, mezi nimi výstup drží.
 */
import { tr } from "../i18n";
import type { Layout, State } from "./mna";
import { CircuitError, isLogic, type El, type Fn, type Net, type Test } from "./net";

export type Block = Extract<El, { k: "X" }>;
export const SAMPLED: readonly Fn[] = ["ad", "pid", "out"];
const GATES: Partial<Record<Fn, (x: boolean[]) => boolean>> = {
  and: (x) => x.every(Boolean), or: (x) => x.some(Boolean), nand: (x) => !x.every(Boolean), nor: (x) => !x.some(Boolean),
  xor: (x) => x.filter(Boolean).length % 2 === 1, xnor: (x) => x.filter(Boolean).length % 2 === 0, not: (x) => !x[0], buf: (x) => x[0],
};
export const threshold = (e: Block, high: boolean) => e.lo + (e.hi - e.lo) * (high ? 0.4 : 0.6);
type Mem = { in: boolean[]; q: boolean; n: number; i: number; old?: number; code?: number; timer?: number };
const MAX_EVENTS = 300_000;

/** hodnota regulátoru v jednom vzorku (polohový tvar, integrace obdélníkem, integrál se na mezi zastaví, D z měřené veličiny) */
export function pidStep(e: { pid?: Block["pid"]; lo: number; hi: number; ts?: number }, m: { i: number; old?: number }, sp: number, y: number): number {
  const c = e.pid!;
  const Ts = e.ts!;
  const err = sp - y;
  const di = c.ti ? (c.kp * Ts * err) / c.ti : 0;
  const d = m.old === undefined ? 0 : (-c.kp * c.td * (y - m.old)) / Ts;
  m.old = y;
  const raw = c.kp * err + m.i + di + d;
  const u = Math.min(e.hi, Math.max(e.lo, raw));
  if (raw === u || (raw > e.hi && di < 0) || (raw < e.lo && di > 0)) m.i += di;
  return u;
}

export class Logic {
  private readonly mem = new Map<string, Mem>();
  private readonly blocks: Block[];
  private queue: { t: number; seq: number; run: () => boolean; who?: string }[] = [];
  private seq = 0;
  private events = 0;
  /** pořadí posledního vzorku, aby se týž okamžik nevzorkoval dvakrát */
  private readonly taken = new Map<string, number>();
  /** stav programu a čas vstupu do něj */
  state: string | undefined;
  private since = 0;
  /** přechody stavů programu [čas, stav] */
  readonly log: [number, string][] = [];
  /** počet změn výstupů bloku */
  readonly flips = new Map<string, number>();
  constructor(
    private readonly net: Net,
    private readonly q: Layout,
    private readonly st: State,
  ) {
    this.blocks = net.els.filter(isLogic);
    for (const e of this.blocks) this.mem.set(e.name, { in: e.ins.map(() => false), q: false, n: 0, i: 0 }), this.flips.set(e.name, 0);
    this.state = net.program?.states[0]?.name;
  }
  get any(): boolean {
    return this.blocks.length > 0;
  }
  private volt(x: Float64Array, n: string): number {
    const i = this.q.at.get(n)!;
    return i < 0 ? 0 : x[i];
  }
  /** okamžiky vzorkování do času T */
  samples(T: number): number[] {
    const out = new Set<number>();
    const add = (ts: number, who: string) => {
      if (T / ts > 50_000) throw new CircuitError(who, tr("na zadaný čas připadá přes 50 000 vzorků"), tr("zkrať čas výpočtu"));
      for (let k = 0; k * ts <= T; k++) out.add(k * ts);
    };
    for (const e of this.blocks) if (e.ts) add(e.ts, e.name);
    if (this.net.program) add(this.net.program.ts, tr("program"));
    return [...out];
  }
  /** další naplánovaná změna */
  nextAt(): number {
    return this.queue.length ? Math.min(...this.queue.map((e) => e.t)) : Infinity;
  }
  private plan(t: number, run: () => boolean, who?: string): void {
    this.queue.push({ t, seq: this.seq++, run, who });
  }
  private set(e: Block, v: number[]): boolean {
    const old = this.st.lev.get(e.name)!;
    if (v.every((x, k) => x === old[k])) return false;
    this.st.lev.set(e.name, v);
    this.flips.set(e.name, this.flips.get(e.name)! + 1);
    if (++this.events > MAX_EVENTS) throw new CircuitError(e.name, tr("číslicová část se překlápí příliš často"), tr("zkrať čas výpočtu, nebo zadej delší zpoždění bloků"));
    return true;
  }
  /** výstupy bloku podle jeho paměti */
  private levels(e: Block, m: Mem): number[] {
    const b = (x: boolean) => (x ? e.hi : e.lo);
    const gate = GATES[e.fn];
    if (gate) return e.outs.map(() => b(gate(m.in)));
    switch (e.fn) {
      case "count": case "ad": return e.outs.map((_, k) => b(Math.floor((e.fn === "ad" ? (m.code ?? 0) : m.n) / 2 ** k) % 2 === 1));
      case "da": return [e.lo + ((e.hi - e.lo) * m.in.reduce((s, x, k) => s + (x ? 2 ** k : 0), 0)) / 2 ** m.in.length];
      case "ton": case "tof": case "tp": return [b(m.q)];
      case "pid": case "out": return this.st.lev.get(e.name)!;
      default: return e.outs.map((_, k) => b(k ? !m.q : m.q));
    }
  }
  /** reakce na změnu vstupu k; true = paměť bloku se změnila */
  private react(e: Block, m: Mem, k: number, t: number): void {
    const rise = m.in[k];
    switch (e.fn) {
      case "dko": if (k === 1 && rise) m.q = m.in[0]; break;
      case "tko": if (k === 1 && rise && m.in[0]) m.q = !m.q; break;
      case "jkko": if (k === 2 && rise) m.q = m.in[0] ? (m.in[1] ? !m.q : true) : m.in[1] ? false : m.q; break;
      case "rsko": if (m.in[1]) m.q = false; else if (m.in[0]) m.q = true; break;
      case "count":
        if (m.in[1]) m.n = 0;
        else if (k === 0 && rise) m.n = (m.n + 1) % (e.mod ?? 2 ** e.outs.length);
        break;
      case "ton": case "tof": case "tp": {
        const T = e.time!;
        const mark = ++this.seq;
        const later = (v: boolean) => this.plan(t + T, () => m.timer === mark && ((m.q = v), this.set(e, this.levels(e, m))), e.name);
        if (e.fn === "tp") {
          if (rise && !m.q) (m.q = true), (m.timer = mark), later(false);
        } else if (rise === (e.fn === "ton")) (m.timer = mark), later(rise);
        else (m.timer = undefined), (m.q = e.fn === "tof");
        break;
      }
      default:
    }
  }
  /** přečte vstupy a naplánuje změny výstupů; `now` = bez zpoždění (hledání klidového stavu) */
  read(x: Float64Array, t: number, now = false): boolean {
    let any = false;
    for (const e of this.blocks) {
      if (e.fn === "ad" || e.fn === "pid" || e.fn === "out") continue;
      const m = this.mem.get(e.name)!;
      const changed: number[] = [];
      e.ins.forEach((n, k) => {
        const v = this.volt(x, n);
        const bit = m.in[k] ? v > threshold(e, true) : v >= threshold(e, false);
        if (bit !== m.in[k]) (m.in[k] = bit), changed.push(k);
      });
      // klidový stav na začátku není hrana
      if (!now) for (const k of changed) this.react(e, m, k, t);
      else if (changed.length && e.fn === "rsko") this.react(e, m, changed[0], t);
      const want = this.levels(e, m);
      if (now) any = this.set(e, want) || any;
      else if (changed.length) this.plan(t + e.tp, () => this.set(e, want), e.name);
    }
    return any;
  }
  /** o kolik za prahem je nejdál vstup, který se má překlopit: [před krokem, po kroku] */
  cross(x: Float64Array, y: Float64Array): number {
    let part = 1;
    for (const e of this.blocks) {
      if (e.fn === "ad" || e.fn === "pid") continue;
      const m = this.mem.get(e.name)!;
      e.ins.forEach((n, k) => {
        const th = threshold(e, m.in[k]);
        const s = m.in[k] ? -1 : 1;
        const [g0, g1] = [s * (this.volt(x, n) - th), s * (this.volt(y, n) - th)];
        if (g1 > 0 && g0 < 0) part = Math.min(part, -g0 / (g1 - g0));
      });
    }
    return part;
  }
  private test(w: Test[][], x: Float64Array, t: number): boolean {
    const val = (of: string) => (of === "t" ? t - this.since : this.mem.get(of)?.code ?? this.volt(x, of));
    return w.some((all) => all.every((c) => {
      const v = val(c.of);
      const e = 1e-9 * Math.max(1, Math.abs(c.v)) * (c.of === "t" ? 1e-3 : 1);
      return c.op === "<" ? v < c.v - e : c.op === ">" ? v > c.v + e : c.op === "<=" ? v <= c.v + e : c.op === ">=" ? v >= c.v - e : Math.abs(v - c.v) <= Math.max(e, 1e-6);
    }));
  }
  private enter(t: number): boolean {
    const s = this.net.program!.states.find((z) => z.name === this.state)!;
    this.since = t;
    this.log.push([t, s.name]);
    let any = false;
    for (const [name, v] of s.set) {
      const e = this.blocks.find((z) => z.name === name)!;
      const lsb = e.bits ? (e.hi - e.lo) / 2 ** e.bits : 0;
      const u = Math.min(e.hi, Math.max(e.lo, v));
      any = this.set(e, [lsb ? e.lo + Math.min(2 ** e.bits! - 1, Math.round((u - e.lo) / lsb)) * lsb : u]) || any;
    }
    return any;
  }
  /** provede vzorky a naplánované změny v čase t; true = změnil se některý výstup */
  fire(x: Float64Array, t: number): boolean {
    let any = false;
    const near = (who: string, ts: number): boolean => {
      const k = Math.round(t / ts);
      if (Math.abs(t / ts - k) > 1e-7 || this.taken.get(who) === k) return false;
      this.taken.set(who, k);
      return true;
    };
    for (const e of this.blocks) {
      if (!e.ts || !near(e.name, e.ts)) continue;
      const m = this.mem.get(e.name)!;
      if (e.fn === "ad") {
        const N = 2 ** e.bits!;
        m.code = Math.min(N - 1, Math.max(0, Math.floor(((this.volt(x, e.ins[0]) - e.lo) / (e.hi - e.lo)) * N + 1e-9)));
        any = this.set(e, this.levels(e, m)) || any;
      } else if (e.fn === "pid") any = this.set(e, [pidStep(e, m, typeof e.pid!.sp === "number" ? e.pid!.sp : this.volt(x, e.pid!.sp), this.volt(x, e.ins[0]))]) || any;
    }
    const p = this.net.program;
    if (p && near("", p.ts)) {
      if (!this.log.length) any = this.enter(t) || any;
      const go = p.moves.find((m) => m.from === this.state && this.test(m.when, x, t));
      if (go) (this.state = go.to), (any = this.enter(t) || any);
    }
    for (;;) {
      const due = this.queue.filter((e) => e.t <= t * (1 + 1e-12)).sort((a, b) => a.t - b.t || a.seq - b.seq);
      if (!due.length) return any;
      this.queue = this.queue.filter((e) => !due.includes(e));
      for (const e of due) any = e.run() || any;
    }
  }
  /** hodnoty bloku na konci: vstupy a výstupy jako 0/1, číslo převodníku a čítače */
  show(e: Block): { ins: number[]; outs: number[]; n?: number } {
    const m = this.mem.get(e.name)!;
    const mid = (e.hi + e.lo) / 2;
    return { ins: m.in.map(Number), outs: this.st.lev.get(e.name)!.map((v) => Number(v > mid)), ...(e.fn === "ad" ? { n: m.code ?? 0 } : e.fn === "count" ? { n: m.n } : {}) };
  }
}
