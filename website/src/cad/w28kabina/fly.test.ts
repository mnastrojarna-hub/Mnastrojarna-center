import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { calibrated, isa } from "../w28let/atmos";
import { valueAt } from "../w28let/log";
import { parseFlightLine } from "../w28let/parse";
import { Cockpit, DT, replay, type Act } from "./fly";
import { Live, type Push } from "./live";
import { actsText, cockpitLine, parseCockpitLine } from "./parse";
import { readingsAt, Tape } from "./read";
import { missOf, readingKv, runCockpit } from "./run";

const RAD = Math.PI / 180;
afterEach(() => setLang("cs"));
const job = (t: string) => parseFlightLine(`let ${t}`)!.job;
const AIR = "ukázka; výška 3 km; rychlost 150 m/s";
const LIGHT = "hmotnost 1200 kg těžiště 2.1 0 0 m; setrvačnost 1400 4000 4800; palivo 100 kg v 2.2 1.5 0 m souměrně; křídlo 17 m² rozpětí 10.2 m tětiva 1.7 m; součinitele náběh -8 14 CL0 0.3 CLa 5.5 CD0 0.025 CDk 0.05 Cma -0.9 Cmq -12 Cmad -4 Cmde -1.2 CYb -0.5 CYdr 0.15 Clb -0.08 Clp -0.45 Clr 0.1 Clda -0.2 Cnb 0.07 Cnp -0.03 Cnr -0.12 Cndr -0.08; výškovka meze -25 20; křidélka meze -20 20; směrovka meze -25 25; motor 3 kN v 0.3 0 0 m vrtule 120 kW; výška 1000 m; rychlost 55 m/s";

describe("stejné povely, stejný let", () => {
  /** živé řízení s nepravidelnými hodinami a zpožděním; vrací let a povely, jak je okno zapíše */
  const alive = (setup: string, script: [number, Push[]][], end: number) => {
    let now = 0;
    const c = new Cockpit(job(setup));
    const live = new Live(c, () => now);
    const todo = [...script];
    for (let i = 0; c.t < end && !c.end; i++) {
      now += [16, 17, 33, 51, 8][i % 5];
      while (todo.length && todo[0][0] <= c.t) live.push(todo.shift()![1]);
      if (i === 40) live.pause(true), (now += 5000), live.pause(false);
      live.pump();
    }
    return c;
  };
  it("živý let a příkaz z něj složený se shodnou na poslední číslici, v každém jazyce", () => {
    const c = alive(AIR, [[0.5, [{ k: "stick", v: 0.1234 }, { k: "wheel", v: -0.2 }]], [0.8, [{ k: "stick", v: 0.217 }, { k: "pedals", v: 0.05 }]], [1.4, [{ k: "stick", v: 0 }, { k: "wheel", v: 0 }, { k: "flaps", v: 5 * RAD }]], [2, [{ k: "trim", v: 0.0437 }, { k: "throttle", v: 0.71 }]], [3, [{ k: "ap", h: 3100.4, psi: 20 * RAD }]], [5, [{ k: "ap", V: 155.04 }]], [6, [{ k: "wheel", v: 0.3 }]], [6.5, [{ k: "wheel", v: 0 }, { k: "ap" }]], [7.5, [{ k: "off" }]]], 9);
    expect(c.acts.length).toBeGreaterThan(14);
    for (const [lang, setup] of [["cs", AIR], ["en", "sample; altitude 3 km; speed 150 m/s"], ["de", "beispiel; höhe 3 km; geschwindigkeit 150 m/s"]] as const) {
      setLang(lang);
      const cmd = parseCockpitLine(cockpitLine(setup, c.acts, c.n))!;
      expect(cmd.acts).toEqual(c.acts);
      const r = replay(cmd.job, cmd.acts, cmd.time);
      expect(r.n).toBe(c.n);
      expect(r.log.rows).toEqual(c.log.rows);
    }
  }, 120_000);
  it("když počítač nestíhá, let se zpomalí, přizná to a výsledek se nezmění", () => {
    let now = 0;
    let cost = 0;
    const c = new Cockpit(job(AIR));
    const live = new Live(c, () => now);
    const step = c.step.bind(c);
    c.step = () => (step(), (now += cost));
    live.push([{ k: "stick", v: 0.1 }]);
    let last = live.news();
    const spin = (ms: number) => {
      for (const to = now + ms; now < to; now += 5) last = live.pump() ?? last;
    };
    spin(2000);
    expect(last.state.rate).toBeGreaterThan(0.97);
    cost = 100;
    spin(5000);
    expect(last.state.rate).toBeCloseTo(0.49, 1);
    expect(c.t).toBeLessThan(5);
    const r = replay(job(AIR), c.acts, c.t);
    expect(r.log.rows).toEqual(c.log.rows);
  }, 60_000);
});

