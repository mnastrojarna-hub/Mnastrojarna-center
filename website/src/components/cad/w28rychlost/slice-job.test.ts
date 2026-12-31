import { describe, expect, it } from "vitest";
import { SliceJob, type Work } from "./slice-job";

const spin = (ms: number) => {
  const t = performance.now() + ms;
  while (performance.now() < t);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const idle = async (j: SliceJob) => {
  while (j.busy) await wait(5);
};

describe("SliceJob", () => {
  it("malá práce je hotová hned", () => {
    const j = new SliceJob();
    let n = 0;
    j.start(function* (): Work { for (let i = 0; i < 5; i++) n++, yield; }, true);
    expect([n, j.busy]).toEqual([5, false]);
  });
  it("mezi kousky pustí ostatní práci okna", async () => {
    const j = new SliceJob();
    let ticks = 0;
    const t = setInterval(() => ticks++, 1);
    j.start(function* (): Work { for (let i = 0; i < 40; i++) spin(4), yield; }, false);
    await idle(j);
    clearInterval(t);
    expect(ticks).toBeGreaterThan(5);
  });
  it("novější zadání nahradí rozdělané a úklid proběhne", async () => {
    const j = new SliceJob();
    const log: string[] = [];
    const work = (id: string) => function* (): Work { try { for (let i = 0; i < 20; i++) spin(3), yield; log.push(id); } finally { log.push(`konec ${id}`); } };
    j.start(work("a"), false);
    await wait(20);
    j.start(work("b"), false);
    await idle(j);
    expect(log).toEqual(["konec a", "b", "konec b"]);
  });
  it("po „hold“ už se nepřeruší, poslední zadání přijde potom", async () => {
    const j = new SliceJob();
    const log: string[] = [];
    const work = (id: string) => function* (): Work { yield "hold"; for (let i = 0; i < 20; i++) spin(3), yield; log.push(id); };
    j.start(work("a"), false);
    await wait(20);
    j.start(work("b"), false);
    j.start(work("c"), false);
    await idle(j);
    expect(log).toEqual(["a", "c"]);
  });
  it("stálý proud zadání nezabrání dokončení", async () => {
    const j = new SliceJob();
    let done = 0;
    const work = function* (): Work { for (let i = 0; i < 25; i++) spin(3), yield; done++; };
    for (let i = 0; i < 60; i++) {
      j.start(work, false);
      await wait(20);
    }
    expect(done).toBeGreaterThan(1);
    j.cancel();
  });
  it("finish dokončí rozdělané i čekající, cancel nic nedodělá", async () => {
    const j = new SliceJob();
    const log: string[] = [];
    const work = (id: string) => function* (): Work { yield "hold"; yield; log.push(id); };
    j.start(work("a"), false);
    await wait(0);
    j.start(work("b"), false);
    j.finish();
    expect(log.at(-1)).toBe("b");
    expect(j.busy).toBe(false);
    j.start(work("c"), false);
    j.cancel();
    await wait(20);
    expect(log).not.toContain("c");
  });
});
