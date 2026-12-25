import { afterEach, describe, expect, it, vi } from "vitest";
import { beginOpen, cancelOpen, openProgress } from "./open-progress";

afterEach(() => vi.useRealTimers());
describe("průběh otevření sestavy (A9)", () => {
  it("díl k z n, čas od posledního dokončeného dílu a zrušení", () => {
    vi.useFakeTimers({ now: 1000 });
    const cancel = vi.fn();
    const r = beginOpen("asmParts", 10, cancel);
    vi.setSystemTime(3000);
    r.step(4, "Díl 4");
    expect(openProgress()).toMatchObject({ index: 3, total: 10, name: "Díl 4", startedAt: 1000, featureAt: 3000 });
    vi.setSystemTime(9000);
    r.step(4, "Díl 5"); // další zpráva bez dokončeného dílu – stále „bez průběhu 6 s“
    expect(openProgress()).toMatchObject({ name: "Díl 5", featureAt: 3000 });
    expect(cancelOpen()).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    r.end();
    expect(openProgress()).toBeNull();
    expect(cancelOpen()).toBe(false);
  });
  it("starší průběh novější neukončí", () => {
    const a = beginOpen("asmParts", 2);
    const b = beginOpen("asmParts", 5);
    a.step(1);
    a.end();
    expect(openProgress()?.total).toBe(5);
    b.end();
  });
});
