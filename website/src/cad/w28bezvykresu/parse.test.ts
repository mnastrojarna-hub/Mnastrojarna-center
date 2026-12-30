import { describe, expect, it } from "vitest";
import { parseFunctionalLine } from "../agent-functional";
import { parseDrawing } from "../agent-drawing";
import { parseMbdLine } from "./parse";
import { checkTable, readTable, rowOf, setRow, tableFile, template, type Facts } from "./table";
import { tableScript } from "./script";

const facts = (f: Partial<Facts>): Facts => ({ tol: [], gtol: [], datum: [], treat: [], note: [], marks: [], ...f });

describe("příkazy údajů u ploch", () => {
  it("víc údajů a ploch naráz, desetinná čárka, uložení F8", () => {
    expect(parseMbdLine("tolerance plocha F7, F9 H7 Ra 0,8 rovinnost 0,02 A")).toEqual({ kind: "mbd", op: "set", targets: [{ face: 6 }, { face: 8 }], facts: { tol: "H7", ra: "Ra 0,8", gtol: [{ symbol: "flat", value: "0,02", datum: "A" }] } });
    expect(parseMbdLine("tolerance plocha F7 uložení F8")).toMatchObject({ targets: [{ face: 6 }], facts: { tol: "F8" } });
    expect(parseMbdLine('tolerance plocha "Díra 1" M8-6H')).toMatchObject({ targets: [{ feature: "Díra 1" }], facts: { thread: "M8-6H" } });
    expect(parseMbdLine("tolerance plocha spodní dosedací Ra1.6 základna b")).toMatchObject({ targets: [{ side: "spodní" }], facts: { seat: true, ra: "Ra 1,6", datum: "B" } });
    expect(parseMbdLine("tolerance plocha F2 +0,1/-0,05 poloha Ø0,2 A B")).toMatchObject({ facts: { tol: "+0,1/-0,05", gtol: [{ symbol: "pos", value: "Ø0,2", datum: "A|B" }] } });
    expect(parseMbdLine("tolerance plocha F2 profil plochy 0,1")).toMatchObject({ facts: { gtol: [{ symbol: "prof", value: "0,1" }] } });
  });
  it("anglicky a německy dá totéž", () => {
    const cs = parseMbdLine("tolerance plocha F7 H7 rovinnost 0,02 A");
    expect(parseMbdLine("tolerance face F7 H7 flatness 0,02 A")).toEqual(cs);
    expect(parseMbdLine("toleranz fläche F7 H7 ebenheit 0,02 A")).toEqual(cs);
    expect(parseMbdLine("colors by tolerance")).toEqual(parseMbdLine("barvy podle tolerancí"));
    expect(parseMbdLine("farben nach toleranzen aus")).toEqual(parseMbdLine("barvy podle tolerancí vyp"));
    expect(parseMbdLine("farbtabelle zeile H7 #d92b2b")).toEqual(parseMbdLine("barevná tabulka řádek H7 #D92B2B"));
    expect(parseMbdLine("color table toolshop")).toEqual(parseMbdLine("barevná tabulka nástrojárna"));
  });
  it("slova příkazů z anglických a německých hlášek se přečtou stejně", () => {
    const same = (cs: string, ...l: string[]) => l.forEach((x) => expect(parseMbdLine(x), x).toEqual(parseMbdLine(cs)));
    same("barvy navrhnout", "colors propose", "farben vorschlagen");
    same("barvy potvrdit vše", "colors confirm all", "farben bestätigen alle");
    same("barvy odmítnout 2", "colors dismiss 2", "farben ablehnen 2");
    same("barvy", "colors", "farben");
    same("tolerance plocha zrušit vše", "tolerance face clear all", "toleranz fläche entfernen alle");
    same("tolerance plocha F1 dosedací základna A", "tolerance face F1 seat datum A", "toleranz fläche F1 auflage bezug A");
    same("tolerance plocha", "tolerance face list", "toleranz fläche liste");
    same("barevná tabulka obrábění", "color table machining", "farbtabelle zerspanung");
    same("barevná tabulka smazat H7", "color table delete H7", "farbtabelle löschen H7");
    same("barevná tabulka uložit firma", "color table save company", "farbtabelle speichern firma");
    same('barevná tabulka načíst "t.json"', 'color table load "t.json"', 'farbtabelle laden "t.json"');
    for (const [cs, en, de] of [["díra", "hole", "bohrung"], ["čep", "shaft", "zapfen"], ["závit", "thread", "gewinde"], ["úprava", "treatment", "behandlung"], ["obecná", "general", "allgemein"], ["dosedací", "seat", "auflage"], ["základna", "datum", "bezug"]])
      same(`barevná tabulka řádek ${cs} #112233`, `color table row ${en} #112233`, `farbtabelle zeile ${de} #112233`);
    expect(parseDrawing(["aktualisieren", "toleranzen", "alle"])).toEqual({ k: "mbd", all: true });
  });
  it("nejasný zápis je chyba, cizí příkaz projde dál", () => {
    expect(() => parseMbdLine("tolerance plocha F7")).toThrow(/chybí údaj/);
    expect(() => parseMbdLine("tolerance plocha F7 H7 g6")).toThrow(/dvakrát/);
    expect(() => parseMbdLine("tolerance plocha F7 blabla")).toThrow(/není údaj/);
    expect(() => parseMbdLine("barvy foo")).toThrow(/neznám/);
    expect(parseMbdLine("výkres tolerance Ø10 H7")).toBeNull();
    expect(parseFunctionalLine("funkční F7 H7")).toMatchObject({ kind: "mark" });
    expect(parseDrawing(["aktualizovat", "tolerance"])).toEqual({ k: "mbd" });
    expect(parseDrawing(["update", "tolerances", "all"])).toEqual({ k: "mbd", all: true });
  });
});

