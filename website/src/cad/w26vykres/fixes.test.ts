/** Vlna 26, V26-10: každý příkaz opravy, který hodnocení listu nabízí, MNCAD opravdu zná (dřív by agent i tlačítko „Opravit“ narazily na ✗). */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { testKit } from "./testkit";

const src = fs.readFileSync(path.join(__dirname, "score.ts"), "utf8");
const FIX = [...new Set([...src.matchAll(/["'](v[ýy]kres [^`]*?|kótovat [^`]*?|materi[áa]l …|dokument [^`]*?)["'](?=[\],);])/g)].map((m) => m[1]))];

describe("V26-10 příkazy oprav", async () => {
  const run = await testKit();
  it("seznam oprav z hodnocení není prázdný", () => expect(FIX.length).toBeGreaterThan(8));
  it("každá oprava projde bez ✗", async () => {
    const PART = ['nový díl "Pouzdro"', "válec 40 50", "díra 28 skrz v 0 0", "materiál 1.2842", "výkres auto"];
    const bad: string[] = [];
    for (const f of FIX) {
      const x = await run([...PART, f.replace(/datum=…/, 'datum="1. 1. 2026"').replace("materiál …", "materiál 1.2379").replace("…", "X1")]);
      if (x.errors.length) bad.push(`${f}: ${x.errors[0].text}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);
});
