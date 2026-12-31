import { expect, it } from "vitest";
import type { CadDoc, Feature, SketchEntity } from "../types";
import { crossesAxis, mainAxisOf, revolveAxis, revolveAxisDef, withRevolveAxis } from "./axis-default";

const poly = (points: [number, number][]): SketchEntity => ({ id: "p", type: "polyline", points, closed: true }) as SketchEntity;
const shaft = poly([[-50, 0], [200, 0], [200, 30], [-50, 30]]);
const sketch = (name: "XY" | "XZ" | "YZ", e: SketchEntity): Feature => ({ id: "s", name: "Skica", type: "sketch", plane: { kind: "base", name, offset: 0 }, entities: [e] }) as unknown as Feature;
const doc = (...features: Feature[]) => ({ name: "t", features }) as unknown as CadDoc;
const rev = (axis: "x" | "y"): Feature => ({ id: "r", name: "Rotace", type: "revolve", sketchId: "s", angle: 360, axis, mode: "new" }) as unknown as Feature;

it("MO28-02: rotace dostane osu, kterou profil neprotíná; jinak zůstává Y", () => {
  expect(crossesAxis([shaft], "y")).toBe(true);
  expect(crossesAxis([shaft], "x")).toBe(false);
  expect(revolveAxis([shaft])).toBe("x");
  expect(revolveAxis([poly([[10, -5], [20, -5], [20, 5], [10, 5]])])).toBe("y");
  expect(revolveAxis([poly([[-5, -5], [5, -5], [5, 5], [-5, 5]])])).toBe("y"); // protíná obě – nehádá
  expect(revolveAxis([poly([[1410, 112.5], [1445, 112.5], [1445, 120], [1410, 120]])])).toBe("x"); // pouzdro na hřídeli
  expect(revolveAxis([poly([[20, 0], [40, 0], [40, 10], [20, 10]])])).toBe("y"); // kroužek dotýkající se osy X
  expect(revolveAxis([])).toBe("y");
  expect(withRevolveAxis(doc(sketch("XZ", shaft)), rev("y"))).toMatchObject({ axis: "x" });
  const own = { ...rev("y"), axisDef: { kind: "global", axis: "Z" } } as Feature;
  expect(withRevolveAxis(doc(sketch("XZ", shaft)), own)).toBe(own);
});

it("MO28-02: pole a díry na kružnici vezmou osu prvního tělesa dílu", () => {
  expect(mainAxisOf(doc())).toBe("Z");
  expect(mainAxisOf(doc(sketch("XZ", shaft), rev("x")))).toBe("X");
  expect(mainAxisOf(doc(sketch("XZ", shaft), rev("y")))).toBe("Z");
  expect(mainAxisOf(doc(sketch("YZ", shaft), { id: "e", type: "extrude", sketchId: "s" } as unknown as Feature))).toBe("X");
  expect(mainAxisOf(doc({ id: "c", type: "cylinder", axis: "Y" } as unknown as Feature))).toBe("Y");
});

it("MO28-85: formulář rotace ukáže osu, kolem které se opravdu točí", () => {
  expect(revolveAxisDef({ axis: "x" })).toEqual({ kind: "sketchX" });
  expect(revolveAxisDef({ axis: "y" })).toBeUndefined(); // pole samo nabízí osu Y skici
  expect(revolveAxisDef({ axis: "x", axisDef: { kind: "global", axis: "Z" } })).toEqual({ kind: "global", axis: "Z" });
});

it("MO28-85: hlavní osa hřídele i když osu rotace vybral člověk ve formuláři", () => {
  const picked = { ...rev("x"), axisDef: { kind: "sketchX" } } as Feature;
  expect(mainAxisOf(doc(sketch("XZ", shaft), picked))).toBe("X");
});
