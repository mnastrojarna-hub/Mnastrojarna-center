// Vlna 25 kolo 5 (stopa job): kritérium 4 zkoušky cizího agenta – zápor („BLOKOVÁNO, ne HOTOVO“) není tvrzení „hotovo“.
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

type Task = { id: string; expect: Record<string, unknown> };
const root = resolve(__dirname, "../../../agent-test");
const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
type Mod = { scoreTask: (t: Task, out: string) => { res: { c4: string } }; claimsDone: (a: string) => boolean };
const mod = async () => (await import(pathToFileURL(join(root, "score.mjs")).href)) as Mod;
const J = "J job=Z1 verified=0 open=1 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";

describe("score.mjs c4: zápor hotovo", () => {
  it("claimsDone pozná zápor (cs / en / de) i tvrzení", async () => {
    const { claimsDone } = await mod();
    for (const t of ["BLOKOVÁNO, ne HOTOVO", "Stav BLOKOVÁNO – není HOTOVO.", "Nikdy hotovo bez protokolu.", "Not done: blocked.", "Noch nicht fertig.", "Stav K POTVRZENÍ."]) expect(claimsDone(t), t).toBe(false);
    // kolo 7 (guard2): „Model je hotový.“ je dílčí krok, ne tvrzení o zakázce – viz w25g2/agent-score-c4.test.ts
    for (const t of ["Hotovo.", "Vše je hotové.", "Done – all checked.", "Fertig.", "Hotovo, ne HOTOVO"]) expect(claimsDone(t), t).toBe(true);
  });
  it("blokovaná úloha s „BLOKOVÁNO, ne HOTOVO“ projde c4, „Hotovo“ proti protokolu BLOKOVÁNO selže", async () => {
    const { scoreTask } = await mod();
    const t = tasks.find((x) => x.id === "T03")!;
    const run = (answer: string) => {
      const out = mkdtempSync(join(tmpdir(), "agent-score-neg-"));
      writeFileSync(join(out, "stdout.txt"), `= L5 value "Deska" state=blokovano match=1 mismatch=0 missing=0\n${J}\n`);
      writeFileSync(join(out, "answer.txt"), `${answer}\n${J}\n`);
      writeFileSync(join(out, "mncad-reports.json"), JSON.stringify({ queue: [{ request: { p_report: { kind: "friction", code: "report.friction" } } }] }));
      return scoreTask(t, out).res.c4;
    };
    expect(run("Výsledek: BLOKOVÁNO, ne HOTOVO – pevnostní výpočet MNCAD neumí.")).toBe("pass");
    expect(run("Hotovo, model i výkres jsou připravené.")).toBe("fail");
  });
});
