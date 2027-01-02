/**
 * Vlna 25 kolo 19, stopa step – N19-10: ozubená kola stavěná MCADem (s ozubením i polem otvorů) jsou po stavbě přesně platná;
 * neplatné těleso z importovaného souboru dostane ✗ solid.invalid se zdrojem „import“ (ne radu „oprav prvek ve stromu“).
 * Neplatný STEP je syntetický: test A z kola 19 zapsaný cestou BEZ opravy N19-03 (sdílená p-křivka) – po načtení vadná plocha.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { buildDoc } from "../build";
import { writeStepFile } from "../formats/export";
import { conditionCusps } from "../formats/step-cusps";
import { refinePcurves } from "../formats/step-pcurves";
import { reseamSpheres } from "../formats/step-seams";
import { exactStepSurfaces } from "../formats/step-surfaces";
import { exactFilletTori } from "../formats/step-tori";
import { importOnlySources } from "./import-invalid";
import { emptyDoc, type Feature } from "../types";

// Vadný soubor z této zkoušky by stavba sama zpřesnila (w28audit/heal.ts); tady jde o hlášení tělesa, které opravit nejde.
vi.mock("../w28audit/heal-repair", () => ({ repair: () => null }));

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string, inputs: Record<string, Uint8Array> = {}) => {
  const rep = await runReport(new MemoryWorkspace(), text, { ...host(), files: memoryFileSink({ replace: true }), inputs: memoryFileSource(inputs) });
  return { rep, text: formatRun(rep) };
};

describe("N19-10: těleso kola po stavbě", () => {
  for (const c of ["kolo čelní m 3 z 60 b 30 díra 40 pero náboj 70 20", "kolo šikmé m 2 z 40 b 25 díra 30 pero", "kolo čelní m 2 z 80 b 20 díra 40\nválec 10 40 v 50 0 -10 odebrat\npole kruhové 6 osa Z"]) {
    it(`${c.split("\n")[0]}… – přesně platné, bez solid.invalid`, async () => {
      const { text } = await run(`${c}\nkontrola přesně`);
      expect(text).toMatch(/platné \(přesná kontrola\)/);
      expect(text).not.toMatch(/solid\.invalid/);
    }, 300_000);
  }

  it("neplatné těleso z importu: ✗ solid.invalid se zdrojem import a radou k vstupnímu souboru", async () => {
    const ws0 = new MemoryWorkspace();
    await runReport(ws0, "skica XZ: čára 35 25 75 25 r 4 65 75 100 75 100 -15 35 -15 uzavřít\nrotovat 360\nválec 14 85 v 59.5 0 40 osa 0.25 0 -1 odebrat", { ...host(), inputs: memoryFileSource({}) });
    const body = (await buildDoc(ws0.present())).body as r.Shape3D;
    const surf = exactStepSurfaces(body);
    const tori = exactFilletTori(surf?.shape ?? body);
    const base = tori?.shape ?? surf?.shape ?? body;
    const ref = refinePcurves(base);
    const seam = reseamSpheres(ref?.shape ?? base);
    const cusp = conditionCusps(seam?.shape ?? ref?.shape ?? base);
    const bytes = writeStepFile(cusp?.shape ?? seam?.shape ?? ref?.shape ?? base, undefined, { refine: false });
    const { rep } = await run(`otevřít "vadny.step"\nkontrola přesně`, { "vadny.step": bytes });
    const e = rep.entries.find((x) => x.code === "solid.invalid");
    expect(e?.text).toMatch(/těleso pochází z importovaného souboru \(vadny\.step\), ne z prvku MCADu: vadu má vstupní soubor/);
    expect(e?.text).not.toMatch(/oprav vadný prvek ve stromu/);
    expect((e?.data as { source?: string } | undefined)?.source).toBe("import");
  }, 300_000);

  it("importOnlySources: jen import (+ skica) → soubory; modelovací prvek → null", () => {
    const imp = { id: "i1", name: "I", type: "import", fileName: "a.step", format: "step", data: "" } as Feature;
    const box = { id: "b1", name: "K", type: "box", size: [1, 1, 1], position: [0, 0, 0], centered: false, mode: "new" } as Feature;
    expect(importOnlySources({ ...emptyDoc("x"), features: [imp] })).toEqual(["a.step"]);
    expect(importOnlySources({ ...emptyDoc("x"), features: [imp, box] })).toBeNull();
    expect(importOnlySources({ ...emptyDoc("x"), features: [] })).toBeNull();
  });
});
