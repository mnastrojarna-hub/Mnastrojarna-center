/**
 * Vlna 28, LT28-03 a PN28-05 – příkaz `pneumatika …` (EN `pneumatics`, DE `pneumatik`): celé zadání na jednom řádku, jednotky za čísly,
 * tlaky jsou přetlaky, vodivost C v dm³/(s·bar) podle ISO 6358.
 *
 *   pneumatika válec 50/20 zdvih 200 tlak 6 bar hmotnost 20 rozvodič C 5 b 0,3 hadice 6 délka 2 škrcení 1 dovoleno 0,6 s graf
 *   pneumatika nádoba 10 l plnění tlak 6 bar do 5 bar tryska 2 dovoleno 10 s
 *   pneumatika návrh síla 500 N zdvih 200 čas 0,5 s tlak 6 bar hmotnost 20 sklon 90
 *   pneumatika kroky A+ B+ B- A- tlak 6 rozvodič C 5 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100
 */
import { tr } from "../i18n";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import { fromQn, hose as hoseOf, nozzle, series, type Orifice } from "./air";
import type { CylJob } from "./cylinder";
import type { DesignIn } from "./design";
import type { CylSpec, Supply } from "./sim";
import type { Step, StepJob } from "./steps";
import type { TankIn } from "./tank";

/** zadání průchodu tak, jak ho uživatel napsal (pro zpětný zápis řádku) */
export type PneuCmd =
  | { k: "cylinder"; job: CylJob; chart: boolean }
  | { k: "tank"; in: TankIn; /** součinitel trysky nezadaný */ guess?: boolean; chart: boolean }
  | { k: "design"; in: DesignIn; chart: boolean }
  | { k: "steps"; job: StepJob; chart: boolean };

type Key =
  | "cylinder" | "tank" | "design" | "steps" | "stroke" | "pressure" | "mass" | "angle" | "vertical" | "force" | "pull" | "friction" | "start" | "valve"
  | "closed" | "vented" | "center" | "shift" | "C" | "b" | "qn" | "nozzle" | "cd" | "hose" | "length" | "throttle" | "supply" | "cushion" | "dead" | "single" | "spring"
  | "allow" | "impact" | "rate" | "stop" | "out" | "in" | "chart" | "volume" | "fill" | "empty" | "from" | "to" | "adiabatic" | "isothermal" | "time" | "reserve" | "series"
  | "d" | "guided" | "free" | "safety" | "wait";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("cylinder", "válec", "cylinder", "zylinder");
add("tank", "nádoba", "vzdušník", "tank", "vessel", "receiver", "behälter", "speicher");
add("design", "návrh", "design", "auslegung");
add("steps", "kroky", "sled", "steps", "sequence", "schritte", "ablauf");
add("stroke", "zdvih", "stroke", "hub");
add("pressure", "tlak", "pressure", "druck");
add("mass", "hmotnost", "hmota", "břemeno", "mass", "masse");
add("angle", "sklon", "angle", "inclination", "neigung");
add("vertical", "svisle", "vertical", "vertically", "senkrecht");
add("force", "síla", "force", "kraft");
add("pull", "tahem", "pull", "ziehend");
add("friction", "tření", "friction", "reibung");
add("start", "rozjezd", "breakaway", "losbrechen");
add("valve", "rozvodič", "valve", "ventil", "wegeventil");
add("closed", "zavřený", "closed", "geschlossen");
add("vented", "odvětraný", "vented", "exhausted", "entlüftet");
add("center", "natlakovaný", "pressurized", "pressurised", "belüftet");
add("shift", "přestavení", "shift", "switching", "schaltzeit");
add("C", "c");
add("b", "b");
add("qn", "qn", "qnn");
add("nozzle", "tryska", "otvor", "nozzle", "orifice", "düse");
add("cd", "součinitel", "výtokový", "coefficient", "beiwert");
add("hose", "hadice", "hose", "tube", "schlauch");
add("length", "délka", "length", "länge");
add("throttle", "škrcení", "throttle", "drossel", "drosselung");
add("supply", "přívod", "supply", "inlet", "zuluft", "zuleitung");
add("cushion", "tlumení", "cushion", "cushioning", "dämpfung");
add("dead", "mrtvý", "dead", "totvolumen");
add("single", "jednočinný", "single-acting", "einfachwirkend");
add("spring", "pružina", "spring", "feder");
add("allow", "dovoleno", "allowed", "zulässig");
add("impact", "dopad", "impact", "aufprall");
add("rate", "cykly", "cyklů", "cycles", "zyklen");
add("stop", "zastavit", "stop", "anhalten");
add("out", "vysunout", "vysouvání", "extend", "ausfahren");
add("in", "zasunout", "zasouvání", "retract", "einfahren");
add("chart", "graf", "chart", "diagramm");
add("volume", "objem", "volume", "volumen");
add("fill", "plnění", "naplnit", "fill", "filling", "füllen");
add("empty", "vyprázdnění", "vyprázdnit", "empty", "emptying", "entleeren");
add("from", "z", "ze", "from", "von");
add("to", "do", "na", "to", "bis", "auf");
add("adiabatic", "adiabaticky", "adiabatic", "adiabat");
add("isothermal", "izotermicky", "isothermal", "isotherm");
add("time", "čas", "time", "zeit");
add("reserve", "rezerva", "reserve");
add("series", "řada", "series", "reihe", "iso");
add("d", "průměr", "píst", "diameter", "bore", "durchmesser");
add("guided", "vedené", "guided", "geführt");
add("free", "volné", "free", "frei");
add("safety", "bezpečnost", "safety", "sicherheit");
add("wait", "prodleva", "pause", "wait", "delay", "pausezeit");

