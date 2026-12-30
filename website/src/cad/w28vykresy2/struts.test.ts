/** MO28-48: podélně říznutá vzpěra v kruhovém poli je bez šraf (díl i sestava), napříč říznutá a prstence se šrafují. */
import { describe, expect, it } from "vitest";
import { type DrawingResult } from "../drawing";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import type { CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import { lengthwise, strutIds, withoutStruts } from "./struts";

const RING = ['nový díl "Mezikruží"', "skica XZ: čára 0 40 60 40 60 50 0 50 uzavřít", "rotovat osa X", "skica XZ: čára 0 120 60 120 60 130 0 130 uzavřít", "rotovat osa X", "kvádr 40 8 74 v 10 -4 48", "pole kruhové 6 osa X", "materiál S235JR"];
/** Které části řezu XZ mají šrafy? Oblasti v souřadnicích dílu [x0, z0, x1, z1]. */
async function hatched(run: Awaited<ReturnType<typeof testKit>>, lines: string[]) {
  const x = await run(lines);
  const [doc, s] = [x.doc, x.doc.drawings![0]];
  const res = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
  const v = res.views.find((q) => q.key === "section")!;
  const mid = res.polys.filter((p) => p.layer === "hatch").map((p) => [v.x0 + ((p.pts[0][0] + p.pts[1][0]) / 2 - v.px) / v.s, v.y0 + ((p.pts[0][1] + p.pts[1][1]) / 2 - v.py) / v.s]);
  const zones = { vzpěra: [12, 52, 48, 118], náboj: [0, 40, 60, 50], věnec: [0, 120, 60, 130], hřídel: [0, 20, 60, 40] };
  return Object.entries(zones).filter(([, [a, b, c, d]]) => mid.some((q) => q[0] > a && q[0] < c && -q[1] > b && -q[1] < d)).map(([n]) => n);
}

describe("MO28-48 ramena v podélném řezu", () => {
  it("co je rameno, ví postup dílu a tvar řezu", () => {
    const f = (x: object[]) => ({ kind: "part", features: x }) as unknown as CadDoc;
    const pole = { id: "p", type: "pattern", kind: "circular", count: 6, featureId: "a" };
    expect([...strutIds(f([{ id: "a", type: "extrude", mode: "add" }, pole]))]).toEqual(["a", "p"]);
    expect(withoutStruts(f([{ id: "a", type: "extrude", mode: "cut" }, pole]))).toBeNull(); // kruh kapes
    expect(withoutStruts(f([{ id: "a", type: "cylinder", mode: "add" }, pole]))).toBeNull(); // kruh nálitků
    expect(withoutStruts(f([{ id: "a", type: "extrude", mode: "add" }]))).toBeNull(); // samotná stěna
    expect(lengthwise(8, 40, 74)).toBe(true);
    expect(lengthwise(74, 40, 8)).toBe(false); // napříč
    expect(lengthwise(30, 40, 35)).toBe(false); // nízký nálitek
  });
  it("díl: vzpěra bez šraf, náboj a věnec šrafované", async () => {
    expect(await hatched(await testKit(), [...RING, "výkres A2 měřítko 1:1 pohledy přední,levý řez XZ"])).toEqual(["náboj", "věnec"]);
  }, 200_000);
  it("sestava: totéž u dílu na svém místě, díl vedle zůstane šrafovaný", async () => {
    expect(await hatched(await testKit(), [...RING, 'nový díl "Trubka"', "trubka 80 40 60 osa X", 'nová sestava "Stroj"', 'vložit "Mezikruží" v 0 0 0', 'vložit "Trubka" v 0 0 0', "výkres A2 měřítko 1:1 pohledy přední,levý řez XZ"])).toEqual(["náboj", "věnec", "hřídel"]);
  }, 200_000);
});
