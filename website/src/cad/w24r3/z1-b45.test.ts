/**
 * Vlna 24, kolo 3, stopa z1 – QA3-B45 / SETG-005, SETG-006, SETG-010: jeden společný převod délky a úhlu pro celé rozhraní
 * (display-units.ts) – zobrazení a zadání v jednotce z Nastavení, uložení v mm; desetinná místa délky a úhlu.
 */
import { afterEach, describe, expect, it } from "vitest";
import { angText, displayUnits, lenFromDisplay, lenScale, lenText, lenToDisplay, lenUnit, setDisplayUnits, subscribeDisplayUnits } from "../display-units";
import { fmtResultText } from "../settings";
import { setLang } from "../i18n";

afterEach(() => setDisplayUnits({ units: "mm", decimals: 2, angleDecimals: 1 }));

describe("QA3-B45: společný převod jednotek", () => {
  it("palce: zobrazení i zadání v in, uložení v mm (25,4 mm = 1 in); mm beze změny", () => {
    setDisplayUnits({ units: "inch", decimals: 3, angleDecimals: 2 });
    expect(lenScale()).toBe(25.4);
    expect(lenUnit()).toBe("in");
    expect(lenToDisplay(50.8)).toBe(2);
    expect(lenFromDisplay(1.5)).toBeCloseTo(38.1, 10);
    expect(lenText(10)).toBe("0.394 in");
    expect(angText(360 / 7)).toBe("51.43°");
    setDisplayUnits({ units: "mm", decimals: 1, angleDecimals: 0 });
    expect(lenText(12.345)).toBe("12.3 mm");
    expect(lenText(12.345, { unit: false })).toBe("12.3");
    expect(angText(360 / 7)).toBe("51°");
    expect(lenFromDisplay(7)).toBe(7);
  });
  it("změna nastavení upozorní odběratele (pole vlastností a skicář se překreslí); stejné nastavení ne", () => {
    let n = 0;
    const off = subscribeDisplayUnits(() => n++);
    setDisplayUnits({ units: "inch", decimals: 2, angleDecimals: 1 });
    setDisplayUnits({ units: "inch", decimals: 2, angleDecimals: 1 });
    setDisplayUnits({ units: "inch", decimals: 3, angleDecimals: 1 });
    off();
    setDisplayUnits({ units: "mm", decimals: 3, angleDecimals: 1 });
    expect(n).toBe(2);
    expect(displayUnits()).toEqual({ units: "mm", decimals: 3, angleDecimals: 1 });
  });
  it("SETG-010: štítek měření úhlu se řídí desetinnými místy úhlu (51,429° → 51,4° / 51,43°), délka v palcích", () => {
    setLang("cs");
    expect(fmtResultText("51,429°", { units: "mm", decimals: 2, angleDecimals: 1 })).toBe("51,4°");
    expect(fmtResultText("51,429°", { units: "mm", decimals: 2, angleDecimals: 2 })).toBe("51,43°");
    expect(fmtResultText("25,4 mm", { units: "inch", decimals: 2, angleDecimals: 1 })).toBe("1 in");
  });
});
