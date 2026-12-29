/**
 * Vlna 25 (VS-5): chyba vede k opravě. Každý kód registru (engine/codes.ts) má v CODE_ADVICE neprázdnou radu (proč a
 * oprava uvnitř MCADu) a kapitolu návodu, která v AGENT_GUIDE existuje; rada se překládá do en / de. Řádek `?` hlavičky
 * stavu nese kód, radu a kapitolu (engine/agent-header.ts).
 */
import { afterEach, describe, expect, it } from "vitest";
import { guideChapter } from "../job-start";
import { setLang, tr } from "../i18n";
import { CODES } from "./codes";
import { adviceFor, CH, CODE_ADVICE } from "./code-advice";

afterEach(() => setLang("cs"));

describe("rada ke každému kódu (VS-5)", () => {
  it("žádný kód bez rady; rada má aspoň 20 znaků; kapitola v návodu existuje", () => {
    const empty: string[] = [];
    for (const c of CODES) {
      const a = (CODE_ADVICE as Record<string, { fix: string; ch: keyof typeof CH } | undefined>)[c.code];
      if (!a || a.fix.trim().length < 20) empty.push(c.code);
    }
    expect(empty, "kódy bez rady").toEqual([]);
    for (const [k, title] of Object.entries(CH)) expect(guideChapter(title), `kapitola ${k}: ${title}`).not.toBeNull();
    expect(Object.keys(CODE_ADVICE).sort()).toEqual(CODES.map((c) => c.code).sort());
  });
  it("adviceFor: rada + kapitola, neznámý kód = null", () => {
    expect(adviceFor("job.none")).toMatchObject({ chapter: "Zakázka a hlavička stavu" });
    expect(adviceFor("parse.error")?.fix).toMatch(/\S/);
    expect(adviceFor("value")).toBeNull();
    expect(adviceFor(undefined)).toBeNull();
  });
  it.each(["en", "de"] as const)("%s: každá rada má překlad", (lang) => {
    setLang(lang);
    const missing = [...new Set(Object.values(CODE_ADVICE).map((a) => a.fix))].filter((f) => tr(f) === f);
    expect(missing, `rady bez překladu (${lang})`).toEqual([]);
  });
});
