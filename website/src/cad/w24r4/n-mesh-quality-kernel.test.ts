/**
 * Vlna 24 r4, stopa n – SETV-010 (duplicita QA3-U53): Nastavení → Vzhled „Kvalita sítě“ mění síť zobrazení ve skutečném
 * jádře. Scénář 4. 12.: válec Ø20×40 – Hrubá a Jemná dávaly v softwarovém náhledu stejných 252 trojúhelníků. Tady stejný
 * válec ve skutečném jádře v pořadí, v jakém ho kontrolor přepínal (Hrubá → Jemná → Normální → znovu Hrubá), každá stavba
 * jako nový dokument (nová záložka).
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "../kernel-client";
import { emptyDoc, type CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("SETV-010: kvalita sítě ve skutečném jádře", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const cyl = (name: string): CadDoc => ({ ...emptyDoc(name), features: [{ id: "c1", name: "Válec 1", type: "cylinder", radius: 10, height: 40, position: [0, 0, 0], axis: "Z", mode: "add" } as CadDoc["features"][number]] });
  const tris = async (q: "draft" | "normal" | "fine", name: string) => {
    const r = await kernel.build(cyl(name), q);
    expect(r.mesh).toBeTruthy();
    return r.mesh!.triangles.length / 3;
  };

  it("Hrubá < Normální < Jemná i při přepínání tam a zpět (každá stavba nový dokument)", async () => {
    const draft = await tris("draft", "Hrubá");
    const fine = await tris("fine", "Jemná");
    const normal = await tris("normal", "Normální");
    const draft2 = await tris("draft", "Hrubá 2");
    const fine2 = await tris("fine", "Jemná 2");
    expect(draft).toBeLessThan(normal);
    expect(normal).toBeLessThan(fine);
    // návrat zpět nesmí zůstat na jemnější síti z předchozí stavby (triangulace uložená na tvaru z mezipaměti kroků)
    expect(draft2).toBe(draft);
    expect(fine2).toBe(fine);
    console.log(`SETV-010 válec Ø20×40: Hrubá ${draft} · Normální ${normal} · Jemná ${fine} trojúhelníků`);
  }, 120000);
});
