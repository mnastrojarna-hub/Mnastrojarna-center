/**
 * Vlna 28, LT28-04 – příkaz `obvod …` (EN `circuit`, DE `schaltung`): prvky mezi uzly, oddělené středníkem. Druh prvku pozná
 * podle prvních písmen jména, první uzel je kladný pól, uzel 0 je zem.
 *
 *   obvod U1 A 0 24 V; R1 A B 1k; C1 B 0 100 uF; čas 500 ms; graf
 *   obvod U1 L N 230 V 50 Hz; F1 L L1 B16; W1 L1 K 2x25 m 1,5 mm2; R1 K N 2 kW 230 V; dovoleno 3 %
 *   obvod G1 L1 L2 L3 N 400 V 50 Hz; M1 L1 L2 L3 async 4 kW 400 V 8,2 A 1440 ot/min cos 0,83
 */
import { tr } from "../i18n";
import { fold } from "../w28potrubi/units";
import { CircuitError, type El, type FuseType, type Net, type Source } from "./net";
import { hasUnit, isNumber, read, type Dim } from "./units";

export type CircuitCmd = { k: "solve"; net: Net; chart: string[] | null; scheme: boolean };
const HEAD = new Set(["obvod", "circuit", "schaltung"]);

type Opt = "time" | "chart" | "scheme" | "drop" | "short" | "trip" | "ground" | "ambient" | "steady";
const OPT: Record<string, Opt> = Object.create(null);
const opt = (k: Opt, ...w: string[]) => w.forEach((x) => (OPT[fold(x)] = k));
opt("time", "čas", "time", "zeit");
opt("chart", "graf", "chart", "diagramm");
opt("scheme", "schéma", "schematic", "schaltplan");
opt("drop", "dovoleno", "úbytek", "allowed", "zulässig");
opt("short", "zkrat", "short", "kurzschluss");
opt("trip", "vypnutí", "trip", "abschaltung");
opt("ground", "zem", "nula", "ground", "erde");
opt("ambient", "okolí", "ambient", "umgebung");
opt("steady", "od", "from", "aus");

type Word =
  | "step" | "rect" | "duty" | "phase" | "off" | "ri" | "li" | "init" | "on" | "off_" | "r" | "l" | "cu" | "al" | "iz" | "temp" | "dc" | "async" | "load" | "j" | "k" | "cos" | "over" | "start" | "b" | "ratio" | "at" | "kap";
const WORD: Record<string, Word> = Object.create(null);
const word = (k: Word, ...w: string[]) => w.forEach((x) => (WORD[fold(x)] = k));
word("step", "skok", "step", "sprung");
word("rect", "obdélník", "pulzy", "square", "rechteck");
word("duty", "střída", "duty", "tastgrad");
word("phase", "fáze", "phase");
word("off", "posun", "offset", "versatz");
word("ri", "ri", "vnitřní", "innen");
word("li", "li");
word("init", "počátek", "initial", "anfang");
word("on", "sepnout", "sepnuto", "close", "closed", "ein");
word("off_", "rozepnout", "rozepnuto", "open", "aus");
word("r", "r", "odpor", "resistance");
word("l", "l", "indukčnost");
word("cu", "cu", "měď", "copper", "kupfer");
word("al", "al", "hliník", "aluminium", "aluminum");
word("iz", "iz");
word("temp", "teplota", "temperature", "temperatur");
word("dc", "stejnosměrný", "ss", "dc", "gleichstrom");
word("async", "asynchronní", "async", "3f", "asynchron");
word("load", "zátěž", "load", "last");
word("j", "j", "setrvačnost", "inertia", "trägheit");
word("k", "k", "konstanta", "constant", "konstante");
word("b", "b", "tření", "friction", "reibung");
word("cos", "cos", "účiník");
word("over", "přetížitelnost", "overload", "kippmoment");
word("start", "rozběh", "záběr", "starting", "anlauf");
word("ratio", "převod", "ratio", "übersetzung");
word("at", "v", "at", "bei");

