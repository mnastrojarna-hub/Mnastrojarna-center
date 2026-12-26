/**
 * Vlna 24, kolo 4, stopa m – TV-051 (protokol 4. 12.): lem / drážka se dvěma vybranými protilehlými čely vytvořil jen jeden
 * obvod (druhé čelo se uložilo, ale tiše vynechalo – chyběl objem jednoho prstence). Neutrální kvádr 60 × 40 × 20,
 * šířka 3, výška 2 → prstenec (60·40 − 54·34)·2 = 1 128 mm³ na každé čelo.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "../ext/advanced";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Deska s lemem"), features });
const lip = (data: Record<string, unknown>): Feature => {
  const f = newExtFeature(doc([box]), "adv.lipGroove");
  if (f.type === "ext") f.data = { ...f.data, ...data };
  return f;
};
const run = async (features: Feature[]) => {
  const res = await buildDoc(doc(features));
  const last = res.status[res.status.length - 1];
  return { ok: last.ok, error: last.error, vol: res.metrics?.volume ?? 0, bbox: res.metrics?.bbox };
};
const faceAt = (z: number) => (r.makeBox([0, 0, 0], [60, 40, 20]) as r.Shape3D).faces.findIndex((f) => Math.abs(f.center.z - z) < 1e-6 && Math.abs(Math.abs(f.normalAt(f.center).z) - 1) < 1e-6);
const RING = (60 * 40 - 54 * 34) * 2; // 1 128 mm³

describe("TV-051: lem / drážka na všech vybraných čelech", () => {
  it("lem na horním i dolním čele přidá dva prstence a těleso přeroste na obě strany", async () => {
    const top = faceAt(20);
    const bottom = faceAt(0);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeGreaterThanOrEqual(0);
    const one = await run([box, lip({ faces: [top], kind: "lip", width: 3, depth: 2, inset: 0 })]);
    expect(one.ok, one.error).toBe(true);
    expect(one.vol).toBeCloseTo(48000 + RING, 0);
    const two = await run([box, lip({ faces: [top, bottom], kind: "lip", width: 3, depth: 2, inset: 0 })]);
    expect(two.ok, two.error).toBe(true);
    expect(two.vol).toBeCloseTo(48000 + 2 * RING, 0); // 50 256 mm³ (dřív 49 128 – druhé čelo vynecháno)
    expect(two.bbox?.[0][2]).toBeCloseTo(-2, 3);
    expect(two.bbox?.[1][2]).toBeCloseTo(22, 3);
    // pořadí výběru ani duplicitní index nic nezmění
    const rev = await run([box, lip({ faces: [bottom, top, bottom], kind: "lip", width: 3, depth: 2, inset: 0 })]);
    expect(rev.vol).toBeCloseTo(two.vol, 3);
  });
  it("drážka na dvou čelech odebere oba prstence", async () => {
    const gr = await run([box, lip({ faces: [faceAt(20), faceAt(0)], kind: "groove", width: 3, depth: 2, inset: 5 })]);
    expect(gr.ok, gr.error).toBe(true);
    expect(gr.vol).toBeCloseTo(48000 - 2 * (50 * 30 - 44 * 24) * 2, 0);
  });
});
