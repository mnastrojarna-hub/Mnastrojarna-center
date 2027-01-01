/** Vlna 28, LT28-10 – ověření řízení: válec proti úplné síti oleje z LT28-02, vzorce, tlumič proti vlastním číslům, autopilot, porucha. */
import { describe, expect, it } from "vitest";
import { PATM } from "../w28pneu/air";
import { stored } from "../w28hydro/oil";
import type { HydRam, Power } from "../w28hydro/sim";
import { Sim } from "../w28soustava/sim";
import type { El } from "../w28soustava/model";
import { fly, P, trimmed } from "./job";
import { logOf } from "./log";
import { linearize } from "./modes";
import { parseFlightLine } from "./parse";
import { damped, dutchWith, zeta } from "./pilot";
import { capacity, edgeOf, hingeMoment, ramSpeed, type Ram } from "./rig";
import { runFlight } from "./run";

const RAD = Math.PI / 180;
const off = (a: number, b: number) => Math.abs(a / b - 1);
const cmd = (s: string) => parseFlightLine(s)!;
const LOW = "let ukázka; výška 3 km; rychlost 150 m/s";
const go = (s: string) => {
  const c = cmd(s);
  const f = fly(c.job);
  const row = (t: number) => f.sim.rows[Math.max(0, f.sim.ts.findIndex((x) => x >= t))];
  return { c, f, rig: c.job.rig!, end: (k: string) => f.sim.b.val[f.sim.slot(k)], max: (k: string) => f.sim.max[f.sim.slot(k)], min: (k: string) => f.sim.min[f.sim.slot(k)], at: (k: string, t: number) => row(t)[f.sim.slot(k)] };
};
const SET = 200e5;
const ram: Ram = { A: 2e-3, arm: 0.1, on: [0], rate: 2, f: 100, zeta: 0.7, gain: 20 };
const k = edgeOf(ram, SET);

describe("válec kormidla", () => {
  it("rychlost naprázdno, se zátěží a s obtokem druhého okruhu podle vzorců", () => {
    const v0 = ram.rate * ram.arm;
    const F = (x: number) => x * SET * ram.A;
    const one = (s: number, f: number) => ramSpeed(ram, k, s, F(f), [SET], [SET]);
    expect(off(one(1, 0), v0)).toBeLessThan(1e-12);
    for (const x of [-0.9, -0.5, 0.3]) expect(off(one(1, x), v0 * Math.sqrt(1 + x))).toBeLessThan(5e-4);
    expect(one(1, -1.1)).toBe(0);
    expect(one(0, 0.7)).toBe(0);
    const two: Ram = { ...ram, on: [0, 1] };
    const s2 = (p: number[]) => ramSpeed(two, k, 1, 0, p, [SET, SET]);
    expect(off(s2([SET, SET]), v0)).toBeLessThan(1e-12);
    // jeden válec žene i olej obtokem druhého: dva díly odporu ventilu a jeden obtoku proti dvěma
    expect(off(s2([SET, 0]), v0 * Math.sqrt(2 / 3))).toBeLessThan(1e-12);
    // bez tlaku v obou: posouvá se se zátěží proti obtokům
    expect(off(ramSpeed(two, k, 0, F(0.5), [0, 0], [SET, SET]), k * Math.sqrt((0.5 * SET) / 2) / ram.A)).toBeLessThan(1e-4);
  });
  it("souhlasí s úplnou sítí oleje (LT28-02) se stlačitelností, hmotou a skutečným ventilem", () => {
    const D = Math.sqrt((4 * ram.A) / Math.PI);
    const c: HydRam = { D, d: 1e-4, stroke: 0.4, mass: 20, friction: { dry: 0 }, valve: { k }, servo: { k, f: 100, zeta: 0.7 } } as HydRam;
    const s: Power = { p: SET, q: 2e-3, comp: true, etaV: 0.95, etaM: 0.9, acc: { V: 0.02, p0: 100e5 } };
    const oil = { K: 1.4e9, air: 0.01, rho: 870, mu: 0.012 };
    const net = (u: El[], F: number, time: number) => {
      const sim = new Sim({ els: [...u, { name: "V", k: "hydro", c, s, oil, u: "u", x0: 0.1 }, { name: "F", k: "force", on: "V", v: F }], time }, { tol: 1e-4 });
      sim.advance(time);
      return sim;
    };
    const open: El[] = [{ name: "u", k: "const", v: 1, dim: "" }];
    for (const x of [0, -0.5]) {
      const sim = net(open, x * SET * ram.A, 0.5);
      const v = sim.get("V.v");
      expect(off(ramSpeed(ram, k, 1, x * SET * ram.A, [sim.get("V.ps")], [SET]), v)).toBeLessThan(0.005);
    }
    // polohová smyčka: skok 20 mm, čas do 90 %
    const v0 = ram.rate * ram.arm;
    const loop: El[] = [{ name: "e", k: "sum", in: [{ s: 0.12, m: 1 }, { s: "V.x", m: -1 }] }, { name: "g", k: "gain", in: "e", K: ram.gain / v0, off: 0 }, { name: "u", k: "limit", in: "g", lo: -1, hi: 1 }];
    const F = -0.3 * SET * ram.A;
    const full = net(loop, F, 0.5);
    const when = (ts: number[], xs: number[]) => ts[xs.findIndex((x) => x >= 0.118)];
    const i = full.slot("V.x");
    const t1 = when(full.ts, full.rows.map((r) => r[i]));
    // zjednodušený: poloha a šoupátko 2. řádu
    let [x, u, du] = [0.1, 0, 0];
    const w = 2 * Math.PI * 100;
    let t2 = 0;
    for (const dt = 2e-5; x < 0.118; t2 += dt) {
      const want = Math.min(1, Math.max(-1, (ram.gain * (0.12 - x)) / v0));
      du += dt * (w * w * (want - u) - 1.4 * w * du);
      u += dt * du;
      x += dt * ramSpeed(ram, k, u, F, [SET], [SET]);
    }
    expect(off(t2, t1)).toBeLessThan(0.02);
  }, 60_000);
});

