/** Vlna 26, stopa menu – AU26-05: stručný protokol velké sestavy nese řádek pohybové studie, obecná rada nevypisuje všechny díly. */
import { describe, expect, it } from "vitest";
import { ReportBuilder, finalizeReport } from "../engine/protocol";
import { skippedAdvice } from "../w25pravda19/exact-scope";
import type { DocSummary, RunReport } from "../engine/protocol-types";

const NAMES = Array.from({ length: 19 }, (_, i) => `900-01-00-${String(i + 1).padStart(2, "0")} Deska nástroje`);
const DOCS = NAMES.map((name): DocSummary => ({ ref: name, name, kind: "part", valid: true, validCheck: "fast" }));
const FILES = [{ name: "Nastroj.step", bytes: 2_000_000, format: "step" }] as unknown as RunReport["files"];

describe("AU26-05 – stručný protokol", () => {
  it("rada o vynechané přesné kontrole jmenuje nejvýš 3 díly a počet zbylých", () => {
    const [a] = skippedAdvice({ docs: DOCS, files: FILES });
    expect(a.fix).toContain("a dalších 16");
    expect(new TextEncoder().encode(a.fix).length).toBeLessThan(400);
  });

  it("řádek `= … motion steps=` přežije rozpočet 2 048 B i za řadou výpisů měření", () => {
    const rb = new ReportBuilder({ lang: "cs", lines: 60 });
    for (let i = 0; i < 14; i++) rb.measure(i + 1, "measure", `V=2585.605cm3 m=20.297kg area=219008.176mm2 bbox=320x220x40 min=0,0,0 max=320,220,40 com=160.021,109.969,19.791 rho=7.85 faces=6${i}`, { doc: NAMES[i] });
    rb.measure(40, "asm", "motion steps=40 t=2 motors=1 conflicts=0 travel=50mm:36,21mm:1 static=33", { doc: "Nastroj" });
    rb.measure(41, "asm", `motion steps=40 t=2 motors=1 conflicts=0 travel=50mm:36,21mm:1 static=33 clash.steps=0/41 real=0 groups=36:z-50:${NAMES[0]}`, { doc: "Nastroj" });
    const p = finalizeReport(rb.finish()).protocol!;
    expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(2048);
    expect(p).toMatch(/^= L41 asm "Nastroj" motion steps=40 .*travel=50mm:36,21mm:1/m);
  });
});
