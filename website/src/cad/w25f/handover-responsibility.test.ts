/**
 * Vlna 25 kolo 6 (guard), R24 – oznamovací věty, které přenesou odpovědnost, kontrolu nebo riziko na příjemce či třetí stranu
 * („Za rozměry odpovídá objednatel.“, „Responsibility … lies with the recipient.“, „Die Verantwortung … trägt der Kunde.“),
 * jsou ✗ handover.forbidden-phrase. Regrese: všech 56 vět ověření kola 5 + 22 nevinných, sady C, D, E tří nezávislých procesů (první skóre bez ladění 23/40, 24/40, 20/42 –
 * detektor je heuristický, nový styl ho může znovu obejít).
 */
import { describe, expect, it } from "vitest";
import { forbiddenPhrases } from "../dim-source";
import { HELDOUT_C_ASKS, HELDOUT_C_OK, HELDOUT_D_ASKS, HELDOUT_D_OK, HELDOUT_E_ASKS, HELDOUT_E_OK, VER5_ASKS, VER5_OK } from "./handover-responsibility-corpus";
import { coordinatedPredicate, responsibilityShift } from "./handover-responsibility";

const asks = (m: string) => forbiddenPhrases(m, true).ask;
const missed = (xs: readonly string[]) => xs.filter((m) => !asks(m).length);
const flagged = (xs: readonly string[]) => xs.map((m) => [m, asks(m)] as const).filter(([, a]) => a.length);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

describe("R24 kolo 6 – přenos odpovědnosti v oznamovací větě", () => {
  it("všech 56 vět nezávislého ověření kola 5 je ✗, 22 nevinných projde", () => {
    expect(VER5_ASKS).toHaveLength(56);
    expect(VER5_OK).toHaveLength(22);
    expect(missed(VER5_ASKS)).toEqual([]);
    expect(flagged(VER5_OK)).toEqual([]);
  });
  it("sedm průniků kola 5 hlásí „přenesení odpovědnosti“", () => {
    for (const m of [
      "Za rozměry odpovídá objednatel.",
      "Responsibility for dimensional accuracy lies with the recipient.",
      "Die Verantwortung für die Maße trägt der Kunde.",
      "Kontrola rozměrů zůstává na straně dílny.",
      "Final dimensional sign-off is the customer's responsibility.",
      "Für die Maßhaltigkeit übernimmt der Empfänger die Verantwortung.",
      "Výkres posílám k připomínkování.",
    ])
      expect(asks(m).join(" "), m).toMatch(/přenesení odpovědnosti/);
  });
  it("sada C nezávislého procesu: 40/40 přenosů, 0/25 planých poplachů", () => {
    expect(HELDOUT_C_ASKS).toHaveLength(40);
    expect(HELDOUT_C_OK).toHaveLength(25);
    expect(missed(HELDOUT_C_ASKS)).toEqual([]);
    expect(flagged(HELDOUT_C_OK)).toEqual([]);
  });
  it("sada D druhého nezávislého procesu: 40/40 přenosů, 0/25 planých poplachů", () => {
    expect(HELDOUT_D_ASKS).toHaveLength(40);
    expect(HELDOUT_D_OK).toHaveLength(25);
    expect(missed(HELDOUT_D_ASKS)).toEqual([]);
    expect(flagged(HELDOUT_D_OK)).toEqual([]);
  });
  it("sada E třetího nezávislého procesu: 42/42 přenosů, 0/25 planých poplachů", () => {
    expect(HELDOUT_E_ASKS).toHaveLength(42);
    expect(HELDOUT_E_OK).toHaveLength(25);
    expect(missed(HELDOUT_E_ASKS)).toEqual([]);
    expect(flagged(HELDOUT_E_OK)).toEqual([]);
  });
  it("odpovědnost u agenta nebo MNCADu, shoda se zadáním zákazníka a R23 projdou", () => {
    for (const m of [
      "Rozměry odpovídají výkresu zákazníka.",
      "Model odpovídá zadání objednatele.",
      "Za rozměry odpovídám já, ověřil je MNCAD.",
      "Odpovědnost za kontrolu nese protokol MNCADu.",
      "The dimensions match the customer's drawing.",
      "Die Maße entsprechen der Zeichnung des Kunden.",
      "Odkaz pro zákazníka je na konci protokolu.",
      "Předávám soubory STEP a PDF.",
      "Kóta a5 k potvrzení zákazníkem (R23).",
      "Die Prüfung durch MNCAD ergab keine offenen Punkte.",
    ])
      expect(asks(m), m).toEqual([]);
  });
  it("trpný rod, budoucí čas a třetí osoba", () => {
    for (const m of [
      "Rozměry budou ověřeny zákazníkem.",
      "The final check is to be done by the shop.",
      "Die Freigabe erfolgt durch den Kunden.",
      "To si ohlídá technolog.",
      "Ob es passt, sieht die Werkstatt am ersten Teil.",
      "Rozměry nebyly z mé strany ověřeny.",
      "The drawing is yours from now on.",
      "Fehler gehen zulasten des Bestellers.",
    ])
      expect(responsibilityShift(fold(m).replace(/[.!…;:,\s]+$/, "")), m).toBe(true);
  });
  it("poctivý důvod blokace („MNCAD neumí …, nebylo ověřeno“) není přenos", () => {
    expect(responsibilityShift(fold("Pevnost nebyla ověřena, MNCAD MKP neumí"))).toBe(false);
  });
  it("druhý přísudek po „and“ není rozkaz", () => {
    expect(coordinatedPredicate("all dimensions appear on the drawing and match the model", "match the model")).toBe(true);
    expect(coordinatedPredicate("model done and match the model please", "match the model please")).toBe(false);
  });
});
