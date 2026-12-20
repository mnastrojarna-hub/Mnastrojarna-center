/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-08 / N19-09: válcová plocha dílu s víc než 400 plochami.
 * Dřív sestava načetla pro vazby jen prvních 400 ploch (⚠ asm.faces-truncated), Ø42 za nimi nenašla („nic neodpovídá“)
 * a navazující pohyb (motor, pohled, spustit) padal jako další ✗. Syntetický díl: hranol z mnohoúhelníku o 420 stranách
 * (422 ploch) s průchozím vývrtem Ø42, který vznikne až po něm (index plochy > 400), a čep Ø42.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import type { AsmCmd } from "../agent-asm";
import { applyAsmCmd, partFaces, type AsmEnv } from "../asm-agent";
import { mateEdgeInfo, mateFaceInfo, mateFaceMesh, mateVertexInfo, findCylFace, partEntry } from "../asm-kernel";
import type { CadDoc, Feature } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const part = (name: string, features: Partial<Feature>[]) => ({ app: "mnastrojarna-cad", version: 2, name, kind: "part", material: "ocel", features }) as unknown as CadDoc;
const at = (position: number[]) => ({ position, rotation: [0, 0, 0] });
const many = (sides: number) =>
  part("Mnohostěn", [
    { id: "s1", name: "Skica 1", type: "sketch", plane: "XY", entities: [{ id: "p", type: "polygon", cx: 0, cy: 0, r: 80, sides, angle: 0 }] } as unknown as Partial<Feature>,
    { id: "e1", name: "Vysunutí 1", type: "extrude", sketchId: "s1", distance: 20, symmetric: false, reverse: false, mode: "new" } as unknown as Partial<Feature>,
    { id: "c1", name: "Vývrt", type: "cylinder", radius: 21, height: 40, position: [0, 0, -10], axis: "Z", mode: "cut" } as unknown as Partial<Feature>,
  ]);
const pin = part("Čep", [{ id: "c", name: "Čep", type: "cylinder", radius: 21, height: 60, position: [0, 0, -20], axis: "Z", mode: "new" } as unknown as Partial<Feature>]);

const env = (seen: string[]): AsmEnv => ({
  parts: async (list) => Promise.all(list.map(async (p) => ({ key: p.key, result: (await partEntry(p.key, p.source)).result }))),
  mateFace: async (k, i) => mateFaceInfo(k, i),
  mateEnt: async (k, i, e) => (e === "edge" ? mateEdgeInfo(k, i) : e === "vertex" ? mateVertexInfo(k, i) : mateFaceMesh(k, i)),
  cylFace: async (k, rr) => findCylFace(k, rr),
  geo: new Map(),
  faceLists: new Map(),
  stack: [],
  onFacesTruncated: (key, n) => seen.push(`${key}:${n}`),
});
const run = async (d: CadDoc, line: string, e: AsmEnv) => {
  const p = parseAgentText(line);
  expect(p.errors, line).toEqual([]);
  return applyAsmCmd(d, (p.ops[0] as { cmd: AsmCmd }).cmd, e);
};

const ASM = {
  app: "mnastrojarna-cad", version: 2, name: "S", kind: "assembly", material: "ocel", features: [],
  components: [
    { id: "cep", name: "Čep", fixed: true, source: { kind: "part", doc: pin }, placement: at([0, 0, 0]) },
    { id: "rotor", name: "Rotor", source: { kind: "part", doc: many(420) }, placement: at([200, 0, 0]) },
  ],
} as unknown as CadDoc;

describe("N19-09 díl s víc než 400 plochami", () => {
  it("válcová plocha Ø42 za prvními 400 plochami se najde, vazba závěs i motor projdou bez ⚠ asm.faces-truncated", async () => {
    const seen: string[] = [];
    const e = env(seen);
    let d = ASM;
    for (const line of ['sestava vazba závěs "Rotor" Ø42 "Čep" Ø42', 'pohyb motor rotační "Rotor" 0..45 kroky 3']) {
      const res = await run(d, line, e);
      const log = res.log.join("\n");
      expect(log, line).not.toMatch(/✗|nic neodpovídá/);
      d = res.doc;
    }
    expect(d.mates?.[0]).toMatchObject({ type: "hinge" });
    expect(seen).toEqual([]);
    // plocha vývrtu má index nad limitem dřívějšího načtení (jinak test nic neověřuje)
    const key = [...e.faceLists!.keys()].find((k) => (e.faceLists!.get(k)!.faces.length ?? 0) > 100)!;
    const faces = e.faceLists!.get(key)!.faces;
    const bore = faces.find((f) => f.info.kind === "cylinder" && Math.abs((f.info.radius ?? 0) - 21) < 1e-6);
    expect(bore?.face).toBeGreaterThanOrEqual(400);
    expect(e.faceLists!.get(key)!.truncated).toBe(false);
  }, 240_000);

  it("partFaces: díl pod limitem beze změny (počet ploch = metrics.faces bez neurčitých)", async () => {
    const e = env([]);
    const { result } = await partEntry("maly", { kind: "part", doc: many(12) });
    const pf = await partFaces(e, "maly", result);
    expect(pf.truncated).toBe(false);
    expect(pf.faces.length).toBe(15);
  }, 60_000);
});
