import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { writeJobMarker } from "../cli/job-marker";
import { reportSnapshot } from "../w25f/job-report-lock";
import { jobReportLock } from "../w25jobfix/report-lock";
import { agentJobReq } from "../w25obejit18/agent-job";
import { agentState } from "../engine/agent-state";
import { emptyDoc } from "../types";
import type { CadDoc } from "../types";

let root = "";
beforeEach(() => void (root = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-home-"))));
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
const URL = "https://example.invalid/issues";

it("MG27-15: běh z jiné pracovní složky do složky zakázky není chybějící značka; smazaná značka ano", () => {
  const [a, b, out] = ["a", "b", "out"].map((d) => path.join(root, d));
  for (const d of [a, b, out]) fs.mkdirSync(d);
  const report = reportSnapshot({}, { version: "1", defaultUrl: URL });
  const marker = writeJobMarker(a, { job: "Z20260101-abcd", kind: "sestava", out, file: path.join(out, "S.mncad"), cli: "", node: "", started: "2026-01-01T00:00:00Z", report });
  const lock = (env: Record<string, string> = {}) => jobReportLock(env, { cwd: b, dir: out, version: "1", defaultUrl: URL, source: "cli" });
  const l = lock();
  expect(l.issues).toEqual([]);
  expect(l.job?.job).toBe("Z20260101-abcd");
  expect(l.notices.join()).toMatch(/^ℹ .*Z20260101-abcd/);
  expect(agentJobReq(b, out)).toEqual({ agentJob: "Z20260101-abcd" });
  expect(agentJobReq(b, path.join(root, "jina"))).toEqual({});
  // hlášení se ani odtud vypnout nedá
  expect(lock({ MNCAD_REPORT: "0" }).issues.map((i) => i.code)).toEqual(["kit.report-disabled"]);
  fs.rmSync(marker);
  expect(lock().issues.map((i) => i.code)).toEqual(["kit.marker-missing"]);
});

it("MG27-15: rozdílné id v řádku zakázky a v J je vysvětlené, stejné bez věty navíc", () => {
  const job = (id: string) => ({ v: 1 as const, id, kind: "model" as const, started: "2026-01-01T00:00:00Z", rules: "x", docs: "x", journal: [] });
  const doc = { ...emptyDoc("A"), job: job("Z20260101-aaaa") } as CadDoc;
  const p = (id: string, code?: string, d: CadDoc = doc) =>
    agentState({ counts: { errors: 0, warnings: 0 }, docs: [], files: [], entries: [{ line: 1, level: code ? "error" : "measure", text: code ? "x" : `job=${id} kind=model rules=1 docs=2`, ...(code ? { code } : {}) }] } as unknown as Parameters<typeof agentState>[0], d).header[1];
  expect(p("Z20260101-aaaa")).not.toContain("J patří zakázce");
  expect(p("Z20260101-bbbb")).toMatch(/J patří zakázce Z20260101-aaaa .*Z20260101-bbbb/);
  // model mimo zakázku po ✗ job.active: rada neposílá zpět na `zakázka začít` (kruh)
  const free = p("", "job.active", emptyDoc("B"));
  expect(free).toContain("--resume");
  expect(free).not.toContain("zakázka začít model");
});
