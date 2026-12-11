/**
 * Vlna 25 a15 – 4a.6 č. 3: syntetická chyba z GUI (prvek přidaný myší, který se nepostaví) projde stejným automatickým
 * hlášením jako text: tvar `cad_agent_submit_report`, path=gui, bez názvu dílu, bez souboru a odkazu, jednou za relaci.
 * Odeslání jde na podvržený příjem (místní funkce) – nikdy do skutečné fronty.
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { CadIssueRequest } from "../issue-report";
import { emptyDoc, type BuildResult, type CadDoc, type Feature } from "../types";
import { featureSigs, GuiReportMemory, guiIssues, guiOperation, guiRun } from "./gui-report";

const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Tajny dil Omega"), features });
const box = { id: "b1", name: "Kvádr Omega", type: "box", w: 40, h: 30, d: 10 } as unknown as Feature;
const fillet = { id: "f1", name: "Zaoblení zákazník X", type: "fillet", radius: 50, edges: { kind: "rule", rule: "vertical" } } as unknown as Feature;
const res = (st: BuildResult["status"]): BuildResult => ({ status: st, mesh: null, metrics: null }) as unknown as BuildResult;

describe("GUI → fronta hlášení (4a.6 č. 3)", () => {
  it("operace bez názvů: jen typ a čísla", () => {
    const op = guiOperation(fillet);
    expect(op).toBe("prvek fillet radius=50");
    expect(op).not.toMatch(/Omega|zákazník/);
  });
  it("✗ prvku z GUI → hlášení bug path=gui; stejný stav podruhé se nehlásí; prvek z běhu enginu se z GUI nehlásí", async () => {
    const sent: CadIssueRequest[] = [];
    const rep = new AutoReporter({ source: "browser", version: "9.9.9", store: memoryStore(), transport: async (r) => (sent.push(r), { id: `q${sent.length}` }), uuid: () => "00000000-0000-4000-8000-000000000001" });
    const mem = new GuiReportMemory();
    const d = doc([box, fillet]);
    const r = res([{ id: "b1", ok: true }, { id: "f1", ok: false, error: "BRep_API: command not done" }]);
    const t0 = Date.now();
    const issues = guiIssues(d, r, mem.set);
    expect(issues.map((i) => [i.feature.id, i.level, i.code])).toEqual([["f1", "error", "feature.failed"]]);
    mem.noteReported(d, issues);
    const { report, script } = guiRun(issues, "cs");
    await rep.observe(report, { script, path: "gui" });
    expect(Date.now() - t0).toBeLessThan(60_000); // do minuty (podvržený příjem odpoví hned)
    expect(sent).toHaveLength(1);
    const p = sent[0].p_report;
    expect(p).toMatchObject({ kind: "bug", source: "browser", code: "feature.failed", step: 1 });
    expect(p.operation).toBe("prvek fillet radius=50 · path=gui");
    const body = JSON.stringify(sent[0]);
    expect(body).not.toMatch(/Omega|Tajny|zákazník|https?:|\.step|\.mncad/);
    // stejný stav při další stavbě → nic nového
    expect(guiIssues(d, r, mem.set)).toEqual([]);
    // změna předchozího prvku z GUI = nový otisk → znovu kandidát
    const d2 = doc([{ ...box, w: 41 } as unknown as Feature, fillet]);
    expect(guiIssues(d2, r, mem.set)).toHaveLength(1);
    // prvek z běhu enginu (konzole / API) hlásí běh sám
    const m2 = new GuiReportMemory();
    m2.noteEngineDoc(d);
    expect(guiIssues(d, r, m2.set)).toEqual([]);
  });
  it("⚠ prvku → friction s kódem varování; potlačený prvek se nehlásí", () => {
    const issues = guiIssues(doc([box, fillet]), res([{ id: "b1", ok: true, warning: "těleso nezměnil", warnCode: "feature.warning" }, { id: "f1", ok: false, suppressed: true }]), new Set());
    expect(issues.map((i) => [i.feature.id, i.level, i.code])).toEqual([["b1", "warn", "feature.warning"]]);
  });
  it("otisk prvku závisí na předchůdcích", () => {
    const a = featureSigs(doc([box, fillet])).get("f1");
    const b = featureSigs(doc([{ ...box, h: 31 } as unknown as Feature, fillet])).get("f1");
    expect(a).not.toBe(b);
  });
});
