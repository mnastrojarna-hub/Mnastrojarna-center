/**
 * Vlna 26, V26-09: etalon strojařského výkresu – jeden příkaz `výkres auto` bez parametrů, skóre změřené ze skutečně
 * vyexportovaného PDF (zpětné čtení). Pod 95 bodů test spadne (plán: cíl ≥ 95, mez zákazu 90).
 */
import { describe, expect, it } from "vitest";
import { STANDARD_SCALES } from "../drawing";
import { sheetOptions } from "../drawing-agent";
import { readPdfPages } from "../drawing-readback";
import { ETALON } from "./etalon";
import { scorePage } from "./score";
import { testKit } from "./testkit";

const ORDER = ["A4", "A3", "A2", "A1", "A0"];

describe("V26-09 etalon `výkres auto`", async () => {
  const run = await testKit();
  it.each(ETALON.map((e) => [e.id, e] as const))("%s ≥ 95 bodů, formát, řez / detail, export bez chyby", async (_id, e) => {
    const x = await run([...e.model, "výkres auto", "výkres export pdf"]);
    expect(x.errors.map((q) => q.text)).toEqual([]);
    const score = x.r.entries.filter((q) => q.code === "drawing.score").pop()!.text;
    const total = Number(/(\d+)\/100/.exec(score)![1]);
    expect(total, score).toBeGreaterThanOrEqual(95);
    // totéž z vyexportovaného souboru (první list posledního PDF)
    const pdf = [...x.files].filter(([n]) => n.endsWith(".pdf")).pop();
    expect(pdf).toBeTruthy();
    const page = (await readPdfPages(pdf![1].data))[0];
    const s = scorePage(page, { assembly: x.doc.kind === "assembly" });
    expect(s.total, JSON.stringify(s.losses)).toBeGreaterThanOrEqual(95);
    expect(ORDER.indexOf(s.seen.format)).toBeLessThanOrEqual(ORDER.indexOf(e.max));
    expect(STANDARD_SCALES).toContain(s.seen.scale);
    expect(s.seen.dims).toBeGreaterThan(1);
    const T = page.texts.map((t) => t.s.trim());
    const o = sheetOptions(x.doc.drawings![0]);
    if (e.need?.includes("section")) expect(o.section).toBeTruthy();
    if (e.need?.includes("detail")) expect(T.some((t) => /^DETAIL A \(\d+:1\)$/.test(t)), T.join("|")).toBe(true);
  }, 240_000);
});
