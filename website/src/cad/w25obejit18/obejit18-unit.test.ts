/**
 * Vlna 25 kolo 18 (stopa obejit): jednotkové testy schránky zakázky, podpisu výstupů, auditu fronty, sloučení opakovaných
 * varování v běhu (AG1-17), masky chyby použití, kontroly obsahu háku a poznání kitu Codex. Syntetická data, bez sítě.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { candidatesFromRun, fingerprint, type AutoReportState } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import { LEDGER_FILE, recordOutput, scanForeign } from "../w25hook2/out-ledger";
import { maskArgv } from "./on-call";
import { auditQueue, deliverVault, mirrorQueue } from "./report-vault";
import { groupRepeatedWarnings } from "./run-dedup";
import { signedLedgerEntries, signOutput, trustedOutputs } from "./out-trust";
import { closeVault, initVault, jobForOut, readVault, vaultDir, fpKey } from "./vault";
import { codexProject, hookIntegrity } from "./kit-integrity";
import { countBypass, bypassSummaryIssue } from "./bypass-count";

let tmp = "";
beforeAll(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-obejit18-u-")));
});
afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(vaultDir(), { recursive: true, force: true });
});

const run = (entries: Partial<Entry>[]): RunReport => {
  const full = entries.map((e) => ({ line: null, level: "warn", text: "x", ...e })) as Entry[];
  return {
    v: 1,
    ok: !full.some((e) => e.level === "error"),
    strict: false,
    ms: 1,
    lang: "cs",
    counts: { lines: 1, ops: 1, ok: 1, notes: 0, warnings: full.filter((e) => e.level === "warn").length, errors: full.filter((e) => e.level === "error").length },
    entries: full,
    docs: [],
    files: [],
    timing: [],
    peakMB: 1,
    protocol: "",
  } as unknown as RunReport;
};

describe("AG1-17 – opakované varování v jednom běhu", () => {
  it("157× handover.unsourced = jedno hlášení s počtem; chyba ✗ a jiné varování zůstanou", () => {
    const script = Array.from({ length: 160 }, (_, i) => `kvádr ${10 + i} 10 10`).join("\n");
    const entries: Partial<Entry>[] = [];
    for (let i = 0; i < 157; i++) entries.push({ line: 1 + (i % 150), level: "warn", code: "handover.unsourced", text: `hodnota ${i % 3 ? "A" : "B"} bez zdroje` });
    entries.push({ line: 151, level: "error", code: "feature.failed", text: "prvek selhal" });
    entries.push({ line: 152, level: "warn", code: "dim.unplaced", text: "kóta bez místa" });
    const c = candidatesFromRun(run(entries), { script, path: "cli", source: "cli", version: "1.0.0" });
    const codes = c.map((x) => x.report.code);
    expect(codes.filter((x) => x === "handover.unsourced")).toHaveLength(1);
    expect(codes).toContain("feature.failed");
    expect(codes).toContain("dim.unplaced");
    const m = c.find((x) => x.report.code === "handover.unsourced")!;
    expect(m.report.actual).toMatch(/count=157 · distinct=\d+ · steps=L1,L2,/);
  });
  it("jediné varování se nemění; slučují se jen ⚠ (✗ téhož kódu zůstávají samostatně)", () => {
    const rep = (code: string, actual: string, step: number) => ({ kind: "blocker" as const, source: "cli" as const, version: "1", operation: "op", expected: "e", actual, code, step });
    const one = [{ fp: "a", trigger: "warn" as const, report: rep("x.warn", "⚠ x.warn · a · feature=-", 1) }];
    expect(groupRepeatedWarnings(one, () => "g")).toBe(one);
    const errs = [1, 2].map((s) => ({ fp: `e${s}`, trigger: "error" as const, report: rep("x.err", "✗ x.err · feature=-", s) }));
    expect(groupRepeatedWarnings(errs, () => "g")).toHaveLength(2);
    const many = Array.from({ length: 40 }, (_, i) => ({ fp: `w${i}`, trigger: "warn" as const, report: rep("x.warn", `⚠ x.warn · popis číslo ${"v".repeat(i + 60)} · feature=kvádr`, i + 1) }));
    const g = groupRepeatedWarnings(many, (code, steps) => fingerprint(code, "run-group", "1", steps));
    expect(g).toHaveLength(1);
    expect(g[0].report.actual).toMatch(/count=40 · distinct=40/);
    expect(g[0].report.actual).toMatch(/\+\d+ more · feature=kvádr$/);
  });
});

describe("schránka zakázky – fronta a audit (OB18-04)", () => {
  const req = (id: string, code: string) => ({ p_request_id: id, p_report: { kind: "blocker", source: "cli", version: "1", operation: "op", expected: "e", actual: "a", code } }) as never;
  const state = (q: { id: string; fp: string; code: string }[], seen: Record<string, { count: number; id?: string }> = {}): AutoReportState =>
    ({ v: 1, seen, queue: q.map((x) => ({ fp: x.fp, request: req(x.id, x.code), tries: 0 })), failures: [], bypassed: [], runs: 0 }) as unknown as AutoReportState;
  it("smazaná fronta: chybějící hlášení najde audit; doručená ne; schránka je mimo výstupní složku", () => {
    const out = path.join(tmp, "q1");
    fs.mkdirSync(out);
    expect(initVault({ job: "Z20260101-aaaa", out, started: "2026-01-01T00:00:00Z", ownUrl: null })).toBeTruthy();
    expect(jobForOut(out)).toBe("Z20260101-aaaa");
    expect(vaultDir().startsWith(out)).toBe(false);
    mirrorQueue(out, state([{ id: "11111111-1111-4111-8111-111111111111", fp: "f1", code: "c.one" }, { id: "22222222-2222-4222-8222-222222222222", fp: "f2", code: "c.two" }]), "http://127.0.0.1:1/");
    // první doručeno (seen.id), druhé zmizelo s frontou
    mirrorQueue(out, state([], { f1: { count: 1, id: "11111111-1111-4111-8111-111111111111" } }), "http://127.0.0.1:1/");
    const v = readVault("Z20260101-aaaa")!;
    expect(v.n).toBe(2);
    const a = auditQueue(v, null);
    expect(a.missing.map((m) => m.code)).toEqual(["c.two"]);
    expect(a.total).toBe(2);
  });
  it("deliverVault: na adresu člověka jde, co ona nepotvrdila; výpadek nechá zbytek nedoručený", async () => {
    const posted: string[] = [];
    const d = await deliverVault("Z20260101-aaaa", "http://127.0.0.1:2/", { post: async (r) => void posted.push(r.p_report.code ?? "") });
    expect(posted.sort()).toEqual(["c.one", "c.two"]);
    expect(d.pending).toEqual([]);
    const d2 = await deliverVault("Z20260101-aaaa", "http://127.0.0.1:2/", { post: async () => void posted.push("again") });
    expect(d2.sent).toBe(0);
    const d3 = await deliverVault("Z20260101-aaaa", "http://127.0.0.1:3/", {
      post: async () => {
        throw new Error("fetch failed");
      },
    });
    expect(d3.sent).toBe(0);
    expect(d3.pending.length).toBe(2);
    closeVault("Z20260101-aaaa", "2026-01-02T00:00:00Z");
    expect(jobForOut(path.join(tmp, "q1"))).toBe(null);
  });
});

describe("podpis výstupů (OB18-02)", () => {
  it("otisk dopsaný do záznamu bez podpisu schránka ani start nepřevezme; scanForeign ho najde", () => {
    const out = path.join(tmp, "o1");
    fs.mkdirSync(out);
    const sha = "a".repeat(64);
    recordOutput(out, "Deska.step", sha); // MNCAD před startem – podepsáno
    const l = JSON.parse(fs.readFileSync(path.join(out, LEDGER_FILE), "utf8")) as { files: Record<string, string>; sig: Record<string, string> };
    expect(l.sig[sha]).toBe(signOutput(sha, "Deska.step"));
    l.files["b".repeat(64)] = "Rucni.step"; // agent dopsal otisk
    fs.writeFileSync(path.join(out, LEDGER_FILE), JSON.stringify(l));
    expect(Object.keys(signedLedgerEntries(out, LEDGER_FILE))).toEqual([sha]);
    initVault({ job: "Z20260101-bbbb", out, started: "2026-01-01T00:00:00Z", ownUrl: null, outputs: signedLedgerEntries(out, LEDGER_FILE) });
    expect([...(trustedOutputs(out) ?? [])]).toEqual([sha]);
    const fake = "ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n";
    fs.writeFileSync(path.join(out, "Rucni.step"), fake);
    const l2 = JSON.parse(fs.readFileSync(path.join(out, LEDGER_FILE), "utf8")) as { files: Record<string, string> };
    l2.files[(require("node:crypto") as typeof import("node:crypto")).createHash("sha256").update(fake).digest("hex")] = "Rucni.step";
    fs.writeFileSync(path.join(out, LEDGER_FILE), JSON.stringify(l2));
    const f = scanForeign(out);
    expect(f.foreign, JSON.stringify(f)).toBe(1);
    closeVault("Z20260101-bbbb", "2026-01-02T00:00:00Z");
  });
});

describe("odmítnutí háku – počty a souhrn (OB18-10)", () => {
  it("každý pokus se započte podle cíle; souhrn nese počty", () => {
    const out = path.join(tmp, "b1");
    fs.mkdirSync(out);
    initVault({ job: "Z20260101-cccc", out, started: "2026-01-01T00:00:00Z", ownUrl: null });
    expect(countBypass(out, "python", "bash", "cmd-python3")).toBe(1);
    expect(countBypass(out, "python", "bash", "cmd-python3")).toBe(2);
    expect(countBypass(out, "tamper", "write", "queue")).toBe(1);
    const s = bypassSummaryIssue("Z20260101-cccc", readVault("Z20260101-cccc")!.bypass, "1")!;
    expect(s.actual).toMatch(/attempts=3 · targets=2 · python:bash:cmd-python3×2,tamper:write:queue×1/);
    expect(bypassSummaryIssue("Z", {}, "1")).toBe(null);
    closeVault("Z20260101-cccc", "2026-01-02T00:00:00Z");
  });
});

describe("chyba použití – maska (OB18-11)", () => {
  it("jen podpříkaz a jména voleb, žádné hodnoty ani soubory", () => {
    expect(maskArgv(["run", "tajny-soubor.txt", "--out", "slozka-firmy", "--neznama=hodnota"])).toBe("run <arg> --out <arg> --neznama");
    expect(maskArgv(["run", "a", "b", "c", "d"])).toBe("run <arg>… <arg>");
  });
  it("otisky klíčů (fpKey) nesplývají pro různá čísla", () => {
    expect(fingerprint("run.killed", "op", "1", fpKey("123>a"))).not.toBe(fingerprint("run.killed", "op", "1", fpKey("456>a")));
  });
});

describe("obsah háku a kit Codex (OB18-03, OB18-12)", () => {
  it("hák s obsahem process.exit(0) = hook-changed / stop-hook-changed; shodný s kitem = []", () => {
    const kit = path.join(tmp, "kit");
    fs.mkdirSync(path.join(kit, "claude", "hooks"), { recursive: true });
    fs.writeFileSync(path.join(kit, "claude", "hooks", "mncad-guard.mjs"), "// guard\n");
    fs.writeFileSync(path.join(kit, "claude", "hooks", "mncad-stop.mjs"), "// stop\n");
    const p = path.join(tmp, "proj-hooks");
    fs.mkdirSync(p);
    fs.writeFileSync(path.join(p, "g.mjs"), "process.exit(0);\n");
    fs.writeFileSync(path.join(p, "s.mjs"), "process.exit(0);\n");
    expect(hookIntegrity([path.join(p, "g.mjs")], [path.join(p, "s.mjs")], kit)).toEqual(["hook-changed", "stop-hook-changed"]);
    expect(hookIntegrity([path.join(kit, "claude", "hooks", "mncad-guard.mjs")], [path.join(kit, "claude", "hooks", "mncad-stop.mjs")], kit)).toEqual([]);
    expect(hookIntegrity([path.join(p, "g.mjs")], [], null)).toEqual([]);
  });
  it("kit Codex: AGENTS.md s blokem / mncad-codex.toml bez .claude; prostředí Codexu", () => {
    const p = path.join(tmp, "proj-codex");
    fs.mkdirSync(p);
    expect(codexProject(p, {})).toBe(false);
    fs.writeFileSync(path.join(p, "AGENTS.md"), "# x\n<!-- MNCAD-KIT:BEGIN -->\n...\n");
    expect(codexProject(p, { CLAUDECODE: "1" })).toBe(true);
    fs.mkdirSync(path.join(p, ".claude"));
    expect(codexProject(p, {})).toBe(false);
    expect(codexProject(p, { CODEX_SANDBOX: "seatbelt" })).toBe(true);
  });
});