const HEAD = new Set(["pneumatika", "pneumatics", "pneumatik"]);
export const pneuUsage = (k?: Key): string =>
  k === "tank" ? tr("pneumatika nádoba 10 l plnění|vyprázdnění tlak 6 bar [z 0.5 bar] [do 5 bar] tryska 2 | C 1 b 0.3 [hadice 6 délka 2] [dovoleno 10 s] [graf]")
  : k === "design" ? tr("pneumatika návrh síla 500 N [tahem] zdvih 200 čas 0.5 s tlak 6 bar [hmotnost 20] [sklon 90] [rezerva 30] [řada 15552] [průměr 50] [vedené] [hadice 6 délka 2] [tlumení 20] [cykly 20/min] [graf]")
  : k === "steps" ? tr("pneumatika kroky A+ B+ [prodleva 0.2 s] B- A- tlak 6 bar rozvodič C 5 b 0.3 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100 [dovoleno 3 s] [graf]")
  : tr("pneumatika válec 50/20 zdvih 200 tlak 6 bar rozvodič C 5 b 0.3 [přestavení 20 ms] [hmotnost 20] [sklon 90] [síla 300 N [tahem]] [hadice 6 délka 2] [škrcení 1] [tlumení 20] [vzdušník 5 l přívod C 2] [dovoleno 0.6 s] [graf]");

/** pružina jednočinného válce, když není zadaná: 10 až 15 % síly pístu */
export const springOf = (D: number, p: number): NonNullable<CylSpec["spring"]> => {
  const F = (p * Math.PI * D * D) / 4;
  return { f0: 0.1 * F, f1: 0.15 * F, auto: true };
};
/** kritický poměr, když není v katalogu */
export const B0 = 0.3;
/** výtokový součinitel trysky, když není zadaný */
export const CD0 = 0.8;

