import { describe, expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";

const run = async (lines: string) => String(texts(await runReal(`nový díl "Lišta"\n${lines}\nstav`, {})));
describe("ST28-20: drobný úlomek po řezu", () => {
  it("řez, který odštípne roh, varuje s objemem a místem", async () => {
    const r = await run("kvádr 100 40 20\nkvádr 2 60 60 v 97.5 -10 -10 odebrat");
    expect(r).toContain("drobné úlomky: 1");
    expect(r).toContain("400 mm³");
  }, 60_000);
  it("rozpůlený díl, celý řez a založená malá tělesa jsou bez varování", async () => {
    expect(await run("kvádr 100 40 20\nkvádr 2 60 60 v 49 -10 -10 odebrat")).not.toContain("úlomky");
    expect(await run("kvádr 100 40 20\nkvádr 10 60 60 v 96 -10 -10 odebrat")).not.toContain("úlomky");
    expect(await run("kvádr 100 40 20\nkvádr 2 2 2 v 200 0 0 nové")).not.toContain("úlomky");
  }, 60_000);
});
