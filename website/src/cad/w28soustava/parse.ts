/**
 * Vlna 28, LT28-06 – příkaz `soustava …` (EN `system`, DE `system`): prvky oddělené středníkem, každý `jméno = druh údaje`.
 *
 *   soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; F = síla M u; čas 2 s; cíl M.x 100 mm ±2 % do 1 s
 *   soustava w = skok 1500 ot/min; e = w - M.v; u = pid e P 0.2 I 10 meze -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u; čas 0.5 s
 *
 * Signál se bere jménem prvku; u tělesa s tečkou: M.x poloha, M.v rychlost, M.a zrychlení, V.pa tlak za pístem, M.i proud motoru.
 */
import { tr } from "../i18n";
import { parseHydroLine } from "../w28hydro/parse";
import { CircuitError, type Net } from "../w28obvody/net";
import { parseCircuitLine } from "../w28obvody/parse";
import { parsePneuLine } from "../w28pneu/parse";
import { fold } from "../w28potrubi/units";
import { dimOf } from "./blocks";
import { id, moveDim, SysError, type Arg, type BodyEl, type Bound, type Dim, type El, type Goal, type Jump, type Near, type SignalEl, type Sys, pullDim } from "./model";
import { isNum, readNum, signalDim, unitKind, type Kind } from "./units";
import { optOf, wordOf, type Opt, type Word } from "./words";

export type SystemCmd = { k: "run"; sys: Sys; chart: boolean; scheme: boolean; /** co doplnil program */ notes: string[] };
const HEAD = new Set(["soustava", "system"]);
const NAME = /^\p{L}[\p{L}\d_]*$/u;
const REF = /^-?\p{L}[\p{L}\d_]*(\.[\p{L}\d_.]+)?$/u;

export const systemUsage = (): string =>
  tr("soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; F = síla M u; čas 2 s; [cíl M.x 100 mm ±2 % do 1 s]; [graf] – každý prvek je jméno = druh a údaje, oddělují se středníkem");

class Seg {
  i: number;
  constructor(readonly w: string[], from: number, readonly who: string, readonly sample: string) {
    this.i = from;
  }
  bad(what: string, fix = tr("napiš třeba: {0}", this.sample)): never {
    throw new SysError(this.who, what, fix);
  }
  get more(): boolean {
    return this.i < this.w.length;
  }
  opt(): Opt | undefined {
    return optOf(this.w[this.i]);
  }
  /** další slovo je tahle volba → přečte ho */
  take(o: Opt): boolean {
    if (this.opt() !== o) return false;
    this.i++;
    return true;
  }
  unknown(): never {
    return this.bad(tr("nerozumím „{0}“", this.w[this.i] ?? ""));
  }
  /** číslo; `kinds` = jaké jednotky smí mít, `bare` = násobek, když jednotka chybí */
  num(what: string, kinds: readonly Kind[], ok: (v: number) => boolean = () => true, bare = 1): number {
    const r = readNum(this.w, this.i);
    if (!r) return this.bad(this.more ? tr("{0}: místo „{1}“ čekám číslo", what, this.w[this.i]) : tr("chybí hodnota: {0}", what));
    if (r.bad) return this.bad(tr("{0}: jednotku „{1}“ neznám", what, r.bad));
    if (r.kind && !kinds.includes(r.kind)) return this.bad(tr("{0}: jednotka {1} sem nepatří", what, this.w[r.next - 1].replace(/^[-+\d.,e]+/i, "") || this.w[r.next - 1]));
    const v = r.kind ? r.v : r.v * bare;
    if (!Number.isFinite(v) || !ok(v)) return this.bad(tr("{0} má neplatnou hodnotu {1}", what, this.w[this.i]));
    this.i = r.next;
    return v;
  }
  /** hodnota signálu s libovolnou jednotkou */
  value(what: string): { v: number; dim: Dim } {
    const r = readNum(this.w, this.i);
    if (!r) return this.bad(this.more ? tr("{0}: místo „{1}“ čekám číslo", what, this.w[this.i]) : tr("chybí hodnota: {0}", what));
    if (r.bad) return this.bad(tr("{0}: jednotku „{1}“ neznám", what, r.bad));
    if (!Number.isFinite(r.v)) return this.bad(tr("{0} má neplatnou hodnotu {1}", what, this.w[this.i]));
    this.i = r.next;
    const k = r.kind;
    return { v: r.v, dim: signalDim(k) };
  }
  ref(what = tr("signál")): string {
    const t = this.w[this.i];
    if (t === undefined) return this.bad(tr("chybí {0}", what));
    if (isNum(t) || !REF.test(t) || t[0] === "-") return this.bad(tr("{0}: místo „{1}“ čekám jméno prvku", what, t));
    this.i++;
    return t;
  }
  arg(what: string, kinds?: readonly Kind[]): Arg {
    if (!isNum(this.w[this.i])) return this.ref(what);
    return kinds ? this.num(what, kinds) : this.value(what).v;
  }
  list(what: string): number[] {
    const out: number[] = [];
    while (isNum(this.w[this.i])) out.push(this.value(what).v);
    return out;
  }
  end(): void {
    if (this.more) this.unknown();
  }
}
const pos = (v: number) => v > 0;
const nonneg = (v: number) => v >= 0;
const DEG = Math.PI / 180;
const samples = (): Record<Word, string> => {
  return {
    const: tr("w = konst 5 bar"), step: tr("w = skok 100 mm v 0.1 s"), ramp: tr("w = rampa 100 mm za 0.5 s"), sine: tr("w = sinus 10 mm 2 Hz"), series: tr("w = průběh 0:0 1:50 2:0 mm"), input: tr("w = vstup 0 mm"),
    sum: tr("e = w - M.x"), mul: tr("y = součin a b"), div: tr("y = podíl a b"), gain: tr("y = zesílení u 5"), abs: "y = abs u", sqrt: tr("y = odmocnina u"), sin: "y = sin u", cos: "y = cos u", square: tr("y = mocnina u"),
    int: tr("y = integrál u"), der: tr("y = derivace u filtr 5 ms"), tf: tr("y = přenos u 1 3 / 1 3 2"), lag: tr("y = filtr u 50 ms"), pt2: tr("y = kmitavý u 5 Hz útlum 0.7"), limit: tr("y = omezení u -10 10"), slew: tr("y = strmost u 50 mm/s"),
    dead: tr("y = necitlivost u 0.5"), play: tr("y = vůle u 0.5 mm"), delay: tr("y = zpoždění u 20 ms"), relay: tr("y = relé e 1 -1 [výstup 24 0]"), table: tr("y = tabulka u 0:0 1:10 2:15"), map: tr("y = mapa a b x 0 1 y 0 1 z 0 4 8 20"),
    more: tr("y = M.x > 50 mm"), less: tr("y = M.x < 50 mm"), and: tr("y = zároveň a b"), or: tr("y = nebo a b"), not: tr("y = ne a"), switch: tr("y = přepínač a 5 b"), latch: tr("y = paměť a b"), timer: tr("y = časovač a 0.5 s"),
    states: tr("y = stavy 0>1 a 1>2 po 0.5 s 2>0 b"), pid: tr("u = pid e P 100 I 20 D 5 meze -10 10"), hold: tr("y = vzorek u 10 ms"), ztf: tr("y = číslicový u 0.5 / 1 -0.5 vzorek 10 ms"),
    mass: tr("M = hmota 5 kg tření 20 N dorazy 0 300 mm"), rotor: tr("R = setrvačník 0.01 kgm2"), gear: tr("P = převod M 10 setrvačnost 0.02 kgm2"), screw: tr("S = šroub M stoupání 5 mm hmota 40 kg"), pinion: tr("P = pastorek M poloměr 30 mm hmota 40 kg"),
    lever: tr("K = páka V rameno 80 mm setrvačnost 0.5 kgm2"), spring: tr("K = pružina M 800 N/m"), damper: tr("B = tlumič M 8 Ns/m"), stopper: tr("D = doraz M nad 100 mm tuhost 1e6 N/m"), force: tr("F = síla M 40 N"), torque: tr("Z = moment M -0.1 Nm"),
    motor: tr("M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u"), circuit: tr("O = obvod U1 A 0 = u | R1 A B 0.5 | M1 B 0 dc R 0.5 L 1 mH k 0.05 J 1e-4"),
    hydro: tr("V = hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar hmotnost 500 řízení u"), pneu: tr("V = pneumatika válec 32/12 zdvih 200 tlak 6 bar rozvodič C 2 b 0.3 hmotnost 5 řízení u"),
  };
};
export const sampleOf = (w: Word): string => samples()[w];

