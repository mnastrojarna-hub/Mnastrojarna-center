/** Vlna 26 (M1, M26-08 / A15): překryv kusů kruhového pole – ⚠ místo tichého ✓; běžné drážky potkávající se u středu nic nehlásí. */
import { describe, expect, it } from "vitest";
import { runText } from "../w25a18/text-run";

describe("překryv kusů kruhového pole", () => {
  it.each([
    [["válec 60 10", "díra 10 skrz v 15 0", "pole kruhové 16"], /překrývají \(30 % kusu\): 16 kusů.*rozdělil na 2 samostatná tělesa/],
    [["válec 60 10", "díra 8 skrz v 20 0", "pole kruhové 8"], null],
    [["válec 60 10", "kvádr 40 6 4 v 0 -3 6 odebrat", "pole kruhové 12"], null],
  ] as const)("%j", async (lines, want) => {
    const t = await runText(['nový díl "K"', ...lines].join("\n"));
    if (want) expect(t).toMatch(want);
    else expect(t).not.toMatch(/sousední kusy pole/);
  }, 60_000);
});

describe("prvek bez povinného odkazu", () => {
  it.each(["rib", "datumAxis", "datumPoint", "csys"])("prvek %s radí použitelný zápis hned při čtení", async (ty) => {
    const t = await runText(`nový díl "P"\nkvádr 40 40 10\nprvek ${ty}`);
    const ex = /např\. (prvek .*?)(?: ←|$)/m.exec(t)?.[1];
    expect(ex, t).toBeTruthy();
    expect(t).not.toMatch(/feature\.failed/);
    if (ty !== "rib") expect(await runText(`nový díl "P"\nkvádr 40 40 10\n${ex}`)).not.toMatch(/✗/); // žebro potřebuje vlastní skicu
  }, 60_000);
});
