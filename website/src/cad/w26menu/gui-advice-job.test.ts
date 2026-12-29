/** Vlna 26, AU26-07: hláška v okně aplikace radí tlačítko nebo cestu v menu; text pro CLI se nemění. Tři jazyky. */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ANALYSIS } from "../doc-outputs";
import { guiAdvice } from "../gui-advice";
import { setLang, tr, type CadLang } from "../i18n";
import { fixAdvice } from "./gui-advice-job";

afterEach(() => setLang("cs"));

describe("AU26-07: textový příkaz v hlášce → cesta v menu", () => {
  it.each([
    ["Dokument nemá zakázku – začněte ji příkazem: zakázka začít model \"název\"", "Data › Zakázka › Začít zakázku"],
    ["kóta a4 bez zdroje – kóta a4 doplní zákazník", "Výkres › Zdroje kót › kóta a4"],
    ["po opravě: předat pdf step", "Data › Předání › Předat"],
    ["pak kontrola přesně step", "Nástroje › Kontroly › Zkontrolovat přesně i soubor STEP"],
    ["funkční Ø8: kóta bez tolerance – výkres tolerance <kóta> <tolerance>", "okno výkresu › klikněte na kótu › Tolerance"],
    ["odeberte závorku (výkres upravit a3 pomocná=ne)", "(okno výkresu › Kontrola kót – co chybí › Závorky kót)"],
    ["kótu smažte (výkres smazat a7)", "(okno výkresu › klikněte na kótu › Smazat)"],
    ["list ze starší revize; výkres přepočítat", "okno výkresu › Přepočítat výkres"],
    ["výkres export pdf vše", "okno výkresu › Export"],
    ["přiřaďte: předloha položka PN kóta aN", "Kontrola podle předlohy › Přidat položku"],
    ["export step", "Soubor › Export 3D › step"],
  ])("%s", (agent, gui) => {
    const out = guiAdvice(agent);
    expect(out).toContain(gui);
    expect(out).not.toBe(agent);
  });
  it("běžná věta se nemění a argumenty nesnědí zbytek hlášky", () => {
    for (const t of ["Kolize nenalezeny", "Kontrola kót hotová", "Zadání není úplné", "výkres je hotový", "Měřítko 1:2"]) expect(guiAdvice(t)).toBe(t);
    expect(guiAdvice("po změně modelu výkres přepočítat přenese nové Ø")).toBe("po změně modelu okno výkresu › Přepočítat výkres přenese nové Ø");
    expect(guiAdvice("výkres smazat a3 a znovu okótujte")).toBe("okno výkresu › klikněte na kótu › Smazat a znovu okótujte");
  });
  it("sloupec oprava panelu Výstupy neukazuje holý příkaz", () => {
    for (const [k, a] of Object.entries(ANALYSIS)) expect(fixAdvice(a.fix), k).toMatch(/›/);
    expect(fixAdvice('výkres export pdf "a.pdf"')).toMatch(/›/);
    expect(fixAdvice("sestava obnovit vše")).not.toMatch(/sestava obnovit/);
  });
  it.each(["en", "de"] as CadLang[])("%s: přeložené rady výkresu ukazují cestu, ne příkaz", (l) => {
    setLang(l);
    for (const [k, args, bad] of [
      ["úhel nebo jednu z délek dejte do závorky: výkres upravit {0} pomocná=ano", ["a3"], /drawing edit|zeichnung bearbeiten/],
      ["funkční {0}: kóta bez tolerance – výkres tolerance <kóta> <tolerance>", ["Ø8"], /drawing tolerance|zeichnung toleranz/],
      ["kótu bez geometrie vložte znovu nebo smažte (výkres smazat {0})", ["a7"], /drawing delete|zeichnung löschen/],
    ] as [string, string[], RegExp][]) {
      const agent = tr(k, ...args);
      expect(agent, k).toMatch(bad);
      expect(guiAdvice(agent), k).not.toMatch(bad);
      expect(guiAdvice(agent), k).toContain("›");
    }
  });
  it("hlášky okna jdou přes guiAdvice (toast, výstupy, kontrola kót, předloha, kusovník, platnost)", () => {
    const src = (f: string) => fs.readFileSync(path.resolve(__dirname, "../../components/cad", f), "utf8");
    expect(src("cad-app.tsx")).toContain("const m = guiAdvice(raw)");
    expect(src("outputs-panel.tsx")).toContain("fixAdvice(x.fix)");
    expect(src("outputs-panel.tsx")).not.toMatch(/→ \{x\.fix\}/);
    for (const f of ["dim-check-panel.tsx", "reference-panel.tsx", "asm-panel.tsx", "validity-chip.tsx"]) expect(src(f), f).toMatch(/guiAdvice\(/);
  });
});
