/** AU28-19: předepsaná tolerance přežije každé přerovnání listu. */
import { describe, expect, it } from "vitest";
import type { DrawingAnnotation } from "../types";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { fmtDimTol } from "../dim-tol";
import { runReal } from "../w26drobnosti/real-run";
import { keepTolerances } from "./keep-tolerance";

const dim = (id: string, w: number, o: object = {}) => ({ id, view: "left", type: "dim", kind: "horizontal", a: [0, 0], b: [w, 0], offset: 10, ...o }) as unknown as DrawingAnnotation;
const fit = (code: string) => ({ tolerance: { kind: "fit", code } });

describe("keepTolerances", () => {
  it("vrátí toleranci na tutéž kótu, zmizelou kótu vrátí celou, nejednoznačnou ohlásí", () => {
    const was = [dim("a", 8, fit("JS9"))];
    const r = keepTolerances(was, [dim("x", 8), dim("y", 20)]);
    expect(r.annotations[0]).toMatchObject({ id: "x", tolerance: { kind: "fit", code: "JS9" } });
    expect(r.lost).toEqual([]);
    expect(keepTolerances(was, [dim("y", 20)]).annotations.map((a) => a.id)).toEqual(["y", "a"]);
    expect(keepTolerances(was, [dim("x", 8), dim("y", 8)]).lost).toEqual([{ label: "8 JS9", view: "left" }]);
    expect(keepTolerances(was, [dim("y", 20)], ["front"]).lost).toHaveLength(1);
  });
  it("nedotčený list se nemění a tolerance se nepřidá dvakrát", () => {
    const was = [dim("a", 8, fit("JS9")), dim("b", 12)];
    const same = [dim("q", 8, fit("JS9")), dim("b", 12)];
    expect(keepTolerances(was, same).annotations).toBe(same);
  });
});

describe("výkres auto podruhé a potřetí", () => {
  it("kolo s drážkou: 8 JS9, Ø25 H7 i Ø40 h6 zůstanou po změně formátu", async () => {
    const ws = new MemoryWorkspace();
    await runReal(`nový díl "Kolo"
materiál 16MnCr5
válec 60 20 osa X
válec 40 30 v 20 0 0 osa X
díra 25 skrz v 50 0 0 osa X
kvádr 60 8 16 v -5 -4 0 odebrat
výkres auto
výkres tolerance Ø25 H7
výkres tolerance 8 JS9
výkres tolerance Ø40 h6
výkres auto
výkres A3
výkres auto`, {}, ws);
    const dims = (ws.present().drawings ?? []).flatMap((x) => x.annotations).flatMap((a) => (a.type === "dim" && a.tolerance ? [fmtDimTol(a.tolerance)] : []));
    expect(dims.sort()).toEqual(["H7", "JS9", "h6"]);
  }, 300_000);
});
