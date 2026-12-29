/**
 * MO28-43: díl opakovaný a natočený v sestavě musí mít ve STEP stejně přesné hrany jako samostatný díl. Šablonovaná lopatka
 * s rotační patou má průsečnice s mezerou – ty se dřív u vloženého dílu nepřepočítaly a soubor po načtení neprošel kontrolou.
 */
import { describe, expect, it } from "vitest";
import { runReal } from "../w26drobnosti/real-run";

const BLADE = `nový díl "Lopatka"
materiál hliník
skica XY odsazení 40: spline -20 0 -8 6 8 6 20 0 8 2 -8 2 uzavřít
skica XY odsazení 80: spline -18 -8 -8 2 6 8 18 10 8 4 -6 -2 uzavřít
skica XY odsazení 120: spline -14 -14 -8 -4 2 6 12 16 6 4 -4 -8 uzavřít
šablonovat "Skica 1" "Skica 2" "Skica 3"
skica počátek 0 0 0 normála 0 -0.99 0.141 osax 1 0 0: čára -22 38 22 38 22 44 -22 44 uzavřít
rotovat 16 osa X
`;

describe("STEP sestavy: průsečnice dílu s umístěním", () => {
  it("tři natočené lopatky projdou po načtení přesnou kontrolou", { timeout: 300_000 }, async () => {
    const r = await runReal(`${BLADE}nová sestava "Věnec"
vložit "Lopatka" v 50 0 0
sestava pole "Lopatka" kruhové 3 osa X
export step
`);
    expect(r.entries.filter((e) => e.code === "out.reload-invalid").map((e) => e.text)).toEqual([]);
    expect(r.entries.some((e) => e.level === "error")).toBe(false);
    expect(r.entries.some((e) => /těles: 3, .*→ věrná kopie modelu · p-křivky zpřesněny/.test(e.text))).toBe(true);
  });
});

describe("název pohledu ve 2. pádě", () => {
  it("řez XZ místo předního = místo přední", { timeout: 120_000 }, async () => {
    const r = await runReal(`nový díl "K"
kvádr 60 40 20
výkres A3 pohledy přední,horní,levý řez XZ místo předního
`);
    expect(r.entries.filter((e) => e.code === "parse.error").map((e) => e.text)).toEqual([]);
  });
});