/** součty a součiny bez klíčového slova: `w - M.x + 0.5`, `3 * u`, `a * b`, `M.x > 50 mm` */
function infix(name: string, w: readonly string[], s: Seg): El[] | null {
  if (w.length === 1 && REF.test(w[0]) && w[0][0] !== "-") return [{ name, k: "gain", in: w[0], K: 1, off: 0 }];
  const cmp = w.findIndex((t) => t === ">" || t === "<");
  if (cmp === 1) {
    s.i = 2;
    const b = isNum(w[2]) ? s.value(name) : { v: s.ref(), dim: "" as Dim };
    s.end();
    return [{ name, k: "cmp", a: w[0], op: w[1] as ">" | "<", b: b.v, ...(b.dim ? { dim: b.dim } : {}) }];
  }
  if (w.length === 3 && w[1] === "*") {
    const [a, b] = [w[0], w[2]];
    if (isNum(a) && REF.test(b)) return [{ name, k: "gain", in: b, K: readNum(w, 0)!.v, off: 0 }];
    if (isNum(b) && REF.test(a)) return [{ name, k: "gain", in: a, K: readNum(w, 2)!.v, off: 0 }];
    if (REF.test(a) && REF.test(b)) return [{ name, k: "mul", in: [a, b] }];
  }
  if (!w.some((t, i) => i > 0 && /^[-+]/.test(t))) return null;
  const all: { s: Arg; m: 1 | -1; dim?: Dim }[] = [];
  s.i = 0;
  while (s.more) {
    let m: 1 | -1 = 1;
    if (w[s.i] === "-" || w[s.i] === "+") m = w[s.i++] === "-" ? -1 : 1;
    else if (/^[-+]\p{L}/u.test(w[s.i] ?? "")) (m = w[s.i][0] === "-" ? -1 : 1), (s.w[s.i] = w[s.i].slice(1));
    else if (all.length && !/^[-+]/.test(w[s.i])) return s.unknown();
    all.push({ ...operand(s, name), m });
  }
  return [{ name, k: "sum", in: all }];
}

