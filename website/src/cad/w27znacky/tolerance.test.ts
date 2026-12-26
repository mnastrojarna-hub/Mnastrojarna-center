import { describe, expect, it } from "vitest";
import { devForm, devLines, devTol, devValue, parseDimTol, signedDev } from "./tolerance";

describe("tolerance se znaménky (VM27-06)", () => {
  it("všechny kombinace znamének", () => {
    expect(devTol(0.1, -0.05)).toEqual({ tol: { kind: "dev", upper: 0.1, lower: -0.05 } });
    expect(devTol(0.05, 0.02)).toEqual({ tol: { kind: "dev", upper: 0.05, lower: 0.02 } });
    expect(devTol(-0.02, -0.05)).toEqual({ tol: { kind: "dev", upper: -0.02, lower: -0.05 } });
    expect(devTol(0, -0.02)).toEqual({ tol: { kind: "dev", upper: 0, lower: -0.02 } });
    expect(devTol(0.1, -0.1)).toEqual({ tol: { kind: "sym", v: 0.1 } });
    expect([devForm(0.1, -0.05), devForm(0.05, 0.02), devForm(-0.02, -0.05), devForm(0.1, 0), devForm(0, -0.1)]).toEqual(["pm", "pp", "mm", "p0", "0m"]);
  });
  it("prohozené a stejné meze se ohlásí, oprava se nabídne", () => {
    expect(devTol(-0.05, -0.02)).toMatchObject({ error: expect.stringMatching(/menší než dolní/), swapped: { upper: -0.02, lower: -0.05 } });
    expect(devTol(0.02, 0.02).error).toBeTruthy();
    expect(devTol(NaN, 0).error).toBeTruthy();
  });
  it("velikost a znaménko zvlášť, bez záporné nuly", () => {
    expect(devValue({ v: 0.05, sign: -1 })).toBe(-0.05);
    expect(Object.is(devValue({ v: 0, sign: -1 }), 0)).toBe(true);
    expect(signedDev(-0.05)).toEqual({ v: 0.05, sign: -1 });
    expect(signedDev(0, -1)).toEqual({ v: 0, sign: -1 });
  });
  it("zápis na výkres a zpět", () => {
    expect(devLines(0.05, 0.002)).toEqual(["+0,050", "+0,002"]);
    expect(devLines(0, -0.02)).toEqual(["0", "−0,02"]);
    for (const [u, l] of [[0.05, 0.02], [-0.02, -0.05], [0.1, 0], [0, -0.02]]) expect(parseDimTol(devLines(u, l).join("/")), `${u} ${l}`).toEqual({ kind: "dev", upper: u, lower: l });
  });
});
