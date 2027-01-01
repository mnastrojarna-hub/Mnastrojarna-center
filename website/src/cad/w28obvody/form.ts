/** Vlna 28, LT28-04 – formulář okna Elektrický obvod: řádek seznamu ↔ kus příkazu `obvod …`. Okno počítá ze zápisu, ne vlastní cestou. */
import { getLang, tr } from "../i18n";

export type FormKind = "dc" | "ac" | "rect" | "net3" | "cur" | "R" | "L" | "C" | "Z" | "S" | "F" | "W" | "T" | "M" | "A"
  | "D" | "zener" | "LED" | "bjt" | "mos" | "oz" | "cmp" | "gate" | "ff" | "count" | "timer" | "ad" | "da" | "pid" | "out" | "pt" | "ntc" | "loop" | "strain" | "enc" | "state" | "move" | "raw";
export type Row = { id: number; kind: FormKind; name: string; nodes: string[]; v: Record<string, number>; o: Record<string, string> };
export type Setup = { time: boolean; ms: number; steady: boolean; drop: number; short: string; trip: number; /** frekvenční charakteristika od–do [Hz] a výstupní uzel */ sweep: boolean; f1: number; f2: number; out: string; /** krok programu [ms] */ step: number };
/** číselné pole: klíč, popisek, jednotka, výchozí hodnota, krok, 0 = nezadáno */
export type FieldSpec = { k: string; label: () => string; unit: string; d: number; step?: number; zero?: () => string; signed?: boolean };
const f = (k: string, label: () => string, unit: string, d: number, o: Partial<FieldSpec> = {}): FieldSpec => ({ k, label, unit, d, ...o });
/** slova příkazu v jazyce programu (pořadí cs, en, de); rozumí jim parse.ts ve všech jazycích */
const WORDS = {
  obvod: ["circuit", "schaltung"], čas: ["time", "zeit"], fáze: ["phase", "phase"], obdélník: ["square", "rechteck"], střída: ["duty", "tastgrad"], počátek: ["initial", "anfang"],
  sepnuto: ["closed", "ein"], rozepnuto: ["open", "aus"], sepnout: ["close", "ein"], rozepnout: ["open", "aus"], zátěž: ["load", "last"], rozběh: ["starting", "anlauf"],
  "od ustáleného": ["from steady", "aus beharrung"], dovoleno: ["allowed", "zulässig"], zkrat: ["short", "kurzschluss"], vypnutí: ["trip", "abschaltung"],
  zisk: ["gain", "verstärkung"], mez: ["limit", "grenze"], přeběh: ["slew", "anstieg"], čítač: ["counter", "zähler"], výstup: ["output", "ausgang"], žádaná: ["setpoint", "sollwert"], vzorek: ["sample", "abtastung"],
  rozsah: ["range", "bereich"], hodnota: ["value", "wert"], tenzo: ["strain", "dms"], enkodér: ["encoder", "drehgeber"], stav: ["state", "zustand"], přechod: ["transition", "übergang"], když: ["if", "wenn"], frekvence: ["sweep", "frequenzgang"],
} as const;
const say = (w: keyof typeof WORDS): string => (getLang() === "cs" ? w : WORDS[w][getLang() === "de" ? 1 : 0]);
const none = () => tr("0 = nezadáno");
const ri = f("ri", () => tr("Vnitřní odpor"), "Ω", 0, { step: 0.1, zero: () => tr("0 = ideální zdroj") });
const imax = f("max", () => tr("Dovolený proud"), "A", 0, { step: 0.1, zero: none });
const level = f("hi", () => tr("Úroveň logické 1"), "V", 5);
const ts = f("ts", () => tr("Vzorkování"), "ms", 1, { step: 0.1 });
const ak = () => [tr("Anoda"), tr("Katoda")];
const pmy = () => [tr("Vstup +"), tr("Vstup −"), tr("Výstup bloku")];
const xy = () => [tr("Vstup bloku"), tr("Výstup bloku")];
export type KindSpec = { letter: string; label: () => string; nodes: string[]; fields: FieldSpec[]; /** popisky uzlů */ pins?: () => string[] };
export const KINDS: Record<FormKind, KindSpec> = {
  dc: { letter: "U", label: () => tr("Zdroj stejnosměrný"), nodes: ["A", "0"], fields: [f("u", () => tr("Napětí U"), "V", 24, { signed: true }), ri] },
  ac: { letter: "U", label: () => tr("Zdroj střídavý"), nodes: ["L", "N"], fields: [f("u", () => tr("Napětí (ef.)"), "V", 230), f("f", () => tr("Kmitočet"), "Hz", 50), f("ph", () => tr("Fáze"), "°", 0, { step: 30, signed: true }), ri] },
  net3: { letter: "G", label: () => tr("Třífázová síť"), nodes: ["L1", "L2", "L3", "N"], fields: [f("u", () => tr("Sdružené napětí"), "V", 400), f("f", () => tr("Kmitočet"), "Hz", 50), ri] },
  rect: { letter: "U", label: () => tr("Zdroj obdélníkový"), nodes: ["A", "0"], fields: [f("u", () => tr("Napětí U"), "V", 24, { signed: true }), f("f", () => tr("Kmitočet"), "Hz", 1000, { step: 100 }), f("duty", () => tr("Střída"), "%", 50, { step: 5 })] },
  cur: { letter: "I", label: () => tr("Zdroj proudu"), nodes: ["A", "0"], fields: [f("i", () => tr("Proud"), "A", 1, { step: 0.1, signed: true })] },
  R: { letter: "R", label: () => tr("Odpor R"), nodes: ["A", "B"], fields: [f("r", () => tr("Odpor R"), "Ω", 100)] },
  Z: { letter: "Z", label: () => tr("Spotřebič ze štítku"), nodes: ["A", "0"], fields: [f("p", () => tr("Příkon"), "W", 2000, { step: 100 }), f("u", () => tr("Jmenovité napětí"), "V", 230), f("cos", () => tr("Účiník cos φ"), "", 1, { step: 0.05 })] },
  L: { letter: "L", label: () => tr("Cívka"), nodes: ["A", "B"], fields: [f("l", () => tr("Indukčnost"), "mH", 10), f("r", () => tr("Odpor vinutí"), "Ω", 0, { step: 0.1 })] },
  C: { letter: "C", label: () => tr("Kondenzátor"), nodes: ["A", "0"], fields: [f("c", () => tr("Kapacita"), "µF", 100), f("v0", () => tr("Počáteční napětí"), "V", 0, { signed: true })] },
  S: { letter: "S", label: () => tr("Spínač"), nodes: ["A", "B"], fields: [f("t", () => tr("Čas přepnutí"), "ms", 5)] },
  F: { letter: "F", label: () => tr("Jistič nebo pojistka"), nodes: ["A", "B"], fields: [f("i", () => tr("Jmenovitý proud"), "A", 16)] },
  W: { letter: "W", label: () => tr("Vodič, kabel"), nodes: ["A", "B"], fields: [f("len", () => tr("Délka vedení"), "m", 25), f("s", () => tr("Průřez"), "mm²", 2.5, { step: 0.5 }), f("t", () => tr("Teplota jádra"), "°C", 70, { step: 5, signed: true }), f("iz", () => tr("Dovolený proud Iz"), "A", 0, { zero: none })] },
  T: { letter: "T", label: () => tr("Transformátor"), nodes: ["A", "0", "B", "0"], fields: [f("u1", () => tr("Napětí primáru"), "V", 230), f("u2", () => tr("Napětí sekundáru"), "V", 24)] },
  M: { letter: "M", label: () => tr("Motor stejnosměrný"), nodes: ["A", "0"], fields: [f("u", () => tr("Jmenovité napětí"), "V", 24), f("i", () => tr("Jmenovitý proud"), "A", 5), f("n", () => tr("Jmenovité otáčky"), "1/min", 3000, { step: 100 }), f("r", () => tr("Odpor kotvy"), "Ω", 0.5, { step: 0.1 }), f("l", () => tr("Indukčnost kotvy"), "mH", 1, { step: 0.1 }), f("j", () => tr("Setrvačnost s rotorem"), "kg·cm²", 1, { step: 0.1 }), f("m", () => tr("Zátěž"), "N·m", 0.3, { step: 0.1 })] },
  A: { letter: "M", label: () => tr("Motor asynchronní 3f"), nodes: ["L1", "L2", "L3"], fields: [f("p", () => tr("Výkon"), "kW", 4, { step: 0.5 }), f("u", () => tr("Sdružené napětí"), "V", 400), f("i", () => tr("Jmenovitý proud"), "A", 8.2, { step: 0.1 }), f("n", () => tr("Jmenovité otáčky"), "1/min", 1440, { step: 10 }), f("cos", () => tr("Účiník cos φ"), "", 0.83, { step: 0.01 }), f("pct", () => tr("Zátěž"), "%", 100, { step: 10 }), f("start", () => tr("Záběrný proud"), "× In", 0, { step: 0.5, zero: none })] },
  D: { letter: "D", label: () => tr("Dioda"), nodes: ["A", "B"], pins: ak, fields: [f("u", () => tr("Napětí v propustném směru"), "V", 0.7, { step: 0.05 }), f("i", () => tr("při proudu"), "mA", 10), f("rs", () => tr("Odpor diody Rs"), "Ω", 0, { step: 0.01 }), imax] },
  zener: { letter: "D", label: () => tr("Zenerova dioda"), nodes: ["0", "B"], pins: ak, fields: [f("u", () => tr("Zenerovo napětí"), "V", 5.1, { step: 0.1 }), f("i", () => tr("při proudu"), "mA", 5), f("rz", () => tr("Dynamický odpor Rz"), "Ω", 10), f("max", () => tr("Dovolená ztráta"), "W", 0.5, { step: 0.1, zero: none })] },
  LED: { letter: "LED", label: () => tr("LED"), nodes: ["B", "0"], pins: ak, fields: [f("u", () => tr("Napětí v propustném směru"), "V", 2, { step: 0.1 }), f("i", () => tr("při proudu"), "mA", 20), imax] },
  bjt: { letter: "Q", label: () => tr("Tranzistor bipolární"), nodes: ["C", "B", "E"], pins: () => [tr("Kolektor C"), tr("Báze B"), tr("Emitor E")], fields: [f("beta", () => tr("Zesílení β (hFE)"), "", 100, { step: 10 }), f("ua", () => tr("Earlyho napětí"), "V", 0, { step: 10, zero: none }), f("cbe", () => tr("Kapacita Cbe"), "pF", 0), f("cbc", () => tr("Kapacita Cbc"), "pF", 0)] },
  mos: { letter: "M", label: () => tr("Tranzistor MOSFET"), nodes: ["D", "G", "0"], pins: () => ["Drain D", "Gate G", "Source S"], fields: [f("uth", () => tr("Prahové napětí Uth"), "V", 2, { step: 0.1 }), f("ron", () => tr("Odpor sepnutý Ron"), "Ω", 0.1, { step: 0.01 }), f("at", () => tr("při Ugs"), "V", 10), f("cgs", () => tr("Kapacita Cgs"), "nF", 0), imax] },
  oz: { letter: "OZ", label: () => tr("Operační zesilovač"), nodes: ["P", "M", "Y"], pins: pmy, fields: [f("gain", () => tr("Zisk bez vazby"), "", 100000, { step: 10000 }), f("lo", () => tr("Dolní mez výstupu"), "V", -12, { signed: true }), f("hi", () => tr("Horní mez výstupu"), "V", 12, { signed: true }), f("gbw", () => tr("Šířka pásma GBW"), "MHz", 1, { step: 0.1 }), f("sr", () => tr("Rychlost přeběhu"), "V/µs", 0.5, { step: 0.1 })] },
  cmp: { letter: "KOMP", label: () => tr("Komparátor"), nodes: ["P", "M", "Y"], pins: pmy, fields: [f("lo", () => tr("Dolní mez výstupu"), "V", 0, { signed: true }), f("hi", () => tr("Horní mez výstupu"), "V", 5, { signed: true })] },
  gate: { letter: "H", label: () => tr("Hradlo"), nodes: ["A", "B", "Y"], pins: () => [tr("Vstup 1"), tr("Vstup 2"), tr("Výstup bloku")], fields: [level] },
  ff: { letter: "KO", label: () => tr("Klopný obvod"), nodes: ["D", "C", "Q", "QN"], pins: () => [tr("D, T nebo S"), tr("Hodiny, nebo R"), tr("Výstup Q"), tr("Opačný výstup")], fields: [level] },
  count: { letter: "CT", label: () => tr("Čítač"), nodes: ["C", "R", "Q0", "Q1", "Q2", "Q3"], pins: () => [tr("Hodiny"), tr("Nulování"), "Q0", "Q1", "Q2", "Q3"], fields: [f("mod", () => tr("Počítá do (modulo)"), "", 16), level] },
  timer: { letter: "CS", label: () => tr("Časovač"), nodes: ["A", "Y"], pins: xy, fields: [f("t", () => tr("Čas"), "ms", 10), level] },
  ad: { letter: "AD", label: () => tr("Převodník AD (pro program)"), nodes: ["A"], pins: () => [tr("Vstup bloku")], fields: [f("bits", () => tr("Počet bitů"), "", 10), f("hi", () => tr("Rozsah"), "V", 5), ts] },
  da: { letter: "DA", label: () => tr("Převodník DA, 4 bity"), nodes: ["Q0", "Q1", "Q2", "Q3", "Y"], pins: () => [tr("Bit {0}", 0), tr("Bit {0}", 1), tr("Bit {0}", 2), tr("Bit {0}", 3), tr("Výstup bloku")], fields: [f("hi", () => tr("Rozsah"), "V", 5)] },
  pid: { letter: "PID", label: () => tr("Regulátor PID"), nodes: ["Y", "X"], pins: () => [tr("Měřená hodnota"), tr("Akční výstup")], fields: [f("sp", () => tr("Žádaná hodnota"), "V", 3, { step: 0.5, signed: true }), f("kp", () => tr("Zesílení Kp"), "", 2, { step: 0.1, signed: true }), f("ti", () => tr("Integrační čas Ti"), "ms", 10, { zero: () => tr("0 = bez složky") }), f("td", () => tr("Derivační čas Td"), "ms", 0, { zero: () => tr("0 = bez složky") }), f("lo", () => tr("Dolní mez výstupu"), "V", 0, { signed: true }), f("hi", () => tr("Horní mez výstupu"), "V", 24, { signed: true }), ts] },
  out: { letter: "Y", label: () => tr("Výstup programu"), nodes: ["X"], pins: () => [tr("Výstup bloku")], fields: [f("hi", () => tr("Rozsah"), "V", 24)] },
  pt: { letter: "B", label: () => tr("Teploměr Pt100, Pt1000"), nodes: ["A", "B"], fields: [f("t", () => tr("Teplota"), "°C", 80, { signed: true, step: 5 })] },
  ntc: { letter: "B", label: () => tr("Teploměr NTC"), nodes: ["A", "B"], fields: [f("r", () => tr("Odpor při 25 °C"), "Ω", 10000, { step: 100 }), f("b", () => tr("Konstanta B"), "K", 3950, { step: 10 }), f("t", () => tr("Teplota"), "°C", 80, { signed: true, step: 5 })] },
  loop: { letter: "B", label: () => tr("Snímač 4–20 mA"), nodes: ["A", "B"], fields: [f("lo", () => tr("Rozsah od"), "", 0, { signed: true }), f("hi", () => tr("Rozsah do"), "", 10, { signed: true }), f("v", () => tr("Měřená hodnota"), "", 4, { signed: true })] },
  strain: { letter: "B", label: () => tr("Tenzometrický můstek"), nodes: ["A", "0", "P", "M"], pins: () => [tr("Napájení +"), tr("Napájení −"), tr("Výstup +"), tr("Výstup −")], fields: [f("r", () => tr("Odpor větve"), "Ω", 350), f("q", () => tr("Citlivost"), "mV/V", 2, { step: 0.1 }), f("load", () => tr("Zatížení"), "%", 50, { signed: true, step: 10 })] },
  enc: { letter: "B", label: () => tr("Enkodér A/B"), nodes: ["A", "B"], pins: () => [tr("Stopa A"), tr("Stopa B")], fields: [f("imp", () => tr("Impulzů na otáčku"), "", 100), f("n", () => tr("Otáčky hřídele"), "1/min", 600, { step: 10 })] },
  state: { letter: "#", label: () => tr("Program: stav"), nodes: [], fields: [] },
  move: { letter: "#", label: () => tr("Program: přechod"), nodes: [], fields: [] },
  raw: { letter: "#", label: () => tr("Vlastní zápis prvku"), nodes: [], fields: [] },
};
/** skupiny v nabídce Přidat prvek */
export const GROUPS: { label: () => string; kinds: FormKind[] }[] = [
  { label: () => tr("Zdroje"), kinds: ["dc", "ac", "rect", "net3", "cur"] },
  { label: () => tr("Odpory, spínače, vedení, motory"), kinds: ["R", "L", "C", "Z", "S", "F", "W", "T", "M", "A"] },
  { label: () => tr("Polovodiče a zesilovače"), kinds: ["D", "zener", "LED", "bjt", "mos", "oz", "cmp"] },
  { label: () => tr("Číslicová část a regulace"), kinds: ["gate", "ff", "count", "timer", "ad", "da", "pid", "out", "state", "move"] },
  { label: () => tr("Snímače"), kinds: ["pt", "ntc", "loop", "strain", "enc"] },
  { label: () => tr("Ostatní"), kinds: ["raw"] },
];
/** textová pole řádku */
export const TEXTS: Partial<Record<FormKind, { k: string; label: () => string; hint?: () => string; wide?: boolean }[]>> = {
  state: [{ k: "name", label: () => tr("Jméno stavu") }, { k: "set", label: () => tr("Nastaví výstupy"), hint: () => tr("třeba Y1=24") }],
  move: [{ k: "from", label: () => tr("Ze stavu") }, { k: "to", label: () => tr("Do stavu") }, { k: "when", label: () => tr("Podmínka přechodu"), hint: () => tr("třeba U(T) > 12 a t > 2 ms"), wide: true }],
  raw: [{ k: "raw", label: () => tr("Zápis jako v příkazu"), hint: () => tr("třeba H1 A B C Y nand"), wide: true }],
};
/** volby z nabídky u prvků */
export const CHOICES: Partial<Record<FormKind, { k: string; label: () => string; of: () => [string, string][] }[]>> = {
  S: [{ k: "s", label: () => tr("Stav spínače"), of: () => [["on", tr("sepnutý")], ["off", tr("rozepnutý")], ["close", tr("sepne v čase")], ["open", tr("rozepne v čase")]] }],
  F: [{ k: "type", label: () => tr("Druh"), of: () => [["B", tr("jistič B")], ["C", tr("jistič C")], ["D", tr("jistič D")], ["gG", tr("pojistka gG")]] }],
  W: [{ k: "mat", label: () => tr("Materiál"), of: () => [["Cu", tr("měď")], ["Al", tr("hliník")]] }, { k: "loop", label: () => tr("Cesta proudu"), of: () => [["2", tr("tam i zpět")], ["1", tr("jedna žíla")]] }],
  bjt: [{ k: "pol", label: () => tr("Druh"), of: () => [["npn", "NPN"], ["pnp", "PNP"]] }],
  mos: [{ k: "pol", label: () => tr("Druh"), of: () => [["nmos", tr("kanál N")], ["pmos", tr("kanál P")]] }],
  gate: [{ k: "fn", label: () => tr("Druh"), of: () => ["and", "or", "nand", "nor", "xor", "xnor"].map((x) => [x, x.toUpperCase()]) }],
  ff: [{ k: "fn", label: () => tr("Druh"), of: () => [["dko", "D"], ["tko", "T"], ["rsko", "RS"]] }],
  timer: [{ k: "fn", label: () => tr("Druh"), of: () => [["ton", tr("zpožděné zapnutí TON")], ["tof", tr("zpožděné vypnutí TOF")], ["tp", tr("impulz TP")]] }],
  pt: [{ k: "fn", label: () => tr("Druh"), of: () => [["pt100", "Pt100"], ["pt1000", "Pt1000"]] }],
};
const s = (v: number) => String(v);
/** výchozí text nového řádku programu podle toho, co v obvodu už je */
function texts(kind: FormKind, rows: readonly Row[]): Record<string, string> {
  const st = rows.filter((x) => x.kind === "state").map((x) => x.o.name);
  const y = rows.find((x) => x.kind === "out");
  if (kind === "state") return { name: `S${st.length + 1}`, set: y ? `${y.name}=0` : "" };
  if (kind === "move") return { from: st[0] ?? "S1", to: st[1] ?? st[0] ?? "S1", when: "t > 10 ms" };
  return kind === "raw" ? { raw: "R100 A B 100" } : {};
}
/** jméno řádku v seznamu; program a vlastní zápis nemají číslo prvku */
export const rowName = (r: Row): string => (r.kind === "state" ? r.o.name || "?" : r.kind === "move" ? "→" : r.kind === "raw" ? (r.o.raw.trim().split(/\s+/)[0] || "?").toUpperCase() : r.name);
export function newRow(kind: FormKind, rows: readonly Row[], o: Partial<Pick<Row, "nodes" | "v" | "o">> = {}): Row {
  const k = KINDS[kind];
  let n = 1;
  while (rows.some((r) => r.name === `${k.letter}${n}`)) n++;
  return {
    id: 1 + Math.max(0, ...rows.map((r) => r.id)), kind, name: `${k.letter}${n}`, nodes: [...(o.nodes ?? k.nodes)],
    v: { ...Object.fromEntries(k.fields.map((x) => [x.k, x.d])), ...o.v },
    o: { ...Object.fromEntries((CHOICES[kind] ?? []).map((c) => [c.k, c.of()[0][0]])), ...Object.fromEntries((TEXTS[kind] ?? []).map((x) => [x.k, ""])), ...texts(kind, rows), ...o.o },
  };
}
const clean = (t: string): string => t.replace(/;/g, " ").trim().replace(/\s+/g, " ");
/** hodnota řádku tak, jak ji čte příkaz */
export function rowValue(r: Row): string {
  const { v, o } = r;
  const inner = v.ri ? ` Ri ${s(v.ri)}` : "";
  const max = v.max ? ` max ${s(v.max)} ${r.kind === "zener" ? "W" : "A"}` : "";
  const range = `${say("mez")} ${s(v.lo)} ${s(v.hi)} V`;
  const own = (k: string, u: string) => (v[k] ? ` ${k[0].toUpperCase()}${k.slice(1)} ${s(v[k])} ${u}` : "");
  switch (r.kind) {
    case "D": return `${s(v.u)} V ${s(v.i)} mA${v.rs ? ` Rs ${s(v.rs)}` : ""}${max}`;
    case "zener": return `zener ${s(v.u)} V ${s(v.i)} mA Rz ${s(v.rz)}${max}`;
    case "LED": return `${s(v.u)} V ${s(v.i)} mA${max}`;
    case "bjt": return `${o.pol} beta ${s(v.beta)}${own("ua", "V")}${own("cbe", "pF")}${own("cbc", "pF")}`;
    case "mos": return `${o.pol} Uth ${s(v.uth)} V Ron ${s(v.ron)} ${{ cs: "při", en: "at", de: "bei" }[getLang() as string] ?? "at"} ${s(v.at)} V${own("cgs", "nF")}${max}`;
    case "oz": return `${say("zisk")} ${s(v.gain)} ${range} GBW ${s(v.gbw)} MHz ${say("přeběh")} ${s(v.sr)} V/us`;
    case "cmp": return range;
    case "gate": case "ff": return `${o.fn} ${s(v.hi)} V`;
    case "count": return `${say("čítač")} modulo ${s(v.mod)} ${s(v.hi)} V`;
    case "timer": return `${o.fn} ${s(v.t)} ms ${s(v.hi)} V`;
    case "ad": return `ad ${s(v.bits)} bit ${s(v.hi)} V ${say("vzorek")} ${s(v.ts)} ms`;
    case "da": return `da ${s(v.hi)} V`;
    case "pid": return `pid ${say("žádaná")} ${s(v.sp)} V Kp ${s(v.kp)}${own("ti", "ms")}${own("td", "ms")} ${range} ${say("vzorek")} ${s(v.ts)} ms`;
    case "out": return `${say("výstup")} ${s(v.hi)} V`;
    case "pt": return `${o.fn} ${s(v.t)} °C`;
    case "ntc": return `ntc ${s(v.r)} ${s(v.b)} ${s(v.t)} °C`;
    case "loop": return `4-20mA ${say("rozsah")} ${s(v.lo)} ${s(v.hi)} ${say("hodnota")} ${s(v.v)}`;
    case "strain": return `${say("tenzo")} ${s(v.r)} ${s(v.q)} mV/V ${s(v.load)} %`;
    case "enc": return `${say("enkodér")} ${s(v.imp)} ${s(v.n)} rpm`;
    case "state": return clean(o.set);
    case "move": return `${o.from} → ${o.to}: ${clean(o.when)}`;
    case "raw": return clean(o.raw).split(" ").slice(1).join(" ");
    case "dc": return `${s(v.u)} V${inner}`;
    case "ac": return `${s(v.u)} V ${s(v.f)} Hz${v.ph ? ` ${say("fáze")} ${s(v.ph)}` : ""}${inner}`;
    case "net3": return `${s(v.u)} V ${s(v.f)} Hz${inner}`;
    case "rect": return `${say("obdélník")} ${s(v.u)} V ${s(v.f)} Hz ${say("střída")} ${s(v.duty)}`;
    case "cur": return `${s(v.i)} A`;
    case "R": return `${s(v.r)}`;
    case "Z": return `${s(v.p)} W ${s(v.u)} V${v.cos === 1 ? "" : ` cos ${s(v.cos)}`}`;
    case "L": return `${s(v.l)} mH${v.r ? ` R ${s(v.r)}` : ""}`;
    case "C": return `${s(v.c)} uF${v.v0 ? ` ${say("počátek")} ${s(v.v0)} V` : ""}`;
    case "S": return o.s === "on" ? say("sepnuto") : o.s === "off" ? say("rozepnuto") : `${o.s === "close" ? say("sepnout") : say("rozepnout")} ${s(v.t)} ms`;
    case "F": return `${o.type}${s(v.i)}`;
    case "W": return `${o.loop === "2" ? "2x" : ""}${s(v.len)} m ${s(v.s)} mm2 ${o.mat} ${s(v.t)} °C${v.iz ? ` Iz ${s(v.iz)} A` : ""}`;
    case "T": return `${s(v.u1)}/${s(v.u2)}`;
    case "M": return `dc ${s(v.u)} V ${s(v.i)} A ${s(v.n)} rpm R ${s(v.r)} L ${s(v.l)} mH J ${s(v.j)} kgcm2 ${say("zátěž")} ${s(v.m)} Nm`;
    case "A": return `async ${s(v.p)} kW ${s(v.u)} V ${s(v.i)} A ${s(v.n)} rpm cos ${s(v.cos)}${v.pct === 100 ? "" : ` ${say("zátěž")} ${s(v.pct)} %`}${v.start ? ` ${say("rozběh")} ${s(v.start)}` : ""}`;
  }
}
/** hodnota pro seznam v okně: značky a desetinná čárka místo zápisu příkazu */
export const rowText = (r: Row): string => {
  const t = rowValue(r).replace(/mm2/g, "mm²").replace("kgcm2", "kg·cm²").replace("uF", "µF").replace("V/us", "V/µs").replace("rpm", "1/min").replace(/2x(?=\d)/, "2×");
  const u = r.kind === "R" ? `${t} Ω` : t;
  return getLang() === "en" ? u : u.replace(/(\d)\.(\d)/g, "$1,$2");
};
/** celý příkaz v jazyce programu */
export function formLine(rows: readonly Row[], c: Setup): string {
  const word = (t: string) => clean(t).replace(/ /g, "_") || "?";
  const seg = rows.map((r) =>
    r.kind === "raw" ? clean(r.o.raw)
    : r.kind === "state" ? `${say("stav")} ${word(r.o.name)} ${clean(r.o.set)}`.trim()
    : r.kind === "move" ? `${say("přechod")} ${word(r.o.from)} ${word(r.o.to)} ${say("když")} ${clean(r.o.when)}`
    : `${r.name} ${r.nodes.map((n) => n.trim().replace(/[\s;]+/g, "") || "?").join(" ")} ${rowValue(r)}`).filter(Boolean);
  if (rows.some((r) => r.kind === "state")) seg.push(`program ${s(c.step)} ms`);
  if (c.sweep) seg.push(`${say("frekvence")} ${s(c.f1)} Hz ${s(c.f2)} Hz${c.out.trim() ? ` ${say("výstup")} ${word(c.out)}` : ""}`);
  if (c.time) seg.push(`${say("čas")} ${s(c.ms)} ms`, ...(c.steady ? [say("od ustáleného")] : []));
  if (c.drop) seg.push(`${say("dovoleno")} ${s(c.drop)} %`);
  if (c.short.trim()) seg.push(`${say("zkrat")} ${c.short.trim()}`, `${say("vypnutí")} ${s(c.trip)} s`);
  return `${say("obvod")} ${seg.join("; ")}`;
}
export const SETUP: Setup = { time: false, ms: 50, steady: false, drop: 0, short: "", trip: 0.4, sweep: false, f1: 10, f2: 1_000_000, out: "", step: 1 };
export type ExampleId = "feed" | "rc" | "three" | "dcmotor" | "start3" | "rectifier" | "amp" | "invert" | "osc" | "pid" | "program";
export const exampleName = (k: ExampleId): string => ({ feed: tr("Přívod 230 V s jističem"), rc: tr("Nabíjení kondenzátoru"), three: tr("Třífázové topení, jedna fáze slabší"), dcmotor: tr("Rozběh stejnosměrného motoru"), start3: tr("Asynchronní motor s jističem"),
  rectifier: tr("Usměrňovač a stabilizátor 5 V"), amp: tr("Tranzistorový zesilovač, frekvenční charakteristika"), invert: tr("Invertující zesilovač 10×"), osc: tr("Generátor s komparátorem"), pid: tr("Regulátor PID"), program: tr("Dvoupolohová regulace programem") })[k];
