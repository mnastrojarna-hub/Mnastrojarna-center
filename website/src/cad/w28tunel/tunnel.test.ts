/** SI28-04, 13: příkaz `tunel` od textu po závěr v protokolu, odmítnutí nad Mach 0,3, sestava, zrušení, proudnice a řez. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { shapes } from "./bodies";
import { along, slice, sliceRange, streams, toFlow, toModel, valueAt } from "./field";
import { axesOf, reMax, tunnel, type TunnelOut, type TunnelReq } from "./job";
import { parseTunnelLine, tunnelLine, type TunnelCmd } from "./parse";
import { mediumOf, runTunnel, tunnelReq } from "./request";
import { doubtText, forcesOf, judge, tunnelKv } from "./text";
import { wallsOf } from "./voxel";

const lines = (r: { entries: { level: string; code?: string; text: string; detail?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replaceAll(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";
const run = async (t: string) => lines(await runReal(t, {}, new MemoryWorkspace()));
const sphere = shapes.sphere(10, 24);
const REQ: TunnelReq = { tri: sphere, face: new Int32Array(sphere.length / 9), dir: [0, -1, 0], up: [0, 0, 1], speed: 1, rho: 1000, mu: 1, quality: "quick", bytes: 520e6, seconds: 300 }; // Re 20

describe("příkaz tunel", { timeout: 300_000 }, () => {
  beforeAll(async () => void (await realKernel()), 60_000);
  it("rozbor: jednotky, směry, vlastní tekutina, chyby se zápisem; cs/en/de; tam a zpět", () => {
    expect(parseTunnelLine("měřit těleso")).toBeNull();
    expect(parseTunnelLine("tunel vzduch 20 rychlost 36 km/h směr -Y nahoru +Z dovoleno 5 N plocha 100 cm2 délka 50 mm jemně obrázek")).toEqual({ fluid: { kind: "air", t: 20 }, speed: 10, dir: [0, -1, 0], up: [0, 0, 1], limit: 5, area: 0.01, length: 0.05, quality: "fine", picture: true });
    expect(parseTunnelLine("windtunnel water 15 speed 2 m/s direction 1 0 0.2 quick")).toMatchObject({ fluid: { kind: "water", t: 15 }, speed: 2, dir: [1, 0, 0.2], quality: "quick" });
    expect(parseTunnelLine("windkanal fluid dichte 1100 viskosität 5 cP geschwindigkeit 1 m/s")).toMatchObject({ fluid: { kind: "own", rho: 1100, mu: 0.005 } });
    expect(() => parseTunnelLine("tunel vzduch 20")).toThrow(/chybí rychlost/);
    expect(() => parseTunnelLine("tunel rychlost 5 m/s")).toThrow(/chybí tekutina/);
    expect(() => parseTunnelLine("tunel vzduch rychlost 5 m/s směr +Z nahoru -Z")).toThrow(/rovnoběžný/);
    expect(() => parseTunnelLine("tunel vzduch rychlost 5 m/s směr 0 0 0")).toThrow(/nulový/);
    expect(() => parseTunnelLine("tunel tekutina hustota 1100 rychlost 5 m/s")).toThrow(/viskozitu/);
    expect(() => parseTunnelLine("tunel vzduch hustota 2 rychlost 5 m/s")).toThrow(/z tabulky/);
    expect(() => parseTunnelLine("tunel vzduch rychlost 5 parseků")).toThrow(/tunel/);
    for (const t of ["tunel vzduch 20 rychlost 30 m/s směr +X", "tunel tekutina hustota 1100 viskozita 5 cP rychlost 0.5 m/s směr 1 0 0.2 nahoru +Z jemně plocha 0.01 m2 délka 50 mm dovoleno 5 N obrázek"]) expect(tunnelLine(parseTunnelLine(t)!)).toBe(t);
  });

  it("díl v tekutině: závěr proti mezi, nejistota ze dvou sítí, tlak s místem, obrázek", async () => {
    const t = await run('nový díl "Kostka"\nkvádr 20 20 20\ntunel tekutina hustota 1000 viskozita 1000 cP rychlost 1 m/s rychle dovoleno 5 N obrázek\ntunel tekutina hustota 1000 viskozita 1000 cP rychlost 1 m/s rychle dovoleno 0.1 N');
    expect(t).not.toMatch(/✗/);
    expect(data(t, "re")).toBe("20");
    expect(data(t, "reliable")).toBe("yes");
    expect(data(t, "verdict")).toBe("ok");
    expect(data(t, "grids").split(",")).toHaveLength(2);
    // krychle při Re 20: odpor o něco vyšší než koule stejného průmětu (S–N 2,6)
    expect(parseFloat(data(t, "cd"))).toBeGreaterThan(2.4);
    expect(parseFloat(data(t, "cd"))).toBeLessThan(3.6);
    expect(parseFloat(data(t, "drag"))).toBeCloseTo(parseFloat(data(t, "cd")) * 500 * 4e-4, 3);
    expect(parseFloat(data(t, "p.max.at"))).toBeCloseTo(0, 1); // kvádr stojí rohem v počátku, náběžná stěna je x = 0
    expect(t).toMatch(/Obrázek tlaku: .*\.png/);
    expect(t).toMatch(/tunnel\.fail .*nad dovolenými/);
    expect(t).toMatch(/Meze výpočtu/);
  });

  it("nad 0,3 rychlosti zvuku výpočet odmítne a řekne proč; voda a pomalý vzduch projdou", async () => {
    expect(await run('nový díl "K"\nkvádr 20 20 20\ntunel vzduch 20 rychlost 120 m/s')).toMatch(/✗ .*120 m\/s je 0,35 rychlosti zvuku.*nestlačuje/);
    const m = mediumOf({ kind: "air", t: 20 });
    const c = (speed: number): TunnelCmd => ({ fluid: { kind: "air", t: 20 }, speed, dir: [1, 0, 0], quality: "quick", picture: false });
    const b = { tri: sphere, face: REQ.face };
    expect(() => tunnelReq(c(103.5), m, b, { bytes: 1, seconds: 1 })).toThrow(/zvuku/);
    expect(tunnelReq(c(102), m, b, { bytes: 1, seconds: 1 }).speed).toBe(102);
    expect(await run('nový díl "K"\ntunel vzduch 20 rychlost 1 m/s')).toMatch(/✗ .*prázdný/);
  });

  it("sestava se obtéká jako celek a místo tlaku má jméno dílu", async () => {
    const t = await run('nový díl "Dole"\nkvádr 20 20 10\nnový díl "Nahoře"\nkvádr 20 20 10\nnová sestava "Dvojice"\nvložit "Dole"\nvložit "Nahoře" na 0 0 10\ntunel tekutina hustota 1000 viskozita 1000 cP rychlost 1 m/s rychle');
    expect(t).not.toMatch(/✗/);
    expect(parseFloat(data(t, "area"))).toBeCloseTo(400, -1);
    expect(t).toMatch(/největší tlak: (Dole|Nahoře)/);
  });
});

describe("výpočet a pole", { timeout: 300_000 }, () => {
  let r: TunnelOut;
  beforeAll(async () => void (r = await tunnel(REQ)), 120_000);
  const cmd = (o: Partial<TunnelCmd> = {}): TunnelCmd => ({ fluid: { kind: "water", t: 20 }, speed: 1, dir: [0, -1, 0], quality: "quick", picture: false, ...o });

  it("nad mezí sítě se odpor neoznačí za spolehlivý a závěr nikdy nezní vyhovuje", () => {
    const m = mediumOf({ kind: "water", t: 20 });
    const bad: TunnelOut = { ...r, re: 20_000, doubts: ["re"] };
    const v = judge(bad, cmd({ limit: 1000 }), m);
    expect(v.state).toBe("warn");
    expect(v.text).toMatch(/spolehnout se na něj nedá; Reynoldsovo číslo/);
    expect(forcesOf(bad, m, 1).du).toBeGreaterThanOrEqual(0.3);
    expect(tunnelKv(bad, cmd(), m, v)).toMatch(/reliable=no/);
    expect(judge(r, cmd({ limit: 1000 }), m).state).toBe("ok");
    expect(judge(r, cmd(), m).state).toBe("open");
    expect(judge(r, cmd({ limit: Math.abs(forcesOf(r, m, 1).drag) }), m).state).toBe("warn"); // mez uvnitř nejistoty
    for (const d of ["re", "thin", "single", "grid", "unsettled", "time"] as const) expect(doubtText(d, r).length).toBeGreaterThan(20);
    expect(reMax(20)).toBeCloseTo(156, 0);
    // voda 30 m/s: sání pod tlakem par
    expect(judge(r, cmd({ speed: 30 }), m).text).toMatch(/kavitace/);
  });

  it("zrušení přeruší výpočet do vteřiny, strop paměti síť zhrubí nebo odmítne", async () => {
    const c = new AbortController();
    const t0 = performance.now();
    setTimeout(() => c.abort(), 300);
    await expect(runTunnel({ ...REQ, quality: "fine" }, { signal: c.signal })).rejects.toMatchObject({ name: "CadCancelled" });
    expect(performance.now() - t0).toBeLessThan(6000);
    expect((await tunnel({ ...REQ, bytes: 5e6 })).why).toBe("slender");
    const small = await tunnel({ ...REQ, bytes: 26e6 });
    expect(small.bytes).toBeLessThan(26e6);
    expect((await tunnel({ ...REQ, mu: 1000 })).why).toBe("slow");
    expect((await tunnel({ ...REQ, tri: new Float32Array(0) })).why).toBe("empty");
  });

  it("pole: před dílem proud, v tělese nic, za dílem úplav; osy modelu tam a zpět", () => {
    const f = r.field!;
    expect(r.axes).toEqual(axesOf([0, -1, 0], [0, 0, 1]));
    const p = toFlow(r.axes, [3, -7, 2]);
    expect(p[0]).toBeCloseTo(7, 6);
    toModel(r.axes, p).forEach((v, i) => expect(v).toBeCloseTo([3, -7, 2][i], 6));
    expect(valueAt(f, 0, 0, 0)).toBeNull();
    expect(valueAt(f, -20, 0, 0)![0]).toBeLessThan(1);
    expect(valueAt(f, 0, 16, 0)![0]).toBeGreaterThan(0.8);
    expect(valueAt(f, 12, 0, 0)![0]).toBeLessThan(0.2);
    expect(r.vMax).toBeGreaterThan(1);
    expect(r.vMax).toBeLessThan(1.4);
  });

  it("proudnice díl obtékají a čas po nich roste; řez má v místě dílu díru", () => {
    const f = r.field!;
    const box = { lo: [-10, -10, -10] as [number, number, number], hi: [10, 10, 10] as [number, number, number] };
    const s = streams(f, box, 40);
    expect(s.length).toBeGreaterThan(25);
    for (const q of s) for (let i = 0; i < q.t.length; i++) {
      expect(Math.hypot(q.p[3 * i], q.p[3 * i + 1], q.p[3 * i + 2])).toBeGreaterThan(9);
      if (i) expect(q.t[i]).toBeGreaterThan(q.t[i - 1]);
    }
    const o = new Float32Array(3);
    along(s[0], (s[0].t[4] + s[0].t[5]) / 2, o, 0);
    expect(o[0]).toBeCloseTo((s[0].p[12] + s[0].p[15]) / 2, 3);
    const [a, b] = sliceRange(f, "side");
    expect([a, b].map(Math.sign)).toEqual([-1, 1]);
    const c = slice(f, "side", 0, r.vMax);
    let hole = Infinity;
    for (const i of c.t) hole = Math.min(hole, Math.hypot(c.x[3 * i], c.x[3 * i + 2]));
    expect(hole).toBeGreaterThan(6);
    expect(hole).toBeLessThan(12);
  });

  it("převrácené trojúhelníky, překryté díly ani uzavřená dutina těleso nezmění", () => {
    const l = { s: 1, lo: [-15, -15, -15] as [number, number, number], n: [31, 31, 31] as [number, number, number] };
    const a = Float32Array.from(sphere, (v) => v * 0.93);
    const one = wallsOf(a, l);
    const flip = a.slice();
    for (let i = 0; i < a.length; i += 9) flip.set([...a.slice(i + 3, i + 6), ...a.slice(i, i + 3)], i);
    expect(wallsOf(flip, l).solid).toBe(one.solid);
    expect(wallsOf([...a, ...a.map((v) => v * 0.5)], l).solid).toBe(one.solid);
    expect(one.solid / ((4 / 3) * Math.PI * 9.3 ** 3)).toBeCloseTo(1, 1);
    // plech tenčí než oko proud nepustí a přizná se
    const sheet = [[0.2, -8, -8, 0.2, 8, -8, 0.2, 8, 8], [0.2, -8, -8, 0.2, 8, 8, 0.2, -8, 8]].flat();
    const w = wallsOf(sheet, l);
    expect(w.solid).toBe(0);
    expect(w.from.length).toBeGreaterThan(200);
    expect(w.thin).toBeGreaterThan(0.9);
  });
});
