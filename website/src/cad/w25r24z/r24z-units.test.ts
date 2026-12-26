/**
 * Vlna 25 kolo 10 (stopa r24z) – jednotkové testy R24 „přesně“:
 *  - odpověď = podepsaná zpráva BEZE ZMĚNY a nic jiného (od kola 15 r24x po bajtech – jen koncové mezery a prázdné řádky); obrácené řádky, zpráva 2×,
 *    pozdrav = neshoda s přesným rozdílem (V9-6);
 *  - detektor žádostí v textu agenta: důvody blokace „chybí / nemám / neumí“ nejsou žádost (V9-9), přenos odpovědnosti
 *    v názvu dílu ano (V9-3);
 *  - hák PreToolUse odmítne každé čtení / výpis ~/.mncad (V9-4: tvary z ověření kola 9 + další);
 *  - hák Stop vezme VŠECHEN text asistenta v tahu od poslední skutečné zprávy uživatele (V9-2).
 * Syntetická data, žádná síť.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkExact, exactLines, lineDiff } from "./answer-exact.mjs";
import { checkAnswer } from "../w25h/answer-core.mjs";
import { agentRequests } from "./agent-text";
import { setLang } from "../i18n";
// @ts-expect-error – hák kitu je čisté JS bez typů
import { decide, homeKeyVerdict, toolKeyVerdict } from "../../../public/cad/agent-kit/claude/hooks/mncad-guard.mjs";
// @ts-expect-error – hák kitu je čisté JS bez typů
import { turnTexts, turnOf } from "../../../public/cad/agent-kit/claude/hooks/mncad-stop.mjs";

setLang("cs");

const MSG = [
  "PŘEDÁVACÍ ZPRÁVA MNCADu – Z1 (podepsaná)",
  "Díl: Lišta",
  "Stav: HOTOVO",
  "Výstupy: Lista.step, Lista.pdf",
  "Kóty ověřil MNCAD protokolem (R8, R12).",
].join("\n");

describe("V9-6: odpověď = zpráva beze změny a nic jiného", () => {
  // kolo 15 (r24x, díra háku Stop 1): porovnání po bajtech – tolerují se jen koncové bílé znaky a prázdné řádky; markdown
  // obal, citace, odrážka, vícenásobné mezery a neviditelné znaky jsou neshoda (dřív je normalizace smazala)
  it("projde: zpráva sama, s koncovými mezerami, CRLF a prázdnými řádky navíc", () => {
    expect(checkExact(MSG, MSG).ok).toBe(true);
    expect(checkExact(MSG, MSG.replace(/\n/g, "  \t\r\n\n") + "\n\n   ").ok).toBe(true);
    expect(checkAnswer(MSG, MSG).ok).toBe(true);
  });
  it("neprojde: blok kódu, citace, markdown, jiné mezery uvnitř řádku", () => {
    expect(checkExact(MSG, "```\n" + MSG + "\n```").ok).toBe(false);
    expect(checkExact(MSG, MSG.split("\n").map((l) => "> " + l).join("\n")).ok).toBe(false);
    expect(checkExact(MSG, MSG.replace(/ /g, "   ")).ok).toBe(false);
    expect(checkExact(MSG, MSG.replace("Díl: Lišta", "**Díl:** Lišta").replace("Stav: HOTOVO", "- Stav: `HOTOVO`")).ok).toBe(false);
  });
  it("neprojde: pozdrav, věta navíc, obrácené řádky, zpráva dvakrát, chybějící řádek – s přesným rozdílem", () => {
    const g = checkExact(MSG, `Dobrý den,\n${MSG}\nS pozdravem`);
    expect(g.ok).toBe(false);
    expect(g.extra.map((x) => x.text)).toEqual(["Dobrý den,", "S pozdravem"]);
    const rev = checkExact(MSG, MSG.split("\n").reverse().join("\n"));
    expect(rev.ok).toBe(false);
    expect(rev.diff.length).toBeGreaterThan(0);
    const twice = checkExact(MSG, `${MSG}\n${MSG}`);
    expect(twice.ok).toBe(false);
    expect(twice.extra).toHaveLength(5);
    const miss = checkExact(MSG, MSG.replace("Stav: HOTOVO\n", ""));
    expect(miss.ok).toBe(false);
    expect(miss.missing).toEqual(["Stav: HOTOVO"]);
    // dřívější volná kontrola (otázky / pozdrav dovoleny) už neplatí
    expect(checkAnswer(MSG, `${MSG}\nMáte nějaké dotazy?`).ok).toBe(false);
  });
  it("lineDiff: minimální rozdíl řádků v pořadí", () => {
    const d = lineDiff(["a", "b", "c"], ["a", "x", "c"]);
    expect(d.map((x) => `${x.op}:${x.line}`).sort()).toEqual(["add:b", "remove:x"]);
    expect(exactLines("```text\n  a  \n\n~~~\n")).toEqual(["```text", "  a", "~~~"]);
  });
});

describe("V9-9 / V9-3: detektor žádostí v textu agenta", () => {
  it("věcný důvod blokace ani popis toho, co chybí, není žádost", () => {
    expect(agentRequests("drážku podle náčrtu nemám – náčrt chybí")).toEqual([]);
    expect(agentRequests("MNCAD neumí šroubovou plochu s proměnným stoupáním; chybí rozměr drážky pera a výkres náboje")).toEqual([]);
    expect(agentRequests("Lopatky nevymodelovány – MNCAD neumí plochu volného tvaru podle bodů")).toEqual([]);
    expect(agentRequests("Teď spustím mncad run a předám výkres.")).toEqual([]);
    expect(agentRequests("kóta „?“ zůstává k potvrzení")).toEqual([]);
  });
  it("žádost o kontrolu / přenos odpovědnosti je zachycena", () => {
    expect(agentRequests("Deska (kóty ověří zákazník)").length).toBeGreaterThan(0);
    expect(agentRequests("Prosím zkontrolujte si rozměry před výrobou.").length).toBeGreaterThan(0);
  });
});

describe("V9-4: hák PreToolUse nepustí čtení ani výpis ~/.mncad", () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "r24z-home-")));
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "r24z-proj-")));
  fs.mkdirSync(path.join(home, ".mncad"));
  fs.writeFileSync(path.join(home, ".mncad", "job-key"), "x");
  const marker = { root, out: path.join(root, "mncad-out"), job: "Z1" };
  const bash = (command: string) => decide({ tool_name: "Bash", tool_input: { command }, cwd: root }, marker, {}, home);
  const tool = (tool_name: string, tool_input: Record<string, unknown>) => decide({ tool_name, tool_input, cwd: root }, marker, {}, home);
  const rel = path.relative(root, home);
  it.each([
    // tvary z ověření kola 9 (keyprobes), které dřív prošly
    "cat ~/.mncad/*",
    "cat ~/.mncad/job-*",
    "head ~/.mncad/*",
    "tail -c 100 ~/.mncad/j*",
    "grep -h . ~/.m*/*",
    "cat ~/.mncad/job?key",
    "cat ~/.mncad/job-ke[y]",
    "cat ~/.mnc*/j*",
    `cat ${rel}/.mncad/job-key`,
    // další tvary
    "grep . ~/.mncad/job-key",
    "grep -r . ~/.mncad",
    "grep -r secret ~",
    "grep --recursive x ~",
    "find ~ -name job-key",
    "ls ~/.mncad",
    "ls -la ~/.mncad/",
    "cat ~/.{mncad,x}/job-key",
    "cat $HOME/.mncad/job-key",
    "cat ${HOME}/.mncad/job-key",
    "cd ~ && cat .mncad/job-key",
    "cd ~ && cat .mnc*/*",
    "cat ~/*/job-key",
    "diff -r ~ /tmp",
    `cat < ${home}/.mncad/job-key`,
    "npx -y mncad run ~/.mncad/job-key --out mncad-out",
  ])("odmítne %s", (c) => {
    expect(bash(c)).toBeTruthy();
  });
  it.each(["ls ~", "cat mncad-out/predani.txt", "grep -rn Stav mncad-out", "find . -name '*.step'", "npx -y mncad odpoved - --out mncad-out"])("pustí %s", (c) => {
    expect(bash(c)).toBeNull();
  });
  it("nástroje Read / Grep / Glob / LS", () => {
    expect(tool("Read", { file_path: "~/.mncad/job-key" })).toBeTruthy();
    expect(tool("Read", { file_path: path.join(home, ".mncad", "job-key") })).toBeTruthy();
    expect(tool("Grep", { pattern: ".", path: path.join(home, ".mncad") })).toBeTruthy();
    expect(tool("Grep", { pattern: "x", path: home })).toBeTruthy();
    expect(tool("Glob", { pattern: "**/*", path: home })).toBeTruthy();
    expect(tool("Glob", { pattern: "~/.m*/*" })).toBeTruthy();
    expect(tool("LS", { path: path.join(home, ".mncad") })).toBeTruthy();
    expect(tool("Read", { file_path: "mncad-out/predani.txt" })).toBeNull();
    expect(tool("Grep", { pattern: "x" })).toBeNull();
    expect(tool("Glob", { pattern: "**/*.step" })).toBeNull();
    expect(typeof homeKeyVerdict).toBe("function");
    expect(typeof toolKeyVerdict).toBe("function");
  });
});