describe("řízení v letu", () => {
  it("rychlé řízení bez zpoždění dá totéž co prosté servo; knipl 10 % je 2,5° výškovky nahoru", () => {
    const a = go(`${LOW}; výškovka pulz -2.5° v 1 s po 2 s; čas 20 s`);
    const b = go(`${LOW}; řízení signál zpoždění 1 ms; servo výškovka zesílení 100 frekvence 100 Hz přestavení 400°/s; knipl pulz 10 % v 1 s po 2 s; čas 20 s`);
    expect(Math.abs(a.end("L.h") - b.end("L.h"))).toBeLessThan(0.02 * Math.abs(a.end("L.h") - 3000));
    expect(Math.abs(b.at("e_l", 2) - (b.c.job.rig ? trimmed(b.c.job).u.e : 0) + 2.5 * RAD)).toBeLessThan(1e-9);
  });
  it("závěsový moment je q·S·c·(Cha·α + Chd·δ) a válce ho drží; kapacita = tlak × plocha × rameno", () => {
    const { end, rig, c } = go(`${LOW}; řízení signál; čas 5 s`);
    const q = end("L.qS") / c.job.plane.aero.S;
    expect(off(end("C.Me"), hingeMoment(rig.hinge.e, "e", q, end("L.alpha"), 0, end("e")))).toBeLessThan(1e-9);
    expect(off(capacity(rig, "e"), 2 * 207e5 * rig.rams.e.A * rig.rams.e.arm)).toBeLessThan(1e-12);
    // návrh: oba okruhy drží plnou výchylku při 10 kPa
    expect(off(capacity(rig, "e"), 10_000 * rig.hinge.e.S * rig.hinge.e.c * 0.55 * 25 * RAD)).toBeLessThan(1e-9);
  });
  it("přetížené válce se zastaví tam, kde se síla vyrovná proudu", () => {
    const r = go(`${LOW}; řízení signál; servo výškovka plocha 15 cm²; výškovka skok -12° v 1 s; čas 2 s`);
    const cap = capacity(r.rig, "e", [r.at("C.pA", 1.6), r.at("C.pB", 1.6)]);
    expect(off(r.at("C.Me", 1.6), cap)).toBeLessThan(0.02);
    expect(runFlight(r.c).r.checks.some((c) => c.id === "servo.e" && c.state === "bad")).toBe(true);
  });
  it("olej z akumulátoru: co válce spotřebovaly, to v něm chybí", () => {
    const r = go(`${LOW}; řízení signál; okruh A 207 bar 0.01 l/min akumulátor 5 l 100 bar; okruh B 207 bar 0.01 l/min akumulátor 5 l 100 bar; výškovka dublet 2° v 1 s po 0.5 s; čas 4 s`);
    const g = { V: 5e-3, p0: 100e5 + PATM, full: 207e5 + PATM, n: 1.4 };
    const { ts, rows } = r.f.sim;
    const i = r.f.sim.slot("e");
    const way = rows.slice(1).reduce((s, q, n) => s + Math.abs(q[i] - rows[n][i]), 0);
    const used = way * r.rig.rams.e.arm * r.rig.rams.e.A;
    const pipes = (0.01 / 1.4e9) * (207e5 - r.end("C.pA"));
    expect(ts.length).toBeGreaterThan(50);
    expect(off(stored(g, 207e5 + PATM)[0] - stored(g, r.end("C.pA") + PATM)[0] + pipes, used)).toBeLessThan(0.02);
  });
  it("ztráta jednoho okruhu let neohrozí, ztráta obou pustí kormidla po proudu", () => {
    const one = go(`${LOW}; řízení signál; porucha okruh A v 2 s; knipl pulz 10 % v 5 s po 2 s; čas 20 s`);
    const none = go(`${LOW}; řízení signál; knipl pulz 10 % v 5 s po 2 s; čas 20 s`);
    expect(one.end("C.pA")).toBeLessThan(1e3);
    expect(one.end("C.pB")).toBeGreaterThan(200e5);
    expect(Math.abs(one.end("L.h") - none.end("L.h"))).toBeLessThan(0.02 * Math.abs(none.end("L.h") - 3000));
    const both = go(`${LOW}; řízení signál; porucha okruh A v 2 s; porucha okruh B v 2 s; knipl pulz 10 % v 5 s po 2 s; čas 20 s`);
    const h = both.rig.hinge.e;
    expect(Math.abs(both.end("e") - (-h.Cha * both.end("L.alpha")) / h.Chd)).toBeLessThan(0.02 * RAD);
    const v = runFlight(both.c);
    expect(v.verdict.state).toBe("bad");
    expect(v.kv).toMatch(/circuitA\.fail=2s/);
  }, 30_000);
  it("ruční řízení: práce na řídidle se rovná práci kormidla, pilot udrží jen svou sílu, táhla se protáhnou", () => {
    const own = "let hmotnost 1200 kg těžiště 2.1 0 0 m; setrvačnost 1400 4000 4800; křídlo 17 m² rozpětí 10.2 m tětiva 1.7 m; součinitele náběh -8 14 CL0 0.3 CLa 5.5 CD0 0.025 CDk 0.05 Cma -0.9 Cmq -12 Cmad -4 Cmde -1.2 CYb -0.5 Clb -0.08 Clp -0.45 Clr 0.1 Clda -0.2 Cnb 0.07 Cnr -0.12 Cndr -0.08; motor 3 kN v 0.3 0 0 m vrtule 120 kW; výška 1000 m; výškovka meze -25 20; křidélka meze -20 20; směrovka meze -25 25; rychlost 55 m/s";
    const r = go(`${own}; řízení táhla; knipl pulz 20 % v 1 s po 1 s; čas 4 s`);
    expect(off(r.at("C.Fe", 1.5) * r.rig.hand.e.travel, r.at("C.Me", 1.5) * 45 * RAD)).toBeLessThan(1e-9);
    const stiff = (r.rig.path as { stiff: number }).stiff;
    // kormidlo se od povelu liší o protažení táhel
    expect(off(r.at("e", 1.9) - r.at("e_p", 1.9), r.at("C.Me", 1.9) / stiff)).toBeLessThan(0.02);
    const hard = go(`${own}; řízení táhla; kormidlo výškovka plocha 8 m²; knipl pulz 60 % v 1 s po 0.6 s; čas 2 s`);
    expect(off(hard.max("C.Fe"), 330)).toBeLessThan(0.05);
  }, 30_000);
  it("vůle táhel: kormidlo zůstane pozadu o polovinu vůle", () => {
    const r = go(`${LOW}; řízení táhla hydraulika vůle 1°; výškovka skok -3° v 1 s; čas 2.5 s`);
    expect(Math.abs(r.at("e", 2.4) - r.at("e_l", 2.4) - 0.5 * RAD)).toBeLessThan(0.01 * RAD);
  });
});

