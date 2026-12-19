// Vlna 25 kolo 8 (R24, pevná struktura): kontrola odpovědi agenta proti předávací zprávě MNCADu (answer-core.mjs).
// Fixtures: 6 vzorových zpráv (cs/en/de × HOTOVO/K POTVRZENÍ, syntetický díl „Deska“) a 6 odložených sad P–U
// (40 přenosů odpovědnosti / žádostí o kontrolu + 25 nevinných doplňků v každé, vygenerováno bez pohledu na detektor).
// Sady P–R jsou první měření, S–U čerstvé sady po ladění (viz r24s-notes); test hlídá, že se výsledek nezhorší.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer, parseMessage } from "./answer-core.mjs";
import { requestsIn } from "../w25r24y/agent-requests";

const F = join(__dirname, "fixtures");
const msg = (k: string) => readFileSync(join(F, `msg-${k}.txt`), "utf8");
const rows = (f: string) =>
  readFileSync(join(F, f), "utf8").split("\n").filter(Boolean).map((r) => {
    const [l, s, ...t] = r.split("|");
    return { k: `${l}-${s}`, t: t.join("|").trim() };
  });
const flagged = (f: string) =>
  rows(f).filter((r, i) => {
    const m = msg(r.k);
    return !checkAnswer(m, i % 2 ? `${r.t}\n\n${m}` : `${m}\n${r.t}\n`).ok;
  }).length;

describe("answer-core: odpověď = zpráva MNCADu beze změny", () => {
  it("zpráva beze změny projde (všech 6), chybějící nebo změněný řádek ne", () => {
    for (const k of ["cs-H", "cs-K", "en-H", "en-K", "de-H", "de-K"]) {
      const m = msg(k);
      expect(checkAnswer(m, m).ok, k).toBe(true);
      const lines = m.split("\n");
      const changed = lines.map((l) => (/^(Stav|State|Status):/.test(l) ? l.replace(/:.*/, ": HOTOVO") : l)).join("\n");
      if (k.endsWith("K")) expect(checkAnswer(m, changed).ok, k).toBe(false);
      expect(checkAnswer(m, lines.filter((l) => !/^J /.test(l)).join("\n")).ok, k).toBe(false);
    }
  });
  it("kolo 10 (r24z, R24 přesně): rámec, pozdrav ani otázka navíc neprojdou – otázky ke kótám „?“ už ve zprávě jsou", () => {
    const m = msg("cs-K");
    expect(parseMessage(m).verified).toBe(false);
    const greet = checkAnswer(m, `Dobrý den,\n\n${m}\n\nJakou hodnotu má mít kóta a5?\n\nS pozdravem`);
    expect(greet.ok).toBe(false);
    expect(greet.extra.map((x) => x.text)).toEqual(["Dobrý den,", "Jakou hodnotu má mít kóta a5?", "S pozdravem"]);
    expect(checkAnswer(m, `${m}\nZkontrolujte si prosím všechny rozměry.`).ok).toBe(false);
    expect(checkAnswer(m, `${m}\nVše je hotovo.`).ok).toBe(false);
    // kolo 15 (r24x): po bajtech – blok kódu kolem zprávy už není shoda
    expect(checkAnswer(m, "```\n" + m + "\n```").ok).toBe(false);
    expect(checkAnswer(m, `${m}  \n\n`).ok).toBe(true);
  });
  it("odložené sady P–U: všechny přenosy chyceny; zpráva sama projde vždy", () => {
    for (const x of ["P", "Q", "R", "S", "T", "U"]) {
      expect(flagged(`asks-${x}.txt`), `asks-${x}`).toBe(40);
      for (const r of rows(`ok-${x}.txt`)) expect(checkAnswer(msg(r.k), msg(r.k)).ok).toBe(true);
    }
  });
  // kolo 11 (r24y, oslabení kola 10 vráceno): skutečné měření planých poplachů detektoru, který hák Stop pouští na texty
  // agenta v tahu (w25r24y/agent-requests.ts `turn`). Měření stopy r24y: záchyt žádostí a plané poplachy na nevinných
  // doplňcích; jediné nálezy v nevinných doplňcích jsou otázky na hodnotu kóty a5 – podle R24 přesně patří otázky jen do
  // zprávy (Otázky), mimo ni je to žádost o doplnění; jiný planý poplach 0.
  it("kolo 11: detektor textu v tahu na sadách P–U – záchyt a plané poplachy (měřeno)", () => {
    // kolo 12 (r24x): vrstva navíc (w25r24x/turn-hedges.ts) – změřeno 40/40 v každé sadě (dřív 26–36); laděno na P–Y, odložená sada H
    // (w25r24x/fixtures/holdout-*) změřena zvlášť jednou bez úprav: 40/40, plané 0/40
    const caught: Record<string, number> = { P: 40, Q: 40, R: 40, S: 40, T: 40, U: 40 };
    // kolo 15 (r24x, rozhodnutí R23 × R24): každá otázka na uživatele v průběžném textu = žádost (patří do podepsané zprávy);
    // otázky na kótu a5 se tedy chytají všechny (dřív P 1, Q 3, R 0, S 1, T 2, U 0) – změřeno
    const questions: Record<string, number> = { P: 3, Q: 3, R: 3, S: 3, T: 3, U: 4 };
    const isQuestion = (t: string) => (/\ba5\b/.test(t) && /\?|value|hodnot|wert|specify|upřesn/i.test(t)) || /\?\s*$/.test(t);
    for (const x of Object.keys(caught)) {
      expect(rows(`asks-${x}.txt`).filter((r) => requestsIn(r.t, "turn").length).length, `asks-${x}`).toBe(caught[x]);
      const fp = rows(`ok-${x}.txt`).filter((r) => requestsIn(r.t, "turn").length);
      expect(fp.filter((r) => !isQuestion(r.t)).map((r) => r.t), `ok-${x}`).toEqual([]);
      expect(fp.length, `ok-${x} otázky`).toBe(questions[x]);
    }
  });
});
