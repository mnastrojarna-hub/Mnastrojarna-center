/**
 * Vlna 28, LT28-02 – příkaz `hydraulika …` v čase (EN `hydraulics`, DE `hydraulik`). Ustálený válec SI28-02 se stejným začátkem zůstává
 * beze změny: v čase se počítá, až když zadání obsahuje slovo, které ustálený výpočet nezná (čerpadlo, rozvaděč, hmotnost, čas …).
 *
 *   hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar hmotnost 500 hadice 12 délka 3 dovoleno 2 s
 *   hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar z 100 na 300 zesílení 15 hmotnost 500
 *   hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5 potřeba 2 l
 *   hydraulika ráz trubka 12 délka 10 stěna 1,5 průtok 40 l/min tlak 100 bar zavření 5 ms dovoleno 200 bar
 *   hydraulika kroky A+ B+ B- A- tlak 160 bar čerpadlo 40 l/min válec A 63/36 zdvih 400 válec B 40/22 zdvih 200
 */
import { tr } from "../i18n";
import { pair, stepWords, tidy } from "../w28pneu/parse";
import type { Ram } from "../w28pneu/ram";
import { area } from "../w28pneu/ram";
import type { Center } from "../w28pneu/spool";
import type { Step } from "../w28pneu/steps";
import { fluidOf } from "../w28potrubi/fluid";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import type { AccIn } from "./accu";
import type { Guess, RamJob } from "./cylinder";
import { AIR0, hole, K_OIL, kOf, type Oil, type Tube } from "./oil";
import type { ServoJob } from "./servo";
import { plainValve, type HydRam, type Power } from "./sim";
import type { HydSteps } from "./steps";
import type { SurgeIn } from "./surge";

/** olej tak, jak ho uživatel zadal (pro zpětný zápis řádku) */
export type OilSpec = { vg: number; t: number; K: number; air: number };
export const OIL0: OilSpec = { vg: 46, t: 40, K: K_OIL, air: AIR0 };
export function oilOf(s: OilSpec): Oil {
  const f = fluidOf({ kind: "oil", vg: s.vg, t: s.t });
  return { K: s.K, air: s.air, rho: f.rho, mu: f.mu };
}
export type HydroCmd =
  | { k: "cylinder"; job: RamJob; oil: OilSpec; chart: boolean }
  | { k: "servo"; job: ServoJob; oil: OilSpec; chart: boolean }
  | { k: "acc"; in: AccIn; oil: OilSpec; chart: boolean }
  | { k: "surge"; in: SurgeIn; oil: OilSpec; chart: boolean }
  | { k: "steps"; job: HydSteps; oil: OilSpec; chart: boolean };

type Key =
  | "cylinder" | "servo" | "acc" | "surge" | "steps" | "stroke" | "pressure" | "pump" | "comp" | "etaV" | "etaM" | "eta" | "valve" | "shift" | "closed" | "vented" | "mass" | "angle" | "vertical"
  | "force" | "pull" | "friction" | "start" | "hose" | "tube" | "wall" | "length" | "throttle" | "supply" | "cushion" | "orifice" | "cd" | "pre" | "adiabatic" | "isothermal" | "back" | "leak"
  | "single" | "spring" | "oil" | "air" | "modulus" | "temp" | "dead" | "out" | "in" | "stop" | "allow" | "impact" | "pmax" | "rate" | "chart" | "freq" | "zeta" | "from" | "to" | "gain" | "band"
  | "flow" | "need" | "close" | "wait" | "time" | "volume" | "piston" | "rod" | "skip" | "speed";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("cylinder", "válec", "cylinder", "zylinder");
