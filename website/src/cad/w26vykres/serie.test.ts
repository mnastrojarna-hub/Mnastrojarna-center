/** Vlna 26, V26-01 / AU26-12: 30 dílů, výchozí `výkres auto` – ≥ 80 % na A4 / A3, normalizovaná měřítka, 0 překryvů, dlouhý díl podélně. */
import { afterAll, describe, expect, it } from "vitest";
import { sheetOptions } from "../drawing-agent";
import { SERIES } from "./serie";
import { testKit } from "./testkit";

describe("V26-01 sada 30 dílů", async () => {
  const run = await testKit();
  const formats: string[] = [];
  it("sada má 30 dílů", () => expect(SERIES).toHaveLength(30));
  it.each(SERIES.map((e) => [e.id, e] as const))("%s", async (_id, e) => {
    const x = await run([...e.model, "výkres auto"]);
    expect(x.errors.map((q) => q.text)).toEqual([]);
    const text = x.r.entries.filter((q) => q.code === "drawing.score").pop()!.text;
    // skóre už ověřilo měřítko z řady ISO 5455 (změřené na papíře), polohu dlouhého dílu i překryvy
    expect(text).not.toMatch(/ISO 5455|změřeno měřítko|překryvy na listu|díl stojí|chybí \d+ rozměrů/);
    expect(Number(/(\d+)\/100/.exec(text)![1]), text).toBeGreaterThanOrEqual(90);
    formats.push(String(sheetOptions(x.doc.drawings![0]).sheet));
  }, 240_000);
  afterAll(() => {
    if (formats.length < SERIES.length) return; // spuštěn jen výběr
    const small = formats.filter((f) => f === "A4" || f === "A3").length;
    expect(small / SERIES.length, formats.join(" ")).toBeGreaterThanOrEqual(0.8);
  });
});
