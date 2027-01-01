/** LT28-04: zápis obvodu a srozumitelné odmítnutí chybného zadání – kde je chyba a co opravit. */
import { describe, expect, it } from "vitest";
import { CIRCUIT_COMMANDS, parseCircuitLine } from "./parse";
import { example, formLine, KINDS, newRow, SETUP, type FormKind, type Row } from "./form";
import { setLang } from "../i18n";
import { pick, schemeSvg, waveSvg } from "./picture";
import { solveCircuit } from "./solve";
import { circuitKv, circuitLines } from "./text";
import { factor, read } from "./units";

const fail = (t: string): string => {
  try {
    const c = parseCircuitLine(`obvod ${t}`)!;
    solveCircuit(c.net);
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};

describe("hodnoty", () => {
  it("předpony a jednotky; m = mili, M = mega", () => {
    const v = (s: string, d: Parameters<typeof read>[2]) => read(s.split(" "), 0, d)?.v;
    expect(v("4k7", "ohm")).toBe(4700);
    expect(v("4,7 kΩ", "ohm")).toBe(4700);
    expect(v("2M2", "ohm")).toBe(2.2e6);
    expect(v("10m", "ohm")).toBe(0.01);
    expect(v("100uF", "F")).toBeCloseTo(1e-4, 12);
    expect(v("100 µF", "F")).toBeCloseTo(1e-4, 12);
    expect(v("2 kW", "W")).toBe(2000);
    expect(v("3000 ot/min", "rad")).toBeCloseTo(314.159, 2);
    expect(v("1e-4", "J")).toBe(1e-4);
    expect(factor("constructor", "ohm")).toBeUndefined();
  });
});
describe("zápis", () => {
  it("jiný příkaz vrátí null, EN a DE dají totéž co čeština", () => {
    expect(parseCircuitLine("potrubí voda")).toBeNull();
    const cs = parseCircuitLine("obvod U1 A 0 24 V; S1 A B sepnout 5 ms; R1 B 0 100; čas 50 ms; graf")!;
    expect(parseCircuitLine("circuit U1 A 0 24 V; S1 A B close 5 ms; R1 B 0 100; time 50 ms; chart")).toEqual(cs);
    expect(parseCircuitLine("schaltung U1 A 0 24 V; S1 A B ein 5 ms; R1 B 0 100; zeit 50 ms; diagramm")).toEqual(cs);
  });
  it("ukázky v nápovědě jdou spočítat ve všech třech jazycích", () => {
    for (const c of CIRCUIT_COMMANDS) for (const t of [c.cmd, c.en, c.de]) expect(() => solveCircuit(parseCircuitLine(t.replace(/\[(B|I\(R1\))\]/g, "$1").replace(/[[\]]/g, "").replace(/S1 A B [^;]+;/, ""))!.net), t).not.toThrow();
  });
  it("středník na konci a seznam uzlů pro tři fáze", () => {
    const n = parseCircuitLine("obvod G1 L1 L2 L3 N 3x400 V 50 Hz; R1 L1,L2,L3 N 10;")!.net;
    expect(n.els.map((e) => e.name)).toEqual(["G1.L1", "G1.L2", "G1.L3", "R1.1", "R1.2", "R1.3"]);
    expect(n.ground).toBe("N");
  });
});
describe("chybné zadání řekne kde a co opravit", () => {
  const cases: [string, RegExp][] = [
    ["", /chybí prvky/],
    ["U1 A 0 24 V; R1 A B", /R1: za uzly A B chybí hodnota – napiš R1 A B 100/],
    ["U1 A 0 24 V; R1 A 0 abc", /R1: odpor: místo „abc“ čekám číslo/],
    ["U1 A 0 24 V; R1 A 0 10 V", /R1: nerozumím „V“/],
    ["U1 A 0 24 V; R1 A 0 -5", /R1: odpor má neplatnou hodnotu -5/],
    ["U1 A 0 24 V; X1 A 0 5", /X1: neznámý prvek – jméno začni písmenem/],
    ["U1 A 0 24 V; TY1 A B; R1 B 0 100", /TY1: tyristory.* zatím neumí/],
    ["U1 A 0 24 V", /^$/],
    ["U1 A B 24 V; R1 A B 10", /chybí uzel 0/],
    ["U1 A 0 24 V; R1 A 0 10; R2 K M 5", /uzly K, M: nemá cestu k nule \(připojeno: R2\).*spoj/],
    ["U1 A 0 24 V; S1 A 0 sepnuto", /U1: zdroj je zkratovaný přes S1/],
    ["U1 A 0 24 V; U2 A 0 12 V; R1 A 0 1", /U2, U1: smyčka zdrojů/],
    ["U1 A 0 24 V; L1 A 0 10 mH", /L1: cívka bez odporu.* zkrat na zdroji U1/],
    ["U1 A 0 24 V; C1 A 0 1 uF; čas 1 ms", /C1: kondenzátor je přímo na zdroji U1/],
    ["U1 A 0 24 V; R1 A B 5; C1 B 0 1 uF; C2 B D 1 uF; C3 D 0 1 uF", /uzel D: nemá stejnosměrnou cestu k nule/],
    ["I1 A 0 1 A; R1 B 0 5", /uzel A: proud zdroje I1 nemá kudy/],
    ["U1 A 0 230 V 50 Hz; T1 A 0 B C 230/24; R1 B C 10", /uzly B, C: sekundár transformátoru T1 není spojený s nulou/],
    ["U1 A 0 24 V; T1 A 0 B 0 230/24; R1 B 0 10", /T1: transformátor stejnosměrné/],
    ["U1 A 0 24 V; R1 A 0 5; R1 A 0 6", /R1: jméno má víc prvků/],
    ["U1 A 0 230 V 50 Hz; U2 B 0 230 V 60 Hz; R1 A B 5", /různý kmitočet \(50, 60 Hz\).*čas 20 ms/],
    ["U1 A 0 obdélník 5 V 1 kHz; R1 A 0 5", /U1: obdélníkový průběh nemá ustálenou/],
    ["U1 A 0 24 V; M1 A 0 R 1", /M1: u motoru chybí druh/],
    ["U1 A 0 24 V; M1 A 0 dc R 1", /M1: chybí konstanta motoru/],
    ["U1 A 0 24 V; W1 A B 25 1,5; R1 B 0 5", /W1: u čísla „25“ chybí jednotka m nebo mm2/],
    ["G1 L1 L2 L3 N 400 V 50 Hz; M1 L1 L2 L3 async 4 kW 400 V 8,2 A 1440 ot/min", /M1: ze štítku chybí: cos φ/],
    ["G1 L1 L2 L3 N 400 V 50 Hz; M1 L1 L2 L3 async 4 kW 400 V 8,2 A 1500 ot/min cos 0,8", /M1: štítkové otáčky nesedí/],
    ["U1 A 0 24 V; R1 A 0 5; zkrat Q", /zkrat Q: takový uzel v obvodu není/],
    ["U1 A 0 24 V; R1 A 0 5; čas", /čas: čekám jedno číslo/],
    ["U1 A 0 10 V 50 Hz; L1 A B 10 mH; C1 B 0 253,3029591 uF; C2 A 0 1 uF", /^$/],
  ];
  it.each(cases)("%s", (t, want) => expect(fail(t)).toMatch(want));
  it("rozpojená cívka: výsledek je orientační a řekne proč", () => {
    const r = solveCircuit(parseCircuitLine("obvod U1 A 0 24 V; S1 A B rozepnout 50 ms; L1 B 0 100 mH R 10; čas 60 ms")!.net);
    expect(r.doubts.join()).toMatch(/S1 .*jiskra/);
    expect(circuitKv(r)).toMatch(/reliable=no/);
  });
  it("překlep ve jménu uzlu se ohlásí, i když obvod jde spočítat", () => {
    expect(solveCircuit(parseCircuitLine("obvod U1 A 0 24 V; R1 A B 5; R2 A 0 5")!.net).notes.join()).toMatch(/B \(R1\)/);
  });
});
describe("výpis a obrázky", () => {
  it("první řádek je závěr, strojový řádek má jednotky, graf a schéma jsou platné SVG", () => {
    const c = parseCircuitLine("obvod U1 L N 230 V 50 Hz Ri 0,2; F1 L A B16; W1 A K 2x25 m 2,5 mm2 Iz 21 A; R1 K N 2 kW 230 V; dovoleno 3 %")!;
    const r = solveCircuit(c.net);
    expect(circuitLines(r, c.net)[0]).toMatch(/^VYHOVUJE: /);
    expect(circuitLines(r, c.net).join("\n")).toMatch(/elektrikář s oprávněním/);
    expect(circuitKv(r)).toMatch(/mode=ac f=50Hz u=L:\d+\.\d+V\/-?[\d.e-]+deg,.* drop\.pct=\d.* verdict=ok reliable=yes/);
    expect(waveSvg(r)).toMatch(/^<svg .*<polyline/);
    expect(schemeSvg(c.net)).toMatch(/^<svg .*F1.*W1/);
    expect(pick(r, ["K", "I(R1)", "Q9"])).toMatchObject({ nodes: ["K"], els: ["R1"], lost: ["Q9"] });
  });
});
describe("okno skládá tentýž příkaz", () => {
  it("ukázky z okna jdou spočítat a ve všech jazycích znamenají totéž", async () => {
    for (const k of ["feed", "rc", "three", "dcmotor", "start3", "rectifier", "amp", "invert", "osc", "pid", "program"] as const) {
      const e = example(k);
      const cs = parseCircuitLine(formLine(e.rows, e.setup))!;
      const r = solveCircuit(cs.net);
      expect(r.doubts, k).toEqual([]);
      for (const l of ["en", "de"] as const) {
        setLang(l);
        const line = formLine(e.rows, e.setup);
        setLang("cs");
        expect(parseCircuitLine(line), line).toEqual(cs);
      }
    }
  });
  it("každý druh prvku z nabídky dá čitelný řádek, i se všemi volbami", () => {
    const rows: Row[] = [];
    for (const k of Object.keys(KINDS) as FormKind[]) rows.push(newRow(k, rows));
    for (const s of ["on", "off", "close", "open"]) rows.push(newRow("S", rows, { o: { s } }));
    const c = parseCircuitLine(formLine(rows, { ...SETUP, time: true, steady: true, drop: 3, short: "K" }))!;
    // síť je za tři zdroje, můstek za čtyři odpory, enkodér za dvě stopy; stav, přechod prvek nejsou
    expect(c.net.els.length).toBe(rows.length + 2 + 3 + 1 - 2);
    expect(c.net.program).toMatchObject({ states: [{ name: "S1" }], moves: [{ from: "S1", to: "S1" }] });
    expect(c.net).toMatchObject({ time: 0.05, steady: true, drop: 3, short: "K", trip: 0.4 });
  });
});
