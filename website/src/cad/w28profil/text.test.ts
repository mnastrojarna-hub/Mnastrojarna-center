import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { applySketchOp, type SketchOp } from "../agent-sketch";
import type { Feature } from "../types";

const parse = (t: string) => parseAgentText(t) as unknown as { ops: Record<string, unknown>[]; errors: unknown[] };
const feat = (t: string) => parse(t).ops[0].feature as Record<string, unknown>;

describe("OP28-05: křivky a dopojení textem", () => {
  it("vysunout a rotovat jen vyjmenované křivky (cs, en, de)", () => {
    expect(feat("vysunout 20 křivky e1 e2 symetricky")).toMatchObject({ type: "extrude", distance: 20, symmetric: true, curves: ["e1", "e2"] });
    expect(feat("extrude 20 curves e1,e2 cut")).toMatchObject({ type: "extrude", curves: ["e1", "e2"], mode: "cut" });
    expect(feat("rotieren 180 kurven e3")).toMatchObject({ type: "revolve", angle: 180, curves: ["e3"] });
    expect(feat("vysunout 20")).not.toHaveProperty("curves");
    expect(parse("vysunout 20 křivky").errors).toHaveLength(1);
  });
  it("dopojit uzavře mezeru ve skici", () => {
    for (const t of ["dopojit", "dopojit skicu", "vazba dopojit", "joinprofile", "profilschließen"]) expect(parse(t).ops[0], t).toMatchObject({ k: "constraints", join: true });
    const line = (id: string, a: number[], b: number[]) => ({ id, type: "line", a, b });
    const fs = [{ id: "s", name: "Skica 1", type: "sketch", entities: [line("e1", [0, 0], [40, 0]), line("e2", [40, 0], [40, 20]), line("e3", [40, 20], [0, 0.004])] }] as unknown as Feature[];
    expect(applySketchOp(fs, parse("dopojit").ops[0] as unknown as SketchOp).join()).toMatch(/^✓ .*mezera/);
    expect(applySketchOp(fs, parse("dopojit").ops[0] as unknown as SketchOp).join()).toMatch(/není co dopojit/);
  });
});
