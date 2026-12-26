/**
 * Vlna 25 kolo 19, N19-06: dlouhý víceslovný název komponenty v kusovníku není poznámka – žádný falešný ✗ drawing.note-style
 * (dřív „7 slov – heslovitě nejvýš 6“), věta / pokyn / údaj razítka v názvu dál ✗; číslo a materiál zůstávají krátké údaje.
 */
import { describe, expect, it } from "vitest";
import { auditDoc, bomCellIssue } from "../drawing-notes-rules";
import { setLang } from "../i18n";
import type { CadDoc } from "../types";

const LONG = "Rám s kladkami a dvěma válci posuvu"; // 7 slov, syntetický název
const LONGER = "Spodní nosná deska s vedením, dvěma kolíky a čtyřmi otvory pro upínky"; // 12 slov

const asm = (name: string): CadDoc =>
  ({ app: "mnastrojarna-cad", version: 2, name: "Sestava A", material: "ocel", features: [], kind: "assembly", components: [{ id: "c1", name, textBy: "agent", source: { kind: "part", doc: { app: "mnastrojarna-cad", version: 2, name: "Díl A", material: "ocel", features: [] } }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] }) as unknown as CadDoc;

describe("N19-06 – název položky kusovníku není poznámka", () => {
  it("dlouhý víceslovný název komponenty projde (příkaz sestava komponenta i audit listu)", () => {
    setLang("cs");
    expect(bomCellIssue("name", LONG)).toBeNull();
    expect(bomCellIssue("name", LONGER)).toBeNull();
    expect(bomCellIssue("alias", LONG)).toBeNull();
    const f = auditDoc(asm(LONG) as never).filter((x) => x.key?.startsWith("comp:"));
    expect(f).toEqual([]);
  });
  it("věta, pokyn a údaj razítka v názvu dál ✗; číslo a materiál krátké (≤ 6 slov)", () => {
    setLang("cs");
    expect(bomCellIssue("name", "Rám se po svaření musí vyžíhat. Pak obrobit na čisto.")?.code).toBe("drawing.note-style");
    expect(bomCellIssue("name", "Odmastit a zabalit do VCI")?.code).toBe("drawing.note-style");
    expect(bomCellIssue("name", "Rám kalený 58 HRC")?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("number", LONG)?.text).toMatch(/7 slov – heslovitě nejvýš 6/);
    expect(bomCellIssue("material", "Ocel podle dohody se zákazníkem a dodavatelem materiálu")?.code).toBe("drawing.note-style");
    expect(bomCellIssue("name", "x".repeat(101))?.text).toMatch(/101 znaků \(nejvýš 100\)/);
  });
});
