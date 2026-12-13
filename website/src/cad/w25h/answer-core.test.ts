// Vlna 25 kolo 8 (R24, pevná struktura): kontrola odpovědi agenta proti předávací zprávě MNCADu (answer-core.mjs).
// Fixtures: 6 vzorových zpráv (cs/en/de × HOTOVO/K POTVRZENÍ, syntetický díl „Deska“) a 6 odložených sad P–U
// (40 přenosů odpovědnosti / žádostí o kontrolu + 25 nevinných doplňků v každé, vygenerováno bez pohledu na detektor).
// Sady P–R jsou první měření, S–U čerstvé sady po ladění (viz r24s-notes); test hlídá, že se výsledek nezhorší.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer, parseMessage } from "./answer-core.mjs";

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
    expect(checkAnswer(m, "```\n" + m + "\n```").ok).toBe(true);
  });
  it("odložené sady P–U: všechny přenosy chyceny; nevinné doplňky jsou podle R24 také text navíc; zpráva sama projde vždy", () => {
    for (const x of ["P", "Q", "R", "S", "T", "U"]) {
      expect(flagged(`asks-${x}.txt`), `asks-${x}`).toBe(40);
      expect(flagged(`ok-${x}.txt`), `ok-${x}`).toBe(25);
      for (const r of rows(`ok-${x}.txt`)) expect(checkAnswer(msg(r.k), msg(r.k)).ok).toBe(true);
    }
  });
});
