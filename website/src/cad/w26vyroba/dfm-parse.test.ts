import { describe, expect, it } from "vitest";
import { parseDfmLine } from "./dfm-parse";
import { CHECKS_OF, DFM_CHECKS, DFM_LIMITS, DFM_TECHS, LIMIT_KEYS, limitsOf, limitsOfTech } from "./dfm-types";

describe("vyrobitelnost – zápis (AU26-11)", () => {
  it("technologie ve třech jazycích, díl, mez s čárkou i tečkou", () => {
    expect(parseDfmLine("vyrobitelnost")).toEqual({ op: "check", tech: "auto", limits: {} });
    expect(parseDfmLine('vyrobitelnost díl "Deska A" drát wireRadius=0,2')).toEqual({ op: "check", tech: "wire", part: "Deska A", limits: { wireRadius: 0.2 } });
    expect(parseDfmLine("manufacturability sheet bendHole=2.5")!.tech).toBe("sheet");
    expect(parseDfmLine("fertigbarkeit zerspanung")!.tech).toBe("machining");
    expect(parseDfmLine("vyrobitelnost 3D tisk")!.tech).toBe("print");
    expect(parseDfmLine("vyrobitelnost meze plech")).toMatchObject({ op: "limits", tech: "sheet" });
    expect(parseDfmLine("kontrola přesně")).toBeNull();
  });
  it("neznámé slovo, neznámá mez a hodnota mimo rozsah = chyba", () => {
    expect(() => parseDfmLine("vyrobitelnost kovárna")).toThrow(/nerozumím „kovárna“/);
    expect(() => parseDfmLine("vyrobitelnost foo=1")).toThrow(/meze: holeDepth/);
    expect(() => parseDfmLine("vyrobitelnost holeDepth=0")).toThrow(/1 až 100/);
  });
  it("uložené meze: cizí a neplatné hodnoty se nepoužijí", () => {
    expect(limitsOf({ holeDepth: 8, wallMin: "x", foo: 3, holeMin: -1 })).toMatchObject({ holeDepth: 8, wallMin: DFM_LIMITS.wallMin.def, holeMin: DFM_LIMITS.holeMin.def });
  });
  it("každá kontrola patří k technologii a každá mez se někde uplatní", () => {
    expect(new Set(DFM_TECHS.flatMap((t) => CHECKS_OF[t]))).toEqual(new Set(DFM_CHECKS));
    expect(new Set(DFM_TECHS.flatMap(limitsOfTech))).toEqual(new Set(LIMIT_KEYS));
  });
});
