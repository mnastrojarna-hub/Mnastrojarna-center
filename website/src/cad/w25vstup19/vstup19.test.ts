/**
 * Kolo 19 vlny 25, stopa „vstup“ – rychlé jednotkové testy (bez jádra): rozsah pozic × materiál (N19-07), poznámka
 * o prohledané části dílu (N19-09), posouzení vstupu předlohy (N19-18), úroveň náhrady videa (N19-11).
 */
import { describe, expect, it } from "vitest";
import { titleDataIn } from "../drawing-notes-rules";
import { fontSafe, FALLBACK_GLYPHS } from "../drawing-symbols";
import type { DText } from "../drawing";
import { markPartial, scanNote, isPartial } from "./face-scan";
import { withoutPosRanges } from "./pos-range";
import { refInputIssue } from "./reference-input";
import { videoFormatEntry } from "./video-substitute";

const keys = (t: string, words = true) => titleDataIn(t, [], words).map((p) => p.key);

describe("N19-07 rozsah pozic není materiál", () => {
  it("C11–C13, C11—C13, C11-C13, C11..C13 a „C11 až C13“ nejsou ocel", () => {
    for (const t of ["C11–C13", "C11—C13", "C11-C13", "C11..C13", "C11 až C13", "Poloha C11–C13", "C11–13"]) expect(keys(t, false), t).not.toContain("material");
    expect(withoutPosRanges("C11–C13")).toBe(" ");
  });
  it("skutečné označení materiálu zůstává (i vedle rozsahu), obrácený rozsah se nevynechá", () => {
    expect(keys("C45", false)).toContain("material");
    expect(keys("C11–C13 C45", false)).toContain("material");
    expect(withoutPosRanges("C45-C15")).toBe("C45-C15");
  });
  it("□ a ⌑ jsou značky kreslené čarami (písmo PDF je nemá)", () => {
    expect(FALLBACK_GLYPHS).toContain("□");
    expect(FALLBACK_GLYPHS).toContain("⌑");
    const t = { x: 0, y: 0, s: "□20 ⌑14", size: 3.5, layer: "text" } as unknown as DText;
    const g = fontSafe({ polys: [], texts: [t] }, (ch) => ch !== "□" && ch !== "⌑");
    expect(g.polys.map((p) => (p as { sym?: string }).sym)).toEqual(["□", "⌑"]);
    expect(g.texts.map((x) => x.s).join("")).not.toMatch(/⚠/);
  });
});

describe("N19-09 prohledaná část dílu", () => {
  it("část = „prohledána jen část“, celý díl nad 400 ploch = „prohledán celý díl“", () => {
    const rows: object[] = [];
    markPartial(rows, { scanned: 400, total: 4967, what: "hrany" });
    expect(isPartial(rows)).toBe(true);
    expect(scanNote(rows)).toMatch(/prohledána jen část dílu \(400 z 4967 hrany\)/);
    const all: object[] = [];
    markPartial(all, { scanned: 422, total: 422, what: "plochy" });
    expect(isPartial(all)).toBe(false);
    expect(scanNote(all, { faces: 422 })).toMatch(/prohledán celý díl \(422 ploch\)/);
  });
});

describe("N19-18 posouzení vstupu předlohy", () => {
  const pdf = { name: "a.pdf", bytes: new TextEncoder().encode("%PDF-1.7\n") };
  it("chybí → missing, i když je to PDF bez pdf.js (dřív app-only)", () => {
    expect(refInputIssue("a.pdf", null, ["b.dxf"], false)).toEqual({ kind: "missing", name: "a.pdf", available: "b.dxf" });
  });
  it("STEP / jiný formát → unsupported; DXF, DWG, obrázek → lze načíst", () => {
    expect(refInputIssue("m.step", { name: "m.step", bytes: new TextEncoder().encode("ISO-10303-21;") }, [], true)).toMatchObject({ kind: "unsupported", format: "STEP" });
    expect(refInputIssue("v.dxf", { name: "v.dxf", bytes: new TextEncoder().encode("0\nSECTION\n") }, [], false)).toBeNull();
    expect(refInputIssue("v.dwg", { name: "v.dwg", bytes: new TextEncoder().encode("AC1032....") }, [], false)).toBeNull();
    expect(refInputIssue("f.png", { name: "f.png", bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0]) }, [], false)).toBeNull();
  });
  it("PDF bez pdf.js → app-only, s pdf.js → lze načíst", () => {
    expect(refInputIssue("a.pdf", pdf, ["a.pdf"], false)).toEqual({ kind: "app-only", name: "a.pdf" });
    expect(refInputIssue("a.pdf", pdf, ["a.pdf"], true)).toBeNull();
  });
});

describe("N19-11 náhrada videa", () => {
  it("ověřené APNG = ℹ s nabídkou formátů, nehybné snímky = ⚠", () => {
    expect(videoFormatEntry({ text: "⚠ CLI neumí kódovat WebM", check: { verdict: "ok" } })).toMatchObject({ level: "note" });
    expect(videoFormatEntry({ text: "⚠ CLI neumí kódovat WebM", check: { verdict: "partial" } }).level).toBe("warn");
    expect(videoFormatEntry({ text: "⚠ x", check: { verdict: "ok" } }).args[0]).toMatch(/^x · .*pohyb export png/);
  });
});