describe("tlumič a autopilot", () => {
  it("holandský krok s tlumičem: nelineární let sleduje lineární uzavřenou smyčku, jejíž kořeny program vypisuje", () => {
    const r = go(`${LOW}; řízení signál zpoždění 1 ms; servo směrovka zesílení 200 frekvence 200 Hz přestavení 400°/s; tlumič vybočení; směrovka pulz 0.2° v 0.5 s po 1 s; čas 15 s`);
    const t = trimmed(r.c.job);
    const l = linearize(t);
    const K = runFlight(r.c).r.rig!.damper!.K;
    expect(zeta(dutchWith(l, 0)!)).toBeLessThan(0.2);
    expect(zeta(dutchWith(l, K)!)).toBeGreaterThan(0.38);
    expect(damped(l, K).every((c) => c.re < 0)).toBe(true);
    // Rungova a Kuttova metoda 4. řádu pro x' = A x + b (K (r − w) + pulz), w' = (r − w) / 3 s
    const n = l.A.length;
    const f = (time: number, x: number[]) => {
      const u = K * (x[5] - x[n]) + (time >= 0.5 && time < 1.5 ? 0.2 * RAD : 0);
      return [...l.A.map((row, i) => row.reduce((a, v, k2) => a + v * x[k2], 0) + l.B[i][2] * u), (x[5] - x[n]) / 3];
    };
    let x = Array<number>(n + 1).fill(0);
    const dt = 0.005;
    let [top, worst] = [0, 0];
        for (let i = 0; i < 2600; i++) {
      const time = i * dt;
      const add = (a: number[], b: number[], h: number) => a.map((v, k2) => v + h * b[k2]);
      const k1 = f(time, x), k2 = f(time + dt / 2 - 1e-9, add(x, k1, dt / 2)), k3 = f(time + dt / 2 - 1e-9, add(x, k2, dt / 2)), k4 = f(time + dt - 1e-9, add(x, k3, dt));
      x = x.map((v, q) => v + (dt / 6) * (k1[q] + 2 * k2[q] + 2 * k3[q] + k4[q]));
      if (i % 20) continue;
      const beta = x[1] / t.V;
      top = Math.max(top, Math.abs(beta));
      const row = r.f.sim.ts.findIndex((q) => q >= time + dt);
      const [a, b] = [Math.max(0, row - 1), row];
      const ix = r.f.sim.slot(`${P}.beta`);
      const w = (time + dt - r.f.sim.ts[a]) / Math.max(1e-12, r.f.sim.ts[b] - r.f.sim.ts[a]);
      worst = Math.max(worst, Math.abs(r.f.sim.rows[a][ix] + w * (r.f.sim.rows[b][ix] - r.f.sim.rows[a][ix]) - beta));
    }
    expect(worst / top).toBeLessThan(0.03);
  }, 30_000);
  it("autopilot dojde na novou výšku, kurz a rychlost v mezích náklonu a svislé rychlosti", () => {
    const r = go(`${LOW}; autopilot výška 3100 m kurz 90° rychlost 155 m/s; tlumič vybočení; čas 120 s`);
    expect(Math.abs(r.end("L.h") - 3100)).toBeLessThan(0.5);
    expect(Math.abs(r.end("L.psi") - 90 * RAD)).toBeLessThan(0.3 * RAD);
    expect(Math.abs(r.end("L.V") - 155)).toBeLessThan(0.1);
    expect(r.max("L.phi")).toBeLessThan(27 * RAD);
    expect(r.max("L.vz")).toBeLessThan(11);
    expect(r.max("L.nz")).toBeLessThan(1.3);
  }, 30_000);
  it("autopilot zvládne výpadek motoru, bez něj se letadlo překlopí", () => {
    const a = go(`${LOW}; autopilot; tlumič; výpadek motor 1 v 5 s; čas 90 s`);
    expect(Math.abs(a.end("L.h") - 3000)).toBeLessThan(5);
    expect(Math.abs(a.end("L.psi"))).toBeLessThan(2 * RAD);
    const b = go(`${LOW}; řízení signál; výpadek motor 1 v 5 s; čas 60 s`);
    expect(Math.abs(b.end("L.phi")) + Math.abs(b.end("L.theta"))).toBeGreaterThan(30 * RAD);
  }, 30_000);
  it("drží zatáčku z vyváženého letu", () => {
    const r = go(`${LOW}; náklon 25°; autopilot; čas 60 s`);
    expect(Math.abs(r.end("L.h") - 3000)).toBeLessThan(0.1);
    expect(Math.abs(r.end("L.phi") - 25 * RAD)).toBeLessThan(0.05 * RAD);
    expect(off(r.end("L.psi") - r.at("L.psi", 0), trimmed(r.c.job).turn * 60)).toBeLessThan(0.003);
  }, 30_000);
  it("záznam nese řízení pro přístroje", () => {
    const r = go(`${LOW}; řízení signál; čas 2 s`);
    const l = logOf(r.f, r.c.job.plane, r.rig);
    const col = (key: string) => l.cols.find((c) => c.key === key);
    expect(col("pA")).toEqual({ key: "pA", unit: "Pa" });
    expect(["ec", "ac", "rc", "Me", "Fr", "pB"].every((q) => col(q))).toBe(true);
    expect(l.rows.every((q) => q.length === l.cols.length)).toBe(true);
  });
});

