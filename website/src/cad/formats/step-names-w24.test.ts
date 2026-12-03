/**
 * Vlna 24, kolo 2 – Q-B07: STEP sestavy nese názvy sestavy a komponent ve stromu výrobků (dřív každé těleso „Open CASCADE STEP
 * translator …“). Zápis jádrem, přejmenování výrobků podle pořadí těles a zpětné načtení stromu (splitStepAssembly).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { assemblyShape, assemblyStepNames } from "../asm-kernel";
import { emptyAssembly, partComponent } from "../assembly";
import { emptyDoc, type CadDoc } from "../types";
import { nameStepProducts, stepString, writeStepFile } from "./export";
import { splitStepAssembly } from "./step-assembly";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 120_000);

const box = (name: string, s: number): CadDoc => ({ ...emptyDoc(name), kind: "part", features: [{ id: `${name}-b`, name: "Kvádr 1", type: "box", size: [s, s, s], position: [0, 0, 0], centered: false, mode: "new" }] });

describe("Q-B07: názvy výrobků ve STEP sestavy", () => {
  it("řetězec STEP: apostrof, zpětné lomítko a diakritika (\\X2\\)", () => {
    expect(stepString("Deska A")).toBe("Deska A");
    expect(stepString("Ok'n")).toBe("Ok''n");
    expect(stepString("Čep Ø20")).toBe("\\X2\\010C\\X0\\ep \\X2\\00D8\\X0\\20");
  });
  it("export sestavy (i s podsestavou) → strom výrobků s názvy komponent, zpětně načtený", async () => {
    const sub: CadDoc = { ...emptyAssembly("Vedení"), components: [partComponent(box("Pouzdro", 4), { position: [60, 0, 0] }), partComponent(box("Kolík", 3), { position: [70, 0, 0] })] };
    const doc: CadDoc = {
      ...emptyAssembly("Přípravek"),
      components: [
        { ...partComponent(box("Deska", 10)), name: "Základová deska" },
        { ...partComponent(box("Čep", 5), { position: [20, 0, 0] }), name: "Čep Ø20" },
        { ...partComponent(box("Skrytý", 5), { position: [40, 0, 0] }), name: "Skrytý", hidden: true },
        { id: "sub", name: "Vedení", source: { kind: "asm", doc: sub }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } },
      ],
    };
    const shape = (await assemblyShape(doc))!;
    const raw = writeStepFile(shape);
    shape.delete();
    const names = await assemblyStepNames(doc);
    expect([...names.values()]).toEqual(["Přípravek", "Základová deska", "Čep Ø20", "Vedení", "Pouzdro", "Kolík"]);
    const named = nameStepProducts(raw, names);
    const text = new TextDecoder("latin1").decode(named);
    expect(text).not.toMatch(/Open CASCADE STEP translator/);
    expect(text).toContain("PRODUCT('Z\\X2\\00E1\\X0\\kladov\\X2\\00E1\\X0\\ deska'");
    // zpětné načtení: strom výrobků nese názvy (stejná čtečka jako import sestavy STEP)
    const split = splitStepAssembly(named)!;
    expect(split).not.toBeNull();
    const all = [...split.parts.map((p) => p.name), ...split.nodes.map((n) => n.name)];
    for (const n of ["Základová deska", "Čep Ø20", "Pouzdro", "Kolík", "Vedení", "Přípravek"]) expect(all).toContain(n);
    expect(all).not.toContain("Skrytý");
  }, 60_000);
});
