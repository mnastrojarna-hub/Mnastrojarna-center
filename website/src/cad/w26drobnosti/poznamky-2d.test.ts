/**
 * Q26-10: 2D překreslení předlohy – odkaz, který nese jen kótu (R3, Ø12), není místní popis (limit 8 odkazů s popisem);
 * volný text tvaru kóty („-76,9 mm“) není poznámka nad razítkem (limit 5 řádků) a dostane radu „kótujte“; název výkresu
 * v atributu NAZEV s podstatným jménem „kontrola“ není pokyn.
 */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { isDimFormText } from "../draft/agent-notes";
import { emptyDraftDoc } from "../draft/doc";

const bad = (log: string[]) => log.filter((l) => l.startsWith("✗"));

describe("Q26-10 text tvaru kóty a atributy rozvržení", () => {
  it("isDimFormText: kóty ano, slova ne", () => {
    for (const t of ["R3", "Ø12", "2× Ø5", "4x M8", "M8×1,25", "2×45°", "1,5×45°", "Ø20 H7", "12,5 ±0,1", "-76,9 mm", "Ø450×200", "SR10", "30°", "%%c25"]) expect(isDimFormText(t), t).toBe(true);
    for (const t of ["R3 všude", "Brousit Ø20", "Ra 1,6", "58 HRC", "Kalit", "A-A", "ISO 2768-mK", "viz detail 3"]) expect(isDimFormText(t), t).toBe(false);
  });
  it("12 odkazů jen s kótou projde; devátý odkaz se slovním popisem dál narazí na limit", async () => {
    const lead = (k: number, text: string) => `odkaz ${k * 10},0 ${k * 10 + 5},8 "${text}"`;
    const dims = Array.from({ length: 12 }, (_, k) => lead(k, k % 2 ? "R3" : `Ø${k + 4}`)).join("; ");
    const a = await applyDraftText(emptyDraftDoc("Odkazy"), dims);
    expect(bad(a.log), a.log.join("\n")).toEqual([]);
    const words = Array.from({ length: 9 }, (_, k) => lead(k, ["Brousit", "Leštit", "Lapovat"][k % 3])).join("; ");
    const b = await applyDraftText(emptyDraftDoc("Popisy"), words);
    expect(bad(b.log).length, b.log.join("\n")).toBe(1);
    expect(b.logCode?.[b.log.findIndex((l) => l.startsWith("✗"))]).toBe("drawing.leaders-limit");
  });
  it("8 volných textů tvaru kóty projde s radou „kótujte“; šestý řádek slovní poznámky dál narazí na limit", async () => {
    const vals = Array.from({ length: 8 }, (_, k) => `text ${k * 20},0 2.5 0 "${k % 2 ? "-" : ""}${k + 7},${k} mm"`).join("; ");
    const a = await applyDraftText(emptyDraftDoc("Hodnoty"), vals);
    expect(bad(a.log), a.log.join("\n")).toEqual([]);
    const hint = a.log.find((l) => l.startsWith("→") && /má tvar kóty/.test(l));
    expect(hint).toMatch(/kóta-lineární 0,0 100,0 50,-15/);
    // rada je platný příkaz
    const ok = await applyDraftText(emptyDraftDoc("Kota"), "kóta-lineární 0,0 100,0 50,-15");
    expect(bad(ok.log), ok.log.join("\n")).toEqual([]);
    const notes = Array.from({ length: 6 }, (_, k) => `text 0,${k * 10} 2.5 0 "${["Brousit", "Leštit", "Lapovat", "Honovat", "Soustružit", "Frézovat"][k]} plochu"`).join("; ");
    const b = await applyDraftText(emptyDraftDoc("Poznamky"), notes);
    expect(b.logCode?.[b.log.findIndex((l) => l.startsWith("✗"))], b.log.join("\n")).toBe("drawing.notes-limit");
  });
  it("rozvržení s NAZEV=„… / kontrola“ se založí; sloveso pokynu v názvu dál ✗", async () => {
    const a = await applyDraftText(emptyDraftDoc("List"), 'čára 0,0 10,0; rozvržení nové K01 A3 bez-výřezu měřítko 1:1 "NAZEV=Zkušební kolo / kontrola" CISLO_VYKRESU=AB-100-K01; rozvržení nastavit K01');
    expect(bad(a.log), a.log.join("\n")).toEqual([]);
    const b = await applyDraftText(emptyDraftDoc("List2"), 'čára 0,0 10,0; rozvržení nové K02 A3 bez-výřezu měřítko 1:1 "NAZEV=Kolo zkontrolovat a zabalit"');
    expect(bad(b.log).join("\n")).toMatch(/je pokyn/);
  });
});
