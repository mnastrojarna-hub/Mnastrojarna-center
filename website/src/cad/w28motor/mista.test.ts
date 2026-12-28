/** KT28-10: hodnoty úhlů, písmena skupin děr a názorný pohled si na listu najdou volné místo. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal } from "../w26drobnosti/real-run";
import { dimsOverIso } from "../w27vykres/spread";

const run = async (model: string) => {
  const r = await runReal(`nový díl "D"\nmateriál hliník\n${model}\nvýkres auto\nvýkres dokótovat\nvýkres stav`, {}, new MemoryWorkspace());
  return typeof r === "string" ? r : ((r as { text?: string }).text ?? JSON.stringify(r));
};

describe("KT28-10: volná místa na listu", () => {
  it("unášeč s vybráními po obvodu: úhly šikmých hran bez překryvu", async () => {
    const t = await run(
      "válec 201 5\nválec 62 20 v 0 0 -5 odebrat\nskica XY odsazení -5: čára -11 -52 9 -51 23 -83 12 -94 -23 -86 uzavřít\nvysunout 20 odebrat\npole kruhové 6 osa Z\ndíra 6.6 skrz v 42 0\npole kruhové 6 osa Z",
    );
    expect(t).not.toMatch(/drawing\.overlap/);
    expect(t).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
  }, 200_000);

  it("ráfek s největším průměrem na hraně kužele je souosý", async () => {
    const t = await run("skica XZ: čára 60 0 80 0 90 -12 100 -14 98 -8 92 -6 92 6 98 8 100 14 90 12 80 10 60 10 uzavřít\nrotovat");
    expect(t).not.toMatch(/chybí \d+ \([^)]*\): poloha osy/);
    expect(t).not.toMatch(/drawing\.dims-incomplete/);
  }, 200_000);

  it("kóta přes názorný pohled se pozná jen u kóty jiného pohledu", () => {
    const line = (y: number) => ({ layer: "dim" as const, pts: [[0, y], [100, y]] as [number, number][], u: "dim:k" });
    const iso = [[[40, 40], [60, 40]], [[60, 40], [60, 60]], [[60, 60], [40, 60]], [[40, 60], [40, 40]]].map((pts) => ({ layer: "visible" as const, pts: pts as [number, number][], v: "iso" }));
    const sheet = (y: number, view: string) => ({
      polys: [...iso, line(y)], texts: [], tables: [], frameRect: { x: 0, y: 0, w: 200, h: 200 },
      views: [{ key: "iso", px: 40, py: 40, w: 20, h: 20, s: 1 }], isoRect: { x: 40, y: 40, w: 20, h: 20 }, dimView: { k: view },
    }) as unknown as Parameters<typeof dimsOverIso>[0];
    expect(dimsOverIso(sheet(80, "front"))).toBe(false);
    expect(dimsOverIso(sheet(50, "iso"))).toBe(false);
    expect(dimsOverIso(sheet(50, "front"))).toBe(true);
  });
});
