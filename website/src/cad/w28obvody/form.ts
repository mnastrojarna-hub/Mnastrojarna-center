/** Vlna 28, LT28-04 – formulář okna Elektrický obvod: řádek seznamu ↔ kus příkazu `obvod …`. Okno počítá ze zápisu, ne vlastní cestou. */
import { getLang, tr } from "../i18n";

export type FormKind = "dc" | "ac" | "rect" | "net3" | "cur" | "R" | "L" | "C" | "Z" | "S" | "F" | "W" | "T" | "M" | "A";
export type Row = { id: number; kind: FormKind; name: string; nodes: string[]; v: Record<string, number>; o: Record<string, string> };
export type Setup = { time: boolean; ms: number; steady: boolean; drop: number; short: string; trip: number };
/** číselné pole: klíč, popisek, jednotka, výchozí hodnota, krok, 0 = nezadáno */
export type FieldSpec = { k: string; label: () => string; unit: string; d: number; step?: number; zero?: () => string; signed?: boolean };
const f = (k: string, label: () => string, unit: string, d: number, o: Partial<FieldSpec> = {}): FieldSpec => ({ k, label, unit, d, ...o });
/** slova příkazu v jazyce programu (pořadí cs, en, de); rozumí jim parse.ts ve všech jazycích */
const WORDS = {
  obvod: ["circuit", "schaltung"], čas: ["time", "zeit"], fáze: ["phase", "phase"], obdélník: ["square", "rechteck"], střída: ["duty", "tastgrad"], počátek: ["initial", "anfang"],
  sepnuto: ["closed", "ein"], rozepnuto: ["open", "aus"], sepnout: ["close", "ein"], rozepnout: ["open", "aus"], zátěž: ["load", "last"], rozběh: ["starting", "anlauf"],
  "od ustáleného": ["from steady", "aus beharrung"], dovoleno: ["allowed", "zulässig"], zkrat: ["short", "kurzschluss"], vypnutí: ["trip", "abschaltung"],
} as const;
const say = (w: keyof typeof WORDS): string => (getLang() === "cs" ? w : WORDS[w][getLang() === "de" ? 1 : 0]);
const none = () => tr("0 = nezadáno");
const ri = f("ri", () => tr("Vnitřní odpor"), "Ω", 0, { step: 0.1, zero: () => tr("0 = ideální zdroj") });
export type KindSpec = { letter: string; label: () => string; nodes: string[]; fields: FieldSpec[] };
export const KINDS: Record<FormKind, KindSpec> = {
  dc: { letter: "U", label: () => tr("Zdroj stejnosměrný"), nodes: ["A", "0"], fields: [f("u", () => tr("Napětí"), "V", 24, { signed: true }), ri] },
  ac: { letter: "U", label: () => tr("Zdroj střídavý"), nodes: ["L", "N"], fields: [f("u", () => tr("Napětí (ef.)"), "V", 230), f("f", () => tr("Kmitočet"), "Hz", 50), f("ph", () => tr("Fáze"), "°", 0, { step: 30, signed: true }), ri] },
  net3: { letter: "G", label: () => tr("Třífázová síť"), nodes: ["L1", "L2", "L3", "N"], fields: [f("u", () => tr("Sdružené napětí"), "V", 400), f("f", () => tr("Kmitočet"), "Hz", 50), ri] },
  rect: { letter: "U", label: () => tr("Zdroj obdélníkový"), nodes: ["A", "0"], fields: [f("u", () => tr("Napětí"), "V", 24, { signed: true }), f("f", () => tr("Kmitočet"), "Hz", 1000, { step: 100 }), f("duty", () => tr("Střída"), "%", 50, { step: 5 })] },
  cur: { letter: "I", label: () => tr("Zdroj proudu"), nodes: ["A", "0"], fields: [f("i", () => tr("Proud"), "A", 1, { step: 0.1, signed: true })] },
  R: { letter: "R", label: () => tr("Odpor"), nodes: ["A", "B"], fields: [f("r", () => tr("Odpor"), "Ω", 100)] },
  Z: { letter: "Z", label: () => tr("Spotřebič ze štítku"), nodes: ["A", "0"], fields: [f("p", () => tr("Příkon"), "W", 2000, { step: 100 }), f("u", () => tr("Jmenovité napětí"), "V", 230), f("cos", () => tr("Účiník cos φ"), "", 1, { step: 0.05 })] },
  L: { letter: "L", label: () => tr("Cívka"), nodes: ["A", "B"], fields: [f("l", () => tr("Indukčnost"), "mH", 10), f("r", () => tr("Odpor vinutí"), "Ω", 0, { step: 0.1 })] },
  C: { letter: "C", label: () => tr("Kondenzátor"), nodes: ["A", "0"], fields: [f("c", () => tr("Kapacita"), "µF", 100), f("v0", () => tr("Počáteční napětí"), "V", 0, { signed: true })] },
  S: { letter: "S", label: () => tr("Spínač"), nodes: ["A", "B"], fields: [f("t", () => tr("Čas přepnutí"), "ms", 5)] },
  F: { letter: "F", label: () => tr("Jistič nebo pojistka"), nodes: ["A", "B"], fields: [f("i", () => tr("Jmenovitý proud"), "A", 16)] },
  W: { letter: "W", label: () => tr("Vodič, kabel"), nodes: ["A", "B"], fields: [f("len", () => tr("Délka vedení"), "m", 25), f("s", () => tr("Průřez"), "mm²", 2.5, { step: 0.5 }), f("t", () => tr("Teplota jádra"), "°C", 70, { step: 5, signed: true }), f("iz", () => tr("Dovolený proud Iz"), "A", 0, { zero: none })] },
  T: { letter: "T", label: () => tr("Transformátor"), nodes: ["A", "0", "B", "0"], fields: [f("u1", () => tr("Napětí primáru"), "V", 230), f("u2", () => tr("Napětí sekundáru"), "V", 24)] },
  M: { letter: "M", label: () => tr("Motor stejnosměrný"), nodes: ["A", "0"], fields: [f("u", () => tr("Jmenovité napětí"), "V", 24), f("i", () => tr("Jmenovitý proud"), "A", 5), f("n", () => tr("Jmenovité otáčky"), "1/min", 3000, { step: 100 }), f("r", () => tr("Odpor kotvy"), "Ω", 0.5, { step: 0.1 }), f("l", () => tr("Indukčnost kotvy"), "mH", 1, { step: 0.1 }), f("j", () => tr("Setrvačnost s rotorem"), "kg·cm²", 1, { step: 0.1 }), f("m", () => tr("Zátěž"), "N·m", 0.3, { step: 0.1 })] },
  A: { letter: "M", label: () => tr("Motor asynchronní 3f"), nodes: ["L1", "L2", "L3"], fields: [f("p", () => tr("Výkon"), "kW", 4, { step: 0.5 }), f("u", () => tr("Sdružené napětí"), "V", 400), f("i", () => tr("Jmenovitý proud"), "A", 8.2, { step: 0.1 }), f("n", () => tr("Jmenovité otáčky"), "1/min", 1440, { step: 10 }), f("cos", () => tr("Účiník cos φ"), "", 0.83, { step: 0.01 }), f("pct", () => tr("Zátěž"), "%", 100, { step: 10 }), f("start", () => tr("Záběrný proud"), "× In", 0, { step: 0.5, zero: none })] },
};
/** volby z nabídky u prvků */
export const CHOICES: Partial<Record<FormKind, { k: string; label: () => string; of: () => [string, string][] }[]>> = {
  S: [{ k: "s", label: () => tr("Stav"), of: () => [["on", tr("sepnutý")], ["off", tr("rozepnutý")], ["close", tr("sepne v čase")], ["open", tr("rozepne v čase")]] }],
  F: [{ k: "type", label: () => tr("Druh"), of: () => [["B", tr("jistič B")], ["C", tr("jistič C")], ["D", tr("jistič D")], ["gG", tr("pojistka gG")]] }],
  W: [{ k: "mat", label: () => tr("Materiál"), of: () => [["Cu", tr("měď")], ["Al", tr("hliník")]] }, { k: "loop", label: () => tr("Cesta proudu"), of: () => [["2", tr("tam i zpět")], ["1", tr("jedna žíla")]] }],
};
const s = (v: number) => String(v);
export function newRow(kind: FormKind, rows: readonly Row[], o: Partial<Pick<Row, "nodes" | "v" | "o">> = {}): Row {
  const k = KINDS[kind];
  let n = 1;
  while (rows.some((r) => r.name === `${k.letter}${n}`)) n++;
  return {
    id: 1 + Math.max(0, ...rows.map((r) => r.id)), kind, name: `${k.letter}${n}`, nodes: [...(o.nodes ?? k.nodes)],
    v: { ...Object.fromEntries(k.fields.map((x) => [x.k, x.d])), ...o.v },
    o: { ...Object.fromEntries((CHOICES[kind] ?? []).map((c) => [c.k, c.of()[0][0]])), ...o.o },
  };
}
/** hodnota řádku tak, jak ji čte příkaz */
export function rowValue(r: Row): string {
  const { v, o } = r;
  const inner = v.ri ? ` Ri ${s(v.ri)}` : "";
  switch (r.kind) {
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
  const t = rowValue(r).replace(/mm2/g, "mm²").replace("kgcm2", "kg·cm²").replace("uF", "µF").replace("rpm", "1/min").replace(/2x(?=\d)/, "2×");
  const u = r.kind === "R" ? `${t} Ω` : t;
  return getLang() === "en" ? u : u.replace(/(\d)\.(\d)/g, "$1,$2");
};
/** celý příkaz v jazyce programu */
export function formLine(rows: readonly Row[], c: Setup): string {
  const seg = rows.map((r) => `${r.name} ${r.nodes.map((n) => n.trim().replace(/[\s;]+/g, "") || "?").join(" ")} ${rowValue(r)}`);
  if (c.time) seg.push(`${say("čas")} ${s(c.ms)} ms`, ...(c.steady ? [say("od ustáleného")] : []));
  if (c.drop) seg.push(`${say("dovoleno")} ${s(c.drop)} %`);
  if (c.short.trim()) seg.push(`${say("zkrat")} ${c.short.trim()}`, `${say("vypnutí")} ${s(c.trip)} s`);
  return `${say("obvod")} ${seg.join("; ")}`;
}
export const SETUP: Setup = { time: false, ms: 50, steady: false, drop: 0, short: "", trip: 0.4 };
export type ExampleId = "feed" | "rc" | "three" | "dcmotor" | "start3";
export const exampleName = (k: ExampleId): string => ({ feed: tr("Přívod 230 V s jističem"), rc: tr("Nabíjení kondenzátoru"), three: tr("Třífázové topení, jedna fáze slabší"), dcmotor: tr("Rozběh stejnosměrného motoru"), start3: tr("Asynchronní motor s jističem") })[k];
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
  add("net3", ["L1", "L2", "L3", "N"]);
  if (k === "three") {
    for (const [i, r] of [[1, 20], [2, 20], [3, 40]]) add("R", [`L${i}`, "N"], { r });
    return { rows, setup: SETUP };
  }
  add("F", ["L1,L2,L3", "A,B,C"], {}, { type: "D" }), add("A", ["A", "B", "C"], { start: 7 });
  return { rows, setup: SETUP };
}
