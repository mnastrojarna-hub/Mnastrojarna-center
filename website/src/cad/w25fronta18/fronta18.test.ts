/**
 * Kolo 18 vlny 25 – stopa „fronta“: regresní testy chyb z fronty hlášení (neutrální syntetické vstupy, vlastní texty).
 */
import { describe, expect, it } from "vitest";
import { titleDataIn } from "../drawing-notes-rules";
import { parseMotionText, type MotionCmd } from "../agent-motion";
import type { MotionViewCmd } from "../agent-motion-view";
import { pickSection, sectionPart } from "./section-pick";
import type { Vec3 } from "../types";

const keys = (t: string) => titleDataIn(t).map((p) => p.key);

describe("F1/F7 údaj razítka – materiál jen ze skutečného označení", () => {
  it("otáčky a identifikátor nejsou materiál", () => {
    expect(keys("Provoz 12 345 ot/min")).not.toContain("material");
    expect(keys("Otáčky 11 200 rpm")).not.toContain("material");
    expect(keys("Poloha C01")).not.toContain("material");
    expect(titleDataIn("C01", [], true).map((p) => p.key)).not.toContain("material");
  });
  it("skutečné označení materiálu zůstává", () => {
    expect(keys("Materiál C45")).toContain("material");
    expect(keys("C45E")).toContain("material");
    expect(keys("Ocel 11 523")).toContain("material");
    expect(keys("S235")).toContain("material");
  });
});

describe("F5 pohyb pohled uložit – vlastní kamera", () => {
  const view = (line: string): MotionViewCmd => {
    const c = parseMotionText(line);
    expect(c.op, line).toBe("view");
    return (c as Extract<MotionCmd, { op: "view" }>).cmd;
  };
  it("kamera směr … cíl … výška bez předvolby", () => {
    expect(view('pohyb pohled uložit "Celek" bez řezu kamera směr 1 -1.5 2 cíl 0 0 30 výška 400')).toEqual({ k: "save", name: "Celek", section: null, camera: { dir: [1, -1.5, 2], target: [0, 0, 30], height: 400 } });
    expect(view('pohyb pohled uložit "Celek" kamera přední')).toMatchObject({ camera: { view: "front" } });
    expect(() => view('pohyb pohled uložit "Celek" kamera bokem')).toThrow(/kamera/);
  });
});

describe("F4 výkres z modelu – výchozí řez tělesem", () => {
  const bb = (a: Vec3, b: Vec3): [Vec3, Vec3] => [a, b];
  it("válec mimo Y = 0: řez osou", () => {
    const p = pickSection([{ type: "cylinder", axis: "z", position: [0, 10.5, 0], mode: "new" }], bb([-5, 5.5, 0], [5, 15.5, 20]))!;
    expect(p).toMatchObject({ plane: "XZ", coord: 10.5, by: "axis" });
    expect(sectionPart(p)).toBe("řez XZ odsazení -10.5");
  });
  it("osa Y: rovina YZ osou", () => {
    expect(pickSection([{ type: "cylinder", axis: "y", position: [7, 0, 0], mode: "new" }], bb([2, 0, -5], [12, 30, 5]))).toMatchObject({ plane: "YZ", coord: 7, by: "axis" });
  });
  it("hranol mimo počátek: řez středem obálky", () => {
    expect(pickSection([{ type: "extrude" }], bb([0, 5.5, 0], [60, 15.5, 20]))).toMatchObject({ plane: "XZ", coord: 10.5, by: "center" });
  });
  it("osa díry mimo těleso se nevybere", () => {
    expect(pickSection([{ type: "cylinder", axis: "z", position: [0, 0, 0], mode: "cut" }], bb([0, 5, 0], [10, 9, 4]))).toMatchObject({ coord: 7, by: "center" });
  });
});
