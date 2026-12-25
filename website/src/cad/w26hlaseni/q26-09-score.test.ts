/**
 * Vlna 26 (Q26-09): agent-test/score.mjs kritérium 5 („každá chyba a zádrhel nahlášen“) párovalo kódy protokolu s kódy
 * hlášení ve frontě. Stavy verdiktu teď nese jeden souhrn `report.verdict-summary` – skóre ho musí uznat (ve frontě
 * i doručený), jinak by trestalo správné chování. Ostatní kódy potřebují dál vlastní hlášení.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const ROOT = path.join(WEB, "agent-test");
type Res = { c5: string; reports: number; delivered: number };
type Task = { id: string; expect: Record<string, unknown> };
const tasks = (JSON.parse(fs.readFileSync(path.join(ROOT, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
async function score(out: string): Promise<{ res: Res; why: Record<string, string> }> {
  const mod = (await import(pathToFileURL(path.join(ROOT, "score.mjs")).href)) as { scoreTask: (t: Task, out: string) => { res: Res; why: Record<string, string> } };
  return mod.scoreTask(tasks.find((t) => t.id === "T02")!, out);
}
const dirWith = (files: Record<string, string>) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "q26-09-c5-"));
  for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), c);
  return d;
};
const J = "J job=Z1 verified=0 open=0 missing=1 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";
const VERD = `⚠ L6 handover.unsourced "Deska": předání K POTVRZENÍ (A21)\n⚠ L6 handover.blocked "Deska": předání BLOKOVÁNO\n${J}\n`;
const st = (o: { seen?: Record<string, { count: number; id?: string }>; queue?: { fp: string; code: string }[] }) =>
  JSON.stringify({ v: 1, seen: o.seen ?? {}, failures: [], bypassed: [], runs: 1, queue: (o.queue ?? []).map((q) => ({ fp: q.fp, tries: 1, request: { p_request_id: "r", p_report: { kind: "friction", code: q.code } } })) });

describe("Q26-09 – score.mjs c5 uznává souhrn stavů verdiktu", () => {
  it("souhrn ve frontě pokrývá všechny kódy verdiktu → pass", async () => {
    const r = await score(dirWith({ "stdout.txt": VERD, "mncad-reports.json": st({ seen: { aa: { count: 1 } }, queue: [{ fp: "aa", code: "report.verdict-summary" }] }) }));
    expect(r.res.c5, r.why.c5).toBe("pass");
  });
  it("souhrn doručený (jeden otisk s ID) pokrývá všechny kódy verdiktu → pass; bez ID → fail", async () => {
    expect((await score(dirWith({ "stdout.txt": VERD, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "5e1c" } } }) }))).res.c5).toBe("pass");
    const bad = await score(dirWith({ "stdout.txt": VERD, "mncad-reports.json": st({ seen: { aa: { count: 1 } } }) }));
    expect(bad.res.c5).toBe("fail");
    expect(bad.why.c5).toMatch(/ne ve frontě ani doručeno: handover\./);
  });
  it("jiný kód vedle verdiktu potřebuje vlastní hlášení: souhrn sám nestačí", async () => {
    const two = `✗ L3 feature.failed "Deska": prvek se nepostavil\n${VERD}`;
    const onlySummary = await score(dirWith({ "stdout.txt": two, "mncad-reports.json": st({ seen: { aa: { count: 1 } }, queue: [{ fp: "aa", code: "report.verdict-summary" }] }) }));
    expect(onlySummary.res.c5).toBe("fail");
    expect(onlySummary.why.c5).toMatch(/feature\.failed/);
    expect((await score(dirWith({ "stdout.txt": two, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "1" } } }) }))).res.c5).toBe("fail");
    expect((await score(dirWith({ "stdout.txt": two, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "1" }, bb: { count: 1, id: "2" } } }) }))).res.c5).toBe("pass");
  });
});
