import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { fitsOfBrief, readBrief } from "./brief-read";
import { generalOfBrief, saysNoDrawing } from "./no-drawing";
import { plan } from "./plan";
import { specLines, SpecError, type PartSpec } from "./task-spec";

const deska: PartSpec = { shape: "plate", length: 90, width: 70, thickness: 15 };
const script = (p: ReturnType<typeof plan>) => ("kind" in p ? `${p.model}\n${p.drawing.join("\n")}` : `CHYBÍ ${JSON.stringify(p.missing)}`);

describe("díl bez výkresu ze zadání (BD28-14)", () => {
  it("slova „bez výkresu“ ve třech jazycích; obyčejná poptávka je nemá", () => {
    for (const t of ["kostka bez výkresu", "bezvýkresová dokumentace", "no drawing, please", "without a drawing", "model-based definition", "with PMI", "ohne Zeichnung", "zeichnungslos fertigen"]) expect(saysNoDrawing(t), t).toBe(true);
    for (const t of ["deska 100 × 50 × 10 s výkresem", "plate and drawing", "mit Zeichnung", undefined]) expect(saysNoDrawing(t), t).toBe(false);
  });
  it("strana řečená slovem dostane svou drsnost a rovinnost, zbytek platí pro celý díl", () => {
    expect(generalOfBrief("spodní plocha Ra 0,8 a rovinnost 0,02, horní Ra 1,6, ostatní Ra 3,2, ISO 2768-mK", deska)).toEqual({
      general_tolerance: "ISO 2768-mK", roughness: 3.2, missing: [], faces: [{ side: "bottom", roughness: 0.8, flatness: 0.02 }, { side: "top", roughness: 1.6 }],
    });
    expect(generalOfBrief("bottom face Ra 1.6 flatness 0.05").faces).toEqual([{ side: "bottom", roughness: 1.6, flatness: 0.05 }]);
    expect(generalOfBrief("Unterseite Ra 0,8, Ebenheit 0,03").faces).toEqual([{ side: "bottom", roughness: 0.8, flatness: 0.03 }]);
    expect(generalOfBrief("Ra 0,8 na spodní ploše", deska).faces).toEqual([{ side: "bottom", roughness: 0.8 }]);
  });
  it("plocha, ze které strana neplyne, je otázka – neodhaduje se", () => {
    for (const t of ["dosedací plocha Ra 0,8", "díra dole Ra 0,8", "čelo Ra 1,6", "rovinnost 0,02"]) {
      const r = generalOfBrief(t, deska);
      expect(r.faces, t).toEqual([]);
      expect(r.missing, t).toHaveLength(1);
    }
    // horní plocha příruby s nábojem může být čelo příruby i náboje; hřídel spodek nemá
    expect(generalOfBrief("horní plocha Ra 0,8", { shape: "disc", hub: { diameter: 80, height: 30 } }).missing).toHaveLength(1);
    expect(generalOfBrief("spodní plocha Ra 0,8", { shape: "shaft" }).missing).toHaveLength(1);
  });
  it("číslo s uložením za dírou nebo hřídelem je průměr", () => {
    for (const [t, d, fit] of [["center hole 25 H7 through", 25, "H7"], ["shaft 40 h6", 40, "h6"], ["čep 18 h6", 18, "h6"], ["Bohrung mittig 30 H7", 30, "H7"]] as const) expect(fitsOfBrief(t), t).toEqual({ fits: [expect.objectContaining({ d, fit })], lost: [] });
    expect(fitsOfBrief("drážka 8 P9").lost).toEqual(["8 P9"]);
    expect(readBrief("Plate 100 x 60 x 12 mm, steel S355J2, center hole 25 H7 through, 4 holes 7 mm 10 mm from edges.").missing).toEqual([]);
  });
  it("balík se slovy „bez výkresu“ nemá výkres, zadání se stranou má značku v modelu i s výkresem", () => {
    const brief = "Deska 90 × 70 × 15 z C45, spodní plocha Ra 0,8, díra Ø20 H7 uprostřed";
    const bez = script(plan({ goal: "package", brief: `${brief}, bez výkresu` } as never, "deska"));
    expect(bez).not.toMatch(/^výkres/mu);
    for (const l of ["tolerance plocha spodní Ra 0,8", "tolerance plocha Ø20 H7", "tolerance obecná ISO 2768-mK", "barvy podle tolerancí", "bez výkresu balíček"]) expect(bez).toContain(l);
    expect(parseAgentText(bez).errors).toEqual([]);
    for (const w of ["model s tolerancemi místo výkresu", "model with tolerances instead of a drawing", "statt Zeichnung", "nur Modell mit Toleranzen"]) expect(script(plan({ goal: "package", brief: `${brief}, ${w}` } as never, "deska"))).not.toMatch(/^výkres/mu);
    const s = script(plan({ goal: "package", brief } as never, "deska"));
    expect(s).toContain("tolerance plocha spodní Ra 0,8");
    expect(s).toMatch(/^výkres z modelu$/mu);
  });
  it("pole dílu: strany, drsnost a obecná tolerance; chybné pole se jmenuje", () => {
    expect(specLines({ ...deska, general_tolerance: "ISO 2768-fH", roughness: 1.6, faces: [{ side: "left", flatness: 0.01 }] })).toEqual(["tolerance obecná ISO 2768-fH Ra 1,6", "tolerance plocha levá rovinnost 0,01"]);
    const field = (p: Partial<PartSpec>) => {
      try {
        return specLines({ ...deska, ...p }).join();
      } catch (e) {
        return (e as SpecError).field;
      }
    };
    expect(field({ general_tolerance: "přesně" })).toBe("general_tolerance");
    expect(field({ faces: [{ side: "nahoře" as never, roughness: 1 }] })).toBe("faces[0].side");
    expect(field({ faces: [{ side: "top" }] })).toBe("faces[0]");
  });
});
