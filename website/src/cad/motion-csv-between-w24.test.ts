/**
 * B111 / AS-527 (vlna 24): CSV studie dřív vynechalo kolizi nalezenou spojitou kontrolou MEZI kroky (tabulka po bajtech stejná
 * jako bez kontroly). Řádek události nese i vůli změřenou v téže mezipoloze.
 */
import { describe, expect, it } from "vitest";
import { motionCsv, type MotionResult } from "./motion";
import { emptyDoc, type AsmComponent, type CadDoc } from "./types";

const comp = (id: string, name: string): AsmComponent => ({ id, name, source: { kind: "part", doc: emptyDoc(name) }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } });
const doc: CadDoc = { ...emptyDoc("S"), kind: "assembly", components: [comp("P", "Deska"), comp("C", "Čep")] };
const step = (i: number, t: number, z: number) => ({ i, t, motors: [-100 * i], place: { C: { position: [0, 0, z], rotation: [0, 0, 0] } }, conflicts: [], clashes: [] });

describe("CSV pohybové studie – kolize mezi kroky (B111)", () => {
  it("řádek události mezi kroky 0 a 1 s časem, polohou a dvojicí", () => {
    const res = {
      steps: [step(0, 0, 50), step(1, 1, -50), step(2, 2, -150)],
      comps: [{ id: "C", name: "Čep" }],
      motors: [{ kind: "linear" }],
      collision: null,
      collisionsChecked: true,
      conflictSteps: 0,
      between: [{ k0: 0, k1: 1, pos: 0.5, t: 0.5, motors: [-50], a: "P", b: "C", clashes: [] }],
    } as unknown as MotionResult;
    const rows = motionCsv(res, doc).replace(/^﻿/, "").trim().split("\r\n");
    expect(rows).toHaveLength(5); // hlavička, 3 kroky, 1 událost
    expect(rows[2]).toMatch(/^0,5;0,5;-50;/);
    expect(rows[2]).toMatch(/Deska × Čep – mezi kroky 0 a 1 \(spojitá kontrola\)/);
    expect(rows[3]).toMatch(/^1;1;/);
    // bez spojité kontroly řádek není
    expect(motionCsv({ ...res, between: [] } as unknown as MotionResult, doc).trim().split("\r\n")).toHaveLength(4);
    const min = { between: [0, 1], pos: 0.5, t: 0.5, motors: [-50], d: 0, exact: true };
    const pair = { a: "P", b: "C", series: [40, 10, 110], min };
    const withClearance = { ...res, clearance: { pairs: [pair] } };
    const csvRows = (result: MotionResult) => motionCsv(result, doc).trim().split("\r\n").map((row) => row.split(";"));
    const both = csvRows(withClearance);
    const column = both[0].indexOf("Vůle Deska × Čep [mm]");
    expect(column).toBeGreaterThan(0);
    expect(both).toHaveLength(5);
    expect(both[2][column]).toBe("0");
    const onlyClearance = csvRows({ ...withClearance, collisionsChecked: false } as MotionResult);
    expect(onlyClearance).toHaveLength(5);
    expect(onlyClearance[2].slice(0, 3)).toEqual(["0,5", "0,5", "-50"]);
    expect(onlyClearance[2].at(-1)).toBe("0");
    const lowerBound = csvRows({ ...withClearance, clearance: { pairs: [{ ...pair, min: { ...min, exact: false } }] } } as MotionResult);
    expect(lowerBound[2][column]).toBe("");
  });
});
