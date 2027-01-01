import { beforeEach, expect, it } from "vitest";
import { componentFor } from "@/components/cad/w27lista/to-assembly";
import { insertOpenPartMenu } from "@/components/cad/w25shdx17/insert-open-part";
import type { CadDoc } from "../types";
import { insertPosition, isAtOrigin, setInsertAtOrigin } from "./at-origin";

const part = (name: string): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: [{ id: "b", name: "b", type: "box", w: 1, d: 1, h: 1, x: 0, y: 0, z: 0, centered: false, mode: "new" } as never] });
beforeEach(() => setInsertAtOrigin(false));

it("MO28-102: volba vloží druhý díl na počátek, bez ní se odloží vedle", () => {
  const asm = { ...part("S"), kind: "assembly", components: [componentFor(part("A"), null)] } as CadDoc;
  expect(componentFor(part("B"), asm, 240).placement.position).toEqual([240, 0, 0]);
  expect(insertPosition([9, 0, 0])).toEqual([9, 0, 0]);
  setInsertAtOrigin(true);
  const c = componentFor(part("B"), asm, 240);
  expect(isAtOrigin(c.placement)).toBe(true);
  expect(c.fixed).toBeUndefined();
  expect(isAtOrigin({ position: [0, 0, 0], rotation: [0, 0, 90] })).toBe(false);
});

it("MO28-102: přepínač v nabídce ukáže stav, zůstane otevřený a obrátí volbu", () => {
  let on = false;
  const tab = (id: string) => ({ id, kind: "part", title: id, hist: { present: part(id) } });
  const menu = () => insertOpenPartMenu([tab("a"), tab("b")], "b", () => undefined, () => undefined, { on, set: (v) => (on = v) })!;
  const item = () => menu().find((e) => "id" in e && e.id === "ins-origin") as { active: boolean; keepOpen: boolean; onClick: () => void };
  expect([item().active, item().keepOpen]).toEqual([false, true]);
  item().onClick();
  expect(item().active).toBe(true);
});

it("LT28-20: nabídne i otevřenou sestavu, ne však tu, která obsahuje právě otevřenou", () => {
  const asm = (name: string, sub?: CadDoc): CadDoc => ({ ...part(name), kind: "assembly", features: [], components: [componentFor(part("A"), null), ...(sub ? [{ id: "s", name: sub.name, source: { kind: "asm", doc: sub }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } } as never] : [])] });
  const here = asm("Pole");
  const tab = (id: string, d: CadDoc) => ({ id, kind: "part", title: id, hist: { present: d } });
  const got: string[] = [];
  const menu = insertOpenPartMenu([tab("1", here), tab("2", asm("Okno")), tab("3", asm("Trup", here)), tab("4", part("Nýt"))], "1", (d) => got.push(`${d.kind ?? "part"} ${d.name}`), () => undefined)!;
  for (const e of menu) if ("onClick" in e && e.id !== "ins-file") e.onClick?.();
  expect(got).toEqual(["part Nýt", "assembly Okno"]);
});
