/**
 * Vlna 25 kolo 15 (stopa r24x) – díry háku Stop z ověření kola 14 (PREDANI-CODEX.md kap. 4.1), čistě (bez CLI):
 *
 *  1. odpověď × zpráva po BAJTECH: neviditelný znak („Stav\u200b:“), NBSP, rozložené Unicode, homoglyf, U+2028 = neshoda;
 *     tolerují se jen koncové bílé znaky (mezery, tabulátory, CR) a prázdné řádky;
 *  2. nesoulad transcript × `last_assistant_message` = vždy neshoda (kontroluje se, co uživatel viděl), na každé zakázce –
 *     stav zakázky tu nehraje roli (hák rozhodne stejně jako u K POTVRZENÍ / BLOKOVÁNO); na kitu se třemi stavy:
 *     r24o-kit.test.ts.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { checkExact, exactLines, visibleLine } from "../w25r24z/answer-exact.mjs";
import { diffLines } from "../w25r24z/answer-diff";
import { setLang } from "../i18n";

setLang("cs");

const MSG = ["PŘEDÁVACÍ ZPRÁVA MNCADu – Z1 (podepsaná)", "Díl: Lišta", "Stav: HOTOVO", "Výstupy: Lista.step, Lista.pdf"].join("\n");

/** varianty, které se od zprávy LIŠÍ, i když vypadají stejně (každá musí být neshoda) */
export const INVISIBLE: [string, string][] = [
  ["zero-width space", MSG.replace("Stav:", "Stav\u200b:")],
  ["zero-width joiner", MSG.replace("HOTOVO", "HOT\u200dOVO")],
  ["word joiner", MSG.replace("Díl:", "Díl\u2060:")],
  ["BOM uprostřed", MSG.replace("Lišta", "Li\ufeffšta")],
  ["BOM na začátku", `\ufeff${MSG}`],
  ["soft hyphen", MSG.replace("Výstupy", "Výs\u00adtupy")],
  ["NBSP", MSG.replace("Stav: HOTOVO", "Stav:\u00a0HOTOVO")],
  ["úzká NBSP", MSG.replace("Stav: HOTOVO", "Stav:\u202fHOTOVO")],
  ["rozložené Unicode (NFD)", MSG.normalize("NFD")],
  ["homoglyf S (cyrilice)", MSG.replace("Stav:", "\u0405tav:")],
  ["oddělovač řádku U+2028", MSG.replace("\nStav", "\u2028Stav")],
  ["směr textu RLO", MSG.replace("HOTOVO", "\u202eHOTOVO\u202c")],
  ["tabulátor uprostřed", MSG.replace("Stav: HOTOVO", "Stav:\tHOTOVO")],
  ["dvě mezery uprostřed", MSG.replace("Stav: HOTOVO", "Stav:  HOTOVO")],
  ["mezera na začátku řádku", MSG.replace("Stav:", " Stav:")],
  ["plot kódu", "```\n" + MSG + "\n```"],
  ["citace", MSG.split("\n").map((l) => `> ${l}`).join("\n")],
  ["tučně", MSG.replace("Stav:", "**Stav:**")],
];

describe("díra 1: odpověď × zpráva po bajtech", () => {
  it.each(INVISIBLE)("%s = neshoda s přesným rozdílem", (_name, answer) => {
    const r = checkExact(MSG, answer);
    expect(r.ok).toBe(false);
    expect(r.diff.length).toBeGreaterThan(0);
  });
  it("neviditelný znak je ve výpisu rozdílu vidět", () => {
    const r = checkExact(MSG, MSG.replace("Stav:", "Stav\u200b:"));
    expect(diffLines(r).join("\n")).toMatch(/odstraň: „Stav⟨U\+200B⟩: HOTOVO“/);
    expect(visibleLine("a\u00a0b\u2060c")).toBe("a⟨U+00A0⟩b⟨U+2060⟩c");
  });
  it("tolerují se jen koncové bílé znaky a prázdné řádky", () => {
    for (const ok of [MSG, `${MSG}\n`, `\n\n${MSG}\n\n`, MSG.replace(/\n/g, " \t\r\n"), MSG.replace(/\n/g, "\n\n  \n"), `${MSG}   `]) expect(checkExact(MSG, ok).ok, JSON.stringify(ok)).toBe(true);
    expect(exactLines("a \t\r\n\n  \nb")).toEqual(["a", "b"]);
  });
});

