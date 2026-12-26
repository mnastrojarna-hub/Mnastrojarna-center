/** Vlna 26 (M1, N19-04): sestava nad 1 m – kóta „3 225,25“ se četla jako 3, list sestavy byl „neúplný“ a export odmítnut. */
import { describe, expect, it } from "vitest";
import { presentDims } from "../dim-check";
import { fmtVal } from "../drawing";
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
