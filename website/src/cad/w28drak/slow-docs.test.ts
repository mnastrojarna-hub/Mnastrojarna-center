/** LT28-20: zakázka s více díly – dlouho stavěný díl nevytlačí z paměti řada drobných (přes MCP trval nýt 11–18 s místo 0,2 s) */
import { afterAll, beforeAll, expect, it } from "vitest";
import { buildDoc, clearBuildCache, SLOW } from "../build";
import { realHost } from "../w22/real-host";
import type { CadDoc } from "../types";

const MS = SLOW.ms;
beforeAll(async () => void (await realHost()), 120_000);
afterAll(() => void (SLOW.ms = MS));
const box = (w: number): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: `K${w}`, material: "ocel", features: [{ id: "a", name: "a", type: "box", size: [w, 20, 10], position: [0, 0, 0], centered: false, mode: "new" }, { id: "b", name: "b", type: "box", size: [3, 3, 30], position: [1, 1, 0], centered: false, mode: "add" }] as never });

const again = async () => {
  clearBuildCache();
  await buildDoc(box(100));
  for (let i = 1; i <= 6; i++) await buildDoc(box(10 + i));
  let steps = 0;
  const r = await buildDoc(box(100), { onProgress: () => void steps++ });
  return { steps, vol: r.metrics?.volume };
};

it("po šesti dalších dílech se dlouho stavěný díl vrátí hotový a stejný", async () => {
  SLOW.ms = 1e9;
  const plain = await again();
  expect(plain.steps).toBeGreaterThan(0); // krátce stavěný díl se postaví znovu
  SLOW.ms = 0;
  const kept = await again();
  expect(kept.steps).toBe(0);
  expect(kept.vol).toBeCloseTo(100 * 20 * 10 + 9 * 20, 6);
}, 120_000);