/** jméno, nebo číslo i s rozměrem jednotky */
function operand(s: Seg, what: string): { s: Arg; dim?: Dim } {
  if (!isNum(s.w[s.i])) return { s: s.ref(what) };
  const r = s.value(what);
  return { s: r.v, ...(r.dim ? { dim: r.dim } : {}) };
}
type Ctx = { notes: string[]; plants: Map<string, string> };
function element(name: string, kind: Word, s: Seg, c: Ctx): El[] {
  const one = (e: SignalEl): El[] => [{ name, ...e }];
  const t0 = () => (s.take("at") ? s.num(tr("čas"), ["s"], nonneg) : 0);
  switch (kind) {
    case "const": case "input": return one(kind === "const" ? { k: "const", ...s.value(tr("hodnota")) } : { k: "input", ...s.value(tr("hodnota")) });
    case "step": {
      const a = s.value(tr("hodnota"));
      let [from, t] = [0, 0];
      while (s.more) {
        if (s.opt() === "at") t = t0();
        else if (s.take("from")) from = s.value(tr("hodnota před skokem")).v;
        else s.unknown();
      }
      return one({ k: "step", v: a.v, dim: a.dim, from, t });
    }
    case "ramp": {
      const a = s.value(tr("hodnota"));
      let [from, t, T] = [0, 0, 0];
      while (s.more) {
        if (s.opt() === "at") t = t0();
        else if (s.take("from")) from = s.value(tr("hodnota na začátku")).v;
        else if (s.take("per")) T = s.num(tr("doba rampy"), ["s"], pos);
        else s.unknown();
      }
      if (!T) s.bad(tr("chybí doba rampy"));
      return one({ k: "ramp", v: a.v, dim: a.dim, from, t, T });
    }
    case "sine": {
      const a = s.value(tr("amplituda"));
      const f = s.num(tr("kmitočet"), ["Hz"], pos);
      let [off, ph] = [0, 0];
      while (s.more) {
        if (s.take("offset")) off = s.value(tr("posun")).v;
        else if (s.take("phase")) ph = s.num(tr("fáze"), ["rad"], undefined, DEG);
        else s.unknown();
      }
      return one({ k: "sine", a: a.v, dim: a.dim, f, off, ph });
    }
    case "series": case "table": {
      const src = kind === "table" ? s.ref() : "";
      const pts: [number, number][] = [];
      // jednotka hned za vstupem platí pro hodnoty vlevo od dvojtečky
      const ux = kind === "table" ? unitKind(s.w[s.i]) : undefined;
      if (ux) s.i++;
      for (; /:/.test(s.w[s.i] ?? ""); s.i++) {
        const p = s.w[s.i].split(":");
        const [x, y] = p.map((q) => readNum([q], 0)?.v ?? NaN);
        if (p.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) s.unknown();
        if (pts.length && !(kind === "table" ? x > pts[pts.length - 1][0] : x >= pts[pts.length - 1][0])) s.bad(tr("hodnoty vlevo od dvojtečky musí růst"));
        pts.push([x, y]);
      }
      if (pts.length < 2) s.bad(tr("chybí body tabulky, aspoň dva"));
      const u = unitKind(s.w[s.i]);
      if (u) s.i++;
      const k = u?.[0] ?? 1;
      const dim = signalDim(u?.[1]);
      if (kind === "table") {
        const xdim = signalDim(ux?.[1]);
        return one({ k: "table", in: src, pts: pts.map(([x, y]) => [x * (ux?.[0] ?? 1), y * k]), ...(xdim ? { xdim } : {}), ...(dim ? { dim } : {}) });
      }
      if (pts[0][0] < 0) s.bad(tr("čas nemůže být záporný"));
      return one({ k: "series", pts: pts.map(([x, y]) => [x, y * k]), dim });
    }
    case "sum": {
      const all: { s: Arg; m: 1 | -1; dim?: Dim }[] = [];
      while (s.more) {
        const neg = /^-\p{L}/u.test(s.w[s.i]);
        if (neg) s.w[s.i] = s.w[s.i].slice(1);
        all.push({ ...operand(s, tr("signál")), m: neg ? -1 : 1 });
      }
      if (!all.length) s.bad(tr("chybí {0}", tr("signál")));
      return one({ k: "sum", in: all });
    }
    case "mul": {
      const all: Arg[] = [];
      while (s.more) all.push(s.arg(tr("signál")));
      if (all.length < 2) s.bad(tr("čekám aspoň dva signály"));
      return one({ k: "mul", in: all });
    }
    case "div": return one({ k: "div", a: s.arg(tr("dělenec")), b: s.arg(tr("dělitel")) });
    case "gain": {
      const from = s.ref();
      const K = s.value(tr("zesílení")).v;
      return one({ k: "gain", in: from, K, off: s.take("offset") ? s.value(tr("posun")).v : 0 });
    }
    case "abs": case "sqrt": case "sin": case "cos": case "square": return one({ k: "func", f: kind, in: s.ref() });
    case "int": {
      const from = s.ref();
      let [y0, lo, hi] = [0, -Infinity, Infinity];
      while (s.more) {
        if (s.take("init")) y0 = s.value(tr("počátek")).v;
        else if (s.take("limits")) [lo, hi] = bounds(s);
        else s.unknown();
      }
      if (y0 < lo || y0 > hi) s.bad(tr("počátek leží mimo meze"));
      return one({ k: "int", in: from, y0, lo, hi });
    }
    case "der": {
      const from = s.ref();
      if (!s.take("filter")) s.bad(tr("derivace potřebuje filtr, jinak by skok dal nekonečno"));
      return one({ k: "der", in: from, T: s.num(tr("časová konstanta filtru"), ["s"], pos) });
    }
    case "tf": case "ztf": {
      const from = s.ref();
      const num = s.list(tr("čitatel"));
      if (s.w[s.i] !== "/") s.bad(tr("mezi čitatelem a jmenovatelem chybí lomítko"));
      s.i++;
      const den = s.list(tr("jmenovatel"));
      if (!num.length || !den.length || !den[0]) s.bad(tr("chybí čísla čitatele nebo jmenovatele, první číslo jmenovatele nesmí být nula"));
      if (kind === "ztf") {
        if (!s.take("sample")) s.bad(tr("chybí perioda vzorkování"));
        return one({ k: "ztf", in: from, num, den, Ts: s.num(tr("perioda vzorkování"), ["s"], pos) });
      }
      while (num.length > 1 && !num[0]) num.shift();
      if (num.length > den.length) s.bad(tr("čitatel má vyšší řád než jmenovatel, takový přenos nejde postavit"));
      return one({ k: "tf", in: from, num, den });
    }
    case "lag": {
      const from = s.ref();
      const T = s.num(tr("časová konstanta"), ["s"], pos);
      return one({ k: "tf", in: from, num: [s.take("gain") ? s.value(tr("zesílení")).v : 1], den: [T, 1] });
    }
    case "pt2": {
      const from = s.ref();
      const w = 2 * Math.PI * s.num(tr("vlastní kmitočet"), ["Hz"], pos);
      let [z, K] = [NaN, 1];
      while (s.more) {
        if (s.take("damping")) z = s.num(tr("poměrný útlum"), ["%"], nonneg);
        else if (s.take("gain")) K = s.value(tr("zesílení")).v;
        else s.unknown();
      }
      if (!Number.isFinite(z)) s.bad(tr("chybí poměrný útlum"));
      return one({ k: "tf", in: from, num: [K * w * w], den: [1, 2 * z * w, w * w] });
    }
    case "limit": {
      const from = s.ref();
      const [lo, hi] = bounds(s);
      return one({ k: "limit", in: from, lo, hi });
    }
    case "slew": return one({ k: "slew", in: s.ref(), rate: valued(s, tr("největší změna za sekundu"), pos) });
    case "dead": return one({ k: "dead", in: s.ref(), d: valued(s, tr("pásmo necitlivosti"), nonneg) });
    case "play": return one({ k: "play", in: s.ref(), d: valued(s, tr("vůle"), pos) });
    case "delay": return one({ k: "delay", in: s.ref(), T: s.num(tr("zpoždění"), ["s"], pos) });
    case "hold": return one({ k: "hold", in: s.ref(), Ts: s.num(tr("perioda vzorkování"), ["s"], pos) });
    case "timer": return one({ k: "timer", in: s.ref(), T: s.num(tr("čas"), ["s"], pos) });
    case "relay": {
      const from = s.ref();
      const [on, off] = [s.value(tr("sepne nad")).v, s.value(tr("rozepne pod")).v];
      if (!(on > off)) s.bad(tr("relé bez hystereze by kmitalo nekonečně rychle: horní mez musí být nad dolní"));
      const more = s.more && !isNum(s.w[s.i]) ? (s.i++, true) : s.more;
      const [hi, lo] = more ? [s.value(tr("výstup sepnuto")).v, s.value(tr("výstup rozepnuto")).v] : [1, 0];
      return one({ k: "relay", in: from, on, off, hi, lo });
    }
    case "map": {
      const [a, b] = [s.ref(), s.ref()];
      const row = (k: string) => {
        if (fold(s.w[s.i] ?? "") !== k) s.bad(tr("chybí řada {0}", k));
        s.i++;
        return s.list(k);
      };
      const [xs, ys, z] = [row("x"), row("y"), row("z")];
      const up = (q: number[]) => q.length > 1 && q.every((v, i) => !i || v > q[i - 1]);
      if (!up(xs) || !up(ys)) s.bad(tr("řady x a y musí růst a mít aspoň dvě hodnoty"));
      if (z.length !== xs.length * ys.length) s.bad(tr("hodnot z má být {0} (řádek po řádku pro každé y), je jich {1}", xs.length * ys.length, z.length));
      return one({ k: "map", a, b, xs, ys, z: ys.map((_, j) => z.slice(j * xs.length, (j + 1) * xs.length)) });
    }
    case "more": case "less": return one({ k: "cmp", a: s.ref(), op: kind === "more" ? ">" : "<", ...(({ s: b, dim }) => ({ b, ...(dim ? { dim } : {}) }))(operand(s, tr("mez"))) });
    case "and": case "or": {
      const all: string[] = [];
      while (s.more) all.push(s.ref());
      if (all.length < 2) s.bad(tr("čekám aspoň dva signály"));
      return one({ k: kind, in: all });
    }
    case "not": return one({ k: "not", in: s.ref() });
    case "switch": return one({ k: "switch", c: s.ref(tr("podmínka")), a: s.arg(tr("hodnota, když platí")), b: s.arg(tr("hodnota, když neplatí")) });
    case "latch": return one({ k: "latch", set: s.ref(tr("zapnutí")), reset: s.ref(tr("vypnutí")) });
    case "states": {
      const jumps: Jump[] = [];
      while (s.more) {
        const m = /^(\d+)>(\d+)$/.exec(s.w[s.i]);
        if (!m) s.unknown();
        s.i++;
        const way = { a: Number(m![1]), b: Number(m![2]) };
        jumps.push(s.take("after") ? { ...way, after: s.num(tr("čas"), ["s"], pos) } : { ...way, when: s.ref(tr("podmínka")) });
      }
      if (!jumps.length) s.bad(tr("chybí přechody stavů"));
      return one({ k: "states", from: jumps[0].a, jumps });
    }
    case "pid": {
      const from = s.ref();
      const g: Partial<Record<"P" | "I" | "D" | "TI" | "TD", number>> = {};
      let [lo, hi, Tf, Ts] = [-Infinity, Infinity, NaN, NaN];
      while (s.more) {
        const k = s.w[s.i].toUpperCase();
        if (s.take("limits")) [lo, hi] = bounds(s);
        else if (s.take("filter")) Tf = s.num(tr("časová konstanta filtru"), ["s"], pos);
        else if (s.take("sample")) Ts = s.num(tr("perioda vzorkování"), ["s"], pos);
        else if (k === "TI" || k === "TD") s.i++, (g[k] = s.num(k, ["s"], pos));
        else if (k === "P" || k === "I" || k === "D") s.i++, (g[k] = s.value(k).v);
        else s.unknown();
      }
      const P = g.P ?? 0;
      if ((g.TI || g.TD) && !P) s.bad(tr("Ti a Td platí jen se složkou P"));
      const [I, D] = [g.TI ? P / g.TI : (g.I ?? 0), g.TD ? P * g.TD : (g.D ?? 0)];
      if (!P && !I && !D) s.bad(tr("regulátoru chybí zesílení P, I nebo D"));
      if (D && !Number.isFinite(Tf)) {
        Tf = Number.isFinite(Ts) ? 0 : P ? Math.abs(D / P) / 10 : 1e-3;
        if (Tf) c.notes.push(tr("{0}: filtr derivace nezadaný, počítá se {1} ms", name, Number((1000 * Tf).toPrecision(3))));
      }
      return one({ k: "pid", in: from, P, I, D, Tf: Number.isFinite(Tf) ? Tf : 0, lo, hi, ...(Number.isFinite(Ts) ? { Ts } : {}) });
    }
    case "mass": case "rotor": return [body(name, kind === "rotor", s)];
    case "gear": case "screw": case "pinion": case "lever": {
      const of = s.ref(tr("těleso"));
      let r = NaN;
      if (kind === "gear") r = 1 / s.num(tr("převod"), [], (v) => v !== 0);
      let [m, dry] = [0, 0];
      while (s.more) {
        if (kind === "screw" && s.take("pitch")) r = s.num(tr("stoupání"), ["m"], (v) => v !== 0, 1e-3) / (2 * Math.PI);
        else if (kind === "pinion" && s.take("radius")) r = s.num(tr("poloměr"), ["m"], pos, 1e-3);
        else if (kind === "lever" && s.take("arm")) r = s.num(tr("rameno"), ["m"], pos, 1e-3);
        else if (s.take("inertia")) m = s.num(tr("moment setrvačnosti"), ["J"], nonneg);
        else if (s.take("mass")) m = s.num(tr("hmotnost"), ["kg"], nonneg);
        else if (s.take("friction")) dry = s.num(tr("tření"), ["N", "Nm"], nonneg);
        else s.unknown();
      }
      if (!Number.isFinite(r)) s.bad(kind === "screw" ? tr("chybí stoupání") : kind === "pinion" ? tr("chybí poloměr") : tr("chybí rameno"));
      // rozměr a směr převodu doplní `link` podle tělesa, ze kterého vychází
      return [{ name, k: "gear", of, r, rot: kind === "gear", m, dry, ...(kind === "lever" ? { lever: true as const } : {}) }];
    }
    case "spring": case "damper": case "stopper": {
      const a = s.ref(tr("těleso"));
      const b = s.more && !isNum(s.w[s.i]) && !s.opt() ? s.ref(tr("druhé těleso")) : undefined;
      const two = { name, a, ...(b ? { b } : {}) };
      if (kind === "spring") {
        if (s.opt() === "stiff") s.i++;
        const k = s.num(tr("tuhost"), ["k", "kt"], pos);
        let [x0, pre] = [0, 0];
        while (s.more) {
          if (s.take("free")) x0 = s.num(tr("volná poloha"), ["m", "rad"]);
          else if (s.take("preload")) pre = s.num(tr("předpětí"), ["N", "Nm"]);
          else s.unknown();
        }
        return [{ ...two, k: "spring", c: k, x0, pre }];
      }
      if (kind === "damper") {
        const q2 = readNum(s.w, s.i)?.kind === "c2";
        const k = s.num(tr("tlumení"), ["c", "c2", "ct"], nonneg);
        return [{ ...two, k: "damper", c: k, quad: s.take("quad") || q2 }];
      }
      const side = s.take("above") ? 1 : s.take("below") ? -1 : s.bad(tr("chybí, kde doraz začíná: nad nebo pod polohou"));
      const at = s.num(tr("poloha dorazu"), ["m", "rad"]);
      if (!s.take("stiff")) s.bad(tr("chybí tuhost dorazu"));
      const k = s.num(tr("tuhost"), ["k", "kt"], pos);
      return [{ ...two, k: "stopper", at, side, c: k, d: s.take("damping") ? s.num(tr("tlumení"), ["c", "ct"], nonneg) : 0 }];
    }
    case "force": case "torque": return [{ name, k: "force", on: s.ref(tr("těleso")), v: s.arg(kind === "force" ? tr("síla") : tr("moment"), kind === "force" ? ["N"] : ["Nm"]) }];
    case "motor": {
      const at = s.w.findIndex((x, i) => i >= s.i && optOf(x) === "voltage");
      if (at < 0) s.bad(tr("motoru chybí napětí: signál, nebo číslo"));
      const q = new Seg(s.w, at + 1, name, s.sample);
      const v = q.arg(tr("napětí"), ["V"]);
      const rest = [...s.w.slice(s.i, at), ...s.w.slice(q.i)];
      s.i = s.w.length;
      const net = circuit(name, `U1 A 0 ${typeof v === "number" ? v : 0} V; M1 A 0 dc ${rest.join(" ")}`);
      return [{ name, k: "motor", net, ctl: typeof v === "number" ? {} : { U1: v } }];
    }
    case "circuit": {
      const ctl: Record<string, string> = {};
      const text = s.w.slice(s.i).join(" ").split("|").map((x) => x.trim()).filter(Boolean).map((x) => {
        const m = /^(\S+)\s+(\S+)\s+(\S+)\s*=\s*(\S+)$/.exec(x);
        if (!m) return x;
        ctl[m[1].toUpperCase()] = m[4];
        const k = m[1][0].toUpperCase();
        if (k === "U" || k === "V") return `${m[1]} ${m[2]} ${m[3]} 0 V`;
        if (k === "I") return `${m[1]} ${m[2]} ${m[3]} 0 A`;
        if (k === "S" || k === "K") return `${m[1]} ${m[2]} ${m[3]} rozepnuto`;
        return s.bad(tr("{0}: signál může řídit jen zdroj U, I nebo spínač S", m[1]));
      });
      s.i = s.w.length;
      return [{ name, k: "circuit", net: circuit(name, text.join("; ")), ctl }];
    }
    case "hydro": case "pneu": return [cylinder(name, kind, s, c)];
  }
}
const valued = (s: Seg, what: string, ok: (v: number) => boolean): number => {
  const v = s.value(what).v;
  return ok(v) ? v : s.bad(tr("{0} má neplatnou hodnotu {1}", what, String(v)));
};
function bounds(s: Seg): [number, number] {
  const [a, b] = [readNum(s.w, s.i), readNum(s.w, readNum(s.w, s.i)?.next ?? s.w.length)];
  const lo = s.value(tr("dolní mez")).v;
  const hi = s.value(tr("horní mez")).v;
  // jednotka jen u druhého čísla platí pro obě: meze 0 300 mm
  const k = !a?.kind && b?.kind ? b.v / Number(/^[-+]?[\d.,]+(e[-+]?\d+)?/i.exec(String(s.w[a!.next]).replace("−", "-"))![0].replace(",", ".")) : 1;
  if (!(lo * k < hi)) s.bad(tr("dolní mez musí být menší než horní"));
  return [lo * k, hi];
}
function body(name: string, rot: boolean, s: Seg): El {
  const e: { name: string } & BodyEl = { name, k: "mass", rot, m: 0, x0: 0, v0: 0, dry: 0, hold: 0, lo: -Infinity, hi: Infinity, e: 0, tilt: 0 };
  const len = (what: string) => s.num(what, [rot ? "rad" : "m"], undefined, rot ? DEG : 1e-3);
  while (s.more) {
    if (isNum(s.w[s.i]) && !e.m) e.m = s.num(rot ? tr("moment setrvačnosti") : tr("hmotnost"), [rot ? "J" : "kg"], pos);
    else if (s.take("part")) {
      const t = /^["„“”](.*)["„“”]$/.exec(s.w[s.i] ?? "")?.[1];
      if (t !== undefined) s.i++;
      e.from = { part: (t ?? "").replace(/\u00a0/g, " "), ...(rot && s.take("axis") ? { axis: axis(s) } : {}) };
    } else if (s.take("init")) e.x0 = len(tr("počáteční poloha"));
    else if (s.take("speed")) e.v0 = s.num(tr("počáteční rychlost"), [rot ? "rad/s" : "m/s"]);
    else if (s.take("friction")) {
      e.dry = s.num(tr("tření"), [rot ? "Nm" : "N"], nonneg);
      e.hold = s.take("start") ? s.num(tr("tření při rozjezdu"), [rot ? "Nm" : "N"], (v) => v >= e.dry) : e.dry;
    } else if (s.take("stops")) {
      const [u, v] = [readNum(s.w, s.i), readNum(s.w, s.i + 1)];
      const k = u && !u.kind && v && !v.kind ? (rot ? DEG : 1e-3) : 1;
      const [lo, hi] = bounds(s);
      [e.lo, e.hi] = [lo * k, hi * k];
    } else if (s.take("bounce")) e.e = s.num(tr("odskok"), ["%"], (v) => v >= 0 && v <= 1);
    else if (!rot && s.take("vertical")) e.tilt = Math.PI / 2;
    else if (!rot && s.take("slope")) e.tilt = s.num(tr("sklon"), ["rad"], (v) => Math.abs(v) <= Math.PI / 2 + 1e-9, DEG);
    else if (s.take("on")) e.on = s.ref(tr("těleso"));
    else s.unknown();
  }
  if (!e.m && !e.from) s.bad(rot ? tr("chybí moment setrvačnosti") : tr("chybí hmotnost"));
  return e;
}
const axis = (s: Seg): "x" | "y" | "z" => {
  const t = (s.w[s.i] ?? "").toLowerCase();
  if (t !== "x" && t !== "y" && t !== "z") return s.bad(tr("osa je x, y nebo z"));
  s.i++;
  return t;
};
function circuit(name: string, text: string): Net {
  try {
    return parseCircuitLine(`obvod ${text}`)!.net;
  } catch (e) {
    if (e instanceof CircuitError) throw new SysError(`${name}: ${e.where.replace(/^[^:]+: /, "")}`, e.what, e.fix);
    throw new SysError(name, (e as Error).message);
  }
}
function cylinder(name: string, kind: "hydro" | "pneu", s: Seg, c: Ctx): El {
  let [u, x0, wth, prop] = ["", 0, undefined as string | undefined, false];
  const rest: string[] = [];
  while (s.more) {
    if (s.take("control")) u = s.ref(tr("řízení"));
    else if (s.take("init")) x0 = s.num(tr("počáteční poloha"), ["m"], nonneg, 1e-3);
    else if (s.take("source")) wth = s.ref(tr("zdroj"));
    else if (kind === "pneu" && s.take("prop")) prop = true;
    else rest.push(s.w[s.i++]);
  }
  if (!u) s.bad(tr("válci chybí řízení: signál od −1 (zasunout) do 1 (vysunout)"));
  const shared = wth === undefined ? "" : (c.plants.get(id(wth)) ?? s.bad(tr("zdroj {0} neexistuje", wth), tr("nejdřív zadej válec, se kterým se zdroj sdílí")));
  const alien = (): never => s.bad(tr("sílu, sklon, dobu a meze válce zadej jinými prvky soustavy"), tr("zátěž třeba: Z = síla {0} -5 kN", name));
  const say = (e: unknown): never => {
    throw new SysError(name, (e as Error).message.replace(/^[^:]+: /, ""));
  };
  const text = [...rest, shared].join(" ");
  if (kind === "hydro") {
    const servo = rest.some((t) => fold(t) === "servo");
    let q: ReturnType<typeof parseHydroLine> = null;
    try {
      q = parseHydroLine(`hydraulika ${/^(servo|v|c|z)/.test(fold(rest[0] ?? "")) ? "" : "válec "}${text} v čase${servo ? " na 1 zesílení 1" : ""}`);
    } catch (e) {
      say(e);
    }
    if (q?.k !== "servo" && q?.k !== "cylinder") return s.bad(tr("čekám hydraulika válec nebo hydraulika servo"));
    const j = q.job;
    if (j.c.load || j.c.angle || j.limit !== undefined || (q.k === "cylinder" && (q.job.way || q.job.stopAt !== undefined || q.job.rate || q.job.impact || q.job.pmax || q.job.soft !== undefined))) alien();
    if (q.k === "servo" && j.guess && "servo" in j.guess) c.notes.push(tr("{0}: dynamika ventilu nezadaná, počítá se 60 Hz s poměrným útlumem 0,7", name));
    if (!j.c.friction) c.notes.push(tr("{0}: tření pístu nezadané, počítá se 4 % síly pístu a 5 % při rozjezdu", name));
    c.plants.set(id(name), `tlak ${j.s.p / 1e5} bar čerpadlo ${j.s.q * 6e4} l/min`);
    return { name, k: "hydro", c: j.c, s: j.s, oil: j.oil, u, x0, ...(wth ? { with: wth } : {}) };
  }
  let q: ReturnType<typeof parsePneuLine> = null;
  try {
    q = parsePneuLine(`pneumatika ${/^(v|c|z)/.test(fold(rest[0] ?? "")) ? "" : "válec "}${text}`);
  } catch (e) {
    say(e);
  }
  if (q?.k !== "cylinder") return s.bad(tr("čekám pneumatika válec"));
  const j = q.job;
  if (j.c.load || j.c.angle || j.limit !== undefined || j.way || j.stopAt !== undefined || j.rate || j.impact || j.soft !== undefined) alien();
  if (!j.c.friction) c.notes.push(tr("{0}: tření pístu nezadané, odhaduje se z velikosti válce", name));
  c.plants.set(id(name), `tlak ${j.s.p / 1e5} bar`);
  return { name, k: "pneu", c: j.c, s: j.s, u, x0, prop, ...(wth ? { with: wth } : {}) };
}

