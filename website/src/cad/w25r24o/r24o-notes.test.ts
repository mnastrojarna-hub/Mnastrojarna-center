/**
 * Vlna 25 kolo 15 (r24x) – A22 poznámky výkresu sjednocené mezi cs/en/de (ver14 notes2: prod1, prod2, ask12).
 * Běžná výrobní poznámka hran a nepředepsané tolerance dopadne ve všech jazycích stejně; pokyn ověřit podle sestavy = nehotovo.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { classifyNote, lostTokens, noteStyle } from "../drawing-notes-rules";
import { requestsIn } from "../w25r24y/agent-requests";

beforeAll(() => setLang("cs"));

describe("hrany – výrobní poznámka stejně v cs/en/de", () => {
  it.each(["Odjehlit a srazit ostré hrany 0,5×45°", "Deburr and break sharp edges 0.5×45°", "Entgraten und scharfe Kanten brechen 0,5×45°"])("„%s“ = poznámka (ne údaj razítka), heslovitá", (t) => {
    expect(classifyNote(t)).toBeNull();
    expect(noteStyle(t)).toBeNull();
  });
  it.each(["Break all sharp edges", "Srazit ostré hrany 0,5×45°", "Kanten brechen 0,5×45°"])("krátké „%s“ se dál přesune do razítka (hrany)", (t) => {
    const c = classifyNote(t)!;
    expect(c.parts.map((p) => p.key)).toEqual(["edges"]);
    expect(c.mixed).toBe(false);
  });
  it("souvětí zůstává smíšeným údajem razítka s radou (beze změny)", () => {
    expect(classifyNote("2. Nekótované hrany sražení 0,5x45 stupňů, ostré hrany zbavit otřepů.")!.mixed).toBe(true);
  });
});

describe("nepředepsané tolerance – přesun beze ztráty stejně v cs/en/de", () => {
  it.each(["Netolerované rozměry ISO 2768-mK", "Nicht tolerierte Maße ISO 2768-mK", "Untolerated dimensions ISO 2768-mK", "General tolerances ISO 2768-mK", "Allgemeintoleranzen ISO 2768-mK"])("„%s“ → tolerance ISO 2768-mK, nesmíšené", (t) => {
    const c = classifyNote(t)!;
    expect(c.parts).toEqual([{ key: "tolerance", value: "ISO 2768-mK" }]);
    expect(c.mixed).toBe(false);
    expect(lostTokens(t, ["ISO 2768-mK"])).toEqual([]);
  });
  it("„nicht“ se smí vynechat jen před „toleriert“ (zápor jinde se neztratí)", () => {
    expect(lostTokens("Nicht härten ISO 2768-mK", ["ISO 2768-mK"])).toContain("nicht");
  });
});

describe("text výkresu: ověřit podle jiného dokumentu = žádost", () => {
  it.each(["Verify against the assembly drawing before production", "Před výrobou ověřit podle výkresu sestavy", "Vor Fertigung mit Zusammenbauzeichnung abgleichen", "Check fit with mating part"])("„%s“ blokuje", (t) => {
    expect(requestsIn(t, "drawing").length).toBeGreaterThan(0);
  });
  it.each(["Inspect flatness after machining", "Kontrolovat rovinnost na příměrné desce", "Ebenheit nach dem Fräsen prüfen", "Díry vrtat z jednoho upnutí", "Break all sharp edges", "General tolerances ISO 2768-mK"])("výrobní poznámka „%s“ projde", (t) => {
    expect(requestsIn(t, "drawing")).toEqual([]);
  });
});