describe("barevná tabulka", () => {
  it("první vyhovující řádek vyhrává, bez údaje obecná, bez řádku nic", () => {
    const t = template("toolshop");
    const w = (f: Partial<Facts>) => rowOf(t, facts(f))?.when;
    expect(w({ thread: "M8-6H", tol: [{ text: "H7", side: "hole", fit: "H7" }] })).toBe("thread");
    expect(w({ tol: [{ text: "H7", side: "hole", fit: "H7" }] })).toBe("fit:H7");
    expect(w({ tol: [{ text: "H8", side: "hole", fit: "H8" }] })).toBe("fit:hole");
    expect(w({ tol: [{ text: "h6", side: "shaft", fit: "h6" }] })).toBe("fit:shaft");
    expect(w({ ra: "Ra 0,4" })).toBe("ra:0.8");
    expect(w({ ra: "Ra 3,2" })).toBe("ra"); // každá předepsaná drsnost má svůj řádek
    expect(rowOf(template("empty"), facts({ ra: "Ra 3,2" }))).toBeNull();
    expect(w({})).toBe("general");
  });
  it("konkrétní řádek se řadí před obecnější; stejná barva a cizí soubor neprojdou", () => {
    const t = setRow(setRow(template("machining"), { when: "fit:H7", color: "#112233", text: "kolíky" }), { when: "ra:0.4", color: "#445566" });
    const o = t.rows.map((r) => r.when);
    expect(o.indexOf("fit:H7")).toBeLessThan(o.indexOf("fit:hole"));
    expect(o.indexOf("ra:0.4")).toBeLessThan(o.indexOf("ra:1.6"));
    expect(o[o.length - 1]).toBe("general");
    expect(() => setRow(t, { when: "seat", color: "#112233" })).toThrow(/už má/);
    expect(() => readTable("{}", "x.json")).toThrow(/není barevná tabulka/);
    expect(() => checkTable({ rows: [{ when: "nesmysl", color: "#000000" }] })).toThrow(/neznámý význam/);
    expect(readTable(tableFile(t), "t.json").rows).toEqual(t.rows);
  });
  it("tabulka jako skript se přečte zpět ve všech jazycích", () => {
    const t = setRow(template("toolshop"), { when: "fit:g6", color: "#112233", text: "posuvné" });
    for (const l of ["cs", "en", "de"] as const) {
      let x = template("empty");
      for (const line of tableScript(t, l)) {
        const c = parseMbdLine(line);
        if (c?.op !== "table") throw new Error(line);
        if (c.act === "template") x = template(c.id);
        else if (c.act === "row") x = setRow(x, { when: c.when, color: c.color, ...(c.text ? { text: c.text } : {}) });
      }
      expect(new Map(x.rows.map((r) => [r.when, r.color]))).toEqual(new Map(t.rows.map((r) => [r.when, r.color])));
    }
  });
});
