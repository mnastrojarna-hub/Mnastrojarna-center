/** Vlna 26 N21-02: 16 šikmých otvorů na kružnici → kóta i kontrola 16×; u skupiny plochy a důvod vynechání. */
import { describe, expect, it } from "vitest";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { hostOf, realKernel } from "../w26drobnosti/real-run";
import { groupFacesText } from "./hole-groups";

const run = async (lines: string[]) => formatConsole(await runReport(new MemoryWorkspace(), lines.join("\n"), hostOf((await realKernel()) as unknown as KernelApi)));
const f = (v: number) => String(Math.round(v * 1e6) / 1e6).replace(".", ",");
const hole = (i: number) => {
  const a = (i * Math.PI) / 8;
  return `otvor 13 skrz v ${f(80 * Math.cos(a))} ${f(80 * Math.sin(a))} 20 směr ${f(-0.5 * Math.cos(a))} ${f(-0.5 * Math.sin(a))} -0,8660254`;
};
const TAIL = ["materiál S235", "výkres A2 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "výkres kontrola kót"];

describe("N21-02 skupiny otvorů", () => {
  for (const [name, holes] of [
    ["kruhové pole jedné díry", [hole(0), "pole kruhové 16"]],
    ["16 samostatných děr", Array.from({ length: 16 }, (_, i) => hole(i))],
  ] as const)
    it(`${name}: kóta 16× Ø13 a kontrola skupiny 16×, nic nechybí ani „nenalezeno“`, async () => {
      const t = await run(['nový díl "Kruh 16"', "válec 200 20", ...holes, ...TAIL]);
      expect(t).not.toMatch(/✗.*(chyba zápisu|příkaz selhal)/);
      expect(t).toMatch(/16× Ø13/);
      expect(t).toMatch(/→ \d+\. 16× Ø13/);
      expect(t).not.toMatch(/15× Ø13|díra v geometrii nenalezena|na listu \d+× z \d+×/);
      expect(t).not.toMatch(/[✗◐] \d+\. úhel osy/); // úhel osy stačí u jedné díry skupiny
    }, 180_000);
  it("díra načatá hranou patří ke skupině; plochy skupiny a důvody vynechání ve výpisu", async () => {
    // čtyři vývrty Ø13 vysunutím (ne prvkem díra), čtvrtý načatý hranou desky, zaoblení R6,5 zůstává zvlášť
    const t = await run(['nový díl "Deska načatá"', "kvádr 120 60 10", "zaoblit 6,5 hrany svislé", "skica XY: kružnice 13 v 20 30; kružnice 13 v 50 30; kružnice 13 v 80 30; kružnice 13 v 100 56", "vysunout 10 odebrat", ...TAIL]);
    expect(t, t).toMatch(/4× Ø13/);
    expect(t).toMatch(/4× R6,5/);
    expect(t).toMatch(/zahrnuté plochy: F\d+, F\d+, F\d+, F\d+/);
  }, 180_000);
  it("text důvodů", () => {
    expect(groupFacesText([3, 1], [{ face: 137, why: "history" }, { face: 8, why: "part", deg: 90 }])).toBe("zahrnuté plochy: F2, F4 · mimo skupinu: F138 – díra z historie – má vlastní položku s počtem; F9 – neúplný válec 90° (zaoblení, výřez)");
  });
});
