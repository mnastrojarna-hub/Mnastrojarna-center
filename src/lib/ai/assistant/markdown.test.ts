import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "./markdown";

describe("markdown odpovědí asistenta", () => {
  it("tabulka s číselným sloupcem doprava, odstavec a seznam", () => {
    const b = parseMarkdown("**Po splatnosti: 2 603 872 Kč**\n\n| Faktura | Zákazník | Zbývá |\n|---|---|---:|\n| FV-2026-064 | ExperBuy | 307 098 Kč |\n| FV-2026-049 | Hitachi | 56 386 Kč |\n\nCelkem 2 faktury.\n- první\n- druhá");
    expect(b.map((x) => x.type)).toEqual(["p", "table", "p", "ul"]);
    const t = b[1];
    expect(t.type === "table" && t.head).toEqual(["Faktura", "Zákazník", "Zbývá"]);
    expect(t.type === "table" && t.rows).toHaveLength(2);
    expect(t.type === "table" && t.align).toEqual(["left", "left", "right"]);
    expect(b[3]).toEqual({ type: "ul", items: ["první", "druhá"] });
  });
  it("nadpis, číslovaný seznam, kód", () => {
    const b = parseMarkdown("## Přehled\n1. jedna\n2) dvě\n```\nselect 1\n```");
    expect(b).toEqual([{ type: "h", level: 2, text: "Přehled" }, { type: "ol", items: ["jedna", "dvě"] }, { type: "code", text: "select 1" }]);
  });
  it("svislítko bez oddělovače není tabulka", () => {
    expect(parseMarkdown("| a | b |")[0].type).toBe("p");
  });
  it("inline", () => {
    expect(parseInline("Dluh **1 000 Kč** u `FV-1` a *pozor*")).toEqual([
      { text: "Dluh " }, { text: "1 000 Kč", bold: true }, { text: " u " }, { text: "FV-1", code: true }, { text: " a " }, { text: "pozor", italic: true },
    ]);
  });
});
