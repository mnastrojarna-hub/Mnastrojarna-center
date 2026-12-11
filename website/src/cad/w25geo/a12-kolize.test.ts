/**
 * Vlna 25, A12: kontrola kolizí sestavy hlásila 0 u dílů, které se objemově protínají (lopatka × náboj jako dva díly).
 *
 * Příčina (sonda na diagnostickém vstupu z auditu): přesný průnik jádra (BRepAlgoAPI_Common) lopatky šablonované z mnoha
 * průřezů s rotačním nábojem vyšel PRÁZDNÝ v obou pořadích i s tolerancí – kontrola ho brala jako „žádný průnik“. Na vlastní
 * syntetické geometrii jádro průnik najde; selhání jádra se proto v testu simuluje náhradou výsledku přesného průniku.
 * Teď: prázdný přesný průnik dvojice s překrytými obálkami (hrubá fáze je neoddělila) ověří sítě obou dílů (pair-overlap.ts);
 * prokázaný průnik se hlásí jako nevyhodnotitelná dvojice s odhadem objemu (NEOVĚŘENO), oddělené díly zůstávají bez kolize.
 * Vlastní syntetická geometrie s neutrálními názvy (hub-blade-synth.ts).
 */
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { emptyAssembly, partComponent } from "../assembly";
import { clearInterferenceCache, setPairVolumeHook } from "../asm-kernel";
import { buildShape } from "../build";
import { classifyClashes } from "../clash-class";
import { groupClashes, groupText } from "../clash-report";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { clearPairGapCache } from "../pair-gap";
import { buildPairMesh } from "../pair-mesh";
import { meshOverlap, overlapStats } from "../pair-overlap";
import type { CadDoc, Vec3 } from "../types";
import { hubBladeDoc, hubProfile } from "./hub-blade-synth";
import { toolInsideRevolved } from "./independent-volume";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
let kernel: KernelClient;

beforeAll(async () => {
  setLang("cs");
  const { inProcessTransport } = await import("../kernel-inprocess");
  kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  await kernel.init();
}, 120_000);
afterEach(() => {
  setPairVolumeHook(null);
  clearInterferenceCache();
});

const full = hubBladeDoc({ sections: 23 });
const hubDoc: CadDoc = { ...full, name: "Náboj", features: full.features.filter((f) => f.type !== "loft" && f.type !== "pattern") };
const bladeDoc: CadDoc = { ...full, name: "Lopatka", features: full.features.filter((f) => f.type !== "revolve" && f.type !== "pattern").map((f) => (f.type === "loft" ? { ...f, mode: "new" as const } : f)) };
const asm = (bladeAt: Vec3 = [0, 0, 0]): CadDoc => ({
  ...emptyAssembly("Kolo"),
  components: [partComponent(hubDoc, { position: [0, 0, 0] }, { name: "Náboj" }), partComponent(bladeDoc, { position: bladeAt }, { name: "Lopatka" })],
});

/** nezávislý objem průniku: paprsky proti síti lopatky a obrysu náboje (bez booleovských operací jádra) */
let independent = 0;
async function expectedOverlap(): Promise<number> {
  if (independent) return independent;
  const blade = (await buildShape(bladeDoc)).body as r.Shape3D;
  independent = toolInsideRevolved(blade, hubProfile(), 0.2).inside;
  return independent;
}

describe("A12: kolize lopatka × náboj jako dva díly sestavy", () => {
  it("jádro průnik najde: 1 kolize, objem = nezávislý objem průniku (0,5 %), bez příznaku odhadu ze sítí", { timeout: 300_000 }, async () => {
    const d = asm();
    const pairs = await kernel.interference(d);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].mesh).toBeUndefined();
    const exp = await expectedOverlap();
    expect(exp).toBeGreaterThan(1000);
    expect(Math.abs(pairs[0].volume - exp) / exp).toBeLessThan(0.005);
    const { list } = await classifyClashes(kernel, d, pairs);
    expect(list[0], JSON.stringify(list[0])).toMatchObject({ cls: "real" });
  });

  it("jádro průnik mine (prázdný přesný průnik): dvojice se hlásí jako nevyhodnotitelná s odhadem ze sítí – ne 0 kolizí", { timeout: 300_000 }, async () => {
    setPairVolumeHook(() => ({ v: 0 }));
    clearPairGapCache();
    const found0 = overlapStats.found;
    const suspect0 = overlapStats.suspect;
    const d = asm();
    const pairs = await kernel.interference(d);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].mesh).toBe(true);
    expect((pairs as unknown as { stats: { missed?: number } }).stats.missed).toBe(1);
    expect(overlapStats.found).toBe(found0 + 1);
    // sítě nebyly v mezipaměti (náboj má jen analytické plochy) – odhad spustila kontrola rozdílem A − B
    expect(overlapStats.suspect).toBe(suspect0 + 1);
    const exp = await expectedOverlap();
    expect(Math.abs(pairs[0].volume - exp) / exp).toBeLessThan(0.02);
    // místo průniku: těžiště u kořene lopatky (poloměr 64–213 mm, nad osou náboje)
    const at = pairs[0].at!;
    expect(Math.hypot(at[0], at[1])).toBeGreaterThan(64);
    expect(Math.hypot(at[0], at[1])).toBeLessThan(213);
    const { list, counts } = await classifyClashes(kernel, d, pairs);
    expect(list[0]).toMatchObject({ cls: "undetermined", why: "kernel-missed" });
    expect(counts.undetermined).toBe(1);
    const txt = groupText(groupClashes(list, d)[0], d);
    expect(txt).toMatch(/nelze vyhodnotit/);
    expect(txt).toMatch(/přesný průnik jádra vyšel prázdný/);
    expect(txt).toMatch(/NEOVĚŘENO/);
  });

  it("oddělené díly (lopatka o 30 mm výš, obálky se překrývají): 0 kolizí i se simulovaným selháním jádra", { timeout: 300_000 }, async () => {
    for (const hook of [null, () => ({ v: 0 })]) {
      setPairVolumeHook(hook);
      clearInterferenceCache();
      const pairs = await kernel.interference(asm([0, 0, 30]));
      expect(pairs).toHaveLength(0);
      expect((pairs as unknown as { stats: { culled: number } }).stats.culled).toBe(0);
    }
  });
});

describe("A12: odhad průniku ze sítí (pair-overlap.ts)", () => {
  /** síť kvádru [x0..x1]×[0..10]×[0..10] z jádra */
  const boxMesh = (x0: number, x1: number) => {
    const s = r.makeBaseBox(x1 - x0, 10, 10).translate([(x0 + x1) / 2, 5, 0]);
    const m = s.mesh({ tolerance: 0.01, angularTolerance: 0.5 });
    return buildPairMesh(m.vertices, m.triangles, 0.01);
  };
  const id = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

  it("kvádry přes sebe o 1 mm: 100 mm³; dotyk stěnou a mezera: null", () => {
    const a = boxMesh(0, 10);
    const o = meshOverlap(a, boxMesh(9, 19), id)!;
    expect(o.volume).toBeCloseTo(100, 0);
    expect(o.depth).toBeCloseTo(10, 1);
    expect(meshOverlap(a, boxMesh(10, 20), id)).toBeNull();
    expect(meshOverlap(a, boxMesh(10.5, 20), id)).toBeNull();
    // poloha B vůči A: posun o −1 mm v X → opět 100 mm³
    const shifted = [1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0];
    expect(meshOverlap(a, boxMesh(10, 20), shifted)!.volume).toBeCloseTo(100, 0);
  });
});
