/**
 * Vlna 28 (VE28-10): síť tělesa jako typovaná pole. `shape.mesh()` z replicadu ji převádí na obyčejná pole čísel (8 B na číslo a při
 * převodu dvakrát) i s normálami, které zakrývání nepotřebuje; jemná síť střední části motoru tak držela přes 300 MB místo 90.
 * Čísla jsou tatáž: jádro je samo vydává v jednoduché přesnosti.
 */
import * as r from "replicad";
import { crowdedMesh } from "./flat-mesh";

export type PlainMesh = { vertices: Float32Array; triangles: Uint32Array };
type Raw = { getVerticesPtr(): number; getVerticesSize(): number; getTrianglesPtr(): number; getTrianglesSize(): number; delete(): void };

export function plainMesh(shape: r.AnyShape, tolerance: number, angular: number): PlainMesh {
  const quick = crowdedMesh(shape, tolerance, angular);
  if (quick) return { vertices: quick.vertices, triangles: quick.triangles };
  const oc = r.getOC() as unknown as { wasmMemory: { buffer: ArrayBuffer }; ReplicadMeshExtractor: { extract(s: unknown, t: number, a: number, skipNormals: boolean): Raw } };
  const raw = oc.ReplicadMeshExtractor.extract(shape.wrapped, tolerance, angular, false);
  try {
    const buf = oc.wasmMemory.buffer; // až po výpočtu – paměť jádra se při něm mohla zvětšit
    return {
      vertices: new Float32Array(buf, raw.getVerticesPtr() >>> 0, raw.getVerticesSize()).slice(),
      triangles: new Uint32Array(buf, raw.getTrianglesPtr() >>> 0, raw.getTrianglesSize()).slice(),
    };
  } finally {
    raw.delete();
  }
}
