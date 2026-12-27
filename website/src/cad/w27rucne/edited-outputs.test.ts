import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { recordOutput, sha256 } from "../w25hook2/out-ledger";
import { editedOutputs } from "./edited-outputs";

it("MG27-13: přepsaný výstup a upravená kopie se poznají, nedotčené a cizí soubory ne", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-edit-"));
  try {
    const put = (n: string, s: string, own = false) => {
      fs.writeFileSync(path.join(dir, n), s);
      if (own) recordOutput(dir, n, sha256(s));
    };
    expect(editedOutputs(dir)).toEqual([]);
    for (const n of ["dil.step", "list.dxf", "dil.mncad"]) put(n, `MNCAD ${n}`, true);
    put("dil-kopie.step", "MNCAD dil.step"); // beze změny přejmenovaný
    put("dil_nakup.step", "ISO-10303-21 jiný CAD"); // cizí soubor bez štítku
    put("jiny.step", "MNCAD jiný");
    expect(editedOutputs(dir)).toEqual([]);
    put("dil_barvy.step", "MNCAD dil.step + COLOUR_RGB");
    put("list.dxf", "MNCAD list.dxf přepsaný");
    put("dil.mncad", "uložil člověk");
    expect(editedOutputs(dir)).toEqual(["dil_barvy.step", "list.dxf"]);
    put("list.dxf", "MNCAD nový export", true);
    expect(editedOutputs(dir)).toEqual(["dil_barvy.step"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
