/**
 * Vlna 24, kolo 4, stopa nq – REG-2-5: `npm run mcad -- run` bez `--out` zapisuje do výchozí složky `mcad-out`.
 * Ta nesmí být v repozitáři: běh bez `--out` by přepsal sledovaný `mcad-out/session.mcad-ws` (a výstupy STEP / .mcad).
 * Výchozí složka zůstává (CLI chování beze změny), git ji ignoruje a nic v ní není sledované.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../cli/args";
import { SESSION_FILE } from "../cli/main";

const WEB = path.resolve(__dirname, "../../..");
const git = (...a: string[]) => execFileSync("git", a, { cwd: WEB, encoding: "utf8" });

describe("REG-2-5 – výchozí složka výstupů CLI není v repozitáři", () => {
  it("bez --out je výstup ./mcad-out a relace session.mcad-ws", () => {
    const a = parseArgs(["run", "skript.txt"]);
    expect((a as { out?: string }).out).toBe("mcad-out");
    expect(SESSION_FILE).toBe("session.mcad-ws");
  });

  it("git mcad-out ignoruje a nic v ní nesleduje (běh bez --out nezmění pracovní strom)", () => {
    expect(fs.readFileSync(path.join(WEB, ".gitignore"), "utf8")).toMatch(/^mcad-out\/$/m);
    expect(git("ls-files", "--", "mcad-out").trim()).toBe("");
    // soubory, které CLI v mcad-out zakládá, git ignoruje (check-ignore vrátí cestu = ignorováno)
    for (const f of [`mcad-out/${SESSION_FILE}`, "mcad-out/Díl.step", "mcad-out/Díl.mcad", "mcad-out/protocol-full.txt"])
      expect(git("check-ignore", "--no-index", "-v", "--", f)).toMatch(/\.gitignore:\d+:mcad-out\//);
  });
});
