import { describe, expect, it } from "vitest";
// @ts-expect-error – prostý skript sestavení bez typů
import { retryParts } from "../../../scripts/opakuj-casti.mjs";

type Scope = { setTimeout: (f: () => void, ms: number) => number; clearTimeout: () => void; importScripts?: () => void; navigator?: { onLine: boolean }; addEventListener?: (n: string, f: () => void) => void; removeEventListener?: () => void };
function kit(fails: number, extra: Partial<Scope> = {}) {
  const pauses: number[] = [];
  const thrown: unknown[] = [];
  let calls = 0;
  const scope: Scope = {
    setTimeout: (f, ms) => {
      if (ms) pauses.push(ms);
      queueMicrotask(() => { try { f(); } catch (e) { thrown.push(e); } });
      return 1;
    },
    clearTimeout: () => undefined,
    ...extra,
  };
  const req = { e: (id: number): Promise<unknown> => { if (++calls <= fails) throw new Error("NetworkError"); return Promise.resolve(id); } };
  (retryParts as (r: typeof req, w: number[], s: Scope) => void)(req, [300, 1000], scope);
  return { req, pauses, thrown, calls: () => calls };
}

describe("část programu, která se nestáhla (VE28-11)", () => {
  it("stáhne se znovu i po chybě vyhozené rovnou (importScripts)", async () => {
    const k = kit(2);
    expect(await k.req.e(7)).toBe(7);
    expect(k.pauses).toEqual([300, 1000]);
  });
  it("trvalá chyba se vyhodí; při startu vlákna i ven z něj, aby stránka nečekala navždy", async () => {
    const page = kit(99);
    await expect(page.req.e(7)).rejects.toThrow("NetworkError");
    expect(page.calls()).toBe(3);
    const worker = kit(99, { importScripts: () => undefined, addEventListener: () => undefined });
    await expect(worker.req.e(7)).rejects.toThrow("NetworkError");
    await new Promise((r) => setTimeout(r, 1));
    expect(page.thrown).toHaveLength(0);
    expect(worker.thrown).toHaveLength(1);
  });
  it("zprávy pro vlákno počkají, až se načtou všechny jeho části", async () => {
    const bus = new EventTarget();
    const got: unknown[] = [];
    const scope = { setTimeout: (f: () => void) => { setTimeout(f, 0); return 1; }, clearTimeout: () => undefined, importScripts: () => undefined, addEventListener: bus.addEventListener.bind(bus), removeEventListener: bus.removeEventListener.bind(bus), dispatchEvent: bus.dispatchEvent.bind(bus) };
    let left = 1;
    const req = { e: (id: number): Promise<unknown> => { if (id === 2 && left-- > 0) throw new Error("NetworkError"); return Promise.resolve(id); } };
    (retryParts as (r: typeof req, w: number[], s: typeof scope) => void)(req, [1], scope);
    const start = Promise.all([req.e(1), req.e(2)]).then(() => bus.addEventListener("message", (e) => got.push((e as MessageEvent).data)));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    for (const data of ["jazyk", "start"]) bus.dispatchEvent(new MessageEvent("message", { data }));
    await start;
    expect(got).toEqual([]);
    await new Promise((r) => setTimeout(r, 10));
    bus.dispatchEvent(new MessageEvent("message", { data: "další" }));
    expect(got).toEqual(["jazyk", "start", "další"]);
  });
  it("bez připojení čeká na jeho návrat", async () => {
    let back: (() => void) | undefined;
    const k = kit(1, { navigator: { onLine: false }, addEventListener: (_n, f) => { back = f; }, removeEventListener: () => undefined });
    const p = k.req.e(7);
    await new Promise((r) => setTimeout(r, 1));
    expect(back).toBeTypeOf("function");
    back!();
    expect(await p).toBe(7);
  });
});
