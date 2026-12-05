/**
 * Vlna 24, kolo 6, stopa tc2 – hledání v nápovědě (bez jádra):
 *  * R4O2-12: `help search 2d modes` (EN) a `hilfe suchen 2d modi` (DE) najdou `2d režimy · dsettings (DS)` mezi prvními
 *    třemi výsledky stejně jako česky `nápověda hledat 2d režimy` (glosář help/glossary.ts – skupina režim / mode / modus).
 */
import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { searchSections } from "../help/answer";

afterEach(() => setLang("cs"));

const top = (q: string, lang: "cs" | "en" | "de", n = 3) => {
  setLang(lang);
  return searchSections(q, lang)
    .slice(0, n)
    .map((s) => s.chunk.cmds.join(" · "));
};

describe("R4O2-12: hledání v nápovědě EN/DE najde 2d režimy", () => {
  it.each([
    ["nápověda hledat 2d režimy", "2d režimy", "cs"],
    ["help search 2d modes", "2d modes", "en"],
    ["hilfe suchen 2d modi", "2d modi", "de"],
  ] as const)("%s → režimy · dsettings mezi prvními třemi", (_label, q, lang) => {
    expect(top(q, lang).some((c) => /dsettings/.test(c))).toBe(true);
  });
});
