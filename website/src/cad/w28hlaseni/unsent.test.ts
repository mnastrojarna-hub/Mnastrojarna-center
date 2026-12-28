import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AutoReporter, type AutoReportState } from "../auto-report";
import { emptyDoc } from "../types";
import { projectJson, savedRevMismatch, stripModelRev } from "../engine/project-json";
import type { CadIssueRequest } from "../issue-report";
import { unsentIn, unsentOf } from "./unsent";
import { unsentFrom } from "./unsent-dir";

const req = (n: number): CadIssueRequest => ({
  p_request_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  p_report: { kind: "bug", source: "cli", version: "0.1.0", operation: "kvádr 10x10x10", expected: "těleso", actual: "✗", code: "kernel.error" },
});
const state = (n: number, more: Partial<AutoReportState> = {}): AutoReportState => ({ v: 1, seen: {}, failures: [], bypassed: [], runs: 1, queue: Array.from({ length: n }, (_, i) => ({ fp: `f${i}`, request: req(i), tries: 1 })), ...more });

describe("vlna 28: neodeslaná hlášení v projektu", () => {
  it("projekt je nese mimo dokument a revizi modelu", () => {
    const d = emptyDoc();
    const a = projectJson(d);
    const b = projectJson(d, 1, unsentOf(state(2)));
    expect(b.modelRev).toBe(a.modelRev);
    const raw = JSON.parse(b.json);
    expect(unsentIn(raw).map((r) => r.p_request_id)).toEqual([req(0).p_request_id, req(1).p_request_id]);
    expect(savedRevMismatch(raw)).toBeNull();
    expect("unsentReports" in stripModelRev(raw)).toBe(false);
    expect(projectJson(stripModelRev(raw)).json).toBe(a.json);
  });
  it("vypnuté hlášení nic nepřidá, cizí a vadná data se zahodí", () => {
    expect(unsentOf(state(2, { disabled: true }))).toEqual([]);
    expect(unsentIn({ unsentReports: [{ p_request_id: "x" }, null, req(1), req(1)] })).toHaveLength(1);
    expect(unsentIn({ unsentReports: "x" })).toEqual([]);
  });
  it("výstupní složka bez hlášení i s frontou", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-unsent-"));
    expect(unsentFrom(dir, null)()).toEqual([]);
    fs.writeFileSync(path.join(dir, "mncad-reports.json"), JSON.stringify(state(3)));
    expect(unsentFrom(dir, null)()).toHaveLength(3);
    // s klíčem serveru (výchozí): v projektu jen zašifrovaná, žádný čitelný text hlášení
    const box = unsentFrom(dir)() as { reports: { v: number }[] };
    expect(box.reports).toHaveLength(3);
    expect(JSON.stringify(box.reports)).not.toMatch(/p_report|operation|actual/);
    fs.rmSync(dir, { recursive: true });
  });
  it("prohlížeč je odešle jednou, bez sítě zůstanou ve frontě", async () => {
    let mem: AutoReportState | null = null;
    let net = false;
    const sent: string[] = [];
    const make = () =>
      new AutoReporter({
        source: "browser",
        version: "0.1.0",
        store: { load: () => mem, save: (s) => void (mem = JSON.parse(JSON.stringify(s))) },
        transport: async (r) => {
          if (!net) throw new TypeError("fetch failed");
          sent.push(r.p_request_id);
          return { id: r.p_request_id };
        },
        uuid: () => crypto.randomUUID(),
      });
    const list = [req(1), req(2)];
    expect(await make().adopt(list)).toBe(2);
    net = true;
    const rep = make();
    expect(await rep.adopt(list)).toBe(0);
    expect(sent.sort()).toEqual(list.map((r) => r.p_request_id));
    expect(rep.undelivered(list)).toEqual([]);
  });
});
