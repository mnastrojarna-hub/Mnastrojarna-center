import { describe, expect, it } from "vitest";
import { asmComponent, embedded, emptyAssembly, partComponent } from "../assembly";
import { emptyDoc, type CadDoc } from "../types";

const withJob = (d: CadDoc, id = "Z20260101-abcd", title = "ZADANI") => ({ ...d, job: { v: 1, id, title, journal: [] } }) as unknown as CadDoc;

describe("vložená komponenta nenese cizí kopii zakázky, vlastní deník podsestavy zůstává (MG27-03)", () => {
  it("díly a podsestava s PŘEVZATOU zakázkou hostitele kopii nenesou; vlastní dokument ji má dál", () => {
    const bolt = withJob({ ...emptyDoc("Šroub"), kind: "part" });
    // podsestava i hostitel sdílejí tutéž zakázku relace (id = hostJob) → převzatá, zahodí se
    const sub = withJob({ ...emptyAssembly("Podsestava"), components: [{ ...partComponent(bolt), source: { kind: "part", doc: bolt } }] });
    const asm = withJob({ ...emptyAssembly("Sestava"), components: [...Array.from({ length: 20 }, () => partComponent(bolt, {}, {}, "Z20260101-abcd")), asmComponent(sub, {}, {}, "Z20260101-abcd")] });
    expect(JSON.stringify(asm).split("ZADANI").length - 1).toBe(1); // jen vlastní zakázka hostitele, vložené komponenty nepřidají
    expect(JSON.stringify(bolt)).toContain("ZADANI");
  });

  it("podsestava s VLASTNÍM deníkem (jiné id) si ho nese jako doklad původu", () => {
    const sub = withJob({ ...emptyAssembly("Rám"), components: [partComponent(emptyDoc("Nosník"))] }, "Z20251105-ram", "RAM-ZADANI");
    const asm = { ...emptyAssembly("Celek"), components: [asmComponent(sub, {}, {}, "Z20260101-celek")] } as CadDoc;
    expect(JSON.stringify(asm)).toContain("RAM-ZADANI");
    // tatáž podsestava vložená do relace, jejíž zakázku převzala (shodné id), se nekopíruje
    const inherited = embedded(sub, "assembly", "Z20251105-ram");
    expect(JSON.stringify(inherited)).not.toContain("RAM-ZADANI");
  });

  it("deník dílu uvnitř podsestavy se zahazuje vždy (díl dokládá sestava přehráním)", () => {
    const part = withJob({ ...emptyDoc("Víko"), kind: "part" }, "Z1", "DIL-ZADANI");
    const sub = withJob({ ...emptyAssembly("Kryt"), components: [{ ...partComponent(part), source: { kind: "part", doc: part } }] }, "Z-kryt", "KRYT");
    const asm = { ...emptyAssembly("Celek"), components: [asmComponent(sub, {}, {}, "Z-celek")] } as CadDoc;
    expect(JSON.stringify(asm)).toContain("KRYT");
    expect(JSON.stringify(asm)).not.toContain("DIL-ZADANI");
  });
});
