/** kolo 17a (zbytky): otevřené body stavu výstupu PRACOVNÍ se čtou ve všech jazycích rozhraní (dřív DE ne → STOP se STEP) */
import { afterAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { stateText } from "../drawing-outgate";
import { workingOpenList } from "./working-open";

afterAll(() => setLang("cs"));
describe("workingOpenList", () => {
  for (const lang of ["cs", "en", "de"] as const)
    it(`${lang}: text stavu výstupu z drawing-outgate → seznam bodů; HOTOVO a razítko listu → null`, () => {
      setLang(lang);
      const t = stateText({ state: "pracovní", open: ["bod A (R9c): 2× Ø8 skrz", "bod B: kóta a7"] });
      expect(workingOpenList(`stav: ${t}`)).toEqual(["bod A (R9c): 2× Ø8 skrz", "bod B: kóta a7"]);
      expect(workingOpenList(stateText({ state: "hotovo", open: [] }))).toBeNull();
    });
  it("česká podoba platí i v jiném jazyce běhu", () => {
    setLang("de");
    expect(workingOpenList("PRACOVNÍ – otevřené body (1): 1) bod")).toEqual(["bod"]);
  });
});
