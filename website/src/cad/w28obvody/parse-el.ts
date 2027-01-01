/**
 * Vlna 28, LT28-05 – zápis elektroniky v příkazu `obvod …`: polovodiče, zesilovače, číslicové bloky, snímače a řídicí program.
 * Blok pozná podle slova za uzly (`H1 A B Y nand`, `Q1 C B E npn`), takže starší zápisy zůstávají, jak byly.
 */
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";
import { fold } from "../w28potrubi/units";
import { VT } from "./devices";
import { eng } from "./fmt";
import { CircuitError, type El, type Fn, type Program, type Test } from "./net";
import { hasUnit, isNumber, read, type Dim } from "./units";

type Part = "D" | "LED" | "Q" | "N" | "O" | "CMP" | "X" | "B";
type Word = "is" | "n" | "rs" | "c" | "max" | "zener" | "rz" | "beta" | "betar" | "ua" | "cbe" | "cbc" | "uth" | "k" | "lambda" | "ron" | "at" | "cgs" | "cgd" | "gain" | "lim" | "gbw" | "slew" | "ro" | "delay" | "mod" | "sample" | "sp" | "kp" | "ti" | "td" | "range" | "value";
const table = <T extends string>(rows: [T, ...string[]][]): Record<string, T> => Object.assign(Object.create(null) as Record<string, T>, Object.fromEntries(rows.flatMap(([k, ...w]) => w.map((x) => [fold(x), k]))));
const WORD = table<Word>([
  ["is", "is"], ["n", "n"], ["rs", "rs"], ["c", "c"], ["max", "max", "nejvýš"], ["zener", "zener", "zenerova"], ["rz", "rz"], ["beta", "beta", "hfe", "h21e"], ["betar", "betar"], ["ua", "ua", "early"],
  ["cbe", "cbe"], ["cbc", "cbc"], ["uth", "uth", "ugsth"], ["k", "k"], ["lambda", "lambda"], ["ron", "ron", "rds"], ["at", "při", "at", "bei"], ["cgs", "cgs"], ["cgd", "cgd"],
  ["gain", "zisk", "gain", "verstärkung"], ["lim", "mez", "limit", "grenze"], ["gbw", "gbw"], ["slew", "přeběh", "slew", "anstieg"], ["ro", "ro", "ri"], ["delay", "zpoždění", "delay", "verzögerung"],
  ["mod", "modulo"], ["sample", "vzorek", "sample", "abtastung"], ["sp", "žádaná", "setpoint", "sollwert"], ["kp", "kp"], ["ti", "ti"], ["td", "td"], ["range", "rozsah", "range", "bereich"], ["value", "hodnota", "value", "wert"],
]);
const FN = table<Fn>([
  ["and", "and"], ["or", "or"], ["nand", "nand"], ["nor", "nor"], ["xor", "xor"], ["xnor", "xnor"], ["not", "not", "inv"], ["buf", "buf"],
  ["dko", "dko", "dff"], ["jkko", "jkko", "jkff"], ["rsko", "rsko", "rsff"], ["tko", "tko", "tff"], ["count", "čítač", "counter", "zähler"],
  ["ton", "ton"], ["tof", "tof"], ["tp", "tp"], ["ad", "ad", "adc"], ["da", "da", "dac"], ["pid", "pid"], ["out", "výstup", "output", "ausgang"],
]);
const SEMI: Record<string, ["Q" | "N", 1 | -1]> = { npn: ["Q", 1], pnp: ["Q", -1], nmos: ["N", 1], pmos: ["N", -1] };
type Sensor = "loop" | "pt" | "ntc" | "strain" | "encoder";
const SENSOR = table<Sensor>([["loop", "4-20ma", "4..20ma"], ["pt", "pt100", "pt1000"], ["ntc", "ntc"], ["strain", "tenzo", "strain", "dms"], ["encoder", "enkodér", "encoder", "drehgeber"]]);
const PREFIX: Record<string, Part> = { D: "D", VD: "D", ZD: "D", DIODA: "D", LED: "LED", OZ: "O", OPA: "O", KOMP: "CMP", CMP: "CMP", H: "X", KO: "X", CT: "X", CS: "X", AD: "X", DA: "X", PID: "X", Y: "X", B: "B" };
/** uzly vstupů a výstupů bloku podle jejich počtu; null = špatný počet */
function ports(fn: Fn, n: string[]): { ins: string[]; outs: string[] } | null {
  const c = n.length;
  const cut = (k: number) => ({ ins: n.slice(0, k), outs: n.slice(k) });
  switch (fn) {
    case "and": case "or": case "nand": case "nor": case "xor": case "xnor": return c >= 3 ? cut(c - 1) : null;
    case "not": case "buf": case "ton": case "tof": case "tp": case "pid": return c === 2 ? cut(1) : null;
    case "dko": case "tko": case "rsko": return c === 3 || c === 4 ? cut(2) : null;
    case "jkko": return c === 4 || c === 5 ? cut(3) : null;
    case "count": return c >= 3 && c <= 18 ? cut(2) : null;
    case "ad": return c >= 1 && c <= 17 ? cut(1) : null;
    case "da": return c >= 2 && c <= 17 ? cut(c - 1) : null;
    case "out": return c === 1 ? cut(0) : null;
  }
}
const EXAMPLE: Record<string, () => string> = {
  D: () => tr("D1 A K, D1 A K 0,7 V 10 mA, nebo D1 K A zener 5,1 V 5 mA"), LED: () => tr("LED1 A K 2 V 20 mA"), Q: () => tr("Q1 C B E npn beta 100"), N: () => tr("M1 D G S nmos Uth 2 V K 0,5"),
  O: () => tr("OZ1 PLUS MINUS VYST zisk 1e5 mez 12 V"), CMP: () => tr("KOMP1 PLUS MINUS VYST mez 0 5 V"), B: () => tr("B1 A B pt100 80 °C | ntc 10k 3950 80 °C | 4-20mA rozsah 0 10 hodnota 4"),
  X: () => tr("H1 A B Y nand, KO1 D CLK Q QN dko, CT1 CLK R Q0 Q1 čítač, CS1 IN OUT ton 10 ms"),
  ad: () => tr("AD1 IN ad 10 bit 5 V vzorek 1 ms"), da: () => tr("DA1 D0 D1 D2 D3 OUT da 5 V"), pid: () => tr("PID1 MER AKCE pid žádaná 3 V Kp 2 Ti 10 ms mez 0 24 V vzorek 1 ms"), out: () => tr("Y1 OUT výstup 24 V"),
};
class Seg {
  i = 0;
  constructor(readonly w: string[], readonly name: string, readonly ex: string) {}
  bad(what: string, fix = tr("napiš {0}", EXAMPLE[this.ex]())): never {
    throw new CircuitError(this.name, what, fix);
  }
  get more(): boolean {
    return this.i < this.w.length;
  }
  key(): Word | undefined {
    const k = this.more ? WORD[fold(this.w[this.i])] : undefined;
    if (k) this.i++;
    return k;
  }
  num(what: string, d: Dim, ok: (n: number) => boolean = (n) => n > 0): number {
    const t = read(this.w, this.i, d);
    if (!t) return this.bad(this.more ? tr("{0}: místo „{1}“ čekám číslo", what, this.w[this.i]) : tr("chybí hodnota: {0}", what));
    if (t.unit) return this.bad(tr("{0}: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return this.bad(tr("{0} má neplatnou hodnotu {1}", what, this.w[this.i]));
    this.i = t.next;
    return t.v;
  }
  /** číslo v jednotce měřené veličiny (bar, mm…), kterou program nepřevádí */
  plain(what: string): number {
    const m = /^([+-]?\d+(?:[.,]\d+)?)(.*)$/.exec(this.w[this.i] ?? "");
    if (!m) return this.bad(tr("chybí hodnota: {0}", what));
    this.i++;
    const next = this.w[this.i];
    if (!m[2] && next !== undefined && !isNumber(next) && !WORD[fold(next)]) this.i++;
    return Number(m[1].replace(",", "."));
  }
  has(d: Dim): boolean {
    return hasUnit(this.w, this.i, d);
  }
  /** jedna mez ±U, nebo dolní a horní */
  limits(both: boolean): [number, number] {
    const a = this.num(tr("mez výstupu"), "V", () => true);
    const two = this.more && isNumber(this.w[this.i]) && (hasUnit(this.w, this.i, "V") || !/[a-z°%]/i.test(this.w[this.i]));
    const [lo, hi] = two ? [a, this.num(tr("mez výstupu"), "V", () => true)] : both ? [-Math.abs(a), Math.abs(a)] : [Math.min(0, a), Math.max(0, a)];
    if (!(hi > lo)) this.bad(tr("horní mez musí být větší než dolní"));
    return [lo, hi];
  }
  unknown(): never {
    return this.bad(tr("nerozumím „{0}“", this.w[this.i - 1] && WORD[fold(this.w[this.i - 1])] ? this.w[this.i - 1] : this.w[this.i]));
  }
}
const nonneg = (n: number) => n >= 0;
const cap = (name: string, a: string, b: string, c: number): El[] => (c ? [{ k: "C", name, a, b, c, v0: 0 }] : []);
const CAP = () => tr("kapacita");
/** mez proudu nebo ztráty za slovem max */
const most = (s: Seg, e: { imax?: number; pmax?: number }): void => void (s.has("W") ? (e.pmax = s.num(tr("dovolená ztráta"), "W")) : (e.imax = s.num(tr("dovolený proud"), "A")));

function diode(s: Seg, [a, b]: string[], led: boolean): El[] {
  const e: Extract<El, { k: "D" }> = { k: "D", name: s.name, a, b, is: 1e-14, n: led ? 2 : 1, rs: 0, ...(led ? { led } : {}) };
  let [u, i, rz, c, given] = [led ? 2 : 0, led ? 0.02 : 0.01, 10, 0, false];
  let uz = 0;
  let iz = 5e-3;
  while (s.more) {
    const k = s.key();
    if (k === "is") (e.is = s.num("Is", "A")), (given = true);
    else if (k === "n") e.n = s.num("n", "none", (x) => x >= 0.5 && x <= 10);
    else if (k === "rs") e.rs = s.num("Rs", "ohm", nonneg);
    else if (k === "c") c = s.num(CAP(), "F");
    else if (k === "max") most(s, e);
    else if (k === "rz") rz = s.num("Rz", "ohm");
    else if (k === "zener") {
      uz = s.num(tr("Zenerovo napětí"), "V");
      if (s.has("A")) iz = s.num(tr("proud"), "A");
    } else if (!k && s.has("V")) u = s.num(tr("napětí v propustném směru"), "V");
    else if (!k && s.has("A")) i = s.num(tr("proud"), "A");
    else s.unknown();
  }
  if (u && !given) {
    const v = u - i * e.rs;
    if (!(v > 0.02)) s.bad(tr("odpor Rs sebere celé napětí diody"));
    e.is = i / (Math.exp(v / (e.n * VT)) - 1);
  }
  if (!(e.is > 1e-60)) s.bad(tr("napětí diody je na zadané n moc velké"), tr("zadej větší n, třeba n 2 až 4"));
  if (uz) e.bv = { v: uz, i: iz, r: rz };
  return [e, ...cap(`${s.name}.C`, a, b, c)];
}
function transistor(s: Seg, [a, b, c]: string[], kind: "Q" | "N", pol: 1 | -1): El[] {
  const caps: [string, string, string, number][] = [];
  const lim: { imax?: number; pmax?: number } = {};
  if (kind === "Q") {
    const e: Extract<El, { k: "Q" }> = { k: "Q", name: s.name, a, b, c, pol, is: 1e-14, bf: 100, br: 1, va: Infinity };
    while (s.more) {
      const k = s.key();
      if (k === "beta") e.bf = s.num("beta", "none");
      else if (k === "betar") e.br = s.num("betaR", "none");
      else if (k === "is") e.is = s.num("Is", "A");
      else if (k === "ua") e.va = s.num(tr("Earlyho napětí"), "V");
      else if (k === "cbe") caps.push(["Cbe", b, c, s.num(CAP(), "F")]);
      else if (k === "cbc") caps.push(["Cbc", b, a, s.num(CAP(), "F")]);
      else if (k === "max") most(s, lim);
      else s.unknown();
    }
    return [{ ...e, ...lim }, ...caps.flatMap(([n, x, y, v]) => cap(`${s.name}.${n}`, x, y, v))];
  }
  let [vth, kp, lam, ron, at] = [NaN, 0, 0, 0, 10];
  while (s.more) {
    const k = s.key();
    if (k === "uth") vth = Math.abs(s.num("Uth", "V", () => true));
    else if (k === "k") kp = s.num("K", "gm");
    else if (k === "lambda") lam = s.num("lambda", "none", nonneg);
    else if (k === "ron") ron = s.num("Ron", "ohm");
    else if (k === "at") at = Math.abs(s.num("Ugs", "V", () => true));
    else if (k === "cgs") caps.push(["Cgs", b, c, s.num(CAP(), "F")]);
    else if (k === "cgd") caps.push(["Cgd", b, a, s.num(CAP(), "F")]);
    else if (k === "max") most(s, lim);
    else s.unknown();
  }
  if (Number.isNaN(vth)) s.bad(tr("chybí hodnota: {0}", "Uth"));
  if (!kp && ron && at > vth) kp = 1 / (ron * (at - vth));
  if (!kp) s.bad(tr("chybí strmost K, nebo odpor v sepnutém stavu (Ron 0,1 při 10 V)"));
  return [{ k: "N", name: s.name, a, b, c, pol, vth, kp, lam, ...lim }, ...caps.flatMap(([n, x, y, v]) => cap(`${s.name}.${n}`, x, y, v))];
}
function amplifier(s: Seg, [a, b, c]: string[], cmp: boolean): El[] {
  const e: Extract<El, { k: "O" }> = { k: "O", name: s.name, a, b, c, gain: 1e5, lo: cmp ? 0 : -12, hi: cmp ? 5 : 12, gbw: cmp ? 1e8 : 1e6, sr: cmp ? 1e8 : 5e5, ro: 0, ...(cmp ? { cmp } : {}) };
  while (s.more) {
    const k = s.key();
    if (k === "gain") e.gain = s.num(tr("zisk"), "none", (x) => x >= 10 && x <= 1e8);
    else if (k === "lim") [e.lo, e.hi] = s.limits(!cmp);
    else if (k === "gbw") e.gbw = s.num("GBW", "Hz");
    else if (k === "slew") e.sr = s.num(tr("rychlost přeběhu"), "slew");
    else if (k === "ro") e.ro = s.num("Ro", "ohm", nonneg);
    else s.unknown();
  }
  return [e];
}
function logic(s: Seg, nodes: string[], fn: Fn): El[] {
  const p = ports(fn, nodes);
  if (!p) return s.bad(tr("blok {0}: počet uzlů {1} nesedí", fn.toUpperCase(), nodes.length));
  const analog = fn === "pid" || fn === "out" || fn === "da";
  const e: Extract<El, { k: "X" }> = { k: "X", name: s.name, a: p.outs[0] ?? p.ins[0], b: "", fn, ...p, lo: 0, hi: 5, tp: 1e-8, ro: analog ? 0 : 50 };
  if (fn === "pid") e.pid = { sp: NaN, kp: NaN, ti: 0, td: 0 };
  if (fn === "pid" || fn === "ad") e.ts = 1e-3;
  if (fn === "ad") e.bits = p.outs.length || 10;
  while (s.more) {
    const k = s.key();
    if (k === "lim") [e.lo, e.hi] = s.limits(false);
    else if (k === "delay") e.tp = s.num(tr("zpoždění"), "s");
    else if (k === "ro") e.ro = s.num("Ro", "ohm", nonneg);
    else if (k === "mod" && fn === "count") e.mod = s.num("modulo", "none", (x) => Number.isInteger(x) && x >= 2 && x <= 2 ** p.outs.length);
    else if (k === "sample" && e.ts) e.ts = s.num(tr("vzorek"), "s");
    else if (e.pid && k === "sp") e.pid.sp = isNumber(s.w[s.i]) ? s.num(tr("žádaná hodnota"), "V", () => true) : (s.w[s.i++] ?? s.bad(tr("chybí hodnota: {0}", tr("žádaná hodnota")))).toUpperCase();
    else if (e.pid && k === "kp") e.pid.kp = s.num("Kp", "none", (x) => x !== 0);
    else if (e.pid && k === "ti") e.pid.ti = s.num("Ti", "s", nonneg);
    else if (e.pid && k === "td") e.pid.td = s.num("Td", "s", nonneg);
    else if (!k && s.has("bit") && (fn === "ad" || fn === "out")) e.bits = s.num(tr("počet bitů"), "bit", (x) => Number.isInteger(x) && x >= 1 && x <= 24);
    else if (!k && s.has("s") && (fn === "ton" || fn === "tof" || fn === "tp")) e.time = s.num(tr("čas"), "s");
    else if (!k && isNumber(s.w[s.i])) [e.lo, e.hi] = s.limits(false);
    else s.unknown();
  }
  if ((fn === "ton" || fn === "tof" || fn === "tp") && !e.time) s.bad(tr("chybí čas časovače"));
  if (fn === "ad" && p.outs.length && e.bits !== p.outs.length) s.bad(tr("převodník má {0} výstupů, ale {1} bitů", p.outs.length, e.bits!));
  if (e.pid && (Number.isNaN(e.pid.kp) || Number.isNaN(e.pid.sp))) s.bad(tr("chybí hodnota: {0}", Number.isNaN(e.pid.kp) ? "Kp" : tr("žádaná hodnota")));
  if (typeof e.pid?.sp === "string") e.ins = [...e.ins, e.pid.sp];
  return [e];
}
/** odpor platinového teploměru podle Callendarovy–Van Dusenovy rovnice (součinitele IEC 60751) */
export const platinum = (r0: number, t: number): number => r0 * (1 + 3.9083e-3 * t - 5.775e-7 * t * t + (t < 0 ? -4.183e-12 * (t - 100) * t ** 3 : 0));
function sensor(s: Seg, n: string[], k: Sensor, word: string, info: string[]): El[] {
  const need = { loop: [2], pt: [2], ntc: [2], strain: [4], encoder: [2, 3] }[k];
  if (!need.includes(n.length)) return s.bad(tr("čekám {0} uzly, je jich {1}", need[0], n.length));
  const { name } = s;
  const [a, b] = n;
  const any = () => true;
  if (k === "pt" || k === "ntc") {
    const r0 = k === "pt" ? Number(/\d+$/.exec(word)![0]) : s.num("R25", "ohm");
    const B = k === "ntc" ? s.num("B", "none", (x) => x > 500 && x < 20_000) : 0;
    const t = s.num(tr("teplota"), "C", k === "pt" ? (x) => x >= -200 && x <= 850 : (x) => x > -60 && x < 300);
    const r = k === "pt" ? platinum(r0, t) : r0 * Math.exp(B * (1 / (t + 273.15) - 1 / 298.15));
    info.push(tr("snímač {0}: {1} → {2}", name, `${n3(t)} °C`, eng(r, "Ω")));
    return [{ k: "R", name, a, b, r }];
  }
  if (k === "loop") {
    let [lo, hi, v] = [0, 100, NaN];
    while (s.more) {
      const w = s.key();
      if (w === "range") (lo = s.plain(tr("rozsah snímače"))), (hi = s.plain(tr("rozsah snímače")));
      else if (w === "value") v = s.plain(tr("hodnota"));
      else s.unknown();
    }
    if (Number.isNaN(v)) s.bad(tr("chybí hodnota: {0}", tr("hodnota")));
    if (hi === lo || (v - lo) / (hi - lo) < 0 || (v - lo) / (hi - lo) > 1) s.bad(tr("hodnota {0} je mimo rozsah {1} až {2}", v, lo, hi));
    const i = 4e-3 + (16e-3 * (v - lo)) / (hi - lo);
    info.push(tr("snímač {0}: {1} → {2}", name, n3(v), eng(i, "A")));
    // proud teče snímačem z prvního uzlu do druhého
    return [{ k: "I", name, a: b, b: a, src: { k: "dc", v: i } }];
  }
  if (k === "strain") {
    const r = s.num("R", "ohm");
    const q = s.num(tr("citlivost [mV/V]"), "mvv");
    const load = s.num(tr("zatížení"), "pct", any) / 100;
    const x = q * load;
    info.push(tr("snímač {0}: {1} → {2}", name, `${n3(load * 100)} %`, `${n3(x * 1e3)} mV/V`));
    const arm = (i: number, p: string, m: string, d: number): El => ({ k: "R", name: `${name}.${i}`, a: p, b: m, r: r * (1 + d) });
    return [arm(1, n[0], n[2], -x), arm(2, n[2], n[1], x), arm(3, n[0], n[3], x), arm(4, n[3], n[1], -x)];
  }
  const imp = s.num(tr("impulzů na otáčku"), "none");
  const w = s.num(tr("otáčky"), "rad");
  const v = s.more ? s.num(tr("napětí"), "V") : 5;
  const f = (imp * w) / (2 * Math.PI);
  info.push(tr("snímač {0}: {1} → {2}", name, `${n3((w * 30) / Math.PI)} 1/min`, eng(f, "Hz")));
  const out = (c: string, at: string, t0: number): El => ({ k: "U", name: `${name}.${c}`, a: at, b: n[2] ?? "0", src: { k: "rect", v, f, duty: 0.5, t0 }, r: 100, l: 0 });
  return [out("A", a, 0), out("B", b, 0.25 / f)];
}

/** prvek elektroniky, nebo null, když to je jiný zápis */
export function electronic(w: string[], info: string[]): El[] | null {
  const name = w[0].toUpperCase();
  const p = /^\p{L}+/u.exec(name)?.[0] ?? "";
  const part = Object.hasOwn(PREFIX, p) ? PREFIX[p] : undefined;
  const done = (s: Seg, e: El[]): El[] => (s.more ? s.unknown() : e);
  const nodesAt = (k: number) => w.slice(1, k).map((x) => x.toUpperCase());
  /** tři uzly v jednom vývodu (A,B,C) udělají tři součástky */
  const many = (n: string[], rest: string[], ex: string, make: (s: Seg, n: string[]) => El[]): El[] => {
    const lists = n.map((x) => x.split(","));
    const c = Math.max(...lists.map((x) => x.length));
    if (lists.some((x) => (x.length !== 1 && x.length !== c) || x.some((y) => !y))) throw new CircuitError(name, tr("seznamy uzlů nejsou stejně dlouhé"), tr("napiš třeba: {0} L1,L2,L3 A,B,C …", name));
    return Array.from({ length: c }, (_, i) => {
      const s = new Seg([...rest], c > 1 ? `${name}.${i + 1}` : name, ex);
      return done(s, make(s, lists.map((x) => x[x.length === 1 ? 0 : i])));
    }).flat();
  };
  const semi = w.findIndex((x, i) => i >= 2 && Object.hasOwn(SEMI, x.toLowerCase()));
  if (semi > 0 && ["Q", "T", "VT", "M", "TR"].includes(p)) {
    const [kind, pol] = SEMI[w[semi].toLowerCase()];
    if (semi !== 4) throw new CircuitError(name, tr("čekám {0} uzly, je jich {1}", 3, semi - 1), tr("napiš {0}", EXAMPLE[kind]()));
    return many(nodesAt(4), w.slice(5), kind, (s, n) => transistor(s, n, kind, pol));
  }
  if (!part) return null;
  if (part === "X") {
    const at = w.findIndex((x, i) => i >= 2 && FN[fold(x)] !== undefined);
    if (at < 0) {
      if (p !== "H" && p !== "PID" && p !== "Y" && p !== "AD" && p !== "DA") return null; // KO, CT, CS smí být i starší prvek
      throw new CircuitError(name, tr("chybí druh bloku"), tr("napiš {0}", EXAMPLE[p === "H" ? "X" : p === "Y" ? "out" : p.toLowerCase()]()));
    }
    const fn = FN[fold(w[at])];
    const s = new Seg(w.slice(at + 1), name, Object.hasOwn(EXAMPLE, fn) ? fn : "X");
    return done(s, logic(s, nodesAt(at), fn));
  }
  if (part === "B") {
    const at = w.findIndex((x, i) => i >= 2 && SENSOR[fold(x)] !== undefined);
    if (at < 0) throw new CircuitError(name, tr("chybí druh snímače"), tr("napiš {0}", EXAMPLE.B()));
    const s = new Seg(w.slice(at + 1), name, "B");
    return done(s, sensor(s, nodesAt(at), SENSOR[fold(w[at])], fold(w[at]), info));
  }
  const count = part === "D" || part === "LED" ? 2 : 3;
  const n = nodesAt(count + 1);
  if (n.length < count) throw new CircuitError(name, tr("čekám {0} uzly, je jich {1}", count, n.length), tr("napiš {0}", EXAMPLE[part]()));
  return many(n, w.slice(count + 1), part, (s, x) => (part === "D" || part === "LED" ? diode(s, x, part === "LED") : amplifier(s, x, part === "CMP")));
}

/** `stav KLID Y1=0 Y2=5` */
export function stateSeg(w: string[], p: Program): void {
  const name = (w[1] ?? "").toUpperCase();
  const ex = tr("napiš třeba: stav KLID Y1=0");
  if (!name) throw new CircuitError(w[0], tr("chybí jméno stavu"), ex);
  if (p.states.some((s) => s.name === name)) throw new CircuitError(`${w[0]} ${name}`, tr("stav je zadaný dvakrát"), ex);
  const set = w.slice(2).join(" ").replace(/\s*=\s*/g, "=").split(/[\s,]+(?=[\p{L}]\w*=)/u).filter(Boolean).map((x): [string, number] => {
    const [n, v] = x.split("=");
    const t = read((v ?? "").trim().split(/\s+/), 0, "V");
    if (!t || t.unit || !Number.isFinite(t.v)) throw new CircuitError(`${w[0]} ${name}`, tr("nerozumím „{0}“", x), ex);
    return [n.toUpperCase(), t.v];
  });
  p.states.push({ name, set });
}
/** `přechod KLID BEH když U(A) > 3 V a t > 10 ms nebo AD1 >= 512` */
export function moveSeg(w: string[], p: Program): void {
  const ex = tr("napiš třeba: přechod KLID BEH když U(A) > 3 a t > 10 ms");
  const where = w.slice(0, 3).join(" ");
  if (w.length < 5 || !["kdyz", "if", "when", "wenn"].includes(fold(w[3]))) throw new CircuitError(where, tr("čekám dva stavy a podmínku"), ex);
  const when = w.slice(4).join(" ").split(/\s+(?:nebo|or|oder)\s+/).map((any) => any.split(/\s+(?:a|and|und)\s+/).map((c): Test => {
    const m = /^(?:U\(\s*([^)\s]+)\s*\)|([^\s<>=]+))\s*(<=|>=|<|>|=)\s*(.+)$/iu.exec(c.trim());
    const of = (m?.[1] ?? m?.[2] ?? "").toUpperCase();
    const v = m && read(m[4].trim().split(/\s+/), 0, of === "T" ? "s" : "V");
    if (!m || !v || v.unit || !Number.isFinite(v.v) || v.next !== m[4].trim().split(/\s+/).length) throw new CircuitError(where, tr("nerozumím podmínce „{0}“", c), ex);
    return { of: of === "T" && !m[1] ? "t" : of, op: m[3] as Test["op"], v: v.v };
  }));
  p.moves.push({ from: w[1].toUpperCase(), to: w[2].toUpperCase(), when });
}
/** program odkazuje jen na to, co v obvodu je */
export function checkProgram(p: Program, els: readonly El[], nodes: ReadonlySet<string>): void {
  const where = tr("program");
  if (!p.states.length) throw new CircuitError(where, tr("nemá žádný stav"), tr("napiš třeba: stav KLID Y1=0"));
  const outs = els.filter((e) => e.k === "X" && e.fn === "out").map((e) => e.name);
  for (const s of p.states) for (const [n] of s.set) if (!outs.includes(n)) throw new CircuitError(`${where}, ${s.name}`, tr("výstup {0} v obvodu není", n), tr("napiš {0}", tr("Y1 OUT výstup 24 V").replace("Y1", n)));
  for (const m of p.moves) {
    for (const s of [m.from, m.to]) if (!p.states.some((x) => x.name === s)) throw new CircuitError(where, tr("stav {0} není zadaný", s), tr("napiš třeba: stav {0} Y1=0", s));
    for (const c of m.when.flat()) if (c.of !== "t" && !nodes.has(c.of) && !els.some((e) => e.k === "X" && e.fn === "ad" && e.name === c.of)) throw new CircuitError(`${where}, ${m.from} → ${m.to}`, tr("{0} v obvodu není", c.of), tr("v podmínce smí být uzel, převodník AD a t (čas ve stavu)"));
  }
}
