/** Hlášení 3470b995: sestava se 141 díly se nevešla do limitu a po pokračování se stavěla celá znovu. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clearPartCache } from "../asm-kernel";
import { sourceKey } from "../assembly";
import { clearBuildCache } from "../build";
import { phaseInfo, trackProgress } from "../cli/watchdog";
import type { KernelClient } from "../kernel-client";
import { emptyDoc, type BuildResult, type CadDoc, type ComponentSource } from "../types";
import { testKit } from "../w26vykres/testkit";
import { buildParts } from "./build-parts";
import { adoptParts, PART_DIR, partStoreIn } from "./part-store";

const block = (i: number, more: unknown[] = []): CadDoc =>
  ({ ...emptyDoc(`Deska ${i}`), features: [{ id: "b", type: "box", name: "Kvádr", size: [20 + i, 20, 5], position: [0, 0, 0], centered: false, mode: "new" }, ...more] }) as unknown as CadDoc;
const item = (doc: CadDoc) => {
  const source: ComponentSource = { kind: "part", doc };
  return { key: sourceKey(source), source };
};
type Built = Awaited<ReturnType<KernelClient["asmParts"]>>[number];
const fake = (key: string) => ({ key, result: { mesh: null, status: [], ms: 1, metrics: { bbox: [[0, 0, 0], [1, 1, 1]], solids: 1, faces: 6 } } as unknown as BuildResult }) as Built;
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "mcad-dily-"));

/** zkušební jádro: díl trvá `ms`, čas běží jen stavbou */
function bench(ms: number, helpers: number) {
  const log = { main: 0, far: 0, known: 0, at: [] as string[] };
  let t = 0;
  const b = {
    now: () => t,
    kernel: {
      asmParts: async (l: { key: string }[], offset = 0, total = 0) => ((t += ms), log.main++, log.at.push(`${offset + 1}/${total}`), l.map((p) => fake(p.key))),
      asmKnow: async (l: unknown[]) => ((log.known += l.length), true),
    } as unknown as Pick<KernelClient, "asmParts" | "asmKnow">,
    helpers: () => helpers,
    spread: async (l: { key: string }[], onPart: (r: Built, ms: number) => Promise<void>) => {
      for (const p of [...l].reverse()) (log.far++, await onPart(fake(p.key), ms));
    },
  };
  return { b, log };
}

describe("stavba dílů velké sestavy", () => {
  const items = Array.from({ length: 141 }, (_, i) => item(block(i)));

  it("pomalé díly dostanou pomocná jádra, pořadí i počet zůstane; rychlé a poslední staví hlavní jádro", async () => {
    const slow = bench(900, 3);
    const out = await buildParts(slow.b, items);
    expect(out.map((r) => r.key)).toEqual(items.map((p) => p.key));
    expect(slow.log).toMatchObject({ main: 4, far: 137, known: 137 }); // po 3 s je vidět, že zbývají 2 minuty
    expect(slow.log.at).toEqual(["1/141", "2/141", "3/141", "4/141"]);
    const quick = bench(10, 3);
    await buildParts(quick.b, items);
    expect(quick.log).toMatchObject({ main: 141, far: 0 });
    const alone = bench(900, 1); // málo paměti nebo jader
    await buildParts(alone.b, items);
    expect(alone.log).toMatchObject({ main: 141, far: 0 });
  });

  it("přerušený běh: další postaví jen zbytek, objem i plocha dílu jsou stejné a jádro dostane přesné těleso", async () => {
    const { kernel } = await testKit();
    const home = dir();
    const holes = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, type: "cylinder", name: `Válec ${i}`, radius: 1 + i / 40, height: 9, position: [1.5 + i * 3, 10, -2], axis: "Z", mode: "cut" }));
    const parts = [30, 31, 32].map((i) => item(block(i, holes)));
    let built: string[] = [];
    let stop = 2;
    const b = (store = partStoreIn(home, "t")) => ({
      store: { get: store.get, put: (p: (typeof parts)[number], r: BuildResult) => store.put(p, r, 1e6) },
      helpers: () => 0,
      spread: async () => undefined,
      kernel: {
        asmKnow: kernel.asmKnow,
        asmParts: async (l: typeof parts, o?: number, n?: number) => {
          if (!stop--) throw new Error("limit");
          built.push(...l.map((p) => p.key));
          return kernel.asmParts(l, o, n, false, true);
        },
      } as unknown as Pick<KernelClient, "asmParts" | "asmKnow">,
    });
    await expect(buildParts(b(), parts)).rejects.toThrow("limit");
    expect(fs.readdirSync(path.join(home, PART_DIR))).toHaveLength(2);
    built = [];
    stop = 9;
    clearPartCache();
    clearBuildCache();
    const next = dir();
    adoptParts(home, next); // pokračování do jiné složky
    const again = await buildParts(b(partStoreIn(next, "t")), parts);
    expect(built).toEqual([parts[2].key]);
    clearPartCache();
    clearBuildCache();
    const clean = await kernel.asmParts(parts);
    again.forEach((r, i) => {
      const [x, y] = [r.result, clean[i].result];
      expect(r.key).toBe(clean[i].key);
      expect(x.metrics!.volume).toBeCloseTo(y.metrics!.volume, 6);
      expect(x.metrics!.area).toBeCloseTo(y.metrics!.area, 6);
      expect([x.metrics!.faces, x.metrics!.solids, x.mesh!.triangles.length]).toEqual([y.metrics!.faces, y.metrics!.solids, y.mesh!.triangles.length]);
    });
    const want = (i: number) => (20 + i) * 100 - holes.reduce((s, h) => s + Math.PI * h.radius ** 2 * 5, 0);
    again.forEach((r, k) => expect(r.result.metrics!.volume).toBeCloseTo(want(30 + k), 2));

    // jiná verze, změněný postup ani poškozený soubor se nepoužijí
    expect(await partStoreIn(home, "jina").get(parts[0])).toBeNull();
    expect(await partStoreIn(home, "t").get(item(block(33, holes)))).toBeNull();
    for (const f of fs.readdirSync(path.join(home, PART_DIR))) {
      const file = path.join(home, PART_DIR, f);
      const bytes = fs.readFileSync(file);
      bytes[bytes.length - 20] ^= 1;
      fs.writeFileSync(file, bytes);
    }
    expect(await partStoreIn(home, "t").get(parts[0])).toBeNull();
    for (const d of [home, next]) fs.rmSync(d, { recursive: true });
  }, 120_000);

  it("limit řekne, že šlo o díly nebo dvojice, ne o kroky modelu", () => {
    const at = (op: string) => {
      const c = {} as Parameters<typeof phaseInfo>[0];
      trackProgress(c, { op, phase: "feature", index: 62, total: 141, name: "" });
      return phaseInfo(c)!.text;
    };
    expect(at("asmParts")).toBe(" (ve fázi: stavba dílů sestavy, díl 63/141)");
    expect(at("interference")).toBe(" (ve fázi: kontrola kolizí, dvojice 63/141)");
    expect(at("build")).toBe(" (ve fázi: přestavba modelu, 63/141)");
  });
});
