/** Vlna 26 (N19-16): hlášení překryvu jmenuje oba objekty kolize a příkaz, který po provedení kolizi opravdu odstraní. */
import { describe, expect, it } from "vitest";
import { testKit } from "./testkit";

const PART = ['nový díl "Deska K"', "kvádr 120 80 15", "díra 12 skrz v 30 40", "díra 10 skrz v 90 40", "materiál 1.0570", "výkres auto"];

describe("w26 kolize na listu", () => {
  it("popis díry odsunutý na druhý popis: id obou, ověřený přesun a po jeho provedení žádný překryv", async () => {
    const run = await testKit();
    const x0 = await run(PART);
    const calls = x0.doc.drawings![0].annotations.flatMap((a, i) => (a.type === "callout" ? [{ i, a }] : []));
    expect(calls.length).toBe(2);
    const [p, q] = calls;
    if (p.a.type !== "callout" || q.a.type !== "callout") throw new Error("popis");
    const move = `výkres upravit a${p.i + 1} posun="${Math.round(q.a.at[0] - p.a.at[0])} ${-Math.round(q.a.at[1] - p.a.at[1])}"`;
    const x = await run([...PART, move, "výkres stav"]);
    const m = /kolize: (a\d+) × (a\d+)[^→]*→ (výkres upravit a\d+ (?:posun="[^"]+"|odsazení=\d+)) \(zbude překryvů (\d+)\)/.exec(x.txt);
    expect(m, x.txt.split("\n").filter((l) => /překryv/i.test(l)).join("\n")).toBeTruthy();
    expect(new Set([m![1], m![2]]).size).toBe(2);
    expect(m![4]).toBe("0");
    const y = await run([...PART, move, m![3], "výkres stav"]);
    expect(y.txt).toMatch(/Překryvy na listu: 0/);
  }, 200_000);
});
