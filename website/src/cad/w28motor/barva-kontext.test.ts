/** Barva změněná při úpravě dílu v sestavě se projeví na jeho kusech; barva zvolená na kusu zůstává. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal } from "../w26drobnosti/real-run";

describe("barva dílu upravená v kontextu sestavy", () => {
  it("kusy s převzatou barvou ji převezmou, vlastní barva kusu zůstane", async () => {
    const ws = new MemoryWorkspace();
    await runReal(`nový díl "A"
kvádr 10 10 10
barva #ff6600
nová sestava "S"
vložit "A" jako "A1" ukotvit
vložit "A" v 30 0 0 jako "A2"
sestava komponenta "A2" barva #00ff00
sestava upravit "A1"
barva #E03930
sestava hotovo`, {}, ws);
    const s = ws.listDocs().find((d) => d.doc.name === "S")!.doc;
    expect(s.components!.map((c) => c.color?.toLowerCase())).toEqual(["#e03930", "#00ff00"]);
  });
});
