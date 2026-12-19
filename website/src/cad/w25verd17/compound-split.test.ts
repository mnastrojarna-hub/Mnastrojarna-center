/**
 * Vlna 25 kolo 17 (stopa verd, AG17-10): složená věta doplňku „změna rozměru a přidání díry“ – kanonický přepis rozměrové
 * části, přidání díry zůstane doslova. Čisté funkce bez jádra; syntetická deska.
 */
import { describe, expect, it } from "vitest";
import { compoundParts } from "./compound-split";
import { briefN } from "../w25a21n/brief-n";
import { briefFacts } from "../w25a21/brief-facts";

const B = "Deska 100 × 60 × 10, díra Ø12 skrz v 50; 30. Výkres A4.";
const dims = (t: string[]) => briefFacts(t).tuples.map((x) => x.vals.map((v) => v.v).join("×"));
const holes = (t: string[]) => briefFacts(t).holes.map((h) => `Ø${h.d}@${h.pos.map((p) => p.join(";")).join(",")}`).sort();

describe("kolo 17 (verd): složená věta změna + přidání", () => {
  it("rozdělí jen na hranici změna / přidání", () => {
    expect(compoundParts("Pokyn zákazníka: desku zkrátit na 90 a přidat druhou díru Ø6 skrz v 80; 30, ostatní beze změny.")).toEqual(["Pokyn zákazníka: desku zkrátit na 90", "přidat druhou díru Ø6 skrz v 80; 30, ostatní beze změny."]);
    expect(compoundParts("Délku na 120, šířku na 70 a díru na Ø14.")).toBeNull(); // bez přidání – výčet čte parser sám
    expect(compoundParts("Přidat díru Ø6 skrz v 80; 30.")).toBeNull();
  });
  const CASES: [string, string, string[]][] = [
    ["Pokyn zákazníka: desku zkrátit na 90 a přidat druhou díru Ø6 skrz v 80; 30, ostatní beze změny.", "90×60×10", ["Ø12@50;30", "Ø6@80;30"]],
    ["Přidat díru Ø6 skrz v 80; 30 a desku zkrátit na 90.", "90×60×10", ["Ø12@50;30", "Ø6@80;30"]],
    ["Please shorten the plate to 90 mm and add a through hole Ø6 at 80; 30.", "90×60×10", ["Ø12@50;30", "Ø6@80;30"]],
    ["Die Platte auf 90 kürzen und eine Bohrung Ø6 durchgehend bei 80; 30 hinzufügen.", "90×60×10", ["Ø12@50;30", "Ø6@80;30"]],
  ];
  for (const [s, d, h] of CASES)
    it(`údaje zadání: ${s}`, () => {
      expect(dims([B, s]), briefN(s, [B], true)).toEqual([d]);
      expect(holes([B, s])).toEqual(h);
    });
});
