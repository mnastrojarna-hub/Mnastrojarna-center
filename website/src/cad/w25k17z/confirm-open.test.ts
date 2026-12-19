/** kolo 17a (zbytky): otevřený bod „K POTVRZENÍ (A21)“ nedělá z předání BLOKOVÁNO v žádném jazyce (dřív EN „TO CONFIRM“ ano) */
import { afterAll, describe, expect, it } from "vitest";
import { setLang, tr } from "../i18n";
import { handoverState } from "../dim-source";
import { isConfirmOpen } from "./confirm-open";

afterAll(() => setLang("cs"));
const A_ADD = "K POTVRZENÍ (A21): doplněno agentem (není v zadání): {0} – zeptej se uživatele (R23), nebo ho zapiš do zadání, když ho uživatel zadal";
const A_REW = "K POTVRZENÍ (A21): zadání č. {0} přepsalo dřívější zadání ({1}) – změnu zadání potvrdí zákazník; agent ji sám potvrdit nesmí";
const base = { rows: [], ref: { need: false, ok: true, why: "" }, errors: 0, solid: "valid" as const, detached: [] as string[] };

describe("isConfirmOpen / handoverState", () => {
  for (const lang of ["cs", "en", "de"] as const)
    it(`${lang}: A21 doplněno agentem / přepsané zadání = K POTVRZENÍ, jiný bod = BLOKOVÁNO`, () => {
      setLang(lang);
      const add = tr(A_ADD, "díra Ø5 v 10; 10");
      const rew = tr(A_REW, 2, 1);
      expect(isConfirmOpen(add), add).toBe(true);
      expect(isConfirmOpen(rew), rew).toBe(true);
      expect(isConfirmOpen(tr("soubor výkresu přečtený zpět neodpovídá listu (R19)"))).toBe(false);
      expect(handoverState({ ...base, open: [add, rew], added: 1 }).state).toBe("k-potvrzeni");
      expect(handoverState({ ...base, open: [add, tr("soubor výkresu přečtený zpět neodpovídá listu (R19)")], added: 1 }).state).toBe("blokovano");
    });
  it("česká podoba z dřívějšího běhu platí i v EN", () => {
    setLang("en");
    expect(isConfirmOpen("K POTVRZENÍ (A21): doplněno agentem (není v zadání): x")).toBe(true);
  });
});
