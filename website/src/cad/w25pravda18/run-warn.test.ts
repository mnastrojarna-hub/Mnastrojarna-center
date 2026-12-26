/** Vlna 25 kolo 18 (pravda): hustota bez zdroje → bod K POTVRZENÍ ze stavu dílu (deterministicky i při přehrání deníku). */
import { describe, expect, it, beforeAll } from "vitest";
import { setLang } from "../i18n";
import { stateWarnOpen } from "./run-warn";

describe("stateWarnOpen", () => {
  beforeAll(() => setLang("cs"));
  it("neznámé označení materiálu (předpoklad hustoty) je bod K POTVRZENÍ", () => {
    const r = stateWarnOpen({ kind: "part", material: "ocel", materialName: "QX-77" }, []);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/K POTVRZENÍ \(A21\): materiál „QX-77“/);
  });
  it("označení s třídou (DC01, S235, 12.9) bod nedává; sestava ani díl bez označení také ne", () => {
    for (const m of ["DC01", "S235", "12.9", "VDSiCr"]) expect(stateWarnOpen({ kind: "part", material: "ocel", materialName: m }, []), m).toEqual([]);
    expect(stateWarnOpen({ kind: "part", material: "ocel" }, [])).toEqual([]);
    expect(stateWarnOpen({ kind: "assembly", material: "ocel", materialName: "QX-77" }, [])).toEqual([]);
  });
});