/** rozměry signálů pro kontrolu jednotek: po zapsání všech prvků */
function dimsOf(els: readonly El[]): (ref: string) => Dim {
  const by = new Map(els.map((e) => [id(e.name), e]));
  const rots = new Map(els.flatMap((e) => (e.k === "mass" || e.k === "gear" ? [[id(e.name), e.rot] as const] : e.k === "motor" ? [[id(e.name), true] as const] : e.k === "hydro" || e.k === "pneu" ? [[id(e.name), false] as const] : [])));
  const busy = new Set<string>();
  const dim = (ref: string): Dim => {
    const q = id(ref);
    const [base, ...tail] = q.split(".");
    const key = tail[tail.length - 1];
    const e = by.get(base);
    if (!e) return "";
    if (tail.length) {
      const rot = rots.get(base) ?? (e.k === "circuit" ? true : undefined);
      if (rot !== undefined && tail.length <= 2 && (key === "x" || key === "v" || key === "a") && !(e.k === "circuit" && tail.length < 2)) return moveDim(rot, key);
      if (key === "pa" || key === "pb" || key === "ps") return "Pa";
      if (e.k === "motor") return ({ i: "A", u: "V", m: "Nm" } as Record<string, Dim>)[key] ?? "";
      if (e.k === "circuit") return ({ i: "A", u: "V", m: "Nm" } as Record<string, Dim>)[tail[0]] ?? "";
      return key === "f" ? pullDim(e, els) : "";
    }
    if (busy.has(q) || ["mass", "gear", "spring", "damper", "stopper", "force", "motor", "circuit", "hydro", "pneu", "model"].includes(e.k)) return "";
    busy.add(q);
    try {
      return dimOf(e as { name: string } & SignalEl, dim);
    } finally {
      busy.delete(q);
    }
  };
  return dim;
}
const UNIT: Partial<Record<Dim, string>> = { m: "mm", rad: "°", "rad/s": "ot/min", "m/s": "m/s", Pa: "bar", N: "N", Nm: "Nm", V: "V", A: "A" };
/** převody podle tělesa, ze kterého vycházejí; čísla bez jednotky proti veličinám s rozměrem */
function check(els: El[]): (ref: string) => Dim {
  const by = new Map(els.map((e) => [id(e.name), e]));
  const turns = (name: string, depth = 0): boolean | undefined => {
    const e = by.get(id(name));
    if (!e || depth > els.length) return name.includes(".") ? true : undefined;
    if (e.k === "mass") return e.rot;
    if (e.k === "motor") return true;
    if (e.k === "hydro" || e.k === "pneu") return false;
    if (e.k === "gear") return e.rot ? turns(e.of, depth + 1) : !turns(e.of, depth + 1);
    return undefined;
  };
  const kind = new Map<El, boolean>();
  for (const e of els) if (e.k === "gear") {
    const from = turns(e.of);
    if (from === undefined) continue;
    kind.set(e, from);
  }
  for (const [e, from] of kind) {
    const g = e as { name: string } & Extract<El, { k: "gear" }>;
    if (g.rot) g.rot = from;
    else if (!from) Object.assign(g, { rot: true, r: 1 / g.r });
  }
  const dim = dimsOf(els);
  const source = (ref: Arg): number | null => {
    if (typeof ref === "number") return ref;
    const e = by.get(id(ref));
    if (!e) return null;
    return (e.k === "const" || e.k === "step" || e.k === "ramp" || e.k === "input") && !e.dim ? e.v || 1 : e.k === "sine" && !e.dim ? e.a : e.k === "series" && !e.dim ? 1 : null;
  };
  for (const e of els) {
    // číslo s vlastní jednotkou už hlídá `dimOf`
    const all: Arg[] | null = e.k === "sum" ? e.in.filter((q) => !q.dim).map((q) => q.s) : e.k === "cmp" && !e.dim ? [e.a, e.b] : null;
    if (!all) continue;
    const known = all.find((r) => typeof r === "string" && dim(r));
    const naked = all.find((r) => !(typeof r === "string" && dim(r)) && source(r));
    if (known === undefined || naked === undefined) continue;
    const d = dim(known as string);
    throw new SysError(e.name, tr("{0} nemá jednotku, ale {1} je v {2}", String(naked), String(known), UNIT[d] ?? d), typeof naked === "string" ? tr("připiš jednotku k hodnotě prvku {0}, třeba 100 {1}", naked, UNIT[d] ?? d) : tr("zadej hodnotu jako prvek s jednotkou, třeba m = konst 50 {0}", UNIT[d] ?? d));
  }
  return dim;
}

