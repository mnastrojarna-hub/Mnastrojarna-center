/** Otáčení v dotyku (čep v díře bez vůle, klika, ojnice, vidlice pístu): spojitá kontrola ho rozhodne přesně, průchod dílem najde. */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { spinCells } from "./spin-kernel";
import { freeSpin, spinAxis, type Cell } from "./spin-proof";
import "../ext/index";
import "../feat/index";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const CRANK = `nový díl "Ram"
kvádr 100 20 60 v -50 20 -40
díra 30 skrz v 0 20 0 osa Y
nový díl "Hridel"
válec 30 40 v 0 0 0 osa Y
válec 90 15 v 0 -15 0 osa Y
válec 20 30 v 30 -45 0 osa Y
nový díl "Tahlo"
kvádr 20 14 120 v -10 0 0
válec 40 14 osa Y
válec 30 14 v 0 0 120 osa Y
díra 20 skrz v 0 0 0 osa Y
díra 12 skrz v 0 0 120 osa Y
nový díl "Kolik"
válec 12 40 v 0 -20 0 osa Y
nový díl "Zdvihadlo"
válec 50 50 v 0 0 -20
kvádr 40 16 45 v -20 -8 -25 odebrat
díra 12 skrz v 0 -25 0 osa Y
nový díl "Vlozka"
trubka 70 50 120
nová sestava "Mechanismus"
vložit "Ram" v 0 0 0 ukotvit
vložit "Vlozka" v 0 -32 100 ukotvit
vložit "Hridel" v 0 15 0
vložit "Tahlo" v 60 -38 40
vložit "Kolik" v 70 -32 160
vložit "Zdvihadlo" v 90 -32 170
sestava vazba souosost "Hridel" Ø30 "Ram" Ø30
sestava vazba souosost "Tahlo" Ø20 "Hridel" Ø20
sestava vazba souosost "Kolik" Ø12 "Tahlo" Ø12
sestava vazba souosost "Zdvihadlo" Ø12 "Kolik" Ø12
sestava vazba souosost "Zdvihadlo" Ø50 "Vlozka" Ø50
pohyb motor rotační "Hridel" 0..360
pohyb kroky 18 čas 2
pohyb kolize spojitě
pohyb spustit`;
/** rameno na čepu bez vůle a sloupek v jeho dráze; krok 45°, sloupek leží mezi polohami */
const ARM = (post: number) => `nový díl "Deska"
deska 300 300 10 střed
válec 20 30 v 0 0 10
válec 8 30 v ${100 * Math.cos(1.2)} ${100 * Math.sin(1.2)} ${post}
nový díl "Rameno"
deska 120 16 10 v 0 -8 0
válec 40 10
díra 20 skrz v 0 0
nová sestava "Otoc"
vložit "Deska" v 0 0 0 ukotvit
vložit "Rameno" v 0 0 10
sestava vazba závěs "Rameno" Ø20 "Deska" Ø20
pohyb motor rotační "Rameno" 0..180
pohyb kroky 4 čas 1
pohyb kolize spojitě
pohyb spustit`;
const run = async (script: string) => {
  const rep = await runReport(new MemoryWorkspace(), script, host());
  expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
  return { rep, line: rep.entries.filter((e) => /motion steps=/.test(e.text)).pop()!.text };
};

describe("spojitá kontrola otáčení v dotyku", () => {
  it("klikový mechanismus s čepy bez vůle: celá otáčka dokázaná mezi polohami, bez ⚠ clash.uncertain", async () => {
    const { rep, line } = await run(CRANK);
    expect(line).toMatch(/clash\.mode=continuous/);
    expect(line).toMatch(/real=0/);
    expect(rep.entries.filter((e) => e.code === "clash.uncertain")).toEqual([]);
  }, 110_000);
  it("sloupek v dráze ramene mezi kroky se najde – důkaz otáčení ho nezakryje", async () => {
    const { line } = await run(ARM(0));
    expect(line).toMatch(/clash\.between=[1-9]/);
    expect(line).not.toMatch(/clash\.mode=continuous .*real=0/);
  }, 110_000);

  it("rozsah natočení ve vidlici: nikdy víc než skutečná vůle, blízko přesné hodnoty", () => {
    const Y: [number, number, number] = [0, 1, 0];
    // vidlice: stěny x = ±20, hloubka 20 pod osou; táhlo šířky 20 → 10/cos φ + 20·tg φ = 20
    const fork = r.makeBaseBox(60, 30, 20).translate(0, 0, -20).cut(r.makeBaseBox(40, 16, 30).translate(0, 0, -25)) as r.Shape3D;
    const rod = r.makeBaseBox(20, 16, 120).translate(0, 0, -120) as r.Shape3D;
    const A = spinCells("t-fork", fork, [0, 0, 0], Y)!;
    const B = spinCells("t-rod", rod, [0, 0, 0], Y)!;
    let limit = 0;
    while (10 / Math.cos(limit) + 20 * Math.tan(limit) < 20) limit += 1e-4;
    const free = freeSpin(A, B, 0)!;
    expect(free[1]).toBeLessThanOrEqual(limit + 1e-3);
    expect(free[1]).toBeGreaterThan(limit - 0.1);
    expect(free[0]).toBeCloseTo(-free[1], 1);
    // za mezí díly do sebe skutečně zajedou, na mezi ne
    const common = (a: number) => r.measureVolume((rod.clone().rotate((a * 180) / Math.PI, [0, 0, 0], [0, 1, 0]) as r.Solid).intersect(fork.clone() as r.Solid));
    expect(common(free[1])).toBeLessThan(1e-3);
    expect(common(limit + 0.02)).toBeGreaterThan(1e-3);
  });
  it("díra menší než čep se za dotyk nevydává", () => {
    const Z: [number, number, number] = [0, 0, 1];
    const ring = (d: number) => r.makeCylinder(20, 10).cut(r.makeCylinder(d / 2, 10)) as r.Shape3D;
    const pin = spinCells("t-pin", r.makeCylinder(10, 30, [0, 0, -10]) as r.Shape3D, [0, 0, 0], Z)!;
    const fits = (key: string, d: number) => freeSpin(spinCells(key, ring(d), [0, 0, 0], Z) as Cell[], pin, 0);
    expect(fits("t-20", 20)).toEqual([-Infinity, Infinity]);
    expect(fits("t-1999", 19.99)).toBeNull();
  });
});

describe("osa otáčení ze dvou poloh", () => {
  it("vrátí bod na ose; posuv podél osy ani čistý posuv za otáčení nepovažuje", () => {
    const c = Math.cos(0.3);
    const s = Math.sin(0.3);
    const I = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] as [number, number, number] };
    const about = (x: number, y: number, dz = 0) => ({ R: [c, -s, 0, s, c, 0, 0, 0, 1], t: [x - c * x + s * y, y - s * x - c * y, dz] as [number, number, number] });
    const ax = spinAxis(I, about(7, -3))!;
    expect(ax.a[0]).toBeCloseTo(7, 9);
    expect(ax.a[1]).toBeCloseTo(-3, 9);
    expect(ax.ua).toEqual([0, 0, 1]);
    expect(spinAxis(I, about(7, -3, 1))).toBeNull();
    expect(spinAxis(I, { R: I.R, t: [5, 0, 0] })).toBeNull();
  });
});
