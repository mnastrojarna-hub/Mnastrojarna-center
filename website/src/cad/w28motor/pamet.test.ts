import { describe, expect, it, vi } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { cachedSteps, carryBuildCache, carryLimit, clearBuildCache } from "../build";
import type { CadDoc } from "../types";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { renewal } from "../w27hlaseni31/kernel-renew";

const TEXT = `nový díl "P"\nkvádr 120 80 20\n${[...Array(8)].map((_, i) => `díra 6 v ${15 + (i % 4) * 30} ${20 + Math.floor(i / 4) * 40}`).join("\n")}\nzaoblit 3 hrany svislé\nvýkres nový`;
const part = async (): Promise<CadDoc> => {
  const ws = new MemoryWorkspace();
  await runReal(TEXT, {}, ws);
  return ws.listDocs().find((x) => x.doc.name === "P")!.doc;
};
/** zápis těles při výměně jádra zaokrouhlí na 15 platných číslic */
const round = <T>(x: T): T => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Number(v.toFixed(6)) + 0 : v)));
describe("KT28-17: paměť jádra", () => {
  it("výměna jádra mezi výkresy, stavbou, exportem a kontrolou výsledek nezmění", async () => {
    const d = await part();
    const k = await realKernel();
    const { renderSheet } = await import("../drawing-export");
    const all = async () => {
      const s = await renderSheet(d, 0, (doc, meta, o) => k.drawing(doc, meta, o));
      const b = await k.build(d);
      const step = new Uint8Array(await k.exportFile(d, "step"));
      return round({ svg: JSON.stringify(round(s.out)).length, faces: b.metrics?.faces, volume: b.metrics?.volume, step: step.length, stats: await k.exportStats(d, step, "step"), valid: (await k.validity(d)).valid, face: await k.face(0) });
    };
    const plain = await all();
    const n = renewal.count;
    const due = vi.spyOn(renewal, "due").mockImplementation(() => true);
    try {
      expect(await all()).toEqual(plain);
      carryLimit.minMs = 0; // i s tělesy přenesenými do nového jádra (MO28-17)
      expect(await all()).toEqual(plain);
      expect(renewal.count).toBeGreaterThanOrEqual(n + 5);
    } finally {
      due.mockRestore();
      carryLimit.minMs = 3000;
    }
    expect(plain.valid).toBe(true);
  }, 120_000);

  it("MO28-17: hotové kroky stavby jdou přes výměnu jádra s sebou – díl se nestaví znovu", async () => {
    const d = await part();
    const k = await realKernel();
    const { faces, volume } = (await k.build(d)).metrics!;
    carryLimit.minMs = 0;
    try {
      const steps = cachedSteps(d).length;
      const back = carryBuildCache()!;
      clearBuildCache();
      expect(cachedSteps(d)).toEqual([]);
      back();
      expect(cachedSteps(d).length).toBe(steps);
      const more = structuredClone(d);
      more.features.push({ id: "x", name: "Kvádr 2", type: "box", size: [10, 10, 10], position: [0, 0, 20], mode: "add" } as never);
      const next = await k.build(more);
      expect(next.metrics!.volume).toBeCloseTo(volume + 1000, 6);
      expect(next.metrics!.faces).toBeGreaterThan(faces);
      expect(next.status.every((s) => s.ok && !s.warning)).toBe(true);
    } finally {
      carryLimit.minMs = 3000;
    }
  }, 60_000);
});
