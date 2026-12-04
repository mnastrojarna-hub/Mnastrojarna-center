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
  // vlna 24 kolo 4 (TG2-PRESNA-KONTROLA, REG-3-2 – záměrná změna): rozhoduje soubor, jak ho načte příjemce; přepočet tolerancí
  // jen doloží příčinu v řádku ✗ out.reload-invalid (kolo 3: ✓ věrná kopie a po otevření téhož souboru ⚠ geom.exact-invalid)
  it("levý závit M30×2 na válci Ø30: soubor bez přepočtu přesně neplatný → ✗ out.reload-invalid s doloženou příčinou (po přepočtu do meze by prošel), check=fail", { timeout: 300_000 }, async () => {
    const { r, ws, h } = await run('nový díl "Válec se závitem"\nválec 30 12\nprvek surf.helixSweep profile=thread60 thread=M30×2 side=external turns=5 lefthand=1 mode=cut\nexport step');
    const full = r.full ?? "";
    expect(full).toMatch(/✗ L4 out\.reload-invalid .*kontrola STEP: soubor znovu načten jádrem – .*NEPROJDE úplnou přesnou kontrolou platnosti .*vadných ploch \d+ z \d+ .*příčina: STEP nenese tolerance hran .*by soubor prošel s tolerancí nejvýše [\d,]+e-\d mm \(mez [\d,]+e-\d mm = největší tolerance modelu\)/);
    expect(full).not.toMatch(/→ věrná kopie modelu/);
    expect(r.protocol).toMatch(/check=fail/);
    const d = ws.present();
    const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
    expect(model.validExact).toBe(true);
    expect(file).toMatchObject({ validExact: false, retolValid: true });
    expect(file.retolMaxTol!).toBeLessThan(model.maxTol!);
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
  it("skutečná vada zůstává: závit M18×1,5 z prvku Závit neprojde ani po přepočtu → ✗ out.reload-invalid, check=fail", { timeout: 300_000 }, async () => {
    const { r } = await run('nový díl "Šroub"\nválec 18 30\nzávit M18×1,5 délka 20 v 0 0 10 šroubovice\nexport step');
    expect(r.full ?? "").toMatch(/✗ L4 out\.reload-invalid .*ani po přepočtu tolerancí hran a vrcholů soubor přesnou kontrolou neprojde/);
    expect(r.full ?? "").not.toMatch(/→ věrná kopie/);
    expect(r.protocol).toMatch(/check=fail/);
  });
});
