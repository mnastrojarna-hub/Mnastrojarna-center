import { expect, it } from "vitest";
import { controlHelp } from "../w26gui/control-help";
import type { CadDoc, MateRef } from "../types";
import { fmtNum } from "@/lib/mesh-metrics";
import { teethRatio } from "./teeth-ratio";

const wheel = (id: string, gears: [string, Record<string, unknown>][]) => ({
  id,
  name: id,
  placement: { position: [0, 0, 0], rotation: [0, 0, 0] },
  source: { kind: "part", doc: { app: "mnastrojarna-cad", version: 2, name: id, kind: "part", material: "ocel", features: gears.map(([ext, data], i) => ({ id: `f${i}`, type: "ext", name: ext, ext: `gear.${ext}`, op: "new", data })) } },
});
const doc = {
  app: "mnastrojarna-cad",
  version: 2,
  name: "S",
  kind: "assembly",
  material: "ocel",
  features: [],
  components: [
    wheel("pastorek", [["bevel", { m: 6, z: 24, bore: 40 }]]),
    wheel("kolo", [["bevel", { m: 6, z: 48, bore: 200 }]]),
    wheel("snek", [["worm", { z1: 2 }]]),
    wheel("snekove", [["wormwheel", { z: 41 }]]),
    wheel("hridel", []),
    wheel("dvojkolo", [["spur", { z: 17 }], ["spur", { z: 23 }]]),
    wheel("hreben", [["rack", { n: 30 }]]),
  ],
} as unknown as CadDoc;
const ref = (compId: string): MateRef => ({ compId, face: 0 });

/** MO28-110: díry Ø40 a Ø200 dávaly poměr 5 */
it("převod vazby Ozubená kola je z počtu zubů, ne z průměru děr", () => {
  expect(teethRatio(doc, ref("pastorek"), ref("kolo"))).toBe(2);
  expect(teethRatio(doc, ref("kolo"), ref("pastorek"))).toBe(0.5);
  expect(teethRatio(doc, ref("snek"), ref("snekove"))).toBe(20.5);
  // hřídel, dvojkolo a hřeben: počet zubů záběru neznáme → platí dosavadní odhad z ploch
  for (const id of ["hridel", "dvojkolo", "hreben"]) expect(teethRatio(doc, ref("pastorek"), ref(id))).toBeNull();
});

/** MO28-108: „▾Ozubení – Tlačítko panelu Vypočteno – klepnutím se příkaz provede“ u nadpisu, který jen rozbaluje oddíl */
it("vysvětlivka nadpisu oddílu nemá šipku v názvu", () => {
  expect(controlHelp({ kind: "summary", label: "▾Ozubení", group: "Vypočteno" })).toEqual({ title: "Ozubení", text: "Klepnutím rozbalíte nebo sbalíte podrobnosti." });
  expect(controlHelp({ kind: "summary", label: "▸ Tělo kola (6)" })?.title).toBe("Tělo kola (6)");
});

/** MO28-111: poloha dílu po vazbě 2270; 0; -1e-13 se psala „-0,00“ */
it("číslo zaokrouhlené na nulu nemá minus", () => {
  expect([-1e-13, -0.004, -0, 0.001].map((v) => fmtNum(v, 2))).toEqual(["0,00", "0,00", "0,00", "0,00"]);
  expect(fmtNum(-0.005, 2)).not.toBe("0,00");
  expect(fmtNum(-1234.5, 1).replace(/\s/g, " ").replace("−", "-")).toBe("-1 234,5");
});
