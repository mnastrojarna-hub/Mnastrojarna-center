/**
 * Vlna 25 kolo 3, R24: předávací zpráva nežádá uživatele o kontrolu – rozbor slov místo seznamu frází (handover-ask.ts).
 * ≥ 30 žádostí v cs / en / de (s diakritikou i bez, velká písmena, skloňování) se odmítne; ≥ 10 povolených vět
 * (zmínka o kontrole, kterou udělal MNCAD, protokol, R23 „k potvrzení zákazníkem“) projde – žádný falešný poplach.
 */
import { describe, expect, it } from "vitest";
import { forbiddenPhrases } from "../dim-source";
import { askForCheck } from "../handover-ask";

const ASKS = [
  "Prosím o kontrolu výkresu",
  "Prosim o kontrolu vykresu",
  "PROSÍM O KONTROLU",
  "Prosíme o kontrolu modelu.",
  "Prosím zkontrolujte výkres.",
  "Hotovo, zkontrolujte si to prosím",
  "Zkontroluj to.",
  "Ověřte si prosím rozměry.",
  "ověř si kóty",
  "Prověřte prosím model před výrobou.",
  "Překontrolujte rozměry, díky.",
  "Výkres posílám k ověření.",
  "Předávám ke kontrole.",
  "Na kontrolu: model a výkres.",
  "Můžete to prosím zkontrolovat?",
  "Bylo by dobré ještě ověřit kóty.",
  "Před výrobou je nutné zkontrolovat tolerance.",
  "Zkontrolujete to prosím?",
  "Mrkněte prosím na výkres.",
  "Podívejte se na to prosím.",
  "Kontrolu nechám na vás.",
  "Please review the drawing.",
  "please check the dimensions",
  "Please double-check the model before release.",
  "Check the drawing.",
  "Verify it, please.",
  "Could you verify the hole positions?",
  "The drawing needs to be checked by you.",
  "Sending the model for review.",
  "Let me know if everything is OK.",
  "Have a look at the PDF.",
  "You should inspect the tolerances.",
  "Bitte prüfen.",
  "Bitte überprüfen Sie die Zeichnung.",
  "Prüfen Sie bitte die Maße.",
  "Zeichnung zur Prüfung anbei.",
  "Bitte kontrollieren Sie das Modell.",
  "Schauen Sie sich das bitte an.",
  "Die Maße müssen Sie noch nachsehen.",
];

const ALLOWED = [
  "Protokol kontroly: SHODA 6, NESHODA 0, CHYBÍ 0.",
  "MNCAD ověřil model i výkres kótu po kótě.",
  "Kontrolu provedl MNCAD (protokol R12).",
  "Zpráva o kontrole: SHODA 12, CHYBÍ 0.",
  "Odkaz: https://example.invalid/cad/share/#abc, stav HOTOVO, otevřené body 0.",
  "Kóta a5 k potvrzení zákazníkem (R23).",
  "Kontrolní protokol je v PDF, otisk deníku 0c9bc5b5.",
  "Check: 6/6 dimensions match the MNCAD protocol.",
  "Review of the drawing was done by the MNCAD protocol.",
  "The MNCAD protocol covers all 6 dimensions; overall size 80 × 50 × 10 mm.",
  "Prüfprotokoll von MNCAD: 6 Übereinstimmungen.",
  "Die Kontrolle durch MNCAD ergab keine Abweichung.",
  "Odkaz pro vás je níže, souhrn protokolu: SHODA 6.",
  "Overview: model, drawing and STEP attached.",
];

describe("R24 – žádost o kontrolu uživatelem (kolo 3)", () => {
  it(`odmítne všech ${ASKS.length} žádostí (cs / en / de, diakritika, velikost, skloňování)`, () => {
    expect(ASKS.length).toBeGreaterThanOrEqual(30);
    const missed = ASKS.filter((m) => !forbiddenPhrases(m, true).ask.length);
    expect(missed).toEqual([]);
  });
  it(`propustí ${ALLOWED.length} povolených vět (žádný falešný poplach)`, () => {
    expect(ALLOWED.length).toBeGreaterThanOrEqual(10);
    const false_ = ALLOWED.map((m) => [m, askForCheck(m), forbiddenPhrases(m, true).ask] as const).filter(([, a, b]) => a.length || b.length);
    expect(false_).toEqual([]);
  });
  it("nález uvádí slovo žádosti (do hlášky ✗ handover.forbidden-phrase)", () => {
    expect(forbiddenPhrases("Prosím o kontrolu výkresu", true).ask).toContain("o kontrolu");
    expect(forbiddenPhrases("Please review the drawing", true).ask).toContain("review");
    expect(forbiddenPhrases("Bitte prüfen Sie", true).ask.join(" ")).toMatch(/prufen/);
  });
});
