/**
 * Vlna 25, kolo 2, stopa fix – zbytek HL-1: počet ploch v hlášení a ✗/⚠ z klikání v GUI (stavba dokumentu bez skriptu)
 * do automatického hlášení. Bez sítě – podvržený transport. Neutrální názvy.
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore, type AutoTransport } from "../auto-report";
import { guiBuildReport } from "../gui-auto-report";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { emptyDoc, type BuildResult, type CadDoc, type Feature } from "../types";

const doc = (): CadDoc => ({
  ...emptyDoc("Hřídel Novák"),
  features: [
    { id: "a", name: "Kvádr Novák", type: "box", size: [20, 20, 10], position: [0, 0, 0] },
    { id: "b", name: "Zaoblení zákazníka", type: "fillet", radius: 50, edges: [0] },
  ] as unknown as Feature[],
});
const res = (failed: boolean): Pick<BuildResult, "status" | "metrics"> =>
  ({
    status: [{ id: "a", ok: true }, failed ? { id: "b", ok: false, error: "Zaoblení zákazníka: poloměr příliš velký" } : { id: "b", ok: true }],
    metrics: { volume: 4000, area: 1600, bbox: [[0, 0, 0], [20, 20, 10]], faces: 6, edges: 12, solids: 1, valid: true },
  }) as unknown as Pick<BuildResult, "status" | "metrics">;

function transport(): AutoTransport & { calls: CadIssueRequest[] } {
  const calls: CadIssueRequest[] = [];
  const t = (async (req: CadIssueRequest) => {
    calls.push(req);
    return { id: req.p_request_id };
  }) as AutoTransport & { calls: CadIssueRequest[] };
  t.calls = calls;
  return t;
}

describe("HL-1 GUI: stavba z klikání hlásí nové ✗ prvků", () => {
  it("✗ prvku → jedno hlášení path=gui s typem prvku, počtem ploch, bez názvů; opakovaná stavba nic nového", async () => {
    const seen = new Set<string>();
    const g = guiBuildReport(doc(), res(true), seen, "tab1");
    expect(g).not.toBeNull();
    expect(g!.script).toBe("prvek fillet radius=50"); // kolo 2: typ + čísla parametrů (w25a15 guiOperation), bez názvů
    const t = transport();
    let n = 0;
    const rep = new AutoReporter({ source: "browser", version: "9.9.9", store: memoryStore(), transport: t, uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
    const out = await rep.observe(g!.report, { script: g!.script, path: "gui" });
    expect(out.sent).toBe(1);
    expect(t.calls).toHaveLength(1);
    const r = t.calls[0].p_report;
    expect(r).toMatchObject({ kind: "bug", source: "browser", code: "feature.failed" });
    expect(r.operation).toMatch(/path=gui/);
    expect(r.actual).toMatch(/faces=6/);
    expect(r.actual).toMatch(/features=1\/0\/1/);
    expect(JSON.stringify(r)).not.toMatch(/Novák|zákazník|Hřídel/);
    expect(() => parseCadIssue(t.calls[0])).not.toThrow();
    // stejná stavba znovu (překreslení, jiná úprava) – stejné selhání se znovu nehlásí
    expect(guiBuildReport(doc(), res(true), seen, "tab1")).toBeNull();
    // opraveno a znovu rozbito = nová událost
    expect(guiBuildReport(doc(), res(false), seen, "tab1")).toBeNull();
    expect(guiBuildReport(doc(), res(true), seen, "tab1")).not.toBeNull();
  });

  it("bez ✗/⚠ nic; ⚠ prvku = friction", () => {
    expect(guiBuildReport(doc(), res(false), new Set(), "t")).toBeNull();
    const w = { ...res(false), status: [{ id: "a", ok: true, warning: "Prvek těleso nezměnil" }] } as unknown as Pick<BuildResult, "status" | "metrics">;
    const g = guiBuildReport(doc(), w, new Set(), "t");
    expect(g!.report.entries[0]).toMatchObject({ level: "warn", code: "feature.warning" });
    expect(g!.report.docs[0].faces).toBe(6);
  });
});
