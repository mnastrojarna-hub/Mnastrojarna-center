import { describe, expect, it } from "vitest";
import { realKernel, runReal } from "@/cad/w26drobnosti/real-run";

/** MO28-31: věnec děr, který v jediném pohledu ve směru osy zakrývá druhá příruba */
const PART = `nový díl "Skříň"
materiál S235
skica XZ: čára 0 100 200 100 200 150 185 150 185 115 15 115 15 150 0 150 uzavřít
rotovat osa X
válec 9 40 v -10 0 135 osa X odebrat
pole kruhové 24 osa X
`;

describe("věnec děr zakrytý druhou přírubou", () => {
  it("pohled jen zprava: roztečná kružnice a jeden popis se stranou, žádné souřadnice jednotlivých děr", async () => {
    await realKernel();
    const r = await runReal(`${PART}výkres A2 měřítko 1:2 pohledy přední,pravý řez XZ\nvýkres stav\n`);
    const out = JSON.stringify(r);
    expect(out).toContain("24× Ø9 skrz rovnoměrně");
    expect(out).toContain("z levé strany");
    expect(out).toContain("Ø270");
    expect(out).not.toMatch(/24× Ø9 skrz: chybí pohled/);
  }, 120_000);
  it("automatický výkres: rozestoupené pohledy, bez překryvů a bez chybějících kót", async () => {
    await realKernel();
    const r = await runReal(`${PART}výkres auto\nvýkres stav\n`);
    const out = JSON.stringify(r);
    expect(out).toContain("24× Ø9");
    expect(out).not.toContain("dims-incomplete");
    expect(out).not.toContain("drawing.overlap");
  }, 180_000);
});
