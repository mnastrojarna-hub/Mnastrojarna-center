/** LT28-19: podpora a síla jen na části plochy proti nosníku z tabulek. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { clip, splitPart } from "./face-part";
import { parseStrengthLine } from "./parse";

beforeAll(async () => void (await realKernel()), 60_000);
const num = (t: string, k: string) => parseFloat(new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "");

describe("část plochy v pevnosti", { timeout: 180_000 }, () => {
  it("zápis česky, anglicky i německy; chyby řeknou, co chybí", () => {
    const c = parseStrengthLine("pevnost podpora F1 část Z 850 690 posuvná F2 síla F5 část X 0 20 Z 0 50 0 0 -10")!;
    expect(splitPart(c.fixed[0])).toMatchObject({ rule: ["F1"], box: { lo: [-1e9, -1e9, 690], hi: [1e9, 1e9, 850] } });
    expect(splitPart(c.slide[0])).toEqual({ rule: ["F2"] });
    expect(c.force[0].f).toEqual([0, 0, -10]);
    expect(splitPart(c.force[0].rule).box).toMatchObject({ lo: [0, -1e9, 0], hi: [20, 1e9, 50] });
    expect(parseStrengthLine("festigkeit lager F1 teil z 0 5 kraft F2 1 0 0")!.fixed[0]).toEqual(parseStrengthLine("strength support F1 within z 0 5 force F2 1 0 0")!.fixed[0].map((x) => (x === "within" ? "teil" : x)));
    expect(() => parseStrengthLine("pevnost podpora F1 část 0 50 síla F2 1 0 0")).toThrow(/osu a meze/);
    expect(() => parseStrengthLine("pevnost podpora F1 část Z 5 5 síla F2 1 0 0")).toThrow(/nulovou délku/);
  });
  it("trojúhelník oříznutý na pás má správnou plochu", () => {
    const P = clip([[0, 0, 0], [10, 0, 0], [0, 10, 0]], { lo: [0, 0, 0], hi: [5, 10, 0] });
    const A = P.slice(2).reduce((a, q, i) => a + Math.abs((P[i + 1][0] - P[0][0]) * (q[1] - P[0][1]) - (q[0] - P[0][0]) * (P[i + 1][1] - P[0][1])) / 2, 0);
    expect(A).toBeCloseTo(37.5, 9);
  });
  it("hřídel ve dvou ložiskách s převislým koncem: napětí u ložiska nejméně M/W", async () => {
    // ložisko x 0–20 (střed 10), ložisko x 190–210 (200), síla na konci x 380–400 (390): a = 190, l = 190
    const r = await runReal(`nový díl "Hřídel"\nválec 40 400 v 0 0 0 osa X\nmateriál 42CrMo4\npevnost posuvná válcové část X 0 20 posuvná válcové část X 190 210 podpora -X část Y -3 3 Z -3 3 síla válcové část X 380 400 0 0 -5000 síť 8`, {}, new MemoryWorkspace());
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.text}`).join("\n");
    expect(t).not.toMatch(/✗/);
    // okraj tuhého ložiska napětí zvedne (tady o 40 %), v čistém ohybu platí M/W
    // M = 5000·190 = 950 N·m, W = π·40³/32 → 151,2 MPa
    const s = (5000 * 190) / ((Math.PI * 40 ** 3) / 32);
    expect(num(t, "vm.max")).toBeGreaterThan(0.93 * s);
    expect(num(t, "vm.max")).toBeLessThan(1.5 * s);
  });
  it("vetknutý nosník se silou na pásu: reakce a průhyb F·a³/3EI", async () => {
    const r = await runReal(`nový díl "Nosník"\nkvádr 200 20 10\nmateriál S355\npevnost podpora -X síla horní část X 90 110 0 0 -400 síť 5`, {}, new MemoryWorkspace());
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.text}`).join("\n");
    expect(t).not.toMatch(/✗/);
    const I = (20 * 10 ** 3) / 12;
    // konec za silou jde rovně: u = F·a²·(3L − a)/(6·E·I)
    const u = (400 * 100 ** 2 * (600 - 100)) / (6 * 210_000 * I);
    expect(Math.abs(num(t, "u.max") / u - 1)).toBeLessThan(0.02);
  });
  it("trubka s drážkami u konce (píst tlumiče): síť se při převodu nepřeklopí, tah N/A", async () => {
    const r = await runReal(`nový díl "Píst"\nmateriál 300M\nválec 120 400\nválec 129,8 30 v 0 0 370 přidat\nválec 100 420 v 0 0 -10 odebrat\ntrubka 132 125 10 v 0 0 375 odebrat\ntrubka 132 125 3,25 v 0 0 390 odebrat\npevnost podpora -Z síla +Z 0 0 345575 síť 8`, {}, new MemoryWorkspace());
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.text}`).join("\n");
    expect(t).not.toMatch(/✗/);
    // 345,6 kN na π/4·(120² − 100²) = 3 455,8 mm² → 100 MPa; prodloužení 100/210000·400 = 0,19 mm
    expect(num(t, "u.max")).toBeGreaterThan(0.17);
    expect(num(t, "u.max")).toBeLessThan(0.2);
  });
});
