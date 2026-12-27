import { describe, expect, it } from "vitest";
import { emptyDraftDoc } from "../doc";
import { applyDraftText } from "../agent";
import type { DraftModel } from "../model";

/** deska na hladině OBRYS, aktuální hladina 0 bez volby uživatele (jako po otevření souboru) */
const plate = async (more = "") => {
  const d = await applyDraftText(emptyDraftDoc("t"), `hladina nová OBRYS tloušťka 0.5\nhladina nastavit OBRYS\núsečka 0,0 120,0 120,80 0,80 uzavřít\n${more}\nhladina nastavit 0`);
  const m = d.doc.draft!;
  const { clayerset: _x, ...vars } = m.vars;
  return { ...d.doc, draft: { ...m, vars } as DraftModel };
};
const last = (m: DraftModel, type: string) => m.entities.filter((e) => e.type === type).at(-1)!;

describe("převzetí hladiny obrysu (w27, 2. dávka)", () => {
  it("díra, drážka, kružnice, obdélník i mnohoúhelník uvnitř mají hladinu obrysu, osy svou", async () => {
    const r = await applyDraftText(await plate(), "díra 12 60,40\nkružnice 20,20 4\ndrážka 8 80,20 100,20\nobdélník 10,50 30,70\nmnohoúhelník 6 95,60 vepsaný 8");
    expect(r.results.every((x) => x.ok)).toBe(true);
    const m = r.doc.draft!;
    expect(m.entities.filter((e) => e.type === "circle" || e.type === "polyline").map((e) => e.layer)).toEqual(["OBRYS", "OBRYS", "OBRYS", "OBRYS", "OBRYS"]);
    expect(last(m, "line").layer).toBe("OSY");
    expect(r.log.join("\n")).toContain("„OBRYS“");
  });
  it("výslovně zvolená hladina platí, mimo obrys a přes okraj také", async () => {
    const d = await plate();
    const a = await applyDraftText(d, "kružnice 200,40 5\nkružnice 120,40 5\nkružnice 60,40 300");
    expect(a.doc.draft!.entities.filter((e) => e.type === "circle").map((e) => e.layer)).toEqual(["0", "0", "0"]);
    const b = await applyDraftText(d, "hladina nastavit 0\nkružnice 60,40 5");
    expect(last(b.doc.draft!, "circle").layer).toBe("0");
  });
  it("rámeček listu není obrys; větší kružnice kolem díry leží v desce", async () => {
    const f = await applyDraftText(emptyDraftDoc("t"), "hladina nová LINKY\nhladina nastavit LINKY\nobdélník 0,0 297,210\nhladina nastavit 0");
    const m = f.doc.draft!;
    const r = await applyDraftText({ ...f.doc, draft: { ...m, vars: { ...m.vars, clayerset: undefined } } }, "kružnice 60,40 5");
    expect(last(r.doc.draft!, "circle").layer).toBe("0");
    const p = await applyDraftText(await plate("kružnice 60,40 3"), "kružnice 60,40 9");
    expect(last(p.doc.draft!, "circle").layer).toBe("OBRYS");
  });
  it("velký výkres: 300 kružnic přibude rychle", async () => {
    const d = await plate(Array.from({ length: 300 }, (_, i) => `úsečka ${i},100 ${i},200`).join("\n"));
    const t = performance.now();
    await applyDraftText(d, Array.from({ length: 300 }, (_, i) => `kružnice ${5 + (i % 100)},${5 + (i % 70)} 0.4`).join("\n"));
    expect(performance.now() - t).toBeLessThan(8000);
  });
});
