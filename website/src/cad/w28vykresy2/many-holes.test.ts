/** RZ28-08: deska se stovkami děr – plán tabulky děr v blocích, volba tabulky ve `výkres auto`, nic se neztratí. */
import { expect, it } from "vitest";
import { holeTableLines, holeTablePlan, holeTableRows, type HoleTablePlan } from "../drawing-holetable";
import type { HoleRow } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import { sheetOverlaps } from "../drawing-overlaps";
import { renderSheet } from "../drawing-export";
import { testKit } from "../w26vykres/testkit";
import { manyHoles } from "./many-holes";

/** nepravidelné polohy po 1 mm, nejblíž `gap` od sebe */
function spots(n: number, w: number, h: number, gap: number): [number, number][] {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: [number, number][] = [];
  for (let i = 0; i < 200_000 && out.length < n; i++) {
    const p: [number, number] = [Math.round(15 + rnd() * (w - 30)), Math.round(15 + rnd() * (h - 30))];
    if (out.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap)) out.push(p);
  }
  expect(out).toHaveLength(n);
  return out;
}
const rowsOf = (n: number): HoleRow[] => holeTableRows(spots(n, 1500, 1000, 5).map((c, i) => ({ c, d: [3.2, 5, 10][i % 3] }) as HoleRow));
const tags = (p: HoleTablePlan) => p.blocks.flatMap((b) => b.map((r) => r.tag));

it("plán tabulky: malá beze změny, velká do bloků beze ztráty, co se nevejde, je sečtené", () => {
  const small = rowsOf(40);
  expect(holeTablePlan(small, 5, () => 5, 3)).toEqual({ blocks: [small], lines: holeTableLines(small), hidden: 0 });
  const rows = rowsOf(1000);
  const one = holeTablePlan(rows, 500, () => 500, 3);
  expect([one.blocks.length, one.hidden]).toEqual([1, 0]);
  const two = holeTablePlan(rows, 130, () => 150, 3);
  expect(two.hidden).toBe(0);
  expect(two.blocks.length).toBe(2);
  expect(two.lines).toBeLessThanOrEqual(130);
  // čte se zleva doprava: vedlejší bloky (poslední = nejvíc vlevo), nakonec blok nad razítkem
  expect([...two.blocks.slice(1).reverse(), two.blocks[0]].flat()).toEqual(rows);
  const lost = holeTablePlan(rows, 60, () => 60, 1);
  expect(lost.hidden).toBeGreaterThan(0);
  expect(new Set(tags(lost)).size).toBe(1000 - lost.hidden);
});

it("velká deska = různě rozmístěné díry; rastr a roztečné kružnice zůstávají kótám", () => {
  const geom = (pts: [number, number][]) => ({ bbox: [[0, 0, 0], [1500, 1000, 25]], cyls: pts.map(([x, y]) => ({ p: [x, y, 0], dir: [0, 0, 1], r: 5, t0: 0, t1: 25, ext: false })) }) as unknown as PartGeom;
  expect(manyHoles(geom(spots(100, 1500, 1000, 5)))).toBe(100);
  expect(manyHoles(geom(spots(40, 1500, 1000, 5)))).toBe(0);
  expect(manyHoles(geom(Array.from({ length: 100 }, (_, i) => [50 + (i % 10) * 60, 50 + Math.floor(i / 10) * 60])))).toBe(0);
  expect(manyHoles(geom(Array.from({ length: 72 }, (_, i) => [750 + 300 * Math.cos((i * Math.PI) / 36), 500 + 300 * Math.sin((i * Math.PI) / 36)])))).toBe(0);
  expect(manyHoles(undefined)).toBe(0);
});

it("deska s 90 rozházenými dírami: výkres auto dá všechny polohy do tabulky, bez překryvů a bez falešné neshody souboru", async () => {
  const run = await testKit();
  const at = spots(90, 700, 500, 24);
  const kind = (i: number) => (i % 3 === 0 ? "díra 3,2 skrz zahloubení 6 hloubka 4" : i % 3 === 1 ? "díra závit M6 skrz" : "díra 10 skrz");
  const x = await run(['nový díl "Deska"', "materiál S235", "kvádr 700 500 25", ...at.map(([a, b], i) => `${kind(i)} v ${a} ${b}`), "výkres auto", "výkres stav"]);
  expect(x.errors.map((e) => e.code)).toEqual([]);
  expect(x.txt).toContain("polohy 180/180");
  expect(x.txt).toContain("Překryvy na listu: 0");
  expect(x.txt).not.toContain("tabulka děr“ není v souboru celá");
  const { out: res } = await renderSheet(x.doc!, 0, (d, m, o) => run.kernel.drawing(d, m, o));
  expect(new Set(res.holes!.map((h) => h.tag)).size).toBe(90);
  const shown = new Set(res.texts.map((t) => t.s));
  expect(res.holes!.filter((h) => !shown.has(h.tag))).toEqual([]);
  expect(res.issues?.filter((i) => i.kind === "hole-table-rows") ?? []).toEqual([]);
  expect(sheetOverlaps(res).total).toBe(0);
}, 240_000);
