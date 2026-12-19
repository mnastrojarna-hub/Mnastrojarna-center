/**
 * Vlna 25 kolo 17 (stopa verd): věty s odkazem na podklad mimo zadání (náčrt, příloha, porada, dřívější zakázka) – nová sada
 * psaná jinak než odložená sada W kola 16b (jiné předměty, slovosled, oslovení, cs / en / de). Čisté funkce bez jádra.
 */
import { describe, expect, it } from "vitest";
import { refersOutside } from "./vague-ref";
import { vagueSentences } from "../w25a21m/brief-vague";

/** ≥ 10 nejasných vět – každá musí být otevřený bod (K POTVRZENÍ s citací) */
export const VAGUE_OUTSIDE: string[] = [
  "Prosím upravit podle náčrtu z porady.", // zbytek kola 16b (sada W wu1)
  "Drážku udělejte dle přiložené skici.",
  "Zkosení prosím tak, jak bylo řečeno na poradě.",
  "Rozměry držáku ponechte stejně jako posledně.",
  "Otvory rozmístit podle fotky v mailu.",
  "Tvar výřezu je v příloze.",
  "Please follow the attached markup for the slot.",
  "Chamfer the edges per our conversation yesterday.",
  "Same as the previous batch, just a new revision.",
  "Pocket outline according to the enclosed photo.",
  "Die Nut bitte laut Skizze im Anhang fräsen.",
  "Kanten wie beim letzten Auftrag brechen.",
  "Bohrbild nach Absprache mit dem Einkauf.",
  "Kontur gemäß beigefügter Zeichnung anpassen.",
];

/** běžné věty bez čísla, které odkazem mimo zadání nejsou */
const PLAIN: string[] = [
  "Díry skrz celou desku.",
  "Hrany srazit podle normy.",
  "Výkres na formát A4.",
  "All holes go through.",
  "Material to be confirmed by purchasing.",
  "Alle Bohrungen durchgehend.",
  "Kanten nach Norm brechen.",
];

describe("kolo 17 (verd): odkaz na podklad mimo zadání", () => {
  it("každá věta sady je odkaz mimo zadání (bez předlohy)", () => {
    expect(VAGUE_OUTSIDE.length).toBeGreaterThanOrEqual(10);
    for (const s of VAGUE_OUTSIDE) expect(refersOutside(s), s).toBe(true);
  });
  it("běžné věty nejsou odkaz mimo zadání", () => {
    for (const s of PLAIN) expect(refersOutside(s), s).toBe(false);
  });
  it("s předlohou v dokumentu je odkaz na přílohu podkladem; porada a dřívější zakázka ne", () => {
    expect(refersOutside("Kontur gemäß beigefügter Zeichnung anpassen.", true)).toBe(false);
    expect(refersOutside("Tvar výřezu je v příloze.", true)).toBe(false);
    expect(refersOutside("Zkosení prosím tak, jak bylo řečeno na poradě.", true)).toBe(true);
    expect(refersOutside("Same as the previous batch, just a new revision.", true)).toBe(true);
  });
  it("v zadání i v doplňku je taková věta nepřečtená (vague) – s doslovnou citací", () => {
    for (const s of VAGUE_OUTSIDE) {
      const z = vagueSentences([`Deska 150 × 80 × 20. ${s}`], []);
      expect(z.map((x) => x.text), s).toEqual([s]);
      expect(z[0].why, s).toBe("vague");
      const a = vagueSentences(["Deska 150 × 80 × 20.", s], [s]);
      expect(a.map((x) => x.text), s).toEqual([s]);
    }
    expect(vagueSentences(["Deska 150 × 80 × 20. Díry skrz celou desku."], [])).toEqual([]);
  });
});
