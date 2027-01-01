/**
 * Vlna 25, kolo 3 (stopa hook), zbytek HL-1: chyby ostatních akcí GUI (export, import, hlášky výkresu ✗) se hlásí samy
 * (path=gui), jednou na otisk, bez názvů a textu chyby. Zpravodaj je týž jako u konzole (AutoReporter) – tady s podvrženým
 * přenosem v paměti, nic neodchází.
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { CadIssueRequest } from "../issue-report";
import { GUI_ACTION_CODE, guiActionLine, guiActionRun, guiFormat, isErrorMessage } from "./gui-action-report";

function reporter() {
  const sent: CadIssueRequest[] = [];
  let n = 0;
  const r = new AutoReporter({ source: "browser", version: "9.9.9-test", store: memoryStore(), transport: async (req) => (sent.push(req), { id: `id-${++n}` }), uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
  return { r, sent };
}

describe("hlášení chyb akcí GUI", () => {
  it("řádek akce jen z pevného slovníku: formát z přípony, cizí slovo pryč", () => {
    expect(guiActionLine({ action: "export", format: "step", phase: "overeni" })).toBe("export step overeni");
    expect(guiActionLine({ action: "import", format: "Tajny dil zakaznika-4711.STEP", phase: "nacteni" })).toBe("import step nacteni");
    expect(guiActionLine({ action: "import", format: "zakaznik.weird" })).toBe("import ?");
    expect(guiActionLine({ action: "drawing", phase: "export", format: "pdf" })).toBe("výkres export pdf");
    expect(guiActionLine({ action: "drawing", phase: "Omega Tajny" })).toBe("výkres zprava");
    expect(guiFormat("/home/x/a.DXF")).toBe("dxf");
    expect(isErrorMessage("✗ soubor neodpovídá listu: a1")).toBe(true);
    expect(isErrorMessage("PDF uloženo · ✓ zpětné čtení")).toBe(false);
  });

  it("export / import / výkres → hlášení path=gui s kódem akce, bez názvů; stejný otisk jednou, jiný formát znovu", async () => {
    const { r, sent } = reporter();
    const go = async (a: Parameters<typeof guiActionRun>[0]) => {
      const g = guiActionRun(a, "cs");
      return r.observe(g.report, { script: g.script, path: "gui" });
    };
    await go({ action: "export", format: "step", phase: "overeni" });
    await go({ action: "import", format: "Tajny-Zakaznik-Omega.step", phase: "nacteni" });
    await go({ action: "drawing", phase: "zprava" });
    expect(sent.map((s) => s.p_report.code)).toEqual([GUI_ACTION_CODE.export, GUI_ACTION_CODE.import, GUI_ACTION_CODE.drawing]);
    for (const s of sent) {
      expect(s.p_report.operation).toMatch(/· path=gui$/);
      expect(s.p_report.kind).toBe("bug");
      expect(s.p_report.source).toBe("browser");
    }
    // kolo 17c (rozhodnutí majitele): řádek příkazu jde celý, fáze zůstane
    expect(sent[0].p_report.operation).toBe("export step overeni · path=gui");
    expect(sent[1].p_report.operation).toBe("import step nacteni · path=gui");
    expect(sent[2].p_report.operation).toBe("výkres zprava · path=gui");
    const body = JSON.stringify(sent);
    for (const leak of ["Tajny", "Zakaznik", "Omega", "/home/"]) expect(body).not.toContain(leak);
    // stejná chyba téže akce: jen započteno
    const again = await go({ action: "import", format: "Jiny-Nazev.step", phase: "nacteni" });
    expect(again.repeated).toBe(1);
    expect(sent).toHaveLength(3);
    // ověření souboru: kód a čísla kontroly ano, věta s názvem dílu ne
    const c = { code: "out.reload-invalid", volumeDiffPct: 0.01234, bboxDiff: 0, solidsOk: true, validCheck: "exact", line: "✗ kontrola Tajny dil" };
    await go({ action: "export", format: "brep", phase: "overeni", check: c });
    const last = sent.pop()!;
    expect(last.p_report.operation).toContain("check=out.reload-invalid valid=exact solids=same dVolPct=0.0123 dBox=0");
    expect(JSON.stringify(last)).not.toContain("Tajny");
    // jiný formát = jiný otisk
    await go({ action: "import", format: "x.dxf", phase: "nacteni" });
    expect(sent).toHaveLength(4);
    expect(sent[3].p_report.operation).toMatch(/^import dxf/);
  });

  it("dvě hlášení krátce po sobě: každá položka fronty odejde jednou (souběžné flush se řadí)", async () => {
    const sent: CadIssueRequest[] = [];
    let n = 0;
    const r = new AutoReporter({ source: "browser", version: "9.9.9-test", store: memoryStore(), transport: async (req) => { sent.push(req); await new Promise((res) => setTimeout(res, 20)); return { id: `id-${++n}` }; }, uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
    const g1 = guiActionRun({ action: "import", format: "a.step", phase: "vysledek" }, "cs");
    const g2 = guiActionRun({ action: "drawing", phase: "zprava" }, "cs");
    await Promise.all([r.observe(g1.report, { script: g1.script, path: "gui" }), r.observe(g2.report, { script: g2.script, path: "gui" }), r.flush()]);
    const ids = sent.map((s) => s.p_request_id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(r.pending).toBe(0);
  });
});