describe("přístroje proti záznamu a vzorcům", () => {
  it("každý údaj sedí se záznamem v mnoha časech a rychloměr s výškoměrem se vzorci", () => {
    const d = runCockpit(parseCockpitLine(`kabina ${AIR}; řízení signál; volant 30 % v 1 s po 2 s; knipl 15 % v 2 s po 2 s; pedály 20 % v 5 s po 1 s; plyn 80 % v 3 s; qnh 1003 hPa; čas 12 s; odečet 3 6 12 s`)!);
    const tape = new Tape(d.log);
    for (let t = 0; t <= 12; t += 0.137) {
      const r = readingsAt(tape, t, { qnh: 100_300 });
      const v = (k: string) => valueAt(d.log, k, t);
      for (const [a, k] of [[r.ias, "cas"], [r.vs, "vz"], [r.pitch, "theta"], [r.roll, "phi"], [r.alpha, "alpha"], [r.nz, "nz"], [r.engines[1].thrust, "T2"], [r.fuel!.kg, "fuel"], [r.circuits[0].p, "pA"], [r.surf.e.v, "e"], [r.surf.rud.v, "rud"], [r.gear, "gear"]] as const) expect(a, `${k} ${t}`).toBeCloseTo(v(k), 9);
      // rychloměr: vzorec z celkového a statického tlaku nezávisle na výpočtu letu
      const p = isa(v("h")).p;
      const qc = p * ((1 + 0.2 * v("mach") ** 2) ** 3.5 - 1);
      expect(r.ias!).toBeCloseTo(340.294 * Math.sqrt(5 * ((qc / 101_325 + 1) ** (2 / 7) - 1)), 2);
      expect(calibrated(v("mach"), p)).toBeCloseTo(r.ias!, 3);
      expect(r.std!).toBeCloseTo(v("h"), 1);
      expect(r.alt! - r.std!).toBeCloseTo(-(44_330.77 - 44_330.77 * (100_300 / 101_325) ** 0.190263), 0);
      // zatáčkoměr: kurz se mění právě touto rychlostí
      if (t > 1 && t < 11.5) {
        const [a, b] = [Math.floor(t * 10) / 10, Math.floor(t * 10) / 10 + 0.1];
        expect(readingsAt(tape, (a + b) / 2).turn!).toBeCloseTo((valueAt(d.log, "psi", b) - valueAt(d.log, "psi", a)) / 0.1, 3);
      }
    }
    expect(d.says).toHaveLength(4);
    expect(d.says[1].kv).toMatch(/case=instruments t=3s ias=[\d.]+m\/s .*eng1\.rpm=\? .*press\.A=[\d.]+bar .*warn=none reliable=yes/);
    expect(d.says[1].kv).toBe(readingKv(readingsAt(tape, 3, { qnh: 100_300 })));
    expect(d.error).toBeLessThan(1e-3);
  }, 120_000);
  it("malé letadlo se dá obrátit na záda a převalit, horizont i kurz to ukážou správně", () => {
    const c = replay(job(LIGHT), [{ n: 10, k: "stick", v: 0.25 }, { n: 30, k: "stick", v: 0 }, { n: 30, k: "wheel", v: 1 }], 12);
    const tape = new Tape(c.log);
    const rolls = c.log.rows.map((r) => readingsAt(tape, r[0]));
    const back = rolls.filter((r) => Math.abs(r.roll!) > 170 * RAD);
    expect(back.length).toBeGreaterThan(0);
    // na zádech je spodek letadla nahoře: součet otočení z rychlosti p dává totéž co náklon
    let turned = 0;
    for (let i = 1; i < rolls.length; i++) turned += ((d) => d - 2 * Math.PI * Math.round(d / (2 * Math.PI)))(rolls[i].roll! - rolls[i - 1].roll!);
    expect(turned).toBeGreaterThan(2 * Math.PI);
    for (const r of rolls) expect(r.hdg! >= 0 && r.hdg! < 2 * Math.PI).toBe(true);
  }, 60_000);
});

