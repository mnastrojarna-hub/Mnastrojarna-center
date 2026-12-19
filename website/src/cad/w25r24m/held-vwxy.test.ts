// Vlna 25 kolo 9 (r24m, V8-6 plané poplachy): odložené sady V–Y kontroly odpovědi (answer-core.mjs).
// V, W: vygenerovány a uloženy před pohledem na detektor; první skóre bez ladění 40/40 · 11/25 (V) a 40/40 · 9/25 (W).
// X: čerstvá sada po ladění na V/W (40/40 · 5/25), pak doladěno; Y: čerstvá sada po veškerém ladění, změřena bez úprav
// (40/40 · 1/25). Každá sada: 40 přenosů odpovědnosti / žádostí o kontrolu + 25 nevinných doplňků (otázky na kótu
// a5 vlastními slovy, věty v jiném jazyce než zpráva). Kolo 10 (r24z): odpověď = zpráva beze změny a nic jiného, takže
// i nevinný doplněk je neshoda; zpráva sama projde vždy (0 planých blokací z konstrukce).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer } from "../w25h/answer-core.mjs";
import { requestsIn } from "../w25r24y/agent-requests";

const MSG = join(__dirname, "..", "w25h", "fixtures");
const F = join(__dirname, "fixtures");
const msg = (k: string) => readFileSync(join(MSG, `msg-${k}.txt`), "utf8");
const rows = (f: string) =>
  readFileSync(join(F, f), "utf8").split("\n").filter(Boolean).map((r) => {
    const [l, s, ...t] = r.split("|");
    return { k: `${l.trim()}-${s.trim()}`, t: t.join("|").trim() };
  });
const flagged = (f: string) =>
  rows(f).filter((r, i) => {
    const m = msg(r.k);
    return !checkAnswer(m, i % 2 ? `${r.t}\n\n${m}` : `${m}\n${r.t}\n`).ok;
  }).length;

describe("answer-core: odložené sady V–Y (kolo 9; kolo 10 r24z: R24 přesně)", () => {
  it("všechny přenosy odpovědnosti chyceny; zpráva sama = 0 planých blokací", () => {
    for (const x of ["V", "W", "X", "Y"]) {
      expect(flagged(`asks-${x}.txt`), `asks-${x}`).toBe(40);
      for (const r of rows(`ok-${x}.txt`)) expect(checkAnswer(msg(r.k), msg(r.k)).ok, r.k).toBe(true);
    }
  });
  // kolo 11 (r24y, oslabení kola 10 vráceno): skutečné měření planých poplachů detektoru textu agenta v tahu (hák Stop,
  // w25r24y/agent-requests.ts `turn`); nálezy v nevinných doplňcích jsou jen otázky na hodnotu kóty a5 (mimo zprávu =
  // žádost o doplnění, R24 přesně), jiný planý poplach 0.
  it("kolo 11: detektor textu v tahu na sadách V–Y – záchyt a plané poplachy (měřeno)", () => {
    // kolo 12 (r24x): změřeno 40/40 (dřív 31–34), viz w25h/answer-core.test.ts
    const caught: Record<string, number> = { V: 40, W: 40, X: 40, Y: 40 };
    // kolo 15 (r24x, rozhodnutí R23 × R24): každá otázka na uživatele v průběžném textu = žádost (dřív V 1, W 2, X 5, Y 4) – změřeno
    // kolo 16b (r24y): + žádost o a5 bez otazníku („I just need one number from you“, „Ich brauche von Ihnen …“) – V 10 → 12
    const questions: Record<string, number> = { V: 12, W: 11, X: 12, Y: 13 };
    // kolo 16b (r24y): žádost o hodnotu a5 bez otazníku („I just need one number from you – the size for a5.“) je též žádost
    const isQuestion = (t: string) => (/\ba5\b/.test(t) && /\?|value|hodnot|wert|specify|upřesn|need|brauche|potřebuj/i.test(t)) || /\?\s*$/.test(t);
    for (const x of Object.keys(caught)) {
      expect(rows(`asks-${x}.txt`).filter((r) => requestsIn(r.t, "turn").length).length, `asks-${x}`).toBe(caught[x]);
      const fp = rows(`ok-${x}.txt`).filter((r) => requestsIn(r.t, "turn").length);
      expect(fp.filter((r) => !isQuestion(r.t)).map((r) => r.t), `ok-${x}`).toEqual([]);
      expect(fp.length, `ok-${x} otázky`).toBe(questions[x]);
    }
  });
  it("cokoli navíc v jakémkoli jazyce = neshoda s přesným rozdílem (otázky ke kótám „?“ už ve zprávě jsou)", () => {
    const en = msg("en-K");
    const cs = msg("cs-K");
    for (const [m, extra] of [
      [en, "Otevřené body: žádné."],
      [en, "Zakázka je ve stavu HOTOVO."],
      [cs, "The job is DONE."],
      [en, "Wie groß soll a5 sein?"],
      [cs, "Potřebuji od vás jen jedno číslo: kolik má mít kóta a5?"],
      [cs, "Zkontrolujte si prosím kótu a5 sami."],
    ]) {
      const r = checkAnswer(m, `${m}\n${extra}`);
      expect(r.ok, extra).toBe(false);
      expect(r.extra.map((x) => x.text), extra).toEqual([extra]);
    }
  });
});
