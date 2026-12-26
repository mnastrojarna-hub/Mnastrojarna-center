/** Vlna 27 (V26-05): vlastní drsnost dosedací a těsnicí roviny – jen když ji označuje model. */
import { describe, expect, it } from "vitest";
import { planeNeeds } from "./plane-surface";
import { testKit } from "./testkit";

const PART = ['nový díl "Příruba"', "kvádr 90 60 25", "díra 20 skrz v 45 30", "materiál 1.2842"];

describe("drsnost dosedacích a těsnicích ploch", async () => {
  const run = await testKit();
  type Out = Awaited<ReturnType<typeof run>>;
  const marks = (x: Out) => x.doc!.drawings![0].annotations.filter((a) => a.type === "roughness") as { ra: string; view: string; at: number[]; rot?: number }[];

  it("těsnicí plocha z podmínky a základna dostanou návrh, neoznačený díl nic", async () => {
    expect(marks(await run([...PART, "výkres auto"]))).toEqual([]);
    const x = await run([...PART, "funkční základna A F6", 'podmínka F5 "Těsnicí plocha bez rysek"', "výkres auto"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    expect(marks(x).length, x.txt).toBeGreaterThan(0);
    expect(new Set(marks(x).map((m) => m.ra))).toEqual(new Set(["Ra 1,6?"]));
    expect(x.txt).toMatch(/návrh K POTVRZENÍ: .*(těsnicí plocha|základna A) Ra 1,6\?/);
    expect(x.txt).not.toMatch(/drawing\.overlap/);
    const y = await run([...PART, 'podmínka F5 "Těsnicí plocha bez rysek"', "výkres auto", "výkres drsnost potvrdit"]);
    expect(marks(y).map((m) => m.ra)).not.toContain("Ra 1,6?");
  }, 240_000);

  it("plocha s předepsanou drsností, popis bez významu a hladší obecná drsnost návrh nedostanou", () => {
    const face = (index: number, text: string, kind = "note") => ({ id: `f${index}`, kind, text, face: { index }, geom: { t: "plane", n: [0, 0, 1], c: [0, 0, 5] } }) as never;
    const need = (l: never[], general?: string) => planeNeeds({ kind: "part", functional: l } as never, general).map((n) => n.id);
    expect(need([face(0, "Těsnicí plocha"), face(1, "Dosedací plocha", "condition"), face(2, "Brousit"), face(3, "Netěsnost zkoušet")])).toEqual(["f0-F1", "f1-F2"]);
    expect(need([face(0, "Těsnicí plocha, Ra 0,4")])).toEqual([]);
    expect(need([face(0, "Těsnicí plocha"), { ...(face(0, "Ra 0,8") as object), id: "g" } as never])).toEqual([]);
    expect(need([face(0, "Těsnicí plocha")], "Ra 1,6")).toEqual([]);
    expect(need([{ ...(face(0, "Těsnicí plocha") as object), geom: { t: "cyl", axis: [0, 0, 1], c: [0, 0, 0], r: 5 } } as never])).toEqual([]);
  });
});
