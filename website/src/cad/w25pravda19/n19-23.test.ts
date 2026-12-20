/**
 * Kolo 19 (pravda), N19-23: `mncad start` vrací krátkou odpověď (zakázka, pravidla, kapitoly, kde je plný text, dokument,
 * další krok); plný text kapitol jde do `<out>/zakazka-start.txt`, `--full` ho vypíše jako dřív.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AGENT_RULES_SHORT } from "../agent-strict-policy";
import { setLang } from "../i18n";
import { main, type Io } from "../cli/main";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function io(cwd: string): Io & { out: string[] } {
  const out: string[] = [];
  return { out, stdout: (s: string) => void out.push(s), stderr: () => undefined, cwd, env: { MNCAD_REPORT_URL: "http://127.0.0.1:9/" }, entry: path.join(cwd, "mncad.mjs"), readStdin: async () => "" } as unknown as Io & { out: string[] };
}
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "n1923-"));
  dirs.push(d);
  return d;
};

describe("N19-23: krátký start, podrobnosti na vyžádání", () => {
  it.each([["model", 80], ["výkres", 80]] as const)("start %s: ≤ %i řádků, plný text v souboru, --full vše", async (kind, max) => {
    setLang("cs");
    const cwd = tmp();
    const o = io(cwd);
    expect(await main(["start", kind, "Deska", "--out", "out"], o)).toBe(0);
    const short = o.out.join("\n");
    const lines = short.split("\n").length;
    expect(lines).toBeLessThanOrEqual(max);
    expect(short).toMatch(/✓ zakázka Z\d{8}-[0-9a-f]{4} začata/);
    expect(short).toContain(AGENT_RULES_SHORT.cs); // závazná pravidla zůstávají v odpovědi
    expect(short).toMatch(/Plný text povinných kapitol \(\d+ řádků\): out\/zakazka-start\.txt – přečti ho celý/);
    expect(short).toMatch(/Pokračuj: mncad run skript\.txt --open "out\/Deska\.mncad"/);
    const file = fs.readFileSync(path.join(cwd, "out", "zakazka-start.txt"), "utf8");
    expect(file.split("\n").length).toBeGreaterThan(lines * 2);
    expect(file).toContain("## Kontrola před předáním modelu nebo výkresu");
    // --full = podrobnosti na vyžádání (stejný text jako soubor)
    const cwd2 = tmp();
    const f = io(cwd2);
    expect(await main(["start", kind, "Deska", "--out", "out", "--full"], f)).toBe(0);
    const full = f.out.join("\n");
    expect(full).toContain("## Kontrola před předáním modelu nebo výkresu");
    expect(full.split("\n").length).toBeGreaterThan(lines * 2);
    expect(fs.existsSync(path.join(cwd2, "out", "zakazka-start.txt"))).toBe(false);
  });
});
