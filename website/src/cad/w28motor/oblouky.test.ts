/** KT28-10: střed oříznutého oblouku, který určuje sám tvar dílu, se nekótuje (R16) – jinak agentovi neprojde export. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal } from "../w26drobnosti/real-run";

const state = async (model: string) => {
  const r = await runReal(`nový díl "D"\n${model}\nvýkres auto\nvýkres dokótovat\nvýkres stav`, {}, new MemoryWorkspace());
  return typeof r === "string" ? r : ((r as { text?: string }).text ?? JSON.stringify(r));
};

describe("střed oblouku daný tvarem", () => {
  it("kulový roh proříznutý kapsou", async () => {
    const t = await state("kvádr 100 80 60\nzaoblit R20 hrany všechny\nkvádr 90 70 60 v 5 5 5 odebrat");
    expect(t).not.toMatch(/arc-center/);
  }, 200_000);

  it("kuličky ložiska mezi kroužky: polohu nese první", async () => {
    const t = await state("trubka 30.74 25 15\ntrubka 52 46.26 15 nové těleso\nkoule 7.75 v 19.25 0 7.5 nové těleso\npole kruhové 9 osa Z");
    expect(t).toMatch(/Kontrola kót: velikosti (\d+)\/\1/);
    expect(t).not.toMatch(/arc-center/);
  }, 200_000);
});
