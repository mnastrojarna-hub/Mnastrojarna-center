/**
 * Vlna 25 a15 – plán 4a.5 „dokumentace = test“, rozšíření VS-6 (commands-examples-w25.test.ts, česky) na EN / DE a na
 * nápovědu CLI:
 *  1. hlava příkazu v anglickém a německém sloupci registru (AGENT_COMMANDS.en / .de) je příkaz, který parser zná;
 *  2. každá ukázka v publikované EN / DE dokumentaci pro agenty (tahák, režim pro agenty) se přečte bez chyby;
 *  3. nápověda CLI (`mncad help`): každý podpříkaz a každá volba `run` / `serve` z parseru je v nápovědě a každá volba
 *     z nápovědy parser přijme.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../ext/index";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { AGENT_GUIDE } from "../agent-guide";
import { parseArgs, usageText, UsageError } from "../cli/args";

const PUB = path.resolve(__dirname, "../../../public/cad");
const fold = (s: string) => s.toLowerCase().normalize("NFC");
const WORD = /^[\p{L}\d][\p{L}\d-]*$/u;
/** chyby rozboru (prázdné = přečteno a vznikla aspoň jedna operace) */
const parseErr = (e: string): string => {
  try {
    const p = parseAgentText(e);
    if (p.errors.length) return p.errors.map((x) => String((x as { message?: string }).message ?? JSON.stringify(x)).slice(0, 100)).join(" | ");
    return p.ops.length ? "" : "žádná operace";
  } catch (x) {
    return `výjimka ${String(x).slice(0, 100)}`;
  }
};
/** hlava jazyka: první varianta sloupce, jen slova (bez […], <…>, čísel) */
const langHead = (s: string): string[] => {
  const out: string[] = [];
  for (const w of s.split(/\s*(?:\/|·|,)\s*/)[0].trim().split(/\s+/)) {
    if (!WORD.test(w)) break;
    out.push(w);
  }
  return out;
};

