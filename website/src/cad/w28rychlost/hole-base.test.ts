import { describe, expect, it } from "vitest";
import type { CadDoc, Feature } from "../types";
import { testKit } from "../w26vykres/testkit";
import { docBeforeHoles } from "./hole-base";

type Hole = Extract<Feature, { type: "hole" }>;
const hole = (id: string, x: number, y: number, d = 6, more: Partial<Hole> = {}) =>
  ({ id, name: id, type: "hole", position: [x, y, 0], axis: "Z", flip: true, diameter: d, depth: 0, cbDiameter: 0, cbDepth: 0, ...more }) as unknown as Hole;
const doc = (...f: Feature[]) => ({ name: "Deska", features: [{ id: "b", name: "Kvádr", type: "box" } as unknown as Feature, ...f] }) as unknown as CadDoc;
const left = (d: CadDoc, f: Hole) => docBeforeHoles(d, f).features.length;

describe("VE28-13: výška povrchu pro řadu děr", () => {
  it("nezávislé díry na konci se vynechají, blízká, jiná osa, vázaná a neznámá poloha ne", () => {
    const row = doc(hole("h1", 10, 10), hole("h2", 30, 10));
    expect(left(row, hole("n", 50, 10))).toBe(1);
    expect(left(row, hole("n", 34, 10))).toBe(3); // protíná h2
    expect(left(row, hole("n", 14, 10))).toBe(2); // h2 se vynechá, h1 zůstává
    expect(left(doc(hole("h1", 10, 10, 6, { cbDiameter: 40 })), hole("n", 28, 10))).toBe(2); // zahloubení sahá pod novou díru
    expect(left(doc(hole("h1", 10, 10, 6, { axis: "X" })), hole("n", 50, 10))).toBe(2);
    expect(left(doc(hole("h1", 10, 10, 6, { points: [{ kind: "vertex", index: 1 } as never] })), hole("n", 50, 10))).toBe(2);
    expect(left({ ...row, bindings: { "h2:position.0": "a" } }, hole("n", 50, 10))).toBe(3);
    expect(left({ ...row, activeConfig: "k1" }, hole("n", 50, 10))).toBe(3);
  });

  it("skutečné jádro: díra ve dně zahloubení, na vyšším náboji i vedle řady začíná na správném povrchu", async () => {
    const run = await testKit();
    const r = await run(['nový díl "Deska"', "kvádr 100 60 20", "válec 30 10 v 80 30 20", "díra 6 skrz v 10 10 zahloubení 20 5", "díra 5 skrz v 40 10", "díra 3 hloubka 2 v 16 10", "díra 5 skrz v 40 40", "díra 6 hloubka 8 v 80 30", "stav"]);
    expect(r.errors).toEqual([]);
    const holes = r.ws.listDocs()[0].doc.features.filter((f): f is Hole => f.type === "hole");
    expect(holes.map((h) => +h.position[2].toFixed(6))).toEqual([20, 20, 15, 20, 30]);
  }, 60_000);

  it("deska se 40 dírami se postaví do několika vteřin (dřív rostl čas s druhou mocninou)", async () => {
    const run = await testKit();
    const t0 = Date.now();
    const r = await run(['nový díl "Deska"', "kvádr 220 130 12", ...Array.from({ length: 40 }, (_, i) => `díra ${5 + (i % 4)} skrz v ${15 + (i % 8) * 25} ${15 + Math.floor(i / 8) * 24}`), "stav"]);
    expect(r.errors).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(30_000);
  }, 90_000);
});
