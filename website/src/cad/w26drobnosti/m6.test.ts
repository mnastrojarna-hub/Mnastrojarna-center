/** Q26-14c: pole m6 (kolíky ISO 2338 / ISO 8734, uložení H7/m6) není „nepřednostní“ – bez ⚠ drawing.fit-nonstandard. */
import { describe, expect, it } from "vitest";
import { nearestPreferredFit, PREFERRED_SHAFT } from "../drawing-tolrules";
import { runReal, texts } from "./real-run";

describe("Q26-14c lícování m6 kolíku", () => {
  it("číselné úchylky m6 (Ø6 +0,012/+0,004) → nejbližší pole hřídele je m6, ne k6 / n6", () => {
    expect(PREFERRED_SHAFT).toContain("m6");
    expect(nearestPreferredFit(6, { upper: 0.012, lower: 0.004 }, "shaft")?.code).toBe("m6");
    // souměrná ± dál vede na soustavu jednotné díry / hřídele
    expect(nearestPreferredFit(40, { upper: 0.01, lower: -0.01 }, "shaft")?.code).toBe("h6");
  });
  it("kolík Ø6 m6: kontrola úplnosti v přísném režimu bez drawing.fit-nonstandard", async () => {
    const r = await runReal('nový díl "Kolik"\nválec 6 20\nvýkres A4 pohledy přední,horní\nvýkres dokótovat\nvýkres tolerance Ø6 m6\nvýkres kontrola úplnosti');
    const fit = r.entries.filter((e) => e.code === "drawing.fit-nonstandard");
    expect(fit.map((e) => e.text), texts(r).join("\n")).toEqual([]);
    expect(texts(r).join("\n")).toMatch(/m6/);
  }, 120_000);
});
