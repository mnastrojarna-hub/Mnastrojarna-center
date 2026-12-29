/** Vlna 26, stopa M1 (M26-06, bod 6 a 8): jeden krok v jednotném čísle; klouzavý dotyk vedení není nález o limitu vůle. */
import { describe, expect, it } from "vitest";
import { guideMate } from "../clearance-report";
import type { ClearancePair } from "../motion-clearance";
import type { Mate } from "../types";
import { oneStep } from "./krok";

describe("jeden krok v jednotném čísle", () => {
  it("cs / en / de; rozsahy a výčty beze změny", () => {
    expect(oneStep("motor 1 stojí na mezi v krocích 198: žádáno")).toBe("motor 1 stojí na mezi v kroku 198: žádáno");
    expect(oneStep("x in steps 5 (y)")).toBe("x in step 5 (y)");
    expect(oneStep("x in den Schritten 5: y")).toBe("x in Schritt 5: y");
    expect(oneStep("1 z 8 poloh (kroky 5)")).toBe("1 z 8 poloh (krok 5)");
    for (const t of ["v krocích 5–8", "v krocích 5, 7", "v krocích 19, 21–23", "in steps 5–8", "(kroky 5–8)"]) expect(oneStep(t)).toBe(t);
  });
});
describe("klouzavý dotyk podle vazby", () => {
  const pair = { a: "cep", b: "vedeni", min: { d: 0, exact: true }, below: [0] } as unknown as ClearancePair;
  const mate = (p: Partial<Mate>) => ({ mates: [{ id: "m", type: "concentric", a: { compId: "vedeni", face: 0 }, b: { compId: "cep", face: 0 }, ...p } as Mate] });
  it("jen režim pohyblivé, jen přímá činná vazba, jen nulová přesná vůle", () => {
    expect(guideMate(mate({}), { moving: true }, pair)?.id).toBe("m");
    expect(guideMate(mate({}), { moving: false }, pair)).toBeNull();
    expect(guideMate(mate({ suppressed: true }), { moving: true }, pair)).toBeNull();
    expect(guideMate(mate({ type: "parallel" }), { moving: true }, pair)).toBeNull();
    expect(guideMate(mate({ type: "distance", value: 5 }), { moving: true }, pair)).toBeNull();
    expect(guideMate({ mates: [] }, { moving: true }, pair)).toBeNull();
    expect(guideMate(mate({}), { moving: true }, { ...pair, min: { ...pair.min!, d: 0.02 } })).toBeNull();
  });
});
