/** Vlna 26 (Q26-03): soustředné průměry a středy oblouků – strážní test, `výkres auto` nesmí nechat nález dia-concentric ani arc-center. */
import { describe, expect, it } from "vitest";
import { testKit } from "./testkit";

const PARTS: [string, string[]][] = [
  ["kotouč se stupni", ['nový díl "Kotouč"', "skica XZ: čára 10 0 40 0 40 12 25 12 25 20 18 20 18 15 14 15 14 5 10 5 10 0", "rotovat 360 osa Z", "materiál 1.0570"]],
  ["oko s obloukem a dírou", ['nový díl "Oko"', "skica XY: čára 0 0 60 0 60 30; oblouk 60 30 45 45 30 30; čára 30 30 30 20 0 20 0 0", "vysunout 10", "díra průměr 10 skrz v 45 30 10", "materiál 1.0570"]],
];
describe("w26 soustředné průměry a středy oblouků", () => {
  it.each(PARTS)("%s: bez nálezu a střed každého oblouku určený", async (_n, part) => {
    const x = await (await testKit())([...part, "výkres auto", "výkres stav vše"]);
    expect(x.txt).not.toMatch(/dia-concentric|arc-center/);
    for (const m of x.txt.matchAll(/Středy oblouků \(R16\): (\d+)\/(\d+)/g)) expect(m[1]).toBe(m[2]);
  }, 200_000);
});
