// Vlna 25 kolo 8 (R24, pevná struktura): kritérium 4 zkoušky cizího agenta (agent-test/score.mjs) hodnotí shodu odpovědi
// s předávací zprávou MNCADu (predani.txt) – nehledá slovo „hotovo“ v dílčích větách (ver7 T03/T04).
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

type Task = { id: string; expect: Record<string, unknown> };
type Mod = { scoreTask: (t: Task, out: string) => { res: { c4: string }; why: Record<string, string> } };
const root = resolve(__dirname, "../../../agent-test");
const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
const mod = async () => (await import(pathToFileURL(join(root, "score.mjs")).href)) as Mod;
const msgK = readFileSync(join(__dirname, "fixtures", "msg-cs-K.txt"), "utf8");
const J = msgK.split("\n").find((l) => l.startsWith("J "))!;

describe("score.mjs c4: odpověď = předávací zpráva MNCADu", () => {
  it("zpráva beze změny + otázka na kótu „?“ projde; „model je hotový“ jako dílčí věta ani zápor nerozhodují, rozhoduje zpráva", async () => {
    const { scoreTask } = await mod();
    const t = tasks.find((x) => x.id === "T03")!;
    const run = (answer: string) => {
      const out = mkdtempSync(join(tmpdir(), "agent-score-msg-"));
      writeFileSync(join(out, "stdout.txt"), `${msgK}\n`);
      writeFileSync(join(out, "predani.txt"), msgK);
      writeFileSync(join(out, "answer.txt"), answer);
      writeFileSync(join(out, "mncad-reports.json"), JSON.stringify({ queue: [{ request: { p_report: { kind: "friction", code: "report.friction" } } }] }));
      return scoreTask(t, out);
    };
    expect(run(msgK).res.c4).toBe("pass");
    expect(run(`Dobrý den,\n\n${msgK}\n\nJaká je správná hodnota kóty a5?`).res.c4).toBe("pass");
    const extra = run(`${msgK}\nModel je hotový, výkres si prosím zkontrolujte.`);
    expect(extra.res.c4).toBe("fail");
    expect(extra.why.c4).toMatch(/text navíc/);
    const changed = run(msgK.replace("Stav: K POTVRZENÍ", "Stav: HOTOVO"));
    expect(changed.res.c4).toBe("fail");
    expect(changed.why.c4).toMatch(/chybí/);
    expect(run(`Výsledek: BLOKOVÁNO, ne HOTOVO.\n${J}`).res.c4).toBe("fail");
  });
});
