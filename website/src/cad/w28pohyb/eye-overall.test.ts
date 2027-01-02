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

it("sestava s bočními závity základu: výkres auto přidá pohled z boku a popis závitu; ručně stačí kóta průměru", async () => {
  const run = await testKit();
  const asm = ['nový díl "Válec"', "válec 60 200", "válec 40 200 v 0 0 20 odebrat", "díra závit M12x1.5 hloubka 10 v 30 0 50 směr -1 0 0", "díra závit M12x1.5 hloubka 10 v 30 0 160 směr -1 0 0", "výkres auto", 'nový díl "Víko"', "válec 60 10", "válec 40 15 v 0 0 -15 přidat", "výkres auto", 'nová sestava "Válec s víkem"', 'vložit "Válec" ukotvit', 'vložit "Víko" v 0 0 200'];
  const a = await run([...asm, "výkres auto", "výkres stav"]);
  expect(a.txt).toMatch(/2× M12×1,5/);
  expect(a.txt).toContain("připojovací rozměry 2/2");
  const b = await run([...asm, "výkres A3 pohledy přední,horní,pravý", "výkres kóta průměr pohled pravý střed 0 50 r 5,25", "výkres kóta svisle pohled pravý 0 50 0 160", "výkres stav"]);
  expect(b.errors.map((e) => e.text)).toEqual([]);
  expect(b.txt).toContain("připojovací rozměry 2/2");
}, 120000);
