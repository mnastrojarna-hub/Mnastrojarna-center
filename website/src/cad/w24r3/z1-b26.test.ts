/**
 * Vlna 24, kolo 3, stopa z1 – QA3-B26 / A2: STEP po zpětném načtení. Kontrolní načtení přepočte tolerance hran a vrcholů
 * (krok přijímajícího CADu) a teprve pak hodnotí: tolerance po přepočtu do meze modelu = ✓ věrná kopie s poznámkou;
 * výstraha jen u skutečné vady. Neutrální geometrie: levý závit M30×2 na válci, anuloid, svařenec ze sloučených profilů.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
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

describe("QA3-B26: kontrolní načtení STEP hodnotí po přepočtu tolerancí", () => {
  // vlna 24 kolo 4 (TG2-PRESNA-KONTROLA, REG-3-2): rozhoduje soubor, jak ho načte příjemce (bez přepočtu tolerancí). Kolo 4
  // x2 (záměrná změna): zápis STEP zpřesní p-křivky (formats/step-pcurves.ts) → soubor přesně platný bez přepočtu = ✓
  it("levý závit M30×2 na válci Ø30: soubor po načtení přesně platný (p-křivky zpřesněny při zápisu) → ✓ věrná kopie, check=ok", { timeout: 300_000 }, async () => {
    const { r, ws, h } = await run('nový díl "Válec se závitem"\nválec 30 12\nprvek surf.helixSweep profile=thread60 thread=M30×2 side=external turns=5 lefthand=1 mode=cut\nexport step');
    const full = r.full ?? "";
    expect(full).toMatch(/^✓ L4 kontrola STEP: soubor znovu načten jádrem – těles: 1, .* → věrná kopie modelu · p-křivky zpřesněny při zápisu: hran \d+ \(odchylka 3D křivek od ploch [\d,]+e-7 → [\d,]+e-8 mm\)/m);
    expect(full).not.toMatch(/out\.reload-invalid/);
    expect(r.protocol).toMatch(/check=ok/);
    const d = ws.present();
    const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
    expect(model.validExact).toBe(true);
    expect(file).toMatchObject({ validExact: true });
    expect(file.retolValid).toBeUndefined();
  });
  it("anuloid z rotace a svařenec ze sloučených profilů: soubor přesně platný i bez přepočtu → ✓ věrná kopie", { timeout: 300_000 }, async () => {
    for (const text of [
      'nový díl "Anuloid"\nskica XY: kružnice 10 v 20 0\nrotovat 360 osa Y',
      'nový díl "Kotouč s drážkou"\nválec 60 10\nskica XY: kružnice 8 v 22 0\nrotovat 360 osa Y odebrat',
      'nový díl "Rám"\nkvádr 100 10 10\nkvádr 10 10 80 v 45 0 10\nválec 16 30 v 50 -10 60 osa y',
    ]) {
      const { r } = await run(`${text}\nexport step`);
      expect(r.full ?? "", text).toMatch(/kontrola STEP: soubor znovu načten jádrem – těles: 1, .* → věrná kopie modelu/);
      expect(r.full ?? "", text).not.toMatch(/out\.reload-invalid/);
    }
  });
  // vlna 24 kolo 4 (x2, záměrná změna): závit M18×1,5 z prvku Závit má hrany průsečnic s geometrickou mezerou ~6e-5 mm
  // (dřív ✗ ani po přepočtu tolerancí) – zápis STEP jim dá novou 3D křivku i p-křivky z přesných bodů průsečnice
  it("závit M18×1,5 z prvku Závit: hrany průsečnic s mezerou dostanou při zápisu novou 3D křivku → ✓ věrná kopie, check=ok", { timeout: 300_000 }, async () => {
    const { r, ws, h } = await run('nový díl "Šroub"\nválec 18 30\nzávit M18×1,5 délka 20 v 0 0 10 šroubovice\nexport step');
    expect(r.full ?? "").toMatch(/^✓ L4 kontrola STEP: .* → věrná kopie modelu · p-křivky zpřesněny při zápisu: hran \d+ \(odchylka 3D křivek od ploch [\d,]+e-5 → [\d,]+e-8 mm\), z toho \d+ hran s novou 3D křivkou průsečnice/m);
    expect(r.full ?? "").not.toMatch(/out\.reload-invalid/);
    expect(r.protocol).toMatch(/check=ok/);
    const d = ws.present();
    const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
    expect(file).toMatchObject({ validExact: true });
    expect(file.refinedCurves3d).toBeGreaterThan(0);
    // průsečnice posune okraje ploch nejvýš o mezeru ~6e-5 mm: objem +2,0e-3 mm³ (2,8e-7 relativně) – pod šumem výpočtu objemu
    // jádra na plochách závitu (výchozí vs. adaptivní integrace téhož modelu: 4e-7), viz w24r4/x2-pcurves.test.ts
    expect(Math.abs(file.volume - model.volume) / model.volume).toBeLessThan(1e-6);
  });
});
