/** VE28-13: průmět dílu s volnými plochami ze společné přípravy = samostatný průmět jádra */
import path from "node:path";
import { beforeAll, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import type { Vec2 } from "../types";
import { partHlr } from "./one-hlr";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

it("stejné cesty viditelných i skrytých hran a stejné obrysy, nástroje jádra zůstanou nedotčené", () => {
  const profil = Array.from({ length: 13 }, (_, i): Vec2 => ((t): Vec2 => [20 - 20 * Math.cos(t), 5 * Math.sin(t) + 3 * Math.sin(t / 2)])((i / 12) * 2 * Math.PI));
  profil[12] = profil[0];
  const pero = (r.drawPointsInterpolation(profil).sketchOnPlane("XY", 0) as r.Sketch).extrude(60) as r.Shape3D;
  const telo = pero.fuse(r.makeBox([-5, -10, -8], [45, 14, 0]) as r.Shape3D) as r.Shape3D;
  const oc = r.getOC() as unknown as Record<string, unknown>;
  const [algo, to] = [oc.HLRBRep_Algo, oc.HLRBRep_HLRToShape];
  for (const d of [[0, -1, 0], [0.6, -0.7, 0.4], [1, 0, 0.2]] as [number, number, number][]) {
    const cam = () => new r.ProjectionCamera([0, 0, 0], d, [-d[1], d[0], 0]);
    const whole = r.drawProjection(telo, cam());
    const h = partHlr(telo, cam());
    const lines = h.outlines();
    const same = h.project();
    h.free();
    expect(lines.length).toBeGreaterThan(0);
    expect(same.visible.toSVGPaths()).toEqual(whole.visible.toSVGPaths());
    expect(same.hidden.toSVGPaths()).toEqual(whole.hidden.toSVGPaths());
    lines.forEach((e) => e.delete());
  }
  expect([oc.HLRBRep_Algo, oc.HLRBRep_HLRToShape]).toEqual([algo, to]);
}, 60_000);
