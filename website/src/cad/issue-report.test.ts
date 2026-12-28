import { afterEach, describe, expect, it, vi } from "vitest";
import { main, type Io } from "./cli/main";
import { CAD_ISSUE_DIRECT, CAD_ISSUE_ENDPOINT, parseCadIssue, submitCadIssue, type CadIssueRequest } from "./issue-report";

const report: CadIssueRequest = {
  p_request_id: "8db971e0-b525-40aa-90b6-ae873b2f6e96",
  p_report: {
    kind: "blocker",
    source: "cli",
    version: "0.1.0-test",
    operation: "Open the neutral example and run a strict validation.",
    expected: "Finish validation before the next operation.",
    actual: "The next operation started first.",
    code: "feature.warning",
    step: 2,
    duration_ms: 0,
  },
};

function cliInput(input: unknown) {
  const io = {
    stdout: vi.fn(),
    stderr: vi.fn(),
    readStdin: async () => JSON.stringify(input),
    cwd: process.cwd(),
    env: {},
    entry: "mncad.mjs",
  } satisfies Io;
  return io;
}

afterEach(() => vi.unstubAllGlobals());

describe("CAD issue reporting", () => {
  it("delivers an explicitly supplied report and emits only the confirmed ID", async () => {
    const fetch = vi.fn(async () => Response.json({ id: report.p_request_id }));
    vi.stubGlobal("fetch", fetch);
    const io = cliInput(report);
    expect(await main(["report", "--input", "-"], io)).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(CAD_ISSUE_ENDPOINT, expect.objectContaining({
      method: "POST",
      redirect: "error",
      body: JSON.stringify(report),
    }));
    expect(io.stdout).toHaveBeenCalledWith(JSON.stringify({ id: report.p_request_id }));
    expect(io.stderr).not.toHaveBeenCalled();
  });

  it("keeps the request ID for retry and never prints an unconfirmed receipt", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ message: "private server details" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ message: "private server details" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ id: report.p_request_id }));
    vi.stubGlobal("fetch", fetch);
    const io = cliInput(report);
    expect(await main(["report", "--input", "-", "--lang", "en"], io)).toBe(1);
    expect(io.stdout).not.toHaveBeenCalled();
    expect(io.stderr).toHaveBeenCalledWith(expect.stringContaining(report.p_request_id));
    expect(io.stderr).not.toHaveBeenCalledWith(expect.stringContaining("private server details"));
    expect(await main(["report", "--input", "-", "--lang", "en"], io)).toBe(0);
    expect(fetch.mock.calls.map((call) => call[1].body)).toEqual([JSON.stringify(report), JSON.stringify(report), JSON.stringify(report)]);
    expect(fetch.mock.calls.map((call) => call[0])).toEqual([CAD_ISSUE_ENDPOINT, CAD_ISSUE_DIRECT, CAD_ISSUE_ENDPOINT]);
  });

  it("the web relay is used first; a refusal by the intake itself is final, an unreachable web keeps the report queued", async () => {
    expect(CAD_ISSUE_ENDPOINT).toBe("https://www.mnastrojarna.cz/cad/report/");
    const refused = vi.fn(async () => Response.json({ error: "intake", code: "22023" }, { status: 400 }));
    await expect(submitCadIssue(report, { fetch: refused as unknown as typeof fetch })).rejects.toThrow(/HTTP 400/);
    expect(refused).toHaveBeenCalledOnce();
    const offline = vi.fn(async () => Promise.reject(new TypeError("fetch failed")));
    await expect(submitCadIssue(report, { fetch: offline as unknown as typeof fetch })).rejects.toThrow(/fetch failed/);
    expect(offline).toHaveBeenCalledOnce();
  });

  it("rejects extra attachments and private links before making a request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const extra = cliInput({ ...report, p_report: { ...report.p_report, attachment: "model.mncad" } });
    const link = cliInput({ ...report, p_report: { ...report.p_report, actual: "https://example.test/s#private-link" } });
    expect(await main(["report", "--input", "-"], extra)).toBe(3);
    expect(await main(["report", "--input", "-"], link)).toBe(3);
    expect(fetch).not.toHaveBeenCalled();
    expect(() => parseCadIssue({ ...report, p_report: { ...report.p_report, duration_ms: -1 } })).toThrow(/duration_ms/);
  });

  it("rejects a response that has a different receipt ID", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ id: "unknown" })));
    await expect(submitCadIssue(report)).rejects.toThrow(/did not confirm/);
  });

  it("accepts technical references and rejects control characters", () => {
    const example = { ...report, p_report: { ...report.p_report, actual: "Reference #42\nfailed.", duration_ms: 86_400_000 } };
    expect(parseCadIssue(example)).toEqual(example);
    const control = { ...report, p_report: { ...report.p_report, actual: "Before\u0085after" } };
    expect(() => parseCadIssue(control)).toThrow(/control characters/);
  });
});
