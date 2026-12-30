/** Co udělá list „starším“ (BD28-15): jen údaj, který na něj převezme `výkres aktualizovat tolerance`. */
import { describe, expect, it } from "vitest";
import type { CadDoc, FunctionalMark } from "../types";
import { parseMbdLine } from "./parse";
import { sheetBehind } from "./sheet-state";
import { specSig, tolSig } from "./sig";

const doc = (functional: FunctionalMark[]) => ({ kind: "part", features: [], functional }) as unknown as CadDoc;
const datum: FunctionalMark = { id: "a", kind: "datum", label: "A" };

describe("otisk tolerancí", () => {
  it("popis plochy a oblastní úprava list nezestará – výkres je kreslí z modelu vždy znovu", () => {
    const d = doc([{ id: "n", kind: "note", text: "Brousit" }, { id: "t", kind: "treatment", text: "62+2 HRC" }]);
    expect(tolSig(d)).toBe("");
    expect(sheetBehind(d, {})).toBeNull();
    expect(specSig(d)).not.toBe("");
  });
  it("změněná tolerance list zestará, popis vedle ní ne", () => {
    const basis = { spec: tolSig(doc([datum])) } as never;
    expect(sheetBehind(doc([datum, { id: "n", kind: "note", text: "Lapovat" }]), { basis })).toBeNull();
    expect(sheetBehind(doc([datum, { id: "s", kind: "spec", ra: "Ra 0,8" }]), { basis })).toBe("older");
  });
  it("samotné slovo tolerance poradí, co napsat", () => {
    for (const w of ["tolerance", "toleranz"]) expect(() => parseMbdLine(w)).toThrow(/plocha/);
    expect(() => parseMbdLine("barevná")).toThrow(/barevná tabulka/);
    for (const w of ["bez", "without", "ohne"]) expect(() => parseMbdLine(w)).toThrow(/bez výkresu kontrola/);
  });
});
