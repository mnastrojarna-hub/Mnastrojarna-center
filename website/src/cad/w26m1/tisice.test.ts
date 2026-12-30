/** Vlna 26 (M1, N19-04): sestava nad 1 m – kóta „3 225,25“ se četla jako 3, list sestavy byl „neúplný“ a export odmítnut. */
import { describe, expect, it, vi } from "vitest";
import { presentDims } from "../dim-check";
import { fmtVal, type DrawingResult } from "../drawing";
import { openPoints } from "../drawing-outgate";
import * as overlaps from "../drawing-overlaps";
import { setLang } from "../i18n";

describe("kóty nad 1000 mm", () => {
  it("výkres píše čísla bez oddělovače tisíců ve všech jazycích", () => {
    for (const [l, t] of [["cs", "3225,25"], ["en", "3225.25"], ["de", "3225,25"]] as const) {
      setLang(l);
      expect(fmtVal(3225.25)).toBe(t);
    }
    setLang("cs");
  });
  it("kontrola přečte i starší zápis s mezerou; počet kusů a Ø zůstanou oddělené", () => {
    expect(presentDims([{ s: "3\u00a0225,25" }, { s: "Ø1\u202f200" }, { s: "4× Ø10" }]).map((x) => [x.kind, x.value])).toEqual([["lin", 3225.25], ["dia", 1200], ["dia", 10]]);
  });
});

describe("otevřený bod výkresu jmenuje kótu id listu", () => {
  it("vnitřní id kóty se přepíše na aN", async () => {
    const spy = vi.spyOn(overlaps, "sheetOverlaps").mockReturnValue({ total: 1, byKind: { "text-dim": 1 }, crossings: 0, balloons: 0, hits: [{ kind: "text-dim", at: [0, 0, 1, 1], what: "„20“ × čára kóty fzzw1nb" }] } as never);
    const [p] = await openPoints([{ name: "List 1", out: { annRefs: { fzzw1nb: "a5" }, polys: [], texts: [] } as unknown as DrawingResult }]);
    spy.mockRestore();
    expect(p).toMatch(/čára kóty a5/);
    expect(p).not.toMatch(/fzzw1nb/);
  });
});