describe("řízení", () => {
  it("řídidla jdou správným směrem", () => {
    const base = replay(job(AIR), [], 3).log.rows.at(-1)!;
    const end = (a: Omit<Extract<Act, { v: number }>, "n">) => {
      const c = replay(job(AIR), [{ n: 2, ...a } as Act], 3);
      return (k: string) => c.log.rows.at(-1)![c.log.cols.findIndex((q) => q.key === k)] - base[c.log.cols.findIndex((q) => q.key === k)];
    };
    expect(end({ k: "stick", v: 0.1 })("theta")).toBeGreaterThan(0.01);
    expect(end({ k: "trim", v: 0.05 })("theta")).toBeGreaterThan(0.005);
    expect(end({ k: "wheel", v: 0.2 })("phi")).toBeGreaterThan(0.05);
    expect(end({ k: "pedals", v: 0.2 })("r")).toBeGreaterThan(0.005);
    expect(end({ k: "throttle", v: 1 })("thrust")).toBeGreaterThan(10_000);
    expect(end({ k: "gear", v: 1 })("gear")).toBeGreaterThan(0.2);
  }, 60_000);
  it("autopilot drží a mění výšku, kurz i rychlost; ruka na kniplu ho vypne a letadlo necukne", () => {
    const c = replay(job(AIR), [{ n: 20, k: "ap", h: 3100, psi: 30 * RAD, V: 155 }, { n: 2400, k: "stick", v: 0.05 }, { n: 2410, k: "stick", v: 0 }], 125);
    const v = (k: string, t: number) => valueAt(c.log, k, t);
    expect(v("h", 119)).toBeCloseTo(3100, -1);
    expect(v("psi", 119) / RAD).toBeCloseTo(30, 0);
    expect(v("V", 119)).toBeCloseTo(155, 0);
    expect(Math.max(...c.log.rows.map((r) => Math.abs(r[c.log.cols.findIndex((q) => q.key === "phi")]))) / RAD).toBeLessThan(27);
    expect(c.hold).toBeNull();
    const nz = (a: number, b: number) => c.log.rows.filter((r) => r[0] >= a && r[0] <= b).map((r) => r[c.log.cols.findIndex((q) => q.key === "nz")]);
    expect(Math.max(...nz(121, 125)) - Math.min(...nz(121, 125))).toBeLessThan(0.1);
    // vypnutí bez zásahu
    const s = replay(job(AIR), [{ n: 20, k: "ap", h: 3100 }, { n: 400, k: "off" }], 21);
    const w = s.log.rows.filter((r) => r[0] > 19.8 && r[0] < 20.6).map((r) => r[s.log.cols.findIndex((q) => q.key === "nz")]);
    expect(Math.max(...w) - Math.min(...w)).toBeLessThan(0.05);
  }, 120_000);
  it("z dráhy: stojí na brzdách, rozjede se, odlepí a zasune podvozek; autopilot se na zemi nezapne", () => {
    const c = replay(job("ukázka; vzlet; klapky 15°"), [{ n: 20, k: "ap" }, { n: 100, k: "throttle", v: 1 }, { n: 120, k: "brake", v: 0 }, { n: 780, k: "stick", v: 0.3 }, { n: 850, k: "stick", v: 0.05 }, { n: 1000, k: "gear", v: 0 }], 62);
    const v = (k: string, t: number) => valueAt(c.log, k, t);
    expect(Math.abs(v("gs", 4.9))).toBeLessThan(0.01);
    expect(c.refused[0].text).toContain("na zemi");
    expect(c.log.events.map((e) => e.what)).toEqual(["liftoff"]);
    expect(v("gear", 50)).toBe(1);
    expect(v("gear", 55)).toBeCloseTo(0.5, 1);
    expect(v("gear", 61.5)).toBeLessThan(0.01);
    expect(v("agl", 60)).toBeGreaterThan(50);
    expect(c.end).toBeNull();
  }, 60_000);
  it("náraz let ukončí a závěr to řekne", () => {
    const d = runCockpit(parseCockpitLine("kabina ukázka; výška 200 m; rychlost 130 m/s; knipl -30 % v 0 s; čas 30 s")!);
    expect(d.run.end?.why).toBe("crash");
    expect(d.verdict).toMatchObject({ state: "bad" });
    expect(d.verdict.text).toContain("narazilo do země");
    expect(d.says[0].kv).toContain("ended=crash");
  }, 60_000);
});

