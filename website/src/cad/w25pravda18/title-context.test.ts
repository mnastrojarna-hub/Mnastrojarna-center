/** Vlna 25 kolo 18 (pravda, AG1-05): falešné zákazy razítka – kontext pole (syntetické neutrální názvy). */
import { describe, expect, it } from "vitest";
import { docNameIssue, nameIssue } from "../drawing-notes-rules";
import { endsWithSheetNumber } from "./title-context";

describe("AG1-05: název dílu – kontext pole", () => {
  it("„C01“, „Deska C02“ jsou označení dílu, ne materiál; C45 / S235 v názvu dál údaj razítka", () => {
    expect(nameIssue("C01")).toBeNull();
    expect(docNameIssue("Deska C02")).toBeNull();
    expect(nameIssue("C45")?.code).toBe("drawing.note-title-data");
    expect(docNameIssue("Díl S235")?.code).toBe("drawing.note-title-data");
  });
  it("„Ø14/10“ v názvu je rozměr, ne číslo listu; „List 1/2“ a „Deska /2“ dál díl poznámek", () => {
    for (const t of ["Pouzdro Ø14/10", "Kroužek 14/10", "Čep M8/20"]) {
      expect(endsWithSheetNumber(t), t).toBe(false);
      expect(docNameIssue(t), t).toBeNull();
    }
    for (const t of ["List 1/2", "Deska /2", "Výkres 2/3"]) {
      expect(endsWithSheetNumber(t), t).toBe(true);
      expect(docNameIssue(t)?.code, t).toBe("drawing.notes-sheet");
    }
  });
});
