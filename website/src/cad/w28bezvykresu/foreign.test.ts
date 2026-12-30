/** Čtení cizích modelů (BD28-07): význam barev, tabulka zákazníka, zápis údajů – bez jádra. */
import { describe, expect, it } from "vitest";
import type { FaceLite } from "../agent";
import { bestTable, factOfWhen, fileColors, keepTable, meanColor, planTake, sameColor } from "./foreign";
import { factOfItem, pmiFacts, rangeText } from "./foreign-pmi";
import { parseMbdLine } from "./parse";
import { template, type ColorTable } from "./table";

const plane = (index: number): FaceLite => ({ index, planar: true, normal: [0, 0, 1], center: [0, 0, index] }) as unknown as FaceLite;
const cyl = (index: number, r: number, inner: boolean, x = index * 50): FaceLite => ({ index, planar: false, cyl: { o: [x, 0, 0], d: [0, 0, 1], r, inner, h: [0, 10] } }) as unknown as FaceLite;
const FACES = [plane(0), cyl(1, 5, true), cyl(2, 5, true), cyl(3, 8, false), plane(4), cyl(5, 4, true)];
const RED = "#d02020";
const doc = { faceColors: { 1: RED, 2: "#d12121", 3: RED, 4: "#2030d0", 5: "#20a040" } };
const table: ColorTable = { name: "Vzor", rows: template("empty").rows };

describe("barvy ze souboru", () => {
  it("blízké odstíny jsou jedna barva a výpis říká, co pokrývá", () => {
    expect(sameColor("#d02020", "#d12121")).toBe(true);
    expect(sameColor("#d02020", "#d05020")).toBe(false);
    const l = fileColors(doc, FACES);
    expect(l.map((c) => c.faces)).toEqual([[1, 2, 3], [4], [5]]);
    expect(l[0]).toMatchObject({ holes: [10], shafts: [16], planar: 0, other: 0 });
  });
  it("údaj vznikne jen z konkrétní hodnoty a jen na ploše, kam patří", () => {
    let t = meanColor(table, RED, "fit:H7");
    t = meanColor(t, "#2030d0", "seat");
    t = meanColor(t, "#20a040", "thread");
    const p = planTake(fileColors(doc, FACES, t), FACES);
    expect(p.set).toEqual([{ faces: [1, 2], facts: { tol: "H7" } }, { faces: [4], facts: { seat: true } }]);
    expect(p.misfit.map((m) => m.faces)).toEqual([[3]]); // čep s barvou H7
    expect(p.vague.map((c) => c.faces)).toEqual([[5]]);
    expect(factOfWhen("ra:0.8")).toEqual({ ra: "Ra 0,8" });
    expect(factOfWhen("fit:hole")).toBeNull();
  });
  it("nový význam téže barvy nahradí starý; zákazník se pozná podle barev", () => {
    let t = meanColor(meanColor(table, RED, "fit:H7"), "#d12121", "fit:H8");
    expect(t.rows.filter((r) => r.when.startsWith("fit")).map((r) => r.when)).toEqual(["fit:H8"]);
    const colors = fileColors(doc, FACES);
    expect(bestTable(colors, [{ ...t, name: "Jedna barva" }])).toBeNull();
    t = meanColor(t, "#2030d0", "seat");
    const saved = keepTable(keepTable([], t, "Alfa"), table, "Beta");
    expect(bestTable(colors, saved)).toMatchObject({ table: { name: "Alfa" }, hits: 2 });
    expect(keepTable(saved, table, "alfa").map((x) => x.name)).toEqual(["alfa", "Beta"]);
  });
});

describe("tolerance ze STEP", () => {
  it("zápis údajů odpovídá zápisu z konzole", () => {
    expect(rangeText({ lower: -0.02, upper: 0.02 })).toBe("±0,02");
    expect(rangeText({ lower: -0.05, upper: 0.1 })).toBe("+0,1/-0,05");
    expect(rangeText({ lower: -0.03, upper: 0 })).toBe("0/-0,03");
    expect(rangeText({ fit: { letter: "H", grade: "7", hole: true } })).toBe("H7");
    expect(factOfItem({ t: "gtol", sym: "pos", value: 0.1, dia: true, mod: "M", datums: [[{ l: "A" }], [{ l: "B", m: "M" }]] })).toEqual({ gtol: [{ symbol: "pos", value: "Ø0,1Ⓜ", datum: "A|BⓂ" }] });
    expect(factOfItem({ t: "text", name: "thread", value: "M8-6H" })).toBeNull();
    const l = pmiFacts({ schema: "", keys: [], items: [{ faces: [2], item: { t: "ra", param: "Ra", value: 0.8 } }, { faces: [0], item: { t: "datum", label: "A" } }] });
    expect(l.map((x) => x.facts)).toEqual([{ datum: "A" }, { ra: "Ra 0,8" }]);
  });
});

describe("příkazy", () => {
  it("cs, en a de dají totéž", () => {
    const same = (cs: string, ...l: string[]) => l.forEach((x) => expect(parseMbdLine(x), x).toEqual(parseMbdLine(cs)));
    same("barvy soubor", "colors file", "farben datei", "barvy soubor seznam");
    same("barvy soubor 1 H7", "colors file 1 H7", "farben datei 1 H7");
    same("barvy soubor #d02020 dosedací", "colors file #D02020 seat", "farben datei #d02020 auflage");
    same('barvy soubor zákazník "Alfa s.r.o."', 'colors file customer "Alfa s.r.o."', 'farben datei kunde "Alfa s.r.o."');
    same('barvy soubor uložit "Alfa"', 'colors file save "Alfa"', 'farben datei speichern "Alfa"');
    same("barvy soubor převzít", "colors file take", "farben datei übernehmen");
    same("tolerance soubor převzít", "tolerance file take", "toleranz datei übernehmen");
    expect(parseMbdLine("tolerance soubor")).toEqual({ kind: "mbd", op: "pmi" });
    expect(() => parseMbdLine("barvy soubor blabla")).toThrow(/neznám/);
    expect(() => parseMbdLine("tolerance soubor blabla")).toThrow(/neznám/);
  });
});
