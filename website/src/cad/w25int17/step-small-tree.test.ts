/**
 * Integrace kola 17 (souhra asm S17-04 × w24r8 xa/xb): malá sestava STEP se otevře jako sestava jen s pojmenovaným
 * stromem výrobku; vícetělesový díl (výchozí názvy zapisovače OCCT) zůstane dílem – kontrola přesně valid=1 jako dřív.
 */
import { describe, expect, it } from "vitest";
import { namedStepTree } from "../formats/import-core";

describe("integrace kola 17 – malý strom STEP", () => {
  it("výchozí názvy OCCT = díl, pojmenovaný výrobek = sestava", () => {
    const occt = (n: string) => ({ name: `Open CASCADE STEP translator 8.0 ${n}` });
    expect(namedStepTree({ parts: [occt("1.1"), occt("1.2")], nodes: [occt("1")] })).toBe(false);
    expect(namedStepTree({ parts: [{ name: "" }, occt("2.1")], nodes: [] })).toBe(false);
    expect(namedStepTree({ parts: [{ name: "Deska" }, { name: "Čep" }], nodes: [{ name: "Nástroj" }] })).toBe(true);
    expect(namedStepTree({ parts: [occt("1.1")], nodes: [{ name: "Nástroj" }] })).toBe(true);
  });
});
