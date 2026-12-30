/** Šířky sloupců kusovníku podle obsahu (vlna 28, MO28-69): dlouhý název se nekrátí, dokud má vedlejší sloupec místo. */
import { describe, expect, it } from "vitest";
import { makeDrawing } from "../drawing";
import { fitColumns } from "./bom-widths";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("MO28-69: šířky sloupců kusovníku", () => {
  it("co se vejde, zůstane beze změny", () => {
    expect(fitColumns([10, 46, 38], [5, 40, 20], [8, 10, 20])).toEqual([10, 46, 38]);
  });
  it("chybějící místo dá prázdný sloupec, součet zůstane a pod nejmenší šířku se nejde", () => {
    const w = fitColumns([10, 46, 38, 26], [8, 60, 20, 0], [8, 10, 30, 20]);
    expect(sum(w)).toBeCloseTo(120, 6);
    expect(w[1]).toBeCloseTo(60, 6);
    const tight = fitColumns([10, 46, 38, 26], [8, 90, 20, 0], [10, 10, 30, 20]);
    expect(tight[2]).toBeCloseTo(30, 6);
    expect(tight[3]).toBeCloseTo(20, 6);
    expect(sum(tight)).toBeCloseTo(120, 6);
  });
  it("list kusovníku: název „Rozváděcí lopatka VTT 1. stupně“ je celý a čitelný", () => {
    const bom = [
      { pos: 1, name: "Rozváděcí lopatka VTT 1. stupně", number: "MM-40", qty: 46, material: "Inconel 718", massKg: 0.556 },
      { pos: 2, name: "Disk", number: "MM-42", qty: 1, material: "Inconel 718", massKg: 100.94 },
    ];
    const d = makeDrawing([] as never, { name: "Turbína", material: "", bom } as never, { bomOnly: true } as never);
    const cell = d.texts.find((t) => t.s.startsWith("Rozváděcí"));
    expect(cell?.s).toBe("Rozváděcí lopatka VTT 1. stupně");
    expect(cell?.size).toBeGreaterThan(2.6);
    // čísla výkresů obou řádků drží jeden sloupec
    const nums = d.texts.filter((t) => /^MM-4/.test(t.s)).map((t) => t.x);
    expect(nums[0]).toBe(nums[1]);
  });
});
