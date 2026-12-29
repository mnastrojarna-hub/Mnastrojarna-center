/** Q26-14d: HSS-E-PM v databázi materiálů (hustota, zařazení), 12.9 a VDSiCr jsou ocel; materiál „?“ = otevřená otázka bez ⚠ o hustotě. */
import { describe, expect, it } from "vitest";
import { MATERIALS } from "@/lib/mesh-metrics";
import { materialClass } from "../agent-strict";
import { densityConfirmed, designationNote, designationPatch } from "../material-designation";
import { stateWarnOpen } from "../w25pravda18/run-warn";
import { coded, runReal, texts } from "./real-run";

describe("Q26-14d materiály", () => {
  it("rychlořezná ocel má vlastní třídu s hustotou 8,1; 12.9 a VDSiCr jsou ocel", () => {
    for (const n of ["HSS-E-PM", "HSS-E", "HSS", "HSS-PM", "HSS-Co5", "HS6-5-2", "HS6-5-2-5", "1.3343"]) expect(materialClass(n), n).toBe("hss");
    expect(MATERIALS.find((m) => m.id === "hss")?.density).toBe(8.1);
    expect(designationPatch("HSS-E-PM")).toEqual({ materialName: "HSS-E-PM", material: "hss" });
    expect(designationNote("HSS-E-PM", "hss")?.code).toBe("material.class");
    expect(materialClass("12.9")).toBe("ocel");
    expect(materialClass("VDSiCr")).toBe("ocel");
    // sousední označení zůstávají, kde byla
    expect(materialClass("1.3505")).toBe("ocel");
    expect(materialClass("Hardox 400")).toBeNull();
  });
  it("„?“ není označení materiálu: žádná hláška o hustotě, hmotnost nepotvrzená, bod K POTVRZENÍ", () => {
    expect(designationNote("?", "ocel")).toBeNull();
    expect(densityConfirmed({ material: "ocel", materialName: "?" })).toBe(false);
    expect(stateWarnOpen({ kind: "part", material: "ocel", materialName: "?" }, [])).toHaveLength(1);
    // neznámé označení dál dává ⚠ předpoklad hustoty
    expect(designationNote("Hardox 400", "ocel")?.code).toBe("material.density-assumed");
  });
  it("skript: materiál HSS-E-PM a razítko s materiálem „?“ projdou přísným režimem bez material.density-assumed", async () => {
    const hss = await runReal('nový díl "Fréza"\npřísně\nválec 10 60\nmateriál HSS-E-PM\nstav');
    expect(coded(hss).filter((c) => /density-assumed/.test(c)), texts(hss).join("\n")).toEqual([]);
    expect(hss.stopped).toBeUndefined();
    expect(texts(hss).join("\n")).toMatch(/HSS-E-PM.*8[,.]1 g\/cm³/);
    const q = await runReal('nový díl "Kolo"\npřísně kromě drawing.\nválec 40 20\nvýkres A4 pohledy přední,horní\nvýkres razítko název="Kolo" materiál="?"');
    expect(coded(q).filter((c) => /density-assumed/.test(c)), texts(q).join("\n")).toEqual([]);
    expect(q.stopped).toBeUndefined();
    expect(texts(q).filter((t) => /otevřená otázka \(R23\)/.test(t)).length, texts(q).join("\n")).toBe(1);
    const m = await runReal('nový díl "Kolo"\npřísně\nválec 40 20\nmateriál ?');
    expect(coded(m), texts(m).join("\n")).toEqual([]);
    expect(texts(m).filter((t) => /otevřená otázka \(R23\)/.test(t)).length).toBe(1);
  }, 120_000);
});
