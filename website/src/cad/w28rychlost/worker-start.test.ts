import { describe, expect, it } from "vitest";
import { startWithRetry } from "./worker-start";

type On = { message: (m: string) => void; error: (t: string) => void };
function setup(waits = [1, 2]) {
  const made: { on: On; got: unknown[]; ended: boolean }[] = [];
  const queue: (() => void)[] = [];
  const out: string[] = [];
  const link = startWithRetry<string>(
    (on) => {
      const w = { on, got: [] as unknown[], ended: false };
      made.push(w);
      return { post: (m) => void w.got.push(m), terminate: () => void (w.ended = true) };
    },
    { message: (m) => out.push(m), error: (t) => out.push(`chyba ${t}`) },
    waits,
    (f) => void queue.push(f),
  );
  return { made, out, link, tick: () => queue.shift()?.() };
}

describe("vlákno, které se nenačetlo (VE28-11)", () => {
  it("pustí se potichu znovu a dostane čekající zprávy", () => {
    const s = setup();
    s.link.post("a");
    s.made[0].on.error("");
    s.link.post("b");
    s.tick();
    expect(s.made[0].ended).toBe(true);
    expect(s.made[1].got).toEqual(["a", "b"]);
    s.made[1].on.message("hotovo");
    expect(s.out).toEqual(["hotovo"]);
  });
  it("po první odpovědi je chyba skutečný pád", () => {
    const s = setup();
    s.made[0].on.message("žiju");
    s.made[0].on.error("paměť");
    expect(s.out).toEqual(["žiju", "chyba paměť"]);
    expect(s.made).toHaveLength(1);
  });
  it("vlákno opakuje stahování samo dlouho → výpadek se ohlásí do 20 s, ne až po všech pokusech", () => {
    let t = 0;
    const out: string[] = [], ons: On[] = [], queue: (() => void)[] = [];
    startWithRetry<string>((on) => (ons.push(on), { post: () => {}, terminate: () => {} }), { message: () => {}, error: (x) => out.push(x) }, undefined, (f) => void queue.push(f), () => t);
    t = 13_000;
    ons[0].error("síť");
    queue.shift()!();
    expect(out).toEqual([]);
    t = 26_000;
    ons[1].error("síť");
    expect(out).toEqual(["síť"]);
    expect(queue).toHaveLength(0);
  });
  it("trvalý výpadek se nakonec ohlásí, ukončené vlákno se už nepouští", () => {
    const s = setup();
    for (let i = 0; i < 3; i++) { s.made[i].on.error("síť"); s.tick(); }
    expect(s.out).toEqual(["chyba síť"]);
    const t = setup();
    t.made[0].on.error("");
    t.link.terminate();
    t.tick();
    expect(t.made).toHaveLength(1);
  });
});
