import { describe, expect, it } from "vitest";
import { dimFrame, gdtFrame, gdtWidth, ringText, roughMark } from "./kresba";
import { edgeOf, roughWordsOf, weldOfWords } from "./slova";
const w = (s: string) => s.split(" ").map((x) => ({ s: x }));
describe("vlna 27: slova a kresba značek", () => {
  it("drsnost s úběrem, směrem, způsobem a dokola", () => {
    expect(roughWordsOf(w("Ra 1,6 s úběrem směr ⊥ způsob broušeno dokola"))).toEqual({ ra: "Ra 1,6", mat: "remove", lay: "⊥", proc: "broušeno", around: true });
    expect(roughWordsOf(w("3,2 bez úběru"))).toEqual({ ra: "Ra 3,2", mat: "none" });
    expect(roughWordsOf(w("Rz 25 without removal"))).toEqual({ ra: "Rz 25", mat: "none" });
    expect(roughMark({ ra: "Ra 1,6", mat: "remove" }).lines.length).toBeGreaterThan(roughMark({ ra: "Ra 1,6" }).lines.length);
  });
  it("svar a stav hrany", () => {
    expect(weldOfWords(w("koutový a5 délka 50 počet 3 rozteč 100 kolem montážní metoda 135"))).toMatchObject({ kind: "fillet", size: 5, prefix: "a", length: 50, count: 3, pitch: 100, allAround: true, field: true, process: "135" });
    expect(() => weldOfWords(w("koutový"))).toThrow();
    expect(() => weldOfWords(w("koutový a5 blabla"))).toThrow();
    expect(edgeOf("-0,3")).toBe("−0,3");
    expect(edgeOf("±0,05")).toBe("±0,05");
    expect(() => edgeOf("ostrá")).toThrow();
  });
  it("rámeček tolerance: buňky základen a písmena v kroužku", () => {
    expect(ringText("Ø0,1(M)")).toBe("Ø0,1Ⓜ");
    const g = gdtFrame("Ø0,1Ⓜ", "A|B-C|D");
    expect(g.texts.map((t) => t.s)).toEqual(["Ø0,1", "M", "A", "B-C", "D"]);
    expect(g.w).toBeCloseTo(gdtWidth("Ø0,1Ⓜ", "A|B-C|D"));
  });
  it("rámeček teoretického rozměru obejme text i po otočení", () => {
    const f = dimFrame({ x: 10, y: 10, size: 3.5, anchor: "middle", rotate: -90 }, 8, "basic");
    expect(Math.max(...f.map((p) => p[1])) - Math.min(...f.map((p) => p[1]))).toBeCloseTo(9.8);
  });
});
