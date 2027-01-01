import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { isa } from "../w28let/atmos";
import type { FlightLog } from "../w28let/log";
import { angleOf, BALL, fix, GAUGES, panelSvg, PITCH, speedScale, TURN_SCALE, varioScale, type Ctx } from "./panel";
import { indicated, pressureAltitude, readingsAt, STD, Tape, type Readings } from "./read";

const RAD = Math.PI / 180;
afterEach(() => setLang("cs"));
const INFO = { fuel: 1000, engines: [{ kind: "fan", idle: 0.05 }], gear: true, beta: 15 * RAD, ctrls: { e: [-25 * RAD, 20 * RAD], f: [0, 35 * RAD] } as Record<string, [number, number]>, circuits: [207e5] };
/** záznam z hodnot v čase; chybějící sloupce zůstanou chybět */
const logOf = (rows: Record<string, number>[], info: FlightLog["info"] | null = INFO): FlightLog => {
  const keys = Object.keys(rows[0]);
  return { format: "mcad-flight", version: 1, plane: "x", cols: keys.map((key) => ({ key, unit: "" })), rows: rows.map((r) => keys.map((k) => r[k])), events: [], ...(info ? { info } : {}) };
};
const at = (v: Record<string, number>, t = 0, o = {}): Readings => readingsAt(new Tape(logOf([{ t: 0, ...v }])), t, o);
const X: Ctx = { units: "metric", look: "light", info: INFO };
const live = (id: string, r: Readings, x = X) => GAUGES.find((g) => g.id === id)!.live(r, x);
/** úhel prvku ve vykresleném přístroji */
const turnOf = (svg: string, mark: string) => Number(new RegExp(`${mark}=""[^>]*rotate\\((-?[\\d.]+)`).exec(svg)![1]);

describe("výškoměr a rychloměr proti vzorcům", () => {
  it("tlaková výška obrací standardní atmosféru ve všech vrstvách", () => {
    for (const h of [-300, 0, 1, 1500, 3000, 10_999, 11_000, 11_001, 15_000, 20_000, 25_000, 32_000, 40_000]) expect(pressureAltitude(isa(h).p)).toBeCloseTo(h, 5);
    // tabulkové tlaky ISO 2533
    expect(pressureAltitude(89_874.6)).toBeCloseTo(1000, 0);
    expect(pressureAltitude(54_019.9)).toBeCloseTo(5000, 0);
    expect(pressureAltitude(22_632.1)).toBeCloseTo(11_000, 0);
  });
  it("nastavení tlaku: v místě s tlakem QNH je nula a 1 hPa posune údaj u země o 8,3 m", () => {
    for (const q of [95_000, STD, 104_000]) expect(indicated(q, q)).toBe(0);
    expect(indicated(STD, STD + 50) - indicated(STD, STD - 50)).toBeCloseTo(8.32, 1);
    // vzorec výškoměru v troposféře zapsaný jinak
    const k = 0.190263;
    for (const [p, q] of [[70_000, 99_000], [90_000, 103_000], [30_000, 101_325]]) expect(indicated(p, q)).toBeCloseTo(44_330.77 * ((q / STD) ** k - (p / STD) ** k), 0);
  });
});

describe("čtení záznamu", () => {
  it("kurz a náklon jdou přes 360° a ±180° kratší cestou", () => {
    const tape = new Tape(logOf([{ t: 0, psi: 179 * RAD, phi: 179 * RAD, theta: 0, q: 0, r: 0 }, { t: 1, psi: -179 * RAD, phi: -177 * RAD, theta: 0, q: 0, r: 0 }, { t: 2, psi: -1 * RAD, phi: 0, theta: 0, q: 0, r: 0 }, { t: 3, psi: 2 * RAD, phi: 0, theta: 0, q: 0, r: 0 }]));
    expect(readingsAt(tape, 0.5).hdg! / RAD).toBeCloseTo(180, 9);
    expect(readingsAt(tape, 0.25).roll! / RAD).toBeCloseTo(180, 9);
    expect(readingsAt(tape, 2).hdg! / RAD).toBeCloseTo(359, 9);
    expect(readingsAt(tape, 2 + 1 / 3).hdg! / RAD % 360).toBeCloseTo(0, 6);
    expect(readingsAt(tape, 3).hdg! / RAD).toBeCloseTo(2, 9);
    for (const t of [2, 2.2, 2.4, 2.9]) expect(readingsAt(tape, t).hdg!).toBeGreaterThanOrEqual(0);
    // před začátkem a za koncem platí krajní řádek
    expect(readingsAt(tape, -5).hdg).toBe(readingsAt(tape, 0).hdg);
    expect(readingsAt(tape, 99).hdg).toBe(readingsAt(tape, 3).hdg);
  });
  it("průlet svislou polohou mezi řádky neprotočí horizont", () => {
    const tape = new Tape(logOf([{ t: 0, phi: 0, psi: 0, theta: 89 * RAD }, { t: 0.1, phi: Math.PI, psi: Math.PI, theta: 89 * RAD }]));
    for (const t of [0.01, 0.049]) expect(readingsAt(tape, t).roll).toBe(0);
    expect(readingsAt(tape, 0.06).roll).toBeCloseTo(Math.PI, 9);
  });
  it("chybějící veličina je bez údaje a nic se nedomýšlí", () => {
    const r = readingsAt(new Tape(logOf([{ t: 0, theta: 0.1 }], null)), 0);
    expect(r).toMatchObject({ ias: undefined, alt: undefined, hdg: undefined, turn: undefined, ball: undefined, alpha: undefined, gear: undefined, fuel: undefined, circuits: [], engines: [], ap: undefined, warn: [] });
    for (const g of GAUGES) {
      expect(g.live(r, { ...X, info: undefined }), g.id).toContain("bez údaje");
      expect(g.live(r, { ...X, info: undefined }), g.id).not.toMatch(/NaN|undefined|data-needle/);
      expect(g.say(r, X)).toContain("bez údaje");
    }
    expect(live("engines", at({ N1: 0.5, T1: 1000 }))).toContain("otáčky: bez údaje");
  });
});

