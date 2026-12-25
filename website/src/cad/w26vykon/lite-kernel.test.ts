/** Vlna 26, A1/A2 se skutečným jádrem: druhé otevření bez OCCT, stav lehký / přesný, obálka ze sítí = obálka z těles. */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { sourceKey } from "../assembly";
import { asmWorldBox } from "../engine/asm-box";
import { makeKernelClient, type KernelTransport } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { emptyDoc, type BuildResult, type CadDoc, type ComponentSource } from "../types";
import { fsLiteCache, withLiteCache } from "./lite-fs";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), "mnlite-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const box = (s: number): ComponentSource => ({ kind: "part", doc: { ...emptyDoc(`Kostka ${s}`), features: [{ id: `b${s}`, name: "Kvádr", type: "box", size: [s, 2 * s, 3 * s], position: [0, 0, 0], centered: false, mode: "new" }] } as unknown as CadDoc });
const parts = [10, 20, 30].map((s) => ({ key: sourceKey(box(s)), source: box(s) }));
const asm: CadDoc = {
  ...emptyDoc("Sestava"),
  kind: "assembly",
  components: parts.map((p, i) => ({ id: `c${i}`, name: `c${i}`, source: p.source, placement: { position: [i * 100, 0, 0], rotation: [0, 0, i === 2 ? 30 : i * 90] } })),
} as CadDoc;

describe("jádro s mezipamětí teselací", () => {
  it("druhé otevření díly nestaví; přesné těleso vznikne až při dotazu", async () => {
    const raw = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
    let built = 0;
    const counted = { ...raw, asmParts: (...a: Parameters<typeof raw.asmParts>) => ((built += a[0].length), raw.asmParts(...a)) };
    const k1 = withLiteCache(counted, fsLiteCache(dir, "v1"));
    const first = await k1.asmParts(parts);
    expect(built).toBe(3);
    expect(readdirSync(dir)).toHaveLength(3);
    writeFileSync(path.join(dir, "cizi.txt"), "x"); // cizí soubor ve složce úklid nesmaže
    const exact = (await raw.asmEnvelope(asm)).bbox!;

    const k2 = withLiteCache(counted, fsLiteCache(dir, "v1"));
    const second = await k2.asmParts(parts);
    expect(built).toBe(3); // nic se nestavělo
    expect(second.map((r) => r.result.metrics)).toEqual(first.map((r) => r.result.metrics));
    expect(second.map((r) => r.result.mesh!.triangles)).toEqual(first.map((r) => r.result.mesh!.triangles));

    // odlehčený režim: obálka ze sítí je u rovinných dílů stejná jako z těles, i u natočeného
    const cache = new Map<string, BuildResult>(second.map((r) => [r.key, r.result]));
    const light = new Set(parts.map((p) => p.key));
    const b = (await asmWorldBox({ asmEnvelope: raw.asmEnvelope, lightParts: () => light }, asm, cache))!;
    expect(b.approx).toBe(3);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) expect(b.bbox[i][j]).toBeCloseTo(exact[i][j], 3);
    // bez odlehčených dílů počítá jádro přesně
    expect((await asmWorldBox({ asmEnvelope: raw.asmEnvelope, lightParts: () => new Set() }, asm, cache))!.approx).toBe(0);

    // změna jednoho dílu: staví se jen on
    const changed = box(21);
    await withLiteCache(counted, fsLiteCache(dir, "v1")).asmParts([parts[0], { key: sourceKey(changed), source: changed }, parts[2]]);
    expect(built).toBe(4);
    await fsLiteCache(dir, "v1").clear();
    expect(readdirSync(dir)).toEqual(["cizi.txt"]);
  }, 120_000);

  it("stav dílu: odlehčený, po přesné operaci přesný; nová instance jádra díl znovu zná", async () => {
    const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
    // jiné díly než v předchozím testu – mezipaměť těles jádra je ve vlákně společná
    const other = [41, 42, 43].map((s) => ({ key: sourceKey(box(s)), source: box(s) }));
    await k.asmKnow(other);
    expect(k.lightParts().size).toBe(3);
    expect(await k.mateFace(other[0].key, 0)).toBeTruthy(); // jádro si těleso postavilo samo
    await expect.poll(() => k.lightParts().has(other[0].key)).toBe(false);
    expect(k.lightParts().size).toBe(2);
  }, 120_000);
});

