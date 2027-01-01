/** LT28-06: zápis soustavy v češtině, angličtině a němčině; převody jednotek jsou spočtené ručně v poznámkách. */
import { afterAll, describe, expect, it } from "vitest";
import { loadLang, setLang, type CadLang } from "../i18n";
import { EXAMPLES, exampleLine, formLine, newRow, openLine } from "./form";
import type { El } from "./model";
import { parseSystemLine, sampleOf, SYSTEM_COMMANDS } from "./parse";
import { runSystem } from "./run";
import type { Word } from "./words";

const sys = (t: string) => parseSystemLine(`soustava ${t}`)!.sys;
const el = (t: string, name: string): El => sys(t).els.find((e) => e.name === name)!;
const flat = (x: unknown) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Number(v.toPrecision(9)) : v)));
const fill = (t: string, all: boolean): string => t.replace(/\[([^[\]]*)\]/g, (_, x: string) => (all ? x : "")).replace(/\s+/g, " ").trim();

describe("zápis soustavy", () => {
  it("jednotky: mm, ot/min, stupně, kN, bar, ms, mH", () => {
    // 1500 ot/min = 157,0796 rad/s; 30° = 0,5235988 rad; stoupání 5 mm → 5/(2π) mm/rad = 0,795775 mm
    expect(el("w = skok 1500 ot/min v 100 ms; čas 1 s", "w")).toMatchObject({ v: expect.closeTo(157.079633, 5), dim: "rad/s", t: 0.1 });
    expect(el("M = hmota 5 kg dorazy 0 300 mm sklon 30; čas 1 s", "M")).toMatchObject({ lo: 0, hi: 0.3, tilt: expect.closeTo(0.5235988, 6), rot: false });
    expect(el("M = hmota 5 kg dorazy -20 300; čas 1 s", "M")).toMatchObject({ lo: -0.02, hi: 0.3 });
    expect(el("M = hmota 5 kg; F = síla M -5 kN; čas 1 s", "F")).toMatchObject({ v: -5000 });
    expect(el("R = setrvačník 0.01 kgm2; S = šroub R stoupání 5 mm hmota 40 kg; čas 1 s", "S")).toMatchObject({ rot: false, m: 40, r: expect.closeTo(7.95775e-4, 9) });
    expect(el("R = setrvačník 0.01 kgm2; P = převod R 10; čas 1 s", "P")).toMatchObject({ rot: true, r: 0.1 });
    // pastorek z posuvné hmoty: 1/30 mm = 33,333 rad/m; páka stejně
    expect(el("M = hmota 5 kg; P = pastorek M poloměr 30 mm; čas 1 s", "P")).toMatchObject({ rot: true, r: expect.closeTo(33.3333, 3) });
    expect(el("M = hmota 5 kg; K = pružina M 2 N/mm volná 10 mm předpětí 5 N; čas 1 s", "K")).toMatchObject({ c: 2000, x0: 0.01, pre: 5 });
    expect(sys("M = hmota 5 kg; čas 500 ms; cíl M.x 100 mm ±1 mm do 0.3 s přejezd 5 %; mez M.v nejvýš 2 m/s").goals[0]).toEqual({ s: "M.x", to: 0.1, band: { v: 0.001, rel: false }, by: 0.3, over: { v: 0.05, rel: true } });
  });
  it("vzorečky, PID s Ti a Td, filtr derivace se přizná", () => {
    expect(el("w = konst 1; a = konst 2; e = w - a + 0.5; čas 1 s", "e")).toMatchObject({ k: "sum", in: [{ s: "w", m: 1 }, { s: "a", m: -1 }, { s: 0.5, m: 1 }] });
    expect(el("w = konst 1; a = konst 2; e = w -a; čas 1 s", "e")).toMatchObject({ k: "sum", in: [{ s: "w", m: 1 }, { s: "a", m: -1 }] });
    expect(el("w = konst 1; y = 3 * w; čas 1 s", "y")).toMatchObject({ k: "gain", K: 3 });
    expect(el("w = konst 1; a = konst 2; y = w * a; čas 1 s", "y")).toMatchObject({ k: "mul" });
    expect(el("M = hmota 1 kg; y = M.x > 50 mm; čas 1 s", "y")).toMatchObject({ k: "cmp", op: ">", b: 0.05 });
    // Ti = 0,5 s, Td = 50 ms: I = 4/0,5 = 8, D = 4·0,05 = 0,2; filtr (D/P)/10 = 5 ms
    const c = parseSystemLine("soustava w = konst 1; u = pid w P 4 Ti 0.5 s Td 50 ms; čas 1 s")!;
    expect(flat(c.sys.els[1])).toMatchObject({ P: 4, I: 8, D: 0.2, Tf: 0.005 });
    expect(c.notes.join()).toMatch(/u: filtr derivace.*5 ms/);
  });
  it("vzory příručky: tři jazyky dají stejné zadání a každý jde spočítat", () => {
    for (const c of SYSTEM_COMMANDS)
      for (const all of [false, true]) {
        const got = [c.cmd, c.en, c.de].map((t) => parseSystemLine(fill(t, all)));
        expect(got[0], c.cmd).toBeTruthy();
        expect(flat(got[1])).toEqual(flat(got[0]));
        expect(flat(got[2])).toEqual(flat(got[0]));
        if (!all) expect(runSystem(got[0]!).r.balance.err, c.cmd).toBeLessThan(0.005);
      }
  });
  it("chyba říká, kde a co opravit", () => {
    for (const [t, m] of [
      ["", /chybí prvky/],
      ["w = skok 1", /chybí čas výpočtu/],
      ["w = skok 100 mm; W = konst 1; čas 1 s", /W je použité dvakrát/],
      ["w = blabla 1; čas 1 s", /druh „blabla“ neznám/],
      ["M = hmota; čas 1 s", /M: chybí hmotnost/],
      ["M = hmota 5 kg; K = pružina M 200 kg; čas 1 s", /K: tuhost: jednotka kg sem nepatří/],
      ["M = hmota 5 kg; w = skok 100; e = w - M.x; čas 1 s", /w nemá jednotku, ale M.x je v mm.*100 mm/],
      ["w = konst 1; y = derivace w; čas 1 s", /derivace potřebuje filtr/],
      ["w = konst 1; y = přenos w 1 0 0 / 1 2; čas 1 s", /vyšší řád/],
      ["w = konst 1; y = relé w 1 1; čas 1 s", /hystereze/],
      ["w = konst 1; y = omezení w 5 1; čas 1 s", /dolní mez musí být menší/],
      ["M = hmota 5 kg; cíl M.x 100; čas 1 s", /chybí jednotka.*mm/],
      ["M = hmota 5 kg; cíl M.x 1 bar; čas 1 s", /je v mm, ne v bar/],
      ["u = konst 1; V = hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40; čas 1 s", /chybí řízení/],
      ["u = konst 1; V = hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 síla 5 kN řízení u; čas 1 s", /jinými prvky/],
      ["u = konst 1; M = motor R 1 k 0.05; čas 1 s", /motoru chybí napětí/],
      ["O = obvod U1 A 0 24 V | Q1 A 0 5; čas 1 s", /O/],
    ] as [string, RegExp][]) expect(() => parseSystemLine(`soustava ${t}`), t).toThrow(m);
    expect(parseSystemLine("obvod U1 A 0 24 V; R1 A 0 5")).toBeNull();
  });
  it("neznámý signál a smyčka bez řešení se odmítnou až při sestavení, se jménem prvku", () => {
    expect(() => runSystem(parseSystemLine("soustava e = w - 1; čas 1 s")!)).toThrow(/w/);
    expect(() => runSystem(parseSystemLine("soustava a = zesílení b 1; b = a + 1; čas 1 s")!)).toThrow(/smyčk/);
  });
  it("ukázky v okně: rozložení na řádky a složení zpět je stejný příkaz a vyjde očekávaný závěr", () => {
    for (const k of EXAMPLES) {
      const o = openLine(exampleLine(k));
      const a = parseSystemLine(exampleLine(k))!.sys;
      expect(flat(parseSystemLine(formLine(o.rows, o.setup))!.sys), k).toEqual(flat(a));
      const r = runSystem(parseSystemLine(exampleLine(k))!);
      expect(r.verdict.state, `${k}: ${r.lines[0]}`).toBe("ok");
    }
    expect(newRow("mass", [{ id: 4, name: "m", text: "" }])).toMatchObject({ id: 5, name: "M2" });
  });
  afterAll(() => setLang("cs"));
  it("vzory prvků pro okno jdou přečíst ve všech jazycích", async () => {
    const all: Word[] = ["const", "step", "ramp", "sine", "series", "input", "sum", "mul", "div", "gain", "abs", "sqrt", "sin", "cos", "square", "int", "der", "tf", "lag", "pt2", "limit", "slew", "dead", "play", "delay", "relay", "table", "map", "more", "less", "and", "or", "not", "switch", "latch", "timer", "states", "pid", "hold", "ztf", "mass", "rotor", "gear", "screw", "pinion", "lever", "spring", "damper", "stopper", "force", "torque", "motor", "circuit", "hydro", "pneu"];
    const first: unknown[] = [];
    const cs: Record<string, unknown> = {};
    for (const lang of ["cs", "en", "de"] as CadLang[]) {
      await loadLang(lang);
      setLang(lang);
      all.forEach((w, i) => {
        const s = sampleOf(w).replace(/\[[^\]]*\]/g, "");
        const got = flat(parseSystemLine(`soustava ${s}; ${{ cs: "čas", en: "time", de: "zeit" }[lang]} 1 s`)!.sys.els);
        first[i] ??= got;
        expect(got, `${lang}: ${s}`).toEqual(first[i]);
      });
      for (const k of EXAMPLES) {
        const o = openLine(exampleLine(k));
        const back = flat(parseSystemLine(formLine(o.rows, o.setup))!.sys);
        expect(back, `${lang} ${k}`).toEqual(flat(parseSystemLine(exampleLine(k))!.sys));
        expect(back).toEqual((cs[k] ??= back));
      }
    }
  });
});
