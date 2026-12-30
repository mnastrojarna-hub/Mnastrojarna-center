/** MO28-70: číslo výkresu dílu jde zadat přímo, bez zakládání listu; kusovník ho hned vidí a skript ho přenese. */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { docToScript } from "../doc-script";
import { emptyDoc } from "../types";
import type { CadDoc } from "../types";

const patch = (t: string) => (parseAgentText(t).ops[0] as { patch?: { number?: string | null } })?.patch;
describe("příkaz číslo", () => {
  it("cs / en / de, zrušení a prázdné zadání", () => {
    for (const w of ["číslo", "cislo", "number", "nummer"]) expect(patch(`${w} "MD-001 A"`)).toEqual({ number: "MD-001 A" });
    expect(patch("číslo auto")).toEqual({ number: null });
    expect(parseAgentText("číslo").errors.length).toBe(1);
  });
  it("skript z dílu bez výkresu číslo nese", () => {
    const d = { ...emptyDoc("Čep"), kind: "part", props: { number: "MD-002" } } as CadDoc;
    expect(docToScript(d).text).toMatch(/\nčíslo "?MD-002"?\n/);
  });
});