describe("ručičky", () => {
  it("rychloměr, variometr a zatáčkoměr: úhel odpovídá hodnotě a krajní hodnota stojí na dorazu", () => {
    const s = speedScale(X);
    for (const v of [0, 1, 50, 111.111, 222.222]) {
      const a = turnOf(live("speed", at({ cas: v })), "data-needle");
      expect(s.lo + ((a - s.a0) / (s.a1 - s.a0)) * (s.hi - s.lo)).toBeCloseTo(v * 3.6, 1);
    }
    expect(live("speed", at({ cas: 222.2 }))).not.toContain("mimo stupnici");
    const over = live("speed", at({ cas: 250 }));
    expect(turnOf(over, "data-needle")).toBe(s.a1);
    expect(over).toContain("mimo stupnici");
    // číslo zůstává pravdivé i za stupnicí
    expect(over).toContain(`>${fix(900)}<`);
    for (const [v, a] of [[0, -90], [10, -15], [-10, -165], [20, 60], [35, 60], [-35, -240]]) expect(turnOf(live("vario", at({ vz: v })), "data-needle")).toBe(a);
    expect(angleOf(varioScale({ units: "aviation" }), 1).a).toBe(-52.5);
    const turning = (w: number) => at({ theta: 0, phi: 0, q: 0, r: w * RAD });
    for (const [w, a] of [[0, 0], [3, 30], [-3, -30], [6, 60], [9, 60], [-9, -60]]) expect(turnOf(live("turn", turning(w)), "data-needle")).toBe(a);
    expect(TURN_SCALE.a1).toBe(60);
  });
  it("výškoměr: dvě ručičky, přechod přes tisícovku a výška pod nulou", () => {
    const hands = (h: number, units: Ctx["units"] = "metric") => [...live("altitude", at({ ps: isa(h).p }), { ...X, units }).matchAll(/rotate\((-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(hands(3250)).toEqual([117, 90]);
    expect(hands(999.9)[1]).toBeCloseTo(359.96, 2);
    expect(hands(1000.1)[1]).toBeCloseTo(0.04, 2);
    expect(hands(-100)).toEqual([356.4, 324]);
    expect(hands(12_500)[0]).toBe(90);
    expect(hands(1524, "aviation")).toEqual([180, 0].map((v) => expect.closeTo(v, 1)));
  });
  it("horizont: náklon, sklon a let na zádech", () => {
    const r = (phi: number, theta: number) => live("horizon", at({ phi: phi * RAD, theta: theta * RAD }));
    for (const [f, t] of [[0, 0], [25, 5], [-60, -20], [90, 0], [180, 3], [-179, -3], [10, 89]]) {
      const svg = r(f, t);
      expect(turnOf(svg, "data-roll")).toBeCloseTo(-f, 2);
      expect(Number(/data-pitch="" transform="translate\(0 (-?[\d.]+)/.exec(svg)![1])).toBeCloseTo(t * PITCH, 1);
    }
  });
  it("kurz: růžice se otočí proti kurzu a číslo jde z 359 na 0, nikdy 360", () => {
    for (const [p, text, a] of [[0, "000", 0], [-1, "359", -359], [-0.4, "000", -359.6], [90, "090", -90], [-90, "270", -270], [180, "180", -180]] as const) {
      const svg = live("heading", at({ psi: p * RAD, theta: 0 }));
      expect(svg).toContain(`>${text}°<`);
      expect(turnOf(svg, "data-rose")).toBeCloseTo(a, 2);
    }
    expect(live("heading", at({ psi: 1, theta: 89.9 * RAD }))).toContain("bez údaje");
  });
  it("kulička jde ke spodnímu křídlu, v rovné zatáčce stojí a v beztíži neukazuje", () => {
    const ball = (ny: number, nz: number) => live("turn", at({ ny, nz }));
    const x = (s: string) => Number(/data-ball="" cx="([\d.]+)/.exec(s)![1]);
    // stojící letadlo s pravým křídlem o 5° níž
    expect(x(ball(-Math.sin(5 * RAD), Math.cos(5 * RAD)))).toBeCloseTo(100 + 5 * BALL.per, 2);
    expect(x(ball(0, 2))).toBe(100);
    expect(x(ball(-3, 1))).toBe(100 + BALL.max);
    expect(x(ball(3, 1))).toBe(100 - BALL.max);
    for (const nz of [0, -1]) expect(ball(0.1, nz)).not.toContain("data-ball");
  });
  it("palivo, tlak a kormidla", () => {
    expect(turnOf(live("fuel", at({ fuel: 250, flow: 0.1 })), "data-needle")).toBe(-45);
    expect(live("fuel", at({ fuel: 360, flow: 0.1 }))).toContain("1:00 h");
    const h = Number(/data-bar="" x="[\d.]+" y="[\d.]+" width="16" height="([\d.]+)"/.exec(live("pressure", at({ pA: 103.5e5 })))![1]);
    expect(h).toBeCloseTo(100 / 1.2 / 2, 2);
    const slide = (e: number) => Number(/data-slide="e" x="([\d.]+)/.exec(live("surfaces", at({ e: e * RAD })))![1]) + 3;
    expect([slide(-25), slide(20), slide(-60)].map(Math.round)).toEqual([74, 150, 74]);
  });
});

describe("výstrahy", () => {
  const ids = (v: Record<string, number>, o = {}) => at({ cas: 100, leg: 0, alpha: 0, amax: 12 * RAD, ...v }, 0, o).warn.map((w) => w.id);
  it("přetažení, blízko přetažení, ne na zemi", () => {
    expect(ids({ alpha: 12 * RAD })).toEqual(["stall"]);
    expect(ids({ alpha: 10.5 * RAD })).toEqual(["stall.near"]);
    expect(ids({ alpha: 9.9 * RAD })).toEqual([]);
    expect(ids({ alpha: 15 * RAD, leg: 0.1 })).toEqual([]);
  });
  it("mez, tlak, palivo, motor a podvozek", () => {
    expect(ids({ nz: 2.6 }, { bounds: [{ key: "nz", max: 2.5 }] })).toEqual(["bound.nz"]);
    expect(ids({ nz: 2.5 }, { bounds: [{ key: "nz", max: 2.5, min: 0 }] })).toEqual([]);
    expect(ids({ pA: 103e5 })).toEqual(["pressure.A"]);
    expect(ids({ pA: 104e5 })).toEqual([]);
    expect(ids({ fuel: 179, flow: 0.1 })).toEqual(["fuel.low"]);
    expect(ids({ fuel: 181, flow: 0.1 })).toEqual([]);
    expect(ids({ fuel: 0, flow: 0 })).toEqual(["fuel"]);
    expect(ids({ N1: 0.02 })).toEqual(["engine.1"]);
    expect(ids({ agl: 100, vz: -3, gear: 0 })).toEqual(["gear"]);
    expect(ids({ agl: 100, vz: 3, gear: 0 })).toEqual([]);
  });
});

it("obrázek desky: platné SVG, tři jazyky, oba vzhledy a jednotky", () => {
  expect(at({ cas: 100, leg: 0, alpha: -0.2, amax: 0.2, amin: -0.15 }).doubts).toHaveLength(1);
  expect(at({ cas: 100, leg: 0, alpha: -0.1, amax: 0.2, amin: -0.15 }).doubts).toHaveLength(0);
  const r = at({ cas: 100, ps: 7e4, vz: 1, psi: 1, phi: 0.2, theta: 0.1, q: 0, r: 0, ny: 0, nz: 1, alpha: 0.1, amax: 0.2, N1: 0.5, T1: 1e4, thrust: 1e4, fuel: 500, flow: 0.1, e: 0, gear: 0.5 });
  for (const lang of ["cs", "en", "de"] as const) {
    setLang(lang);
    for (const look of ["light", "dark"] as const) for (const units of ["metric", "aviation"] as const) {
      const svg = panelSvg(r, { ...X, look, units });
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
    }
  }
});
