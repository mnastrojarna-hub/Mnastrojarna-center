/** KT28-09: GLB sestavy – strom, názvy, barvy, sdílené sítě a správná poloha (vlastní malé díly). */
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { parseGLTF } from "../formats/mesh-io";
import { makeKernelClient } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const part = (name: string, extra: Partial<CadDoc> = {}): CadDoc => ({ ...emptyDoc(name), features: [{ id: "b", name, type: "box", size: [10, 20, 30], position: [0, 0, 0], centered: false }], ...extra }) as CadDoc;
const comp = (id: string, name: string, doc: CadDoc, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0], more: Partial<AsmComponent> = {}): AsmComponent =>
  ({ id, name, source: doc.kind === "assembly" ? { kind: "asm", doc } : { kind: "part", doc }, placement: { position, rotation }, ...more }) as AsmComponent;

it("strom podsestav s názvy a barvami; stejný díl je v souboru jednou", async () => {
  const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  const red = part("Kostka", { color: "#ff0000" });
  const sub = { ...emptyDoc("Pár"), kind: "assembly", components: [comp("a", "Levá", red, [0, 0, 0]), comp("b", "Pravá", red, [100, 0, 0], [0, 0, 90])] } as CadDoc;
  const spotted = part("Plochy", { faceColors: { 0: "#00ff00" } } as Partial<CadDoc>);
  const top = { ...emptyDoc("Celek"), kind: "assembly", components: [comp("s", "Pár 1", sub, [0, 0, 50]), comp("t", "Plochy", spotted, [0, 200, 0]), comp("h", "Skrytá", red, [0, 0, 900], [0, 0, 0], { hidden: true })] } as CadDoc;
  const buf = new Uint8Array(await k.exportFile(top, "glb"));
  const dv = new DataView(buf.buffer, buf.byteOffset);
  expect(dv.getUint32(8, true)).toBe(buf.length);
  const g = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + dv.getUint32(12, true))));
  expect(g.nodes.map((n: { name: string }) => n.name)).toEqual(["Celek", "Pár 1", "Levá", "Pravá", "Plochy"]);
  expect(g.nodes[1].children).toEqual([2, 3]);
  expect(g.nodes[2].mesh).toBe(g.nodes[3].mesh);
  expect(g.meshes).toHaveLength(2);
  expect(g.materials.map((m: { name: string }) => m.name)).toEqual(expect.arrayContaining(["#ff0000", "#00ff00"]));
  expect(g.meshes[1].primitives).toHaveLength(2);
  // zpět v mm a Z nahoru: obálka a objem sedí se sestavou
  const m = parseGLTF(buf);
  const lo = [0, 1, 2].map((j) => m.positions.reduce((v, x, i) => (i % 3 === j ? Math.min(v, x) : v), Infinity));
  const hi = [0, 1, 2].map((j) => m.positions.reduce((v, x, i) => (i % 3 === j ? Math.max(v, x) : v), -Infinity));
  [0, 0, 0].forEach((v, j) => expect(lo[j]).toBeCloseTo(v, 2));
  [100, 220, 80].forEach((v, j) => expect(hi[j]).toBeCloseTo(v, 2));
  expect(m.indices.length / 3).toBe(36);
}, 120_000);

it("MT28-01: GLB samotného dílu nese jeho barvu", async () => {
  const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  const buf = new Uint8Array(await k.exportFile(part("Kapota", { color: "#e03930" }), "glb"));
  const g = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + new DataView(buf.buffer, buf.byteOffset).getUint32(12, true))));
  expect(g.materials.map((m: { name: string }) => m.name)).toEqual(["#e03930"]);
  expect(g.nodes.map((n: { name: string }) => n.name)).toEqual(["Kapota", "Kapota"]);
}, 120_000);

it("MT28-12: kus nese číslo z dílu i podsestavy, vlastní číslo komponenty má přednost", async () => {
  const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  const at = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] };
  const p = part("Páka", { props: { number: "D-01" } } as Partial<CadDoc>);
  const sub = { ...emptyDoc("Podsestava"), kind: "assembly", props: { number: "S-01" }, components: [{ id: "a", name: "Páka", source: { kind: "part", doc: p }, placement: at }, { id: "b", name: "Páka", number: "X", source: { kind: "part", doc: p }, placement: at }] } as unknown as CadDoc;
  const top = { ...emptyDoc("Celek"), kind: "assembly", components: [{ id: "s", name: "Podsestava", source: { kind: "asm", doc: sub }, placement: at }] } as unknown as CadDoc;
  const buf = new Uint8Array(await k.exportFile(top, "glb"));
  const g = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + new DataView(buf.buffer, buf.byteOffset).getUint32(12, true))));
  expect(g.nodes.map((n: { extras?: { number?: string } }) => n.extras?.number)).toEqual([undefined, "S-01", "D-01", "X"]);
}, 120_000);
