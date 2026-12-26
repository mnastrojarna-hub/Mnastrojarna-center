/**
 * Vlna 25 kolo 9 (stopa msg, dluh jobfix): test, který spouští svazek CLI jako agent (smaže VITEST z prostředí), musí přepsat
 * HOME – jinak `start` / MCP `start` založí klíč pečeti zakázky `~/.mncad/job-key` ve SKUTEČNÉM domově stroje
 * (w25jobfix/job-seal.ts: dočasná složka jen při VITEST).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../..");

function testFiles(dir: string, out: string[] = []): string[] {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) testFiles(p, out);
    else if (/\.test\.tsx?$/.test(d.name)) out.push(p);
  }
  return out;
}

describe("testy se svazkem CLI nepíšou do skutečného domova", () => {
  it("každý soubor, který maže VITEST z prostředí potomka, nastaví HOME", () => {
    const bad: string[] = [];
    let seen = 0;
    for (const f of testFiles(SRC)) {
      const s = fs.readFileSync(f, "utf8");
      if (!/\[[^\]]*"VITEST"[^\]]*\][^\n]*delete\b/.test(s)) continue;
      seen++;
      if (!/\bHOME:\s/.test(s)) bad.push(path.relative(SRC, f));
    }
    expect(seen).toBeGreaterThan(5);
    expect(bad).toEqual([]);
  });
});
