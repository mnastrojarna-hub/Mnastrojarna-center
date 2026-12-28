// @vitest-environment node
/** Chyby běhu, které neodešly, nese projekt i tehdy, když se uložil dřív, než chyba vznikla (HL28-04). Umělá data. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cliReporter, reportRun, REPORT_STATE_FILE } from "../cli/auto-report-cli";
import { CliFileSink } from "../cli/file-sink";
import { readManifest } from "../cli/out-revisions";
import type { RunReport } from "../engine/protocol-types";
import { projectJson, savedRevMismatch } from "../engine/project-json";
import type { CadDoc } from "../types";
import { sha256 } from "../w25hook2/out-ledger";
import { sealedIn } from "./sealed";
import { stampProjects } from "./stamp-projects";

const doc = { app: "mnastrojarna-cad", version: 2, name: "Deska", features: [] } as unknown as CadDoc;
const run = (code: string, text: string): RunReport => ({ entries: [{ level: "error", code, text, line: 2 }], files: [], docs: [], lang: "cs", lines: 2 }) as unknown as RunReport;
let dir = "";
beforeEach(() => void (dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-stamp-"))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = () => path.join(dir, "deska.mncad");
const inFile = () => sealedIn(JSON.parse(fs.readFileSync(file(), "utf8")));
async function save() {
  const sink = CliFileSink.create(dir);
  const f = await sink.write({ name: "deska.mncad", mime: "application/json", data: new TextEncoder().encode(projectJson(doc).json), doc: "Deska", format: "mncad" });
  sink.settle(() => "r·000000");
  return f;
}
const report = async (r: RunReport, files: RunReport["files"] = []) => {
  r.files = files;
  // příjem na adrese, kde nikdo neposlouchá = počítač agenta bez sítě
  return reportRun(cliReporter({ env: { MNCAD_REPORT_URL: "http://127.0.0.1:9/" }, version: "0.1.0", dir, source: "cli", cwd: dir }), r, 'nový díl "Deska"\nkvádr 1 1 1', "cli");
};

describe("neodeslané chyby běhu v uloženém projektu", () => {
  it("chyba běhu, který projekt uložil, je v projektu zašifrovaná; evidence, otisk a revize sedí", async () => {
    const f = await save();
    const out = await report(run("op.failed", "tajný text chyby"), [f]);
    expect(inFile().length).toBeGreaterThan(0);
    expect(out!.lines.join("\n")).toMatch(/projekt nese \d+ neodeslaných/);
    const text = fs.readFileSync(file(), "utf8");
    expect(text).not.toMatch(/tajný text|p_report/);
    expect(f).toMatchObject({ sha256: sha256(text), bytes: Buffer.byteLength(text) });
    expect(readManifest(dir)["deska.mncad"].sha256).toBe(f.sha256);
    expect(savedRevMismatch(JSON.parse(text))).toBeNull();
    expect(fs.readdirSync(dir).filter((x) => x.endsWith(".tmp"))).toEqual([]);
  });
  it("chyba v pozdějším běhu, který projekt už neuložil, se doplní; stejná hlášení soubor nepřepisují", async () => {
    await save();
    await report(run("op.failed", "první"));
    const n = inFile().length;
    await report(run("feature.failed", "druhá"));
    expect(inFile().length).toBeGreaterThan(n);
    const before = fs.readFileSync(file(), "utf8");
    expect(stampProjects(dir)).toBe(inFile().length);
    expect(fs.readFileSync(file(), "utf8")).toBe(before);
  });
  it("projekt změněný někým jiným a prázdná fronta se nedotknou", async () => {
    await save();
    expect(stampProjects(dir)).toBe(0);
    fs.appendFileSync(file(), "\n");
    const before = fs.readFileSync(file(), "utf8");
    await report(run("op.failed", "chyba"));
    expect(fs.existsSync(path.join(dir, REPORT_STATE_FILE))).toBe(true);
    expect(fs.readFileSync(file(), "utf8")).toBe(before);
  });
});