add("servo", "servo", "servoválec", "servoantrieb");
add("acc", "akumulátor", "accumulator", "speicher", "druckspeicher");
add("surge", "ráz", "rázy", "surge", "hammer", "druckstoß");
add("steps", "kroky", "sled", "steps", "sequence", "schritte", "ablauf");
add("stroke", "zdvih", "stroke", "hub");
add("pressure", "tlak", "pressure", "druck");
add("pump", "čerpadlo", "pump", "pumpe");
add("flow", "průtok", "flow", "durchfluss", "volumenstrom");
add("comp", "regulace", "regulované", "compensated", "druckgeregelt");
add("etaV", "objemová", "volumetric", "volumetrisch");
add("etaM", "mechanická", "mechanical", "mechanisch");
add("eta", "účinnost", "efficiency", "wirkungsgrad");
add("valve", "rozvaděč", "ventil", "valve", "wegeventil");
add("shift", "přestavení", "shift", "switching", "schaltzeit");
add("closed", "zavřený", "closed", "geschlossen");
add("vented", "plovoucí", "floating", "schwimmstellung");
add("mass", "hmotnost", "hmota", "břemeno", "mass", "masse");
add("angle", "sklon", "angle", "inclination", "neigung");
add("vertical", "svisle", "vertical", "vertically", "senkrecht");
add("force", "síla", "force", "kraft");
add("pull", "tahem", "pull", "ziehend");
add("friction", "tření", "friction", "reibung");
add("start", "rozjezd", "breakaway", "losbrechen");
add("hose", "hadice", "hose", "schlauch");
add("tube", "trubka", "tube", "rohr");
add("wall", "stěna", "wall", "wand");
add("length", "délka", "length", "länge");
add("throttle", "škrcení", "throttle", "drossel", "drosselung");
add("supply", "přívod", "supply", "inlet", "zulauf");
add("cushion", "tlumení", "cushion", "cushioning", "dämpfung");
add("orifice", "clona", "tryska", "orifice", "blende", "düse");
add("cd", "součinitel", "výtokový", "coefficient", "beiwert");
add("pre", "plnicí", "precharge", "vorfülldruck", "vorspannung");
add("adiabatic", "adiabaticky", "adiabatic", "adiabat");
add("isothermal", "izotermicky", "isothermal", "isotherm");
add("back", "protitlak", "back-pressure", "gegendruck");
add("leak", "netěsnost", "leakage", "leckage");
add("single", "jednočinný", "single-acting", "einfachwirkend");
add("spring", "pružina", "spring", "feder");
add("oil", "olej", "oil", "öl", "oel");
add("air", "vzduch", "air", "luft");
add("modulus", "modul", "modulus", "kompressionsmodul");
add("temp", "teplota", "temperature", "temperatur");
add("dead", "mrtvý", "dead", "totvolumen");
add("volume", "objem", "volume", "volumen");
add("out", "vysunout", "vysouvání", "extend", "ausfahren");
add("in", "zasunout", "zasouvání", "retract", "einfahren");
add("stop", "zastavit", "stop", "anhalten");
add("allow", "dovoleno", "allowed", "zulässig");
add("impact", "dopad", "impact", "aufprall");
add("pmax", "nejvýš", "maximum", "höchstens");
add("rate", "cykly", "cyklů", "cycles", "zyklen");
add("chart", "graf", "chart", "diagramm");
add("freq", "frekvence", "frequency", "frequenz");
add("zeta", "útlum", "damping", "dämpfungsgrad");
add("from", "z", "ze", "from", "von");
add("to", "na", "do", "to", "auf", "bis");
add("gain", "zesílení", "gain", "verstärkung");
add("band", "přesnost", "tolerance", "accuracy", "toleranz");
add("need", "potřeba", "need", "required", "bedarf");
add("close", "zavření", "closing", "schließzeit", "schliesszeit");
add("wait", "prodleva", "pause", "wait", "delay", "pausezeit");
add("time", "čas", "čase", "time", "zeit");
add("speed", "rychlost", "velocity", "speed", "geschwindigkeit");
add("piston", "píst", "piston", "kolben", "průměr", "diameter", "durchmesser");
add("rod", "pístnice", "tyč", "rod", "stange");
add("skip", "v", "při", "at", "in", "bei", "der");

const HEAD = new Set(["hydraulika", "hydraulics", "hydraulik"]);
/** slova ustáleného výpočtu SI28-02; cokoli dalšího znamená výpočet v čase */
const STEADY = new Set<Key>(["pressure", "back", "flow", "speed", "stroke", "eta", "force", "pull", "piston", "rod"]);
type Kind = "cylinder" | "servo" | "acc" | "surge" | "steps";

export const hydroUsage = (k: Kind): string => ({
  cylinder: () => tr("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min [rozvaděč 60 l/min 5 bar] [hmotnost 500] [síla 30 kN [tahem]] [hadice 12 délka 3] [škrcení 20 l/min 10 bar] [tlumení 20] [akumulátor 10 l plnicí 90 bar] [dovoleno 2 s] [graf]"),
  servo: () => tr("hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar [frekvence 60 Hz] z 100 na 300 zesílení 15 [přesnost 0.5] [hmotnost 500] [dovoleno 1 s] [graf]"),
  acc: () => tr("hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar [clona 5 | průtok 60 l/min] [potřeba 2 l] [izotermicky|adiabaticky] [dovoleno 5 s] [graf]"),
  surge: () => tr("hydraulika ráz trubka 12 délka 10 [stěna 1.5] průtok 40 l/min tlak 100 bar [zavření 5 ms] [dovoleno 200 bar] [graf]"),
  steps: () => tr("hydraulika kroky A+ B+ [prodleva 0.2 s] B- A- tlak 160 bar čerpadlo 40 l/min válec A 63/36 zdvih 400 válec B 40/22 zdvih 200 [dovoleno 5 s] [graf]"),
})[k]();

