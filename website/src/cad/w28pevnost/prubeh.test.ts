/** LT28-19: vnitřní válec podvozku – síť bez zadání skončila chybou a jemnější síť stála minuty bez posunu průběhu */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { progressLabel } from "../w28vazba/label";
import { phaseInfo, trackProgress } from "../cli/watchdog";
import { span, tick, withWork } from "./progress";
import { cg, type Precond } from "./solve";
import { whyText } from "./text";

describe("průběh a konec výpočtu pevnosti", { timeout: 240_000 }, () => {
  let kernel: Awaited<ReturnType<typeof realKernel>>;
  beforeAll(async () => void (kernel = await realKernel()), 60_000);

  it("velikost prvku bez zadání: silný kus s tenkým žebrem se zjemní sám a průběh roste po krocích", async () => {
    const seen: { pct: number; text: string }[] = [];
    const off = kernel.onProgress?.((p) => p?.op === "strength" && p.phase === "feature" && seen.push({ pct: p.index, text: progressLabel(p) }));
    const r = await runReal(`nový díl "Kus s žebrem"\nkvádr 60 60 60\nkvádr 60 4 200 v 0 60 0 přidat\nmateriál S355\npevnost podpora -Z síla +Z 0 0 -1000`, {}, new MemoryWorkspace());
    off?.();
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.text}`).join("\n");
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/vm\.max=/);
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.every((x, i) => !i || x.pct > seen[i - 1].pct)).toBe(true);
    for (const w of ["tvořím síť", "sestavuji soustavu", "řeším soustavu"]) expect(seen.some((x) => x.text.includes(w))).toBe(true);
  });

  it("podíl neklesne ani při druhém pokusu; po výpočtu se nic nehlásí", () => {
    const got: number[] = [];
    withWork((p) => got.push(p), () => {
      span(0, 0.5);
      tick("solve", 1);
      tick("mesh", 0);
      span(0.5, 1);
      tick("solve", 0.5);
    });
    tick("solve", 1);
    expect(got).toEqual([0.5, 0.82]);
  });

  it("přerušený výpočet řekne fázi pevnosti, ne „přestavba modelu“", () => {
    const c = {} as Parameters<typeof phaseInfo>[0];
    trackProgress(c, { op: "strength", index: 41, total: 100, name: progressLabel({ op: "strength", phase: "feature", type: "solve", index: 41, total: 100 }) });
    expect(phaseInfo(c)!.text).toBe(" (Pevnost: řeším soustavu (41 %))");
  });

  it("nedopočítaná soustava a nevystižený tvar řeknou o kolik a co zadat", () => {
    // špatně podmíněná soustava: dva kroky nestačí
    const K = { n: 1, ptr: [0, 1], col: [0], a: Float64Array.from([1, 0, 0, 0, 1e3, 0, 0, 0, 1e6]) };
    const M = { hold: [null], apply: (r: Float64Array, z: Float64Array) => z.set(r) };
    expect(() => cg(K as never, M as unknown as Precond, Float64Array.from([1, 1, 1]), 1e-9, 2)).toThrow("slow");
    expect(whyText("slow")).toMatch(/4000 krocích.*přidejte podporu/);
    expect(whyText("volume", { h: 24, gap: -0.061 })).toMatch(/prvcích 24 mm.*liší o 6,1 %.*síť 16/);
  });
});
