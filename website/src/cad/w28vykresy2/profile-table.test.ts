/** MO28-59, MO28-42: obrys rotačního dílu v tabulce bodů, opakované drážky v detailu – list úplně okótovaný a bez překryvů. */
import { describe, expect, it } from "vitest";
import { isMissing } from "../dim-complete";
import { sheetDimCheck } from "../drawing-dimcheck";
import { withAnnotations, type DrawingResult } from "../drawing";
import { overlapsAll } from "../w26vykres/frame-gap";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { testKit } from "../w26vykres/testkit";
import { patterns, type RT } from "./profile-points";
import { tableDims } from "./profile-table";

/** vymyšlený buben: pět rybinových drážek na kuželovém plášti, uvnitř pět kotoučů s patkou */
function drum(): string[] {
  const top: string[] = [];
  const low: string[] = [];
  for (let i = 0; i < 5; i++) {
    const [x, r] = [20 + i * 60, 150 + i * 9];
    const k = 1 - i * 0.05;
    top.push(`${x} ${r}`, `${x + 10 * k} ${r}`, `${x + 10 * k} ${r - 6}`, `${x + 5 * k} ${r - 6}`, `${x + 5 * k} ${r - 13}`, `${x + 31 * k} ${r - 13}`, `${x + 31 * k} ${r - 6}`, `${x + 26 * k} ${r - 6}`, `${x + 26 * k} ${r}`, `${x + 36 * k} ${r}`, `${x + 36 * k} ${r + 4}`);
    low.unshift(`${x + 11} ${r - 25}`, `${x + 11} 95`, `${x + 8} 88`, `${x + 8} 70`, `${x + 28} 70`, `${x + 28} 88`, `${x + 25} 95`, `${x + 25} ${r - 24}`);
  }
  return [`skica XZ: čára ${top.join(" ")} 310 190 310 165 ${low.join(" ")} 20 125 uzavřít`, "rotovat osa X"];
}

describe("MO28-59 body obrysu", () => {
  it("opakovaný prvek najde podle sledu hran, i když se jeho velikost mění", () => {
    const pts: RT[] = [];
    for (let i = 0; i < 4; i++) for (const [t, r] of [[0, 10], [4, 10], [4, 7], [2, 7], [2, 4], [10, 4], [10, 7], [8, 7], [8, 10]]) pts.push({ t: i * 100 + t * (1 + i * 0.1), r: 200 + i * 5 + r * (1 + i * 0.1) });
    const p = patterns(pts);
    expect(p).toHaveLength(1);
    expect(p[0].runs).toHaveLength(4);
    expect(p[0].runs[0].length).toBeGreaterThanOrEqual(8);
  });

  it("buben: tabulka a detail „5×“, v řezu nejvýš 25 kót, nic nechybí a nic se nekryje", async () => {
    const run = await testKit();
    const { doc, txt } = await run([...drum(), "výkres auto"]);
    const sheet = doc.drawings![0];
    const o = sheetOptions(sheet);
    const res = (await run.kernel.drawing(doc, sheetMeta(doc, sheet, 0), o)) as DrawingResult;
    expect(txt).toMatch(/obrys v tabulce bodů/);
    expect(o.profileTable).toBeTruthy();
    expect(["A3", "A2", "A1"]).toContain(res.sheet.name);
    const out = withAnnotations(res, sheet.annotations);
    expect(overlapsAll(out)).toBe(0);
    expect(sheet.annotations.filter((a) => a.type === "dim" && a.view === res.profile!.view).length).toBeLessThanOrEqual(25);
    const dc = sheetDimCheck(doc, out, sheet.annotations, o)!;
    expect(dc.items.filter(isMissing).map((q) => q.id)).toEqual([]);
    expect(out.texts.map((t) => t.s)).toContain("Body obrysu – délka L od levého čela řezu");
    expect(out.texts.some((t) => /^DETAIL [A-Z] \(\d+:\d+\) 5×$/.test(t.s))).toBe(true);
    // tabulka je kótou jen potud, pokud odpovídá tělesu: posunutý řádek nechá rozměr chybět
    const bad = { ...out, profile: { ...res.profile!, rows: res.profile!.rows.map((q) => ({ ...q, p: [q.p[0], q.p[1] + 3] as [number, number] })) } };
    expect(sheetDimCheck(doc, bad, sheet.annotations, o)!.items.filter(isMissing).length).toBeGreaterThan(5);
    expect(tableDims(res.profile).length).toBeGreaterThan(res.profile!.rows.length);
  }, 300_000);
});
