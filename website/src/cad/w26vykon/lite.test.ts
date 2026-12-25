/** Vlna 26, A1: odlehčený formát MNL1 a mezipaměť teselací – jen syntetická geometrie. */
import { describe, expect, it } from "vitest";
import { blobIdOf, ensureBlobs, blobsPending, onBlobsLater, putBlob, putBlobAs, BLOB_PREFIX, blobId } from "../blobs";
import { sourceKey } from "../assembly";
import type { BuildResult, ComponentSource } from "../types";
import { liteHeader, packPart, unpackPart } from "./lite";
import { makeLiteCache, memoryBackend } from "./lite-cache";

const box = (s: number): BuildResult =>
  ({
    status: [{ id: "imp", ok: true }],
    metrics: { volume: s ** 3, area: 6 * s * s, bbox: [[0, 0, 0], [s, s, s]], faces: 6, edges: 12 },
    vertices: new Float32Array([0, 0, 0, s, s, s]),
    mesh: {
      vertices: new Float32Array([0, 0, 0, s, 0, 0, 0, s, 0]),
      normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      triangles: new Uint32Array([0, 1, 2]),
      faceGroups: new Int32Array([0, 3, 0]),
      lines: new Float32Array([0, 0, 0, s, 0, 0]),
      edgeGroups: new Int32Array([0, 2, 0]),
      lod: { vertices: new Float32Array([0, 0, 0, s, 0, 0, 0, s, 0]), normals: new Float32Array(9), triangles: new Uint32Array([0, 1, 2]) },
    },
  }) as unknown as BuildResult;
const id = { part: "p", quality: "light", kernel: "k1" };
const file = (t: string): ComponentSource => ({ kind: "file", fileName: "TAJNY-NAZEV.step", format: "step", data: putBlob(new TextEncoder().encode(t.repeat(50))) });

describe("formát MNL1", () => {
  it("zabalí a rozbalí díl beze ztráty", () => {
    const r = box(10);
    const u = unpackPart(packPart(r, id))!;
    expect(u.level).toBe("full");
    expect(u.result).toEqual(r);
    // čte i blok na nezarovnaném místě většího souboru (server posílá víc dílů za sebou)
    const b = packPart(r, id);
    const big = new Uint8Array(b.length + 3);
    big.set(b, 3);
    expect(unpackPart(big.subarray(3))!.result).toEqual(r);
  });
  it("začátek bloku stačí na hrubou úroveň, jiná verze se odmítne", () => {
    const b = packPart(box(10), id);
    const h = liteHeader(b)!;
    expect(h.head.levels.map((l) => l.id)).toEqual(["lod", "full"]);
    const part = unpackPart(b.slice(0, h.data + h.head.levels[0].need))!;
    expect(part.level).toBe("lod");
    expect(part.result.mesh!.triangles.length).toBe(3);
    expect(part.result.metrics!.bbox[1]).toEqual([10, 10, 10]);
    expect(unpackPart(b.slice(0, h.data + 8))).toBeNull();
    const other = b.slice();
    const at = new TextDecoder().decode(b.subarray(8, h.data)).indexOf('"v":1');
    other[8 + at + 4] = 0x39; // "v":9
    expect(unpackPart(other)).toBeNull();
  });
});

describe("mezipaměť teselací", () => {
  const parts = ["a", "b", "c"].map((t) => ({ key: sourceKey(file(t)), source: file(t) }));
  const res = new Map(parts.map((p, i) => [p.key, box(i + 1)]));
  const all = async (c: ReturnType<typeof makeLiteCache>, l = parts) => {
    const got = new Map<string, BuildResult>();
    await c.get(l, (r) => r.forEach((x) => got.set(x.key, x.result)));
    return got;
  };
  it("druhé otevření najde všechny díly; změněný díl zneplatní jen sebe", async () => {
    const be = memoryBackend();
    expect((await all(makeLiteCache(be, "k1"))).size).toBe(0);
    expect(await makeLiteCache(be, "k1").put(parts, (k) => res.get(k))).toBe(3);
    const got = await all(makeLiteCache(be, "k1"));
    expect([...got.keys()].sort()).toEqual(parts.map((p) => p.key).sort());
    expect(got.get(parts[1].key)).toEqual(res.get(parts[1].key));
    const changed = file("b2");
    const next = [parts[0], { key: sourceKey(changed), source: changed }, parts[2]];
    expect([...(await all(makeLiteCache(be, "k1"), next)).keys()].sort()).toEqual([parts[0].key, parts[2].key].sort());
  });
  it("jiná verze jádra ani jiná kvalita se nepoužije", async () => {
    const be = memoryBackend();
    await makeLiteCache(be, "k1").put(parts, (k) => res.get(k));
    expect((await all(makeLiteCache(be, "k2"))).size).toBe(0);
    expect((await all(makeLiteCache(be, "k1", "fine"))).size).toBe(0);
  });
  it("na disku není čitelný název ani geometrie; díl s chybou se neuloží", async () => {
    const be = memoryBackend();
    const bad = { ...box(5), status: [{ id: "imp", ok: false, error: "x" }] } as BuildResult;
    expect(await makeLiteCache(be, "k1").put(parts, (k) => (k === parts[0].key ? bad : res.get(k)))).toBe(2);
    const dump = [...be.map.entries()].map(([k, v]) => k + new TextDecoder("latin1").decode(v)).join("");
    expect(dump).not.toMatch(/TAJNY|MNL1|triangles|bbox/);
    // poškozený záznam = díl se spočítá znovu, žádná výjimka
    for (const v of be.map.values()) v[20] ^= 0xff;
    expect((await all(makeLiteCache(be, "k1"))).size).toBe(0);
  });
  it("struktura sestavy podle obsahu souboru, díly se najdou i bez svých dat", async () => {
    const be = memoryBackend();
    const c = makeLiteCache(be, "k1");
    await c.put(parts, (k) => res.get(k));
    const sha = await c.fileSha(new TextEncoder().encode("soubor"));
    await c.putAssembly(sha, { parts: [{ name: "x" }] }, parts.map((p) => blobIdOf((p.source as { data: string }).data)));
    expect(await makeLiteCache(be, "k1").getAssembly(sha)).toEqual({ parts: [{ name: "x" }] });
    expect(await makeLiteCache(be, "k1").getAssembly(sha.replace(/^./, (x) => (x === "0" ? "1" : "0")))).toBeNull();
  });
});

describe("data dílů dotažená později", () => {
  it("ensureBlobs počká jen na potřebná data a spustí je jednou", async () => {
    const b = new TextEncoder().encode("dotazeno pozdeji");
    const bid = blobId(b);
    let runs = 0;
    onBlobsLater([bid], async () => {
      runs++;
      await new Promise((r) => setTimeout(r, 5));
      putBlobAs(bid, b);
    });
    expect(blobsPending([BLOB_PREFIX + "jiny"])).toBe(false);
    await ensureBlobs([BLOB_PREFIX + "jiny"]);
    expect(runs).toBe(0);
    expect(blobsPending([BLOB_PREFIX + bid])).toBe(true);
    await Promise.all([ensureBlobs([BLOB_PREFIX + bid]), ensureBlobs()]);
    expect(runs).toBe(1);
    expect(blobsPending([BLOB_PREFIX + bid])).toBe(false);
  });
});
