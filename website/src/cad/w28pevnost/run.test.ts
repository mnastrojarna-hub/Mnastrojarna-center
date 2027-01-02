/** MO28-08: příkaz `pevnost` od textu po čísla v protokolu. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { mechOf } from "./material";
import { parseStrengthLine } from "./parse";

beforeAll(async () => void (await realKernel()), 60_000);
const lines = (r: { entries: { level: string; code?: string; text: string; kv?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";

it("300M na podvozek: meze podle AMS 6257 (230 a 280 ksi)", () => {
  const m = mechOf({ material: "ocel", materialName: "300M" } as never)!;
  expect([m.re! / 6.894757, m.rm! / 6.894757].map(Math.round)).toEqual([230, 280]);
});

describe("příkaz pevnost", { timeout: 180_000 }, () => {
  it("rozbor: plochy, složky, jednotky, chyby se zápisem", () => {
    expect(parseStrengthLine("měřit těleso")).toBeNull();
    const c = parseStrengthLine("pevnost podpora -X posuvná F3;F5 síla horní 0 0 -1000 tlak válcové 5 moment F2 0 0 20 otáčky 3000 osa X bod 0 0 5 cykly 1e6 střídavě povrch broušený Re=355 E=210 síť 4")!;
    expect(c).toMatchObject({ fixed: [["-X"]], slide: [["F3;F5"]], force: [{ rule: ["horní"], f: [0, 0, -1000] }], pressure: [{ p: 5 }], moment: [{ m: [0, 0, 20] }], spin: { rpm: 3000, d: [1, 0, 0], p: [0, 0, 5] }, cycles: 1e6, load: "reversed", surface: "ground", given: { re: 355, E: 210_000 }, size: 4 });
    expect(parseStrengthLine("strength support left force top 0 0 -5 picture")).toMatchObject({ fixed: [["left"]], picture: true });
    expect(parseStrengthLine("festigkeit schwingungen 3")).toMatchObject({ modes: 3 });
    expect(() => parseStrengthLine("pevnost podpora F1")).toThrow(/chybí zatížení/);
    expect(() => parseStrengthLine("pevnost síla horní 0 0 -5")).toThrow(/chybí podpora/);
    expect(() => parseStrengthLine("pevnost podpora F1 síla horní 5")).toThrow(/tři složky/);
    expect(() => parseStrengthLine("pevnost podpora F1 síla 0 0 5")).toThrow(/chybí plochy/);
    expect(() => parseStrengthLine("pevnost podpora F1 nesmysl")).toThrow(/podpora <plochy>/);
  });

  it("konzola: napětí M/W dál od vetknutí, průhyb, bezpečnost, únava, obrázek", async () => {
    const r = await runReal(`nový díl "Konzola"\nkvádr 100 20 10\nmateriál S355\npevnost podpora -X síla +X 0 0 -400 cykly 1e6 obrázek`, {}, new MemoryWorkspace());
    const t = lines(r);
    expect(t).not.toMatch(/✗/);
    // M/W u vetknutí = 400·100·6/(20·100) = 120 MPa; průhyb FL³/3EI = 0,381 mm
    expect(parseFloat(data(t, "vm.clear"))).toBeGreaterThan(100);
    expect(parseFloat(data(t, "vm.clear"))).toBeLessThan(125);
    expect(parseFloat(data(t, "u.max"))).toBeCloseTo(0.381, 1);
    expect(data(t, "Re")).toBe("355MPa");
    expect(parseFloat(data(t, "safety"))).toBeGreaterThan(1.8);
    expect(data(t, "fatigue.cycles")).toBe("inf");
    expect(t).toMatch(/reaction=-?0(\.0+)?,-?0(\.0+)?,400/);
  });

  it("sonda: napětí v zadaném místě podle ohybového vzorce; mimo díl řekne, jak daleko", async () => {
    const r = await runReal(`nový díl "Nosník"\nkvádr 100 20 10\nmateriál S355\npevnost podpora -X síla +X 0 0 -400 sonda 50 10 9 sonda 50 10 5 sonda 50 10 60\npevnost podpora -X síla +X 0 0 -400 sonda 1 2`, {}, new MemoryWorkspace());
    const t = lines(r);
    const sx = (k: string) => parseFloat(data(t, k).split(",")[0]);
    // σ = M·y/I = 400·50·4 / (20·10³/12) = 48 MPa; v ose zbude smyk 1,5·F/A = 3 MPa, uprostřed
    // šířky b = 2h je ho 0,856násobek (Timoshenko) → Mises √3·2,57 = 4,45
    expect(Math.abs(sx("probe1.s")) / 48).toBeCloseTo(1, 1);
    expect(Math.abs(sx("probe2.s"))).toBeLessThan(1.5);
    expect(parseFloat(data(t, "probe2.vm"))).toBeCloseTo(4.45, 0);
    expect(parseFloat(data(t, "probe3.out"))).toBeCloseTo(50, 0);
    expect(t).toMatch(/sonda potřebuje místo X Y Z/);
  });

  it("přetížený díl a díl bez podpory: srozumitelná odpověď, ne číslo navíc", async () => {
    const r = lines(await runReal(`nový díl "K"\nkvádr 100 20 10\nmateriál S355\npevnost podpora -X síla +X 0 0 -4000 síť 5\npevnost posuvná -X síla +X 0 0 -400\npevnost kmity 2 podpora -X`, {}, new MemoryWorkspace()));
    expect(r).toMatch(/strength\.overload/);
    expect(r).toMatch(/volně posunout nebo otočit/);
    // první ohybový kmit vetknutého nosníku h = 10: 1,875²·√(E/ρ)·h/√12/L²/2π
    const f = ((1.8751 / 100) ** 2 * Math.sqrt(210_000 / 7850e-12) * 10) / Math.sqrt(12) / (2 * Math.PI);
    expect(parseFloat(data(r, "modes")) / f).toBeCloseTo(1, 1);
  });
});
