/** Vlna 28, 3T28-01 – příprava 3D tisku nad skutečným jádrem: čísla, která jdou spočítat na papíře, zápis ve třech jazycích a soubor pro tisk. */
import { beforeAll, describe, expect, it } from "vitest";
import { parse3MF } from "../formats/mesh-io";
import type { Vec3 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { printFile } from "./export";
import { printJob, type PrintOut } from "./job";
import { parsePrintLine, PRINT_COMMANDS } from "./parse";
import { fit, hull, plate } from "./plate";
import { printIn, printPart, type PrintPart } from "./request";
import { angles, apply, layDown, mul, shapeOf, solidMesh, turn } from "./solid";
import { SETUP } from "./tech";
import { reportPrint } from "./text";
import { plateMap, viewPrint } from "./view";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
const parts = new Map<string, Promise<PrintPart>>();
const part = (...model: string[]): Promise<PrintPart> => {
  const k = model.join("\n");
  if (!parts.has(k))
    parts.set(k, run(['nový díl "Vzorek"', ...model]).then((t) => {
      expect(t.errors.map((e) => e.text)).toEqual([]);
      return printPart(run.kernel, t.doc!);
    }));
  return parts.get(k)!;
};
const go = async (model: string[], line = "tisk"): Promise<PrintOut> => printJob(printIn(await part(...model), parsePrintLine(line)!));
const BLOCK = ["kvádr 40 20 10"];
const TEE = ["kvádr 10 40 40", "kvádr 40 40 5 v 0 0 40"];
const gate = (w: number) => [`kvádr ${w + 20} 20 30`, `kvádr ${w} 30 20 v 10 -5 0 odebrat`];

describe("zápis", () => {
  const plain = (s: string) => s.replace(/ \[([^\]]*)\]/g, " $1");
  it("řádky příručky znamenají ve všech jazycích totéž", () => {
    for (const c of PRINT_COMMANDS) {
      const a = parsePrintLine(plain(c.cmd));
      expect(a, c.cmd).not.toBeNull();
      expect(parsePrintLine(plain(c.en)), c.en).toEqual(a);
      expect(parsePrintLine(plain(c.de)), c.de).toEqual(a);
    }
  });
  it("jednotky, polohy a chyby", () => {
    expect(parsePrintLine("kvádr 10 10 10")).toBeNull();
    expect(parsePrintLine("tisk hustota 1,3 rychlost 80")!.set).toEqual({ density: 1.3, speed: 80 });
    expect(parsePrintLine("tisk hustota 1300 kg/m3 rychlost 80 mm/s vrstva 0,1 mm")!.set).toEqual({ density: 1.3, speed: 80, layer: 0.1 });
    expect(parsePrintLine("tisk orientace +x dolů")!.turn).toEqual({ k: "axis", axis: "+X" });
    expect(parsePrintLine("tisk orientace plocha F3 dolů kusů max")).toMatchObject({ turn: { k: "face", face: 3 }, copies: "max" });
    for (const [l, t] of [["tisk kosa", /nerozumím „kosa“/], ["tisk podložka 220", /šířka x hloubka/], ["tisk vrstva", /čekám číslo/], ["tisk vrstva 5", /mimo dovolený/], ["tisk kusů 1,5", /celé číslo/], ["tisk materiál cukr", /neznám/], ["tisk prášek materiál abs", /jen u struny/], ["tisk export step", /3mf nebo stl/], ["tisk orientace šikmo", /nerozumím/]] as const)
      expect(() => parsePrintLine(l), l).toThrow(t);
  });
});
describe("natočení", () => {
  it("položí směr dolů, úhly dají stejnou matici", () => {
    for (const d of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, -1, 0], [1, 2, 3], [-3, 0.1, 2]] as Vec3[]) {
      const m = layDown(d);
      const l = Math.hypot(...d);
      apply(m, d).forEach((v, k) => expect(v).toBeCloseTo([0, 0, -l][k], 9));
      turn(...angles(m)).forEach((v, k) => expect(v).toBeCloseTo(m[k], 3));
      mul(m, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]).forEach((v, k) => expect(v).toBeCloseTo(k % 4 ? 0 : 1, 9));
    }
  });
});
describe("podpory a poloha", () => {
  it("kvádr leží na největší ploše a podpory nechce", async () => {
    const r = await go(BLOCK);
    expect(r.size).toEqual([40, 20, 10]);
    expect([r.support, r.shape.open, r.tips]).toEqual([0, 0, 0]);
    expect(r.shape.volume).toBeCloseTo(8000, 1);
    expect(r.layers.contact / 800).toBeCloseTo(1, 1);
    expect(r.layers.volume / 8000).toBeCloseTo(1, 1);
    expect(reportPrint(r).verdict.state).toBe("ok");
  }, 60000);
  it("T: jak stojí, potřebuje podpory pod celým ramenem; program ho obrátí", async () => {
    const up = await go(TEE, "tisk orientace model");
    expect(up.support / (30 * 40 * 40)).toBeCloseTo(1, 1);
    expect(up.layers.onPart).toBe(0);
    const best = await go(TEE);
    expect(best.support).toBe(0);
    expect(best.rows[0].chosen).toBe(true);
    expect(best.rows.some((p) => p.support > 40000)).toBe(true);
  }, 60000);
  it("most se přemostí, delší se podepře; pryskyřice podepře i krátký, prášek nic", async () => {
    const near = await go(gate(8), "tisk orientace model");
    expect(near.support).toBe(0);
    expect(near.layers.bridged / 160).toBeCloseTo(1, 1);
    const far = await go(gate(20), "tisk orientace model");
    expect(far.support / (20 * 20 * 20)).toBeCloseTo(1, 1);
    expect((await go(gate(20), "tisk orientace model most 25")).support).toBe(0);
    expect((await go(gate(8), "tisk pryskyřice orientace model")).support / (8 * 20 * 20)).toBeCloseTo(1, 1);
    expect((await go(gate(20), "tisk prášek orientace model")).support).toBe(0);
  }, 60000);
  it("stěna na mezi vyjde, plošší ne; nakloněný kvádr začíná hranou", async () => {
    const at45 = await go(BLOCK, "tisk orientace natočit 0 45 0 převis 45");
    expect(at45.support).toBe(0);
    const at30 = await go(BLOCK, "tisk orientace natočit 0 30 0 převis 45");
    // pod dlouhou stěnou skloněnou o 30°: trojúhelník 40 cos30 × 40 sin30 / 2 × 20
    expect(at30.support / ((40 * 40 * 0.5 * Math.cos(Math.PI / 6)) / 2 * 20)).toBeCloseTo(1, 1);
    expect(at30.stable).toBe(false);
  }, 60000);
  it("hrot ve vzduchu se pozná, i když jsou jeho stěny strmé", async () => {
    // sloup, z jehož boku vede konzola se špičkou dolů: šikmý kvádr
    const r = await go(["kvádr 10 10 60", "kvádr 30 10 10 v 10 0 50"], "tisk orientace natočit 0 50 0 převis 30");
    expect(r.tips).toBeGreaterThan(0);
    expect(r.support).toBeGreaterThan(0);
  }, 60000);
  it("plocha dolů: rovná ano, oblá a cizí ne", async () => {
    const r = await go(BLOCK, "tisk orientace plocha 1");
    expect([10, 20, 40]).toContain(Math.round(r.height));
    await expect(go(BLOCK, "tisk orientace plocha 99")).rejects.toThrow("face");
    const cyl = ["válec 20 30"];
    const c = await Promise.allSettled([1, 2, 3].map((k) => go(cyl, `tisk orientace plocha ${k}`)));
    expect(c.filter((x) => x.status === "rejected")).toHaveLength(1);
  }, 60000);
});
describe("podložka a kusy", () => {
  it("dlouhý díl se otočí úhlopříčně, delší se odmítne i s číslem", async () => {
    const r = await go(["kvádr 270 10 10"], "tisk");
    expect(r.fit.ok).toBe(true);
    expect(r.plate.deg % 90).not.toBe(0);
    expect(Math.max(r.size[0], r.size[1])).toBeLessThanOrEqual(210.001);
    const long = await go(["kvádr 320 10 10"], "tisk orientace model");
    const t = reportPrint(long);
    expect(t.verdict.state).toBe("bad");
    expect(t.verdict.text).toMatch(/nevejde se.*chybí/);
  }, 60000);
  it("řady se počítají s mezerou a kusy se nepřekrývají ani nepřečnívají", () => {
    const h = hull([0, 0, 0, 40, 0, 0, 40, 20, 0, 0, 20, 0]);
    const s = SETUP.fff;
    const f = fit(h, 10, s);
    const p = plate(h, f, s, "max");
    expect(p.room).toBe(Math.floor(215 / 45) * Math.floor(215 / 25));
    expect(p.spots).toHaveLength(p.room);
    for (const q of p.spots) {
      expect(q.x).toBeGreaterThanOrEqual(5 - 1e-9);
      expect(q.x + p.w).toBeLessThanOrEqual(215 + 1e-9);
      expect(q.y + p.d).toBeLessThanOrEqual(215 + 1e-9);
      expect(p.spots.every((o) => o === q || Math.abs(o.x - q.x) >= p.w + 5 - 1e-9 || Math.abs(o.y - q.y) >= p.d + 5 - 1e-9)).toBe(true);
    }
    for (const n of [1, 2, 5, 7, 31]) expect(plate(h, f, s, n).spots).toHaveLength(n);
  });
  it("víc kusů, než se vejde, je chyba v závěru", async () => {
    const t = reportPrint(await go(BLOCK, "tisk kusů 100"));
    expect(t.verdict.text).toMatch(/jen 32 z 100/);
  }, 60000);
});
describe("díry, stěny a odhad", () => {
  const HOLED = ["kvádr 40 40 10", "díra 8 skrz v 20 20", "díra 1 skrz v 5 5"];
  it("přídavek rozšíří díru přesně o zadanou hodnotu a síť zůstane uzavřená", async () => {
    const p = await part(...HOLED);
    const q = printIn(p, parsePrintLine("tisk přídavek 0.4")!);
    const r = printJob(q);
    expect(r.grown).toBe(2);
    const f = await printFile(q, r, "stl");
    expect([f.ok, f.open]).toEqual([true, 0]);
    const want = (Math.PI / 4) * 10 * (8.4 ** 2 - 8 ** 2 + 1.4 ** 2 - 1);
    expect((r.shape.volume - f.volume) / want).toBeCloseTo(1, 1);
  }, 60000);
  it("malá díra a tenká stěna se hlásí jednou", async () => {
    const r = await go(HOLED);
    expect(r.small.map((x) => x.k)).toEqual(["hole"]);
    expect(reportPrint(r).verdict.state).toBe("warn");
    expect((await go(["kvádr 40 40 3", "kvádr 0.5 40 20 v 20 0 3"])).small.map((x) => x.k)).toEqual(["wall"]);
  }, 60000);
  it("plný díl váží objem krát hustota, čas jede podle objemu a vrstev", async () => {
    const r = await go(BLOCK, "tisk výplň 100 % hustota 1 vrstva 0.2 čára 0.5 rychlost 50");
    expect(r.bill.mass).toBeCloseTo(8, 1);
    expect(r.bill.count).toBe(50);
    expect(r.bill.time).toBeCloseTo(8000 / 5 + 50 * 2, 0);
    const resin = await go(BLOCK, "tisk pryskyřice orientace model kusů 2");
    expect(resin.bill.time).toBe(200 * 8);
  }, 60000);
});
describe("soubor pro tisk", () => {
  it("3MF má kusy zvlášť, leží na podložce a uvnitř jejích okrajů", async () => {
    const q = printIn(await part(...TEE), parsePrintLine("tisk kusů 3")!);
    const r = printJob(q);
    for (const fm of ["3mf", "stl"] as const) {
      const f = await printFile(q, r, fm);
      expect([f.ok, f.open, f.n]).toEqual([true, 0, 3]);
      expect(f.volume / (3 * 24000)).toBeCloseTo(1, 3);
      expect(f.box[0][2]).toBeCloseTo(0, 5);
      expect(f.box[1][2]).toBeCloseTo(r.height, 3);
      expect(Math.min(f.box[0][0], f.box[0][1])).toBeGreaterThanOrEqual(5 - 1e-3);
      expect(Math.max(f.box[1][0], f.box[1][1])).toBeLessThanOrEqual(215 + 1e-3);
      if (fm === "3mf") expect(shapeOf(((m) => solidMesh(m.positions, m.indices))(await parse3MF(f.data))).triangles).toBe(3 * r.shape.triangles);
    }
  }, 60000);
  it("okno: obarvený model a podložka mají stejný počet barev jako bodů", async () => {
    const v = viewPrint({ q: printIn(await part(...TEE), parsePrintLine("tisk orientace model kusů 2")!), lang: "cs", width: 400 });
    expect(v.map.c.length).toBe(v.map.v.length);
    expect(v.seen).toEqual({ held: true, bridged: false });
    const red = v.map.c.reduce((n, c, i) => n + Number(i % 3 === 0 && Math.abs(c - 0.86) < 1e-3), 0);
    expect(red).toBeGreaterThan(0);
    const pl = plateMap(v);
    expect(pl.shown).toBe(2);
    // pohled kreslí jen to, co je ve skupinách ploch – musí pokrýt všechny body jednou
    const g = pl.mesh.faceGroups;
    let at = 0;
    for (let i = 0; i < g.length; i += 3) {
      expect(g[i]).toBe(at);
      at += g[i + 1];
    }
    expect(at).toBe(pl.mesh.vertices.length / 3);
    expect(v.picture).toContain("<svg");
  }, 60000);
});
