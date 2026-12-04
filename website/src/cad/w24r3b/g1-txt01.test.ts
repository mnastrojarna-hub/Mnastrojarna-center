/**
 * Vlna 24, kolo 3b, stopa g1 – TXT-01 (protokol TEXT/GUI): kvádr 60 × 40 × 20, zaoblení R3 se setbackem 6 mm na tři hrany
 * u vrcholu i na všechny hrany. Model musí být přesně platný a STEP po zpětném načtení a přepočtu tolerancí (krok
 * přijímajícího CADu, kontrola exportu QA3-B26) platný s tolerancí do meze věrné kopie (min(RETOL_TOL_MAX, největší
 * tolerance modelu)). Dřív: všechny hrany → soubor 8 z 26 vadných ploch, po přepočtu tolerance 0,0032 mm nad mezí 0,001 mm.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { RETOL_TOL_MAX, retolLimit } from "../agent-out";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string) => {
  const ws = new MemoryWorkspace();
  const h = host();
  const r = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r, ws, h };
};

describe("TXT-01: setback R3 / 6 mm – přesně platný model a STEP po načtení do meze věrné kopie", () => {
  it("tři hrany u vrcholu (E10 E6 E5) i všechny hrany: přesně platné, STEP po přepočtu tolerancí do meze", { timeout: 300_000 }, async () => {
    for (const sel of ["hrany E10 E6 E5 ", ""]) {
      const { r, ws, h } = await run(`nový díl "Kvádr se setbackem"\nkvádr 60 40 20\nzaoblit 3 ${sel}setback 6\nkontrola přesně`);
      const full = r.full ?? "";
      expect(r.counts?.errors ?? 0, full).toBe(0);
      expect(full, sel).toMatch(/= L4 check .* valid=1 vcheck=exact/);
      const d = ws.present();
      const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
      expect(model.validExact, sel).toBe(true);
      expect(model.faces).toBe(sel ? 10 : 26);
      // věrná kopie: buď přesně platný už po načtení, nebo po přepočtu tolerancí s tolerancí do meze (agent-out.ts)
      if (file.validExact !== true) {
        expect(file.retolValid, sel).toBe(true);
        expect(file.retolMaxTol!, sel).toBeLessThanOrEqual(retolLimit(model.maxTol));
      }
      expect(model.maxTol ?? 0, sel).toBeLessThanOrEqual(RETOL_TOL_MAX);
      expect(Math.abs(file.volume - model.volume)).toBeLessThan(0.01);
    }
  });
});

describe("TXT-01 × QA3-B26 (z1): export STEP setbacku na všech hranách = věrná kopie", () => {
  it("export step (i přísně): ✓ check=ok, žádné out.reload-invalid", { timeout: 300_000 }, async () => {
    const { r } = await run('nový díl "Kvádr se setbackem"\nkvádr 60 40 20\nzaoblit 3 setback 6\nexport step\npřísně\nexport step');
    const full = r.full ?? "";
    expect(r.counts?.errors ?? 0, full).toBe(0);
    expect(r.entries.filter((e) => e.code === "out.reload-invalid"), full).toEqual([]);
    const fl = full.split("\n").filter((l) => /^F step /.test(l));
    expect(fl.length, full).toBeGreaterThanOrEqual(1);
    for (const l of fl) expect(l).toMatch(/ check=ok\b/);
  });
});
