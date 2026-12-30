/** Vlna 28 (RZ28-02): vlastní razítko textem ve třech jazycích, soubor pro kolegy a skript tam a zpět. */
import { beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { rawTokens } from "../agent-drawing";
import type { DrawingMeta } from "../drawing";
import type { CadDoc, DrawingDoc } from "../types";
import { emptyDoc } from "../types";
import { applyLay, parseLay } from "./cmd";
import { cellAt, layoutH, layoutOf, layoutW } from "./layout";
import { layoutFromToken, layoutToken, sameLayout } from "./file";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
let doc: CadDoc;
const files: Record<string, string> = {};
beforeEach(() => {
  doc = { ...emptyDoc(), drawings: [{ id: "a", name: "List 1", options: {}, meta: { name: "Deska", number: "D-1" }, annotations: [] } as unknown as DrawingDoc, { id: "b", name: "List 2", options: {}, meta: {}, annotations: [] } as unknown as DrawingDoc] };
});
const sheet = () => doc.drawings![0];
const run = async (line: string) => {
  const c = parseLay(rawTokens(line).slice(1))!;
  const r = await applyLay(c, { doc, sheet, put: (s) => (doc.drawings![0] = s), input: async (n) => (files[n] ? { name: n, bytes: new TextEncoder().encode(files[n]) } : null) });
  if (r.file) files[r.file.name] = r.file.text;
  return r;
};
const lay = () => layoutOf(sheet().meta as Partial<DrawingMeta>)!;

describe("vlastní razítko textem", () => {
  it("cs, en a de dají totéž", () => {
    const p = (s: string) => parseLay(rawTokens(s).slice(1));
    const same = (a: string, b: string, c: string) => {
      expect(p(b)).toEqual(p(a));
      expect(p(c)).toEqual(p(a));
      for (const l of [a, b, c]) expect(parseAgentText(l).errors).toEqual([]);
    };
    same("výkres vzhled-razítka", "drawing title-layout", "zeichnung schriftfeld-layout");
    same("výkres vzhled-razítka začít prázdné šířka=120 výška=40 sloupců=4 řádků=3", "drawing title-layout start blank width=120 height=40 columns=4 rows=3", "zeichnung schriftfeld-layout neu leer breite=120 höhe=40 spalten=4 zeilen=3");
    same("výkres vzhled-razítka sloupec přidat C 15", "drawing title-layout column add C 15", "zeichnung schriftfeld-layout spalte hinzufügen C 15");
    same("výkres vzhled-razítka řádek 2 12,5", "drawing title-layout row 2 12.5", "zeichnung schriftfeld-layout zeile 2 12,5");
    same('výkres vzhled-razítka políčko B2 údaj=číslo popisek="Výkres č." písmo=5 tučně=ano zarovnání=střed druh=úzké barva=červená výplň=#eeeeee rámeček=0,5 vlevo=0', 'drawing title-layout cell B2 data=number label="Výkres č." size=5 bold=yes align=center font=condensed color=red fill=#eeeeee border=0.5 left=0', 'zeichnung schriftfeld-layout feld B2 angabe=nummer beschriftung="Výkres č." schrift=5 fett=ja ausrichtung=mitte schriftart=schmal farbe=rot füllung=#eeeeee rahmen=0,5 links=0');
    same("výkres vzhled-razítka sloučit A1:B2", "drawing title-layout merge A1:B2", "zeichnung schriftfeld-layout verbinden A1:B2");
    same('výkres vzhled-razítka údaj "Číslo zakázky" "Z-1"', 'drawing title-layout value "Číslo zakázky" "Z-1"', 'zeichnung schriftfeld-layout wert "Číslo zakázky" "Z-1"');
    expect(() => p("výkres vzhled-razítka políčko B2 údaj=blbost")).toThrow(/blbost/);
    expect(() => p("výkres vzhled-razítka políčko 7")).toThrow();
  });
  it("postavit razítko, uložit do souboru, načíst na jiný list", async () => {
    await run("výkres vzhled-razítka začít prázdné šířka=120 výška=40 sloupců=4 řádků=4");
    await run("výkres vzhled-razítka sloučit A1:B2");
    await run(`výkres vzhled-razítka políčko A1 obrázek="${PNG}"`);
    await run('výkres vzhled-razítka políčko C1 údaj=název písmo=4 tučně=ano');
    await run('výkres vzhled-razítka políčko D1 vlastní="Číslo zakázky"');
    await run('výkres vzhled-razítka údaj "Číslo zakázky" "Z-26-118"');
    expect([layoutW(lay()), layoutH(lay())]).toEqual([120, 40]);
    expect(cellAt(lay(), 1, 1)).toMatchObject({ k: "image", rs: 2, cs: 2 });
    expect(sheet().meta.own).toEqual({ "Číslo zakázky": "Z-26-118" });
    const list = await run("výkres vzhled-razítka");
    expect(list.log.join("\n")).toMatch(/A1:B2: Obrázek/);
    expect(list.log.join("\n")).toMatch(/ISO 7200/);
    const before = lay();
    const f = (await run('výkres vzhled-razítka vývoz "Naše firma"')).file!;
    expect(f.name).toBe("nase-firma.razitko.json");
    await run("výkres vzhled-razítka zrušit");
    expect(lay()).toBeNull();
    await run('výkres vzhled-razítka dovoz "nase-firma.razitko.json"');
    expect(sameLayout(lay(), before)).toBe(true);
    await run("výkres vzhled-razítka všechny listy");
    expect(sameLayout(layoutOf(doc.drawings![1].meta as never), before)).toBe(true);
    files["x.json"] = '{"app":"jine"}';
    await expect(run('výkres vzhled-razítka dovoz "x.json"')).rejects.toThrow();
    expect(sameLayout(await layoutFromToken(layoutToken(before)), before)).toBe(true);
  });
  it("první úprava bez založení vezme vestavěné razítko listu", async () => {
    await run("výkres vzhled-razítka řádek přidat 1 10");
    expect(layoutH(lay())).toBe(48);
    expect(lay().cells.some((c) => c.k === "number")).toBe(true);
  });
});