describe("pomocné jádro nedrží hotové díly (A8)", () => {
  it("po dávce s `drop` jsou těleso i data pryč, tentýž soubor jde poslat znovu", async () => {
    const { partCacheStats, partEntry, dropPart, cachedBody } = await import("../asm-kernel");
    const { blobOf, putBlob } = await import("../blobs");
    const p = { key: "drop-1", source: box(41) };
    const before = partCacheStats().entries;
    await partEntry(p.key, p.source);
    expect(partCacheStats().entries).toBe(before + 1);
    expect(cachedBody(p.key)).toBeTruthy();
    dropPart(p.key, p.source);
    expect(partCacheStats().entries).toBe(before);
    expect(cachedBody(p.key)).toBeFalsy();
    const ref = putBlob(new Uint8Array([1, 2, 3]));
    dropPart("drop-2", { kind: "file", fileName: "a.step", format: "step", data: ref });
    expect(blobOf(ref)).toBeUndefined();
  }, 60_000);

  it("klient po dávce s `drop` pošle data téhož souboru znovu; beze změny jádru, které si je nechává", async () => {
    const { putBlob } = await import("../blobs");
    const ref = putBlob(new Uint8Array([9, 9, 9]));
    const src: ComponentSource = { kind: "file", fileName: "a.step", format: "step", data: ref };
    const got: { id: number; op?: string; blobs?: object }[] = [];
    const fake: KernelTransport = {
      spawn: (on) => ({ post: (m) => { got.push(m as never); queueMicrotask(() => on.message({ id: (m as { id: number }).id, ok: true, result: [] } as never)); }, terminate: () => undefined }),
    };
    for (const drop of [false, true]) {
      got.length = 0;
      const k = makeKernelClient(fake);
      await k.asmParts([{ key: "x", source: src }], 0, 1, true, drop);
      await k.asmParts([{ key: "x", source: src }], 0, 1, true, drop);
      const l = got.filter((m) => m.op === "asmParts");
      expect(l.map((m) => !!m.blobs)).toEqual([true, drop]);
    }
  });

  it("po rozdělení velké sestavy si jádro data nenechá a klient je pošle s dílem", async () => {
    for (const kept of [undefined, false]) {
      const got: { op?: string; blobs?: object }[] = [];
      const fake: KernelTransport = {
        spawn: (on) => ({
          post: (m) => {
            got.push(m as never);
            const op = (m as { op: string }).op;
            const result = op === "stepSplit" ? { parts: [{ id: "abc", bytes: new Uint8Array([5]) }], ...(kept === false ? { kept } : {}) } : [];
            queueMicrotask(() => on.message({ id: (m as { id: number }).id, ok: true, result } as never));
          },
          terminate: () => undefined,
        }),
      };
      const k = makeKernelClient(fake);
      await k.stepSplit(new Uint8Array([1]), "a.step");
      await k.asmParts([{ key: "x", source: { kind: "file", fileName: "a.step", format: "step", data: "mnblob:abc" } }]);
      expect(!!got.find((m) => m.op === "asmParts")!.blobs).toBe(kept === false);
    }
  });

  it("jádro ve vlákně (CLI): průběh dílů chodí během výpočtu, ne až po celé dávce", async () => {
    const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
    const many = [51, 52, 53, 54].map((s) => ({ key: sourceKey(box(s)), source: box(s) }));
    const { partCacheStats } = await import("../asm-kernel");
    const n0 = partCacheStats().builds;
    const seen: number[] = [];
    k.onProgress((p) => void (p?.op === "asmParts" && p.phase === "feature" && seen.push(partCacheStats().builds - n0)));
    await k.asmParts(many);
    // průběh k-tého dílu dorazí dřív, než je postavený (dřív až po všech: 4, 4, 4, 4)
    expect(seen.slice(0, 4)).toEqual([0, 1, 2, 3]);
  }, 60_000);
});
