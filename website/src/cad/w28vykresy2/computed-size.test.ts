import { describe, expect, it } from "vitest";
import { dimLabel } from "../drawing";
import { dimDigits, dimRounding } from "./computed-size";

describe("MO28-66: dopočtená hodnota kóty nejvýš na setiny", () => {
  it("zadaná hodnota zůstane na tisíciny, průsečík kuželů na setiny", () => {
    expect(dimLabel({ kind: "diameter" }, 1514.63790481)).toBe("Ø1514,64");
    expect(dimLabel({ kind: "horizontal" }, 316.0793)).toBe("316,08");
    expect(dimLabel({ kind: "diameter" }, 74.175)).toBe("Ø74,175");
    expect(dimLabel({ kind: "horizontal" }, 1267.325 + 4e-6)).toBe("1267,325"); // chyba výpočtu není dopočtený rozměr
  });
  it("tolerovaná a drobná kóta se nezaokrouhlí víc než dosud; zápis je vždy do poloviny setiny od modelu", () => {
    expect(dimDigits(1514.63790481, true)).toBe(3);
    expect(dimDigits(3.54647)).toBe(3);
    expect(dimLabel({ kind: "horizontal" }, 38.48524)).toBe("38,485"); // volná délka pružiny
    expect(dimDigits(50.12345)).toBe(2);
    for (const v of [10.0049, 316.0793, 1514.63790481, 74.175]) expect(Math.abs(parseFloat(dimLabel({ kind: "horizontal" }, v).replace(",", ".")) - v)).toBeLessThanOrEqual(dimRounding(v) + 1e-9);
  });
});