describe("dokumentace = test: EN / DE (4a.5)", () => {
  it("1. hlava každého řádku registru v EN i DE je známý příkaz", () => {
    const bad: string[] = [];
    for (const c of AGENT_COMMANDS) {
      if (c.cmd.trim().startsWith("{")) continue; // JSON řádek nemá jazykovou hlavu
      for (const l of ["en", "de"] as const) {
        const h = langHead(c[l]);
        expect(h.length, `${l}: ${c[l]}`).toBeGreaterThan(0);
        const err = parseErr(h.join(" "));
        if (/neznámý příkaz/.test(err)) bad.push(`${l} „${h.join(" ")}“ ← ${c.cmd.slice(0, 50)}`);
      }
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  it("2. ukázky v EN / DE taháku a režimu pro agenty se přečtou bez chyby", () => {
    const heads = new Set<string>();
    for (const c of AGENT_COMMANDS) for (const l of ["en", "de"] as const) for (const alt of c[l].split(/\s*(?:\/|·|,)\s*/)) {
      const w = fold(alt.trim().split(/\s+/)[0] ?? "");
      if (WORD.test(w)) heads.add(w);
    }
    let checked = 0;
    const bad: string[] = [];
    for (const f of ["tahak.en.md", "tahak.de.md", "rezim-pro-agenty.en.md", "rezim-pro-agenty.de.md"]) {
      const t = fs.readFileSync(path.join(PUB, f), "utf8");
      const ex: string[] = [];
      for (const m of t.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) for (const l of m[1].split("\n")) if (l.trim() && !l.trim().startsWith("#")) ex.push(l.trim());
      for (const m of t.matchAll(/`([^`\n]+)`/g)) ex.push(m[1].trim());
      for (const e0 of ex) {
        if (!heads.has(fold(e0.split(/\s+/)[0]))) continue; // jen řádky, které začínají příkazem (ne cesty, volby CLI…)
        const e = e0.replace(/(?<=^|\s)([^\s|"]+)(?:\|[^\s|"]+)+(?=\s|$)/g, "$1"); // šablona a|b|c → první varianta
        checked++;
        const err = parseErr(e);
        if (err) bad.push(`${f}: ${e} :: ${err}`);
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(bad, bad.join("\n")).toEqual([]);
  });
});

describe("dokumentace = test: nápověda CLI (4a.5)", () => {
  const src = fs.readFileSync(path.resolve(__dirname, "../cli/args.ts"), "utf8");
  const help = usageText();
  const specKeys = (name: string): string[] => {
    const m = new RegExp(`const ${name}: Record<string, Spec> = \\{([\\s\\S]*?)\\n\\};`).exec(src);
    expect(m, name).not.toBeNull();
    return [...m![1].matchAll(/^\s*"?([a-z][a-z-]*)"?:\s*\{/gm)].map((x) => x[1]);
  };

  it("každý podpříkaz parseru je v nápovědě s ukázkou `mncad <příkaz>`", () => {
    const cmds = [...new Set([...src.matchAll(/if \(cmd === "([a-z]+)"/g)].map((m) => m[1]))]; // první (kanonický) název podpříkazu
    expect(cmds).toEqual(expect.arrayContaining(["run", "serve", "report", "start", "selftest", "version"]));
    for (const c of cmds) expect(help, `mncad ${c}`).toMatch(new RegExp(`mncad ${c}\\b`));
  });

  it("každá volba run / serve z parseru je v nápovědě a každá volba z nápovědy projde parserem", () => {
    const runLines = help.split("\n").filter((l, i, a) => /^\s+mncad run\b/.test(l) || (/^\s{12}\[/.test(l) && a.slice(0, i).reverse().find((x) => /^\s+mncad /.test(x))?.includes("mncad run")));
    const serveLines = help.split("\n").filter((l, i, a) => /^\s+mncad serve\b/.test(l) || (/^\s{14}\[/.test(l) && a.slice(0, i).reverse().find((x) => /^\s+mncad /.test(x))?.includes("mncad serve")));
    const opts = (ls: string[]) => [...new Set(ls.join(" ").match(/--[a-z][a-z-]*/g) ?? [])].map((o) => o.slice(2));
    const runHelp = opts(runLines);
    const serveHelp = opts(serveLines);
    // majitel 28. 12. 2026: hlášení nejde vypnout – `--no-report` se kvůli starým skriptům jen přijme a nápověda ho nenabízí
    expect(help).not.toContain("--no-report");
    const spec = (name: string) => specKeys(name).filter((k) => k !== "no-report");
    for (const k of spec("RUN_SPEC")) expect(runHelp, `run --${k} chybí v nápovědě`).toContain(k);
    for (const k of spec("SERVE_SPEC")) expect(serveHelp, `serve --${k} chybí v nápovědě`).toContain(k);
    const sample: Record<string, string> = { out: "o", formats: "step", "share-days": "3", "share-store": "off", doc: "D", open: "a.mncad", files: "f", resume: "s.mncad-ws", budget: "2048", lang: "en", timeout: "30", "max-mem": "512", live: "ABCDEFGHJK", "live-name": "Agent", "live-tab": "Díl", port: "8787", host: "127.0.0.1", "token-file": "t", jobs: "1", "allow-host": "a", "idle-timeout": "60" };
    const tryArgs = (base: string[], k: string): boolean => {
      for (const v of [[], [sample[k] ?? "1"]]) {
        try {
          parseArgs([...base, `--${k}`, ...v]);
          return true;
        } catch (e) {
          if (!(e instanceof UsageError)) throw e;
        }
      }
      return false;
    };
    for (const k of runHelp) expect(tryArgs(["run", "s.txt"], k), `run --${k}`).toBe(true);
    for (const k of serveHelp.filter((x) => x !== "allow-remote" && x !== "allow-host")) expect(tryArgs(["serve"], k), `serve --${k}`).toBe(true);
    expect(tryArgs(["serve", "--allow-host", "a"], "allow-remote")).toBe(true);
  });
});
