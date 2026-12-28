/** KT28-10: výkresy, které dřív neprošly – nápis, trubka v šikmé poloze, šikmá stěna v dutině, oblouk se středem mimo díl, díra ve stěně trubky. */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal } from "../w26drobnosti/real-run";

const run = async (model: string) => {
  const r = await runReal(`nový díl "D"\n${model}\nvýkres auto\nvýkres dokótovat\nvýkres stav`, {}, new MemoryWorkspace());
  const text = typeof r === "string" ? r : ((r as { text?: string }).text ?? JSON.stringify(r));
  const m = /Kontrola kót: velikosti (\d+)\/(\d+) · polohy (\d+)\/(\d+)/.exec(text);
  expect(m, text.slice(-3000)).toBeTruthy();
  expect([m![1], m![3]], text.slice(-3000)).toEqual([m![2], m![4]]);
  expect(text).not.toMatch(/v kruhu není žádná geometrie|vynecháno: Ø/);
  return text;
};

describe("KT28-10: výkresy dílů motorky", () => {
  it("nápis určuje jeden popis, ne kóty tahů písmen", async () => {
    const t = await run('kvádr 120 40 5\ntext "MNCAD 01" výška 12 hloubka 1 v 60 20 odebrat');
    expect(t).toContain("text „MNCAD 01“");
    expect(t).toContain("výška 12 · hloubka 1");
    expect(/Kóty a popisy \((\d+)/.exec(t)![1]).toMatch(/^\d$/);
  }, 100_000);

  it("šikmá trubka má Ø s odkazem na površku a úhel bez rovnoběžné hrany", async () => {
    const t = await run("válec 28 300 v 0 0 0 směr 3 0 2\nválec 24 300 v 0 0 0 směr 3 0 2 odebrat");
    expect(t).toMatch(/Ø28/);
    expect(t).toMatch(/Ø24/);
    expect(t).toMatch(/33,69°|56,31°/);
  }, 100_000);

  it("šikmou stěnu uvnitř dutiny ukáže řez, který si výkres auto přidá sám", async () => {
    const t = await run("skica XZ odsazení -60: čára 0 0 80 0 80 60 30 60 0 30 uzavřít\nvysunout 120\nskica XZ odsazení -50: čára 6 6 74 6 74 54 34 54 6 28 uzavřít\nvysunout 100 odebrat");
    expect(t).toMatch(/řez/i);
  }, 100_000);

  it("krátká díra ve stěně trubky je Ø, ne neúplný oblouk", async () => {
    const t = await run("válec 28 200 osa X\nválec 24 200 osa X odebrat\nválec 10.2 60 v 100 -30 0 osa Y odebrat");
    expect(t).toMatch(/Ø10,2/);
  }, 100_000);

  it("oblouk odebraného válce se středem vedle dílu: polohu určuje R a konce oblouku", async () => {
    await run("skica XY odsazení -10: čára 38 -16 94 -8 183 -45 187 -32 115 3 188 27 186 41 92 14 38 16 uzavřít\nvysunout 20\nválec 84 30 v 0 0 -15 odebrat");
  }, 100_000);

  it("válec se zapisuje i jako na výkrese: ⌀27 h465, Ø27", () => {
    const ops = (s: string) => JSON.stringify(parseAgentText(s)).replace(/"id":"[^"]*"/g, "");
    expect(ops("válec ⌀27 h465 v 1 2 3")).toBe(ops("válec 27 465 v 1 2 3"));
    expect(ops("trubka Ø40 Ø32 h100")).toBe(ops("trubka 40 32 100"));
  });

  it("píst se zápichy v okně pro čep: řez vede i vrtáním a nic nechybí", async () => {
    const t = await run("válec 80 40\nválec 66 32 v 0 0 -1 odebrat\nválec 18 100 v 0 -50 16 osa Y odebrat\nválec 19.5 1.2 v 0 -37 16 osa Y odebrat\nválec 19.5 1.2 v 0 35.8 16 osa Y odebrat");
    expect(t).toMatch(/Ø19,5/);
    expect(t).toMatch(/A–A|řez/);
  }, 200_000);

  it("ruční kóta jde s dílem, když výkres auto pohled otočí", async () => {
    const r = await runReal('nový díl "D"\nválec 40 120\nválec 20 50 v 0 0 70 odebrat\nvýkres kóta svisle pohled přední 20 -120 20 0 odsazení=30\nvýkres auto\nvýkres dokótovat\nvýkres stav', {}, new MemoryWorkspace());
    const text = typeof r === "string" ? r : ((r as { text?: string }).text ?? JSON.stringify(r));
    expect(text).toMatch(/120/);
    expect(text).not.toMatch(/dim-detached|osiřelé/);
  }, 200_000);
});