export const CD0 = 0.7;
/** servoventil: frekvence při posunu fáze 90° a útlum, když nejsou v zadání */
export const SERVO0 = { f: 60, zeta: 0.7 };
type Pass = { k: number } | { d: number; cd: number };

/** null = jiný příkaz (i ustálený válec); chyba zápisu = výjimka */
export function parseHydroLine(line: string): HydroCmd | null {
  const w = tidy(line).split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const key = (i: number): Key | undefined => (w[i] === undefined ? undefined : KEYS[fold(w[i])]);
  const first = key(1);
  if (first !== "cylinder" && first !== "servo" && first !== "acc" && first !== "surge" && first !== "steps") return null;
  const kind: Kind = first;
  if (kind === "cylinder" && !w.slice(2).some((t) => { const k = KEYS[fold(t)]; return k && k !== "skip" && !STEADY.has(k); })) return null;
  const bad = (t: string): never => {
    throw new Error(`${tr("hydraulika")}: ${t} – ${hydroUsage(kind)}`);
  };
  let i = 2;
  const num = (what: string, q: Quantity, ok: (n: number) => boolean = (n) => n > 0): number => {
    const t = take(w, i, q);
    if (!t) return bad(tr("za „{0}“ chybí číslo", what));
    if (t.unit) return bad(tr("„{0}“: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", what, w[i]));
    i = t.next;
    return t.v;
  };
  const nought = (n: number) => n >= 0;
  const pct = (n: number) => n > 0 && n <= 100;
  const os: OilSpec = { ...OIL0 };
  const guess: Guess & { servo?: true } = { oil: true, air: true, modulus: true, eta: true };
  /** slova o oleji platí pro všechny výpočty */
  const oilWord = (k: Key | undefined, t: string): boolean => {
    if (k === "oil") {
      while (/^(vg|iso)$/i.test(w[i] ?? "")) i++;
      const m = /^(?:vg|hlp|hm|hv|hvlp)?-?(\d+)$/i.exec(w[i] ?? "");
      if (!m) return bad(tr("za „{0}“ chybí třída viskozity (olej 46)", t));
      os.vg = Number(m[1]);
      i++;
      if (isNumber(w[i])) os.t = num(t, "temp", () => true);
      guess.oil = undefined;
    } else if (k === "temp") os.t = num(t, "temp", () => true);
    else if (k === "air") {
      os.air = num(t, "percent", (n) => n >= 0 && n <= 20) / 100;
      guess.air = undefined;
    } else if (k === "modulus") {
      // bez jednotky v MPa
      const q = take(w, i, "press");
      os.K = num(t, "press") * (q?.bare ? 10 : 1);
      guess.modulus = undefined;
    } else return false;
    return true;
  };
  /** 60 l/min 5 bar | clona 3 [součinitel 0,7] */
  const pass = (what: string, drop: number): Pass => {
    if (key(i) === "orifice") {
      i++;
      const d = num(w[i - 1], "size");
      let cd = CD0;
      if (key(i) === "cd") {
        while (key(i) === "cd") i++;
        cd = num(tr("součinitel"), "none", (n) => n > 0 && n <= 1);
      }
      return { d, cd };
    }
    const q = num(what, "flow");
    while (key(i) === "skip") i++;
    return { k: kOf(q, isNumber(w[i]) ? num(what, "press") : drop) };
  };
  const K = (p: Pass, oil: Oil): number => ("k" in p ? p.k : hole(p.d, p.cd, oil.rho));
  const tube = (t: string, hose: boolean): Tube => {
    const d = num(t, "size");
    if (key(i) === "length") i++;
    const l = num(tr("délka"), "length");
    let wall: number | undefined;
    if (key(i) === "wall") {
      i++;
      wall = num(w[i - 1], "size");
    }
    return { d, l, ...(hose ? { hose } : {}), ...(wall ? { wall } : {}) };
  };
  let chart = false;
  const clean = (): Guess & { servo?: true } => Object.fromEntries(Object.entries(guess).filter((x) => x[1])) as Guess;

  if (kind === "acc") {
    const c: Partial<AccIn> = {};
    let p: Pass | null = null;
    if (isNumber(w[i])) c.V = num(w[1], "volume");
    while (i < w.length) {
      const t = w[i++];
      const k = KEYS[fold(t)];
      if (oilWord(k, t)) continue;
      switch (k) {
        case "volume": c.V = num(t, "volume"); break;
        case "pre": if (key(i) === "pressure") i++; c.p0 = num(t, "press"); break;
        case "pressure": case "from": c.from = num(t, "press"); break;
        case "to": c.to = num(t, "press"); break;
        case "orifice": i--; p = pass(t, 5e5); break;
        case "valve": p = pass(t, 5e5); break;
        case "flow": c.q = num(t, "flow"); break;
        case "back": c.back = num(t, "press", nought); break;
        case "need": c.need = num(t, "volume"); break;
        case "allow": c.limit = num(t, "time"); break;
        case "adiabatic": c.n = 1.4; break;
        case "isothermal": c.n = 1; break;
        case "chart": chart = true; break;
        default: bad(tr("nerozumím „{0}“", t));
      }
    }
    if (!c.V) bad(tr("chybí objem akumulátoru (10 l)"));
    if (c.p0 === undefined) bad(tr("chybí plnicí tlak dusíku (plnicí 90 bar)"));
    if (c.from === undefined || c.to === undefined) bad(tr("chybí tlaky (z 160 bar na 100 bar)"));
    if (p && c.q !== undefined) bad(tr("zadejte jen clonu, nebo jen průtok"));
    const oil = oilOf(os);
    return { k: "acc", in: { ...(c as AccIn), ...(p ? { k: K(p, oil) } : {}), oil }, oil: os, chart };
  }
  if (kind === "surge") {
    const c: Partial<SurgeIn> = { close: 0 };
    while (i < w.length) {
      const t = w[i++];
      const k = KEYS[fold(t)];
      if (oilWord(k, t)) continue;
      switch (k) {
        case "tube": case "hose": c.tube = tube(t, k === "hose"); break;
        case "flow": case "pump": c.q = num(t, "flow"); break;
        case "pressure": c.p = num(t, "press"); break;
        case "close": c.close = num(t, "time", nought); break;
        case "allow": case "pmax": c.limit = num(t, "press"); break;
        case "chart": chart = true; break;
        default: bad(tr("nerozumím „{0}“", t));
      }
    }
    if (!c.tube) bad(tr("chybí potrubí (trubka 12 délka 10)"));
    if (c.q === undefined) bad(tr("chybí průtok (průtok 40 l/min)"));
    if (c.p === undefined) bad(tr("chybí tlak (tlak 100 bar)"));
    return { k: "surge", in: { ...(c as SurgeIn), oil: oilOf(os) }, oil: os, chart };
  }

  const s: Partial<Power> = {};
  type Draft = Partial<Omit<Ram, "friction">> & {
    friction?: Ram["friction"]; eta?: number; valve?: Pass; shift?: number; center?: Center; line?: Tube; thr?: { out?: Pass; in?: Pass; meterIn?: boolean }; soft?: number; cushion?: { l: number; p: Pass }; dead?: number; leak?: number; one?: boolean;
  };
  const top: Draft = {};
  let cur = top;
  const job: { way?: "out" | "in"; limit?: number; impact?: number; pmax?: number; rate?: number; stopAt?: number } = {};
  const loop: { from?: number; to?: number; gain?: number; band?: number; f?: number; zeta?: number } = {};
  let steps: Step[] = [];
  const cyls: { id: string; c: Draft }[] = [];
  let preset: number | undefined;
  if (kind === "steps") {
    const q = stepWords(w, i, (at) => {
      if (key(at) !== "wait") return null;
      i = at + 1;
      return { v: num(w[at], "time"), next: i };
    });
    steps = q.steps;
    i = q.next;
    if (!steps.length) bad(tr("chybí sled kroků (A+ B+ B- A-)"));
  } else {
    const q = pair(w[i]);
    if (q) {
      Object.assign(top, q);
      i++;
    }
  }
  const serving = kind === "servo";
  while (i < w.length) {
    const t = w[i++];
    const k = t === "D" ? "piston" : t === "d" ? "rod" : KEYS[fold(t)];
    if (oilWord(k, t)) continue;
    switch (k) {
      case "skip": case "time": break;
      case "cylinder": {
        if (kind !== "steps") bad(tr("nerozumím „{0}“", t));
        const id = (w[i++] ?? "").toUpperCase();
        if (!/^[A-Z]\w*$/.test(id)) bad(tr("za „{0}“ chybí označení válce (A, B)", t));
        if (cyls.some((c) => c.id === id)) bad(tr("válec {0} je zadaný dvakrát", id));
        cur = { ...top };
        cyls.push({ id, c: cur });
        const q = pair(w[i]);
        if (q) {
          Object.assign(cur, q);
          i++;
        }
        break;
      }
      case "piston": cur.D = num(t, "size"); break;
      case "rod": cur.d = num(t, "size", nought); break;
      case "stroke": cur.stroke = num(t, "size"); break;
      case "pressure": s.p = num(t, "press"); break;
      case "pump": case "flow": s.q = num(t, "flow"); break;
      case "comp": s.comp = true; break;
      case "etaV": s.etaV = num(t, "percent", pct) / 100; guess.eta = undefined; break;
      case "etaM": s.etaM = num(t, "percent", pct) / 100; guess.eta = undefined; break;
      case "eta": cur.eta = num(t, "percent", pct) / 100; break;
      case "back": s.back = num(t, "press", nought); break;
      case "acc": {
        s.acc = { ...s.acc, V: num(t, "volume"), p0: s.acc?.p0 ?? preset ?? 0 };
        break;
      }
      case "pre": if (key(i) === "pressure") i++; preset = num(t, "press"); if (s.acc) s.acc.p0 = preset; break;
      case "adiabatic": case "isothermal": if (!s.acc) bad(tr("„{0}“ patří k akumulátoru", t)); s.acc!.n = k === "isothermal" ? 1 : 1.4; break;
      case "valve": {
        const typ = /^(3\/2|4\/2|4\/3)$/.test(w[i] ?? "") ? w[i++] : "";
        const c = key(i) === "closed" ? "closed" : key(i) === "vented" ? "vented" : undefined;
        if (c) i++;
        if (c && typ !== "4/3") bad(tr("střední polohu má jen rozvaděč 4/3"));
        cur.valve = pass(t, serving ? 70e5 : 5e5);
        if (typ === "4/3") cur.center = c ?? "closed";
        if (typ === "3/2") cur.one = true;
        break;
      }
      case "shift": cur.shift = num(t, "time", nought); break;
      case "mass": cur.mass = num(t, "mass", nought); break;
      case "angle": cur.angle = num(t, "angle", (n) => Math.abs(n) <= 90); break;
      case "vertical": cur.angle = 90; break;
      case "force": {
        cur.load = { f: num(t, "force"), pull: key(i) === "pull" };
        if (cur.load.pull) i++;
        break;
      }
      case "friction": {
        const dry = num(t, "force", nought);
        cur.friction = { dry };
        if (key(i) === "start") {
          i++;
          cur.friction.start = num(w[i - 1], "force", (n) => n >= dry);
        }
        break;
      }
      case "hose": case "tube": cur.line = tube(t, k === "hose"); break;
      case "throttle": {
        const q = (cur.thr = { ...cur.thr });
        if (key(i) === "supply") {
          i++;
          q.meterIn = true;
        }
        const way = key(i) === "out" || key(i) === "in" ? (key(i++) as "out" | "in") : null;
        const p = pass(t, 10e5);
        if (way) q[way] = p;
        else q.out = q.in = p;
        break;
      }
      case "cushion": {
        const l = num(t, "size");
        // jehla: clona 1, nebo 12 l/min 100 bar
        const needle = key(i) === "orifice" || (isNumber(w[i]) && /l\/min|lpm/i.test(w[i] + (w[i + 1] ?? "")));
        if (needle) {
          cur.cushion = { l, p: pass(t, 100e5) };
          cur.soft = undefined;
        } else {
          cur.soft = l;
          cur.cushion = undefined;
        }
        break;
      }
      case "dead": if (key(i) === "volume") i++; cur.dead = num(t, "volume"); break;
      case "leak": cur.leak = num(t, "flow", nought); break;
      case "single": cur.one = true; break;
      case "spring": {
        const f0 = num(t, "force", nought);
        cur.spring = { f0, f1: isNumber(w[i]) ? num(t, "force", (n) => n >= f0) : f0 };
        break;
      }
      case "out": job.way = "out"; break;
      case "in": job.way = "in"; break;
      case "stop": job.stopAt = num(t, "size"); break;
      case "allow": job.limit = num(t, "time"); break;
      case "impact": job.impact = num(t, "speed"); break;
      case "pmax": job.pmax = num(t, "press"); break;
      case "rate": job.rate = num(t, "rate"); break;
      case "freq": loop.f = num(t, "freq"); break;
      case "zeta": loop.zeta = num(t, "none", (n) => n > 0 && n <= 5); break;
      case "from": loop.from = num(t, "size", nought); break;
      case "to": loop.to = num(t, "size", nought); break;
      case "gain": loop.gain = num(t, "gain"); break;
      case "band": loop.band = num(t, "size"); break;
      case "chart": chart = true; break;
      case "speed": bad(tr("rychlost vyjde z průtoku – zadejte čerpadlo 40 l/min")); break;
      default: bad(tr("nerozumím „{0}“", t));
    }
  }
  const only = (o: object, yes: boolean, text: string) => void (!yes && Object.keys(o).length && bad(text));
  only(loop, serving, tr("poloha, zesílení a přesnost patří k hydraulika servo"));
  const { limit: _limit, ...rest } = job;
  only(rest, kind === "cylinder", tr("směr, zastavení, dopad, nejvyšší tlak a cykly patří k hydraulika válec"));
  if (s.p === undefined) bad(tr("chybí tlak (tlak 160 bar)"));
  if (s.q === undefined) bad(tr("chybí průtok čerpadla (čerpadlo 40 l/min)"));
  if (s.acc && !s.acc.p0) bad(tr("chybí plnicí tlak dusíku (plnicí 90 bar)"));
  if (s.acc && s.acc.p0 >= s.p!) bad(tr("plnicí tlak dusíku musí být nižší než tlak čerpadla"));
  if ((s.back ?? 0) >= s.p!) bad(tr("protitlak musí být nižší než tlak čerpadla"));
  const power: Power = { ...(s as Power), etaV: s.etaV ?? 0.95, etaM: s.etaM ?? 0.92 };
  const oil = oilOf(os);
  const finish = (q: Draft, id: string): { c: HydRam; soft?: number } => {
    const who = id ? `${tr("válec {0}", id)}: ` : "";
    const { soft, one, eta, valve, shift, center, thr, cushion, leak, ...ram } = q;
    if (!(ram.D! > 0) || !(ram.d! >= 0)) bad(who + tr("chybí průměr pístu a pístnice (63/36)"));
    if (!ram.stroke) bad(who + tr("chybí zdvih (zdvih 400)"));
    if (!serving && !valve) guess.valve = true;
    if (one && !ram.spring) {
      // pružina, která přetlačí odhadnuté tření (5 % síly pístu) i s rezervou
      const F = power.p * area(ram as Ram).a;
      ram.spring = { f0: 0.08 * F, f1: 0.12 * F, auto: true };
    }
    // účinnost válce = suché tření jako podíl síly pístu při plném tlaku
    if (eta !== undefined && !ram.friction) ram.friction = { dry: (1 - eta) * power.p * area(ram as Ram).a };
    if (ram.friction) {
      ram.friction = { ...ram.friction, visc: (0.01 * power.p * area(ram as Ram).a) / 0.3 };
      guess.film = true;
    }
    return {
      c: {
        ...(ram as Ram), ...(ram.line ? { line: ram.line } : {}), ...(ram.dead === undefined ? {} : { dead: ram.dead }),
        valve: { k: valve ? K(valve, oil) : plainValve(power.q), ...(shift === undefined ? {} : { shift }), ...(center ? { center } : {}) },
        ...(thr ? { throttle: { ...(thr.out ? { out: K(thr.out, oil) } : {}), ...(thr.in ? { in: K(thr.in, oil) } : {}), ...(thr.meterIn ? { meterIn: true } : {}) } } : {}),
        ...(cushion ? { cushion: { l: cushion.l, out: K(cushion.p, oil), in: K(cushion.p, oil) } } : {}),
        ...(leak ? { leak: leak / power.p } : {}),
      },
      ...(soft === undefined ? {} : { soft }),
    };
  };
  if (kind === "steps") {
    if (!cyls.length) bad(tr("chybí válce (válec A 63/36 zdvih 400)"));
    const list = cyls.map(({ id, c }) => {
      const f = finish(c, id);
      return f.soft === undefined ? { id, c: f.c } : bad(tr("u kroků zadejte tlumení i s jehlou (tlumení 20 clona 1)"));
    });
    return { k: "steps", oil: os, chart, job: { cyls: list, s: power, oil, steps, ...(job.limit === undefined ? {} : { limit: job.limit }), guess: clean() } };
  }
  const f = finish(top, "");
  if (kind === "servo") {
    if (!top.valve) bad(tr("chybí průtok ventilu z katalogu (ventil 40 l/min 70 bar)"));
    if (loop.to === undefined) bad(tr("chybí žádaná poloha (na 300)"));
    if (!loop.gain) bad(tr("chybí zesílení smyčky (zesílení 15, v 1/s)"));
    if (f.soft !== undefined) bad(tr("nerozumím „{0}“", tr("tlumení")));
    if (f.c.spring) bad(tr("servo počítá jen dvojčinný válec"));
    if (loop.f === undefined && loop.zeta === undefined) guess.servo = true;
    // katalog udává spád na obou hranách dohromady
    const servo = { k: f.c.valve.k * Math.SQRT2, f: loop.f ?? SERVO0.f, zeta: loop.zeta ?? SERVO0.zeta };
    return {
      k: "servo", oil: os, chart,
      job: { c: { ...f.c, servo }, s: power, oil, from: loop.from ?? 0, to: loop.to!, gain: loop.gain!, ...(loop.band === undefined ? {} : { band: loop.band }), ...(job.limit === undefined ? {} : { limit: job.limit }), guess: clean() },
    };
  }
  if (job.stopAt !== undefined) {
    if (!f.c.valve.center) bad(tr("zastavit v poloze umí jen rozvaděč 4/3"));
    if (job.stopAt >= f.c.stroke) bad(tr("místo zastavení je za koncem zdvihu"));
  }
  return { k: "cylinder", oil: os, chart, job: { ...f, s: power, oil, ...job, guess: clean() } };
}

