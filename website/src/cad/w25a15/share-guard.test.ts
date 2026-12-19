/** Vlna 25 a15: běh ze zdrojového stromu ani test nesdílí do skutečného úložiště odkazů (nalezeno při stavbě kola v CLI). */
import { describe, expect, it } from "vitest";
import { guardedShareStore } from "../cli/share-guard";

describe("úložiště odkazů v CLI ze zdrojového stromu", () => {
  it("checkout / test bez --share-store → off (dlouhý odkaz, nic se neodešle)", () => {
    expect(guardedShareStore({ MNCAD_REPORT_CHECKOUT: "1" }, undefined)).toBe("off");
    expect(guardedShareStore({ VITEST: "true" }, undefined)).toBe("off");
    expect(guardedShareStore({ MNCAD_E2E: "1" }, undefined)).toBe("off");
  });
  it("výslovná volba vyhrává; MNCAD_SHARE=1 vědomě povolí výchozí úložiště", () => {
    expect(guardedShareStore({ MNCAD_REPORT_CHECKOUT: "1" }, "http://127.0.0.1:3916/cad/share/")).toBe("http://127.0.0.1:3916/cad/share/");
    expect(guardedShareStore({ MNCAD_REPORT_CHECKOUT: "1", MNCAD_SHARE: "1" }, undefined)).toBeUndefined();
  });
  it("distribuce (npx mncad) beze změny", () => {
    expect(guardedShareStore({}, undefined)).toBeUndefined();
  });
});
