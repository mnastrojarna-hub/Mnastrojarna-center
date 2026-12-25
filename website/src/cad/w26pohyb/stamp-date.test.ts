/** AU26-04 (vlna 26): datum razítka 1.1.2027 není číslo materiálu 1.2027 (poznámka ani pole razítka). */
import { describe, expect, it } from "vitest";
import { classifyNote, titleDataIn } from "../drawing-notes-rules";

describe("AU26-04 datum × W.Nr.", () => {
  it.each(["1.1.2027", "Vydáno 1.1.2027", "11.1.2027", "11. 1.2027", "Datum: 1.2027", "Kontrola 1/1.2027"])("„%s“ není materiál", (t) => {
    expect(classifyNote(t)?.parts.some((p) => p.key === "material") ?? false).toBe(false);
    expect(titleDataIn(t).some((p) => p.key === "material")).toBe(false);
  });
  it.each(["1.4301", "Materiál 1.2379", "W.Nr. 1.2027", "ocel 1.0503"])("„%s“ je materiál", (t) => {
    expect(titleDataIn(t).some((p) => p.key === "material")).toBe(true);
  });
});
