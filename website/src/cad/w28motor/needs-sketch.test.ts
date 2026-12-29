import { describe, expect, it } from "vitest";
import "../ext";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { extNeedsSketch } from "../defaults";
import { allExt } from "../ext/registry";


/** hlášení z webu 29. 12.: Plech bez skici založil prvek jen s chybou „vyberte skicu“ */
describe("nástroj, který potřebuje skicu", () => {
  const empty = emptyDoc() as CadDoc;
  const drawn: CadDoc = { ...empty, features: [{ id: "s", name: "Skica 1", type: "sketch", plane: "XY", entities: [] } as unknown as Feature] };
  it("bez skici se nezaloží, se skicou ano; šroubovice s kruhem a rozvin z tabulky skicu nepotřebují", () => {
    const need = allExt().filter((d) => extNeedsSketch(empty, d.ext)).map((d) => d.ext);
    expect(need).toContain("sheet.base");
    expect(need.length).toBeGreaterThan(10);
    expect(need.some((e) => /helixSweep|unroll/i.test(e))).toBe(false);
    expect(allExt().some((d) => extNeedsSketch(drawn, d.ext))).toBe(false);
  });
});
