import { describe, expect, it, vi } from "vitest";
import { emptyDoc, type CadDoc } from "@/cad/types";

vi.mock("./spring-wizard", () => ({
  openSpringWizard: async () => ({ ext: "spring.compression", kind: "compression", data: { d: 2, De: 20, L0: 50, n: 8, material: "1.4310", hand: "left" }, name: "Tlačná pružina", target: "this" }),
}));

import { springFromTable, springPartDoc } from "./create";

describe("QA3-B14 materiál z průvodce pružinou → materiál dílu a razítko", () => {
  it("nový díl: nerez 1.4310 → třída nerez, označení EN 10270-3-1.4310", () => {
    const d = springPartDoc("spring.compression", "P", { material: "1.4310" });
    expect([d.material, d.materialName]).toEqual(["nerez", "EN 10270-3-1.4310"]);
    const sh = springPartDoc("spring.compression", "P", {});
    expect([sh.material, sh.materialName]).toEqual(["ocel", "EN 10270-1-SH"]);
  });
  it("prázdný díl se stane pružinou i s materiálem", async () => {
    let out: CadDoc | null = null;
    const ok = await springFromTable({ doc: emptyDoc("Díl"), isAsm: false, commit: (d) => (out = d), openDocInTab: () => null, insertPart: () => undefined, flash: () => undefined });
    expect(ok).toBe(true);
    expect([out!.material, out!.materialName]).toEqual(["nerez", "EN 10270-3-1.4310"]);
  });
});
