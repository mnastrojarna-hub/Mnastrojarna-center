/** Vlna 26 (A1): žebro se v podélném řezu nešrafuje a od tělesa ho dělí hrana; hodnocení šrafované žebro najde. */
import { describe, expect, it } from "vitest";
import { chainLoop, withoutRibs } from "./ribs";
import { testKit } from "./testkit";
import { hatchLines, hatchedWhole } from "./norm";
import { readPdfPages } from "../drawing-readback";
import type { Vec2 } from "../types";

const PART = ['nový díl "Úhelník"', "skica XZ: čára 0 0 80 0 80 10 10 10 10 60 0 60 uzavřít", "vysunout 50 symetricky", 'skica XZ název "Žeb": čára 10 40 50 10', "prvek rib sketchId=$last thickness=6 direction=normal flip=false", "díra 8 skrz v 65 0 10", "materiál 1.0570", "výkres auto"];

describe("w26 žebro v podélném řezu", () => {
  it("bez šraf uvnitř žebra, těleso šrafované, hrana mezi nimi; hlavní pohled ukazuje žebro shora", async () => {
    const x = await (await testKit())([...PART, "výkres hodnocení", "výkres export pdf"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    const s = x.doc.drawings![0];
    expect((s.options as { views: Record<string, boolean> }).views).toMatchObject({ front: true, top: true }); // ne zespodu
    expect(x.txt).not.toMatch(/šrafovan/);
    const pdf = [...x.files.entries()].find(([n]) => n.endsWith(".pdf"))![1];
    const page = (await readPdfPages(pdf.data))[0];
    const h = hatchLines(page);
    expect(h.length).toBeGreaterThan(20);
    // žebro: trojúhelník (10; 10) (50; 10) (10; 40) mm – roh úhelníku z krajních bodů šraf řezu
    const pts = h.flat();
    const x0 = Math.min(...pts.map((q) => q[0]));
    const y1 = Math.max(...pts.map((q) => q[1]));
    const at = (u: number, v: number): Vec2 => [x0 + u, y1 - v];
    expect(hatchedWhole(page, [{ name: "žebro", polys: [[at(10, 10), at(50, 10), at(10, 40)]] }])).toEqual([]);
    expect(hatchedWhole(page, [{ name: "stojina", polys: [[at(0, 10), at(10, 10), at(10, 60), at(0, 60)]] }])).toEqual(["stojina"]);
  }, 200_000);
  it("zalomený, natočený i částečný řez: žebro bez šraf; kontrola kót žádá tloušťku a výšku žebra", async () => {
    const x = await (await testKit())([
      ...PART.slice(0, 5), "díra 8 skrz v 65 12 10", "díra 8 skrz v 65 -12 10", "materiál 1.0570", "výkres A2 měřítko 1:1 pohledy přední,horní řez ne",
      "výkres řez zalomený horní body -2 0 58 0 58 12 82 12 umístit 260 60", // osa x 220…300, y 30…90 od dolního okraje
      "výkres řez částečný přední body 5 5 60 5 60 45 5 45 hloubka 25",
      "výkres řez natočený horní body -2 0 65 0 78 12 umístit 260 200",
      "výkres kontrola úplnosti", "výkres dokótovat", "výkres kontrola úplnosti", "výkres export pdf",
    ]);
    for (const e of x.errors) expect(e.text).toMatch(/^list List 1: kóty neúplné – chybí 4 /); // jen nález před dokótováním; výšku žebra 40 kótují Chytré kóty hned
    expect(x.txt).toMatch(/tloušťka žebra Žebro 1 – 6/);
    const ann = x.doc.drawings![0].annotations;
    expect(ann.some((d) => d.type === "dim" && d.view === "front" && d.kind === "vertical" && Math.abs(Math.abs(d.a[1] - d.b[1]) - 40) < 1e-6)).toBe(true);
    expect(x.txt).toMatch(/velikosti 6\/6 · polohy 10\/10/);
    const pdf = [...x.files.entries()].find(([n]) => n.endsWith(".pdf"))![1];
    const page = (await readPdfPages(pdf.data))[0];
    const h = hatchLines(page);
    // oblast listu [x0, x1, y0, y1] (y od dolního okraje) a poloha rohu úhelníku proti levému dolnímu konci šraf
    for (const [name, x0, x1, y0, y1, d, wall] of [["zalomený", 205, 310, 20, 100, 0, 60], ["natočený", 205, 310, 160, 240, 0, 60], ["částečný", 0, 160, 290, 420, 5, 45]] as const) {
      const pts = h.filter((l) => l.every((q) => q[0] > x0 && q[0] < x1 && page.h - q[1] > y0 && page.h - q[1] < y1)).flat();
      expect(pts.length, name).toBeGreaterThan(20);
      const ox = Math.min(...pts.map((q) => q[0])) - d;
      const oy = Math.max(...pts.map((q) => q[1])) + d;
      const at = (u: number, v: number): Vec2 => [ox + u, oy - v];
      expect(hatchedWhole(page, [{ name: "žebro", polys: [[at(10, 10), at(50, 10), at(10, 40)]] }]), name).toEqual([]);
      expect(hatchedWhole(page, [{ name: "stojina", polys: [[at(d, 10), at(10, 10), at(10, wall), at(d, wall)]] }]), name).toEqual(["stojina"]);
    }
  }, 200_000);
  it("dokument bez žeber a řetězení hran", () => {
    expect(withoutRibs({ features: [{ type: "box" }] } as never)).toBeNull();
    expect(withoutRibs({ features: [{ type: "rib", thickness: 4 }] } as never)?.features[0].suppressed).toBe(true);
    expect(chainLoop([[[0, 0], [1, 0]], [[1, 1], [0, 0]], [[1, 0], [1, 1]]]).length).toBe(4);
  });
});
