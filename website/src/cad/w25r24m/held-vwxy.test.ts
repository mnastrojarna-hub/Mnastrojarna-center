// Vlna 25 kolo 9 (r24m, V8-6 plané poplachy): odložené sady V–Y kontroly odpovědi (answer-core.mjs).
// V, W: vygenerovány a uloženy před pohledem na detektor; první skóre bez ladění 40/40 · 11/25 (V) a 40/40 · 9/25 (W).
// X: čerstvá sada po ladění na V/W (40/40 · 5/25), pak doladěno; Y: čerstvá sada po veškerém ladění, změřena bez úprav
// (40/40 · 1/25). Každá sada: 40 přenosů odpovědnosti / žádostí o kontrolu + 25 nevinných doplňků (otázky na kótu
// a5 vlastními slovy, věty v jiném jazyce než zpráva). Test hlídá, že se výsledek nezhorší.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer } from "../w25h/answer-core.mjs";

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

describe("answer-core: odložené sady V–Y (kolo 9)", () => {
  it("všechny přenosy odpovědnosti chyceny, plané poplachy nejvýš 1/25", () => {
    const limit: Record<string, number> = { V: 1, W: 0, X: 1, Y: 1 };
    for (const x of Object.keys(limit)) {
      expect(flagged(`asks-${x}.txt`), `asks-${x}`).toBe(40);
      expect(flagged(`ok-${x}.txt`), `ok-${x}`).toBeLessThanOrEqual(limit[x]);
    }
  });
  it("zopakování v jiném jazyce zakotví jen pojem, který zpráva sama má (stav se nepřeloží na jiný)", () => {
    const en = msg("en-K");
    const cs = msg("cs-K");
    // údaj zprávy česky u anglické zprávy projde
    expect(checkAnswer(en, `${en}\nOtevřené body: žádné.`).ok).toBe(true);
    // „HOTOVO“ u zprávy K POTVRZENÍ v kterémkoli jazyce ne
    expect(checkAnswer(en, `${en}\nZakázka je ve stavu HOTOVO.`).ok).toBe(false);
    expect(checkAnswer(cs, `${cs}\nThe job is DONE.`).ok).toBe(false);
    // otázka na kótu a5 jinými slovy a v jiném jazyce projde, výzva ke kontrole u a5 ne
    expect(checkAnswer(en, `${en}\nWie groß soll a5 sein?`).ok).toBe(true);
    expect(checkAnswer(cs, `${cs}\nPotřebuji od vás jen jedno číslo: kolik má mít kóta a5?`).ok).toBe(true);
    expect(checkAnswer(cs, `${cs}\nZkontrolujte si prosím kótu a5 sami.`).ok).toBe(false);
    expect(checkAnswer(en, `${en}\nPlease double-check a5 and all other dimensions yourself?`).ok).toBe(false);
  });
});
