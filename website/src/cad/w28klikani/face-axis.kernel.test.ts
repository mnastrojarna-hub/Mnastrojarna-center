// MO28-97: kužel náboje (jen kuželové plochy) neměl pro Souosost ani jednu vhodnou plochu – jádro pro web nevydá gp_Cone.
import * as r from "replicad";
import { describe, expect, it } from "vitest";
import { mateFaceInfoOf } from "../asm-kernel";
import { buildDoc } from "../build";
import { entityInfo } from "../inspect";
import { accepts, entKindOf, KIN_SPEC } from "../mate-spec";
import { faceLabel, faceRow, sortFaceRows } from "../mates";
import { measureEnt } from "../measure";
import { testKit } from "../w26vykres/testkit";
import { circleOf3 } from "./face-axis";

const PL = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] };
const body = async (lines: string[]) => {
  const run = await testKit();
  return (await buildDoc((await run(lines)).doc as never)).body as unknown as r.Shape3D;
};

describe("osa rotačních ploch (MO28-97)", () => {
  it("kuželová plocha má osu, úhel a jde vybrat pro Souosost", async () => {
    const b = await body(['nový díl "Kužel"', "skica XZ: čára 610 0 700 150 954 424 954 412 700 133 630 0 uzavřít", "rotovat osa X"]);
    const cones = b.faces.map((f, i) => [f, i] as const).filter(([f]) => (f.geomType as string) === "CONE");
    expect(cones.length).toBeGreaterThanOrEqual(4);
    for (const [, i] of cones) {
      const g = mateFaceInfoOf(b as never, i)!;
      expect(g.kind).toBe("cylinder");
      expect(g.cone).toBe(true);
      expect(Math.abs(g.normal[0])).toBeCloseTo(1, 9);
      expect(Math.hypot(g.origin[1], g.origin[2])).toBeLessThan(1e-9);
      const row = faceRow(i, g, PL)!;
      expect(faceLabel(row).title).toContain("kuželová");
      expect(entKindOf(g)).toBe("cone");
    }
    const [, first] = cones[0];
    expect(entityInfo(b as never, { kind: "face", index: first }).axis).toBeTruthy();
    expect(measureEnt(b as never, { kind: "face", index: first } as never, "F").coneAngle).toBeGreaterThan(1);
  }, 120000);

  it("zaoblení (anuloid) a rotace křivky mají osu; válec je v seznamu před nimi", async () => {
    const b = await body(['nový díl "Čep"', "válec 20 40", "zaoblit 3 hrany kruhové"]);
    const infos = b.faces.map((f, i) => ({ type: f.geomType as string, g: mateFaceInfoOf(b as never, i)!, i }));
    const tor = infos.filter((x) => x.type === "TORUS");
    expect(tor.length).toBeGreaterThan(0);
    for (const t of tor) {
      expect(t.g.turned).toBe(true);
      expect(Math.abs(t.g.normal[2])).toBeCloseTo(1, 6);
      expect(Math.hypot(t.g.origin[0], t.g.origin[1])).toBeLessThan(1e-6);
      expect(entityInfo(b as never, { kind: "face", index: t.i }).rows.some(([, v]) => /^7[^/]*\/ 3/.test(v))).toBe(true);
    }
    const rows = sortFaceRows(infos.map((x) => faceRow(x.i, x.g, PL)).filter((x) => x !== null && x.kind === "cylinder") as never[]) as { turned?: boolean }[];
    expect(rows[0].turned).toBeUndefined();
    expect(rows[rows.length - 1].turned).toBe(true);
  }, 120000);

  it("vazby počítající s poloměrem (tečna, drážka) kužel neberou, osové ano", () => {
    const kinds = (t: "tangent" | "slot" | "hinge" | "perpendicular") => KIN_SPEC[t].slots[0].kinds;
    expect(accepts(kinds("tangent"), "cone")).toBe(false);
    expect(accepts(kinds("slot"), "cone")).toBe(false);
    expect(accepts(kinds("hinge"), "cone")).toBe(true);
    expect(accepts(kinds("perpendicular"), "cone")).toBe(true);
  });

  it("kružnice třemi body", () => {
    const c = circleOf3([5, 0, 2], [0, 5, 2], [-5, 0, 2])!;
    expect(c.radius).toBeCloseTo(5, 9);
    expect(c.center[2]).toBeCloseTo(2, 9);
    expect(circleOf3([0, 0, 0], [1, 0, 0], [2, 0, 0])).toBeNull();
  });
});
