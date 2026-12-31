/** MO28-06: barevná mapa výseku musí pokrýt celý díl – uzavřený povrch s jeho objemem a správnými čísly ploch. */
import { beforeAll, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import type { CadDoc } from "../types";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { strengthOfDoc } from "./job";

beforeAll(async () => void (await realKernel()), 60_000);

it("disk s drážkami: mapa je celý díl, každá plocha má své kopie na svém místě", async () => {
  const w = new MemoryWorkspace();
  await runReal(`nový díl "K"\nválec 200 10\ndíra 40 skrz\nskica XY odsazení -1: čára 92 -4 105 -4 105 4 92 4 uzavřít\nvysunout 14 odebrat\npole kruhové 12 osa Z`, {}, w);
  const doc = (w as unknown as { list: { hist: { present: CadDoc } }[] }).list.map((t) => t.hist.present).find((d) => d.features.length)!;
  const r = await strengthOfDoc(doc, { mat: { E: 210_000, nu: 0.3, rho: 7850 }, supports: [], loads: { spin: { p: [0, 0, 0], d: [0, 0, 1], w: 300 } }, size: 5 });
  expect(r.why).toBeUndefined();
  expect(r.parts).toBeGreaterThan(3);
  const m = r.map!;
  const P = (i: number) => [m.x[3 * i], m.x[3 * i + 1], m.x[3 * i + 2]];
  let V = 0;
  const mid = new Map<number, { a: number; c: number[] }>();
  for (let g = 0; g < m.g.length; g += 3)
    for (let i = m.g[g]; i < m.g[g] + m.g[g + 1]; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => P(m.t[i + k]));
      const n = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]];
      V += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
      const u = b.map((v, k) => v - a[k]);
      const v = c.map((q, k) => q - a[k]);
      const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      const f = mid.get(m.g[g + 2]) ?? { a: 0, c: [0, 0] };
      f.a += A;
      for (const k of [0, 1]) f.c[k] += (A * (a[k] + b[k] + c[k])) / 3;
      mid.set(m.g[g + 2], f);
    }
  // uzavřený povrch s normálami ven = objem dílu
  expect(Math.abs(V / r.volume - 1)).toBeLessThan(0.01); // hrubá síť (prvky 5 mm)
  // čelo, čelo, díra + 12 × (obvod, dva boky, dno); těžiště drážkových ploch leží na okraji, ne ve středu
  expect(mid.size).toBe(3 + 48);
  const far = Array.from(mid.values(), (f) => Math.hypot(f.c[0] / f.a, f.c[1] / f.a)).filter((q) => q > 90);
  expect(far).toHaveLength(48);
}, 200_000);
