import { expect, it } from "vitest";
import type { AsmComponent, CadDoc, Feature } from "../types";
import { patternAxisOf } from "./axis-default";
import { loftOrder, withoutLastFirst } from "./loft-order";

const sk = (id: string, name: "XY" | "XZ" | "YZ", offset: number): Feature => ({ id, name: id, type: "sketch", plane: { kind: "base", name, offset }, entities: [{ id: id + "c", type: "circle", cx: 0, cy: 0, r: 5 }] }) as Feature;
const part = (features: Feature[]): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: "D", material: "ocel", features });
const loft = (sketchIds: string[]): Feature => ({ id: "l", name: "l", type: "loft", sketchIds, ruled: false, mode: "add" });

it("MO28-86: řezy šablonování jdou podle polohy roviny, použitá a kolmá skica ne", () => {
  const rev = { id: "r", name: "r", type: "revolve", sketchId: "root", angle: 6, axis: "x", mode: "new" } as Feature;
  const d = part([sk("root", "XZ", 0), rev, sk("c", "XY", 683), sk("a", "XY", 468), sk("b", "XY", 577)]);
  expect(loftOrder(d, loft([]))).toEqual(["a", "b", "c"]);
  // dva profily v jedné rovině: pořadí určuje člověk
  expect(loftOrder(part([sk("a", "XY", 0), sk("b", "XY", 0), sk("c", "XY", 9)]), loft([]))).toEqual([]);
  expect(loftOrder(part([sk("a", "XY", 0), sk("b", "XZ", 0)]), loft([]))).toEqual([]);
});

it("MO28-86: naposledy nakreslená skica se nepředvyplní jako profil 1", () => {
  const d = part([sk("a", "XY", 0), sk("b", "XY", 50)]);
  expect((withoutLastFirst(d, loft(["b"])) as { sketchIds: string[] }).sketchIds).toEqual([]);
  expect((withoutLastFirst(d, loft(["a"])) as { sketchIds: string[] }).sketchIds).toEqual(["a"]);
  expect((withoutLastFirst(d, loft(["b", "a"])) as { sketchIds: string[] }).sketchIds).toEqual(["b", "a"]);
});

it("kruhové pole v sestavě začíná osou prvního dílu nebo posledního pole, ne vždy Z", () => {
  const drum = part([sk("p", "XZ", 0), { id: "r", name: "r", type: "revolve", sketchId: "p", angle: 360, axis: "x", axisDef: { kind: "sketchX" }, mode: "new" } as Feature]);
  const c = (id: string, position: [number, number, number], o: Partial<AsmComponent> = {}): AsmComponent => ({ id, name: id, source: { kind: "part", doc: drum }, placement: { position, rotation: [0, 0, 0] }, ...o });
  const asm = (...components: AsmComponent[]): CadDoc => ({ ...part([]), kind: "assembly", components });
  expect(patternAxisOf(asm(c("a", [5, 20, 30]), c("b", [0, 0, 0])), "b")).toEqual({ axis: "X", center: [0, 20, 30] });
  expect(patternAxisOf(asm(c("a", [5, 20, 30])), "a")).toEqual({ axis: "X", center: [0, 0, 0] });
  const def = { kind: "circular" as const, count: 4, angle: 360, axis: "Y" as const, center: [1, 0, 2] as [number, number, number] };
  expect(patternAxisOf(asm(c("a", [5, 20, 30], { pattern: { id: "q", def } }), c("b", [0, 0, 0])), "b")).toEqual({ axis: "Y", center: [1, 0, 2] });
  expect(patternAxisOf(asm()).axis).toBe("Z");
});
