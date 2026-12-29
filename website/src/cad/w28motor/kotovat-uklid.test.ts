/** `výkres kótovat` a `výkres doplnit kóty` uklidí popis přes čáru jiné kóty samy – nejen `výkres dokótovat`. */
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { overlapsAll } from "../w26vykres/frame-gap";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

// popis šesti děr vycházel vlevo nahoru přes kótu 50 k zářezu
const PLATE = [
  'nový díl "Deska"',
  "materiál ocel",
  "skica XY: čára -60 -35 -55 -40 55 -40 60 -35 60 40 r 10 10 40 10 34 -10 34 -10 40 r 2 -60 40 r 10 uzavřít",
  "vysunout 12",
  "díra 20 skrz v 0 0",
  "díra 6,6 skrz v 25 0",
  "pole kruhové 6",
  "kvádr 14 40 4 v 44 0 8 odebrat",
  "výkres A3 na šířku pohledy přední,horní,iso",
];

describe("překryvy po kótování", () => {
  for (const cmds of [["kótovat"], ["kótovat", "výkres doplnit kóty"]])
    it(cmds.join(" + "), async () => {
      const r = await run([...PLATE, ...cmds]);
      expect(r.errors.map((e) => e.text).filter((t) => !t.includes("kóty neúplné"))).toEqual([]);
      const doc = r.ws.present();
      const s = doc.drawings![0];
      const res = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
      expect(s.annotations.some((a) => a.type === "callout" && a.lines.join(" ").includes("6×"))).toBe(true);
      expect(overlapsAll(withAnnotations(res, s.annotations))).toBe(0);
    }, 60000);
});
