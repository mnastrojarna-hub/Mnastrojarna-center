/**
 * Vlna 24, kolo 3 – integrace, souhra (4) / R14: pravidla výkresu R8–R22 jsou v návodu pro AI (přehled s kódy hlášek),
 * v taháku (odkaz na hledání) a v nápovědě CLI (`mncad help commands` = AGENT_COMMANDS, `mncad help guide` = návod);
 * hledání „pravidla výkresu“ (EN / DE) najde přehled jako první.
 */
import { afterAll, describe, expect, it } from "vitest";
import { AGENT_COMMANDS } from "../agent";
import { AGENT_CHEATSHEET } from "../agent-cheatsheet";
import { AGENT_GUIDE } from "../agent-guide";
import { searchSections } from "../help/answer";
import { setLang } from "../i18n";

const RULES = ["R8", "R9", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R18", "R19", "R20", "R21", "R22"];
const overview = () => {
  const i = AGENT_GUIDE.indexOf("### Pravidla výkresu pro agenty R8–R22 – přehled");
  expect(i).toBeGreaterThan(0);
  return AGENT_GUIDE.slice(i, AGENT_GUIDE.indexOf("\n### ", i + 10));
};

describe("R14 – pravidla R8–R22 v návodu, taháku a nápovědě CLI", () => {
  afterAll(() => setLang("cs"));
  it("návod: přehled má řádek každého pravidla R8–R22 s kódem hlášky nebo postupem", () => {
    const o = overview();
    for (const r of RULES) expect(o, r).toMatch(new RegExp(`^\\| ${r} \\|`, "m"));
    for (const code of ["drawing.dims-incomplete", "drawing.title-tolerances-missing", "drawing.ref-unverified", "drawing.outdated", "drawing.arc-center", "drawing.dim-chain-closed", "drawing.output-mismatch", "share.stale", "drawing.output-working", "drawing.asm-incomplete"]) expect(o).toContain(code);
    // R22: tabulka ozubení je zapnutá sama a leží vpravo nahoře (ne „nad razítkem“)
    expect(AGENT_GUIDE).toMatch(/\*\*Na výkres \(R22\):\*\* tabulka ozubení je u listu\s+dílu s ozubeným kolem \*\*zapnutá sama\*\*/);
    expect(AGENT_GUIDE).toMatch(/\*\*pravém horním rohu\*\*/);
  });
  it("tahák (cs / en / de) odkazuje na pravidla R8–R22 a vejde se do 5 kB", () => {
    for (const lang of ["cs", "en", "de"] as const) {
      expect(AGENT_CHEATSHEET[lang], lang).toContain("(R8–R22)");
      expect(new TextEncoder().encode(AGENT_CHEATSHEET[lang]).length, lang).toBeLessThanOrEqual(5120);
    }
  });
  it("nápověda CLI (AGENT_COMMANDS): pravidla R8–R22, výkres ověřit výstup, předloha soupis / kontrolní výkres / protokol", () => {
    const all = AGENT_COMMANDS.map((c) => `${c.cmd} ${c.desc}`).join("\n");
    for (const r of RULES) expect(all, r).toMatch(new RegExp(`\\b${r}\\b`));
    for (const cmd of ["výkres dokótovat", "výkres kontrola úplnosti", "výkres přepočítat", "výkres ověřit výstup", "předloha soupis", "předloha kontrolní výkres", "předloha protokol", "výkres upravit <id> pomocná=ano|ne", "výkres značka středu", "sestava vazby přepočítat", "měřit pomocné"]) expect(all, cmd).toContain(cmd);
  });
  it("hledání „pravidla výkresu“ najde pravidla R8–R22 jako první (cs / en / de)", () => {
    for (const [lang, q] of [["cs", "pravidla výkresu"], ["en", "drawing rules"], ["de", "zeichnungsregeln"]] as const) {
      setLang(lang);
      const hits = searchSections(q, lang);
      // první zásah: řádek tabulky příkazů „nápověda hledat pravidla výkresu (R8–R22)“ (titulek prázdný, R8–R22 v `cmds`/`text`) nebo oddíl přehledu
      const hasRules = (h: (typeof hits)[number]) => /R8–R22/.test(h.chunk.title) || /R8–R22/.test(h.chunk.text) || h.chunk.cmds.some((c) => /R8–R22/.test(c));
      const list = hits.slice(0, 6).map((h) => `${h.chunk.src}:${h.chunk.title}|${h.chunk.text.slice(0, 50)}`).join(" ‖ ");
      expect(!!hits[0] && hasRules(hits[0]), `${lang}: ${q} → ${list}`).toBe(true);
      // oddíl přehledu v návodu (návod je česky, angličtina se na něj dostane přes glosář) je mezi prvními šesti zásahy;
      // německé složené slovo „Zeichnungsregeln“ glosář nerozkládá – tam vede řádek tabulky příkazů (R8–R22)
      if (lang !== "de") expect(hits.slice(0, 6).some((h) => /R8–R22/.test(h.chunk.title)), `${lang}: ${list}`).toBe(true);
    }
  });
});