/** druh prvku podle písmen před číslem */
const KIND: Record<string, El["k"] | "G" | "later"> = {
  U: "U", V: "U", I: "I", R: "R", L: "L", C: "C", Z: "Z", S: "S", SA: "S", K: "S", KM: "S", F: "F", FU: "F", FA: "F", Q: "F", QF: "F", W: "W", T: "T", TR: "T", M: "M", G: "G",
  D: "later", LED: "later", DIODA: "later", TY: "later", VT: "later", VD: "later", OZ: "later", IO: "later",
};
export const kindOf = (name: string): El["k"] | "G" | "later" | undefined => {
  const p = /^\p{L}+/u.exec(name.toUpperCase())?.[0] ?? "";
  const at = (x: string) => (Object.hasOwn(KIND, x) ? KIND[x] : undefined);
  return at(p) ?? (p.length > 1 && p.length <= 3 ? at(p[0]) : undefined);
};
const NODES = { U: 2, I: 2, R: 2, L: 2, C: 2, Z: 2, S: 2, F: 2, W: 2, T: 4, G: 4 } as const;
const sample = (k: El["k"] | "G"): string =>
  ({
    U: tr("U1 A 0 24 V, nebo U1 L N 230 V 50 Hz"), I: tr("I1 A 0 2 A"), R: tr("R1 A B 100"), L: tr("L1 A B 10 mH R 0,5"), C: tr("C1 A 0 100 uF"), Z: tr("Z1 A 0 2 kW 230 V cos 0,9"),
    S: tr("S1 A B sepnout 5 ms"), F: tr("F1 A B B16, nebo F1 A B gG16"), W: tr("W1 A B 25 m 2,5 mm2 Cu"), T: tr("T1 A 0 B 0 230/24"), G: tr("G1 L1 L2 L3 N 400 V 50 Hz"),
    M: tr("M1 A 0 dc R 0,5 L 1 mH k 0,05 J 1e-4 zátěž 0,2 Nm"), A: tr("M1 L1 L2 L3 async 4 kW 400 V 8,2 A 1440 ot/min cos 0,83"),
  })[k];
export const circuitUsage = (): string =>
  tr("obvod U1 A 0 24 V; R1 A B 100; C1 B 0 100 uF; [čas 50 ms]; [graf] – prvek = jméno, uzly, hodnota; U I zdroj, R L C, Z spotřebič, S spínač, F jistič nebo pojistka, W vodič, T transformátor, M motor, G třífázová síť; uzel 0 = zem");

