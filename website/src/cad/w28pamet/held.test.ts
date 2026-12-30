/** VE28-13: co běh drží mezi kroky – body pokračování v mezích paměti, krátké klíče mezipamětí */
import { expect, it } from "vitest";
import { drawingMemo, drawingMemoScope } from "../engine/sheet-eval";
import { cliWorkers } from "../cli/part-worker";
import { emptyDoc, type CadDoc } from "../types";
import { RunPoints } from "../w26pohyb/continue-run";
import { contentKey } from "./content-key";

const text = Array.from({ length: 20 }, (_, i) => `kvádr ${10 + i} 10 10`).join("\n");
const cur = { doc: emptyDoc("A"), tab: null };

it("body pokračování: nad limit se prořídnou starší, poslední dva zůstanou a jde z nich pokračovat", async () => {
  for (const async of [false, true]) {
    const p = new RunPoints<Uint8Array>(text, (_c, done) => { const s = new Uint8Array(1000).fill(done.length); return async ? Promise.resolve(s) : s; }, undefined, () => 0, 4500);
    for (let line = 1; line < 20; line++) p.opEnd(line, cur);
    await new Promise((ok) => setTimeout(ok, 0));
    const held = (p as unknown as { points: { line: number; bytes?: number }[] }).points;
    expect(held.reduce((n, x) => n + x.bytes!, 0)).toBeLessThanOrEqual(4500);
    expect(held.slice(-2).map((x) => x.line)).toEqual([18, 19]);
    const last = await p.finish(20);
    expect([last?.next, last?.state[0]]).toEqual([20, 19]);
    const early = await p.finish(12); // bod mohl být vyřazen – naváže se na dřívější, nikdy na pozdější
    if (early) expect(early.next).toBeLessThanOrEqual(12);
  }
});

it("jediný bod nad limit zůstane", async () => {
  const p = new RunPoints<Uint8Array>(text, () => new Uint8Array(9000), undefined, () => 0, 100);
  p.opEnd(1, cur);
  p.opEnd(2, cur);
  p.opEnd(3, cur);
  expect((await p.finish(4))?.next).toBe(4);
});

it("klíč obsahu je krátký a rozliší jediný znak; list se podle něj najde i přepočítá", async () => {
  const big = { a: "x".repeat(100_000), n: 1 };
  expect(contentKey(big).length).toBeLessThan(40);
  expect(contentKey(big)).toBe(contentKey({ ...big }));
  expect(contentKey(big)).not.toBe(contentKey({ ...big, n: 2 }));
  const close = drawingMemoScope();
  let calls = 0;
  const draw = drawingMemo({ drawing: async () => ({ n: ++calls }) } as never) as unknown as (d: CadDoc, m: object, o: object) => Promise<{ n: number }>;
  const doc = emptyDoc("A");
  expect((await draw(doc, {}, {})).n).toBe(1);
  expect((await draw({ ...doc, name: "B" }, {}, {})).n).toBe(1);
  expect((await draw({ ...doc, material: "hliník" }, {}, {})).n).toBe(2);
  expect((await draw(doc, {}, { scale: 2 })).n).toBe(3);
  close();
});

it("malá úloha vedle plného hlavního jádra dostane jedno pomocné jádro s menší dávkou, velká beze změny", () => {
  const w = cliWorkers("file:///x.mjs", { lang: "cs", version: "t", fontsDir: null }, 8000);
  const own = process.memoryUsage;
  const at = (mb: number) => void (process.memoryUsage = Object.assign(() => ({ ...own(), rss: mb * 1048576 }), { rss: own.rss }) as typeof own);
  try {
    at(500);
    const [free, dose] = [w.count(19), w.recycle!];
    at(2000);
    expect(w.count(19)).toBe(1);
    expect(w.recycle!).toBeLessThan(dose);
    expect(w.count(500)).toBe(free);
  } finally {
    process.memoryUsage = own;
  }
});