/** píst/pístnice v mm: 50/20 */
export const pair = (t: string | undefined): { D: number; d: number } | null => {
  const m = /^([\d.,]+)[/x×]([\d.,]+)$/.exec(t ?? "");
  return m && { D: Number(m[1].replace(",", ".")) / 1000, d: Number(m[2].replace(",", ".")) / 1000 };
};
/** sled A+ B+ prodleva 0,2 s B- od místa `i`; `wait` přečte prodlevu a vrátí i místo za ní */
export function stepWords(w: readonly string[], i: number, wait: (i: number) => { v: number; next: number } | null): { steps: Step[]; next: number } {
  const steps: Step[] = [];
  while (i < w.length) {
    if (/^[a-z]\w*[+-](&[a-z]\w*[+-])*$/i.test(w[i])) steps.push({ moves: w[i++].split("&").map((m) => ({ id: m.slice(0, -1).toUpperCase(), out: m.endsWith("+") })) });
    else {
      const q = steps.length ? wait(i) : null;
      if (!q) break;
      steps[steps.length - 1].wait = q.v;
      i = q.next;
    }
  }
  return { steps, next: i };
}
/** minus podle klávesnice i z textu */
export const tidy = (line: string): string => line.trim().replace(/[−–](?=\s|$|&)/g, "-");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parsePneuLine(line: string): PneuCmd | null {
  const w = tidy(line).split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const key = (i: number): Key | undefined => (w[i] === undefined ? undefined : KEYS[fold(w[i])]);
  const kind = key(1);
  const bad = (t: string): never => {
    throw new Error(`${tr("pneumatika")}: ${t} – ${pneuUsage(kind)}`);
  };
  if (kind !== "cylinder" && kind !== "tank" && kind !== "design" && kind !== "steps") return bad(tr("napište, co počítat: válec, nádoba, návrh, nebo kroky"));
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
  let guess = false;
  /** C 5 [b 0,3] | Qn 750 l/min [b 0,3] | tryska 2 [součinitel 0,8] */
  const passage = (what: string): Orifice => {
    let o: Orifice | null = null;
    let b: number | undefined;
    let qn: number | undefined;
    for (;;) {
      const k = key(i);
      if (k === "C" && !o && qn === undefined) { i++; o = { C: num("C", "conduct"), b: B0 }; }
      else if (k === "qn" && !o && qn === undefined) { i++; qn = num("Qn", "flow"); }
      else if (k === "b" && b === undefined) { i++; b = num("b", "none", (n) => n >= 0 && n < 1); }
      else if (k === "nozzle" && !o && qn === undefined) {
        i++;
        const d = num(w[i - 1], "size");
        let cd = CD0;
        if (key(i) === "cd") { while (key(i) === "cd") i++; cd = num(tr("součinitel"), "none", (n) => n > 0 && n <= 1); }
        else guess = true;
        o = nozzle((Math.PI * d * d) / 4, cd);
        return o;
      } else break;
    }
    if (qn !== undefined) o = { C: fromQn(qn, b ?? B0), b: B0 };
    if (!o) return bad(tr("za „{0}“ chybí průtok: C 5 (dm³/(s·bar)), Qn 750 l/min, nebo tryska 2", what));
    return b === undefined ? o : { C: o.C, b };
  };
  const hoseSpec = (t: string): { d: number; l: number } => {
    const d = num(t, "size");
    if (key(i) === "length") i++;
    return { d, l: num(tr("délka"), "length") };
  };
  let chart = false;

  if (kind === "tank") {
    const c: Partial<TankIn> = {};
    let o: Orifice | null = null;
    let h: Orifice | null = null;
    if (isNumber(w[i])) c.V = num(w[1], "volume");
    while (i < w.length) {
      const t = w[i++];
      switch (KEYS[fold(t)]) {
        case "volume": c.V = num(t, "volume"); break;
        case "fill": c.fill = true; break;
        case "empty": c.fill = false; break;
        case "pressure": c.p = num(t, "press"); break;
        case "from": c.from = num(t, "press", nought); break;
        case "to": c.to = num(t, "press"); break;
        case "C": case "qn": case "b": case "nozzle": i--; o = passage(t); break;
        case "valve": o = passage(t); break;
        case "hose": { const q = hoseSpec(t); h = hoseOf(q.d, q.l); break; }
        case "allow": c.limit = num(t, "time"); break;
        case "adiabatic": c.heat = 0; break;
        case "isothermal": c.heat = Infinity; break;
        case "chart": chart = true; break;
        default: bad(tr("nerozumím „{0}“", t));
      }
    }
    if (!c.V) bad(tr("chybí objem nádoby (10 l)"));
    if (c.fill === undefined) bad(tr("napište plnění, nebo vyprázdnění"));
    if (c.p === undefined) bad(tr("chybí tlak (tlak 6 bar)"));
    if (!o && !h) bad(tr("chybí průchod vzduchu: tryska 2, C 1 b 0,3, nebo hadice 6 délka 2"));
    c.o = o && h ? series(o, h) : (o ?? h)!;
    return { k: "tank", in: c as TankIn, ...(guess ? { guess } : {}), chart };
  }

  if (kind === "design") {
    const c: Partial<DesignIn> = { pull: false };
    while (i < w.length) {
      const t = w[i++];
      switch (KEYS[fold(t)]) {
        case "force": c.f = num(t, "force", nought); break;
        case "pull": c.pull = true; break;
        case "stroke": c.stroke = num(t, "size"); break;
        case "time": case "allow": c.time = num(t, "time"); break;
        case "pressure": c.p = num(t, "press"); break;
        case "mass": c.mass = num(t, "mass", nought); break;
        case "angle": c.angle = num(t, "angle", (n) => Math.abs(n) <= 90); break;
        case "vertical": c.angle = 90; break;
        case "reserve": c.use = 1 - num(t, "percent", (n) => n >= 0 && n < 100) / 100; break;
        case "series": {
          while (key(i) === "series") i++;
          const n = w[i++];
          if (n !== "15552" && n !== "6432") bad(tr("řada je 15552, nebo 6432"));
          c.series = n === "6432" ? "iso6432" : "iso15552";
          break;
        }
        case "d": c.D = num(t, "size"); break;
        case "guided": c.mount = "guided"; break;
        case "free": c.mount = "free"; break;
        case "safety": c.safety = num(t, "none"); break;
        case "hose": c.hose = hoseSpec(t); break;
        case "cushion": c.cushion = num(t, "size"); break;
        case "friction": c.friction = num(t, "force", nought); break;
        case "rate": c.rate = num(t, "rate"); break;
        case "chart": chart = true; break;
        default: bad(tr("nerozumím „{0}“", t));
      }
    }
    if (c.f === undefined && c.mass === undefined) bad(tr("chybí síla (síla 500 N) nebo hmotnost břemene"));
    if (!c.stroke) bad(tr("chybí zdvih (zdvih 200)"));
    if (c.p === undefined) bad(tr("chybí tlak (tlak 6 bar)"));
    return { k: "design", in: { f: 0, ...c } as DesignIn, chart };
  }

  const s: Partial<Supply> = {};
  type Draft = Partial<CylSpec> & { soft?: number; one?: boolean };
  const top: Draft = {};
  let cur: Draft = top;
  const job: { way?: "out" | "in"; limit?: number; impact?: number; rate?: number; stopAt?: number } = {};
  let steps: Step[] = [];
  const cyls: { id: string; c: Draft }[] = [];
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
    if (q) { Object.assign(top, q); i++; }
  }
  while (i < w.length) {
    const t = w[i++];
    switch (KEYS[fold(t)]) {
      case "cylinder": {
        if (kind !== "steps") bad(tr("nerozumím „{0}“", t));
        const id = (w[i++] ?? "").toUpperCase();
        if (!/^[A-Z]\w*$/.test(id)) bad(tr("za „{0}“ chybí označení válce (A, B)", t));
        if (cyls.some((c) => c.id === id)) bad(tr("válec {0} je zadaný dvakrát", id));
        cur = { ...top };
        cyls.push({ id, c: cur });
        const q = pair(w[i]);
        if (q) { Object.assign(cur, q); i++; }
        break;
      }
      case "stroke": cur.stroke = num(t, "size"); break;
      case "pressure": s.p = num(t, "press"); break;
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
        if (key(i) === "start") { i++; cur.friction.start = num(w[i - 1], "force", (n) => n >= dry); }
        break;
      }
      case "valve": {
        const typ = /^(3\/2|5\/2|5\/3|4\/2|4\/3)$/.test(w[i] ?? "") ? w[i++] : "";
        const k = key(i);
        const center = k === "closed" ? "closed" : k === "vented" ? "vented" : k === "center" ? "pressure" : undefined;
        if (center) i++;
        if (center && !typ.endsWith("3")) bad(tr("střední polohu má jen rozvodič 5/3"));
        cur.valve = { ...passage(t), ...(typ.endsWith("3") ? { center: center ?? "closed" } : {}), ...(cur.valve?.shift !== undefined ? { shift: cur.valve.shift } : {}) };
        if (typ === "3/2") cur.one = true;
        break;
      }
      case "shift": cur.valve = { ...(cur.valve ?? { C: 0, b: B0 }), shift: num(t, "time", nought) }; break;
      case "hose": cur.hose = hoseSpec(t); break;
      case "throttle": {
        const q = (cur.throttle = { ...cur.throttle });
        if (key(i) === "supply") { i++; q.meterIn = true; }
        const way = key(i) === "out" || key(i) === "in" ? (key(i++) as "out" | "in") : null;
        if (key(i) === "C") i++;
        const C = num(t, "conduct");
        if (way) q[way] = C;
        else q.out = q.in = C;
        break;
      }
      case "cushion": {
        const l = num(t, "size");
        if (key(i) === "C") { i++; const C = num("C", "conduct"); cur.cushion = { l, out: C, in: C }; cur.soft = undefined; }
        else { cur.soft = l; cur.cushion = undefined; }
        break;
      }
      case "dead": if (key(i) === "volume") i++; cur.dead = num(t, "volume"); break;
      case "single": cur.one = true; break;
      case "spring": {
        const f0 = num(t, "force", nought);
        cur.spring = { f0, f1: isNumber(w[i]) ? num(t, "force", (n) => n >= f0) : f0 };
        break;
      }
      case "tank": s.tank = num(t, "volume"); break;
      case "supply": s.feed = passage(t); break;
      case "allow": job.limit = num(t, "time"); break;
      case "impact": job.impact = num(t, "speed"); break;
      case "rate": job.rate = num(t, "rate"); break;
      case "stop": job.stopAt = num(t, "size"); break;
      case "out": job.way = "out"; break;
      case "in": job.way = "in"; break;
      case "chart": chart = true; break;
      default: bad(tr("nerozumím „{0}“", t));
    }
  }
  if (s.p === undefined) bad(tr("chybí tlak (tlak 6 bar)"));
  const supply: Supply = { ...(s as Supply), ...(s.tank !== undefined && !s.feed ? { cut: true } : {}) };
  const finish = (q: Draft, id: string): { c: CylSpec; soft?: number } => {
    const who = id ? `${tr("válec {0}", id)}: ` : "";
    const { soft, one, ...c } = q;
    if (!(c.D! > 0) || !(c.d! >= 0)) bad(who + tr("chybí průměr pístu a pístnice (50/20)"));
    if (!c.stroke) bad(who + tr("chybí zdvih (zdvih 200)"));
    if (!c.valve?.C) bad(who + tr("chybí průtok rozvodiče z katalogu (rozvodič C 5 b 0,3, nebo rozvodič Qn 750 l/min)"));
    if ((one || c.spring) && !c.spring) {
      c.spring = springOf(c.D!, supply.p);
    }
    return { c: c as CylSpec, ...(soft === undefined ? {} : { soft }) };
  };
  if (kind === "steps") {
    if (!cyls.length) bad(tr("chybí válce (válec A 50/20 zdvih 200)"));
    return {
      k: "steps", chart,
      job: { s: supply, steps, cyls: cyls.map(({ id, c }) => { const f = finish(c, id); return f.soft === undefined ? { id, c: f.c } : bad(tr("u kroků zadejte tlumení i s jehlou (tlumení 20 C 0,2)")); }), ...(job.limit === undefined ? {} : { limit: job.limit }) },
    };
  }
  const f = finish(top, "");
  if (job.stopAt !== undefined) {
    if (!f.c.valve.center) bad(tr("zastavit v poloze umí jen rozvodič 5/3"));
    if (job.stopAt >= f.c.stroke) bad(tr("místo zastavení je za koncem zdvihu"));
  }
  return { k: "cylinder", job: { ...f, s: supply, ...job }, chart };
}

