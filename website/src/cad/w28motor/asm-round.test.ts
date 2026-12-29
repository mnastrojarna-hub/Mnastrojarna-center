/** MO28-46/47: výkres sestavy s kruhovou obálkou – jeden Ø místo dvou stejných délek, odkaz pozice nesplyne s osou. */
import { describe, expect, it } from "vitest";
import { layoutBalloons } from "../drawing-balloons";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { MemoryWorkspace } from "../engine/memory-workspace";

const run = async (text: string) => {
  await realKernel();
  const r = await runReal(text, { full: true } as never, new MemoryWorkspace());
  return r.entries.map((e) => e.text).join("\n");
};

describe("sestava s kruhovou obálkou", () => {
  it("odkaz pozice vedle osy se posune mimo ni", () => {
    const box: [[number, number, number], [number, number, number]] = [[0, 0, -13], [100, 10, 13]];
    const views = [{ key: "front", rect: { x: 50, y: 87, w: 100, h: 26 }, project: (q: [number, number, number]): [number, number] => [50 + q[0], 100 - q[2]] }];
    const base = { items: [{ pos: 1, name: "a", boxes: [box] }], views, obstacles: [{ x: 45, y: 40, w: 110, h: 46 }, { x: 45, y: 114, w: 110, h: 46 }], bounds: { x: 0, y: 0, w: 300, h: 200 } };
    const slope = (l: ReturnType<typeof layoutBalloons>) => Math.abs(l.placed[0].y - 100);
    expect(slope(layoutBalloons(base as never))).toBeLessThan(1);
    expect(slope(layoutBalloons({ ...base, axes: [[[45, 100], [155, 100]]] } as never))).toBeGreaterThan(1);
  });

  it("příruba s víkem má Ø jednou, táhlo se zaobleným koncem Ø nemá", { timeout: 240_000 }, async () => {
    const ring = await run('nový díl "Skříň"\nválec 200 40 v 0 0 0 osa X\nválec 100 50 v -5 0 0 osa X odebrat\nnový díl "Víko"\nválec 180 10 v 40 0 0 osa X\nnová sestava "S"\nvložit "Skříň" v 0 0 0\nvložit "Víko" v 0 0 0\nvýkres auto\nvýkres stav\nvýkres kontrola kót');
    expect(ring).toMatch(/změřeno kót 2\b/); // Ø200 a délka
    const rod = await run('nový díl "Táhlo"\nkvádr 80 40 10 v 40 0 0\nválec 40 10 v 0 0 0 osa Z\nnová sestava "S"\nvložit "Táhlo" v 0 0 0\nvýkres auto\nvýkres stav\nvýkres kontrola kót');
    expect(rod).toMatch(/změřeno kót 3\b/);
  });
});