describe("zápis řízení", () => {
  it("cs, en a de dají totéž", () => {
    const strip = (s: string) => JSON.parse(JSON.stringify(cmd(s).job.rig));
    const a = strip("let ukázka; řízení signál zpoždění 50 ms; okruh A 210 bar 120 l/min akumulátor 6 l 100 bar; servo výškovka okruhy A B plocha 140 cm² rameno 120 mm; kormidlo směrovka plocha 15 m² tětiva 2 m Chd -0.6; autopilot výška 11100 m kurz 90° náklon 20° stoupání 5 m/s; tlumič vybočení; porucha okruh B v 5 s");
    const b = strip("flight sample; controls signal delay 50 ms; circuit A 210 bar 120 l/min accumulator 6 l 100 bar; actuator elevator circuits A B area 140 cm² arm 120 mm; surface rudder area 15 m² chord 2 m Chd -0.6; autopilot altitude 11100 m heading 90° bank 20° climb 5 m/s; damper yaw; failure circuit B at 5 s");
    const c = strip("flug beispiel; steuerung signal totzeit 50 ms; kreis A 210 bar 120 l/min speicher 6 l 100 bar; stellantrieb höhenruder kreise A B fläche 140 cm² hebelarm 120 mm; ruderfläche seitenruder fläche 15 m² tiefe 2 m Chd -0.6; autopilot höhe 11100 m kurs 90° querneigung 20° steigen 5 m/s; dämpfer gieren; ausfall kreis B bei 5 s");
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(a.circuits[1].fail).toBe(5);
    expect(cmd("let ukázka; knipl pulz 10 % v 1 s").job.moves).toEqual(cmd("flight sample; stick pulse 10 % at 1 s").job.moves);
  });
  it.each([
    ["let ukázka; sleduj pA", /patří k řízení/],
    ["let ukázka; řízení signál; sleduj pC", /okruh C není zadaný/],
    ["let ukázka; řízení táhla; porucha okruh A v 1 s", /ruční řízení hydraulický okruh nemá/],
    ["let ukázka; autopilot směr 3", /autopilot drží/],
    ["let ukázka; vzlet; autopilot", /vzlet a přistání řídí program sám/],
    ["let ukázka; okruh D 200 bar", /okruh A, B nebo C/],
    ["let ukázka; kormidlo výškovka Chd 0.5; čas 1 s", /Chd musí být záporný/],
  ])("%s", (line, re) => {
    expect(() => fly(cmd(line).job)).toThrow(re);
  });
  it("vzlet a přistání jdou i s hydraulikou", () => {
    const a = runFlight(cmd("let ukázka; vzlet; klapky 15°; řízení signál"));
    expect(a.r.checks.find((c) => c.id === "takeoff")!.state).toBe("ok");
    const b = runFlight(cmd("let ukázka; přistání; klapky 30°; palivo 10 t; řízení signál; porucha okruh A v 1 s"));
    expect(b.r.checks.find((c) => c.id === "landing")!.state).toBe("ok");
    expect(b.r.sink!).toBeLessThan(1.5);
  }, 60_000);
});
