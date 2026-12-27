/** UI26-06 a PL26-08: ikony v návodu a na stránce pro asistenty jsou z téže sady, klíče v návodu existují, tahák jde spustit. */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "@/cad/agent";
import { setLang } from "@/cad/i18n";
import { hasIconB } from "@/components/cad/icons-b";
import { CAD_ASSISTANTS } from "@/content/cad-assistants";
import { CAD_DOCS } from "@/content/cad-docs";
import { DOC_CHAPTER_ICONS, DOC_HEADING_ICONS, DOC_ROW_ICONS, headingIcon, rowIcon } from "@/content/cad-docs-icons";
import { cadAssistantsHref } from "@/content/cad-links";
import { LOCALES, href } from "@/i18n/config";

describe("ikony v návodu", () => {
  it("každá ikona je v sadě", () => {
    const all = [...Object.values(DOC_CHAPTER_ICONS), ...Object.values(DOC_HEADING_ICONS), ...Object.values(DOC_ROW_ICONS), ...LOCALES.flatMap((l) => [...CAD_ASSISTANTS[l].assistants, ...CAD_ASSISTANTS[l].cheat, ...CAD_ASSISTANTS[l].links].map((x) => x.icon))];
    expect(all.filter((n) => !hasIconB(n))).toEqual([]);
  });
  it("každá kapitola má ikonu a žádný klíč nezůstal po přejmenování nadpisu", () => {
    expect(CAD_DOCS.map((s) => s.id).filter((id) => !DOC_CHAPTER_ICONS[id])).toEqual([]);
    const blocks = CAD_DOCS.flatMap((s) => s.blocks);
    const heads = new Set(blocks.flatMap((b) => (b.t === "h3" ? [headingIcon(b.text)] : [])));
    const rows = new Set(blocks.flatMap((b) => (b.t === "table" ? b.rows.map((r) => rowIcon(r[0])) : [])));
    expect(Object.entries(DOC_HEADING_ICONS).filter(([, v]) => !heads.has(v))).toEqual([]);
    expect(Object.entries(DOC_ROW_ICONS).filter(([, v]) => !rows.has(v))).toEqual([]);
  });
});

describe("stránka pro AI asistenty", () => {
  it("adresa v odkazech CADu je stejná jako v tabulce webu", () => {
    for (const l of LOCALES) expect(cadAssistantsHref(l)).toBe(href(l, "cadAssistants"));
  });
  it("příkazy taháku se ve všech jazycích přečtou bez chyby", () => {
    for (const l of LOCALES) {
      setLang(l);
      for (const c of CAD_ASSISTANTS[l].cheat) expect(parseAgentText(c.cmd).errors, `${l}: ${c.cmd}`).toEqual([]);
    }
    setLang("cs");
  });
  it("jazyky mají stejné asistenty, kroky, příkazy a stav ověření; instalací ověřené jsou Claude Code, Codex a Gemini CLI", () => {
    const shape = (l: (typeof LOCALES)[number]) => CAD_ASSISTANTS[l].assistants.map((a) => [a.id, a.tested, a.steps.map((s) => [s.cmd, s.download])]);
    expect(shape("en")).toEqual(shape("cs"));
    expect(shape("de")).toEqual(shape("cs"));
    expect(CAD_ASSISTANTS.cs.assistants.filter((a) => a.tested === "install").map((a) => a.id)).toEqual(["claude-code", "codex", "gemini"]);
  });
});
