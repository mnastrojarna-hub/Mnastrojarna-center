import { expect, it } from "vitest";
import { assemblyFindings } from "./assembly-brief";

const brief = ["Deska 80 × 60 × 12 s dírou Ø10, čep Ø10 délky 30"];
const lines = (t: number) => ['zadání "Deska 80 × 60 × 12"', 'nový díl "Deska"', `kvádr 80 60 ${t}`, "díra 10 skrz v 40 30", 'nový díl "Čep 12"', "válec 10 30", "výkres tolerance Ø12 H7"];
it("rozměr zadání, který žádný díl sestavy nemá, jde k potvrzení", () => {
  expect(assemblyFindings(brief, lines(12))).toEqual([]);
  expect(assemblyFindings(brief, lines(14))[0]).toMatchObject({ kind: "added", text: expect.stringContaining("12") });
  expect(assemblyFindings(brief, ['otevřít "deska.step"', "kolize"])).toEqual([]);
  expect(assemblyFindings([], lines(14))).toEqual([]);
});
