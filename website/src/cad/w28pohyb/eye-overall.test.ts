import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { testKit } from "../w26vykres/testkit";

it("vzpěra s okem Ø100 širším než tělo 80: okótované R50 určí celkovou šířku, kóty jsou úplné", async () => {
  const run = await testKit();
  const x = await run(readFileSync("testdata/letadlo/podvozek/vzpera-dolni.txt", "utf8").split("\n").filter((l) => l && !l.startsWith("export")));
  expect(x.txt).toContain("R50");
  expect(x.errors.map((e) => e.code)).toEqual([]);
  expect(x.txt).toContain("velikosti 10/10");
}, 120000);

it("díra v okách uvnitř rámu: po zapnutí pohledu z boku výkres poradí řez, ne pohled z druhé strany dokola", async () => {
  const run = await testKit();
  const part = readFileSync("testdata/letadlo/podvozek-pridovy/ram-sachty.txt", "utf8").split("\n").filter((l) => l && !/^(výkres|export|stav)/.test(l));
  const a = await run([...part, "výkres auto", "výkres pohledy horní,přední,pravý", "výkres dokótovat", "výkres stav"]);
  expect(a.txt).toContain("zakrývá jiná část dílu – přidejte řez vedený přes díru (výkres řez YZ");
  expect(a.txt).not.toMatch(/Ø12,1[^\n]*zapněte pohled/);
  const b = await run([...part, "výkres pohledy horní,přední", "výkres řez YZ odsazení -250", "výkres dokótovat", "výkres stav"]);
  expect(b.txt).toMatch(/řez: [^\n]*Ø12,1/);
}, 120000);
