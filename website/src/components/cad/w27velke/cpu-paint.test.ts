/** Kreslení bez grafické karty: změna obrazu uprostřed vyhlazování začne vyhlazovat od prvního vzorku (dřív zůstal obraz vybledlý). */
import { afterEach, expect, it, vi } from "vitest";
import type { CpuView } from "@/cad/w27cpu/raster";
import { CpuPaint } from "./cpu-paint";

type Ask = { t: string; n: number; at: number; of: number; y0: number; y1: number };
afterEach(() => vi.unstubAllGlobals());

it("nový pohled během vzorku vyhlazení", () => {
  const asks: { w: { onmessage: (e: unknown) => void }; m: Ask }[] = [];
  vi.stubGlobal("Worker", class {
    onmessage = () => undefined;
    postMessage(m: Ask) { if (m.t === "view") asks.push({ w: this as never, m }); }
    addEventListener() {}
    terminate() {}
  });
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("navigator", { hardwareConcurrency: 4 });
  vi.stubGlobal("ImageData", class {});
  const canvas = () => ({ style: {}, setAttribute() {}, after() {}, remove() {}, getContext: () => ({ putImageData() {} }), width: 0, height: 0 });
  vi.stubGlobal("document", { createElement: canvas, documentElement: { toggleAttribute() {} } });
  const cpu = CpuPaint.create({} as HTMLElement, canvas() as unknown as HTMLCanvasElement, true)!;
  expect(cpu).toBeTruthy();
  const view = () => ({ w: 100, h: 100, k: 1 }) as CpuView;
  /** vlákna odpoví na poslední zadání; vrací číslo vzorku (−1 = obraz bez vyhlazení) */
  const answer = () => {
    const now = asks.splice(0);
    for (const { w, m } of now) w.onmessage({ data: { n: m.n, at: m.at, y0: m.y0, y1: m.y1, ms: 1, stats: { parts: 0, hidden: 0, tris: 0, lines: 0 }, ...(m.at === m.of - 1 ? { buf: new ArrayBuffer(8) } : {}) } });
    return now[0].m.of > 1 ? now[0].m.at : -1;
  };
  cpu.request(view, false);
  expect(answer()).toBe(-1);
  for (const want of [0, 1]) {
    cpu.refine();
    expect(answer()).toBe(want);
  }
  cpu.refine();
  cpu.request(view, false); // vybarvený díl nebo jiný pohled, vzorek 2 se ještě počítá
  expect(answer()).toBe(2);
  expect(answer()).toBe(-1);
  cpu.refine();
  expect(answer()).toBe(0);
});