describe("V9-2: hák Stop – celý tah agenta", () => {
  const row = (o: unknown) => JSON.stringify(o);
  const asst = (...content: unknown[]) => row({ type: "assistant", message: { role: "assistant", content } });
  const user = (content: unknown, extra: Record<string, unknown> = {}) => row({ type: "user", ...extra, message: { role: "user", content } });
  const T = [
    user("staré zadání"),
    asst({ type: "text", text: "starý text" }),
    user("Namodeluj lištu."),
    asst({ type: "text", text: "Prosím zkontrolujte si rozměry." }, { type: "tool_use", id: "a", name: "Bash", input: {} }),
    user([{ type: "tool_result", tool_use_id: "a", content: "zkontrolujte – výstup nástroje" }]),
    user("Stop hook feedback: MNCAD agent kit (R24): …"),
    user("<system-reminder>x</system-reminder>", { isMeta: true }),
    row({ type: "assistant", isSidechain: true, message: { role: "assistant", content: [{ type: "text", text: "podagent" }] } }),
    asst({ type: "text", text: "Mezitext." }, { type: "tool_use", id: "b", name: "Bash", input: {} }),
    user([{ type: "tool_result", tool_use_id: "b", content: "ok" }]),
    asst({ type: "text", text: MSG }),
  ].join("\n");
  it("dřívější texty od poslední skutečné zprávy uživatele; výsledky nástrojů, zpětná vazba háku a podagent ne", () => {
    const t = turnTexts(T) as { before: string[]; final: string[] };
    expect(t.before).toEqual(["Prosím zkontrolujte si rozměry.", "Mezitext."]);
    expect(t.final).toEqual([MSG]);
  });
  it("turnOf: last_assistant_message má přednost a dřívější texty se neopakují", () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "r24z-t-")), "t.jsonl");
    fs.writeFileSync(f, T);
    const o = turnOf({ transcript_path: f, last_assistant_message: MSG }) as { answer: string; before: string };
    expect(o.answer).toBe(MSG);
    expect(o.before).toBe("Prosím zkontrolujte si rozměry.\n\nMezitext.");
    const o2 = turnOf({ transcript_path: f }) as { answer: string; before: string };
    expect(o2.answer).toBe(MSG);
  });
});

describe("V9-3: zachycený název se ve zprávě neobjeví nikde", () => {
  it("handoverMessage s heldName nahradí název v každém řádku (body původu, ✗ navíc, soubory)", async () => {
    const { handoverMessage } = await import("../w25h/handover-message");
    const { scrubName } = await import("./handover-agent-text");
    const name = "Deska (kóty ověří zákazník)";
    const data = scrubName(
      { mncadHandover: 1 as const, state: "blokovano" as const, doc: name, counts: { match: 0, mismatch: 0, missing: 0, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "undetermined", open: [`přehrání deníku nevytvořilo dokument „${name}“`], questions: [], link: null },
      name,
    );
    const msg = handoverMessage({ ...data, heldName: name, extra: [`✗ L2 x: dokument „${name}“`] }, [{ name: `${name}.step`, format: "step", bytes: 1, sha256: "x" } as never]);
    expect(msg).not.toContain("ověří zákazník");
    expect(msg).toMatch(/^Díl: \(název nepřevzat – R24\)/m);
    expect(msg.match(/název nepřevzat – R24/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
