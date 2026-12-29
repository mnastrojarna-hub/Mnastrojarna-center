/** Vlna 26 (V26-05): tepelné zpracování, tvrdost a povrchová úprava – doslova ze zadání, nikdy vymyšlené. */
import { describe, expect, it } from "vitest";
import type { CadDoc } from "../types";
import { briefTreatments, fillTreatments, treatmentGaps } from "./treatment";
import { testKit } from "./testkit";

describe("w26 úpravy dílu ze zadání", () => {
  it("čte doslova ve třech jazycích, zákaz a normalizovaný díl ne", () => {
    expect(briefTreatments(["Střižník Ø10, materiál 1.2379, kalit na 58–60 HRC, černit."])).toEqual({ heatTreatment: "kalit", hardness: "58–60 HRC", surfaceTreatment: "černit" });
    expect(briefTreatments(["Hřídel 1.7131, cementovat a kalit 60+2 HRC"])).toEqual({ heatTreatment: "cementovat a kalit", hardness: "60+2 HRC" });
    expect(briefTreatments(["Pin hardened to 58 HRC, zinc plated"])).toEqual({ heatTreatment: "hardened", hardness: "58 HRC", surfaceTreatment: "zinc plated" });
    expect(briefTreatments(["Bolzen gehärtet 58 HRC, brüniert"])).toEqual({ heatTreatment: "gehärtet", hardness: "58 HRC", surfaceTreatment: "brüniert" });
    expect(briefTreatments(["Deska 100×50×10, bez kalení, nekalit, ocel 1.0570"])).toEqual({});
    expect(briefTreatments(["Deska pro kalený kolík ISO 8734 6×30, plate not hardened"])).toEqual({});
    expect(briefTreatments(["kalit 54 HRC", "doplněk: tvrdost 58 HRC"])).toEqual({ heatTreatment: "kalit", hardness: "58 HRC" });
    expect(briefTreatments(["Calibrated part, 4 holes, cementový podstavec?"]).hardness).toBeUndefined();
  });
  it("vlastní hodnotu razítka nepřepíše; oblastní úprava plochy a poznámka platí za splněné", () => {
    const brief = ["kalit 58 HRC, černit"];
    const f = fillTreatments({ heatTreatment: "kaleno a popuštěno" }, brief);
    expect(f.meta).toEqual({ heatTreatment: "kaleno a popuštěno", hardness: "58 HRC", surfaceTreatment: "černit" });
    expect(f.added.length).toBe(2);
    const doc = (meta: object, functional: object[] = []) => ({ kind: "part", drawings: [{ meta }], functional }) as unknown as CadDoc;
    expect(treatmentGaps(brief, doc({})).map((g) => g.want)).toEqual(["kalit", "58 HRC", "černit"]);
    expect(treatmentGaps(brief, doc(f.meta))).toEqual([]);
    expect(treatmentGaps(brief, doc({ note: "Černit" }, [{ kind: "treatment", what: "heat", text: "58 HRC" }]))).toEqual([]);
  });
  it("výkres auto je zapíše do razítka a do PDF; list bez nich ztratí body a předat ho drží K POTVRZENÍ s příkazem", async () => {
    const run = await testKit();
    const base = ['zakázka začít model "Střižník"', 'zadání "Střižník Ø10 × 60, materiál 1.2379, kalit na 58–60 HRC, černit."', "válec 10 60", "materiál 1.2379"];
    const x = await run([...base, "výkres auto", "výkres hodnocení", "předat"]);
    expect(x.txt).toMatch(/razítko ze zadání: Tepelné zpracování: kalit, Tvrdost: 58–60 HRC, Povrchová úprava: černit/);
    expect(x.doc.drawings![0].meta).toMatchObject({ heatTreatment: "kalit", hardness: "58–60 HRC", surfaceTreatment: "černit" });
    expect(x.txt).not.toMatch(/ze zadání \(„[^“]*“\) na výkrese chybí/);
    const y = await run([...base, "výkres A4 pohledy přední", "výkres hodnocení", "předat"]);
    expect(y.txt).toMatch(/−5 drsnost: Tvrdost ze zadání \(„58–60 HRC“\) na výkrese chybí → výkres razítko tvrdost="58–60 HRC"/);
    expect(y.txt).toMatch(/doplň: výkres razítko povrch="černit"/);
  }, 200_000);
});
