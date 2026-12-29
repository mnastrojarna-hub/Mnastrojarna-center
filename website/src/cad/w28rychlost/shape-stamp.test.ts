/** VE28-08: otisk výpočtu tvarů bere všechno, co tvar ovlivní, a nebere rozhraní ani překlady. */
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error – skript sestavení bez typů
import { shapeSources, shapeStamp } from "../../../scripts/otisk-tvaru.mjs";

const files = shapeSources(path.resolve(__dirname, "../../..")) as string[];
describe("otisk tvarů", () => {
  it("stavba dílu, síť a formát uložení", () => {
    for (const f of ["src/cad/build.ts", "src/cad/asm-kernel.ts", "src/cad/w26vykon/lite.ts", "src/cad/w26vykon/lite-codec.ts", "src/cad/assembly.ts", "src/cad/types.ts"]) expect(files).toContain(f);
    expect(files.length).toBeGreaterThan(150);
  });
  it("bez překladů, rozhraní a testů", () => {
    expect(files.filter((f) => /\/i18n\/|^src\/components\/|\.test\./.test(f))).toEqual([]);
  });
  it("stálý", () => {
    expect(shapeStamp()).toMatch(/^t-[0-9a-f]{12}$/);
    expect(shapeStamp()).toBe(shapeStamp());
  });
});