export const PNEU_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "pneumatika válec 50/20 zdvih 200 tlak 6 bar rozvodič C 5 b 0.3 [rozvodič 5/3 zavřený C 5 zastavit 100] [rozvodič Qn 750 l/min] [přestavení 20 ms] [hmotnost 20] [sklon 90] [síla 300 N [tahem]] [tření 60 N [rozjezd 80]] [hadice 6 délka 2] [škrcení 1 | škrcení vysouvání 1 | škrcení přívod 1] [tlumení 20 [C 0.2]] [jednočinný [pružina 100 150]] [vzdušník 5 l [přívod C 2]] [vysunout|zasunout] [dovoleno 0.6 s] [dopad 0.2 m/s] [cykly 20/min] [graf]",
    en: "pneumatics cylinder 50/20 stroke 200 pressure 6 bar valve C 5 b 0.3 [valve 5/3 closed C 5 stop 100] [valve Qn 750 l/min] [shift 20 ms] [mass 20] [angle 90] [force 300 N [pull]] [friction 60 N [breakaway 80]] [hose 6 length 2] [throttle 1 | throttle extend 1 | throttle supply 1] [cushion 20 [C 0.2]] [single-acting [spring 100 150]] [tank 5 l [supply C 2]] [extend|retract] [allowed 0.6 s] [impact 0.2 m/s] [cycles 20/min] [chart]",
    de: "pneumatik zylinder 50/20 hub 200 druck 6 bar ventil C 5 b 0.3 [ventil 5/3 geschlossen C 5 anhalten 100] [ventil Qn 750 l/min] [schaltzeit 20 ms] [masse 20] [neigung 90] [kraft 300 N [ziehend]] [reibung 60 N [losbrechen 80]] [schlauch 6 länge 2] [drossel 1 | drossel ausfahren 1 | drossel zuluft 1] [dämpfung 20 [C 0.2]] [einfachwirkend [feder 100 150]] [behälter 5 l [zuluft C 2]] [ausfahren|einfahren] [zulässig 0.6 s] [aufprall 0.2 m/s] [zyklen 20/min] [diagramm]",
    desc: tr("pneumatický válec v čase: doba vysunutí a zasunutí s rozptylem, rychlost, dopad na doraz, tlaky v komorách a spotřeba vzduchu. Průměry a zdvih v mm, tlak je přetlak, vodivost C v dm³/(s·bar) z katalogu (nebo průtok Qn), škrcení je škrticí ventil se zpětným na odvodu, tlumení bez C si jehlu seřídí samo; závěr řekne, jestli se zdvih stihne, a když válec stojí, proč"),
  },
  {
    cmd: "pneumatika nádoba 10 l plnění|vyprázdnění tlak 6 bar [z 0.5 bar] [do 5 bar] tryska 2 [součinitel 0.8] | C 1 b 0.3 [hadice 6 délka 2] [adiabaticky|izotermicky] [dovoleno 10 s] [graf]",
    en: "pneumatics tank 10 l fill|empty pressure 6 bar [from 0.5 bar] [to 5 bar] nozzle 2 [coefficient 0.8] | C 1 b 0.3 [hose 6 length 2] [adiabatic|isothermal] [allowed 10 s] [chart]",
    de: "pneumatik behälter 10 l füllen|entleeren druck 6 bar [von 0.5 bar] [auf 5 bar] düse 2 [beiwert 0.8] | C 1 b 0.3 [schlauch 6 länge 2] [adiabat|isotherm] [zulässig 10 s] [diagramm]",
    desc: tr("plnění nebo vyprázdnění nádoby a vzdušníku přes trysku, ventil nebo hadici: čas s rozptylem, největší průtok, spotřeba a teplota vzduchu; bez slova do končí na 95 % rozdílu tlaku"),
  },
  {
    cmd: "pneumatika návrh síla 500 N [tahem] zdvih 200 čas 0.5 s tlak 6 bar [hmotnost 20] [sklon 90] [rezerva 30] [řada 15552|6432] [průměr 50] [vedené] [bezpečnost 5] [hadice 6 délka 2] [tlumení 20] [cykly 20/min] [graf]",
    en: "pneumatics design force 500 N [pull] stroke 200 time 0.5 s pressure 6 bar [mass 20] [angle 90] [reserve 30] [series 15552|6432] [diameter 50] [guided] [safety 5] [hose 6 length 2] [cushion 20] [cycles 20/min] [chart]",
    de: "pneumatik auslegung kraft 500 N [ziehend] hub 200 zeit 0.5 s druck 6 bar [masse 20] [neigung 90] [reserve 30] [reihe 15552|6432] [durchmesser 50] [geführt] [sicherheit 5] [schlauch 6 länge 2] [dämpfung 20] [zyklen 20/min] [diagramm]",
    desc: tr("návrh válce podle úlohy: průměr z řady ISO 15552 nebo ISO 6432 s rezervou síly, vzpěr pístnice, potřebné C rozvodiče, nastavení škrcení na zadaný čas, tlumení a spotřeba vzduchu; výsledek rovnou projde výpočtem v čase"),
  },
  {
    cmd: "pneumatika kroky A+ B+ [prodleva 0.2 s] B- A- tlak 6 bar rozvodič C 5 b 0.3 [škrcení 1] válec A 50/20 zdvih 200 válec B 32/12 zdvih 100 [vzdušník 5 l přívod C 2] [dovoleno 3 s] [graf]",
    en: "pneumatics steps A+ B+ [pause 0.2 s] B- A- pressure 6 bar valve C 5 b 0.3 [throttle 1] cylinder A 50/20 stroke 200 cylinder B 32/12 stroke 100 [tank 5 l supply C 2] [allowed 3 s] [chart]",
    de: "pneumatik schritte A+ B+ [pause 0.2 s] B- A- druck 6 bar ventil C 5 b 0.3 [drossel 1] zylinder A 50/20 hub 200 zylinder B 32/12 hub 100 [behälter 5 l zuluft C 2] [zulässig 3 s] [diagramm]",
    desc: tr("více válců za sebou: A+ vysune, A- zasune, A+&B+ najednou; každý krok začne po dojezdu předchozího. Údaje před prvním slovem válec platí pro všechny; výsledkem je doba kroků a cyklu, krokový diagram a nejnižší tlak zdroje"),
  },
];
