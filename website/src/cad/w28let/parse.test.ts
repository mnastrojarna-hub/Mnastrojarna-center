import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { example, EXAMPLES, formLine } from "./form";
import { logOf, poseAt, valueAt } from "./log";
import { FLIGHT_COMMANDS, parseFlightLine } from "./parse";
import { RAD } from "./plane";
import { runFlight } from "./run";
import { viewFlight } from "./view";

const go = (l: string) => runFlight(parseFlightLine(l)!);
const key = (kv: string, k: string) => Number(new RegExp(`(?:^| )${k.replace(/\./g, "\\.")}="?(-?[\\d.]+)`).exec(kv)?.[1]);
const LIGHT = "let hmotnost 1200 kg těžiště 2.1 0 0 m; setrvačnost 1400 4000 4800; křídlo 17 m² rozpětí 10.2 m tětiva 1.7 m; součinitele náběh -8 14 CL0 0.3 CLa 5.5 CD0 0.025 CDk 0.05 Cma -0.9 Cmq -12 Cmad -4 Cmde -1.2 CYb -0.5 Clb -0.08 Clp -0.45 Cnb 0.07 Cnr -0.12; motor 3 kN v 0 0 0 m vrtule 120 kW účinnost 80 %; rychlost 55 m/s; výška 1000 m";