/** čtení jednoho prvku */
class Seg {
  i = 0;
  constructor(
    readonly w: string[],
    readonly name: string,
    readonly kind: El["k"] | "G",
  ) {}
  bad(what: string, fix = tr("napiš {0}", sample(this.kind))): never {
    throw new CircuitError(this.name, what, fix);
  }
  get more(): boolean {
    return this.i < this.w.length;
  }
  key(): Word | undefined {
    return this.more ? WORD[fold(this.w[this.i])] : undefined;
  }
  num(what: string, d: Dim, ok: (n: number) => boolean = (n) => n > 0): number {
    const t = read(this.w, this.i, d);
    if (!t) return this.bad(this.more ? tr("{0}: místo „{1}“ čekám číslo", what, this.w[this.i]) : tr("chybí hodnota: {0}", what));
    if (t.unit) return this.bad(tr("{0}: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return this.bad(tr("{0} má neplatnou hodnotu {1}", what, this.w[this.i]), tr("zadej kladné číslo s jednotkou"));
    this.i = t.next;
    return t.v;
  }
  unknown(): never {
    return this.bad(tr("nerozumím „{0}“", this.w[this.i]));
  }
}
const any = () => true;
const nonneg = (n: number) => n >= 0;

function source(s: Seg, d: "V" | "A"): { src: Source; r: number; l: number } {
  const what = d === "V" ? tr("napětí") : tr("proud");
  let [v, f, ph, off, duty, r, l] = [undefined as number | undefined, 0, 0, 0, 0.5, 0, 0];
  let shape: "step" | "rect" | undefined;
  let t = 0;
  while (s.more) {
    const k = s.key();
    if (k === "step" || k === "rect") (shape = k), s.i++;
    else if (k === "phase") s.i++, (ph = s.num(tr("fáze"), "deg", any));
    else if (k === "off") s.i++, (off = s.num(tr("posun"), d, any));
    else if (k === "duty") s.i++, (duty = s.num(tr("střída"), "pct", (n) => n > 0 && n < 100) / 100);
    else if (k === "ri" && d === "V") s.i++, (r = s.num(tr("vnitřní odpor"), "ohm", nonneg));
    else if (k === "li" && d === "V") s.i++, (l = s.num(tr("vnitřní indukčnost"), "H", nonneg));
    else if (k === "at" && shape === "step" && v !== undefined) s.i++, (t = s.num(tr("čas skoku"), "s", nonneg));
    else if (hasUnit(s.w, s.i, "Hz")) f = s.num(tr("kmitočet"), "Hz");
    else if (shape === "step" && v !== undefined && hasUnit(s.w, s.i, "s")) t = s.num(tr("čas skoku"), "s", nonneg);
    else if (v === undefined && isNumber(s.w[s.i])) v = s.num(what, d, any);
    else s.unknown();
  }
  if (v === undefined) s.bad(tr("chybí hodnota: {0}", what));
  if (shape === "rect" && !f) s.bad(tr("obdélníku chybí kmitočet"), tr("napiš třeba: {0} A 0 obdélník 24 V 1 kHz", s.name));
  if (!shape && f && v! < 0) s.bad(tr("efektivní hodnota střídavého zdroje nemůže být záporná"), tr("otoč uzly, nebo zadej fáze 180"));
  return { src: shape === "rect" ? { k: "rect", v: v!, f, duty } : shape === "step" ? { k: "step", v: v!, t } : f ? { k: "sin", rms: v!, f, ph, off } : { k: "dc", v: v! }, r, l };
}

function element(s: Seg, n: string[]): El {
  const [a, b] = n;
  const two = { name: s.name, a, b };
  switch (s.kind) {
    case "U": return { k: "U", ...two, ...source(s, "V") };
    case "I": return { k: "I", ...two, src: source(s, "A").src };
    case "R": {
      // výkon a napětí místo odporu: topení 2 kW 230 V
      if (hasUnit(s.w, s.i, "W")) {
        const p = s.num(tr("příkon"), "W");
        const u = s.num(tr("jmenovité napětí"), "V");
        return { k: "R", ...two, r: (u * u) / p };
      }
      return { k: "R", ...two, r: s.num(tr("odpor"), "ohm") };
    }
    case "L": {
      const e: El = { k: "L", ...two, l: s.num(tr("indukčnost"), "H"), r: 0, i0: 0 };
      while (s.more) {
        const k = s.key();
        if (k === "r") s.i++, (e.r = s.num(tr("odpor vinutí"), "ohm", nonneg));
        else if (k === "init") s.i++, (e.i0 = s.num(tr("počáteční proud"), "A", any));
        else s.unknown();
      }
      return e;
    }
    case "C": {
      const e: El = { k: "C", ...two, c: s.num(tr("kapacita"), "F"), v0: 0 };
      while (s.more) {
        if (s.key() !== "init") s.unknown();
        s.i++;
        e.v0 = s.num(tr("počáteční napětí"), "V", any);
      }
      return e;
    }
    case "Z": {
      const p = s.num(tr("příkon"), "W");
      const u = s.num(tr("jmenovité napětí"), "V");
      const e: El = { k: "Z", ...two, p, u, cos: 1 };
      while (s.more) {
        if (s.key() !== "cos") s.unknown();
        s.i++;
        if (/^(φ|fi|phi)$/i.test(s.w[s.i] ?? "")) s.i++;
        e.cos = s.num("cos φ", "none", (x) => x > 0 && x <= 1);
      }
      return e;
    }
    case "S": {
      const at: { t: number; on: boolean }[] = [];
      let r = 1e-6;
      let on: boolean | undefined;
      while (s.more) {
        const k = s.key();
        if (k === "r") {
          s.i++;
          r = s.num(tr("odpor kontaktu"), "ohm");
          continue;
        }
        if (k !== "on" && k !== "off_") s.unknown();
        s.i++;
        if (isNumber(s.w[s.i])) at.push({ t: s.num(tr("čas přepnutí"), "s", nonneg), on: k === "on" });
        else on = k === "on";
      }
      at.sort((x, y) => x.t - y.t);
      if (on === undefined && !at.length) s.bad(tr("chybí stav spínače"), tr("napiš sepnuto, rozepnuto, nebo čas: {0}", sample("S")));
      return { k: "S", ...two, on: on ?? !at[0].on, at, r };
    }
    case "F": {
      const m = /^(B|C|D|gG|gL)?-?([\d.,]+)?A?$/i.exec(s.w[s.i] ?? "");
      const t = m?.[1]?.toLowerCase();
      if (!m || !t) return s.bad(tr("chybí druh a proud jištění"));
      s.i++;
      const In = m[2] ? Number(m[2].replace(",", ".")) : s.num(tr("jmenovitý proud"), "A");
      if (/^a$/i.test(s.w[s.i] ?? "")) s.i++;
      if (!(In > 0)) s.bad(tr("chybí druh a proud jištění"));
      const e: El = { k: "F", ...two, type: (t[0] === "g" ? "gG" : t.toUpperCase()) as FuseType, In, r: 1e-6 };
      if (s.more) {
        if (s.key() !== "r") s.unknown();
        s.i++;
        e.r = s.num(tr("odpor"), "ohm");
      }
      return e;
    }
    case "W": {
      let [len, S, T] = [0, 0, 70];
      let mat: "Cu" | "Al" = "Cu";
      let Iz: number | undefined;
      let loop = 1;
      while (s.more) {
        const k = s.key();
        const pair = /^(\d)x(\d.*)$/i.exec(s.w[s.i]);
        if (pair && !len) {
          loop = Number(pair[1]);
          s.w[s.i] = pair[2];
        }
        if (k === "cu" || k === "al") (mat = k === "cu" ? "Cu" : "Al"), s.i++;
        else if (k === "iz") s.i++, (Iz = s.num(tr("dovolený proud Iz"), "A"));
        else if (k === "temp" || hasUnit(s.w, s.i, "C")) {
          if (k === "temp") s.i++;
          T = s.num(tr("teplota vodiče"), "C", (x) => x > -60 && x < 250);
        } else if (hasUnit(s.w, s.i, "mm2")) S = s.num(tr("průřez"), "mm2");
        else if (!len && hasUnit(s.w, s.i, "m")) len = s.num(tr("délka"), "m");
        else if (isNumber(s.w[s.i])) s.bad(tr("u čísla „{0}“ chybí jednotka m nebo mm2", s.w[s.i]));
        else s.unknown();
      }
      if (!len) s.bad(tr("chybí délka vodiče"));
      if (!S) s.bad(tr("chybí průřez vodiče"));
      return { k: "W", ...two, len: len * loop, S, mat, T, ...(Iz ? { Iz } : {}) };
    }
    case "T": {
      if (s.key() === "ratio") s.i++;
      const m = /^([\d.,]+)[/:]([\d.,]+)$/.exec(s.w[s.i] ?? "");
      const ratio = m ? Number(m[1].replace(",", ".")) / Number(m[2].replace(",", ".")) : NaN;
      if (!(ratio > 0) || !Number.isFinite(ratio)) return s.bad(tr("chybí převod primár/sekundár"));
      s.i++;
      if (/^v$/i.test(s.w[s.i] ?? "")) s.i++;
      return { k: "T", ...two, c: n[2], d: n[3], n: ratio };
    }
    case "M": return dcMotor(s, two);
    default: return asyncMotor(s, { ...two, c: n[2] });
  }
}
function dcMotor(s: Seg, two: { name: string; a: string; b: string }): El {
  const e = { k: "M" as const, ...two, r: 0, l: 0, km: 0, J: 0, load: 0, b0: 0 };
  let [u, i, w] = [0, 0, 0];
  while (s.more) {
    const k = s.key();
    if (k === "r") s.i++, (e.r = s.num(tr("odpor kotvy"), "ohm"));
    else if (k === "l") s.i++, (e.l = s.num(tr("indukčnost kotvy"), "H", nonneg));
    else if (k === "k") s.i++, (e.km = s.num(tr("konstanta motoru"), "k"));
    else if (k === "j") s.i++, (e.J = s.num(tr("moment setrvačnosti"), "J"));
    else if (k === "load") s.i++, (e.load = s.num(tr("zátěž"), "Nm", nonneg));
    else if (k === "b") s.i++, (e.b0 = s.num(tr("tření úměrné otáčkám"), "b", nonneg));
    else if (hasUnit(s.w, s.i, "V")) u = s.num(tr("jmenovité napětí"), "V");
    else if (hasUnit(s.w, s.i, "A")) i = s.num(tr("jmenovitý proud"), "A");
    else if (hasUnit(s.w, s.i, "rad")) w = s.num(tr("jmenovité otáčky"), "rad");
    else s.unknown();
  }
  if (!e.r) s.bad(tr("chybí odpor kotvy R"));
  if (!e.km && u && i && w) e.km = (u - e.r * i) / w;
  if (!(e.km > 0)) s.bad(u && i && w ? tr("štítek nesedí: úbytek na kotvě je větší než napětí") : tr("chybí konstanta motoru k"), tr("zadej k (V·s/rad), nebo štítek: 24 V 5 A 3000 ot/min"));
  return { ...e, ...(u && i ? { nameplate: { u, i } } : {}) };
}
function asyncMotor(s: Seg, two: { name: string; a: string; b: string; c: string }): El {
  const e: { p: number; u: number; i: number; w: number; cos: number; over?: number; start?: number; load: { nm: number } | { pct: number } } = { p: 0, u: 0, i: 0, w: 0, cos: 0, load: { pct: 100 } };
  while (s.more) {
    const k = s.key();
    if (k === "cos") {
      s.i++;
      if (/^(φ|fi|phi)$/i.test(s.w[s.i] ?? "")) s.i++;
      e.cos = s.num("cos φ", "none", (x) => x > 0 && x < 1);
    } else if (k === "over") s.i++, (e.over = s.num(tr("přetížitelnost"), "none", (x) => x > 1 && x < 10));
    else if (k === "start") s.i++, (e.start = s.num(tr("záběrný proud (násobek)"), "none", (x) => x > 1 && x < 20));
    else if (k === "load") s.i++, (e.load = hasUnit(s.w, s.i, "pct") ? { pct: s.num(tr("zátěž"), "pct", nonneg) } : { nm: s.num(tr("zátěž"), "Nm", nonneg) });
    else if (hasUnit(s.w, s.i, "W")) e.p = s.num(tr("výkon"), "W");
    else if (hasUnit(s.w, s.i, "V")) e.u = s.num(tr("jmenovité napětí"), "V");
    else if (hasUnit(s.w, s.i, "A")) e.i = s.num(tr("jmenovitý proud"), "A");
    else if (hasUnit(s.w, s.i, "rad")) e.w = s.num(tr("jmenovité otáčky"), "rad");
    else s.unknown();
  }
  const miss = [!e.p && tr("výkon"), !e.u && tr("jmenovité napětí"), !e.i && tr("jmenovitý proud"), !e.w && tr("jmenovité otáčky"), !e.cos && "cos φ"].filter(Boolean);
  if (miss.length) s.bad(tr("ze štítku chybí: {0}", miss.join(", ")));
  return { k: "A", ...two, ...e };
}

/** jeden úsek zápisu → prvky; uzly se seznamem (L1,L2,L3) udělají z prvku tři */
function elements(w: string[]): El[] {
  const name = w[0].toUpperCase();
  const kind = kindOf(w[0]);
  if (kind === "later") throw new CircuitError(name, tr("diody, tranzistory a další polovodiče výpočet zatím neumí"), tr("nahraď ho odporem nebo spínačem"));
  if (!kind) throw new CircuitError(name, tr("neznámý prvek"), tr("jméno začni písmenem druhu: U I zdroj, R L C, Z spotřebič, S spínač, F jistič nebo pojistka, W vodič, T transformátor, M motor, G síť"));
  let k: El["k"] | "G" = kind;
  let count: number = k === "M" ? 2 : NODES[k as keyof typeof NODES];
  let skip = 0;
  if (kind === "M") {
    const at = w.findIndex((x, i) => i > 1 && (WORD[fold(x)] === "dc" || WORD[fold(x)] === "async"));
    if (at < 0) throw new CircuitError(name, tr("u motoru chybí druh: dc (stejnosměrný), nebo async (třífázový asynchronní)"), tr("napiš {0}", `${sample("M")} | ${sample("A")}`));
    k = WORD[fold(w[at])] === "dc" ? "M" : "A";
    count = k === "A" ? 3 : 2;
    if (at !== count + 1) throw new CircuitError(name, tr("čekám {0} uzly, je jich {1}", count, at - 1), tr("napiš {0}", sample(k)));
    skip = 1;
  }
  const nodes = w.slice(1, 1 + count).map((x) => x.toUpperCase());
  const s = new Seg(w.slice(1 + count + skip), name, k);
  if (nodes.length < count || nodes.some((x) => !x)) s.bad(tr("čekám {0} uzly, je jich {1}", count, nodes.length));
  if (k !== "G" && !s.more) s.bad(tr("za uzly {0} chybí hodnota", nodes.join(" ")));
  if (k === "G") {
    const pre = /^3\s*x\s*(.+)$/i.exec(s.w[0] ?? "");
    if (pre) s.w[0] = pre[1];
    const q = source(s, "V");
    if (q.src.k !== "sin") return s.bad(tr("třífázové síti chybí kmitočet"));
    const src = q.src;
    return [0, 1, 2].map((i): El => ({ k: "U", name: `${name}.L${i + 1}`, a: nodes[i], b: nodes[3], src: { ...src, rms: src.rms / Math.sqrt(3), ph: src.ph - 120 * i }, r: q.r, l: q.l }));
  }
  const many = nodes.map((x) => x.split(","));
  const n = Math.max(...many.map((x) => x.length));
  if (many.some((x) => x.length !== 1 && x.length !== n) || many.some((x) => x.some((y) => !y))) s.bad(tr("seznamy uzlů nejsou stejně dlouhé"), tr("napiš třeba: {0} L1,L2,L3 A,B,C …", name));
  return Array.from({ length: n }, (_, i) => {
    const t = new Seg([...s.w], n > 1 ? `${name}.${i + 1}` : name, k);
    const e = element(t, many.map((x) => x[x.length === 1 ? 0 : i]));
    if (t.more) t.unknown();
    return e;
  });
}

/** null = jiný příkaz; chyba zápisu = výjimka s místem a opravou */
export function parseCircuitLine(line: string): CircuitCmd | null {
  const m = /^\s*(\S+?):?(?:\s+([\s\S]*))?$/.exec(line);
  if (!m || !HEAD.has(fold(m[1]))) return null;
  const wrap = (e: unknown): never => {
    throw e instanceof CircuitError ? new CircuitError(`${tr("elektrický obvod")}: ${e.where}`, e.what, e.fix) : e;
  };
  const segs = (m[2] ?? "").split(";").map((s) => s.trim()).filter(Boolean);
  if (!segs.length) throw new Error(`${tr("elektrický obvod")}: ${tr("chybí prvky")} – ${circuitUsage()}`);
  const net: Net = { els: [], ground: "", ambient: 30 };
  let chart: string[] | null = null;
  let scheme = false;
  let ground: string | undefined;
  try {
    for (const seg of segs) {
      const w = seg.split(/\s+/);
      const k = OPT[fold(w[0])];
      const num = (d: Dim, ok: (n: number) => boolean = (n) => n > 0): number => {
        const t = read(w, 1, d);
        if (!t || t.unit || !ok(t.v) || t.next !== w.length) throw new CircuitError(w[0], tr("čekám jedno číslo s jednotkou, je tu „{0}“", w.slice(1).join(" ")), circuitUsage());
        return t.v;
      };
      if (!k) {
        net.els.push(...elements(w));
        continue;
      }
      if (k === "time") net.time = num("s");
      else if (k === "drop") net.drop = num("pct");
      else if (k === "trip") net.trip = num("s");
      else if (k === "ambient") net.ambient = num("C", (x) => x > -60 && x < 70);
      else if (k === "chart") chart = w.slice(1);
      else if (k === "scheme") scheme = true;
      else if (k === "steady") net.steady = true;
      else if (!w[1]) throw new CircuitError(w[0], tr("chybí jméno uzlu"), tr("napiš třeba: {0} K", w[0]));
      else if (k === "short") net.short = w[1].toUpperCase();
      else ground = w[1].toUpperCase();
    }
    const names = new Set(net.els.flatMap((e) => [e.a, e.b, ...(e.k === "T" ? [e.c, e.d] : [])]));
    net.ground = ground ?? ["0", "GND", "ZEM", "N"].find((x) => names.has(x)) ?? "0";
    if (net.steady && net.time === undefined) throw new CircuitError(tr("od ustáleného"), tr("platí jen pro výpočet v čase"), tr("přidej třeba: čas 20 ms"));
  } catch (e) {
    wrap(e);
  }
  return { k: "solve", net, chart, scheme };
}

export const CIRCUIT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "obvod U1 A 0 24 V; R1 A B 100; [L1 B C 10 mH R 0.5;] C1 B 0 100 uF; [S1 A B sepnout 5 ms;] [čas 50 ms;] [od ustáleného;] [graf [B] [I(R1)];] [schéma]",
    en: "circuit U1 A 0 24 V; R1 A B 100; [L1 B C 10 mH R 0.5;] C1 B 0 100 uF; [S1 A B close 5 ms;] [time 50 ms;] [from steady;] [chart [B] [I(R1)];] [schematic]",
    de: "schaltung U1 A 0 24 V; R1 A B 100; [L1 B C 10 mH R 0.5;] C1 B 0 100 uF; [S1 A B ein 5 ms;] [zeit 50 ms;] [aus beharrung;] [diagramm [B] [I(R1)];] [schaltplan]",
    desc: tr("elektrický obvod: prvek = jméno, uzly, hodnota; druh určí první písmeno (U I zdroj, R L C, Z spotřebič, S spínač, F jistič nebo pojistka, W vodič, T transformátor, M motor, G třífázová síť), uzel 0 je zem. Bez slova čas spočítá ustálený stav (stejnosměrný, nebo střídavý s efektivními hodnotami a fázemi), se slovem čas průběh. Vrátí napětí uzlů, proudy, výkony a jejich bilanci; graf a schéma uloží jako obrázek SVG"),
  },
  {
    cmd: "obvod U1 L N 230 V 50 Hz Ri 0.2; F1 L A B16; W1 A K 2x25 m 1.5 mm2 Cu Iz 16 A; R1 K N 2 kW 230 V; dovoleno 3 %; zkrat K; [vypnutí 0.4 s]",
    en: "circuit U1 L N 230 V 50 Hz Ri 0.2; F1 L A B16; W1 A K 2x25 m 1.5 mm2 Cu Iz 16 A; R1 K N 2 kW 230 V; allowed 3 %; short K; [trip 0.4 s]",
    de: "schaltung U1 L N 230 V 50 Hz Ri 0.2; F1 L A B16; W1 A K 2x25 m 1.5 mm2 Cu Iz 16 A; R1 K N 2 kW 230 V; zulässig 3 %; kurzschluss K; [abschaltung 0.4 s]",
    desc: tr("úbytek napětí a jištění: 2x25 m = tam i zpět, B C D jistič, gG pojistka, Iz dovolený proud vodiče z tabulky uložení, Ri vnitřní odpor zdroje (impedance sítě); dovoleno = nejvyšší úbytek, zkrat = uzel, ve kterém se posoudí vypnutí a ohřátí vodiče. Je to výpočet, ne schválený návrh – zapojení a ochrany kontroluje elektrikář s oprávněním"),
  },
  {
    cmd: "obvod G1 L1 L2 L3 N 400 V 50 Hz; F1 L1,L2,L3 A,B,C C16; M1 A B C async 4 kW 400 V 8.2 A 1440 ot/min cos 0.83 [zátěž 20 Nm] [rozběh 6.5] [přetížitelnost 2.8]",
    en: "circuit G1 L1 L2 L3 N 400 V 50 Hz; F1 L1,L2,L3 A,B,C C16; M1 A B C async 4 kW 400 V 8.2 A 1440 rpm cos 0.83 [load 20 Nm] [starting 6.5] [overload 2.8]",
    de: "schaltung G1 L1 L2 L3 N 400 V 50 Hz; F1 L1,L2,L3 A,B,C C16; M1 A B C async 4 kW 400 V 8.2 A 1440 U/min cos 0.83 [last 20 Nm] [anlauf 6.5] [kippmoment 2.8]",
    desc: tr("třífázová síť a motor: seznam uzlů L1,L2,L3 udělá z prvku tři, motor async se zadá ze štítku; stejnosměrný motor: M1 A 0 dc R 0.5 L 1 mH k 0.05 J 1e-4 zátěž 0.2 Nm, se slovem čas spočítá i rozběh"),
  },
];
