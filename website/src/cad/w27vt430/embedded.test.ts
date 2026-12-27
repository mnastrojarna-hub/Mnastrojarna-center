import { describe, expect, it } from "vitest";
import { asmComponent, emptyAssembly, partComponent } from "../assembly";
import { emptyDoc, type CadDoc } from "../types";

/** díl otevřený v relaci s běžící zakázkou její zadání převezme (engine/run-doc.ts) – do sestavy ho nést nesmí */
const withJob = (d: CadDoc) => ({ ...d, job: { v: 1, id: "Z20260101-abcd", title: "ZADANI", journal: [] } }) as unknown as CadDoc;

describe("vložená komponenta nenese kopii zakázky", () => {
  it("díl, podsestava i díly starší podsestavy; vlastní dokument ji má dál", () => {
    const bolt = withJob({ ...emptyDoc("Šroub"), kind: "part" });
    const sub = withJob({ ...emptyAssembly("Podsestava"), components: [{ ...partComponent(bolt), source: { kind: "part", doc: bolt } }] });
    const asm = withJob({ ...emptyAssembly("Sestava"), components: [...Array.from({ length: 20 }, () => partComponent(bolt)), asmComponent(sub)] });
    expect(JSON.stringify(asm).split("ZADANI").length - 1).toBe(1);
    expect(JSON.stringify(bolt)).toContain("ZADANI");
  });
});
