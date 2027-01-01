/**
 * Vlna 28, LT28-04 – celý výpočet obvodu: kontrola zapojení, ustálený stav nebo průběh, motory, úbytek ve vedení, jištění, zkrat
 * a závěr. Jediný vstup je `Net`; příkaz `obvod` i okno volají totéž.
 */
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";
import { checkNet, mixed, modeOf, stateAt, type Mode } from "./check";
import { channel, diode, pointOf, VT, type Point } from "./devices";
import { eng, duration } from "./fmt";
import { Logic } from "./logic";
import { biasNet, biasPoint, layout, NoPoint, resistance, solveAc, solveDc, stateOf, type AcMotor, type Layout } from "./mna";
import { induction, torque, type Cx, type Induction } from "./motor";
import { CircuitError, feeds as gives, isAc, isCurved, isLogic, sourceSize, type El, type Kind, type Net } from "./net";
import { MAGNETIC, tripBand, type Band } from "./protect";
import { bode, type Bode } from "./sweep";
import { transient, type Run } from "./transient";
import { adiabaticK, freeAir, T_SHORT } from "./wire";
/** jedna kontrola: `id` = co a u kterého prvku (`wire.W1`), ať se shodné nálezy tří fází sloučí */
export type Check = { id: string; state: "ok" | "bad" | "warn"; text: string };

/** u, i: stejnosměrná hodnota, efektivní hodnota, nebo v čase hodnota na konci; fáze ve stupních jen u střídavého stavu */
export type NodeRow = { name: string; u: number; /** stejnosměrná složka vedle střídavé */ dc?: number; ph?: number; min?: number; max?: number; rms?: number };
export type ElRow = { name: string; k: Kind; u: number; i: number; dc?: number; phi?: number; p: number; q?: number; max?: number; rms?: number; energy?: number };
export type MotorRow = { name: string; kind: "dc" | "async"; rpm: number; torque: number; mech: number; elec: number; eta: number; i: number; stall: boolean; slip?: number; reverse?: boolean; start?: number; unbalance?: number };
export type FuseRow = { name: string; type: string; In: number; i: number; band: Band; trips?: Band };
export type WireRow = { name: string; r: number; u: number; pct?: number; i: number; heat: number; free: number; guard?: string };
export type ShortRow = { node: string; i: number; rows: { fuse: string; i: number; band: Band; limit: number }[] };
/** součástka s křivou charakteristikou; v čase stav na konci, `peak` a `avg` = ztráta největší a průměrná */
export type PartRow = Point & { name: string; k: "D" | "Q" | "N" | "O"; cmp?: boolean; peak?: number; avg?: number };
export type LogicRow = { name: string; fn: string; ins: number[]; outs: number[]; n?: number; flips?: number; u?: number };
export type Result = {
  mode: Mode; f?: number; ground: string;
  nodes: NodeRow[]; els: ElRow[]; motors: MotorRow[]; fuses: FuseRow[]; wires: WireRow[];
  parts: PartRow[]; logic: LogicRow[];
  bode?: Bode;
  /** stavy programu [čas, stav] */
  states?: [number, string][];
  /** nejhorší úbytek ve vedení: uzel, napětí, procenta zdroje */
  drop?: { node: string; u: number; pct: number };
  short?: ShortRow;
  /** dodaný a spotřebovaný výkon [W] (v čase průměr posledního úseku), poměrný rozdíl */
  balance: { source: number; load: number; err: number };
  run?: Run;
  /** fázory pro kreslení průběhu */
  ac?: { re: Float64Array; im: Float64Array; q: Layout; motors: Map<string, AcMotor>; bias?: Float64Array };
  checks: Check[]; notes: string[]; doubts: string[];
};
const volt = (x: ArrayLike<number>, q: Layout, n: string) => (q.at.get(n)! < 0 ? 0 : x[q.at.get(n)!]);
const deg = (re: number, im: number) => (Math.hypot(re, im) < 1e-12 ? 0 : (Math.atan2(im, re) * 180) / Math.PI);
const START = 7;
const TRIP = 0.4;
export const MAX_ELEMENTS = 150;
const conductor = (e: El) => e.k === "W" || e.k === "F" || e.k === "S";

/** cesty vodičem od zdrojů: ke každému uzlu prvky směrem ke zdroji */
function feeders(net: Net, closed: (e: El) => boolean, second: (e: Extract<El, { k: "T" }>) => number): { root: string; u: number; path: Map<string, El[]> }[] {
  const roots = new Map<string, number>();
  for (const e of net.els) {
    const u = e.k === "U" ? sourceSize(e.src) : e.k === "T" ? second(e) : 0;
    if (e.k !== "U" && e.k !== "T") continue;
    for (const n of e.k === "U" ? [e.a, e.b] : [e.c, e.d]) if (n !== net.ground) roots.set(n, Math.max(roots.get(n) ?? 0, u));
  }
  const all = [...roots, [net.ground, Math.max(0, ...roots.values())] as [string, number]];
  return all.map(([root, u]) => {
    const path = new Map<string, El[]>([[root, []]]);
    const q = [root];
    while (q.length) {
      const n = q.shift()!;
      for (const e of net.els) {
        if (!conductor(e) || !closed(e) || (e.a !== n && e.b !== n)) continue;
        const to = e.a === n ? e.b : e.a;
        if (path.has(to) || to === net.ground || roots.has(to)) continue;
        path.set(to, [...path.get(n)!, e]);
        q.push(to);
      }
    }
    return { root, u, path };
  });
}
const times = (b: Band): string => (b.slow === Infinity ? tr("nejdřív za {0}, zaručeně nikdy", duration(b.fast)) : tr("za {0} až {1}", duration(b.fast), duration(b.slow)));

