import { describe, expect, it } from "vitest";
import { yielder } from "./yield-main";

describe("yielder – předání řízení dlouhého výpočtu", () => {
  it("předá řízení nejvýš jednou za časový úsek a mezitím pustí časovače", async () => {
    const breathe = yielder(20);
    let ticks = 0;
    const iv = setInterval(() => ticks++, 1);
    let yields = 0;
    const end = Date.now() + 120;
    while (Date.now() < end) {
      const w = breathe();
      if (w) {
        yields++;
        await w;
      }
    }
    clearInterval(iv);
    expect(yields).toBeGreaterThanOrEqual(3);
    expect(yields).toBeLessThanOrEqual(8);
    expect(ticks).toBeGreaterThan(0);
  });
});
