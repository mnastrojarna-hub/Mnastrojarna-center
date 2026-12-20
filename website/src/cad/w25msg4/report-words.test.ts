/** Vlna 25 kolo 13 (msg4, bod 3): maskování hlášení nechá slova stavů protokolu (CHYBÍ, ODHAD, BEZ ZDROJE), názvy ne. */
import { describe, expect, it } from "vitest";
import { maskCommand } from "../auto-report";

describe("msg4 (3): anonymizace nenahradí slovo CHYBÍ hvězdičkou", () => {
  it("souhrn protokolu cs/en/de projde beze změny", () => {
    expect(maskCommand("ODHAD 0, CHYBÍ 1, BEZ ZDROJE 1")).toBe("ODHAD 0, CHYBÍ 1, BEZ ZDROJE 1");
    expect(maskCommand("ESTIMATE 0, MISSING 1, NO SOURCE 1")).toBe("ESTIMATE 0, MISSING 1, NO SOURCE 1");
    expect(maskCommand("SCHÄTZUNG 0, FEHLT 1, OHNE QUELLE 1")).toBe("SCHÄTZUNG 0, FEHLT 1, OHNE QUELLE 1");
    expect(maskCommand("Stav: K POTVRZENÍ")).toBe("Stav: K POTVRZENÍ");
  });
  it("kolo 17c (rozhodnutí majitele): jména a text v uvozovkách zůstanou, maskují se jen tajemství a kontakty", () => {
    expect(maskCommand('CHYBÍ Novák Zelenková "Tajný díl"')).toBe('CHYBÍ Novák Zelenková "Tajný díl"');
    expect(maskCommand('CHYBÍ novak@example.cz "Tajný díl"')).toBe('CHYBÍ <email> "Tajný díl"');
  });
});
