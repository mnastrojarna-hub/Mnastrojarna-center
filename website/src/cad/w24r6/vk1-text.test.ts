/**
 * Vlna 24, kolo 6, stopa vk1 – doplněk kóty tak, jak ho přečte dílna (čisté funkce, bez jádra):
 *  * R4O1-2 (R9b): tolerance horním / dolním indexem („ ⁺⁰˒²/₋₀˒₁“) je tolerance textem;
 *  * R4O1-3 (R13): číslice jiných písem, indexy, plnošířkové číslice a písmena podobná číslici („O“, „l“, „З“) mění čtenou hodnotu.
 * Běžné doplňky Chytrých kót a příkazů (Ø, M, počet, TYP, stoupání a třída závitu, sražení, pomocná závorka) dál projdou.
 */
import { describe, expect, it } from "vitest";
import { dimAffixes, shopReading } from "../dim-tol";
import { dimTextOverrides } from "../dim-complete";
import type { DrawingAnnotation } from "../types";

const dim = (o: Partial<Extract<DrawingAnnotation, { type: "dim" }>> = {}): DrawingAnnotation =>
  ({ id: "d1", type: "dim", view: "top", kind: "horizontal", a: [0, 0], b: [80, 0], offset: 8, ...o }) as DrawingAnnotation;

describe("vlna 24, kolo 6, vk1 – doplněk kóty čtený jako dílna (R9b / R13)", () => {
  it("shopReading: indexy, plnošířkové a arabsko-indické číslice, oddělovače a písmena podobná číslici", () => {
    expect(shopReading(" ⁺⁰˒²/₋₀˒₁").s.replace(/\s/g, "")).toBe("+0,2/−0,1");
    expect(shopReading("０").s).toBe("0");
    expect(shopReading("٠").s).toBe("0");
    expect(shopReading("५").s).toBe("5");
    expect(shopReading(" ±O,l").s).toBe(" ±0,1");
    expect(shopReading("З").s).toBe("3");
    expect(shopReading(" TYP").look).toEqual([]);
    expect(shopReading(" h11").look).toEqual([]);
    expect(shopReading("×45°").look).toEqual([]);
  });

  it.each([
    ["PT18 přípona horní/dolní index", { suffix: " ⁺⁰˒²/₋₀˒₁" }],
    ["PT16 přípona dolní index", { suffix: " ₋₀˒₁" }],
    ["PT10 přípona horní index", { suffix: " ⁺⁰˒¹" }],
    ["PT22 tolerance z písmen", { suffix: " ±O,l" }],
  ])("R4O1-2 (R9b): %s = tolerance textem", (_n, o) => {
    const r = dimAffixes(dim(o), 80);
    expect(r.tol.length).toBeGreaterThan(0);
  });

  it.each([
    ["PT19 přípona O", { suffix: "O" }],
    ["PT20 text l<>", { text: "l<>" }],
    ["PT21 přípona cyrilské З", { suffix: "З" }],
    ["PT22 ±O,l", { suffix: " ±O,l" }],
    ["PT17 arabsko-indická nula", { suffix: "٠" }],
    ["PT15 horní index nula", { suffix: "⁰" }],
    ["PT13 plnošířková nula", { suffix: "０" }],
    ["předpona l", { prefix: "l" }],
    ["text bez <> jen z písmen podobných číslicím", { text: "l2O" }],
  ])("R4O1-3 (R13): %s mění čtenou hodnotu = přepsaná kóta", (_n, o) => {
    expect(dimTextOverrides(dim(o), 80)).toBe(true);
  });

  it.each([
    ["TYP", { suffix: " TYP" }],
    ["<> TYP", { text: "<> TYP" }],
    ["pomocná závorka", { prefix: "(", suffix: ")" }],
    ["průměr", { prefix: "Ø" }],
    ["počet a průměr", { prefix: "4× Ø" }],
    ["sražení", { suffix: "×45°" }],
    ["závit se stoupáním a třídou", { prefix: "M", suffix: "×1,5-6g" }],
  ])("bez falešné chyby: %s", (_n, o) => {
    expect(dimTextOverrides(dim(o), 80)).toBe(false);
    expect(dimAffixes(dim(o), 80).tol).toEqual([]);
  });
});
