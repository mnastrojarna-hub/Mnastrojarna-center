/**
 * Integrace kola 17: týž materiál knihovny v jiném jazyce rozhraní není NESHODA protokolu předlohy
 * (souhra S17-12 popisky materiálů v jazyce čtení × protokol 1 : 1; CLI16-10 cs = en).
 */
import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { MATERIALS } from "@/lib/mesh-metrics";
import { libraryMaterialId, sameLibraryMaterial } from "./material-alias";

afterEach(() => setLang("cs"));

describe("integrace kola 17 – materiál knihovny napříč jazyky", () => {
  it("EN rozhraní: razítko „Steel“ = předloha „Ocel“, jiný materiál ne", () => {
    setLang("en");
    expect(MATERIALS[0].label).toBe("Steel");
    expect(sameLibraryMaterial("Steel", "Ocel")).toBe(true);
    expect(sameLibraryMaterial("Steel", "Nerez")).toBe(false);
    expect(sameLibraryMaterial("Steel", "S235")).toBe(false);
    expect(libraryMaterialId("ocel")).toBe("ocel");
  });
  it("DE a CS rozhraní: Ocel = Steel = Stahl", () => {
    setLang("de");
    expect(sameLibraryMaterial(MATERIALS[0].label, "Ocel")).toBe(true);
    expect(sameLibraryMaterial("Steel", "Ocel")).toBe(true);
    setLang("cs");
    expect(sameLibraryMaterial("Ocel", "Steel")).toBe(true);
    expect(sameLibraryMaterial("Ocel", "Hliník")).toBe(false);
    expect(libraryMaterialId("")).toBeUndefined();
  });
});
