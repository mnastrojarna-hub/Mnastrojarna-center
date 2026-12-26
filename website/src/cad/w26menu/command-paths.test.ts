/**
 * Vlna 26, AU26-06: co jde textem, jde i klikem. Každá hlava textového příkazu (inventář A18 z AGENT_COMMANDS) má ověřitelnou
 * cestu v menu, nebo zdůvodněnou výjimku. Příkazy z oddílu B auditu 26 mají skutečné tlačítko panelu Zakázka a předání.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { commandHeads, guiControls } from "../w25a18/inventory";
import { CLI_ONLY_WAIT, COMMAND_PATHS, EXPECTED_ELSEWHERE } from "./command-paths";

const DIR = path.resolve(__dirname, "../../components/cad");
const src = new Map<string, string>();
const read = (f: string) => src.get(f) ?? (src.set(f, fs.existsSync(path.join(DIR, f)) ? fs.readFileSync(path.join(DIR, f), "utf8") : ""), src.get(f)!);

describe("AU26-06: textový příkaz ↔ klikací menu", () => {
  const heads = [...commandHeads().keys()];
  it("každý textový příkaz má cestu v menu nebo výjimku (nový příkaz → doplňte command-paths.ts)", () => {
    expect(heads.filter((h) => !COMMAND_PATHS.has(h))).toEqual([]);
    expect([...COMMAND_PATHS.keys()].filter((h) => !heads.includes(h)), "řádek bez příkazu").toEqual([]);
  });
  it("cesta skutečně existuje: tlačítko je ve výčtu, text panelu ve zdroji, výjimka má důvod", () => {
    const ids = new Set(guiControls().map((x) => x.id));
    const bad: string[] = [];
    for (const [h, p] of COMMAND_PATHS) {
      if (p.startsWith("g:")) {
        if (!ids.has(p.slice(2))) bad.push(`${h}: tlačítko ${p.slice(2)} neexistuje`);
      } else if (p.startsWith("u:")) {
        const [f, t] = [p.slice(2, p.indexOf("#")), p.slice(p.indexOf("#") + 1)];
        if (!t || !read(f).includes(t)) bad.push(`${h}: „${t}“ není v ${f}`);
      } else if (p.startsWith("no:")) {
        if (p.length < 40) bad.push(`${h}: výjimka bez důvodu`);
      } else if (!p.startsWith("wait:") || !EXPECTED_ELSEWHERE[p.slice(5)]) bad.push(`${h}: neznámý zápis ${p}`);
    }
    expect(bad).toEqual([]);
  });
  it("výjimek je málo a jsou jen výpisy a nápověda syntaxe (nic, co mění dokument nebo ho ověřuje)", () => {
    const no = [...COMMAND_PATHS].filter(([, p]) => p.startsWith("no:")).map(([h]) => h).sort();
    expect(no).toEqual(["2d stav", "kolo nápověda", "pohyb stav", "prvek", "prvek nápověda", "pružina nápověda", "sestava plochy", "skica stav", "soukolí nápověda", "stav", "výkres stav"].sort());
  });
  it("N20-06 a N19-20 už v menu jsou, M26-01 je zapsané jako očekávané", () => {
    expect(read("w26pohyb/continue-run.tsx")).toContain("Pokračovat od řádku {0}"); // N20-06 už v okně je
    expect([...new Set(CLI_ONLY_WAIT.map(([, w]) => w))].sort()).toEqual(["M26-01"]);
    for (const x of ["plotSpaceNote(", "data-plot-use-layout", "data-plot-go"]) expect(read("draft/ui-layout.tsx"), x).toContain(x); // N19-20: 2d tisk pdf
  });
  it("audit 26, oddíl B: každý příkaz má tlačítko, které ho skutečně pošle (CMD v panelu)", () => {
    const panel = read("w26menu/job-panel.tsx");
    for (const c of ["start", "status", "end", "journal", "origin", "brief", "amend", "deliver", "block", "unblock", "dimSources", "dimSource", "verifyOutput", "verifyLink", "exact", "assembly", "redraw", "modelFrom", "measure"]) expect(panel.includes(`CMD.${c}(`), c).toBe(true);
    expect(read("w26menu/bolt-circle-dialog.tsx")).toContain("boltCircleCmd(spec)");
  });
});
