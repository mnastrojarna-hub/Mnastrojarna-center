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
      // x3a: soubor přesně platný už po načtení (Coonsova záplata s přesnými hranicemi)
      expect(file.validExact, sel).toBe(true);
      if (file.validExact !== true) {
        expect(file.retolValid, sel).toBe(true);
        expect(file.retolMaxTol!, sel).toBeLessThanOrEqual(retolLimit(model.maxTol));
      }
      expect(model.maxTol ?? 0, sel).toBeLessThanOrEqual(RETOL_TOL_MAX);
      expect(Math.abs(file.volume - model.volume)).toBeLessThan(0.01);
    }
  });
});

// vlna 24 kolo 4 (TG2-PRESNA-KONTROLA, VER-TXT-01 / REG-3-2): soubor, který po zpětném načtení neprojde úplnou přesnou
// kontrolou, je ✗ out.reload-invalid. x3a: záplata rohu setbacku je Coonsova plocha s přesnými hranicemi – soubor po načtení
// přesně platný → ✓ věrná kopie i v přísném režimu (dřív ✗ 8/26, soubor v přísném režimu nezapsán)
describe("TXT-01 × QA3-B26: export STEP setbacku na všech hranách – jeden pravdivý verdikt", () => {
  it("export step: ✓ věrná kopie check=ok; přísně: soubor zapsán", { timeout: 300_000 }, async () => {
    const { r } = await run('nový díl "Kvádr se setbackem"\nkvádr 60 40 20\nzaoblit 3 setback 6\nexport step\npřísně\nexport step');
    const full = r.full ?? "";
    expect(r.entries.filter((e) => e.code === "out.reload-invalid"), full).toHaveLength(0);
    expect(full.match(/→ věrná kopie modelu/g)?.length, full).toBe(2);
    expect(full).not.toMatch(/soubor nezapsán/);
    const fl = full.split("\n").filter((l) => /^F step /.test(l));
    expect(fl.length, full).toBe(2);
    expect(fl.every((l) => / check=ok\b/.test(l))).toBe(true);
  });
});
