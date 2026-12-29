/**
 * Q26-04 (vlna 26, noční oprava 24. 12.): označení pozice komponenty sestavy (C1, C10, C45 …) není údaj razítka –
 * přezdívka je identifikátor, id / přezdívky téže sestavy se z ostatních buněk kusovníku před kontrolou vynechají.
 */
import { describe, expect, it } from "vitest";
import { bomCellIssue, notesRuleIssues } from "../drawing-notes-rules";
import type { CadDoc } from "../types";
import { isPosDesignation, posDesignations, withoutDesignations } from "./pos-designation";

describe("Q26-04 – označení pozice v kusovníku", () => {
  it("přezdívka tvaru označení pozice není údaj razítka (hrany C1, ocel C10 / C45)", () => {
    for (const a of ["C1", "C4", "C10", "C22", "C45", "K48", "c1"]) expect(bomCellIssue("alias", a), a).toBeNull();
  });
  it("název s označením pozice téže sestavy projde, bez takové pozice zůstává nálezem", () => {
    const pos = posDesignations([{ id: "C10", alias: "C1" }, { id: "59z8io1", alias: "C45" }]);
    expect([...pos].sort()).toEqual(["C1", "C10", "C45"]);
    expect(bomCellIssue("name", "C10 Deska", pos)).toBeNull();
    expect(bomCellIssue("name", "C1 Deska", pos)).toBeNull();
    expect(bomCellIssue("number", "V-C45-01", pos)).toBeNull();
    // bez pozice v sestavě: materiál / hrany v názvu se hlásí jako dřív
    expect(bomCellIssue("name", "C10 Deska")?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("name", "Deska C15", pos)?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("name", "Deska 58 HRC", pos)?.code).toBe("drawing.note-title-data");
  });
  it("sloupec materiál a přezdívka s větou se nemění", () => {
    const pos = posDesignations([{ id: "C45" }]);
    expect(bomCellIssue("material", "C45 58 HRC", pos)?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("material", "C45", pos)).toBeNull();
    expect(bomCellIssue("alias", "Deska 58 HRC")?.code).toBe("drawing.note-title-data");
  });
  it("pomocné funkce", () => {
    expect(isPosDesignation("C01")).toBe(true);
    expect(isPosDesignation("C 1")).toBe(false);
    expect(isPosDesignation("Deska")).toBe(false);
    expect(withoutDesignations("C10 Deska C100", new Set(["C10"])).trim()).toBe("Deska C100");
  });
  it("dokument sestavy: komponenty s přezdívkami C1 a C10 od agenta nedostanou ✗ drawing.note-title-data", () => {
    const part = (name: string) => ({ app: "mnastrojarna-cad", version: 2, name, kind: "part", material: "ocel", features: [] });
    const doc = {
      app: "mnastrojarna-cad", version: 2, name: "Celek", kind: "assembly", features: [],
      components: [
        { id: "k1", name: "Deska", alias: "C1", textBy: "agent", source: { kind: "part", doc: part("Deska") }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } },
        { id: "C10", name: "C10 Čep", textBy: "agent", source: { kind: "part", doc: part("Čep") }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } },
      ],
    } as unknown as CadDoc;
    expect(notesRuleIssues(doc).filter((x) => x.code === "drawing.note-title-data").map((x) => x.text)).toEqual([]);
  });
});
