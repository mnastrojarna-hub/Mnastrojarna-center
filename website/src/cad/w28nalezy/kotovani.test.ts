/** MT28-15: `výkres auto` dokótuje stupačku i kyvku celé, pohled nebo řez ve směru osy si přidá sám. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal } from "../w26drobnosti/real-run";

const parts = path.join(__dirname, "../../../testdata/motorka/dily");
const sheet = async (text: string) => (await runReal(`${text}\nvýkres auto\nvýkres dokótovat\nvýkres kontrola kót\nvýkres stav\n`, {}, new MemoryWorkspace())).entries.map((e) => `${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");

describe("MT28-15: úplné kóty", () => {
  it("stupačka: poloha zubů se kótuje od kraje dílu, ne od myšleného bodu oblouku R10", async () => {
    const t = await sheet(fs.readFileSync(path.join(parts, "X01-stupacka.txt"), "utf8"));
    expect(t).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(t).not.toMatch(/drawing\.dims-incomplete|nesplnila/);
  }, 300_000);

  it("díra a dutina před řezem místo pohledu: list dostane celý pohled nebo další řez", async () => {
    // skříňka: velká dutina vpravo (ukazuje ji řez), vlevo před řezem slepá dutina s R a díra ve směru osy X
    const t = await sheet(`nový díl "Rameno"
kvádr 300 60 80
skica YZ odsazení 20: čára 15 15 r 4 45 15 r 4 45 65 r 4 15 65 r 4 uzavřít
vysunout 60 odebrat
skica YZ odsazení 180: čára 12 12 r 9 48 12 r 9 48 68 r 9 12 68 r 9 uzavřít
vysunout 90 odebrat
válec 8.5 12 v 0 7 7 osa X odebrat`);
    expect(t).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(t).not.toMatch(/drawing\.dims-incomplete|drawing\.arc-center/);
  }, 300_000);
});
