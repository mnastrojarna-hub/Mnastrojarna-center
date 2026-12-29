import { describe, expect, it } from "vitest";
import { realKernel, runReal } from "@/cad/w26drobnosti/real-run";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { constantSpan } from "./long-break";
import { pathToEntities } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";

type Opts = { sheet?: string; scale?: number; breaks?: { id: string; from: number; to: number }[] };
const run = async (text: string) => {
  await realKernel();
  const ws = new MemoryWorkspace();
  const log = JSON.stringify(await runReal(text, {}, ws));
  const sheet = ws.listDocs()[0].doc.drawings![0];
  return { log, o: sheet.options as Opts, anns: sheet.annotations as unknown as { type: string; prefix?: string; text?: string; a?: number[]; b?: number[]; lines?: string[] }[] };
};
/** trubková hřídel se dvěma přírubami, dlouhá střední část */
const SHAFT = `nový díl "Hřídel"\nmateriál S235\nskica XZ: čára 0 45 0 150 25 150 25 75 275 75 275 65 3075 65 3075 72 3255 72 3255 190 3280 190 3280 72 3680 72 3680 45 uzavřít\nrotovat osa X\n`;

describe("MO28-14: dlouhý díl se stejným průřezem", () => {
  it("dlouhá hřídel má přerušený pohled, malý list a úplné skutečné kóty", async () => {
    const { log, o, anns } = await run(`${SHAFT}výkres auto\nvýkres stav\n`);
    expect(o.breaks).toHaveLength(1);
    // vynechává se jen úsek mezi osazeními 275 a 3075
    expect(o.breaks![0].from).toBeGreaterThan(275);
    expect(o.breaks![0].to).toBeLessThan(3075);
    expect(["A4", "A3", "A2"]).toContain(o.sheet);
    expect(log).not.toContain("dims-incomplete");
    expect(anns.some((a) => a.type === "dim" && a.a && Math.abs(a.b![0] - a.a[0]) === 3680)).toBe(true);
    expect(JSON.stringify(anns)).toContain("Ø130");
    // stejný průměr po obou stranách příruby je jedna kóta
    expect(anns.filter((a) => a.prefix === "2× Ø")).toHaveLength(1);
    expect(JSON.stringify(anns)).not.toContain("Ø144");
  }, 240_000);
  it("druhé výkres auto dá stejný list, přerušení se nehromadí", async () => {
    const { o } = await run(`${SHAFT}výkres auto\nvýkres auto\n`);
    expect(o.breaks).toHaveLength(1);
  }, 300_000);
  it("díl s dírou uprostřed ani krátký díl se nepřeruší", async () => {
    const holes = Array.from({ length: 11 }, (_, i) => `válec 12 60 v ${150 * (i + 1)} 0 -30 osa Z odebrat`).join("\n");
    expect((await run(`nový díl "Lišta"\nmateriál S235\nkvádr 1800 60 20 v 0 -30 -10\n${holes}\nvýkres auto\n`)).o.breaks ?? []).toEqual([]);
    expect((await run(`nový díl "Čep"\nmateriál S235\nválec 200 700 v 0 0 0 osa X\nvýkres auto\n`)).o.breaks ?? []).toEqual([]);
  }, 300_000);
  it("kužel a plocha bez obálky přerušení nedovolí", () => {
    const box = (a: number, b: number) => [[a, -5, -5], [b, 5, 5]];
    const g = (x: object) => ({ bbox: box(0, 100), planes: [], cyls: [], cones: [], tori: [], others: [], ...x }) as unknown as PartGeom;
    expect(constantSpan(g({ cyls: [{ dir: [1, 0, 0], box: box(0, 100) }] }), 0)).toEqual([0, 100]);
    expect(constantSpan(g({ cones: [{ dir: [1, 0, 0], box: box(0, 60) }], cyls: [{ dir: [1, 0, 0], box: box(60, 100) }] }), 0)).toEqual([60, 100]);
    expect(constantSpan(g({ planes: [{ n: [0, 0, 1] }] }), 0)).toBeNull();
  });
});

describe("MO28-41: plášť z několika kuželů s malými zlomy", () => {
  it("řetěz úseků je hrana, když jsou všechny zlomy rohy tělesa; jinak zůstává náhradou křivky", () => {
    const pts: [number, number][] = [[0, -762], [436, -850], [1036, -890], [1836, -880], [2501.6, -830], [2671.6, -812]];
    const path = `M ${pts.map((p) => p.join(" ")).join(" L ")}`;
    const at = (n: number) => (p: [number, number]) => pts.slice(0, n).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-3);
    expect(pathToEntities(path, false, at(6))).toHaveLength(5);
    expect(pathToEntities(path, false, at(2)).length).toBeLessThan(5);
    expect(pathToEntities(path).length).toBeLessThan(5);
  });
  it("tenký kryt s vybráním má všechny průměry a žádný překryv", async () => {
    const { log } = await run(`nový díl "Kryt"\nmateriál S235\nskica XZ: čára 0 762 436 850 1036 890 1836 880 2501.6 830 2671.6 812 2671.6 808 2501.6 826 1836 876 1036 886 436 846 0 758 uzavřít\nrotovat osa X\nválec 50 100 v 6 -222.492 -684.761 osa 0 -0.309016994 -0.951056516 odebrat\nvýkres auto\nvýkres stav\n`);
    expect(log).not.toContain("dims-incomplete");
    expect(log).not.toContain("drawing.overlap");
  }, 240_000);
});