export function solveCircuit(net: Net, o: { ms?: number } = {}): Result {
  if (net.els.length > MAX_ELEMENTS) throw new CircuitError(tr("elektrický obvod"), tr("má {0} prvků, výpočet jich zvládne {1}", net.els.length, MAX_ELEMENTS), tr("rozděl ho na menší části"));
  const { mode, f } = modeOf(net);
  const electronic = net.els.some((e) => isCurved(e) || isLogic(e));
  const around = mode === "ac" && mixed(net);
  const notes = checkNet(net, mode === "dc" && net.sweep ? "ac" : mode);
  if (around || (mode === "dc" && net.sweep)) checkNet(biasNet(net), "dc");
  if (net.sweep) {
    const odd = net.els.find((e) => isLogic(e) || e.k === "A" || e.k === "M");
    if (odd) throw new CircuitError(odd.name, tr("ve frekvenční charakteristice být nemůže"), tr("vynech ho, nebo počítej průběh v čase"));
    if (mode === "time") throw new CircuitError(tr("frekvence"), tr("frekvenční charakteristika se počítá bez času"), tr("vynech čas"));
  }
  if (net.short !== undefined && electronic) throw new CircuitError(tr("zkrat {0}", net.short), tr("zkrat se posuzuje jen v silovém obvodu bez elektroniky"), tr("zadej silovou část zvlášť"));
  const doubts: string[] = [];
  const checks: Check[] = [];
  const q = layout(net);
  const res: Result = { mode, ...(f ? { f } : {}), ground: net.ground, nodes: [], els: [], motors: [], fuses: [], wires: [], parts: [], logic: [], balance: { source: 0, load: 0, err: 0 }, checks, notes, doubts };
  const ind = new Map<string, Induction>();
  for (const e of net.els) {
    if (e.k === "Z" && e.cos < 1 && (!f || net.sweep)) throw new CircuitError(e.name, tr("účiník má smysl jen na střídavém zdroji"), tr("vynech cos, nebo zadej střídavý zdroj"));
    if (e.k !== "A") continue;
    const m = induction(e, f!);
    if (!(m.sn > 0.0005 && m.sn < 0.2)) throw new CircuitError(e.name, tr("štítkové otáčky nesedí ke kmitočtu {0} Hz (synchronní otáčky {1}/min)", n3(f!), Math.round((m.ws * 30) / Math.PI)), tr("zadej jmenovité otáčky ze štítku, o málo nižší než synchronní"));
    if (m.odd === "power") throw new CircuitError(e.name, tr("štítek nesedí: z napětí, proudu a účiníku vychází příkon menší než výkon na hřídeli"), tr("zkontroluj výkon, sdružené napětí, proud a cos φ"));
    if (m.odd === "cos") doubts.push(tr("{0}: zadané přetížitelnosti štítkový účiník neodpovídá", e.name));
    if (e.over === undefined) notes.push(tr("{0}: moment zvratu nezadán, počítám {1}× jmenovitý (přetížitelnost)", e.name, n3(m.over)));
    ind.set(e.name, m);
  }

  // ── řešení
  let amps: (e: El) => number; // efektivní proud prvkem
  let current: (e: El) => Cx;
  if (mode === "time") {
    let r: Run;
    try {
      r = transient(net, f, { ms: o.ms });
    } catch (e) {
      if (!(e instanceof NoPoint) || !net.els.some((x) => x.k === "Q" || x.k === "N" || x.k === "D")) throw e;
      // překlopení s kladnou vazbou je bez kapacit nekonečně rychlé
      r = transient({ ...net, stray: STRAY }, f, { ms: o.ms });
      notes.push(tr("obvod se překlápí skokem; k uzlům polovodičů je přidaná kapacita spojů {0}, aby měl přechod konečnou rychlost", eng(STRAY, "F")));
    }
    res.run = r;
    const T = r.tracks;
    res.nodes = q.nodes.map((n, k) => ({ name: n, u: T[k].end, min: T[k].min, max: T[k].max, rms: T[k].rms }));
    // opakující se průběh: efektivní hodnota poslední periody; jinak proud na konci (rozběhová špička do provozu nepatří)
    const cyclic = net.els.some((e) => (e.k === "U" || e.k === "I") && (e.src.k === "sin" || e.src.k === "rect"));
    amps = (e) => (cyclic ? T[q.cur.get(e.name)!].rms : Math.abs(T[q.cur.get(e.name)!].end));
    current = (e) => [amps(e), 0];
    const x = r.x[r.x.length - 1];
    for (const e of net.els) {
      if (e.k === "A") continue;
      const k = T[q.cur.get(e.name)!];
      if (isLogic(e) || isCurved(e)) {
        const u = isLogic(e) ? (e.outs.length ? volt(x, q, e.a) : 0) : e.k === "O" ? volt(x, q, e.c) : volt(x, q, e.a) - volt(x, q, e.k === "D" ? e.b : e.c);
        const p = isLogic(e) ? e.outs.reduce((s, o, j) => s + volt(x, q, o) * x[q.cur.get(e.name)! + j], 0) : pointOf(e, q, x).p;
        res.els.push({ name: e.name, k: e.k, u, i: k.end, p, max: Math.abs(k.max) > Math.abs(k.min) ? k.max : k.min, rms: k.rms, energy: r.energy.get(e.name) });
        if (isCurved(e)) res.parts.push({ ...pointOf(e, q, x), name: e.name, k: e.k, peak: r.power.get(e.name)!.max, avg: r.power.get(e.name)!.avg, ...(e.k === "O" && e.cmp ? { cmp: true } : {}) });
        else res.logic.push({ name: e.name, fn: e.fn, ...r.logic!.show(e), flips: r.logic!.flips.get(e.name)!, ...(e.fn === "pid" || e.fn === "out" || e.fn === "da" ? { u } : {}) });
        continue;
      }
      const u = volt(x, q, e.a) - volt(x, q, e.b);
      res.els.push({ name: e.name, k: e.k, u, i: k.end, p: e.k === "T" ? 0 : u * k.end, max: Math.abs(k.max) > Math.abs(k.min) ? k.max : k.min, rms: k.rms, energy: r.energy.get(e.name) });
      if (e.k === "M") {
        const w = T[q.speed.get(e.name)!];
        const M = e.km * k.end;
        res.motors.push({ name: e.name, kind: "dc", rpm: (w.end * 30) / Math.PI, torque: M, mech: M * w.end, elec: u * k.end, eta: u * k.end ? (M * w.end) / (u * k.end) : 0, i: k.end, stall: !r.st.dir.get(e.name), start: k.max });
      }
    }
    if (r.logic?.log.length) res.states = r.logic.log;
    const b = r.balance;
    res.balance = { source: b.source, load: b.heat + b.shaft + b.stored, err: b.err };
    if (b.err > 1e-3) doubts.push(tr("bilance energie nesedí o {0} %", n3(b.err * 100)));
    if (r.cut !== undefined) doubts.push(tr("výpočet trval příliš dlouho a skončil v čase {0}; zkrať čas nebo zjednoduš obvod", duration(r.cut)));
    if (r.spark) doubts.push(tr("při rozepnutí {0} v čase {1} nemá proud cívky kudy téct: napětí prudce vyskočí a přeskočí jiskra (bez ní vychází {2}). Přidej k cívce odpor nebo ochranný prvek", r.spark.name, duration(r.spark.t), eng(r.spark.u, "V")));
    notes.push(net.steady && net.els.some(isCurved) ? tr("výpočet začíná ze stejnosměrného pracovního bodu") : net.steady ? tr("výpočet začíná z ustáleného stavu před prvním přepnutím") : tr("výpočet začíná z klidu: kondenzátory vybité, cívky bez proudu, motory stojí (jinak zadej: od ustáleného)"));
  } else if (mode === "dc") {
    let { x, st } = net.sweep ? biasPoint(net, q) : solveDc(net, q);
    if (net.els.some(isLogic)) {
      const run = new Logic(net, q, st);
      for (let k = 0; run.read(x, 0, true); k++) {
        if (k > 100) throw new CircuitError(tr("elektrický obvod"), tr("číslicová část nemá klidový stav, kmitá"), tr("počítej průběh v čase, třeba: čas 20 ms"));
        ({ x, st } = solveDc(net, q, Infinity, st));
      }
      for (const e of net.els.filter(isLogic)) {
        res.logic.push({ name: e.name, fn: e.fn, ...run.show(e), ...(e.fn === "da" ? { u: volt(x, q, e.a) } : {}) });
        for (const n of e.ins) {
          const part = (volt(x, q, n) - e.lo) / (e.hi - e.lo);
          if (part > 0.4 && part < 0.6) checks.push({ id: `level.${e.name}`, state: "warn", text: tr("{0}: vstup {1} má {2}, to není ani 0, ani 1", e.name, n, eng(volt(x, q, n), "V")) });
        }
      }
    }
    res.nodes = q.nodes.map((n, k) => ({ name: n, u: x[k] }));
    amps = (e) => Math.abs(x[q.cur.get(e.name)!]);
    current = (e) => [x[q.cur.get(e.name)!], 0];
    for (const e of net.els) {
      const i = x[q.cur.get(e.name)!];
      if (isLogic(e)) {
        res.els.push({ name: e.name, k: e.k, u: e.outs.length ? volt(x, q, e.a) : 0, i, p: e.outs.reduce((s, o, j) => s + volt(x, q, o) * x[q.cur.get(e.name)! + j], 0) });
        continue;
      }
      if (isCurved(e)) {
        const pt = pointOf(e, q, x);
        res.parts.push({ ...pt, name: e.name, k: e.k, ...(e.k === "O" && e.cmp ? { cmp: true } : {}) });
        res.els.push({ name: e.name, k: e.k, u: pt.u, i, p: pt.p });
        continue;
      }
      const u = volt(x, q, e.a) - volt(x, q, e.b);
      const p = e.k === "U" || e.k === "I" || e.k === "M" || e.k === "C" ? u * i : e.k === "S" && !stateAt(e, Infinity) ? u * i : resistance(e) * i * i;
      res.els.push({ name: e.name, k: e.k, u, i, p });
      if (e.k === "M") {
        const w = x[q.speed.get(e.name)!];
        const M = e.km * i;
        res.motors.push({ name: e.name, kind: "dc", rpm: (w * 30) / Math.PI, torque: M, mech: M * w, elec: u * i, eta: u * i ? (M * w) / (u * i) : 0, i, stall: !st.dir.get(e.name) });
      }
    }
    if (net.sweep) res.bode = bode(net, q, x, f);
    if (net.els.some((e) => e.k === "L" || e.k === "C")) notes.push(tr("ustálený stejnosměrný stav: cívka je jen svým odporem, kondenzátor proud nevede"));
  } else {
    const bias = around ? biasPoint(net, q).x : undefined;
    const a = solveAc(net, q, f!, ind, undefined, bias);
    res.ac = { ...a, q, ...(bias ? { bias } : {}) };
    res.nodes = q.nodes.map((n, k) => ({ name: n, u: Math.hypot(a.re[k], a.im[k]), ph: deg(a.re[k], a.im[k]), ...(bias ? { dc: bias[k] } : {}) }));
    if (bias) notes.push(net.els.some(isCurved) ? tr("střídavé hodnoty platí pro malý signál kolem stejnosměrného pracovního bodu") : tr("stejnosměrná a střídavá složka se počítají zvlášť a sčítají; výkon je jejich součet"));
    current = (e) => (e.k === "A" ? a.motors.get(e.name)!.I[0] : [a.re[q.cur.get(e.name)!], a.im[q.cur.get(e.name)!]]);
    amps = (e) => Math.hypot(...current(e), bias && e.k !== "A" ? bias[q.cur.get(e.name)!] : 0);
    for (const e of net.els) {
      if (isLogic(e)) continue;
      if (isCurved(e)) {
        const pt = pointOf(e, q, bias!);
        const d = (m: string, n: string): Cx => [volt(a.re, q, m) - volt(a.re, q, n), volt(a.im, q, m) - volt(a.im, q, n)];
        const k = q.cur.get(e.name)!;
        const [U, I]: Cx[] = [e.k === "O" ? [volt(a.re, q, e.c), volt(a.im, q, e.c)] : d(e.a, e.k === "D" ? e.b : e.c), [a.re[k], a.im[k]]];
        const ctl = e.k === "D" ? U : e.k === "O" ? d(e.a, e.b) : d(e.b, e.c);
        const P = (v: Cx, i: Cx) => v[0] * i[0] + v[1] * i[1];
        const ib = e.k === "Q" ? q.aux.get(e.name)! : -1;
        res.parts.push({ ...pt, name: e.name, k: e.k, ...(e.k === "O" && e.cmp ? { cmp: true } : {}) });
        res.els.push({ name: e.name, k: e.k, u: Math.hypot(...U), i: Math.hypot(...I), phi: deg(P(U, I), U[1] * I[0] - U[0] * I[1]), dc: pt.i, p: pt.p + P(U, I) + (ib >= 0 ? P(ctl, [a.re[ib], a.im[ib]]) : 0), q: U[1] * I[0] - U[0] * I[1] + (ib >= 0 ? ctl[1] * a.re[ib] - ctl[0] * a.im[ib] : 0) });
        smallEnough(e, pt, Math.SQRT2 * Math.hypot(...ctl), Math.SQRT2 * Math.hypot(...U), f!, doubts);
        continue;
      }
      const [ur, ui] = [volt(a.re, q, e.a) - volt(a.re, q, e.b), volt(a.im, q, e.a) - volt(a.im, q, e.b)];
      const [ir, ii] = current(e);
      const row = { name: e.name, k: e.k, u: Math.hypot(ur, ui), i: Math.hypot(ir, ii), phi: deg(ur * ir + ui * ii, ui * ir - ur * ii) };
      if (e.k === "A") {
        const m = a.motors.get(e.name)!;
        const V = [e.a, e.b, e.c].map((n): Cx => [volt(a.re, q, n), volt(a.im, q, n)]);
        const p = V.reduce((s, v, k) => s + v[0] * m.I[k][0] + v[1] * m.I[k][1], 0);
        const qv = V.reduce((s, v, k) => s + v[1] * m.I[k][0] - v[0] * m.I[k][1], 0);
        const i = Math.max(...m.I.map((c) => Math.hypot(...c)));
        const M = m.stall ? torque(m.m, m.U1, 1) - torque(m.m, m.U2, 1) : torque(m.m, m.U1, m.s) - torque(m.m, m.U2, 2 - m.s);
        const w = m.stall ? 0 : m.m.ws * (1 - m.s);
        res.els.push({ ...row, i, phi: deg(p, qv), p, q: qv });
        res.motors.push({ name: e.name, kind: "async", rpm: ((w * 30) / Math.PI) * (m.reverse ? -1 : 1), torque: M, mech: M * w, elec: p, eta: p > 0 ? (M * w) / p : 0, i, stall: m.stall, slip: m.s, reverse: m.reverse, unbalance: m.U1 ? m.U2 / m.U1 : 0 });
        if (m.rough) doubts.push(tr("{0}: skluz motoru se s úbytkem ve vedení neustálil", e.name));
        continue;
      }
      const lossy = !["U", "I", "C", "T"].includes(e.k) && !(e.k === "S" && !stateAt(e, Infinity));
      const i0 = bias ? bias[q.cur.get(e.name)!] : 0;
      const p0 = !bias || e.k === "T" || e.k === "C" ? 0 : lossy ? resistance(e) * i0 * i0 : (volt(bias, q, e.a) - volt(bias, q, e.b)) * i0;
      res.els.push({ ...row, ...(bias ? { dc: i0 } : {}), p: p0 + (e.k === "T" || e.k === "C" ? 0 : lossy ? resistance(e) * row.i ** 2 : ur * ir + ui * ii), q: e.k === "T" ? 0 : ui * ir - ur * ii });
    }
  }
  if (mode !== "time") {
    const src = res.els.filter((e) => gives(e.k));
    const source = -src.reduce((s, e) => s + e.p, 0);
    const load = res.els.reduce((s, e) => s + (gives(e.k) ? 0 : e.p), 0);
    res.balance = { source, load, err: Math.abs(source - load) / Math.max(1e-12, ...res.els.map((e) => Math.abs(e.p)), ...res.els.map((e) => Math.abs(e.q ?? 0))) };
    if (res.balance.err > 1e-6) doubts.push(tr("bilance výkonu nesedí o {0} %", n3(res.balance.err * 100)));
  }

  // ── motory
  for (const m of res.motors) {
    const e = net.els.find((x) => x.name === m.name)!;
    if (m.stall) checks.push({ id: `motor.${m.name}`, state: "bad", text: m.kind === "dc" ? tr("motor {0} stojí: moment {1} N·m nepřekoná zátěž {2} N·m", m.name, n3(Math.abs(m.torque)), n3(e.k === "M" ? e.load : 0)) : tr("motor {0} zátěž neutáhne a zastaví se", m.name) });
    const In = e.k === "A" ? e.i : e.k === "M" ? e.nameplate?.i : undefined;
    if (In && !m.stall && mode !== "time") checks.push({ id: `motor.${m.name}`, state: Math.abs(m.i) > In * 1.05 ? "bad" : "ok", text: Math.abs(m.i) > In * 1.05 ? tr("motor {0} je přetížený: bere {1}, jmenovitě {2}", m.name, eng(Math.abs(m.i), "A"), eng(In, "A")) : tr("motor {0} bere {1} ze jmenovitých {2}", m.name, eng(Math.abs(m.i), "A"), eng(In, "A")) });
    if ((m.unbalance ?? 0) > 0.02) doubts.push(tr("{0}: napětí fází je nesouměrné o {1} %, motor se víc hřeje a výsledek je odhad", m.name, n3(m.unbalance! * 100)));
    if (m.reverse) notes.push(tr("{0} se točí opačně, než je sled svorek – prohozené fáze", m.name));
  }

  // ── elektronika
  if (electronic || net.program) electronics(net, res, f);
  for (const t of net.info ?? []) notes.push(t);

  // ── vedení a úbytek
  const closed = (e: El) => e.k !== "S" || stateAt(e, mode === "time" ? net.time! : Infinity);
  const feeds = feeders(net, closed, (e) => (mode === "time" ? Math.max(0, ...net.els.map((x) => (x.k === "U" ? sourceSize(x.src) : 0))) : res.els.find((x) => x.name === e.name)!.u) / e.n);
  const across = (root: string, node: string, path: readonly El[]): number => {
    if (mode === "time") return path.reduce((s, e) => s + resistance(e) * amps(e), 0);
    const [a, b] = [root, node].map((n): Cx => (mode === "dc" ? [n === net.ground ? 0 : res.nodes.find((x) => x.name === n)!.u, 0] : [volt(res.ac!.re, q, n), volt(res.ac!.im, q, n)]));
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  let base = 0;
  const withWire = net.els.some((e) => e.k === "W");
  if (withWire) {
    const far = (x: (typeof feeds)[number]) => [...x.path].filter(([, p]) => p.some((e) => e.k === "W")).map(([node, p]) => ({ node, u: across(x.root, node, p), base: x.u })).sort((a, b) => b.u - a.u)[0];
    const back = far(feeds[feeds.length - 1])?.u ?? 0;
    const ahead = feeds.slice(0, -1).flatMap((x) => (x.u ? [far(x)].filter(Boolean) : [])).sort((a, b) => b.u / b.base - a.u / a.base)[0];
    base = ahead?.base ?? feeds[feeds.length - 1].u;
    const u = (ahead?.u ?? 0) + back;
    if (base > 0) {
      const node = ahead?.node ?? far(feeds[feeds.length - 1])?.node ?? "";
      res.drop = { node, u, pct: (100 * u) / base };
      if (net.drop !== undefined) {
        const bad = res.drop.pct > net.drop;
        checks.push({ id: "drop", state: bad ? "bad" : "ok", text: bad ? tr("úbytek ve vedení k uzlu {0} je {1} % ({2}), dovoleno {3} %", node, n3(res.drop.pct), eng(u, "V"), n3(net.drop)) : tr("úbytek ve vedení {0} % ({1}) je do dovolených {2} %", n3(res.drop.pct), eng(u, "V"), n3(net.drop)) });
      }
    }
  }
  const pathTo = (e: El): El[] | undefined => feeds.slice(0, -1).flatMap((x) => [e.a, e.b].map((n) => x.path.get(n)).filter((p): p is El[] => !!p && p.includes(e)))[0];
  const guardOf = (e: El): Extract<El, { k: "F" }> | undefined => {
    const p = pathTo(e);
    if (p) return p.slice(0, p.indexOf(e)).reverse().find((x) => x.k === "F") as Extract<El, { k: "F" }> | undefined;
    // zpátečka: chrání ji pojistka, kterou teče tentýž proud
    return net.els.find((x) => x.k === "F" && amps(x) > 0 && Math.abs(amps(x) / amps(e) - 1) < 1e-6) as Extract<El, { k: "F" }> | undefined;
  };
  for (const e of net.els) {
    if (e.k !== "W") continue;
    const i = amps(e);
    const r = resistance(e);
    const free = freeAir(e.S, e.mat, net.ambient);
    const g = guardOf(e);
    res.wires.push({ name: e.name, r, u: r * i, i, heat: r * i * i, free, ...(g ? { guard: g.name } : {}), ...(base > 0 ? { pct: (100 * r * i) / base } : {}) });
    const Iz = e.Iz ?? free;
    const size = `${e.name} (${n3(e.S)} mm² ${e.mat})`;
    const what = e.Iz === undefined ? tr("i volně ve vzduchu snese jen {0}", eng(free, "A")) : tr("smí jen {0}", eng(Iz, "A"));
    if (i > Iz) checks.push({ id: `wire.${e.name}`, state: "bad", text: tr("vodič {0} je přetížený: teče {1}, {2}", size, eng(i, "A"), what) });
    else if (g && Math.max(g.In, g.type === "gG" ? (g.In * 1.6) / 1.45 : 0) > Iz) checks.push({ id: `wire.${e.name}`, state: "bad", text: tr("{0} vodič {1} neochrání: pustí trvale {2}, vodič {3}", fuseName(g), size, eng(g.In, "A"), what) });
    else if (e.Iz === undefined) checks.push({ id: `wire.${e.name}`, state: "warn", text: tr("vodič {0}: způsob uložení nezadán, proti přetížení je posouzen jen volně ve vzduchu ({1}); doplň Iz z tabulky uložení", size, eng(free, "A")) });
    else checks.push({ id: `wire.${e.name}`, state: "ok", text: tr("vodič {0}: teče {1}, smí {2}", size, eng(i, "A"), eng(Iz, "A")) });
    if (!g && net.els.some((x) => x.k === "F")) checks.push({ id: `guard.${e.name}`, state: "warn", text: tr("vodič {0} nemá před sebou jistič ani pojistku", size) });
    if (f && e.S > 50) doubts.push(tr("{0}: nad 50 mm² má u střídavého proudu vliv i reaktance a vytlačení proudu, ty výpočet nezahrnuje", e.name));
    if (f && f > 1000) doubts.push(tr("{0}: nad 1 kHz roste odpor vodiče vytlačením proudu k povrchu, výpočet ho nezahrnuje", e.name));
  }

  // ── jištění za provozu
  const dcOnly = mode === "dc" || (mode === "time" && !net.els.some(isAc));
  for (const e of net.els) {
    if (e.k !== "F") continue;
    const i = amps(e);
    const band = tripBand(e.type, e.In, i, dcOnly);
    const trips = res.run?.trips.get(e.name);
    res.fuses.push({ name: e.name, type: e.type, In: e.In, i, band, ...(trips ? { trips } : {}) });
    const id = `fuse.${e.name}`;
    if (trips && trips.slow < Infinity) checks.push({ id, state: "bad", text: tr("{0} během výpočtu vypne, nejpozději v čase {1}; průběhy po vypnutí neplatí", fuseName(e), duration(trips.slow)) });
    else if (trips && trips.fast < Infinity) checks.push({ id, state: "warn", text: tr("{0} může během výpočtu vypnout už v čase {1}", fuseName(e), duration(trips.fast)) });
    else if (band.fast < Infinity) checks.push({ id, state: "bad", text: tr("{0} při provozu vypne: teče {1}, vypne {2}", fuseName(e), eng(i, "A"), times(band)) });
    else if (i > e.In) checks.push({ id, state: "warn", text: tr("{0} jede nad jmenovitým proudem: teče {1}", fuseName(e), eng(i, "A")) });
    else checks.push({ id, state: "ok", text: tr("{0} při provozu drží: teče {1}", fuseName(e), eng(i, "A")) });
    if (e.type === "gG" ? e.In < 16 || e.In > 100 : e.In > 125) doubts.push(tr("{0}: mimo rozsah {1} A je pásmo vypnutí jen odhad", e.name, e.type === "gG" ? "16–100" : "1–125"));
  }
  if (res.fuses.length) notes.push(tr("jištění: jistič drží do 1,13× In, vypne od 1,45× In do hodiny, zkratová spoušť B 3–5×, C 5–10×, D 10–20× In; pojistka gG 1,25× a 1,6× In, její čas je zjednodušené pásmo (přesný má křivka výrobce)"));
  if (res.fuses.some((x) => x.type !== "gG") && dcOnly) notes.push(tr("u stejnosměrného proudu zabírá zkratová spoušť až při {0}násobku střídavé meze; ověř, že jistič je na stejnosměrné napětí určený", n3(Math.SQRT2)));

  // ── rozběh asynchronních motorů proti jištění
  const asyncs = net.els.filter((e) => e.k === "A") as Extract<El, { k: "A" }>[];
  if (asyncs.length) {
    const a = solveAc(net, q, f!, ind, (e) => e.start ?? START);
    for (const m of res.motors) if (m.kind === "async") m.start = Math.max(...a.motors.get(m.name)!.I.map((c) => Math.hypot(...c)));
    if (asyncs.some((e) => e.start === undefined)) notes.push(tr("záběrný proud nezadán, počítám {0}× jmenovitý (obvykle 5 až 8×; zadej třeba: rozběh 6,5)", START));
    for (const e of net.els) {
      if (e.k !== "F") continue;
      const i = Math.hypot(a.re[q.cur.get(e.name)!], a.im[q.cur.get(e.name)!]);
      if (i < amps(e) * 1.5) continue;
      const b = tripBand(e.type, e.In, i);
      const now = e.type !== "gG" && i >= MAGNETIC[e.type][0] * e.In;
      const sure = b.slow <= 0.1;
      if (sure || now) checks.push({ id: `start.${e.name}`, state: sure ? "bad" : "warn", text: sure ? tr("{0} při rozběhu motoru vypne: záběr {1}", fuseName(e), eng(i, "A")) : tr("{0} může při rozběhu motoru vypnout: záběr {1}", fuseName(e), eng(i, "A")) });
      else checks.push({ id: `start.${e.name}`, state: b.fast < 2 ? "warn" : "ok", text: tr("{0} vydrží rozběh se záběrem {1} aspoň {2}", fuseName(e), eng(i, "A"), duration(b.fast)) + (b.fast < 2 ? ` – ${tr("ověř, že rozběh je kratší")}` : "") });
    }
  }

  // ── zkrat
  if (net.short !== undefined) {
    const at = net.short;
    if (!q.at.has(at) || at === net.ground) throw new CircuitError(tr("zkrat {0}", at), tr("takový uzel v obvodu není, nebo je to nula"), tr("zadej uzel na konci vedení, třeba: zkrat {0}", q.nodes[q.nodes.length - 1]));
    const sub: Net = { ...net, time: undefined, els: [...net.els.map((e): El => (e.k === "M" ? { k: "R", name: e.name, a: e.a, b: e.b, r: 1e9 } : e)), { k: "R", name: "zkrat*", a: at, b: net.ground, r: 1e-6 }] };
    const m2 = mode === "time" ? (net.els.some(isAc) ? "ac" : "dc") : mode;
    const q2 = layout(sub);
    const flow = new Map<string, number>();
    if (m2 === "ac") {
      const a = solveAc({ ...sub, els: sub.els.map((e): El => ((e.k === "U" || e.k === "I") && !isAc(e) ? { ...e, src: { k: "dc", v: 0 } } : e)) }, q2, f!, ind);
      for (const [k, i] of q2.cur) flow.set(k, Math.hypot(a.re[i], a.im[i]));
    } else {
      const { x } = solveDc({ ...sub, els: sub.els.map((e): El => (e.k === "L" && !e.r ? { ...e, r: 1e-6 } : e)) }, q2);
      for (const [k, i] of q2.cur) flow.set(k, Math.abs(x[i]));
    }
    const I = flow.get("zkrat*")!;
    const limit = net.trip ?? TRIP;
    const path = feeds.slice(0, -1).map((x) => x.path.get(at)).find((p) => !!p) ?? [];
    const guards = path.filter((e): e is Extract<El, { k: "F" }> => e.k === "F");
    const s: ShortRow = { node: at, i: I, rows: [] };
    res.short = s;
    if (!guards.length) checks.push({ id: "short", state: "bad", text: tr("zkrat v uzlu {0} ({1}) nemá co vypnout: v cestě od zdroje není jistič ani pojistka", at, eng(I, "A")) });
    let clear = Infinity;
    for (const g of guards) {
      const i = flow.get(g.name)!;
      const band = tripBand(g.type, g.In, i, m2 === "dc");
      clear = Math.min(clear, band.slow);
      s.rows.push({ fuse: g.name, i, band, limit });
    }
    const quick = s.rows.reduce<ShortRow["rows"][number] | undefined>((a, b) => (!a || b.band.slow < a.band.slow ? b : a), undefined);
    if (quick) {
      const g = guards.find((x) => x.name === quick.fuse)!;
      const good = quick.band.slow <= limit;
      checks.push({ id: "short", state: good ? "ok" : "bad", text: good ? tr("zkrat v uzlu {0} ({1}) vypne {2} do {3}", at, eng(quick.i, "A"), fuseName(g), duration(quick.band.slow)) : tr("zkrat v uzlu {0} ({1}) vypne {2} {3}, dovoleno {4}", at, eng(quick.i, "A"), fuseName(g), quick.band.slow === Infinity && quick.band.fast === Infinity ? tr("nikdy") : times(quick.band), duration(limit)) });
      for (const e of path) {
        if (e.k !== "W" || clear === Infinity) continue;
        const k = adiabaticK(e.mat, e.T);
        const i = flow.get(e.name)!;
        const need = (i * Math.sqrt(clear)) / k;
        if (clear > 5) continue;
        checks.push({ id: `short.${e.name}`, state: need > e.S ? "bad" : "ok", text: need > e.S ? tr("vodič {0} se zkratem spálí: {1} mm² nestačí, pro {2} °C je třeba {3} mm²", e.name, n3(e.S), T_SHORT, n3(need)) : tr("vodič {0} zkrat vydrží (stačilo by {1} mm²)", e.name, n3(need)) });
      }
    }
    if (net.els.some((e) => e.k === "U" && !e.r && !(f && e.l))) doubts.push(tr("zdroj nemá zadaný vnitřní odpor, zkratový proud vychází větší než ve skutečnosti a vypnutí rychlejší; zadej ho (Ri 0,2)"));
    notes.push(tr("zkrat: vodič se zkratem ohřeje nejvýš na {0} °C bez odvodu tepla, vypnutí do {1}{2}", T_SHORT, duration(limit), net.trip === undefined ? ` ${tr("(nezadáno; změníš: vypnutí 5 s)")}` : ""));
  }

  // ── předpoklady a rozsah
  if (net.els.some((e) => e.k === "W")) notes.push(tr("vodiče: měrný odpor Cu {0} a Al {1} Ω·mm²/m při 20 °C, přepočtený na zadanou teplotu (bez zadání 70 °C); volně ve vzduchu {2} °C smí jádro 70 °C", n3(1 / 58), n3(0.02826), n3(net.ambient)));
  if (net.els.some((e) => e.k === "T")) notes.push(tr("transformátor je ideální: beze ztrát, rozptylu a magnetizačního proudu"));
  if (mode === "time" && net.els.some((e) => e.k === "T") && net.els.some((e) => (e.k === "U" || e.k === "I") && !isAc(e))) doubts.push(tr("transformátor ve výpočtu přenáší i stejnosměrnou složku, skutečný se přesytí"));
  if (mode === "time" && net.els.some((e) => e.k === "Z" && e.cos < 1)) notes.push(tr("spotřebič s účiníkem se bere jako odpor a cívka v sérii"));
  if (f && net.els.some((e) => isAc(e) && e.src.f > 1e5)) doubts.push(tr("nad 100 kHz rozhodují parazitní vlastnosti součástek a spojů, ty výpočet nezahrnuje"));
  if (res.motors.some((m) => m.kind === "async")) notes.push(tr("asynchronní motor: náhradní obvod ze štítku; spolehlivý kolem jmenovitého bodu, moment při rozběhu z něj nečti"));
  for (const e of net.els) if (e.k === "A" && res.motors.some((m) => m.name === e.name && !m.stall && m.slip! > 1.5 * ind.get(e.name)!.sn)) doubts.push(tr("{0} běží daleko od jmenovitého bodu, moment a proud jsou odhad", e.name));
  res.checks = samePhases(checks);
  return res;
}
const STRAY = 1e-11;
/** je střídavý signál dost malý, aby přímková náhrada platila? Velký signál se odmítne, hraniční je výhrada */
function smallEnough(e: Extract<El, { k: "D" | "Q" | "N" | "O" }>, pt: Point, ctl: number, out: number, f: number, doubts: string[]): void {
  const big = (what: string): never => {
    throw new CircuitError(e.name, what, tr("zmenši střídavý zdroj, nebo počítej průběh v čase: čas {0}", duration(5 / f)));
  };
  if (e.k === "O") {
    if (pt.region !== "active" || Math.abs(pt.u) + out > Math.max(Math.abs(e.hi), Math.abs(e.lo)) || pt.u + out > e.hi || pt.u - out < e.lo) big(tr("výstup zesilovače by narazil na mez {0} až {1}, malosignálový výpočet neplatí", eng(e.lo, "V"), eng(e.hi, "V")));
    if (2 * Math.PI * f * out > e.sr) big(tr("rychlost přeběhu nestačí: výstup potřebuje {0}, má {1}", `${n3((2 * Math.PI * f * out) / 1e6)} V/µs`, `${n3(e.sr / 1e6)} V/µs`));
    return;
  }
  let odd: number;
  if (e.k === "N") odd = pt.region === "off" ? 0 : ctl / (2 * Math.max(1e-9, e.pol * pt.uc - e.vth));
  else if (e.k === "Q") odd = pt.region === "off" ? (Math.abs(pt.uc) + ctl > 0.45 ? 9 : 0) : (Math.exp(ctl / VT) - 1) / (ctl / VT || 1e-9) - 1;
  else {
    const [i0, g] = diode(e, pt.uc - e.rs * pt.i);
    const r = g * e.rs;
    const v = ctl / (1 + r);
    odd = Math.max(...[v, -v].map((d) => Math.abs(diode(e, pt.uc - e.rs * pt.i + d)[0] - i0 - g * d))) / Math.max(g * v, 1e-7);
  }
  if (odd > 1.5) big(tr("střídavý signál {0} (špička) je na malosignálový výpočet velký", eng(ctl, "V")));
  if (odd > 0.25) doubts.push(tr("{0}: střídavý signál {1} (špička) už není malý, zkreslí se; přesně ho spočítá průběh v čase", e.name, eng(ctl, "V")));
}
/** meze součástek, rozsah platnosti modelů a předpoklady */
function electronics(net: Net, res: Result, f: number | undefined): void {
  const { checks, notes, doubts } = res;
  const time = res.mode === "time";
  const [thin, thick]: string[][] = [[], []];
  for (const e of net.els) {
    const row = res.els.find((x) => x.name === e.name)!;
    if (isLogic(e)) {
      const i = Math.abs(time ? row.max! : row.i);
      if (e.fn !== "out" && e.fn !== "pid" && e.fn !== "da" && i > 0.025) checks.push({ id: `load.${e.name}`, state: "warn", text: tr("{0}: výstup dává {1}, číslicový výstup obvykle snese nejvýš 25 mA", e.name, eng(i, "A")) });
      continue;
    }
    if (!isCurved(e)) continue;
    const pt = res.parts.find((x) => x.name === e.name)!;
    if (e.k === "O") {
      if (!time && !e.cmp && pt.region !== "active") checks.push({ id: `part.${e.name}`, state: "warn", text: tr("{0} je na mezi výstupu ({1}), nezesiluje", e.name, eng(pt.u, "V")) });
      continue;
    }
    const i = time ? Math.abs(row.max!) : res.mode === "ac" ? Math.abs(pt.i) + Math.SQRT2 * row.i : Math.abs(pt.i);
    const p = time ? pt.avg! : row.p;
    if (e.imax) checks.push({ id: `imax.${e.name}`, state: i > e.imax ? "bad" : "ok", text: i > e.imax ? tr("{0} je přetížený proudem: {1}, smí {2}", e.name, eng(i, "A"), eng(e.imax, "A")) : tr("{0}: proud {1}, smí {2}", e.name, eng(i, "A"), eng(e.imax, "A")) });
    if (e.pmax) checks.push({ id: `pmax.${e.name}`, state: p > e.pmax ? "bad" : "ok", text: p > e.pmax ? tr("{0} se přehřívá: ztráta {1}, smí {2}", e.name, eng(p, "W"), eng(e.pmax, "W")) : tr("{0}: ztráta {1}, smí {2}", e.name, eng(p, "W"), eng(e.pmax, "W")) });
    if (e.k === "D" && !e.rs && !e.bv && i > 1) thin.push(e.name);
    if (e.k === "Q" && i > 1) thick.push(e.name);
    if (e.k === "N" && pt.region !== "off") {
      const o = e.pol * pt.uc - e.vth;
      if (o < 0.1 && channel(e, o + e.vth, 1)[0] > 0) doubts.push(tr("{0}: napětí Ugs je jen {1} nad prahem, kvadratický model tam neplatí", e.name, eng(o, "V")));
    }
  }
  if (thin.length) doubts.push(tr("{0}: nad 1 A rozhoduje odpor přívodů a čipu, zadej ho (Rs)", thin.join(", ")));
  if (thick.length) doubts.push(tr("{0}: nad 1 A rozhoduje odpor přívodů a čipu a pokles zesílení, model je nezahrnuje", thick.join(", ")));
  if (net.els.some((e) => e.k === "D" || e.k === "Q" || e.k === "N")) notes.push(tr("polovodiče při 27 °C a bez vlastního ohřevu; kapacity jen zadané; průraz jen u Zenerovy diody"));
  if (net.els.some((e) => e.k === "O")) notes.push(tr("zesilovače: zisk, mez výstupu, jeden pól a rychlost přeběhu; vstupy bez proudu a posunutí; napájení se nekreslí (nezadáno: zisk 100 000, mez ±12 V, 1 MHz, 0,5 V/µs)"));
  if (net.els.some(isLogic)) notes.push(tr("číslicové vstupy: 1 nad 60 %, 0 pod 40 % rozsahu; převodníky, regulátor a program pracují jen při vzorku"));
  if (f && f > 1e6 && net.els.some(isCurved)) doubts.push(tr("nad 1 MHz rozhodují kapacity součástek, zadej je (C, Cbe, Cbc, Cgs, Cgd) a ber výsledek jako odhad"));
}
/** tři fáze téhož prvku (F1.1, F1.2, F1.3) jednou: stejný výsledek pod společným jménem, jinak jen nejhorší fáze */
function samePhases(all: readonly Check[]): Check[] {
  const key = (c: Check) => c.id.replace(/\.[123]$/, "");
  const rank = { bad: 3, warn: 2, open: 1, ok: 0 } as Record<string, number>;
  const out: Check[] = [];
  for (const c of all) {
    const g = all.filter((x) => key(x) === key(c));
    if (g[0] !== c) continue;
    const strip = (x: Check) => x.text.replace(/\b([A-Z][\w]*)\.[123]\b/g, "$1");
    if (g.length > 1 && g.every((x) => x.state === c.state && strip(x) === strip(c))) out.push({ ...c, id: key(c), text: strip(c) });
    else if (g.length > 1) out.push([...g].sort((a, b) => rank[b.state] - rank[a.state])[0]);
    else out.push(c);
  }
  return out;
}
export const fuseName = (e: { name: string; type: string; In: number }): string => (e.type === "gG" ? tr("pojistka {0} gG {1} A", e.name, n3(e.In)) : tr("jistič {0} {1}", e.name, `${e.type}${n3(e.In)}`));
