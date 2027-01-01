import { describe, expect, it } from "vitest";
import type { Drawn } from "../w28let/craft";
import { FlightError } from "../w28let/plane";
import { craftJob } from "./craft";
import { begin, setupText, typical } from "./form";
import { Cockpit } from "./fly";
import { Live } from "./live";
import { parseCockpitLine } from "./parse";
import { runCockpit } from "./run";

/** zvážený ukázkový drak ze sestaveného CLI */
const DRAWN: Drawn = { text: "ukázka", w: { total: 200075.6, model: 45175.6, given: 154900, cog: [27708.6, 0, -734.6], I: [9492729, 7687568, 16109960, 0, 831249, 0], bad: [] } };
describe("nakreslený drak v kabině", () => {
  it("okno a příkaz letí stejně, dokud jsou stejné povely", () => {
    const cmd = parseCockpitLine("kabina drak; výška 3 km; rychlost 150 m/s; knipl 20 % v 1 s po 1 s; plyn 80 % v 2 s; odečet 4 s")!;
    const sent = structuredClone({ need: cmd.craft!, drawn: DRAWN });
    let now = 0;
    const l = new Live(new Cockpit(craftJob(sent.need, sent.drawn).job), () => now, cmd.acts);
    const rows = [...l.news().rows];
    for (let i = 0; i < 90; i++) {
      now += 50;
      rows.push(...(l.pump()?.rows ?? []));
    }
    const r = runCockpit({ ...cmd, craft: undefined, job: craftJob(cmd.craft!, DRAWN).job });
    const at = (t: number, log: readonly number[][]) => log.find((q) => Math.abs(q[0] - t) < 1e-6)!;
    expect(at(4, rows)).toEqual(at(4, r.log.rows));
  }, 60_000);
  it("zadání z polí okna je platný příkaz, klapky jen když je drak má", () => {
    const b = { ...begin(false), plane: "craft" as const, ...typical("craft") };
    for (const from of ["air", "runway", "approach"] as const) {
      const t = setupText({ ...b, from }, true);
      expect(t).toMatch(/^drak/);
      expect(parseCockpitLine(`kabina ${t}`)!.craft).toBeTruthy();
      expect(setupText({ ...b, from }, false)).not.toMatch(/klapky/);
    }
    expect(parseCockpitLine(`kabina ${setupText({ ...b, cycle: "průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K" }, true)}`)!.craft!.line).toMatch(/stroj \[/);
  });
  it("vadný drak se odmítne dřív, než se letí", () => {
    const cmd = parseCockpitLine("kabina drak; výška 3 km")!;
    expect(() => craftJob(cmd.craft!, { ...DRAWN, w: { ...DRAWN.w, bad: ["Křídlo"] } })).toThrow(FlightError);
  });
});
