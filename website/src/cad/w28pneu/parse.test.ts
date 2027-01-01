/** LT28-03, PN28-05: zápis příkazu pneumatika v češtině, angličtině a němčině; řádek z okna; chyby. */
import { describe, expect, it } from "vitest";
import { pneuLine } from "./line";
import { parsePneuLine, PNEU_COMMANDS } from "./parse";

const round = (x: unknown) => JSON.parse(JSON.stringify(x, (_, v) => (v === Infinity ? "inf" : typeof v === "number" ? Number(v.toPrecision(6)) : v)));
const LINES: [string, string, string][] = [
  [
    "pneumatika válec 50/20 zdvih 200 tlak 6 bar rozvodič C 5 b 0,3 přestavení 20 ms hmotnost 20 sklon 90 síla 300 N tahem tření 60 rozjezd 80 hadice 6 délka 2 škrcení vysouvání 1 škrcení zasouvání 0.8 tlumení 20 vzdušník 5 l přívod C 2 dovoleno 0,6 s dopad 0,2 m/s cykly 20/min graf",
    "pneumatics cylinder 50/20 stroke 200 pressure 6 bar valve C 5 b 0.3 shift 20 ms mass 20 angle 90 force 300 N pull friction 60 breakaway 80 hose 6 length 2 throttle extend 1 throttle retract 0.8 cushion 20 tank 5 l supply C 2 allowed 0.6 s impact 0.2 m/s cycles 20/min chart",
    "pneumatik zylinder 50/20 hub 200 druck 6 bar ventil C 5 b 0.3 schaltzeit 20 ms masse 20 neigung 90 kraft 300 N ziehend reibung 60 losbrechen 80 schlauch 6 länge 2 drossel ausfahren 1 drossel einfahren 0.8 dämpfung 20 behälter 5 l zuluft C 2 zulässig 0.6 s aufprall 0.2 m/s zyklen 20/min diagramm",
  ],
  ["pneumatika nádoba 10 l plnění tlak 6 bar z 0,5 bar do 5 bar tryska 2 součinitel 0,8 dovoleno 10 s", "pneumatics tank 10 l fill pressure 6 bar from 0.5 bar to 5 bar nozzle 2 coefficient 0.8 allowed 10 s", "pneumatik behälter 10 l füllen druck 6 bar von 0.5 bar auf 5 bar düse 2 beiwert 0.8 zulässig 10 s"],
  [
    "pneumatika návrh síla 500 N zdvih 200 čas 0,5 s tlak 6 bar hmotnost 20 svisle rezerva 25 řada ISO 15552 vedené hadice 6 délka 2 tlumení 20 cykly 20/min",
    "pneumatics design force 500 N stroke 200 time 0.5 s pressure 6 bar mass 20 vertical reserve 25 series 15552 guided hose 6 length 2 cushion 20 cycles 20/min",
    "pneumatik auslegung kraft 500 N hub 200 zeit 0.5 s druck 6 bar masse 20 senkrecht reserve 25 reihe 15552 geführt schlauch 6 länge 2 dämpfung 20 zyklen 20/min",
  ],
  [
    "pneumatika kroky A+ B+ prodleva 0,2 s A-&B- tlak 6 bar rozvodič C 5 škrcení 1 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100 hmotnost 3 dovoleno 3 s",
    "pneumatics steps A+ B+ pause 0.2 s A-&B- pressure 6 bar valve C 5 throttle 1 cylinder A 50/20 stroke 200 cylinder B 32/12 stroke 100 mass 3 allowed 3 s",
    "pneumatik schritte a+ b+ pause 0.2 s a-&b- druck 6 bar ventil C 5 drossel 1 zylinder A 50/20 hub 200 zylinder B 32/12 hub 100 masse 3 zulässig 3 s",
  ],
];
describe("rozbor řádku pneumatika", () => {
  it("tři jazyky dají stejné zadání a řádek z okna se přečte zpět stejně", () => {
    for (const [cs, en, de] of LINES) {
      const a = parsePneuLine(cs)!;
      expect(round(parsePneuLine(en)), en).toEqual(round(a));
      expect(round(parsePneuLine(de)), de).toEqual(round(a));
      const line = pneuLine(a);
      expect(round(parsePneuLine(line)), line).toEqual(round(a));
    }
    for (const t of [
      "pneumatika válec 32/12 zdvih 50 tlak 6 rozvodič 5/3 odvětraný Qn 750 l/min zastavit 20 vysunout",
      "pneumatika válec 20/8 zdvih 25 tlak 6 rozvodič 3/2 C 1 pružina 20 35 škrcení přívod 0.5 mrtvý 2 cm3 tlumení 5 C 0.1",
      "pneumatika nádoba 5 l vyprázdnění tlak 6 C 1 b 0.25 izotermicky graf",
      "pneumatika návrh síla 200 N tahem zdvih 100 tlak 5 průměr 32 volné bezpečnost 3 tření 20",
    ]) {
      const a = parsePneuLine(t)!;
      expect(round(parsePneuLine(pneuLine(a))), pneuLine(a)).toEqual(round(a));
    }
  });
  it("jednotky jdou do SI a výchozí volby jsou vidět v zadání", () => {
    const a = parsePneuLine(LINES[0][0])!;
    if (a.k !== "cylinder") throw new Error("není válec");
    expect(a.job).toMatchObject({ c: { D: 0.05, d: 0.02, stroke: 0.2, mass: 20, valve: { C: expect.closeTo(5e-8, 15), b: 0.3, shift: 0.02 }, load: { f: 300, pull: true } }, s: { p: 6e5, tank: expect.closeTo(5e-3, 9) }, soft: 0.02, limit: 0.6 });
    const q = parsePneuLine("pneumatika válec 20/8 zdvih 25 tlak 6 rozvodič 3/2 C 1")!;
    // jednočinný bez zadané pružiny: 10 až 15 % síly pístu 188,5 N
    expect(q.k === "cylinder" && q.job.c.spring!.f0).toBeCloseTo(18.85, 2);
  });
  it("chyba říká, co chybí; nic se nedoplní potichu", () => {
    expect(parsePneuLine("měřit těleso")).toBeNull();
    for (const [t, m] of [
      ["pneumatika", /válec, nádoba, návrh, nebo kroky/],
      ["pneumatika válec 50/20 zdvih 200 rozvodič C 5", /chybí tlak/],
      ["pneumatika válec 50/20 tlak 6 rozvodič C 5", /chybí zdvih/],
      ["pneumatika válec zdvih 200 tlak 6 rozvodič C 5", /průměr pístu/],
      ["pneumatika válec 50/20 zdvih 200 tlak 6", /průtok rozvodiče/],
      ["pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič 5/2", /za „rozvodič“ chybí průtok/],
      ["pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 zastavit 100", /5\/3/],
      ["pneumatika válec 50/20 zdvih 200 tlak 6 kg rozvodič C 5", /nerozumím „kg“/],
      ["pneumatika nádoba 10 l tlak 6 tryska 2", /plnění, nebo vyprázdnění/],
      ["pneumatika nádoba 10 l plnění tlak 6", /průchod/],
      ["pneumatika návrh zdvih 200 tlak 6", /chybí síla/],
      ["pneumatika kroky tlak 6", /sled kroků/],
      ["pneumatika kroky A+ tlak 6 rozvodič C 5", /chybí válce/],
      ["pneumatika kroky A+ tlak 6 rozvodič C 5 válec A zdvih 5", /válec A: chybí průměr/],
    ] as [string, RegExp][]) expect(() => parsePneuLine(t), t).toThrow(m);
  });
  it("vzory z nápovědy bez závorek jdou napsat v každém jazyce", () => {
    for (const c of PNEU_COMMANDS) for (const t of [c.cmd, c.en, c.de]) {
      const plain = t.replace(/\[(?:[^[\]]|\[[^\]]*\])*\]/g, "").split(" | ")[0].replace(/(\S+)\|\S+/g, "$1").trim();
      expect(parsePneuLine(plain), plain).toBeTruthy();
    }
  });
});
