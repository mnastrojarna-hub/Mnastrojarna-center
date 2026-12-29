/** KT28 (D18): rozložení hmoty z jádra = vzorec a je stejné s mezipamětí i bez ní. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vitest";
import { sourceKey } from "../assembly";
import { makeKernelClient } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { emptyDoc, type BuildResult, type CadDoc, type ComponentSource } from "../types";
import { fsLiteCache, withLiteCache } from "../w26vykon/lite-fs";
import { compInertias } from "../asm-agent-dyn";
import type { AsmEnv } from "../asm-agent";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), "mninert-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const src = (name: string, ...f: object[]): ComponentSource => ({ kind: "part", doc: { ...emptyDoc(name), material: "Ocel", features: f.map((x, i) => ({ id: `f${i}`, name: `${name} ${i}`, ...x })) } as CadDoc });

it("válec a úhelník sedí se vzorcem; z mezipaměti vyjdou táž čísla", async () => {
  const cyl = src("Válec", { type: "cylinder", radius: 20, height: 60, position: [5, 7, 0] });
  const box = src("Úhelník", { type: "box", size: [30, 10, 10], position: [0, 0, 0], centered: false }, { type: "box", size: [10, 20, 10], position: [0, 10, 0], centered: false });
  const parts = [cyl, box].map((source) => ({ key: sourceKey(source), source }));
  const raw = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  const first = await withLiteCache(raw, fsLiteCache(dir, "v1")).asmParts(parts);
  const again = await withLiteCache(raw, fsLiteCache(dir, "v1")).asmParts(parts);
  const at = (l: { key: string; result: BuildResult }[], i: number) => l.find((x) => x.key === parts[i].key)!.result.metrics!.inertia!;
  const c = at(first, 0);
  [5, 7, 30].forEach((v, k) => expect(c.com[k]).toBeCloseTo(v, 6));
  const side = 20 ** 2 / 4 + 60 ** 2 / 12;
  [side, 0, 0, 0, side, 0, 0, 0, 200].forEach((v, k) => expect(c.I[k]).toBeCloseTo(v, 5));
  // úhelník ze dvou kvádrů (30×10 a 10×20, tloušťka 10): Steinerova věta včetně deviačního členu
  const bits = [
    { m: 3 / 5, c: [15, 5, 5], s: [30, 10, 10] },
    { m: 2 / 5, c: [5, 20, 5], s: [10, 20, 10] },
  ];
  const com = [0, 1, 2].map((k) => bits.reduce((v, x) => v + x.m * x.c[k], 0));
  const d = (x: (typeof bits)[0], k: number) => x.c[k] - com[k];
  const sum = (g: (x: (typeof bits)[0]) => number) => bits.reduce((v, x) => v + x.m * g(x), 0);
  const q = at(first, 1);
  com.forEach((v, k) => expect(q.com[k]).toBeCloseTo(v, 6));
  expect(q.I[0]).toBeCloseTo(sum((x) => (x.s[1] ** 2 + x.s[2] ** 2) / 12 + d(x, 1) ** 2 + d(x, 2) ** 2), 5);
  expect(q.I[8]).toBeCloseTo(sum((x) => (x.s[0] ** 2 + x.s[1] ** 2) / 12 + d(x, 0) ** 2 + d(x, 1) ** 2), 5);
  expect(q.I[1]).toBeCloseTo(-sum((x) => d(x, 0) * d(x, 1)), 5);
  for (const i of [0, 1]) expect(at(again, i)).toEqual(at(first, i));
  // dynamika bere tahle čísla, ne síť: i s jinou (hrubší) sítí je hmotnost i setrvačnost stejná
  const doc = { ...emptyDoc("S"), kind: "assembly", components: [cyl, box].map((source, i) => ({ id: `c${i}`, name: `c${i}`, source, placement: { position: [i * 90, 0, 0], rotation: [0, 40, 0] } })) } as CadDoc;
  const env = (l: typeof first): AsmEnv => ({ parts: async () => l }) as unknown as AsmEnv;
  const rough = again.map((x) => ({ ...x, result: { ...x.result, mesh: { ...x.result.mesh!, vertices: x.result.mesh!.vertices.map((v) => Math.round(v)) } } }));
  const A = await compInertias(doc, env(first));
  const B = await compInertias(doc, env(rough as typeof first));
  expect(A.size).toBe(2);
  expect([...B]).toEqual([...A]);
}, 120_000);
