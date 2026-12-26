/**
 * Vlna 25 kolo 19, stopa step – N19-03 (syntetické testy A/B z CAD-VLNA25-KOLO18-19.md, neutrální geometrie):
 * rotační těleso se zaoblením R4, válec Ø14 šikmo „odebrat“ zevnitř (A) a zvenku (B), osa posunutá o 0,3 mm, díra Ø13
 * a pole 16 šikmých otvorů. Platný model → STEP po zpětném načtení přesně platný (BRepCheck přesně, 0 vadných ploch),
 * týž objem a BEZ navýšení tolerance (největší tolerance hrany po načtení ≤ největší toleranci modelu).
 * Ablace: táž cesta zápisu bez oříznutí sdílené p-křivky (trimEdgePcurves) dává u A po načtení vadnou plochu otvoru.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { conditionCusps } from "../formats/step-cusps";
import { refinePcurves } from "../formats/step-pcurves";
import { reseamSpheres } from "../formats/step-seams";
import { exactStepSurfaces } from "../formats/step-surfaces";
import { exactFilletTori } from "../formats/step-tori";
import { bsplineDomain } from "./step-pcurve-trim";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const PROFILE = "skica XZ: čára 35 25 75 25 r 4 65 75 100 75 100 -15 35 -15 uzavřít\nrotovat 360\n";
const A = "válec 14 85 v 59.5 0 40 osa 0.25 0 -1 odebrat";
const B = "válec 14 85 v 79.5 0 -40 osa -0.25 0 1 odebrat";

const bodyOf = async (text: string) => {
  const ws = new MemoryWorkspace();
  await runReport(ws, PROFILE + text, { ...host(), inputs: memoryFileSource({}) });
  return (await buildDoc(ws.present())).body as r.Shape3D;
};
const maxTol = (s: r.AnyShape) => {
  const o = r.getOC() as any;
  return Math.max(...(s as unknown as { edges: { wrapped: unknown }[] }).edges.map((e) => o.BRep_Tool.Tolerance(e.wrapped) as number));
};
const reload = async (bytes: Uint8Array) => (await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D;
/** cesta writeStepFile bez oříznutí p-křivek (stav před opravou N19-03) */
const withoutTrim = (body: r.AnyShape): Uint8Array => {
  const surf = exactStepSurfaces(body);
  const tori = exactFilletTori(surf?.shape ?? body);
  const base = tori?.shape ?? surf?.shape ?? body;
  const ref = refinePcurves(base);
  const seam = reseamSpheres(ref?.shape ?? base);
  const cusp = conditionCusps(seam?.shape ?? ref?.shape ?? base);
  return writeStepFile(cusp?.shape ?? seam?.shape ?? ref?.shape ?? base, undefined, { refine: false });
};

describe("N19-03: STEP šikmého otvoru přes zaoblení R4 po zpětném načtení přesně platný", () => {
  const cases: [string, string][] = [
    ["A zevnitř", A],
    ["B zvenku", B],
    ["A osa posunutá o 0,3 mm", A.replace("v 59.5", "v 59.8")],
    ["B osa posunutá o 0,3 mm", B.replace("v 79.5", "v 79.8")],
    ["díra Ø13 zevnitř", A.replace("válec 14", "válec 13")],
    ["díra Ø13 zvenku", B.replace("válec 14", "válec 13")],
    ["pole 16 šikmých otvorů zevnitř", `${A}\npole kruhové 16 osa Z`],
    ["pole 16 šikmých otvorů zvenku", `${B}\npole kruhové 16 osa Z`],
  ];
  for (const [name, text] of cases) {
    it(name, async () => {
      const body = await bodyOf(text);
      const m = exactCheck(body);
      expect(m.valid).toBe(true);
      const back = await reload(writeStepFile(body));
      const x = exactCheck(back);
      expect({ valid: x.valid, bad: x.badFaces }).toEqual({ valid: true, bad: 0 });
      expect(x.faces).toBe(m.faces);
      expect(Math.abs(solidsVolume(back) - solidsVolume(body)) / solidsVolume(body)).toBeLessThan(1e-7);
      // bez navýšení tolerance
      expect(maxTol(back)).toBeLessThanOrEqual(Math.max(1e-7, maxTol(body)) * 1.0001);
    }, 120_000);
  }

  it("ablace: bez oříznutí sdílené p-křivky je A po načtení vadné (příčina potvrzena)", async () => {
    const body = await bodyOf(A);
    const x = exactCheck(await reload(withoutTrim(body)));
    expect(x.valid).toBe(false);
    expect(x.badFaces).toBe(1);
  }, 120_000);
});

describe("bsplineDomain", () => {
  it("čte první a poslední uzel, rozpozná neúplný záznam", () => {
    expect(bsplineDomain("7 0 0 1 2 2 0 0 1 1 3.5 2 7.25 2")).toEqual([3.5, 7.25]);
    expect(bsplineDomain("7 0 0 1 2 2 0 0 1 1 3.5 2")).toBeNull();
    expect(bsplineDomain("1 0 0 1 0")).toBeNull();
  });
});
