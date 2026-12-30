import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { lintOp } from "../engine/lint";

const ops = (t: string) => parseAgentText(`nový díl "D"\nkvádr 100 60 20\n${t}`);
const hole = (t: string) => ops(t).ops.flatMap((o) => (o.k === "feature" && o.feature.type === "hole" ? [o.feature] : []))[0];
const marks = (t: string) => ops(t).ops.flatMap((o) => (o.k === "functional" ? [o.cmd] : []));

describe("díra, jak ji píše strojař", () => {
  it.each(["díra 10H7 skrz v 30 30", "díra 10 H7 skrz v 30 30", "díra Ø10H7 skrz v 30 30", "hole 10H7 through at 30 30", "bohrung 10H7 durch bei 30 30"])("%s: průměr 10 a tolerance H7 u díry", (t) => {
    const r = ops(t);
    expect(r.errors).toEqual([]);
    expect(r.warnings ?? []).toEqual([]);
    expect(hole(t)).toMatchObject({ diameter: 10, depth: 0, position: [30, 30, expect.anything()] });
    expect(marks(t)).toEqual([{ kind: "mark", target: [hole(t).name, "H7"], sizeOnly: true }]);
  });
  it.each(["díra 3,2 skrz zahloubení 6 hloubka 4 v 30 30", "díra 3,2 skrz v 30 30 zahloubení 6 do hloubky 4", "díra 3,2 skrz v 30 30 zahloubení 6 4", "díra 3,2 skrz zahloubení válcové 6 hloubka 4 v 30 30", "díra 3,2 skrz zahloubená válcově průměr 6 a do hloubky 4 v 30 30", "hole 3.2 through counterbore diameter 6 depth 4 at 30 30", "bohrung 3,2 durch senkung durchmesser 6 tiefe 4 bei 30 30"])("%s: hloubka patří zahloubení", (t) => {
    expect(ops(t).errors).toEqual([]);
    expect(lintOp(ops(t).ops.at(-1)!, t)).toEqual([]);
    expect(hole(t)).toMatchObject({ diameter: 3.2, depth: 0, kind: "counterbore", cbDiameter: 6, cbDepth: 4 });
  });
  it("hloubka díry i zahloubení; závit s H7 je chyba s radou; M8 za průměrem zůstane závitem", () => {
    expect(hole("díra 5 hloubka 15 zahloubení 9 hloubka 4 v 30 30")).toMatchObject({ depth: 15, cbDiameter: 9, cbDepth: 4 });
    expect(ops("díra 6,8 H7 závit M8 skrz v 30 30").errors.length).toBe(1);
    expect(marks("díra 6,8 skrz závit M8 v 30 30")).toEqual([]);
  });
});
