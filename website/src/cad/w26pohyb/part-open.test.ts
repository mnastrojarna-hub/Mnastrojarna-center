/** Vlna 26 Q26-07 (zbytek): otevřené body dílů se přenesou do předání sestavy. */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal, texts } from "../w26drobnosti/real-run";
import { isConfirmOpen } from "../w25k17z/confirm-open";
import type { CadDoc } from "../types";
import { partOpenPoints } from "./part-open";

const part = (name: string, o: Partial<CadDoc> = {}): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: [], ...o }) as CadDoc;
const comp = (id: string, doc: CadDoc) => ({ id, name: doc.name, source: { kind: doc.kind === "assembly" ? "asm" : "part", doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } });
const asm = (name: string, comps: unknown[]): CadDoc => part(name, { kind: "assembly", components: comps as CadDoc["components"] });
const blocked = { v: 1, entries: {}, handover: { at: "2026-01-01T00:00:00Z", state: "blokovano", open: 2, counts: {} } } as unknown as CadDoc["dimSources"];

describe("Q26-07 otevřené body dílů v předání sestavy", () => {
  it("blokovaný díl a materiál „?“ i z podsestavy, díl použitý dvakrát jednou, hotový díl nic nepřidá", async () => {
    setLang("cs");
    const lista = part("Lišta", { dimSources: blocked });
    const cep = part("Čep", { materialName: "?" });
    const pts = await partOpenPoints(asm("Celek", [comp("a", lista), comp("b", lista), comp("c", asm("Pod", [comp("d", cep)])), comp("e", part("Deska"))]));
    expect(pts).toHaveLength(2);
    expect(pts[0]).toMatch(/^díl „Lišta“: poslední předání dílu BLOKOVÁNO \(otevřených bodů 2\)/);
    expect(pts[1]).toMatch(/^K POTVRZENÍ .*„\?“.*\[díl „Čep“\]$/);
    expect(isConfirmOpen(pts[1])).toBe(true);
    expect(await partOpenPoints(asm("Hotová", [comp("e", part("Deska"))]))).toEqual([]);
  });
  it("platí stav dílu v otevřené záložce, ne stará kopie", async () => {
    const old = part("Lišta", { dimSources: blocked });
    expect(await partOpenPoints(asm("Celek", [comp("a", old)]), () => part("Lišta"))).toEqual([]);
  });
  it("předat v sestavě: díl čeká na potvrzení materiálu → předání není HOTOVO a bod jmenuje díl", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal(['zakázka začít model "Celek"', 'nový díl "Lišta"', "kvádr 60 20 10", "materiál ?", 'nová sestava "Celek"', 'vložit "Lišta"', 'zadání "Sestava z jedné lišty 60 × 20 × 10."', "předat"].join("\n"), {}, ws);
    const t = texts(r).join("\n");
    expect(t).toMatch(/otevřené body \(2\):.*K POTVRZENÍ.*\[díl „Lišta“\]/);
    expect(t).not.toMatch(/stav HOTOVO/);
    // vlna 27 (MG27-03): zakázka začatá až po vložení dílů sestavu nedokládá (dřív se porovnal jen počet prvků 0 × 0 → NATIVNÍ)
    const late = texts(await runReal(['nový díl "Lišta"', "kvádr 60 20 10", 'nová sestava "Celek"', 'vložit "Lišta"', 'zakázka začít model "Celek"', "zakázka ověřit"].join("\n"), {}, new MemoryWorkspace())).join("\n");
    expect(late).toMatch(/deník neobsahuje vložení dílů/);
  }, 120_000);
  it("výkres a kusovník sestavy nejsou HOTOVO, dokud čeká díl (vlna 27)", async () => {
    const lines = (mat: string) => ['nový díl "Lišta"', "kvádr 60 20 10", mat, 'výkres razítko číslo="L-1"', "výkres A4 pohledy přední,horní", "výkres dokótovat", 'nová sestava "Celek"', 'vložit "Lišta" ukotvit', "výkres A4 pohledy přední,horní kusovník ano pozice ano", "výkres export pdf", "výkres export csv", "výkres ověřit výstup pdf"].join("\n");
    const states = (r: Awaited<ReturnType<typeof runReal>>) => r.entries.filter((x) => /^drawing\.output-(ready|confirm|working)$/.test(x.code ?? "")).map((x) => x.code);
    const open = await runReal(lines("materiál ?"), {}, new MemoryWorkspace());
    expect(new Set(states(open)), texts(open).join("\n")).toEqual(new Set(["drawing.output-confirm"]));
    expect(texts(open).join("\n")).toMatch(/K POTVRZENÍ.*\[díl „Lišta“\]/);
    const done = await runReal(lines("materiál S235"), {}, new MemoryWorkspace());
    expect(new Set(states(done)), texts(done).join("\n")).toEqual(new Set(["drawing.output-ready"]));
  }, 240_000);
});
