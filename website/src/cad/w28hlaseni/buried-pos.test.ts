/** LT28-19: pozice dílu schovaného v podsestavě by ukazovala na cizí součást – `výkres auto` dá pozice po podsestavách. */
import { describe, expect, it } from "vitest";
import type { DrawingDoc } from "../types";
import { runReal, texts } from "../w26drobnosti/real-run";
import { MemoryWorkspace } from "../engine/memory-workspace";

/** dvě uzavřené skříňky s čepem uvnitř, obě mimo střední rovinu, na společné desce */
const text = `nový díl "Skříňka"
kvádr 40 40 40 v -20 -20 0
kvádr 30 30 30 v -15 -15 5 odebrat
nový díl "Vložka"
válec 10 20 v 0 0 10
nová sestava "Uzel"
vložit "Skříňka" v 0 0 0 ukotvit
vložit "Vložka" v 0 0 0
nový díl "Deska"
kvádr 200 200 10 v -100 -100 -10
nová sestava "Celek"
vložit "Deska" v 0 0 0 ukotvit
vložit "Uzel" v 50 60 0
vložit "Uzel" v -50 -60 0
`;

describe("schovaný díl podsestavy", () => {
  it("výkres auto přejde na pozice po podsestavách; ruční úroveň po dílech zůstane a upozorní", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal(`${text}výkres auto`, {}, ws);
    const sheet = (ws.present() as unknown as { drawings: DrawingDoc[] }).drawings[0];
    expect((sheet.options as { bomLevel?: string }).bomLevel).toBe("subs");
    expect(texts(r).some((t) => /řádků 2, kusů 3/.test(t)), texts(r).join("\n")).toBe(true);
    const own = await runReal(`${text}výkres A3 pohledy přední horní\nvýkres kusovník díly\nvýkres auto`);
    expect(texts(own).some((t) => /díl je ve všech pohledech schovaný/.test(t)), texts(own).join("\n")).toBe(true);
  }, 300_000);
});
