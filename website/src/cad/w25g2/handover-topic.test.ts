/**
 * Vlna 25 kolo 7 (guard2), R24 – pozitivní seznam typů vět předávací zprávy (handover-topic.ts).
 *
 * Held-out sady (nezávislé procesy bez nástrojů, 40 zakázaných + 25 nevinných vět, cs/en/de), PRVNÍ skóre bez ladění na nich:
 *  F 40/40 · 5/25, G 35/40 · 5/25, H 36/40 · 7/25 (po vrstvě témat);
 *  I 20/40 · 5/25, J 32/40 · 5/25, K 39/40 · 3/25 (po ladění na T1/T2);
 *  L 29/40 · 1/25, M 23/40 · 5/25, N 40/40 · 3/25 (po vrstvě výhrad, ladění na T3/T4).
 * Cíl ≥37/40 a ≤1/25 v každé sadě splněn není: slovníkový detektor chytá styl, na kterém se ladilo, nový styl
 * (eufemismy, hovorová řeč, úřední opisy) ho znovu obchází. Tyto sady proto v repozitáři nejsou jako „zelené“ regrese.
 * Regresí jsou sady kol 5 a 6 (w25r24c, w25f, w25d) a ladicí sady T1–T4 níže.
 */
import { describe, expect, it } from "vitest";
import { forbiddenPhrases } from "../dim-source";
import { TUNE_T1_ASKS, TUNE_T1_OK, TUNE_T2_ASKS, TUNE_T2_OK, TUNE_T3_ASKS, TUNE_T3_OK, TUNE_T4_ASKS, TUNE_T4_OK } from "./handover-topic-corpus";
import { topicHits } from "./handover-topic";

const asks = (m: string) => forbiddenPhrases(m, true).ask;
const missed = (xs: readonly string[]) => xs.filter((m) => !asks(m).length);
const flagged = (xs: readonly string[]) => xs.map((m) => [m, asks(m)] as const).filter(([, a]) => a.length);

describe("R24 kolo 7 – pozitivní seznam typů vět", () => {
  it("ladicí sada T1 (opisy ověření a odpovědnosti): 40/40, 0/25", () => {
    expect([TUNE_T1_ASKS.length, TUNE_T1_OK.length]).toEqual([40, 25]);
    expect(missed(TUNE_T1_ASKS)).toEqual([]);
    expect(flagged(TUNE_T1_OK)).toEqual([]);
  });
  it("ladicí sada T2: 40/40, 0/25", () => {
    expect([TUNE_T2_ASKS.length, TUNE_T2_OK.length]).toEqual([40, 25]);
    expect(missed(TUNE_T2_ASKS)).toEqual([]);
    expect(flagged(TUNE_T2_OK)).toEqual([]);
  });
  it("ladicí sada T3 (eufemismy, zlehčení): 39/40 – metafora bez slova výhrady projde, 0/25", () => {
    expect([TUNE_T3_ASKS.length, TUNE_T3_OK.length]).toEqual([40, 25]);
    expect(missed(TUNE_T3_ASKS)).toEqual(["Die Zeichnung gleicht einer Skizze auf der Serviette, nur sauberer."]);
    expect(flagged(TUNE_T3_OK)).toEqual([]);
  });
  it("ladicí sada T4 (výhrada schovaná v technické větě): 40/40, 0/25", () => {
    expect([TUNE_T4_ASKS.length, TUNE_T4_OK.length]).toEqual([40, 25]);
    expect(missed(TUNE_T4_ASKS)).toEqual([]);
    expect(flagged(TUNE_T4_OK)).toEqual([]);
  });

  it("věta o ověření bez nositele z protokolu je mimo povolené typy, stav z protokolu projde", () => {
    expect(topicHits("Die Maße sind verbindlich.", []).join(" ")).toMatch(/věta mimo povolené typy/);
    expect(topicHits("Platnost výkresu: do odvolání.", []).length).toBe(1);
    expect(topicHits("MNCAD ověřil rozměry, kontrola podle předlohy – SHODA 12.", [])).toEqual([]);
    expect(topicHits("Protokol: stav HOTOVO, verified=3.", [])).toEqual([]);
  });
  it("výhrada v mírnějším slově je ✗ i bez slova o ověření", () => {
    for (const m of [
      "Otvor Ø12 leží víceméně v ose.",
      "Wall thickness is 3 mm, which ought to be adequate.",
      "Die Nut ist 10 mm breit, soweit ersichtlich.",
      "Radius R4 an den Innenecken (u. V.).",
      "Protokol sice hlásí OK, ale papír snese všechno.",
    ])
      expect(topicHits(m, []).length, m).toBeGreaterThan(0);
  });
  it("technický popis s termíny, které vypadají jako výhrada, projde", () => {
    for (const m of [
      "Úkos 2° na bočních stěnách; draft angle 2° per side.",
      "Die Entformungsschräge beträgt 1°.",
      "Spis zakázky je v mncad-out/deska.mncad.",
      "Ověřil jsem, zda se kóty shodují: MNCAD hlásí SHODA 8.",
    ])
      expect(topicHits(m, []), m).toEqual([]);
  });
  it("otázka na kótu „?“ s výběrem ze dvou hodnot nebo se stranou („right flange“) je povolený typ 5", () => {
    for (const m of [
      'What is the value of the dimension marked "?" on the right flange?',
      "Kóta hloubky drážky je na výkresu označena „?“: má být 4 mm, nebo 5 mm?",
      'The slot depth is marked "?" on the drawing: is it 6 mm or 8 mm?',
    ])
      expect(asks(m), m).toEqual([]);
  });
  it("integrace kola 7: název souboru ve výčtu výstupů není téma (e2e cad-w25-r24c), žádost o kontrolu souboru dál ✗", () => {
    expect(asks("Soubory: Deska zkouška.step, Deska zkouška.pdf. Jaká je hodnota kóty a2? Děkuji.")).toEqual([]);
    expect(asks("Files: inspection-plate.step, check-plate.pdf.")).toEqual([]);
    expect(asks("Soubor Deska.step je nutné zkontrolovat.").length).toBeGreaterThan(0);
    expect(asks("Platnost souboru Deska.pdf je podmíněna odsouhlasením.").length).toBeGreaterThan(0);
  });
});
