/** Obecná tolerance a drsnost z modelu patří do razítka i do kontroly proti zadání (BD28-14). */
import { describe, expect, it } from "vitest";
import { onSegment } from "../w28bezvykresu/spec";
import { generalFindings } from "../w25a21f/brief-general";
import { withGeneral } from "./title-general";
import type { CadDoc } from "../types";

const doc = (tol?: string, ra?: string) => ({ mbd: { general: { ...(tol ? { tol } : {}), ...(ra ? { ra } : {}) } } }) as unknown as CadDoc;

describe("obecná tolerance", () => {
  it("razítko ji převezme z modelu; díl bez ní zůstane, jak byl", () => {
    expect(JSON.stringify(withGeneral({}, doc("ISO 2768-fH", "Ra 1,6")))).toMatch(/2768-fH.*1,6|1,6.*2768-fH/);
    expect(withGeneral({ x: 1 }, {} as CadDoc)).toEqual({ x: 1 });
  });
  it("jiná třída v razítku než v zadání je nález", () => {
    const sheet = { drawings: [{ id: "s", name: "List 1", views: [], annotations: [], meta: { tolerance: "ISO 2768-mK" } }] } as unknown as CadDoc;
    expect(generalFindings(["Deska 100 × 60, ISO 2768-fH"], sheet).length).toBeGreaterThan(0);
    expect(generalFindings(["Deska 100 × 60, ISO 2768-fH"], sheet)[0].kind).toBe("mismatch");
    expect(generalFindings(["Deska 100 × 60, ISO 2768-mK"], sheet)).toEqual([]);
    expect(generalFindings(["Deska 100 × 60"], sheet)).toEqual([]);
    expect(generalFindings(["Deska, Ra 1,6"], sheet)).toMatchObject([{ kind: "added" }]);
  });
  it("dva stejné průměry hřídele rozliší úsek osy", () => {
    const c = (from: number, to: number, x = 0) => ({ o: [x, 0, 0], d: [0, 0, 1], r: 10, inner: false, h: [from, to] }) as unknown as Parameters<typeof onSegment>[0];
    const o = [0, 0, 40] as const;
    expect(onSegment(c(40, 80), [...o], [0, 0, 1], 40)).toBe(true);
    expect(onSegment(c(0, 30), [...o], [0, 0, 1], 40)).toBe(false);
    expect(onSegment(c(40, 80, 5), [...o], [0, 0, 1], 40)).toBe(false); // jiná osa
  });
});
