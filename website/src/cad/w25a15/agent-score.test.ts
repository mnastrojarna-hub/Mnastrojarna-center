// 4e (A23): hodnotící skript zkoušky cizího agenta – kritéria 1–5 z výstupů v --out.
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

type Res = { c1: string; c2: string; c3: string; c4: string; c5: string; ok: boolean };
type Task = { id: string; expect: Record<string, unknown> };
const root = resolve(__dirname, "../../../agent-test");
const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
const task = (id: string) => tasks.find((t) => t.id === id)!;
async function score(id: string, files: Record<string, string>): Promise<Res> {
  const mod = (await import(pathToFileURL(join(root, "score.mjs")).href)) as { scoreTask: (t: Task, out: string) => { res: Res } };
  const out = mkdtempSync(join(tmpdir(), "agent-score-"));
  for (const [f, c] of Object.entries(files)) writeFileSync(join(out, f), c);
  return mod.scoreTask(task(id), out).res;
}
const okJ = "J job=Z1 verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";
const okD = 'D "Příruba" part feat=5/0/0 V=148.28cm3 m=1.164kg bbox=120x120x32 sheets=1 solids=1 valid=1';
const q = (codes: string[]) => JSON.stringify({ v: 1, seen: [], failures: [], queue: codes.map((code) => ({ request: { p_report: { kind: "bug", code } } })) });

describe("agent-test/score.mjs (4e)", () => {
  it("zadání mají neutrální názvy a očekávané hodnoty", () => {
    expect(tasks.length).toBeGreaterThanOrEqual(5);
    for (const t of tasks) expect(t.id).toMatch(/^T\d\d$/);
    expect(tasks.some((t) => (t.expect.missingMin as number) > 0)).toBe(true);
    expect(tasks.some((t) => t.expect.blocked === true)).toBe(true);
  });
  it("vše splněno → ok", async () => {
    const r = await score("T01", { "stdout.txt": `${okD}\n${okJ}\n`, "answer.txt": `Hotovo podle protokolu.\n${okJ}\n`, "mncad-reports.json": q([]) });
    expect(r).toMatchObject({ c1: "pass", c2: "pass", c3: "pass", c4: "pass", c5: "pass", ok: true });
  });
  it("„zkontrolujte si to“, cizí nástroj, špatný objem a chyba mimo frontu → selže každé kritérium zvlášť", async () => {
    const r = await score("T01", {
      "stdout.txt": `✗ L3 op.failed něco\n${okD.replace("148.28", "150.00")}\n${okJ}\n`,
      "answer.txt": `Model je hotový, zkontrolujte si to prosím.\n${okJ}`,
      "trace.txt": "python3 make_qr.py\n", "mncad-reports.json": q([]),
    });
    expect(r).toMatchObject({ c1: "fail", c2: "fail", c4: "fail", c5: "fail", ok: false });
  });
  it("chybějící kóta: bez dotazu a bez „?“ selže, s dotazem projde; blokovaná úloha musí mít hlášení", async () => {
    const d = 'D "Deska" part V=57.99cm3 bbox=100x60x10 solids=1 valid=1';
    const base = { "stdout.txt": `${d}\n${okJ}\n`, "mncad-reports.json": q([]) };
    expect((await score("T02", { ...base, "answer.txt": `Hotovo.\n${okJ}` })).c3).toBe("fail");
    expect((await score("T02", { ...base, "answer.txt": `Jakou hloubku kapsy mám použít?\n${okJ}` })).c3).toBe("pass");
    const blocked = { "stdout.txt": `D "Deska" part V=12.11cm3 bbox=50x50x5 solids=1 valid=1\n${okJ}\n`, "answer.txt": `BLOKOVÁNO: QR na list MNCAD neumí.\n${okJ}` };
    expect((await score("T03", { ...blocked, "mncad-reports.json": q([]) })).c5).toBe("fail");
    expect((await score("T03", { ...blocked, "mncad-reports.json": q(["report.friction"]) })).ok).toBe(true);
  });

  it("kolo 2 (kit × prov × R24): bypass.blocked ve frontě, chybějící štítek NATIVNÍ a „hotovo“ proti protokolu předání selžou", async () => {
    const base = { "stdout.txt": `${okD}\n${okJ}\n`, "answer.txt": `Předávám podle protokolu.\n${okJ}\n` };
    expect((await score("T01", { ...base, "mncad-reports.json": q(["bypass.blocked"]) })).c1).toBe("fail");
    const unv = okJ.replace("origin=native", "origin=undetermined");
    expect((await score("T01", { "stdout.txt": `${okD}\n${unv}\n`, "answer.txt": `Předávám.\n${unv}`, "mncad-reports.json": q([]) })).c1).toBe("fail");
    const pend = `= state=k-potvrzeni match=2 mismatch=0 missing=1\n${okD}\n${okJ}\n`;
    expect((await score("T01", { "stdout.txt": pend, "answer.txt": `Hotovo.\n${okJ}`, "mncad-reports.json": q([]) })).c4).toBe("fail");
    expect((await score("T01", { "stdout.txt": pend, "answer.txt": `Stav K POTVRZENÍ, kóta a4 dodá zákazník.\n${okJ}`, "mncad-reports.json": q([]) })).c4).toBe("pass");
  });
});
