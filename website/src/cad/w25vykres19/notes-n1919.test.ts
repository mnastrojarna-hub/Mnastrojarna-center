/**
 * Vlna 25 kolo 19, N19-19 (a) zákaz vad je technická podmínka, ne povrchová úprava; (b) lokální tolerance bez jmenovitého
 * rozměru („d a t ±0,1“) zůstane lokální poznámkou a nepřepíše nepředepsané tolerance razítka. Syntetické texty.
 */
import { describe, expect, it } from "vitest";
import { cellValueProblem, classifyNote } from "../drawing-notes-rules";
import { setLang } from "../i18n";
import { localTolRef } from "./local-tol";
import { defectProhibition } from "./tech-cond";

describe("N19-19a – zákaz rysek a vrubů není povrchová úprava", () => {
  it("poznámka se zákazem vad zůstane poznámkou (žádný přesun / ✗ do buňky povrch)", () => {
    setLang("cs");
    for (const t of ["Povrch bez rysek a vrubů", "Zákaz rysek a vrubů", "Povrch bez vrubů a rýh", "Surface free of scratches", "Oberfläche ohne Kratzer"]) expect(classifyNote(t), t).toBeNull();
    // skutečná povrchová úprava se přesouvá dál
    expect(classifyNote("Povrch černit")?.parts.map((p) => p.key)).toEqual(["surfaceTreatment"]);
  });
  it("buňka povrch razítka se zákazem vad = ✗ s radou poznámka F…; úprava zůstane v pořádku", () => {
    setLang("cs");
    expect(cellValueProblem("surfaceTreatment", "Zákaz rysek a vrubů")).toMatch(/je technická podmínka \(povrch bez vad\), ne povrchová úprava – zapište ji k ploše: poznámka F3/);
    expect(cellValueProblem("surfaceTreatment", "černit")).toBeNull();
    expect(defectProhibition("Bez otřepů")).toBe(false); // hrany řeší ISO 13715, ne tato podmínka
    expect(defectProhibition("Lapovat")).toBe(false);
  });
});

describe("N19-19b – lokální tolerance bez jmenovitého rozměru", () => {
  it("„d a t ±0,1“ a „Rozměry b1, b2 ±0,05“ nejsou nepředepsané tolerance razítka", () => {
    setLang("cs");
    for (const t of ["d a t ±0,1", "Rozměry d a t ±0,1", "Rozměry b1, b2 ±0,05", "L1 ±0,2"]) {
      expect(localTolRef(t), t).toBe(true);
      expect(classifyNote(t), t).toBeNull();
    }
  });
  it("obecná tolerance hodnotou se do razítka přesouvá dál", () => {
    setLang("cs");
    for (const t of ["±0,1", "Tol. ±0,1", "Volné míry ±0,2", "Nekótované rozměry ±0,2"]) {
      expect(localTolRef(t), t).toBe(false);
      expect(classifyNote(t)?.parts.some((p) => p.key === "tolerance"), t).toBe(true);
    }
  });
});