describe("příkaz", () => {
  it("tři jazyky dají totéž zadání", () => {
    const a = parseCockpitLine("kabina ukázka; výška 3 km; rychlost 150 m/s; knipl 20 % v 1 s po 2 s; volant průběh 1=-20 1.5=35 2=0; vyvážení 2.5 % v 3 s; klapky 10° v 4 s; podvozek dole v 5 s; autopilot výška 3200 m kurz 90° v 6 s; autopilot vypnout v 9 s; qnh 1020 hPa; jednotky letecké; odečet 2 4 s; obraz; záznam");
    setLang("en");
    const b = parseCockpitLine("cockpit sample; altitude 3 km; speed 150 m/s; stick 20 % at 1 s for 2 s; wheel course 1=-20 1.5=35 2=0; trim 2.5 % at 3 s; flaps 10° at 4 s; gear down at 5 s; autopilot altitude 3200 m heading 90° at 6 s; autopilot off at 9 s; qnh 1020 hPa; units aviation; readout 2 4 s; picture; record");
    setLang("de");
    const c = parseCockpitLine("cockpit beispiel; höhe 3 km; geschwindigkeit 150 m/s; steuerknüppel 20 % bei 1 s für 2 s; steuerhorn verlauf 1=-20 1.5=35 2=0; trimmung 2.5 % bei 3 s; klappen 10° bei 4 s; fahrwerk ausgefahren bei 5 s; autopilot höhe 3200 m kurs 90° bei 6 s; autopilot aus bei 9 s; qnh 1020 hPa; einheiten luftfahrt; ablesung 2 4 s; bild; aufzeichnung");
    const bare = (x: typeof a) => ({ ...x!, job: { ...x!.job, plane: 0 }, notes: 0, setup: "" });
    expect(a!.setup).toBe("ukázka; výška 3 km; rychlost 150 m/s; záznam");
    expect(bare(b)).toEqual(bare(a));
    expect(bare(c)).toEqual(bare(a));
    expect(a).toMatchObject({ qnh: 102_000, units: "aviation", at: [2, 4], time: 30, chart: true, record: true });
    expect(a!.acts.map((x) => [x.n * DT, x.k])).toEqual([[1, "stick"], [1, "wheel"], [1.5, "wheel"], [2, "wheel"], [3, "stick"], [3, "trim"], [4, "flaps"], [5, "gear"], [6, "ap"], [9, "off"]]);
  });
  it("zápis povelů se přečte zpět", () => {
    const acts = parseCockpitLine("kabina ukázka; pedály průběh 1=-20 1.05=-21 2=0; rušiče 12.5° v 3 s; podvozek průběh 1=1 20=0; plyn 33 % v 2 s; autopilot rychlost 151.5 m/s v 4 s")!.acts;
    expect(parseCockpitLine(`kabina ukázka; ${actsText(acts).join("; ")}`)!.acts).toEqual(acts);
  });
  it("chyby řeknou, co je špatně", () => {
    expect(parseCockpitLine("kabinový kryt 5")).toBeNull();
    for (const [t, m] of [["knipl", /čekám číslo/], ["knipl 200 %", /mimo rozumný rozsah/], ["knipl průběh 1:20", /čas=hodnota/], ["podvozek nahoře v 1 s", /dole nebo zasunutý/], ["výškovka skok 1° v 1 s", /kniplem/], ["qnh 5", /850 až 1100/], ["autopilot něco", /nerozumí/], ["sleduj nz", /patří k příkazu let/], ["plyn 50 % v 1 s po 2 s", /nerozumím/], ["jednotky sáhy", /letecké/], ["blabla 5", /neznám/]] as const) expect(() => parseCockpitLine(`kabina ukázka; ${t}`), t).toThrow(m);
  });
  it("výpočet se dvěma přesnostmi se shodne", () => {
    const j = job(AIR);
    const acts: Act[] = [{ n: 10, k: "stick", v: 0.1 }, { n: 30, k: "stick", v: 0 }];
    expect(missOf(replay(j, acts, 10, { tol: 1e-6 }).log, replay(j, acts, 10).log)).toBeLessThan(1e-3);
  }, 30_000);
});
