/** Vlna 26 (M1, M26-06 / 22a): závit modelovaný šroubovicí i u velkých průměrů – platné těleso a STEP po opětovném načtení. */
import { describe, expect, it } from "vitest";
import { runText } from "../w25a18/text-run";

describe("závit šroubovicí, velké rozměry", () => {
  it.each([
    ["vnější M36x3", ["válec 36 16", "závit M36x3 délka 12 šroubovice"]],
    ["vnitřní M36x3", ["kvádr 72 72 12", "díra 33 skrz v 36 36", "závit M36x3 délka 12 vnitřní šroubovice v 36 36 0"]],
    ["vnější M64", ["válec 64 24", "závit M64 délka 18 šroubovice"]],
    ["vnější M100x6", ["válec 100 24", "závit M100x6 délka 18 šroubovice"]],
  ] as const)("%s", async (_n, lines) => {
    const t = await runText(['nový díl "Z"', ...lines, "kontrola přesně", "export step"].join("\n"));
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/těleso platné|platné těleso|platnost/);
  }, 180_000);
});
