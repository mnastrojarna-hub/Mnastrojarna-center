/** N19-20: upozornění panelu Tisk na nesoulad prostoru modelu s uloženým rozvržením */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { plotSpaceNote, shortRatio } from "./plot-check";

const m = (n: number) => ({ layouts: Array.from({ length: n }, (_, i) => ({ id: `L${i}`, name: "Hlavni", tab: i, paper: { size: "A0", w: 1189, h: 841 }, entities: [] })) }) as never;
const page = [{ w: 420, h: 297, ratio: "1:2.166" }] as never;

describe("plotSpaceNote", () => {
  it("jen prostor modelu dokumentu s rozvržením; měřítko čitelně", () => {
    setLang("cs");
    expect(plotSpaceNote(m(1), "model", page)).toBe("Tiskne se prostor modelu: 420×297 mm, měřítko 1:2,17. Uložené rozvržení „Hlavni“ má A0 a vlastní měřítko – tisk mu neodpovídá.");
    expect(plotSpaceNote(m(0), "model", page)).toBeNull();
    expect(plotSpaceNote(m(1), "layout", page)).toBeNull();
    expect(shortRatio("1:5")).toBe("1:5");
  });
});
