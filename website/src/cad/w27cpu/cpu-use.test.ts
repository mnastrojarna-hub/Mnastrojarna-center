import { afterEach, describe, expect, it, vi } from "vitest";
import { cpuMoved, onCpuDrawing, setCpuDrawing, whenStill } from "./cpu-use";

afterEach(() => {
  setCpuDrawing(false);
  vi.useRealTimers();
});
describe("šetření bez grafické karty", () => {
  it("práce na pozadí čeká na konec otáčení, ale ne donekonečna", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "performance"] });
    let done = false;
    setCpuDrawing(true);
    cpuMoved();
    void whenStill(8000, 400).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(300);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(done).toBe(true);
    done = false;
    const spin = setInterval(() => cpuMoved(), 50);
    cpuMoved();
    void whenStill(2000, 400).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(1500);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(700);
    expect(done).toBe(true);
    clearInterval(spin);
  });
  it("s kartou nečeká vůbec a změna režimu se ohlásí jednou", async () => {
    const f = vi.fn();
    const off = onCpuDrawing(f);
    cpuMoved();
    await whenStill();
    setCpuDrawing(true);
    setCpuDrawing(true);
    expect(f).toHaveBeenCalledTimes(1);
    off();
  });
});
