/** Ø přerušené díry: šipka popisu stojí na skutečné hraně a list projde kontrolou kót (kotouč s vybráním pro nýty). */
import { describe, expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";
import { ringArcDirs, tipOnRing } from "./ring-tip";
import type { ViewEnt } from "../drawing";

describe("šipka na kružnici přerušené výřezy", () => {
  const ents: ViewEnt[] = [
    { t: "arc", c: [0, 0], r: 10, a0: 0.2, da: 1 },
    { t: "arc", c: [0, 0], r: 10, a0: 3, da: -0.5 },
  ];
  const at = (a: number): [number, number] => [Math.cos(a), Math.sin(a)];
  it("mezera se odmítne, oblouk (i se záporným rozsahem) přijme", () => {
    const ring = { c: [0, 0] as [number, number], r: 10 };
    expect([0.7, 2.75].map((a) => tipOnRing(ents, ring, at(a), 0.5))).toEqual([true, true]);
    expect([0, 1.5, 3.2, -1].map((a) => tipOnRing(ents, ring, at(a), 0.5))).toEqual([false, false, false, false]);
    expect(ringArcDirs(ents, ring)).toHaveLength(2);
  });
  it("kružnice, kterou pohled nekreslí, se neposuzuje", () => expect(tipOnRing(ents, { c: [0, 0], r: 15 }, [1, 0], 1)).toBe(true));
  it("kotouč s vybráním: dokótovat uspěje celé", async () => {
    const r = await runReal(`nový díl "Kotouc"
trubka 320 252 4.5
válec 8 9 v 149 0 -2 odebrat
prvek pattern featureId="Válec 1" kind=circular count=36 angle=360 axis=Z center=[0,0,0]
válec 14.1 9 v 126 0 -2 odebrat
prvek pattern featureId="Válec 2" kind=circular count=8 angle=360 axis=Z center=[0,0,0]
výkres dokótovat
výkres kontrola kót`);
    expect(texts(r).filter((t) => /dims-incomplete|duplicitní/.test(t))).toEqual([]);
  });
});
