/**
 * Fronta 24. 12.: `předloha "…"` / `předloha výtah …` nad výkresem zákazníka, jehož text kóty neodpovídá nakreslené geometrii,
 * dávaly ✗ msg.error bez kódu (příkaz přitom uspěl). Rozpor uvnitř předlohy je ⚠ reference.source-conflict s textem.
 */
import { describe, expect, it } from "vitest";
import { refSourceLineCodes } from "../reference/text";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { hostOf, realKernel, texts } from "./real-run";

// syntetická předloha DXF: úsečka 100 mm a kóta, jejíž text tvrdí 120
const DXF = ["0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "0", "10", "0", "20", "0", "11", "100", "21", "0", "0", "LINE", "8", "0", "10", "100", "20", "0", "11", "100", "21", "40", "0", "LINE", "8", "0", "10", "100", "20", "40", "11", "0", "21", "40", "0", "LINE", "8", "0", "10", "0", "20", "40", "11", "0", "21", "0",
  "0", "DIMENSION", "8", "0", "10", "100", "20", "-15", "11", "50", "21", "-15", "70", "0", "1", "120", "13", "0", "23", "0", "14", "100", "24", "0", "42", "100", "0", "ENDSEC", "0", "EOF", ""].join("\n");

describe("rozpor uvnitř předlohy", () => {
  it("refSourceLineCodes: řádky rozporu předlohy ano, ostatní ne; výtah bere každý řádek ✗ / ⚠", () => {
    const log = ["✓ připojeno: předloha „x.dxf“", "✗ text kóty ≠ geometrie: 1 – list 1 kóta d1: text 120, geometrie 100", "✗ rozpor: díra bez kóty", "⚠ možný rozpor: Ø", "✗ poslední kontrola kót (…): 1 ✓, 2 ✗"];
    expect(Object.keys(refSourceLineCodes("load", log))).toEqual([log[1], log[2], log[3]]);
    expect(Object.keys(refSourceLineCodes("extract", ["· 1.1 d1: 100", "✗ 1.1 d2: 120 · změřeno 100", "≈ 1.1 d3"]))).toEqual(["✗ 1.1 d2: 120 · změřeno 100"]);
  });
  it("předloha DXF s kótou 120 na úsečce 100: příkaz uspěje, rozpor je ⚠ reference.source-conflict, žádné msg.error", async () => {
    const host = hostOf((await realKernel()) as unknown as KernelApi, { "predloha-t.dxf": new TextEncoder().encode(DXF) });
    const r = await runScript(new MemoryWorkspace(), 'nový díl "Kopie"\npředloha "predloha-t.dxf"\npředloha výtah kóty\npředloha výtah rozpory', host);
    const all = texts(r).join("\n");
    expect(r.entries.filter((e) => e.code === "msg.error" || e.code === "msg.warn").map((e) => e.text), all).toEqual([]);
    const c = r.entries.filter((e) => e.code === "reference.source-conflict");
    expect(c.length, all).toBeGreaterThanOrEqual(2);
    expect(c.every((e) => e.level === "warn")).toBe(true);
    expect(c[0].text).toMatch(/text kóty ≠ geometrie: 1 .*text 120, geometrie 100/);
  }, 180_000);
});
