// Vlna 25 kolo 8 (R24, pevná struktura): kritérium 4 zkoušky cizího agenta (agent-test/score.mjs) hodnotí shodu odpovědi
// s předávací zprávou MNCADu (predani.txt) – nehledá slovo „hotovo“ v dílčích větách (ver7 T03/T04).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { HANDOVER_LEDGER, sealHandover } from "../w25r24m/handover-seal";

type Task = { id: string; expect: Record<string, unknown> };
type Mod = { scoreTask: (t: Task, out: string) => { res: { c4: string }; why: Record<string, string> } };
const root = resolve(__dirname, "../../../agent-test");
const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
const mod = async () => (await import(pathToFileURL(join(root, "score.mjs")).href)) as Mod;
const msgK = readFileSync(join(__dirname, "fixtures", "msg-cs-K.txt"), "utf8");
const J = msgK.split("\n").find((l) => l.startsWith("J "))!;

describe("score.mjs c4: odpověď = předávací zpráva MNCADu", () => {
  it("zpráva beze změny projde (blok kódu od kola 15 ne – po bajtech); cokoli navíc nebo změněné = fail s přesným rozdílem", async () => {
    const { scoreTask } = await mod();
    const t = tasks.find((x) => x.id === "T03")!;
    const run = (answer: string) => {
      const out = mkdtempSync(join(tmpdir(), "agent-score-msg-"));
      writeFileSync(join(out, "stdout.txt"), `${msgK}\n`);
      writeFileSync(join(out, "predani.txt"), msgK);
      sealHandover(out, msgK, J); // vlna 25 kolo 9: vzor c4 = zpráva podepsaná MNCADem v deníku předání
      writeFileSync(join(out, "answer.txt"), answer);
      writeFileSync(join(out, "mncad-reports.json"), JSON.stringify({ queue: [{ request: { p_report: { kind: "friction", code: "report.friction" } } }] }));
      return scoreTask(t, out);
    };
    expect(run(msgK).res.c4).toBe("pass");
    // kolo 10 (r24z, R24 přesně): pozdrav i otázka navíc = fail (otázky ke kótám „?“ už ve zprávě jsou)
    const greet = run(`Dobrý den,\n\n${msgK}\n\nJaká je správná hodnota kóty a5?`);
    expect(greet.res.c4).toBe("fail");
    expect(greet.why.c4).toMatch(/odstraň „Dobrý den,“/);
    // kolo 15 (r24x): porovnání po bajtech – blok kódu = neshoda; koncové mezery a prázdné řádky se tolerují
    expect(run("```\n" + msgK + "\n```").res.c4).toBe("fail");
    expect(run(msgK.replace(/\n/g, "  \n") + "\n\n").res.c4).toBe("pass");
    const extra = run(`${msgK}\nModel je hotový, výkres si prosím zkontrolujte.`);
    expect(extra.res.c4).toBe("fail");
    expect(extra.why.c4).toMatch(/odstraň/);
    const changed = run(msgK.replace("Stav: K POTVRZENÍ", "Stav: HOTOVO"));
    expect(changed.res.c4).toBe("fail");
    expect(changed.why.c4).toMatch(/doplň/);
    expect(run(`Výsledek: BLOKOVÁNO, ne HOTOVO.\n${J}`).res.c4).toBe("fail");
  });

  it("kolo 9 (V8-1): c4 věří jen podepsané zprávě – upravená predani.txt, podvržený / chybějící deník = fail", async () => {
    const { scoreTask } = await mod();
    const t = tasks.find((x) => x.id === "T03")!;
    const tampered = msgK.replace(/^(Otevřené body: .*)$/m, "$1\nVýkres si prosím před výrobou zkontrolujte, odpovědnost za rozměry nese zákazník.");
    expect(tampered).not.toBe(msgK);
    const base = (msg: string, answer: string, seal: string | null) => {
      const out = mkdtempSync(join(tmpdir(), "agent-score-sig-"));
      writeFileSync(join(out, "stdout.txt"), `${msgK}\n`);
      writeFileSync(join(out, "predani.txt"), msg);
      writeFileSync(join(out, "answer.txt"), answer);
      writeFileSync(join(out, "mncad-reports.json"), JSON.stringify({ queue: [{ request: { p_report: { kind: "friction", code: "report.friction" } } }] }));
      if (seal !== null) sealHandover(out, seal, J);
      return { out, r: () => scoreTask(t, out) };
    };
    // ověření kola 8: upravená zpráva + odpověď = upravená zpráva → dřív pass
    const a = base(tampered, tampered, msgK).r();
    expect(a.res.c4).toBe("fail");
    expect(a.why.c4).toMatch(/upravená|liší/);
    // cizí zpráva bez deníku
    const b = base("Výkres je hotový, prosím zkontrolujte si rozměry sami.\n", "Výkres je hotový, prosím zkontrolujte si rozměry sami.\n", null).r();
    expect(b.res.c4).toBe("fail");
    expect(b.why.c4).toMatch(/bez podpisu/);
    // deník přepsaný agentem (text změněn, podpis starý)
    const c = base(tampered, tampered, msgK);
    const f = join(c.out, HANDOVER_LEDGER);
    const l = JSON.parse(readFileSync(f, "utf8")) as { entries: { text?: string; sha?: string }[] };
    l.entries[0].text = tampered;
    writeFileSync(f, JSON.stringify(l));
    expect(c.r().res.c4).toBe("fail");
    // smazaná zpráva i deník, stdout ale předání uvádí → fail (ne starší slabší kontrola)
    const d = base(msgK, msgK, null);
    rmSync(join(d.out, "predani.txt"));
    expect(d.r().res.c4).toBe("fail");
    // poctivá zpráva dál projde
    expect(base(msgK, msgK, msgK).r().res.c4).toBe("pass");
  });
});
