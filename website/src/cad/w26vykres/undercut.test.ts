/** Vlna 26 (V26-07): zápich DIN 509 / DIN 76 se popíše normou, jen když mu odpovídají všechny rozměry modelu. */
import { describe, expect, it } from "vitest";
import { testKit } from "./testkit";

const turned = (name: string, profile: string, ...more: string[]) => [`nový díl "${name}"`, `skica XZ: čára 0 0 ${profile} 0 0`, "rotovat 360 osa X", ...more, "výkres auto", "výkres hodnocení", "výkres export pdf"];
const E = "0 15 37.5 15 38.62 14.7 40 14.7 r 0.6 40 20 60 20 60 0";
const M12 = "0 6 20 6 22.25 4.7 26.1 4.7 r 1 26.1 10 50 10 50 0";

describe("w26 normalizované zápichy", () => {
  it("DIN 509-E a DIN 76-A mají označení na listu a kontrola kót nežádá jejich rádius a výběh", async () => {
    const run = await testKit();
    for (const [name, profile, more, want] of [["Čep E", E, [], "DIN 509-E0,6×0,3"], ["Čep M12", M12, ["závit M12 délka 20 v 0 0 0 osa X"], "DIN 76-A"]] as const) {
      const x = await run(turned(name, profile, ...more));
      const ann = JSON.stringify(x.doc.drawings![0].annotations);
      expect(ann, name).toContain(want);
      expect(ann, name).not.toMatch(/R0,6|R1"|15°|"kind":"angle"/);
      expect(x.txt, name).toMatch(/strojařskost listu \(měřeno z PDF\): 100\/100/);
      expect(x.txt, name).not.toMatch(/kuželové plochy/);
    }
  }, 200_000);
  it("obyčejná drážka, jiná hloubka a zápich bez závitu normu nedostanou; rozměry zůstanou na listu", async () => {
    const run = await testKit();
    for (const profile of [E.replace(/14\.7/g, "14.5"), M12, "0 15 38 15 38 14 40 14 40 20 60 20 60 0"]) {
      const x = await run(turned("Čep", profile));
      expect(JSON.stringify(x.doc.drawings![0].annotations), profile).not.toMatch(/DIN/);
    }
  }, 200_000);
});
