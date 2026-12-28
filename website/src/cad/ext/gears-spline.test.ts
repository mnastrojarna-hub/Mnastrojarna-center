/**
 * Drážkování DIN 5480 v jádře: hřídel a náboj jsou platná tělesa, do sebe se vejdou bez průniku, STEP zachová objem, zuby jdou
 * vyříznout do hotového hřídele i náboje.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import { buildShape } from "../build";
import { checkShape, isValidShape } from "../check";
import { gearCompute, gearProfile, type GearData } from "../gears";
import { emptyDoc, type Feature } from "../types";
import "./index";
import "../feat/index";

type Shape = r.Shape3D;
beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => {}, printErr: () => {} });
  r.setOC(oc as never);
}, 60_000);

let n = 0;
const spline = (data: GearData): Feature => ({ id: `s${++n}`, name: "D", type: "ext", ext: "gear.spline", data } as unknown as Feature);
async function build(features: Feature[]): Promise<Shape> {
  const res = await buildShape({ ...emptyDoc("T"), features }, Infinity, { noCache: true });
  const bad = res.status.find((s) => !s.ok);
  if (bad) throw new Error(bad.error);
  return res.body as Shape;
}
const features = (text: string) =>
  parseAgentText(text).ops.map((o) => {
    if (o.k !== "feature") throw new Error(JSON.stringify(o));
    return o.feature;
  });
const vol = (s: Shape) => r.measureVolume(s);

describe("drážkování DIN 5480 – tělesa", () => {
  it("hřídel a náboj: platné, objem podle plochy profilu, bez průniku, STEP zachová objem", async () => {
    for (const [dB, m, z] of [[30, 1.25, 22], [30, 2, 14], [20, 1, 18]]) {
      const w = { dB, m, z, b: 20 };
      const shaft = await build([spline(w)]);
      const hub = await build([spline({ ...w, part: "hub" })]);
      const label = `${dB}×${m}×${z}`;
      const aw = gearProfile("gear.spline", w).area;
      const an = gearProfile("gear.spline", { ...w, part: "hub" }).area;
      const rim = (gearCompute("gear.spline", { ...w, part: "hub" }) as unknown as { rimD: number }).rimD;
      expect(vol(shaft) / (aw * 20), label).toBeCloseTo(1, 4);
      expect(vol(hub) / ((Math.PI * rim ** 2 * 20) / 4 - an * 20), label).toBeCloseTo(1, 4);
      for (const s of [shaft, hub]) {
        expect(checkShape(s), label).toMatchObject({ valid: true, solids: 1 });
        const back = (await r.importSTEP(s.blobSTEP())) as Shape;
        expect(isValidShape(back), label).toBe(true);
        expect(vol(back) / vol(s), label).toBeCloseTo(1, 6);
      }
      // jmenovité boky se dotýkají; s úchylkou je mezi nimi vůle
      const loose = await build([spline({ ...w, dev: 0.03 })]);
      let common = 0;
      try {
        common = Math.abs(vol(loose.intersect(hub) as Shape));
      } catch {
        /* prázdný průnik */
      }
      expect(common, label).toBeLessThan(1e-3);
    }
  }, 120_000);

  it("příkazy: zuby vyříznuté do hřídele a do náboje dají stejný tvar jako hotový díl", async () => {
    const cutShaft = await build(features("válec 29,75 20\nkolo drážkování W 30 × 1,25 × 30 × 22 b 20 zuby"));
    const shaft = await build(features("kolo drážkování W 30 × 1,25 × 30 × 22 b 20"));
    expect(vol(cutShaft) / vol(shaft)).toBeCloseTo(1, 5);
    const cutHub = await build(features("trubka 50 27,5 20\nkolo drážkování N 30 × 1,25 × 30 × 22 b 20 zuby"));
    const hub = await build(features("kolo drážkování N 30 × 1,25 × 30 × 22 b 20 vnější 50"));
    expect(vol(cutHub) / vol(hub)).toBeCloseTo(1, 5);
    for (const s of [cutShaft, cutHub]) expect(checkShape(s)).toMatchObject({ valid: true, solids: 1 });
  }, 60_000);
});
