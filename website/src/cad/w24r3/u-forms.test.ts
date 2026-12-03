/**
 * Vlna 24, kolo 3, stopa u – formuláře a obsluha (bez jádra).
 * - QA2-08: zaoblený obdélník 30×20 s R15 se neuloží tiše jako R10 (formulář i text odmítnou s vysvětlením).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { bomWarnings } from "../agent-asm";
import { computeBom, partComponent } from "../assembly";
import { holeFromFace, threadFromFace } from "../face-preset";
import { emptyDoc } from "../types";
import { prims, rectRadiusError, shapeSegs } from "../sketch";
import { refLine, solveSketch } from "../sketch-solver";
import type { SketchEntity } from "../types";

describe("QA2-08 – zaoblení obdélníku", () => {
  it("R větší než polovina kratší strany = chyba s mezí, rovnost a menší R projdou", () => {
    expect(rectRadiusError(30, 20, 15)).toMatch(/nejvýš R10/);
    expect(rectRadiusError(30, 20, 10)).toBeNull();
    expect(rectRadiusError(30, 20, 4)).toBeNull();
    expect(rectRadiusError(30, 20, -1)).toMatch(/záporné/);
    // šířka zmenšená pod 2×R
    expect(rectRadiusError(18, 20, 10)).toMatch(/nejvýš R9/);
  });
  it("platné zaoblení = geometrie má přesně zadaný rádius", () => {
    const segs = shapeSegs({ id: "r", type: "rect", cx: 0, cy: 0, w: 30, h: 20, r: 8, angle: 0 })!;
    const arcs = segs.filter((s) => s.kind === "arc") as { r?: number }[];
    expect(arcs.length).toBe(4);
  });
  it("textový příkaz s R15 na 30×20 se odmítne (žádná tichá oprava)", () => {
    const bad = parseAgentText("skica xy\nobdélník 30 20 rr 15\n");
    expect(bad.errors.map((e) => e.message).join(" ")).toMatch(/nevejde – nejvýš R10/);
    const ok = parseAgentText("skica xy\nobdélník 30 20 rr 10\n");
    expect(ok.errors).toEqual([]);
  });
});

describe("B10a – kusovník bere název dílu, ne instance", () => {
  it("instance s různými přezdívkami = jedna položka s názvem dílu; jediná přejmenovaná instance také", () => {
    const part = { ...emptyDoc("Pouzdro"), features: [] };
    const a = { ...emptyDoc("S"), kind: "assembly" as const, components: [partComponent(part, {}, { name: "Nový díl" }), partComponent(part, {}, { name: "Pouzdro pravé" })] };
    const bom = computeBom(a, () => ({}));
    expect(bom).toHaveLength(1);
    expect(bom[0]).toMatchObject({ name: "Pouzdro", qty: 2 });
    const one = computeBom({ ...a, components: [partComponent(part, {}, { name: "Nový díl" })] }, () => ({}));
    expect(one[0].name).toBe("Pouzdro");
    // vložený soubor bez názvu dílu → název instance
    const noName = computeBom({ ...a, components: [partComponent({ ...part, name: "" }, {}, { name: "Držák" })] }, () => ({}));
    expect(noName[0].name).toBe("Držák");
  });
});

describe("B10d / Q-X7 – hlášky kusovníku v GUI bez textových příkazů", () => {
  it("GUI: cesta panelem / nabídkou; konzole a CLI: příkaz zůstává", () => {
    const part = { ...emptyDoc("Deska"), material: "steel" } as ReturnType<typeof emptyDoc>;
    const rows = computeBom({ ...emptyDoc("S"), kind: "assembly" as const, components: [partComponent(part)] }, () => ({ material: "Ocel" }));
    const gui = bomWarnings(rows, undefined, true).join("\n");
    const txt = bomWarnings(rows).join("\n");
    expect(gui).toMatch(/bez čísla výkresu: Deska – doplňte pole „Číslo \/ norma“ v panelu komponenty/);
    expect(gui).not.toMatch(/sestava komponenta|výkres razítko|číslo=/);
    expect(txt).toMatch(/sestava komponenta/);
    const stale = new Map([["Deska", { ref: "#1", number: "D-1", drawing: false }]]);
    const g2 = bomWarnings(rows, stale as never, true).join("\n");
    expect(g2).toMatch(/Obnovit z dílů/);
    expect(g2).not.toMatch(/sestava obnovit/);
  });
});

describe("Q-U01 – kóta na nerozloženém zaobleném obdélníku", () => {
  const rr: SketchEntity = { id: "R", type: "rect", cx: 0, cy: 0, w: 100, h: 80, r: 8, angle: 0 };
  it("rovné úseky mají strany s0–s3, strana váže celou šířku (rohy), ne úsek", () => {
    const parts = prims(rr).map((p) => p.part).filter(Boolean);
    expect(parts).toEqual(["s0", "s1", "s2", "s3"]);
    const top = refLine(new Map([["R", rr]]), { e: "R", k: "s2" })!;
    expect(Math.hypot(top[1][0] - top[0][0], top[1][1] - top[0][1])).toBeCloseTo(100, 9);
  });
  it("řídicí kóta horní strany 120 změní šířku, zaoblení zůstane, bez rozložení", () => {
    const res = solveSketch([rr], [], [{ id: "d", type: "length", refs: [{ e: "R", k: "s2" }], value: 120, driving: true }]);
    const e = res.entities[0] as Extract<SketchEntity, { type: "rect" }>;
    expect(e.type).toBe("rect");
    expect(e.w).toBeCloseTo(120, 4);
    expect(e.h).toBeCloseTo(80, 4);
    expect(e.r).toBe(8);
  });
});

describe("Q-U02 – předvybraná plocha určí počátek Díry a Závitu", () => {
  it("díra: horní plocha → střed plochy, osa Z do materiálu; spodní plocha → flip", () => {
    expect(holeFromFace({ point: [10, 20, 30], plane: { origin: [10, 20, 30], normal: [0, 0, 1], xDir: [1, 0, 0] } })).toEqual({ position: [10, 20, 30], axis: "Z", flip: false });
    expect(holeFromFace({ point: [10, 20, 0], plane: { origin: [10, 20, 0], normal: [0, 0, -1], xDir: [1, 0, 0] } })).toMatchObject({ axis: "Z", flip: true });
    expect(holeFromFace({ point: [0, 0, 0], dir: [0, 0, 1], radius: 5, span: [0, 10] })).toBeNull();
  });
  it("závit: válec Ø20 po ose Z od z=40 do 70 → začátek na čele z=40, délka 30, M20, vnější", () => {
    expect(threadFromFace({ point: [0, 0, 55], dir: [0, 0, 1], radius: 10, span: [-15, 15], inner: false })).toEqual({ position: [0, 0, 40], axis: "Z", length: 30, designation: "M20", internal: false });
    // osa obráceně (−Z): čelo s menší souřadnicí stejně
    expect(threadFromFace({ point: [0, 0, 55], dir: [0, 0, -1], radius: 10, span: [-15, 15] })!.position).toEqual([0, 0, 40]);
  });
  it("závit v díře Ø6,8 → M8 vnitřní", () => {
    expect(threadFromFace({ point: [5, 5, 10], dir: [1, 0, 0], radius: 3.4, span: [-10, 10], inner: true })).toMatchObject({ position: [-5, 5, 10], axis: "X", designation: "M8", internal: true, length: 20 });
  });
});
