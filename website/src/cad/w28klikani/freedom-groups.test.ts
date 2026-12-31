import { expect, it } from "vitest";
import type { CompFreedom } from "../w26m1/volnosti";
import { freedomRows } from "./freedom-groups";

const comp = (id: string, name: string, dof: number, o: Partial<CompFreedom> = {}): CompFreedom => ({ id, name, dof, moves: [], limits: [], motors: [], ...o });

it("MO28-94: 24 volných šroubů z pole je jeden řádek, vázaný díl má svůj výčet pohybů", () => {
  const screws = Array.from({ length: 24 }, (_, i) => comp(`s${i}`, i ? `Šroub (${i + 1})` : "Šroub", 6));
  const free = [comp("a", "Nosič", 2), ...screws, comp("b", "Kus (2)", 1)];
  const lines = [" „Nosič“: 2 – posuv X, natočení kolem X", ...screws.map((s) => ` „${s.name}“: 6 – posuv X, posuv Y`), " „Kus (2)“: 1 – posuv Z"];
  const r = freedomRows(free, lines);
  expect(r.map((x) => [x.id, x.name, x.count])).toEqual([["a", "Nosič", 1], ["s0", "Šroub", 24], ["b", "Kus (2)", 1]]);
  expect(r[0].text).toBe("2 – posuv X, natočení kolem X");
  expect(r[1].text).toContain("bez vazby");
});

it("MO28-94: volný díl s mezí nebo motorem ukáže celý řádek", () => {
  const r = freedomRows([comp("a", "Deska", 6, { limits: ["DORAZ"] })], [" „Deska“: 6 – posuv X · omezuje mez: „DORAZ“"]);
  expect(r[0].text).toContain("omezuje mez");
});
