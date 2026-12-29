/**
 * Vlna 27 (VS27-02): uložené zobrazení přežije novou verzi programu, jen dokud se síť a míry dílu ani dělení sestavy nezmění.
 * Spadne-li tahle zkouška, výsledek ze stejného souboru STEP je jiný než ten, který mají lidé uložený: zvyšte `LITE_VERSION`
 * v lite-idb.ts a teprve pak sem zapište nový otisk.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { putBlob } from "../blobs";
import { splitStepAssembly } from "../formats/step-assembly";
import { makeKernelClient } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { asm } from "./big-step.fixture";
import { LITE_VERSION } from "./lite-idb";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const sha = (v: unknown) => createHash("sha256").update(JSON.stringify(v, (k, x) => (k === "ms" ? 0 : ArrayBuffer.isView(x) ? [...(x as Float32Array)] : x))).digest("hex").slice(0, 16);
// lite-2: přibyla setrvačnost z jádra (`metrics.inertia`), síť a ostatní míry beze změny
const KNOWN: Record<string, { part: string; split: string }> = { "lite-1": { part: "4f549a0594e4e382", split: "3b4177d37a878099" }, "lite-2": { part: "da944ae85c092449", split: "3b4177d37a878099" } };

it("uložené zobrazení odpovídá tomu, co by se spočítalo dnes", async () => {
  const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  const step = readFileSync(fileURLToPath(new URL("../../lib/__fixtures__/rounded-cube.step", import.meta.url)));
  const [r] = await k.asmParts([{ key: "x", source: { kind: "file", fileName: "a.step", format: "step", data: putBlob(new Uint8Array(step)) } }]);
  expect(r.result.mesh!.triangles.length).toBeGreaterThan(100);
  expect({ part: sha(r.result), split: sha(splitStepAssembly(new TextEncoder().encode(asm(3)))) }).toEqual(KNOWN[LITE_VERSION]);
}, 120_000);
