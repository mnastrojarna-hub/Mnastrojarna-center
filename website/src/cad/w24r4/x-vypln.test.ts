/**
 * Vlna 24, kolo 4, stopa x – PL-020 / TG2-PRESNA-KONTROLA: výplň N-stran rovinného kruhového otvoru byla B-spline plocha,
 * na které přesné kružnice otvoru ležely jen v toleranci hran (~4e-3 mm) – model přesně platný, STEP po zpětném načtení
 * (bez tolerancí hran) přesně neplatný. Rovinná výplň je teď přesná rovina ze stejných hran. Neutrální deska s otvorem.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { writeStepFile } from "../formats/export";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const F = (x: object) => x as unknown as Feature;
const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Deska s otvorem"), features });
const sk = F({ id: "s", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "r", type: "rect", cx: 0, cy: 0, w: 60, h: 60, r: 0, angle: 0 }, { id: "c", type: "circle", cx: 0, cy: 0, r: 10 }] });
const pl = F({ id: "p", name: "Rovinná plocha 1", type: "ext", ext: "surf.planar", data: { sketchId: "s" } });

describe("PL-020: výplň rovinného kruhového otvoru = přesná rovina, STEP po zpětném načtení přesně platný", () => {
  it("G0 / G1 / G2: výplň je rovina s plochou π·R², model i soubor STEP (bez tolerancí hran) projdou přesnou kontrolou", async () => {
    const base = await buildDoc(doc([sk, pl]));
    const circ = (base.body as r.Shape3D).edges.flatMap((e, i) => ((e.geomType as string) === "CIRCLE" ? [i] : []));
    expect(circ).toHaveLength(2);
    for (const continuity of ["G0", "G1", "G2"]) {
      const res = await buildDoc(doc([sk, pl, F({ id: "f", name: "Výplň 1", type: "ext", ext: "surf.fill", data: { edges: circ, continuity, sew: false } })]));
      const st = res.status.find((s) => s.id === "f");
      expect(st?.ok, continuity).toBe(true);
      expect(st?.warning, continuity).toBeUndefined();
      const body = res.body as r.Shape3D;
      const fill = body.faces[body.faces.length - 1];
      expect(fill.geomType, continuity).toBe("PLANE");
      expect(r.measureArea(fill)).toBeCloseTo(Math.PI * 100, 6);
      expect(exactCheck(body).valid).toBe(true);
      const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
      // dřív: B-spline výplň → po načtení vadná plocha (křivky kružnic mimo plochu nad toleranci 1e-7)
      expect(exactCheck(back).valid, continuity).toBe(true);
    }
  }, 120_000);
});