export function example(k: ExampleId): { rows: Row[]; setup: Setup } {
  const rows: Row[] = [];
  const add = (kind: FormKind, nodes: string[], v: Record<string, number> = {}, o: Record<string, string> = {}) => rows.push(newRow(kind, rows, { nodes, v, o }));
  if (k === "feed") {
    add("ac", ["L", "N"], { ri: 0.2 }), add("F", ["L", "A"]), add("W", ["A", "K"], { iz: 21 }), add("Z", ["K", "N"]);
    return { rows, setup: { ...SETUP, drop: 3, short: "K" } };
  }
  if (k === "rc") {
    add("dc", ["A", "0"]), add("R", ["A", "B"]), add("C", ["B", "0"]);
    return { rows, setup: { ...SETUP, time: true } };
  }
  if (k === "dcmotor") {
    add("dc", ["A", "0"]), add("F", ["A", "B"], { i: 16 }, { type: "gG" }), add("M", ["B", "0"]);
    return { rows, setup: { ...SETUP, time: true, ms: 100 } };
  }
  if (k === "rectifier") {
    add("ac", ["A", "0"], { u: 9, ri: 0.5 }), add("D", ["A", "B"], { rs: 0.05 }), add("C", ["B", "0"], { c: 1000 }), add("R", ["B", "K"], { r: 150 }), add("zener", ["0", "K"]), add("R", ["K", "0"], { r: 1000 });
    return { rows, setup: { ...SETUP, time: true, ms: 100 } };
  }
  if (k === "amp") {
    add("dc", ["P", "0"], { u: 12 }), add("ac", ["X", "0"], { u: 0.001, f: 1000 }), add("C", ["X", "B"], { c: 1 }), add("R", ["P", "B"], { r: 82000 }), add("R", ["B", "0"], { r: 18000 });
    add("R", ["P", "K"], { r: 4700 }), add("R", ["E", "0"], { r: 1000 }), add("C", ["E", "0"]), add("bjt", ["K", "B", "E"], { beta: 200, ua: 100, cbe: 20, cbc: 5 });
    return { rows, setup: { ...SETUP, sweep: true, f2: 10_000_000, out: "K" } };
  }
  if (k === "invert") {
    add("dc", ["X", "0"], { u: 0.5 }), add("R", ["X", "M"], { r: 1000 }), add("R", ["M", "Y"], { r: 10000 }), add("oz", ["0", "M", "Y"]);
    return { rows, setup: SETUP };
  }
  if (k === "osc") {
    add("cmp", ["P", "M", "Y"], { lo: 0, hi: 5 }), add("dc", ["V", "0"], { u: 5 }), add("R", ["V", "P"], { r: 10000 }), add("R", ["P", "0"], { r: 10000 }), add("R", ["Y", "P"], { r: 10000 });
    add("R", ["Y", "M"], { r: 10000 }), add("C", ["M", "0"], { c: 0.1 });
    return { rows, setup: { ...SETUP, time: true, ms: 10 } };
  }
  if (k === "pid") {
    add("pid", ["Y", "X"]), add("R", ["X", "Y"], { r: 10000 }), add("C", ["Y", "0"], { c: 1 });
    return { rows, setup: { ...SETUP, time: true, ms: 60 } };
  }
  if (k === "program") {
    add("out", ["X"]), add("R", ["X", "T"], { r: 10000 }), add("C", ["T", "0"], { c: 1 });
    add("state", [], {}, { name: "S1", set: "Y1=24" }), add("state", [], {}, { name: "S2", set: "Y1=0" });
    add("move", [], {}, { from: "S1", to: "S2", when: "U(T) > 12" }), add("move", [], {}, { from: "S2", to: "S1", when: "U(T) < 8" });
    return { rows, setup: { ...SETUP, time: true, ms: 60 } };
  }
  add("net3", ["L1", "L2", "L3", "N"]);
  if (k === "three") {
    for (const [i, r] of [[1, 20], [2, 20], [3, 40]]) add("R", [`L${i}`, "N"], { r });
    return { rows, setup: SETUP };
  }
  add("F", ["L1,L2,L3", "A,B,C"], {}, { type: "D" }), add("A", ["A", "B", "C"], { start: 7 });
  return { rows, setup: SETUP };
}
