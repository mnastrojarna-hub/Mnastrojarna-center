/**
 * Vlna 26 (Q26-14): ✗ job.active vznikalo, když agent zakládal další zakázku tam, kde už jedna běží (značka zakázky
 * v pracovní složce, výstupy v jedné `--out`). Rada říkala jen „pokračuj / zakázka konec“ – přitom zakázku agenta v CLI
 * ukončí jen člověk. Teď: jedna zakázka na jednu pracovní a výstupní složku (`--out`). Rada jmenuje jen příkazy
 * a přepínače, které parser přijme.
 */
import { afterEach, describe, expect, it } from "vitest";
import { AGENT_COMMANDS } from "../agent";
import { parseArgs } from "../cli/args";
import { adviceFor } from "../engine/code-advice";
import { setLang } from "../i18n";

afterEach(() => setLang("cs"));

describe("Q26-14 – rada u ✗ job.active", () => {
  it("říká „jedna zakázka na --out“ a jmenuje jen existující příkazy", () => {
    const fix = adviceFor("job.active")!.fix;
    expect(fix).toMatch(/jedna zakázka na jednu pracovní a výstupní složku \(--out\)/);
    expect(fix).toContain("--out");
    // textové příkazy z rady jsou v seznamu příkazů
    const cmds = AGENT_COMMANDS.map((c) => c.cmd).join("\n");
    for (const c of ["zakázka stav", "zakázka konec"]) {
      expect(fix).toContain(c);
      expect(cmds).toContain(c);
    }
    // příkaz CLI z rady parser přijme i s přepínačem --out
    expect(fix).toContain("mncad start");
    expect(parseArgs(["start", "model", "Deska", "--out", "slozka-b"])).toMatchObject({ cmd: "start", out: "slozka-b" });
    // zakázku agenta v CLI ukončuje člověk: mncad end
    expect(fix).toContain("mncad end");
    expect(parseArgs(["end"])).toMatchObject({ cmd: "end" });
  });

  it.each(["en", "de"] as const)("%s: rada je přeložená a přepínač --out v ní zůstal", (lang) => {
    setLang("cs");
    const cs = adviceFor("job.active")!.fix;
    setLang(lang);
    const t = adviceFor("job.active")!.fix;
    expect(t).not.toBe(cs);
    expect(t).toContain("--out");
    expect(t).toContain("mncad start");
  });
});
