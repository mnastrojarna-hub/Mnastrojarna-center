/** Vlna 26, A1: odlehčený formát MNL2 a mezipaměť teselací – jen syntetická geometrie. */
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

/** válec z plátů (hladké normály, kruhové hrany) – tvarem i velikostí jako skutečná síť dílu z jádra */
function cylinder(n: number, r: number, h: number, at: [number, number, number] = [0, 0, 0]): BuildResult {
  const v: number[] = [];
  const nn: number[] = [];
  const t: number[] = [];
  const lines: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [c, s] = [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)];
    v.push(at[0] + r * c, at[1] + r * s, at[2], at[0] + r * c, at[1] + r * s, at[2] + h);
    nn.push(c, s, 0, c, s, 0);
    if (i < n) t.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 2, 2 * i + 3, 2 * i + 1);
    if (i < n) for (const j of [i, i + 1]) lines.push(at[0] + r * Math.cos((2 * Math.PI * j) / n), at[1] + r * Math.sin((2 * Math.PI * j) / n), at[2]);
  }
  const mesh = { vertices: new Float32Array(v), normals: new Float32Array(nn), triangles: new Uint32Array(t), faceGroups: new Int32Array([0, t.length, 0]), lines: new Float32Array(lines), edgeGroups: new Int32Array([0, lines.length / 3, 0]) };
  return { ...box(r), mesh: { ...mesh, lod: { vertices: mesh.vertices, normals: mesh.normals, triangles: mesh.triangles } } } as unknown as BuildResult;
}

describe("formát MNL2", () => {
  it("zabalí a rozbalí díl; hodnoty na mřížce beze ztráty", async () => {
    const r = box(10);
    const u = (await unpackPart(await packPart(r, id)))!;
    expect(u.level).toBe("full");
    expect(u.result).toEqual(r);
    // čte i blok na nezarovnaném místě většího souboru (server posílá víc dílů za sebou)
    const b = await packPart(r, id);
    const big = new Uint8Array(b.length + 3);
    big.set(b, 3);
    expect((await unpackPart(big.subarray(3)))!.result).toEqual(r);
    // díl bez sítě (jen stav a míry)
    const { mesh: _m, ...bare } = r;
    expect((await unpackPart(await packPart({ ...bare, mesh: null } as BuildResult, id)))!.result).toEqual({ ...bare, mesh: null });
  });
  it("komprese: poloha do 0,00025 mm, normála do 0,1°, indexy a skupiny přesně, blok pod 20 % původních polí", async () => {
    for (const [r, tol] of [[cylinder(720, 123.4567, 987.654, [5000.123, -3000.77, 12.3]), 0.00026], [cylinder(720, 0.05, 0.3), 2 ** -19]] as const) {
      const b = await packPart(r, id);
      const got = (await unpackPart(b))!.result.mesh!;
      const src = r.mesh!;
      for (const k of ["vertices", "lines"] as const) for (let i = 0; i < src[k].length; i++) if (!(Math.abs(got[k][i] - src[k][i]) <= tol)) throw new Error(`${k}[${i}] ${got[k][i]} × ${src[k][i]}`);
      for (let i = 0; i < src.normals.length; i += 3) {
        const [a, c] = [src.normals.subarray(i, i + 3), got.normals.subarray(i, i + 3)];
        if (Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) > (0.1 * Math.PI) / 180) throw new Error(`normála ${i / 3}`);
      }
      for (const k of ["triangles", "faceGroups", "edgeGroups"] as const) expect(got[k]).toEqual(src[k]);
      const plain = (["vertices", "normals", "triangles", "lines"] as const).reduce((s, k) => s + src[k].byteLength, 0) + src.vertices.byteLength * 2 + src.triangles.byteLength;
      expect(b.length / plain).toBeLessThan(0.2);
      // všechna pole v jednom bufferu – přenos z workeru je bez kopírování
      expect(new Set([got.vertices.buffer, got.lines.buffer, got.lod!.vertices.buffer]).size).toBe(1);
    }
  });
  it("neplatná čísla a nulové normály se uloží beze změny", async () => {
    const r = cylinder(8, 5, 5);
    r.mesh!.vertices[4] = NaN;
    r.mesh!.normals.fill(0, 3, 6);
    const got = (await unpackPart(await packPart(r, id)))!.result.mesh!;
    expect(got.vertices).toEqual(r.mesh!.vertices);
    expect(got.normals).toEqual(r.mesh!.normals);
  });
  it("začátek bloku stačí na hrubou úroveň, jiná verze a poškozený blok se odmítnou", async () => {
    const b = await packPart(box(10), id);
    const h = (await liteHeader(b))!;
    expect(h.head.levels.map((l) => l.id)).toEqual(["lod", "full"]);
    const part = (await unpackPart(b.slice(0, h.data + h.head.levels[0].need)))!;
    expect(part.level).toBe("lod");
    expect(part.result.mesh!.triangles.length).toBe(3);
    expect(part.result.metrics!.bbox[1]).toEqual([10, 10, 10]);
    expect((await unpackPart(b, "lod"))!.level).toBe("lod");
    expect(await unpackPart(b.slice(0, h.data + 8))).toBeNull();
    for (const at of [3, 12]) {
      const other = b.slice();
      other[at] ^= 0x5a;
      expect(await unpackPart(other)).toBeNull();
    }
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
    expect(dump).not.toMatch(/TAJNY|MNL|triangles|bbox/);
    // poškozený záznam = díl se spočítá znovu, žádná výjimka
    for (const v of be.map.values()) v[20] ^= 0xff;
    expect((await all(makeLiteCache(be, "k1"))).size).toBe(0);
  });
  it("smazáno v jiné kartě nebo úklidem: po novém otevření se díly zase uloží", async () => {
    const be = memoryBackend();
    const c = makeLiteCache(be, "k1");
    await c.put(parts, (k) => res.get(k));
    await be.clear(); // druhá karta
    expect((await all(c)).size).toBe(0);
    expect(await c.put(parts, (k) => res.get(k))).toBe(3);
    expect((await all(c)).size).toBe(3);
  });
  it("přerušené ukládání: zapsané díly platí, zbytek se doplní; plný disk nic nepředstírá", async () => {
    const be = memoryBackend();
    const c = makeLiteCache(be, "k1");
    const stop = new AbortController();
    await expect(c.put(parts, (k) => res.get(k), 1, { signal: stop.signal, onStep: (n) => n === 1 && stop.abort() })).rejects.toThrow();
    expect((await all(makeLiteCache(be, "k1"))).size).toBe(2); // rozepsaná skupina se dopíše, další už ne
    const full = { ...be, putMany: async () => Promise.reject(Object.assign(new Error("x"), { name: "QuotaExceededError" })) };
    const d = makeLiteCache(full, "k2");
    await expect(d.put(parts, (k) => res.get(k))).rejects.toThrow();
    full.putMany = be.putMany as never;
    expect(await d.put(parts, (k) => res.get(k))).toBe(3); // nepovedený zápis se nepovažuje za uložený
  });
  it("volba vypnutá uprostřed ukládání: po smazání se už nic nedopíše", async () => {
    const be = memoryBackend();
    const c = makeLiteCache(be, "k1");
    const run = c.put(parts, (k) => res.get(k), 1, { onStep: (n) => {
      if (n !== 1) return;
      c.close();
      be.map.clear();
    } });
    expect(await run).toBeLessThan(3);
    await c.putAssembly("a".repeat(64), { parts: [] }, []);
    expect(be.map.size).toBe(0);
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
