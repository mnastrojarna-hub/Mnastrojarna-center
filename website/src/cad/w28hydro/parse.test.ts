/** LT28-02: zápis příkazu hydraulika v čase v češtině, angličtině a němčině; stará ustálená zadání zůstávají beze změny. */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { solveCylinder } from "../w28potrubi/cylinder";
import { parseFlowLine } from "../w28potrubi/parse";
import { cylKv } from "../w28potrubi/text";
import { HYDRO_COMMANDS, parseHydroLine, type HydroCmd } from "./parse";

const cyl = (t: string) => {
  const c = parseHydroLine(t);
  if (c?.k !== "cylinder") throw new Error(`není válec v čase: ${t}`);
  return c.job;
};
const flat = (x: unknown) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Number(v.toPrecision(8)) : v)));

describe("zápis hydrauliky v čase", () => {
  it("ustálený válec SI28-02 zůstává: stejná cesta a stejná čísla jako před změnou", () => {
    // ručně: S1 = π/4·63² = 3117,2 mm², S2 = π/4·(63²−36²) = 2099,4 mm²; 160 bar → 49,876 kN a 33,590 kN; 40 l/min → 0,21387 a 0,31756 m/s
    const line = "hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400";
    expect(parseHydroLine(line)).toBeNull();
    expect(parseAgentText(line).ops.map((o) => o.k)).toEqual(["flow"]);
    const old = parseFlowLine(line);
    if (old?.k !== "cylinder") throw new Error("není ustálený válec");
    const kv = cylKv(solveCylinder(old.in), old.in);
    expect(kv).toBe("piston=63mm rod=36mm p=160bar area=31.1725cm2 area.ring=20.9937cm2 q=40l/min out.force=49875.9N out.v=0.21386m/s out.time=1.87s out.back=26.939l/min out.power=10666.7W in.force=33589.9N in.v=0.31756m/s in.time=1.26s in.back=59.394l/min in.power=10666.7W hydraulic=10666.7W verdict=open");
    for (const t of [
      "hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400 síla 40 kN tahem",
      "hydraulika válec D 63 d 36 tlak 160 rychlost 0.1 zdvih 400 protitlak 5 účinnost 95",
      "hydraulics cylinder 63/36 pressure 160 bar flow 40 l/min stroke 400 force 40 kN pull back-pressure 5 bar efficiency 95",
      "hydraulik zylinder 63/36 druck 160 bar geschwindigkeit 0,1 m/s hub 400 kraft 40 kN ziehend gegendruck 5 bar wirkungsgrad 95",
      "hydraulika olej 46 průtok 40 průměr 16 délka 6",
      "hydraulika",
      "pneumatika válec 50/20",
    ])
      expect(parseHydroLine(t), t).toBeNull();
    expect(parseAgentText("hydraulika olej 46 průtok 40 průměr 16 délka 6").ops.map((o) => o.k)).toEqual(["flow"]);
  });
  it("nové slovo znamená výpočet v čase; jednotky a výchozí hodnoty", () => {
    expect(parseHydroLine("hydraulika válec 63/36 zdvih 400 tlak 160 bar průtok 40 l/min v čase")?.k).toBe("cylinder");
    const j = cyl("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar hmotnost 500 síla 30 kN hadice 12 délka 3 olej 32 50 °C vzduch 2 % modul 1500 MPa dovoleno 2 s dopad 0.1 m/s nejvýš 250 bar cykly 10/min");
    expect(j.c).toMatchObject({ D: 0.063, d: 0.036, stroke: 0.4, mass: 500, load: { f: 30_000, pull: false }, line: { d: 0.012, l: 3, hose: true } });
    // k = Q/√Δp: 0,001 m³/s / √500000 Pa = 1,41421e−6
    expect(j.c.valve.k).toBeCloseTo(1.414214e-6, 11);
    expect(j.s).toMatchObject({ p: 16e6, q: expect.closeTo(40 / 60_000, 9), etaV: 0.95, etaM: 0.92 });
    expect(j.oil).toMatchObject({ K: 1.5e9, air: 0.02 });
    expect(j).toMatchObject({ limit: 2, impact: 0.1, pmax: 25e6, rate: 10 });
  });
  it("clona podle výtokové rovnice, servo podle spádu na obou hranách, netěsnost podle tlaku", () => {
    const s = parseHydroLine("hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar frekvence 80 Hz útlum 0.6 z 100 na 300 zesílení 15 přesnost 0.5");
    if (s?.k !== "servo") throw new Error("není servo");
    // 70 bar na dvou hranách = 35 bar na jedné: 6,6667e−4 / √3,5e6 = 3,56348e−7
    expect(s.job.c.servo!.k).toBeCloseTo(3.56348e-7, 11);
    expect(s.job).toMatchObject({ from: 0.1, to: 0.3, gain: 15, band: 0.0005, c: { servo: { f: 80, zeta: 0.6 } } });
    const a = parseHydroLine("hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5 součinitel 0.6 potřeba 2 l adiabaticky");
    if (a?.k !== "acc") throw new Error("není akumulátor");
    expect(a.in).toMatchObject({ V: 0.01, p0: 9e6, from: 16e6, to: 10e6, need: 0.002, n: 1.4 });
    expect(a.in.k! / (0.6 * (Math.PI / 4) * 0.005 ** 2 * Math.sqrt(2 / a.in.oil.rho))).toBeCloseTo(1, 6);
    expect(cyl("hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 netěsnost 0.1 l/min").c.leak! * 16e6 * 60_000).toBeCloseTo(0.1, 6);
  });
  it("angličtina a němčina dají stejné zadání a vzory z nápovědy jdou přečíst", () => {
    const cs = cyl("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar hmotnost 500 síla 30 kN tahem hadice 12 délka 3 tlumení 20 dovoleno 2 s");
    expect(flat(cyl("hydraulics cylinder 63/36 stroke 400 pressure 160 bar pump 40 l/min valve 60 l/min 5 bar mass 500 force 30 kN pull hose 12 length 3 cushion 20 allowed 2 s"))).toEqual(flat(cs));
    expect(flat(cyl("hydraulik zylinder 63/36 hub 400 druck 160 bar pumpe 40 l/min wegeventil 60 l/min 5 bar masse 500 kraft 30 kN ziehend schlauch 12 länge 3 dämpfung 20 zulässig 2 s"))).toEqual(flat(cs));
    /** vzor: z možností vezme první, hranaté závorky jednou vynechá a jednou použije */
    const fill = (t: string, all: boolean): string => {
      let s = t;
      while (/\[[^[\]]*\]/.test(s)) s = s.replace(/\[([^[\]]*)\]/, (_, x: string) => (all ? x.split("|")[0] : ""));
      return s.replace(/\s+/g, " ").trim();
    };
    for (const c of HYDRO_COMMANDS) {
      const got: (HydroCmd | null)[] = [];
      for (const t of [c.cmd, c.en, c.de]) {
        expect(parseHydroLine(fill(t, false)), t).toBeTruthy();
        // střed 4/3, pružina a podobné volby se vylučují; kontroluje se, že žádné slovo není neznámé
        let text = "";
        try { got.push(parseHydroLine(fill(t, true))); } catch (e) { text = (e as Error).message; }
        expect(text, fill(t, true)).not.toMatch(/nerozumím|jednotku|chybí číslo/);
      }
      if (got.length === 3) for (const g of got) expect(flat(g)).toEqual(flat(got[0]));
    }
  });
  it("chyba říká, co chybí", () => {
    for (const [t, m] of [
      ["hydraulika válec čerpadlo 40 tlak 160 zdvih 400", /chybí průměr pístu/],
      ["hydraulika válec 63/36 čerpadlo 40 tlak 160", /chybí zdvih/],
      ["hydraulika válec 63/36 zdvih 400 čerpadlo 40", /chybí tlak/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 hmotnost 50", /chybí průtok čerpadla/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 kg", /nerozumím „kg“/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 akumulátor 10 l", /chybí plnicí tlak/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 akumulátor 10 l plnicí 170", /nižší než tlak čerpadla/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 rozvaděč 60 zastavit 100", /jen rozvaděč 4\/3/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo 40 zesílení 5", /patří k hydraulika servo/],
      ["hydraulika válec 63/36 zdvih 400 tlak 160 čerpadlo", /za „čerpadlo“ chybí číslo/],
      ["hydraulika servo 63/36 zdvih 400 tlak 160 čerpadlo 40 na 300 zesílení 10", /chybí průtok ventilu/],
      ["hydraulika servo 63/36 zdvih 400 tlak 160 čerpadlo 40 ventil 40 na 300", /chybí zesílení/],
      ["hydraulika akumulátor 10 l z 160 bar na 100 bar", /chybí plnicí tlak/],
      ["hydraulika ráz průtok 40 tlak 100", /chybí potrubí/],
      ["hydraulika kroky tlak 160", /chybí sled/],
      ["hydraulika kroky A+ A- tlak 160 čerpadlo 40", /chybí válce/],
      ["hydraulika kroky A+ A- tlak 160 čerpadlo 40 válec A 63/36", /válec A: chybí zdvih/],
    ] as [string, RegExp][]) expect(() => parseHydroLine(t), t).toThrow(m);
  });
});