/** „w = …“ i „w=…“; středník v uvozovkách nerozděluje, mezera v názvu dílu zůstává */
const split = (t: string): string[] => t.replace(/[„“”"]([^„“”"]*)[„“”"]/g, (_, n: string) => `"${n.replace(/ /g, "\u00a0").replace(/;/g, "\u0001")}"`).split(";").map((x) => x.replace(/\u0001/g, ";").trim()).filter(Boolean);
/** null = jiný příkaz; chyba zápisu = výjimka s místem a opravou */
export function parseSystemLine(line: string): SystemCmd | null {
  const m = /^\s*(\S+?):?(?:\s+([\s\S]*))?$/.exec(line);
  if (!m || !HEAD.has(fold(m[1]))) return null;
  try {
    return read(m[2] ?? "");
  } catch (e) {
    if (e instanceof SysError) throw new SysError(e.where ? `${tr("soustava")}: ${e.where}` : tr("soustava"), e.what, e.fix);
    throw e;
  }
}
function read(text: string): SystemCmd {
  const els: El[] = [];
  const goals: Goal[] = [];
  const bounds: Bound[] = [];
  const show: string[] = [];
  let [time, chart, scheme] = [0, false, false];
  const ctx: Ctx = { notes: [], plants: new Map() };
  const late: (() => void)[] = [];
  const parts = split(text);
  if (!parts.length) throw new SysError("", tr("chybí prvky"), systemUsage());
  let dim: (ref: string) => Dim = () => "";
  for (const part of parts) {
    const eq = /^(\S+?)\s*=\s*([\s\S]*)$/.exec(part);
    if (!eq) {
      const w = part.split(/\s+/);
      const o = optOf(w[0]);
      const s = new Seg(w, 1, w[0], tr("cíl M.x 100 mm ±2 % do 1 s"));
      if (o === "time") time = s.num(tr("čas"), ["s"], pos);
      else if (o === "chart") chart = true;
      else if (o === "scheme") scheme = true;
      else if (o === "show") while (s.more) show.push(s.ref());
      else if (o === "goal") late.push(() => void goals.push(goal(s, dim)));
      else if (o === "bound") late.push(() => void bounds.push(bound(s, dim)));
      else throw new SysError(part.slice(0, 40), tr("prvek se píše jméno = druh a údaje"), systemUsage());
      if (o !== "goal" && o !== "bound") s.end();
      continue;
    }
    const name = eq[1];
    if (!NAME.test(name)) throw new SysError(name, tr("jméno smí mít jen písmena a číslice a začíná písmenem"));
    if (els.some((e) => id(e.name) === id(name))) throw new SysError(name, tr("jméno {0} je použité dvakrát", name), tr("dej každému prvku jiné jméno, velikost písmen nerozhoduje"));
    const w = eq[2].trim().split(/\s+/).filter(Boolean);
    if (!w.length) throw new SysError(name, tr("za rovnítkem chybí druh prvku"), systemUsage());
    const kind = wordOf(w[0]);
    // slovo druhu má přednost, pokud za ním není znaménko (vzoreček s prvkem stejného jména)
    const taken = !kind || /^([-+*<>]|[-+]\p{L}.*)$/u.test(w[1] ?? "") ? infix(name, [...w], new Seg([...w], 0, name, sampleOf("sum"))) : null;
    if (kind && !taken) {
      const s = new Seg(w, 1, name, sampleOf(kind));
      els.push(...element(name, kind, s, ctx));
      s.end();
    } else if (taken) els.push(...taken);
    else throw new SysError(name, tr("druh „{0}“ neznám", w[0]), tr("třeba skok, pid, hmota, pružina, síla, motor, hydraulika; součet se píše e = w - M.x"));
  }
  if (!els.length) throw new SysError("", tr("chybí prvky"), systemUsage());
  if (!time) throw new SysError("", tr("chybí čas výpočtu"), tr("připiš třeba čas 2 s"));
  dim = check(els);
  late.forEach((f) => f());
  return { k: "run", chart, scheme, notes: ctx.notes, sys: { els, time, goals, bounds, show } };
}
const naked = (s: Seg, d: Dim): number => {
  const r = s.value(tr("hodnota"));
  if (d && !r.dim && r.v) s.bad(tr("hodnotě chybí jednotka, signál je v {0}", UNIT[d] ?? d));
  if (d && r.dim && r.dim !== d) s.bad(tr("signál je v {0}, ne v {1}", UNIT[d] ?? d, UNIT[r.dim] ?? r.dim));
  return r.v;
};
function near(s: Seg, d: Dim): Near {
  const r = readNum(s.w, s.i);
  if (r?.kind === "%") {
    s.i = r.next;
    return { v: Math.abs(r.v), rel: true };
  }
  return { v: Math.abs(naked(s, d)), rel: false };
}
function goal(s: Seg, dim: (r: string) => Dim): Goal {
  const ref = s.ref();
  const d = dim(ref);
  const g: Goal = { s: ref, to: naked(s, d), band: { v: 0.02, rel: true } };
  while (s.more) {
    const glued = /^(±|\+-)(.+)$/.exec(s.w[s.i]);
    if (glued) (s.w[s.i] = glued[2]), (g.band = near(s, d));
    else if (s.take("tol")) g.band = near(s, d);
    else if (s.take("within")) g.by = s.num(tr("čas"), ["s"], pos);
    else if (s.take("over")) g.over = near(s, d);
    else s.unknown();
  }
  return g;
}
function bound(s: Seg, dim: (r: string) => Dim): Bound {
  const ref = s.ref();
  const d = dim(ref);
  const b: Bound = { s: ref };
  while (s.more) {
    if (s.take("max")) b.max = naked(s, d);
    else if (s.take("min")) b.min = naked(s, d);
    else s.unknown();
  }
  if (b.max === undefined && b.min === undefined) s.bad(tr("chybí mez"), tr("napiš třeba: mez V.pa nejvýš 250 bar"));
  return b;
}

/** řádky příručky; každá věta jde sama spustit */
export const SYSTEM_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; B = tlumič M 5 Ns/m; F = síla M u; čas 2 s [; cíl M.x 100 mm ±2 % do 1.5 s přejezd 5 %] [; mez u nejvýš 500 nejméně -500] [; sleduj M.x M.v u] [; graf] [; schéma]",
    en: "system w = step 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = mass 2 kg; K = spring M 200 N/m; B = damper M 5 Ns/m; F = force M u; time 2 s [; goal M.x 100 mm ±2 % within 1.5 s overshoot 5 %] [; bound u max 500 least -500] [; show M.x M.v u] [; chart] [; scheme]",
    de: "system w = sprung 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = masse 2 kg; K = feder M 200 N/m; B = dämpfer M 5 Ns/m; F = kraft M u; zeit 2 s [; ziel M.x 100 mm ±2 % innerhalb 1.5 s überschwingen 5 %] [; grenze u höchstens 500 mindestens -500] [; zeige M.x M.v u] [; diagramm] [; schema]",
    desc: tr("celá soustava v jednom výpočtu v čase: řízení, mechanika, válce, motory a obvody se ovlivňují navzájem. Prvek se píše jméno = druh a údaje, oddělovač je středník; u tělesa je .x poloha, .v rychlost, .a zrychlení, u válce i .pa .pb tlaky, u motoru .i proud. Cíl se posoudí podle ustálení v toleranci, výsledek nese bilanci energie"),
  },
  {
    cmd: "soustava w = rampa 5 za 0.5 s; z = sinus 0.2 3 Hz; p = průběh 0:0 1:2 2:0; r = vstup 1; c = konst 3; s = součet w z -p; n = součin w r; d = podíl w c; g = zesílení s 2 posun 1; a = abs z; i = integrál s meze -5 5; v = derivace s filtr 5 ms; t = přenos s 1 3 / 1 3 2; f = filtr s 50 ms; k = kmitavý s 5 Hz útlum 0.7; o = omezení g -4 4; m = strmost s 20; q = necitlivost s 0.5; l = vůle s 0.5; y = zpoždění s 20 ms; x = tabulka s 0:0 1:10 9:15; b = mapa w z x 0 5 y -1 1 z 0 4 8 20; čas 2 s",
    en: "system w = ramp 5 over 0.5 s; z = sine 0.2 3 Hz; p = profile 0:0 1:2 2:0; r = input 1; c = constant 3; s = sum w z -p; n = product w r; d = quotient w c; g = gain s 2 offset 1; a = abs z; i = integral s limits -5 5; v = derivative s filter 5 ms; t = transfer s 1 3 / 1 3 2; f = filter s 50 ms; k = second-order s 5 Hz damping 0.7; o = limit g -4 4; m = slew s 20; q = deadband s 0.5; l = backlash s 0.5; y = delay s 20 ms; x = table s 0:0 1:10 9:15; b = map w z x 0 5 y -1 1 z 0 4 8 20; time 2 s",
    de: "system w = rampe 5 in 0.5 s; z = sinus 0.2 3 Hz; p = verlauf 0:0 1:2 2:0; r = eingang 1; c = konstante 3; s = summe w z -p; n = produkt w r; d = quotient w c; g = verstärkung s 2 versatz 1; a = betrag z; i = integral s grenzen -5 5; v = ableitung s filter 5 ms; t = übertragung s 1 3 / 1 3 2; f = pt1 s 50 ms; k = pt2 s 5 Hz dämpfung 0.7; o = begrenzung g -4 4; m = anstieg s 20; q = totzone s 0.5; l = spiel s 0.5; y = totzeit s 20 ms; x = tabelle s 0:0 1:10 9:15; b = kennfeld w z x 0 5 y -1 1 z 0 4 8 20; zeit 2 s",
    desc: tr("signály a bloky: zdroje, součet, násobení, integrál, derivace s filtrem, přenos (čitatel / jmenovatel od nejvyšší mocniny), omezení, strmost, necitlivost, vůle, zpoždění a tabulky; krátce i e = w - M.x, y = 3 * u"),
  },
  {
    cmd: "soustava w = sinus 2 1 Hz; u = pid w P 5 Ti 0.5 s Td 0.05 s filtr 5 ms meze -10 10 vzorek 10 ms; h = vzorek w 50 ms; y = číslicový w 0.5 / 1 -0.5 vzorek 10 ms; r = relé w 1 -1 výstup 24 0; a = w > 1.5; b = menší w -1.5; c = zároveň a b; d = nebo a b; n = ne a; p = přepínač a 5 w; m = paměť a b; t = časovač a 0.1 s; s = stavy 0>1 a 1>2 po 0.2 s 2>0 b; čas 2 s",
    en: "system w = sine 2 1 Hz; u = pid w P 5 Ti 0.5 s Td 0.05 s filter 5 ms limits -10 10 sample 10 ms; h = sample w 50 ms; y = digital w 0.5 / 1 -0.5 sample 10 ms; r = relay w 1 -1 output 24 0; a = w > 1.5; b = less w -1.5; c = and a b; d = or a b; n = not a; p = switch a 5 w; m = latch a b; t = timer a 0.1 s; s = states 0>1 a 1>2 after 0.2 s 2>0 b; time 2 s",
    de: "system w = sinus 2 1 Hz; u = pid w P 5 Ti 0.5 s Td 0.05 s filter 5 ms grenzen -10 10 abtastung 10 ms; h = abtaster w 50 ms; y = digital w 0.5 / 1 -0.5 abtastung 10 ms; r = relais w 1 -1 ausgang 24 0; a = w > 1.5; b = kleiner w -1.5; c = und a b; d = oder a b; n = nicht a; p = umschalter a 5 w; m = merker a b; t = zeitglied a 0.1 s; s = zustände 0>1 a 1>2 nach 0.2 s 2>0 b; zeit 2 s",
    desc: tr("regulátory, vzorkování a logika: PID s mezemi (integrál se při omezení zastaví) a s periodou vzorkování, číslicový přenos, relé s hysterezí, porovnání, zároveň, nebo, ne, přepínač, paměť, časovač a stavy s přechody"),
  },
  {
    cmd: "soustava M = hmota 5 kg počátek 0 mm rychlost 0 m/s tření 5 N rozjezd 8 N dorazy 0 300 mm odskok 0.5 sklon 10; N = hmota 2 kg; R = setrvačník 0.01 kgm2; K = pružina M N 800 N/m; B = tlumič M N 8 Ns/m; C = tlumič N 0.5 kvadratický; D = doraz N nad 100 mm tuhost 1e6 N/m tlumení 50 Ns/m; F = síla M 40 N; P = převod R 10 setrvačnost 0.02 kgm2 tření 0.1 Nm; S = šroub P stoupání 5 mm hmota 40 kg; G = pastorek R poloměr 30 mm hmota 1 kg; L = páka M rameno 80 mm setrvačnost 0.001 kgm2; Z = moment R 0.5 Nm; čas 0.5 s",
    en: "system M = mass 5 kg initial 0 mm speed 0 m/s friction 5 N breakaway 8 N stops 0 300 mm restitution 0.5 slope 10; N = mass 2 kg; R = rotor 0.01 kgm2; K = spring M N 800 N/m; B = damper M N 8 Ns/m; C = damper N 0.5 quadratic; D = stop N above 100 mm stiffness 1e6 N/m damping 50 Ns/m; F = force M 40 N; P = gear R 10 inertia 0.02 kgm2 friction 0.1 Nm; S = screw P lead 5 mm mass 40 kg; G = pinion R radius 30 mm mass 1 kg; L = lever M arm 80 mm inertia 0.001 kgm2; Z = torque R 0.5 Nm; time 0.5 s",
    de: "system M = masse 5 kg anfang 0 mm geschwindigkeit 0 m/s reibung 5 N losbrechen 8 N anschläge 0 300 mm rückprall 0.5 neigung 10; N = masse 2 kg; R = schwungrad 0.01 kgm2; K = feder M N 800 N/m; B = dämpfer M N 8 Ns/m; C = dämpfer N 0.5 quadratisch; D = anschlag N über 100 mm steifigkeit 1e6 N/m dämpfung 50 Ns/m; F = kraft M 40 N; P = getriebe R 10 trägheit 0.02 kgm2 reibung 0.1 Nm; S = spindel P steigung 5 mm masse 40 kg; G = ritzel R radius 30 mm masse 1 kg; L = hebel M arm 80 mm trägheit 0.001 kgm2; Z = drehmoment R 0.5 Nm; zeit 0.5 s",
    desc: tr("mechanika: posuvná a rotační hmota se třením, dorazy a sklonem, pružina, tlumič, pružný doraz, převod, šroub, pastorek a páka. Hmotnost nebo moment setrvačnosti z otevřeného dílu či součásti sestavy: M = hmota díl \"Píst\", R = setrvačník díl \"Hřídel\" osa z"),
  },
  {
    cmd: "soustava w = skok 1500 ot/min; e = w - M.v; u = pid e P 0.2 I 10 meze -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u; z = skok -0.1 Nm v 0.2 s; Zt = moment M z; O = obvod U1 A 0 = u | R1 A B 2 | C1 B 0 1 mF; čas 0.5 s",
    en: "system w = step 1500 rpm; e = w - M.v; u = pid e P 0.2 I 10 limits -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 voltage u; z = step -0.1 Nm at 0.2 s; Zt = torque M z; O = circuit U1 A 0 = u | R1 A B 2 | C1 B 0 1 mF; time 0.5 s",
    de: "system w = sprung 1500 U/min; e = w - M.v; u = pid e P 0.2 I 10 grenzen -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 spannung u; z = sprung -0.1 Nm bei 0.2 s; Zt = drehmoment M z; O = schaltung U1 A 0 = u | R1 A B 2 | C1 B 0 1 mF; zeit 0.5 s",
    desc: tr("stejnosměrný motor a elektrický obvod v soustavě: zátěž hřídele se vrací do proudu. Obvod se píše jako příkaz obvod s oddělovačem |, zdroj U, I nebo spínač S řídí signál zápisem = u; napětí uzlu je O.u.B, proud prvku O.i.R1, motor v obvodu O.M1"),
  },
  {
    cmd: "soustava w = skok 300 mm; e = w - V.x; u = zesílení e 20; V = hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar hmotnost 500 řízení u počátek 100; f = skok -10 kN v 1 s; Z = síla V f; o = skok 1; P = pneumatika válec 32/12 zdvih 200 tlak 6 bar rozvodič C 2 b 0.3 hmotnost 5 řízení o; čas 2 s",
    en: "system w = step 300 mm; e = w - V.x; u = gain e 20; V = hydraulics servo 63/36 stroke 400 pressure 160 bar pump 40 l/min valve 40 l/min 70 bar mass 500 control u initial 100; f = step -10 kN at 1 s; Z = force V f; o = step 1; P = pneumatics cylinder 32/12 stroke 200 pressure 6 bar valve C 2 b 0.3 mass 5 control o; time 2 s",
    de: "system w = sprung 300 mm; e = w - V.x; u = verstärkung e 20; V = hydraulik servo 63/36 hub 400 druck 160 bar pumpe 40 l/min ventil 40 l/min 70 bar masse 500 steuerung u anfang 100; f = sprung -10 kN bei 1 s; Z = kraft V f; o = sprung 1; P = pneumatik zylinder 32/12 hub 200 druck 6 bar ventil C 2 b 0.3 masse 5 steuerung o; zeit 2 s",
    desc: tr("hydraulický a pneumatický válec v soustavě: údaje válce jsou stejné jako v příkazech hydraulika a pneumatika, řízení je signál od −1 (zasunout) do 1 (vysunout). Síla zátěže jde do tlaku a zpět. Druhý válec na stejném čerpadle nebo rozvodu: zdroj V"),
  },
];