describe("příkaz let", () => {
  it("cizí řádky nechá být, neznámou část vysvětlí", () => {
    expect(parseFlightLine("letadlo rozpětí 30")).toBeNull();
    expect(parseFlightLine("soustava a: konst 1")).toBeNull();
    expect(() => parseFlightLine("let doprava")).toThrow(/neznám „doprava“/);
    for (const [l, e] of [
      ["let ukázka; vítr 5 m/s", /chybí směr větru/], ["let ukázka; výškovka 1°", /výchylka potřebuje čas/], ["let ukázka; rychlost 5 kg", /jednotka „kg“ sem nepatří/],
      ["let ukázka; součinitele CLx 1", /součinitel „CLx“ neznám/], ["let ukázka; sleduj něco", /veličinu „něco“ neznám/], ["let ukázka; výpadek motor 3 v 1 s", /motor 3 letadlo nemá/],
      ["let ukázka; dráha 2 km", /patří ke vzletu/], ["let ukázka; plyn 50 %; sklon 3°", /najednou zadat nejde/],
      ["let hmotnost 1200 kg těžiště 2 0 0 m; křídlo 17 m²", /chybí momenty setrvačnosti/], ["let ukázka; rychlost 400 m/s", undefined],
    ] as const) if (e) expect(() => parseFlightLine(l), l).toThrow(e);
    expect(() => go("let ukázka; rychlost 400 m/s")).toThrow(/nadzvukový let/);
    expect(() => go("let ukázka; sklon 20°")).toThrow(/tah motorů nestačí: je potřeba \d+ % plného tahu – s plynem 100 % je ustálený sklon dráhy/);
  });
  it("cs, en i de dají totéž zadání", () => {
    const strip = (l: string) => JSON.stringify({ ...parseFlightLine(l), notes: 0 });
    const cs = strip("let ukázka; výška 3 km; rychlost 150 m/s; náklon 10° vlevo; výškovka skok -1° v 1 s po 2 s; poryv boční 8 m/s délka 200 m v 2 s; vítr 10 m/s od 270; klapky 5°; podvozek dole; čas 30 s; mez nz nejvýš 2; sleduj výška nz");
    expect(strip("flight sample; altitude 3 km; speed 150 m/s; bank 10° left; elevator step -1° at 1 s for 2 s; gust side 8 m/s length 200 m at 2 s; wind 10 m/s from 270; flaps 5°; gear down; time 30 s; bound nz max 2; show altitude nz")).toBe(cs);
    expect(strip("flug beispiel; höhe 3 km; geschwindigkeit 150 m/s; querneigung 10° links; höhenruder sprung -1° bei 1 s für 2 s; böe seitlich 8 m/s länge 200 m bei 2 s; wind 10 m/s von 270; klappen 5°; fahrwerk ausgefahren; zeit 30 s; grenze nz höchstens 2; zeige höhe nz")).toBe(cs);
    // vzory z nápovědy se přečtou, když se vynechají závorky
    for (const c of FLIGHT_COMMANDS) for (const l of [c.cmd, c.en, c.de]) expect(parseFlightLine(l.replace(/[[\]]/g, "").replace(/ \| \S+/g, "")), l).toBeTruthy();
  });
  it("vyvážený let: řádek pro stroj s jednotkami a odhadem nejistoty", () => {
    const d = go("let ukázka");
    expect(d.verdict.state).toBe("ok");
    expect(key(d.kv, "h")).toBe(11000);
    expect(key(d.kv, "mach")).toBe(0.8);
    // vztlak nese letadlo: CL = m·g/(q·S), tah pomáhá sklonem α
    const q = 0.5 * 0.363918 * key(d.kv, "V") ** 2 * 360;
    expect(key(d.kv, "CL") * q + key(d.kv, "thrust") * 1000 * Math.sin(key(d.kv, "alpha") * RAD)).toBeCloseTo(200_000 * 9.80665, -3);
    for (const k of ["alpha.tol", "mode.short.period", "mode.phugoid.period.tol", "mode.dutch.zeta", "mode.roll.half", "mode.spiral.half"]) expect(key(d.kv, k), k).toBeGreaterThan(0);
    expect(d.kv).toContain("reliable=yes");
    expect(d.kv).toContain("use=study-only");
    expect(d.lines.join("\n")).toContain("není podkladem k provozu ani schválení letadla");
    expect(d.chart()).toContain("zadaný let");
  });
  it("vlastní letadlo se zadá celé; chybějící se nedoplní potichu z ukázky", () => {
    const d = go(LIGHT);
    expect(d.r.cmd.sample).toBe(false);
    expect(d.verdict.state).toBe("ok");
    expect(d.r.modes.map((m) => m.name)).toContain("phugoid");
    expect(() => parseFlightLine(LIGHT.replace(/; rychlost[^;]*/, ""))).toThrow(/chybí rychlost letu/);
  });
  it("nestabilní letadlo: těžiště za neutrálním bodem nevyhoví", () => {
    const d = go(LIGHT.replace("Cma -0.9", "Cma 0.4"));
    expect(d.verdict.state).toBe("bad");
    expect(d.lines[0]).toMatch(/není stabilní/);
  });
  it("odtržení a okolozvuková oblast jsou jen orientační", () => {
    const a = go("let ukázka; rychlost 130 m/s; výška 3 km; výškovka skok -15° v 1 s; čas 10 s");
    expect(a.kv).toContain("reliable=no");
    expect(a.lines[0]).toMatch(/odtržení proudu/);
    const b = go("let ukázka; rychlost M 0.9; plyn 100 %");
    expect(b.kv).toContain("reliable=no");
    expect(b.lines[0]).toMatch(/okolozvukové oblasti/);
  });
  it("povely jednoho kanálu za sebou se nahrazují, výpadek motoru a mez se ohlásí", () => {
    const d = go("let ukázka; plyn 50 % v 2 s; plyn 100 % v 12 s po 3 s; čas 20 s; sleduj thr; mez nz nejvýš 1.001");
    const s = d.r.flight!.sim;
    const at = (t: number) => s.rows[s.ts.findIndex((x) => x >= t)][s.slot("thr")];
    expect(at(1)).toBeCloseTo(d.r.trim!.u.thr, 6);
    expect([at(5), at(13), at(18)].map((v) => Number(v.toFixed(6)))).toEqual([0.5, 1, 0.5]);
    const e = go("let ukázka; výpadek motor 1 v 2 s; čas 40 s");
    expect(e.verdict.state).toBe("warn");
    expect(e.r.checks.find((c) => c.id === "attitude")?.state).toBe("warn");
  });
  it("součinitele vztlaku a odporu v čase sedí se silami z násobku", () => {
    const d = go("let ukázka; výškovka skok -1° v 1 s po 5 s; čas 12 s; sleduj CL CD");
    const { sim } = d.r.flight!;
    const row = (t: number) => (k: string) => sim.rows[sim.ts.findIndex((x) => x >= t)][sim.slot(k)];
    expect(row(0)("L.CL")).toBeCloseTo(d.r.trim!.CL, 6);
    expect(row(0)("L.CD")).toBeCloseTo(d.r.trim!.CD, 6);
    for (const t of [0, 11.9]) {
      const q = row(t);
      const [al, CL, CD] = ["alpha", "CL", "CD"].map((k) => q(`L.${k}`));
      const nz = (q("L.qS") * (CL * Math.cos(al) + CD * Math.sin(al))) / (q("L.mass") * 9.80665);
      expect(Math.abs(nz / q("L.nz") - 1)).toBeLessThan(0.02);
    }
    expect(d.lines.join("\n")).toMatch(/součinitel odporu.*0,0\d{2}/);
  });
  it("vzlet a přistání: délky, dráha, tvrdost dosednutí", () => {
    const t = go("let ukázka; vzlet; klapky 15°; dráha 1500 m");
    expect(key(t.kv, "rotate.s")).toBeLessThan(key(t.kv, "liftoff.s"));
    expect(key(t.kv, "liftoff.s")).toBeLessThan(key(t.kv, "screen.s"));
    expect(t.verdict.state).toBe("bad");
    expect(t.lines[0]).toMatch(/dráha 1.500 m nestačí/);
    const l = go("let ukázka; přistání; klapky 30°; palivo 10 t; dráha 2 km");
    expect(l.verdict.state).toBe("ok");
    expect(key(l.kv, "touch.sink")).toBeLessThan(1);
    expect(key(l.kv, "stop.s")).toBeLessThan(2000);
    // proti větru je obojí kratší
    expect(key(go("let ukázka; přistání; klapky 30°; palivo 10 t; vítr 10 m/s od 0").kv, "stop.s")).toBeLessThan(key(l.kv, "stop.s") - 100);
  });
  it("záznam letu: sloupce s jednotkami, poloha modelu ve 3D", () => {
    const d = go("let ukázka; výška 1000 m; rychlost 150 m/s; kurz 90°; náklon 30°; čas 20 s");
    const l = JSON.parse(JSON.stringify(logOf(d.r.flight!, d.r.cmd.job.plane))) as NonNullable<ReturnType<typeof d.log>>;
    expect(l.format).toBe("mcad-flight");
    expect(l.rows.every((r) => r.length === l.cols.length)).toBe(true);
    expect(valueAt(l, "h", 0)).toBe(1000);
    const M = poseAt(l, 0);
    // těžiště leží v počátku ve výšce 1000 m
    const c = [valueAt(l, "cgx", 0), valueAt(l, "cgy", 0), valueAt(l, "cgz", 0)].map((v) => 1000 * v);
    const put = (p: number[]) => [0, 1, 2].map((i) => M[4 * i] * p[0] + M[4 * i + 1] * p[1] + M[4 * i + 2] * p[2] + M[4 * i + 3]);
    expect(put(c).map((v) => Math.round(v))).toEqual([0, 0, 1_000_000]);
    // kurz na východ: příď (menší X modelu) míří na +X světa, pravé křídlo v pravé zatáčce je dole a na jihu
    const nose = put([c[0] - 1000, c[1], c[2]]);
    const right = put([c[0], c[1] + 1000, c[2]]);
    expect(nose[0]).toBeGreaterThan(900);
    expect(right[1]).toBeLessThan(-800);
    expect(right[2]).toBeLessThan(1_000_000 - 450);
    // matice je pravotočivá a bez měřítka
    const [a, b] = [[M[0], M[4], M[8]], [M[1], M[5], M[9]]];
    expect(a[1] * b[2] - a[2] * b[1]).toBeCloseTo(M[2], 6);
  });
  it("ukázky okna složí platný příkaz v cs, en i de a dají stejný výsledek jako text", () => {
    try {
      for (const k of EXAMPLES) {
        const all = (["cs", "en", "de"] as const).map((l) => {
          setLang(l);
          return JSON.stringify({ ...parseFlightLine(formLine(example(k))), notes: 0 }).replace(/"name":"[^"]*"/, "");
        });
        expect(all[1], k).toBe(all[0]);
        expect(all[2], k).toBe(all[0]);
      }
    } finally {
      setLang("cs");
    }
    for (const k of EXAMPLES) expect(go(formLine(example(k))).verdict.state, k).toBe(k === "engine" ? "warn" : k === "hydraulics" ? "bad" : "ok");
    expect(formLine(example("pull"))).toBe("let ukázka; výška 3000 m; rychlost 150 m/s; výškovka pulz -1 ° v 1 s po 2 s; čas 60 s");
  });
  it("výsledek pro okno: tabulky, graf a meze", () => {
    const v = viewFlight({ cmd: parseFlightLine("let ukázka; vzlet; klapky 15°")!, lang: "cs", width: 400 });
    expect(v.rows.map((r) => r[0])).toEqual(["zvednutí přídě", "odlepení", "výška 15 m"]);
    expect(v.more!.map((m) => m.title)).toEqual(["Průběh v čase"]);
    expect(v.chart).toContain("<svg");
    expect(v.notes.at(-1)).toMatch(/není podkladem k provozu/);
  });
});
