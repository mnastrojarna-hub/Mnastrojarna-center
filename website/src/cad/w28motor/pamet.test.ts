import { describe, expect, it, vi } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { CadDoc } from "../types";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { renewal } from "../w27hlaseni31/kernel-renew";

const TEXT = `nový díl "P"\nkvádr 120 80 20\n${[...Array(8)].map((_, i) => `díra 6 v ${15 + (i % 4) * 30} ${20 + Math.floor(i / 4) * 40}`).join("\n")}\nzaoblit 3 hrany svislé\nvýkres nový`;
const part = async (): Promise<CadDoc> => {
  const ws = new MemoryWorkspace();
  await runReal(TEXT, {}, ws);
  return ws.listDocs().find((x) => x.doc.name === "P")!.doc;
};
describe("KT28-17: paměť jádra", () => {
  it("výměna jádra mezi výkresy, stavbou, exportem a kontrolou výsledek nezmění", async () => {
    const d = await part();
    const k = await realKernel();
    const { renderSheet } = await import("../drawing-export");
    const all = async () => {
      const s = await renderSheet(d, 0, (doc, meta, o) => k.drawing(doc, meta, o));
      const b = await k.build(d);
      const step = new Uint8Array(await k.exportFile(d, "step"));
      return { svg: JSON.stringify(s.out).length, faces: b.metrics?.faces, volume: b.metrics?.volume, step: step.length, stats: await k.exportStats(d, step, "step"), valid: (await k.validity(d)).valid, face: await k.face(0) };
    };
    const plain = await all();
    const n = renewal.count;
    const due = vi.spyOn(renewal, "due").mockImplementation(() => true);
    try {
      expect(await all()).toEqual(plain);
      expect(renewal.count).toBeGreaterThanOrEqual(n + 5);
    } finally {
      due.mockRestore();
    }
    expect(plain.valid).toBe(true);
  }, 120_000);
});
