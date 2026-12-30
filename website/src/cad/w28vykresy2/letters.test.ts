import { describe, expect, it } from "vitest";
import type { DrawingOptions } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { closeLetterGaps, detailLetters } from "./letters";

const det = (label: string, auto = true) => ({ id: label, label, view: "front", cx: 0, cy: 0, r: 5, scale: 2, ...(auto ? { auto } : {}) });
const o = (x: Record<string, unknown>) => x as unknown as Partial<DrawingOptions>;

describe("MO28-65: písmena řezů a detailů po sobě", () => {
  it("po vyřazení detailu se zbylé přepíší na nejbližší volná písmena ve stejném pořadí", () => {
    expect([...detailLetters(o({ section: { plane: "XZ" }, details: [det("C")] }))]).toEqual([["C", "B"]]);
    expect([...detailLetters(o({ details: [det("D"), det("B")] }))]).toEqual([["B", "A"], ["D", "B"]]);
    expect(detailLetters(o({ section: { plane: "XZ" }, details: [det("B"), det("C")] })).size).toBe(0);
  });
  it("písmeno uživatele, pohledu a řezu lomenou čarou zůstává", () => {
    expect([...detailLetters(o({ section: { plane: "XZ" }, aux: [{ label: "B" }], details: [det("C", false), det("E")] }))]).toEqual([["E", "D"]]);
  });
  it("kóty v detailu jdou s ním", () => {
    const a = [{ id: "x", type: "dim", view: "sheet", det: { label: "C", view: "front" } }, { id: "y", type: "dim", view: "front" }] as unknown as DrawingAnnotation[];
    const r = closeLetterGaps(o({ section: { plane: "XZ" }, details: [det("C")] }), a)!;
    expect(r.details[0].label).toBe("B");
    expect((r.anns[0] as { det?: { label: string } }).det!.label).toBe("B");
    expect(r.anns[1]).toBe(a[1]);
  });
});
