/** Vlna 26 (N21-03): limit místních popisů platí na list výkresu dílu, ne na celý dokument. */
import { describe, expect, it } from "vitest";
import { auditDoc, leaderCount } from "../drawing-notes-rules";
import { emptyDoc } from "../types";

const note = (id: string, i: number) => ({ id: `${id}${i}`, view: "front", type: "note", by: "user", leader: [i * 5, 0], at: [i * 5, 20], text: "Brousit" });
const sheet = (id: string, n: number) => ({ id, name: id, options: {}, meta: {}, annotations: Array.from({ length: n }, (_, i) => note(id, i)) });
const doc = (...n: number[]) => ({ ...emptyDoc("D"), drawings: n.map((k, i) => sheet(`List ${i + 1}`, k)) }) as never;
const lim = (d: never) => auditDoc(d).filter((f) => f.code === "drawing.leaders-limit");

describe("N21-03 limit odkazů na list", () => {
  it("7 listů po 3 odkazech je v pořádku; 9 na jednom listu ✗ jen u něj", () => {
    expect(lim(doc(3, 3, 3, 3, 3, 3, 3))).toEqual([]);
    expect(leaderCount(doc(3, 5, 2))).toBe(5);
    const f = lim(doc(2, 9));
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ sheet: 1, item: "9" });
    expect(f[0].text).toMatch(/^9 místních popisů .* nejvýš 8 na listu/);
    expect(lim(doc(9))).toMatchObject([{ sheet: -1, key: "doc:leaders" }]);
  });
});
