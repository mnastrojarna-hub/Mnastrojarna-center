/** VE28-10: odkaz na tvar bez `delete()` zanikne i v jádře, smazaný ručně se podruhé nemaže a držený tvar zůstane. */
import * as r from "replicad";
import { expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { gcFunction } from "../w25gui18/mem-relief";
import { ownHandles } from "./owned-handles";

type Shape = { NbChildren(): number; IsSame(o: unknown): boolean; IsNull(): boolean; delete(): void };
type OC = {
  TopExp_Explorer: new (s: unknown, a: unknown, b: unknown) => { More(): boolean; Next(): void; Current(): Shape; delete(): void };
  TopAbs_ShapeEnum: Record<string, unknown>;
  TopoDS: { Face(s: unknown): Shape };
  wasmMemory?: { buffer: ArrayBuffer };
  HEAPU8?: Uint8Array;
};

it("zapomenuté odkazy nedrží mezivýsledky v paměti jádra", { timeout: 90_000 }, async () => {
  await realKernel();
  const oc = r.getOC() as unknown as OC;
  ownHandles(oc);
  ownHandles(oc); // podruhé nic nepřidá
  const heap = () => (oc.HEAPU8?.length ?? oc.wasmMemory!.buffer.byteLength) / 1048576;
  const kept = r.makeSphere(10);
  const faces = kept.faces;
  /** těleso se sítí, na které po uvolnění zbude jen zapomenutý odkaz */
  const round = () => {
    const s = r.makeSphere(20 + Math.random()) as unknown as r.Shape3D;
    s.mesh({ tolerance: 0.004, angularTolerance: 0.05 });
    const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    let hand = 0;
    for (; ex.More(); ex.Next()) {
      const f = oc.TopoDS.Face(ex.Current());
      if (!f.IsNull()) hand++;
      if (hand % 2) f.delete();
    }
    ex.delete();
    s.delete();
    return hand;
  };
  const rest = async () => {
    gcFunction()?.();
    for (let i = 0; i < 2; i++) await new Promise((ok) => setTimeout(ok, 0));
  };
  for (let i = 0; i < 6; i++) expect(round()).toBe(1);
  await rest();
  const base = heap();
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < 6; i++) round();
    await rest();
  }
  expect(heap()).toBe(base);
  expect(kept.faces.length).toBe(faces.length);
  expect(faces[0].geomType).toBe("SPHERE");
  expect(kept.mesh({ tolerance: 0.1 }).triangles.length).toBeGreaterThan(100);
});
