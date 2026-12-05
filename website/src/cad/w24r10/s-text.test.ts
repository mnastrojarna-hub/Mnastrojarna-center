/**
 * Vlna 24, kolo 10 – stopa s (text, sestava, pohyb): rychlé testy bez geometrie (falešné jádro – rozhoduje tok příkazů,
 * hlášky a data dokumentu). Geometrii (polohy děr, vazby, vůle, svar, rám formy) ověřuje s-kernel.test.ts nad skutečným jádrem.
 *
 *  * VER6-U6-TEXT – `upravit "Pole 1" spacingMode=total` převede rozteč jako formulář (pattern-spacing.ts), CZ / EN / DE /
 *    JSON řádek {"cmd"} / JSON záplata – polohy kusů beze změny; špatné slovo režimu = ✗, ne tichá oprava.
 */
import { describe, expect, it } from "vitest";
import type { KernelApi } from "../engine/kernel";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { entryLines } from "../engine/protocol";
import { runScript } from "../engine/run";
import { spacingModeEdit, spacingModePatch } from "../pattern-spacing";
import type { BuildResult, CadDoc } from "../types";

const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 }, ms: 1 }) as unknown as BuildResult;
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
  asmParts: async () => [],
  stepSplit: async () => null,
  exportFile: async () => new TextEncoder().encode("ISO-10303-21;").buffer,
  exportStats: async () => {
    const st = { solids: 1, volume: 1000, bbox: [[0, 0, 0], [10, 10, 10]] as [[number, number, number], [number, number, number]] };
    return { model: st, file: st };
  },
} as unknown as KernelApi;
const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 });
const run = async (text: string) => {
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, text, host());
  return { r, ws };
};
const errs = (r: Awaited<ReturnType<typeof run>>["r"]) => r.entries.filter((e) => e.level === "error").map((e) => `${e.line} ${e.text}`);

type Lin = { count: number; spacing: number; count2?: number; spacing2?: number; spacingMode?: "step" | "total"; stagger?: boolean };
/** polohy kusů jako stavba (cad/feat/pattern.ts linearInstances) – posuny podél směru 1 a 2 */
const positions = (f: Lin) => {
  const n1 = Math.max(1, Math.round(f.count));
  const n2 = Math.max(1, Math.round(f.count2 ?? 1));
  const total = f.spacingMode === "total";
  const sp2 = f.spacing2 ?? f.spacing;
  const s1 = total ? (n1 > 1 ? f.spacing / (n1 - 1) : 0) : f.spacing;
  const s2 = total ? (n2 > 1 ? sp2 / (n2 - 1) : 0) : sp2;
  const out: string[] = [];
  for (let a = 0; a < n1; a++) for (let b = 0; b < n2; b++) out.push([a * s1 + (f.stagger && b % 2 ? s1 / 2 : 0), b * s2].map((v) => Math.round(v * 1e5) / 1e5).join(";"));
  return out;
};
const DOC = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    app: "mnastrojarna-cad",
    version: 2,
    name: "PoleU6",
    material: "ocel",
    features: [
      { id: "b", name: "Kvádr 1", type: "box", size: [120, 60, 10], position: [0, 0, 0], centered: false, mode: "new" },
      { id: "h", name: "Díra 1", type: "hole", position: [10, 15, 10], axis: "Z", flip: false, diameter: 5, depth: 0, cbDiameter: 0, cbDepth: 0 },
      { id: "pl", name: "Pole 1", type: "pattern", featureId: "h", kind: "linear", count: 5, spacing: 20, direction: [1, 0, 0], ...extra },
    ],
  });
const pole = (ws: MemoryWorkspace) => ws.present().features.find((f) => f.name === "Pole 1") as unknown as Lin;

