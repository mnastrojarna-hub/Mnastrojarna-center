/** VE28-10: zápis STEP nese průsečnice úsporně a síť zobrazení mu nevadí. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { exactCheck } from "../check";
import { writeStepFile } from "../formats/export";
import { refinePcurves } from "../formats/step-pcurves";
import { interpolateCurve } from "../spline-occ";
import type { Vec3 } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { volumeOf } from "../w28motor/spline-mass";
import { slimBrep, stripMesh } from "./slim-brep";
import { evaluator, readSpline } from "./slim-spline";

type Text = { BRepToolsWrapper: { Write(s: unknown): string; Read(t: string): never } };
const oc = () => r.getOC() as unknown as Text;
const write = (s: r.AnyShape) => oc().BRepToolsWrapper.Write(s.wrapped);

/** kužel s vybráním ve tvaru lopatky, které ho protíná šikmo */
function casing(): r.Shape3D {
  const pts = Array.from({ length: 12 }, (_, i): Vec3 => {
    const a = (2 * Math.PI * i) / 12;
    const x = (1 + Math.cos(a)) / 2;
    return [300 * x - 150, 45 * Math.sin(a) * (0.35 + 0.65 * x) + 30 * Math.sin(Math.PI * x), 0];
  });
  const { edge } = interpolateCurve(pts, { periodic: true });
  const window = r.basicFaceExtrusion(r.makeFace(r.assembleWire([edge])), new r.Vector([0, 0, 900])) as r.Shape3D;
  const body = r.draw([600, -400]).lineTo([700, 400]).lineTo([640, 400]).lineTo([540, -400]).close().sketchOnPlane("XZ").revolve() as r.Shape3D;
  return body.cut(window.rotate(90, [0, 0, 0], [0, 1, 0]).rotate(17, [0, 0, 0], [1, 0, 0])) as r.Shape3D;
}
/** řídicí body všech křivek textu */
const poles = (t: string) => [...t.matchAll(/^7 [01] [01] +\d+ (\d+) \d+/gm)].reduce((s, m) => s + +m[1], 0);

describe("úsporné průsečnice ve STEP (VE28-10)", () => {
  let body: r.Shape3D;
  beforeAll(async () => {
    await realKernel();
    body = casing();
  }, 120_000);

  it("zpřesněný tvar má výrazně méně bodů, je přesně platný a objem se nezmění; síť na tělese výsledek nemění", () => {
    const log: string[] = [];
    const ref = refinePcurves(body, (m) => log.push(m))!;
    const [, before, after] = log.map((l) => /zjednodušeno hran \d+: řídicích bodů (\d+) → (\d+)/.exec(l)).find(Boolean)!.map(Number);
    expect(ref.curves3d).toBeGreaterThan(0);
    expect(after).toBeLessThan(0.7 * before);
    expect(exactCheck(ref.shape).valid).toBe(true);
    expect(volumeOf(ref.shape as r.Shape3D) / volumeOf(body)).toBeCloseTo(1, 7);
    body.mesh({ tolerance: 0.5, angularTolerance: 0.2 });
    const meshed = refinePcurves(body)!;
    expect(poles(write(meshed.shape))).toBe(poles(write(ref.shape)));
  });

  it("soubor STEP se načte jako platné těleso stejného objemu", async () => {
    const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
    expect(exactCheck(back).valid).toBe(true);
    expect(volumeOf(back) / volumeOf(body)).toBeCloseTo(1, 7);
  });

  it("text bez sítě jádro přečte jako tentýž tvar; tvar bez sítě se nemění", () => {
    const s = body.clone();
    s.mesh({ tolerance: 0.5, angularTolerance: 0.2 });
    const full = write(s);
    const bare = stripMesh(full.split("\n")).join("\n");
    expect(bare.length).toBeLessThan(full.length);
    const back = r.cast(oc().BRepToolsWrapper.Read(bare)) as r.Shape3D;
    expect([back.faces.length, back.edges.length]).toEqual([s.faces.length, s.edges.length]);
    expect(volumeOf(back)).toBeCloseTo(volumeOf(s), 3);
    const again = write(back);
    expect(stripMesh(again.split("\n")).join("\n").replace(/\s+/g, " ")).toBe(again.replace(/\s+/g, " "));
  });

  it("těleso bez dlouhých křivek a neznámý zápis zůstanou, jak jsou", () => {
    expect(slimBrep(write(r.makeCylinder(10, 20)), 3e-8)?.edges).toBe(0);
    expect(slimBrep("něco jiného", 3e-8)).toBeNull();
  });

  it("uzavřená křivka: rozvinutí v rozsahu švu dává tytéž body", () => {
    // kružnicová smyčka stupně 2 o čtyřech bodech, perioda 4
    const c = readSpline([7, 0, 1, 2, 4, 5, 1, 0, 0, 1, -1, 0, 0, -1, 0, 1, 1, 1, 2, 1, 3, 1, 4, 1], 2)!;
    const at = evaluator(c);
    const [p, q] = [new Float64Array(2), new Float64Array(2)];
    at(0, p);
    at(4, q);
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1e-12);
  });
});
