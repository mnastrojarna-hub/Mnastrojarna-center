/** Vlna 28 (MO28): popisy děr na výkresech rotačních dílů motoru. Vlastní syntetické díly. */
import { beforeAll, describe, expect, it } from "vitest";
import { memoryFileSink } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { hostOf, realKernel } from "../w26drobnosti/real-run";

/** texty na listu (z vydaného DXF): kóty, popisy děr */
async function sheet(name: string, model: string): Promise<string[]> {
  const host = hostOf((await realKernel()) as unknown as KernelApi);
  const files = memoryFileSink();
  await runScript(new MemoryWorkspace(), `nový díl "${name}"\n${model}\nvýkres auto\nvýkres dokótovat\nvýkres export dxf rozpracované`, { ...host, files });
  const dxf = [...files.files.values()].map((q) => new TextDecoder().decode(q.data)).join("\n");
  return [...dxf.matchAll(/^ *1\r?\n(.*U\+(?:00D8|00D7|21A7).*)$/gm)].map((m) => m[1].trim().replace(/\\U\+([0-9A-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
}
const holes = (t: string[]) => t.filter((x) => /×/.test(x) || /^Ø(?:5|10|12)$/.test(x)).sort();

describe("MO28: díry na výkresu disku a skříně", () => {
  beforeAll(async () => void (await realKernel()), 120_000);
  it("slepé díry na odvrácené straně disku", async () => {
    const t = await sheet("disk", "skica XZ: čára 0 40 0 150 60 150 60 40 uzavřít\nrotovat osa X\nválec 10 30 v 30 0 110 osa X odebrat\npole kruhové 12 osa X");
    // roztečná kružnice a jeden popis – dřív výška každé díry zvlášť (pohled z druhé strany díry neukázal)
    expect(t).toContain("Ø220");
    expect(holes(t)).toEqual(["12× Ø10"]);
  }, 120_000);
  it("příčné díry po obvodu skříně", async () => {
    const t = await sheet("skrin", "skica XZ: čára 0 90 0 100 120 100 120 90 uzavřít\nrotovat osa X\nválec 12 40 v 40 0 75 směr 0 0 1 odebrat\npole kruhové 12 osa X");
    expect(holes(t)).toEqual(["12× Ø12 skrz rovnoměrně"]);
  }, 120_000);
  it("díry příruby, které projdou i kuželovou stěnou", async () => {
    const t = await sheet("kuzel", "skica XZ: čára 0 72 0 100 5 100 5 78 40 112 120 112 120 106 42 106 uzavřít\nrotovat osa X\nválec 5 40 v -5 0 92 osa X odebrat\npole kruhové 12 osa X");
    expect(holes(t)).toEqual(["12× Ø5 skrz rovnoměrně"]);
    expect(t).toContain("Ø184");
  }, 120_000);
  it.each([16, 12])("stejné díry na dvou přírubách (12 a %i)", async (n) => {
    const t = await sheet("priruby", `skica XZ: čára 0 72 0 100 5 100 5 78 40 112 95 112 95 130 100 130 100 106 42 106 uzavřít\nrotovat osa X\nválec 5 40 v -5 0 92 osa X odebrat\npole kruhové 12 osa X\nválec 5 10 v 92 0 121 osa X odebrat\npole kruhové ${n} osa X\nválec 12 40 v 60 0 90 směr 0 0 1 odebrat\npole kruhové 10 osa X`);
    expect(holes(t)).toEqual(["10× Ø12 skrz rovnoměrně", "12× Ø5 skrz rovnoměrně", `${n}× Ø5 skrz rovnoměrně`]);
    expect(t).toEqual(expect.arrayContaining(["Ø184", "Ø242"]));
  }, 120_000);
});