describe("VER6-U6-TEXT: změna spacingMode textem = převod rozteče jako formulář (polohy kusů beze změny)", () => {
  it("repro kontrolora: 5 ks rozteč 20 → `upravit \"Pole 1\" spacingMode=total` = celková délka 80 (ne 20), polohy 0/20/40/60/80", async () => {
    const { r, ws } = await run(`${DOC()}\nupravit "Pole 1" spacingMode=total`);
    expect(errs(r)).toEqual([]);
    const f = pole(ws);
    expect([f.spacingMode, f.spacing]).toEqual(["total", 80]);
    expect(positions(f)).toEqual(positions({ count: 5, spacing: 20 }));
    // protokol řekne, co se převedlo (ne jen „spacingMode – → total“)
    const acc = r.entries.find((e) => e.line === 2 && e.code === "op.accepted")?.text ?? "";
    expect(acc).toMatch(/spacingMode – → total, spacing 20 → 80 \(převod na celkovou délku – polohy kusů beze změny, jako formulář\)/);
    // tentýž výsledek jako formulář (pattern-form.tsx volá spacingModePatch)
    expect({ spacingMode: f.spacingMode, spacing: f.spacing }).toEqual(spacingModePatch({ count: 5, spacing: 20 }, "total"));
  });

  it("EN edit / DE bearbeiten / JSON řádek {\"cmd\"} / JSON záplata – vždy převod; zpět na krok = rozteč 20", async () => {
    const { r, ws } = await run(
      [
        DOC(),
        'edit "Pole 1" spacingMode=total',
        'bearbeiten "Pole 1" spacingMode=step',
        JSON.stringify({ cmd: 'upravit "Pole 1" spacingMode=celková' }),
        'upravit "Pole 1" {"spacingMode":"step"}',
        'upravit "Pole 1" spacingMode=gesamt',
      ].join("\n"),
    );
    expect(errs(r)).toEqual([]);
    // stejné hlášky se v protokolu slučují (L3,L5 ×2) – každý řádek 2–6 má převod
    const acc = (line: number) => r.entries.find((e) => e.code === "op.accepted" && entryLines(e).includes(line))?.text ?? "";
    expect(acc(2)).toMatch(/spacingMode – → total, spacing 20 → 80/);
    for (const k of [3, 5]) expect(acc(k)).toMatch(/spacingMode total → step, spacing 80 → 20 \(převod na krok mezi kusy/);
    for (const k of [4, 6]) expect(acc(k)).toMatch(/spacingMode step → total, spacing 20 → 80 \(převod na celkovou délku/);
    const f = pole(ws);
    expect([f.spacingMode, f.spacing]).toEqual(["total", 80]);
    expect(positions(f)).toEqual(positions({ count: 5, spacing: 20 }));
  });

  it("výslovná nová rozteč v témže příkazu se nepřevádí; neznámé slovo režimu = ✗ (žádná tichá oprava)", async () => {
    const { r, ws } = await run(`${DOC()}\nupravit "Pole 1" spacingMode=total spacing=40\nupravit "Pole 1" spacingMode=blbost`);
    expect(errs(r)).toEqual(["3 příkaz selhal: spacingMode je step (krok mezi kusy) nebo total (celková délka), ne „blbost“"]);
    const f = pole(ws);
    expect([f.spacingMode, f.spacing]).toEqual(["total", 40]);
  });

  it("mřížka (směr 2 bez vlastní hodnoty), střídavé řady i změna počtu v témže příkazu – polohy podle nového počtu a stejné rozteče", async () => {
    const { r, ws } = await run(`${DOC({ count: 4, spacing: 10, count2: 3, direction2: [0, 1, 0], stagger: true })}\nupravit "Pole 1" spacingMode=total`);
    expect(errs(r)).toEqual([]);
    const f = pole(ws);
    expect([f.spacing, f.spacing2]).toEqual([30, 20]);
    expect(positions(f)).toEqual(positions({ count: 4, spacing: 10, count2: 3, stagger: true }));
    // počet změněný týmž příkazem: rozteč 10 dál znamená krok → celková délka pro 6 ks = 50
    expect(spacingModeEdit({ count: 4, spacing: 10 }, { count: 6, spacing: 10, spacingMode: "total" }, new Set(["count", "spacingMode"]))).toEqual({ spacing: 50 });
  });

  it("rozteč vázaná na proměnnou: změna režimu bez nové hodnoty = ✗ s radou (vazba by převod tiše přepsala)", async () => {
    const { r } = await run(`${DOC()}\nproměnná p = 20\nupravit "Pole 1" spacing==p\nupravit "Pole 1" spacingMode=total`);
    expect(errs(r)).toEqual(["4 příkaz selhal: spacing je vázaná na proměnné (p) – se změnou spacingMode zadejte i novou hodnotu (spacing==výraz nebo číslo)"]);
  });
});
