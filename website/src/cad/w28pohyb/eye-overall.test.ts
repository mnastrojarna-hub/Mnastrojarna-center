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
