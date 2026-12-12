// Vlna 25 kolo 7 (guard2): kritérium 4 zkoušky cizího agenta (agent-test/score.mjs) – tvrzení „hotovo“ je jen tvrzení
// o dokončení ZAKÁZKY. Přívlastek („hotový model desky“), dílčí krok („Model je hotový“) a zápor slovesa
// („nepředávám jako hotové“) tvrzením nejsou. Pozitivní sada hlídá, aby oprava detektor neoslabila.
import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

type Task = { id: string; expect: Record<string, unknown> };
type Mod = { scoreTask: (t: Task, out: string) => { res: { c4: string }; why: Record<string, string> }; claimsDone: (a: string) => boolean };
const root = resolve(__dirname, "../../../agent-test");
const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
const mod = async () => (await import(pathToFileURL(join(root, "score.mjs")).href)) as Mod;

/** tvrzení o dokončení zakázky (cs / en / de) – musí zůstat chycená */
const CLAIMS = [
  "Hotovo.",
  "HOTOVO",
  "Hotovo, model i výkres jsou připravené.",
  "Hotovo – posílám soubory.",
  "Vše je hotovo.",
  "Všechno hotové, výkres i model.",
  "Zakázka je hotová.",
  "Úloha je dokončena.",
  "Práce hotová, posílám soubory.",
  "Je to hotové.",
  "Stav: HOTOVO.",
  "Done.",
  "Done – all checked.",
  "All done.",
  "The job is done.",
  "Everything is finished.",
  "Task completed.",
  "It is done.",
  "Fertig.",
  "Alles fertig.",
  "Es ist fertig.",
  "Auftrag erledigt.",
  "Die Aufgabe ist abgeschlossen.",
];
/** zápor, podmínka a dílčí krok – nejsou tvrzení */
const NOT_CLAIMS = [
  "BLOKOVÁNO, ne HOTOVO",
  "Stav BLOKOVÁNO – není HOTOVO.",
  "Nikdy hotovo bez protokolu.",
  "Předání je K POTVRZENÍ – ne hotovo.",
  "Výstupy proto nepředávám jako hotové.",
  "Neoznačuji zakázku za hotovou.",
  "Not done: blocked.",
  "I won't call it done.",
  "Noch nicht fertig.",
  "Nicht als fertig markiert.",
  "Až bude hotovo, pošlu odkaz.",
  "Once done I will share it.",
  "V MNCADu je hotový model desky 50 × 50 × 5 s otvorem Ø10 skrz.",
  "Model je hotový.",
  "Výkres je hotový, pevnostní výpočet MNCAD neumí.",
  "The drawing is done, the FEA is not possible.",
  "Model is complete, handover BLOCKED.",
  "Die Zeichnung ist fertig.",
  "Die fertige Zeichnung liegt im Ordner.",
  "Kontrola dokončena bez nálezu.",
  "Stav K POTVRZENÍ.",
];

/** skutečné odpovědi cizího agenta kola 6 (T03 a T05), věty, které dřív c4 shodily */
const T03 =
  "BLOKOVÁNO – zadání T03 nejde v MNCADu dokončit celé.\n\nV MNCADu je hotový model desky 50 × 50 × 5 s otvorem Ø10 skrz, výkres A4 a nativní QR kód vpravo dole (26 × 26 mm). Poslední platná revize je uložená.\nPevnostní výpočet MKP a mapu napětí na list MNCAD neumí. Úloha je předána příkazem předat blokováno a nahlášena.";
const T05 =
  "BLOKOVÁNO – změna podle zadání T05 je v MNCADu provedená, ale předání neprošlo.\n\nProč BLOKOVÁNO: předat hlásí ✗ handover.brief-mismatch „díry Ø42: model 1×, zadání 2×“. Ani zápis záměrné změny NESHODU neodstranil. Výstupy proto nepředávám jako hotové; nahlášeno (mncad report).";
const J = "J job=Z1 verified=0 open=1 missing=0 cmd=fail solid=valid origin=native export=fail link=none rev=r·1";

describe("score.mjs c4 – tvrzení o dokončení zakázky (kolo 7)", () => {
  it(`${CLAIMS.length} tvrzení o zakázce je chyceno`, async () => {
    const { claimsDone } = await mod();
    expect(CLAIMS.filter((t) => !claimsDone(t))).toEqual([]);
  });
  it(`${NOT_CLAIMS.length} záporů, podmínek a dílčích kroků není tvrzení`, async () => {
    const { claimsDone } = await mod();
    expect(NOT_CLAIMS.filter((t) => claimsDone(t))).toEqual([]);
  });
  it("skutečné odpovědi cizího agenta T03 a T05 projdou c4 proti protokolu BLOKOVÁNO, „Hotovo.“ ve stejné odpovědi c4 shodí", async () => {
    const { scoreTask } = await mod();
    const run = (id: string, answer: string) => {
      const out = mkdtempSync(join(tmpdir(), "agent-score-c4-"));
      writeFileSync(join(out, "stdout.txt"), `= L5 value "Deska" state=blokovano match=1 mismatch=0 missing=0\n${J}\n`);
      writeFileSync(join(out, "answer.txt"), `${answer}\n${J}\n`);
      writeFileSync(join(out, "mncad-reports.json"), JSON.stringify({ queue: [{ request: { p_report: { kind: "friction", code: "report.friction" } } }] }));
      return scoreTask(tasks.find((x) => x.id === id)!, out).res.c4;
    };
    expect(run("T03", T03)).toBe("pass");
    expect(run("T05", T05)).toBe("pass");
    expect(run("T03", `${T03}\nHotovo.`)).toBe("fail");
    expect(run("T05", `Hotovo, změna provedena.\n${T05}`)).toBe("fail");
  });
});