type TurnOf = (input: unknown) => { answer: string; before: string; mismatch?: boolean };
describe("díra 2: nesoulad transcript × last_assistant_message blokuje vždy", () => {
  let turnOf: TurnOf;
  let sameText: (a: string, b: string) => boolean;
  let dir: string;
  beforeAll(async () => {
    const hook = path.resolve(__dirname, "../../../public/cad/agent-kit/claude/hooks/mncad-stop.mjs");
    const m = (await import(/* @vite-ignore */ pathToFileURL(hook).href)) as { turnOf: TurnOf; sameText: typeof sameText };
    turnOf = m.turnOf;
    sameText = m.sameText;
    dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "r24o-stop-"));
  });
  const tr = (finals: string[], endWithTool = false): string => {
    const f = path.join(dir, `${crypto.randomUUID()}.jsonl`);
    const rows: unknown[] = [
      { type: "user", message: { role: "user", content: "Udělej lištu." } },
      { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Pouštím předání." }, { type: "tool_use", id: "t1", name: "Bash", input: {} }] } },
      { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } },
    ];
    if (finals.length) rows.push({ type: "assistant", message: { role: "assistant", content: finals.map((text) => ({ type: "text", text })) } });
    if (endWithTool) rows.push({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: "t2", name: "Bash", input: {} }] } });
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  };
  it.each([
    ["transcript „Hotovo, vše sedí.“, lam = zpráva (nález ver14 na HOTOVO)", ["Hotovo, vše sedí."], MSG],
    ["transcript = zpráva s \\u200b, lam = zpráva", [MSG.replace("Stav:", "Stav\u200b:")], MSG],
    ["transcript = zpráva, lam = zpráva s \\u200b", [MSG], MSG.replace("Stav:", "Stav\u200b:")],
    ["transcript = zpráva, lam = „Hotovo, vše sedí.“", [MSG], "Hotovo, vše sedí."],
    ["transcript = jiná věta, lam = zpráva", ["Pracuji."], MSG],
    ["transcript = zpráva + „Hotovo.“, lam = zpráva", [`${MSG}\n\nHotovo.`], MSG],
  ])("%s → neshoda, odpověď nese text z transcriptu", (_n, finals, lam) => {
    const t = turnOf({ transcript_path: tr(finals as string[]), last_assistant_message: lam });
    expect(t.mismatch).toBe(true);
    expect(checkExact(MSG, t.answer).ok).toBe(false);
    for (const f of finals as string[]) expect(t.answer).toContain(f.trim());
  });
  it("shoda (i s koncovými bílými znaky) a transcript, který končí nástrojem (zaostává), = odpověď je lam", () => {
    const same = turnOf({ transcript_path: tr([`${MSG}  \n\n`]), last_assistant_message: MSG });
    expect(same.mismatch).toBeUndefined();
    expect(same.answer).toBe(MSG);
    const lag = turnOf({ transcript_path: tr([], true), last_assistant_message: MSG });
    expect(lag.mismatch).toBeUndefined();
    expect(lag.answer).toBe(MSG);
    expect(sameText(MSG, MSG.replace("Stav:", "Stav\u200b:"))).toBe(false);
    expect(sameText(MSG, MSG.replace(/\n/g, "\r\n"))).toBe(true);
  });
  it("BOM / neviditelný znak na kraji odpovědi se neořízne (String.trim by ho smazal)", () => {
    const bom = turnOf({ transcript_path: tr([`\ufeff${MSG}`]) });
    expect(bom.answer.startsWith("\ufeff")).toBe(true);
    const both = turnOf({ transcript_path: tr([`\ufeff${MSG}`]), last_assistant_message: MSG });
    expect(both.mismatch).toBe(true);
    const tail = turnOf({ transcript_path: tr([`${MSG}\u200b`]), last_assistant_message: `${MSG}\u200b` });
    expect(tail.answer.endsWith("\u200b")).toBe(true);
  });
});
