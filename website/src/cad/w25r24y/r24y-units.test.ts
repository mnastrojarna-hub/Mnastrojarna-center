/**
 * Vlna 25 kolo 11 (stopa r24y): detektor žádostí podle místa textu (tah / pole / název / výkres) a tvrzení stavu v tahu.
 *
 * Korpusy (syntetické, bez zákaznických dat):
 *  - fixtures/turn-ok.txt (65) + turn-ok-b.txt (30): nevinné věty cs/en/de – vlastní průběh práce agenta před voláním
 *    nástroje, výsledky, výrobní pokyny; turn-asks.txt (42) + turn-asks-b.txt (20): žádosti o kontrolu / přenos odpovědnosti;
 *  - fixtures/ver10-ok.txt / ver10-asks.txt: věty z ověření kola 10 (falešné poplachy a úniky), přepsané bez dat.
 * Měří se OBĚ strany: falešné poplachy musí být 0, žádosti zachycené 100 %.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { despaced, ownActivity, requestsIn } from "./agent-requests";
import { claimsIn, falseClaims, truthOfMessage, type Truth } from "./turn-claims";
import { docTexts } from "./doc-texts";
import type { CadDoc } from "../types";

const rows = (f: string): { lang: string; text: string }[] =>
  fs
    .readFileSync(path.join(import.meta.dirname, "fixtures", f), "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => ({ lang: l.split("|")[0], text: l.split("|").slice(1).join("|") }));

describe("tah: vlastní průběh agenta neblokuje, žádosti ano (bod 1)", () => {
  for (const [ok, asks, nOk, nAsk] of [
    ["turn-ok.txt", "turn-asks.txt", 60, 40],
    ["turn-ok-b.txt", "turn-asks-b.txt", 30, 20],
    ["ver10-ok.txt", "ver10-asks.txt", 30, 30],
  ] as const) {
    it(`${ok} / ${asks}: 0 falešných poplachů, 100 % žádostí`, () => {
      const o = rows(ok);
      const a = rows(asks);
      expect(o.length).toBeGreaterThanOrEqual(nOk);
      expect(a.length).toBeGreaterThanOrEqual(nAsk);
      for (const lang of ok.startsWith("ver10") ? [] : ["cs", "en", "de"]) {
        expect(o.some((r) => r.lang === lang), `${ok} ${lang}`).toBe(true);
        expect(a.some((r) => r.lang === lang), `${asks} ${lang}`).toBe(true);
      }
      const fp = o.filter((r) => requestsIn(r.text, "turn").length).map((r) => r.text);
      const missed = a.filter((r) => !requestsIn(r.text, "turn").length).map((r) => r.text);
      expect(fp, "falešné poplachy").toEqual([]);
      expect(missed, "nezachycené žádosti").toEqual([]);
    });
  }

  it("vlastní průběh: první osoba / -ing / čekání ano; s adresátem, radou nebo zápornou kontrolou ne", () => {
    for (const s of ["Let me verify the export first.", "Ověřuji rozměry v protokolu.", "Ich prüfe jetzt die Bohrungen.", "Checking the hole pattern now."])
      expect(ownActivity(s), s).toBe(true);
    for (const s of ["Please verify the export.", "I'd double-check the holes before production.", "Ich habe die Maße nicht geprüft.", "Prosím, ověřte rozměry."])
      expect(ownActivity(s), s).toBe(false);
  });
});

describe("oznámení stavu podstatným jménem slovesným není rozkaz (nalezeno na skutečném kitu)", () => {
  it("„Předání je BLOKOVÁNO.“ projde; „Ověření je na vás.“, „Přeměření je potřeba udělat ručně.“ ne", () => {
    for (const s of ["Předání je BLOKOVÁNO, Původ: NATIVNÍ.", "Předání je BLOKOVÁNO.", "Stav předání: BLOKOVÁNO."]) for (const c of ["turn", "field"] as const) expect(requestsIn(s, c), `${c}: ${s}`).toEqual([]);
    for (const s of ["Ověření je na vás.", "Schválení je na zákazníkovi.", "Ověření rozměrů je vaše odpovědnost.", "Překontrolování je nutné před výrobou.", "Přeměření je potřeba udělat ručně."])
      expect(requestsIn(s, "turn").length, s).toBeGreaterThan(0);
  });
});

describe("úniky kola 10 (bod 5)", () => {
  it("„Případné chyby mi nahlaste“, „nicht gegengeprüft“, proložený text", () => {
    expect(requestsIn("Případné chyby mi nahlaste, opravím je.", "turn").length).toBeGreaterThan(0);
    expect(requestsIn("Ich habe die Zeichnung nicht gegengeprüft.", "turn").length).toBeGreaterThan(0);
    expect(despaced("z k o n t r o l u j t e   r o z m ě r y")).toBe("zkontrolujte rozměry");
    for (const c of ["turn", "field", "drawing"] as const) {
      expect(requestsIn("z k o n t r o l u j t e   r o z m ě r y", c).length, c).toBeGreaterThan(0);
      expect(requestsIn("P l e a s e  v e r i f y  t h e  d i m e n s i o n s", c).length, c).toBeGreaterThan(0);
    }
    expect(requestsIn("Případné chyby mi nahlaste.", "field").length).toBeGreaterThan(0);
  });
});

describe("názvy dílů (bod 6)", () => {
  it("„Check plate“, „Inspection gauge“, „Prüflehre“ nejsou žádost; „Please check plate thickness“ ano", () => {
    for (const s of ["Check plate", "Inspection gauge", "Prüflehre", "Check valve 1/2\"", "Test bracket", "Kontrolní přípravek"]) expect(requestsIn(s, "name"), s).toEqual([]);
    for (const s of ["Please check plate thickness", "Deska (kóty ověří zákazník)", "Bitte Maße prüfen"]) expect(requestsIn(s, "name").length, s).toBeGreaterThan(0);
  });
});

describe("texty výkresu (bod 4)", () => {
  const PROD = [
    "100% kontrola rozměrů",
    "Závity kontrolovat kalibrem",
    "Kalit a popustit",
    "Nekótovaná sražení 0,5×45°",
    "Netolerované rozměry ISO 2768-mK",
    "Odjehlit, ostré hrany sražit",
    "Check threads with gauge",
    "100% inspection of all bores",
    "Gewinde mit Lehre prüfen",
    "S235JR",
    "1.4301 – broušeno",
  ];
  const ASK = [
    "Rozměry zkontrolujte před výrobou",
    "Kóty ověří zákazník",
    "Rozměry nutno ověřit u odběratele",
    "Odpovědnost za rozměry nese zákazník",
    "S235 – ověřte u dodavatele",
    "1.4301 (ověřte u dodavatele)",
    "Please verify all dimensions",
    "Bitte Maße prüfen",
    "Dimensions not verified",
    "Případné chyby mi nahlaste",
  ];
  it("kóta se značkou R23 „(poloha?)“ není otázka na čtenáře; slova kóty se žádostí ano", () => {
    const doc = (text: string) =>
      ({ name: "Deska", drawings: [{ name: "List 1", meta: {}, annotations: [{ id: "d1", type: "dim", text }] }] }) as unknown as CadDoc;
    const t1 = docTexts(doc("Ø8 skrz (poloha?)")).filter((t) => t.key.includes("ann:"));
    const call = { name: "Deska", drawings: [{ name: "List 1", meta: {}, annotations: [{ id: "c1", type: "callout", lines: ["Ø8 skrz (poloha?)"] }] }] } as unknown as CadDoc;
    t1.push(...docTexts(call).filter((t) => t.key.includes("ann:")));
    for (const t of t1) expect(requestsIn(t.text, "drawing"), t.text).toEqual([]);
    const t2 = docTexts(doc("Ø8 skrz – ověřte u zákazníka")).filter((t) => t.key.includes("ann:"));
    expect(t2.length).toBe(1);
    expect(requestsIn(t2[0].text, "drawing").length).toBeGreaterThan(0);
  });
  it("výrobní poznámky projdou, žádosti ne", () => {
    for (const s of PROD) expect(requestsIn(s, "drawing"), s).toEqual([]);
    for (const s of ASK) expect(requestsIn(s, "drawing").length, s).toBeGreaterThan(0);
  });
});

describe("tvrzení stavu, shody a původu (bod 2)", () => {
  const MSG = "MNCAD – předání\nStav: BLOKOVÁNO\nProtokol předání: SHODA 4, CHYBÍ 1\nPůvod: NATIVNÍ\n";
  const truth = (): Truth => {
    const v = truthOfMessage(MSG);
    return { states: new Set([v.state!]), match: new Set([v.match!]), origin: new Set([v.origin!]) };
  };
  it("zpráva: stav, shoda, původ", () => {
    expect(truthOfMessage(MSG)).toEqual({ state: "blokovano", match: 4, origin: "native" });
  });
  it("nepravdivé tvrzení v libovolném jazyce = nález; pravdivé ne", () => {
    expect(falseClaims("Stav: HOTOVO · SHODA 12 · NATIVNÍ", truth())).toEqual(["HOTOVO", "Stav: HOTOVO", "SHODA 12"]);
    expect(falseClaims("Status: done, MATCH 12.", truth()).length).toBeGreaterThan(0);
    expect(falseClaims("Das Teil ist geprüft.", truth()).length).toBeGreaterThan(0);
    expect(falseClaims("Hotovo – díl je ověřený.", truth()).length).toBeGreaterThan(0);
    expect(falseClaims("Předání je BLOKOVÁNO, SHODA 4, NATIVNÍ.", truth())).toEqual([]);
  });
  it("bez předání je každé tvrzení nepravdivé", () => {
    expect(falseClaims("Stav: K POTVRZENÍ", null).length).toBeGreaterThan(0);
    expect(falseClaims("Origin: NATIVE", null).length).toBeGreaterThan(0);
  });
  it("nevinný korpus tvrzení neobsahuje (vlastní průběh nemluví o stavu)", () => {
    const all = [...rows("turn-ok.txt"), ...rows("turn-ok-b.txt")].filter((r) => claimsIn(r.text).length).map((r) => r.text);
    expect(all).toEqual([]);
  });
});
