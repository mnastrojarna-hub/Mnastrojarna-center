import { expect, it } from "vitest";
import { ProgressThin } from "./progress-thin";

it("3 000 dílů: nejvýš řádek za sekundu s procenty a odhadem, první a poslední vždy", () => {
  const t = new ProgressThin();
  const out: { i: number; pct: number; restSec: number | null }[] = [];
  for (let i = 0; i < 3000; i++) {
    const r = t.next({ op: "asmParts", index: i, total: 3000 }, i * 20); // 60 s
    if (r) out.push({ i, ...r });
  }
  expect(out[0].i).toBe(0);
  expect(out.at(-1)).toEqual({ i: 2999, pct: 100, restSec: null });
  expect(out.length).toBeLessThan(65);
  const mid = out.find((x) => x.i >= 1500)!;
  expect(mid.pct).toBe(50);
  expect(mid.restSec).toBeGreaterThan(27);
  expect(mid.restSec).toBeLessThan(32);
});
it("malá operace a pojmenovaná fáze se nemění; nová operace začíná hned", () => {
  const t = new ProgressThin();
  for (let i = 0; i < 20; i++) expect(t.next({ op: "build", index: i, total: 20 }, i)).toEqual({ pct: -1, restSec: null });
  expect(t.next({ op: "export", phase: "model", total: 900 }, 21)!.pct).toBe(-1);
  expect(t.next({ op: "a", index: 0, total: 100 }, 22)).toBeTruthy();
  expect(t.next({ op: "a", index: 1, total: 100 }, 23)).toBeNull();
  expect(t.next({ op: "b", index: 0, total: 100 }, 24)).toBeTruthy();
});
