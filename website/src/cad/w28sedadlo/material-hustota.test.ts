// LT28-29: materiál, který knihovna nezná, i s hustotou na jednom řádku – dřív padlo „hustota 0,06“ do označení v razítku
// a díl zůstal bez hmotnosti; u dvou řádků zůstalo ⚠ o neznámé hustotě, i když ji další řádek doplnil.
import { expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";

it.each([
  ['materiál "PUR pěna" hustota 0,06', "m=0.00006kg"],
  ["material PUR pěna density 60 kg/m3", "m=0.00006kg"],
  ["materiál EN AW-7075-T6 hustota 2,75", "díl „A“: vlastní hustota 2,75 g/cm³"],
])("%s", async (line, want) => {
  const r = await runReal(`nový díl "A"\n${line}\nkvádr 10 10 10\nstav`);
  expect(texts(r).join("\n")).toContain(want);
  expect(texts(r).join("\n")).not.toMatch(/materiál „[^“]*(hustota|density)/);
  expect(texts(r).filter((t) => / (warn|error) material/.test(t))).toEqual([]);
}, 60_000);
