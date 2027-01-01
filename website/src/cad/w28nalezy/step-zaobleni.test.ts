/** MT28-18: zaoblení hran splinu – STEP projde přesnou kontrolou i po načtení; jinak hláška jmenuje prvek. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as r from "replicad";
import { shapeOfDoc } from "../asm-kernel";
import { exactCheck } from "../check";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { exportStats } from "../export-verify";
import { readStepRefine } from "../formats/step-pcurves";
import { writeStepFile } from "../formats/export";
import { runReal } from "../w26drobnosti/real-run";
import { badFaceFeatures } from "./bad-face-owner";

const build = async (file: string) => {
  const ws = new MemoryWorkspace();
  await runReal(fs.readFileSync(path.join(__dirname, "vzorky", file), "utf8"), {}, ws);
  const doc = ws.present();
  return { doc, shape: (await shapeOfDoc(doc))! };
};

describe("MT28-18: STEP se zaoblenými hranami splinu", () => {
  for (const f of ["packa.txt", "zrcatko.txt"])
    it(f, async () => {
      const { doc, shape } = await build(f);
      const bytes = writeStepFile(shape);
      const st = await exportStats(doc, bytes, "step");
      expect(st.model.validExact).toBe(true);
      expect(st.file.validExact).toBe(true);
      expect(Math.abs(st.file.volume - st.model.volume) / st.model.volume).toBeLessThan(1e-4);
      // hrany se od ploch nehnou o víc než setiny mikrometru a soubor to přizná v hlavičce
      expect(readStepRefine(bytes)!.devAfter).toBeLessThan(2e-5);
      const back = await r.importSTEP(new Blob([bytes as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
    }, 200_000);

  it("vadné plochy souboru patří prvku ve stromu", async () => {
    const { doc, shape } = await build("packa.txt");
    const file = await r.importSTEP(new Blob([writeStepFile(shape) as BlobPart]));
    const faces = (file as r.Shape3D).faces;
    const id = (t: string) => faces.findIndex((x) => x.geomType === t) + 1;
    expect(await badFaceFeatures(doc, file, [id("EXTRUSION_SURFACE")])).toEqual(["Vysunutí 1"]);
    const round = faces.findIndex((x) => x.geomType === "BSPLINE_SURFACE" || x.geomType === "TORUS") + 1;
    expect((await badFaceFeatures(doc, file, [round]))[0]).toMatch(/^Zaoblení/);
  }, 200_000);
});