export const HYDRO_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min [regulace] [objemová 95 mechanická 92] [rozvaděč 60 l/min 5 bar] [rozvaděč 4/3 zavřený 60 l/min 5 bar zastavit 200] [přestavení 30 ms] [hmotnost 500] [sklon 90] [síla 30 kN [tahem]] [tření 500 N [rozjezd 700] | účinnost 95] [hadice 12 délka 3 | trubka 12 délka 3 stěna 1.5] [škrcení 20 l/min 10 bar | škrcení vysouvání clona 2 | škrcení přívod 20 l/min 10 bar] [tlumení 20 [clona 1]] [akumulátor 10 l plnicí 90 bar] [protitlak 5 bar] [netěsnost 0.1 l/min] [jednočinný [pružina 500 800]] [olej 46 40 °C] [vzduch 1 %] [modul 1400 MPa] [vysunout|zasunout] [dovoleno 2 s] [dopad 0.1 m/s] [nejvýš 250 bar] [cykly 10/min] [graf]",
    en: "hydraulics cylinder 63/36 stroke 400 pressure 160 bar pump 40 l/min [compensated] [volumetric 95 mechanical 92] [valve 60 l/min 5 bar] [valve 4/3 closed 60 l/min 5 bar stop 200] [shift 30 ms] [mass 500] [angle 90] [force 30 kN [pull]] [friction 500 N [breakaway 700] | efficiency 95] [hose 12 length 3 | tube 12 length 3 wall 1.5] [throttle 20 l/min 10 bar | throttle extend orifice 2 | throttle supply 20 l/min 10 bar] [cushion 20 [orifice 1]] [accumulator 10 l precharge 90 bar] [back-pressure 5 bar] [leakage 0.1 l/min] [single-acting [spring 500 800]] [oil 46 40 °C] [air 1 %] [modulus 1400 MPa] [extend|retract] [allowed 2 s] [impact 0.1 m/s] [maximum 250 bar] [cycles 10/min] [chart]",
    de: "hydraulik zylinder 63/36 hub 400 druck 160 bar pumpe 40 l/min [druckgeregelt] [volumetrisch 95 mechanisch 92] [wegeventil 60 l/min 5 bar] [wegeventil 4/3 geschlossen 60 l/min 5 bar anhalten 200] [schaltzeit 30 ms] [masse 500] [neigung 90] [kraft 30 kN [ziehend]] [reibung 500 N [losbrechen 700] | wirkungsgrad 95] [schlauch 12 länge 3 | rohr 12 länge 3 wand 1.5] [drossel 20 l/min 10 bar | drossel ausfahren blende 2 | drossel zulauf 20 l/min 10 bar] [dämpfung 20 [blende 1]] [speicher 10 l vorfülldruck 90 bar] [gegendruck 5 bar] [leckage 0.1 l/min] [einfachwirkend [feder 500 800]] [öl 46 40 °C] [luft 1 %] [kompressionsmodul 1400 MPa] [ausfahren|einfahren] [zulässig 2 s] [aufprall 0.1 m/s] [höchstens 250 bar] [zyklen 10/min] [diagramm]",
    desc: tr("hydraulický válec v čase: doba vysunutí a zasunutí s rozptylem, rychlost, dopad, tlaky v komorách a špičky, příkon čerpadla a teplo. Průtok ventilu je z katalogu při dané ztrátě na jedné hraně, tlaky jsou přetlaky; tlumení bez clony si jehlu seřídí samo. Ustálený výpočet zůstává, když zadání nemá čerpadlo, rozvaděč, hmotnost ani jiný údaj o pohybu (nebo napište v čase)"),
  },
  {
    cmd: "hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min [regulace] ventil 40 l/min 70 bar [frekvence 60 Hz útlum 0.7] z 100 na 300 zesílení 15 [přesnost 0.5] [hmotnost 500] [síla 5 kN] [hadice 12 délka 1] [netěsnost 0.1 l/min] [dovoleno 1 s] [graf]",
    en: "hydraulics servo 63/36 stroke 400 pressure 160 bar pump 40 l/min [compensated] valve 40 l/min 70 bar [frequency 60 Hz damping 0.7] from 100 to 300 gain 15 [accuracy 0.5] [mass 500] [force 5 kN] [hose 12 length 1] [leakage 0.1 l/min] [allowed 1 s] [chart]",
    de: "hydraulik servo 63/36 hub 400 druck 160 bar pumpe 40 l/min [druckgeregelt] ventil 40 l/min 70 bar [frequenz 60 Hz dämpfungsgrad 0.7] von 100 auf 300 verstärkung 15 [toleranz 0.5] [masse 500] [kraft 5 kN] [schlauch 12 länge 1] [leckage 0.1 l/min] [zulässig 1 s] [diagramm]",
    desc: tr("válec se servoventilem nebo proporcionálním ventilem a snímačem polohy: za jak dlouho dojede na polohu, jak přesně, jestli přejede nebo se rozkmitá; průtok ventilu je z katalogu při spádu na obou hranách dohromady (servo 70 bar, proporcionální 10 bar), zesílení je rychlost na odchylku v 1/s"),
  },
  {
    cmd: "hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar [clona 5 [součinitel 0.7] | průtok 60 l/min] [protitlak 20 bar] [potřeba 2 l] [izotermicky|adiabaticky] [dovoleno 5 s] [graf]",
    en: "hydraulics accumulator 10 l precharge 90 bar from 160 bar to 100 bar [orifice 5 [coefficient 0.7] | flow 60 l/min] [back-pressure 20 bar] [need 2 l] [isothermal|adiabatic] [allowed 5 s] [chart]",
    de: "hydraulik speicher 10 l vorfülldruck 90 bar von 160 bar auf 100 bar [blende 5 [beiwert 0.7] | durchfluss 60 l/min] [gegendruck 20 bar] [bedarf 2 l] [isotherm|adiabat] [zulässig 5 s] [diagramm]",
    desc: tr("akumulátor s dusíkem: kolik oleje vydá mezi dvěma tlaky (rychle bez výměny tepla i pomalu při stálé teplotě), za jak dlouho přes clonu, a jak velký má být pro požadovaný objem"),
  },
  {
    cmd: "hydraulika ráz trubka 12 délka 10 [stěna 1.5] průtok 40 l/min tlak 100 bar [zavření 5 ms] [olej 46 40 °C] [vzduch 1 %] [dovoleno 200 bar] [graf]",
    en: "hydraulics surge tube 12 length 10 [wall 1.5] flow 40 l/min pressure 100 bar [closing 5 ms] [oil 46 40 °C] [air 1 %] [allowed 200 bar] [chart]",
    de: "hydraulik druckstoß rohr 12 länge 10 [wand 1.5] durchfluss 40 l/min druck 100 bar [schließzeit 5 ms] [öl 46 40 °C] [luft 1 %] [zulässig 200 bar] [diagramm]",
    desc: tr("tlakový ráz při zavření ventilu na konci potrubí (trubka, nebo hadice): rychlost vlny, největší a nejmenší tlak, doba návratu vlny; když je tlak nad dovoleným, řekne nejkratší bezpečnou dobu zavření"),
  },
  {
    cmd: "hydraulika kroky A+ B+ [prodleva 0.2 s] B- A- tlak 160 bar čerpadlo 40 l/min [rozvaděč 60 l/min 5 bar] [akumulátor 10 l plnicí 90 bar] válec A 63/36 zdvih 400 [síla 30 kN] válec B 40/22 zdvih 200 [dovoleno 5 s] [graf]",
    en: "hydraulics steps A+ B+ [pause 0.2 s] B- A- pressure 160 bar pump 40 l/min [valve 60 l/min 5 bar] [accumulator 10 l precharge 90 bar] cylinder A 63/36 stroke 400 [force 30 kN] cylinder B 40/22 stroke 200 [allowed 5 s] [chart]",
    de: "hydraulik schritte A+ B+ [pause 0.2 s] B- A- druck 160 bar pumpe 40 l/min [wegeventil 60 l/min 5 bar] [speicher 10 l vorfülldruck 90 bar] zylinder A 63/36 hub 400 [kraft 30 kN] zylinder B 40/22 hub 200 [zulässig 5 s] [diagramm]",
    desc: tr("více hydraulických válců za sebou na společném čerpadle: doba kroků a cyklu, krokový diagram, nejnižší tlak čerpadla; údaje před prvním slovem válec platí pro všechny"),
  },
];
