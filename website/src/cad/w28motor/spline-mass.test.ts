/** MO28-15: objem, plocha, těžiště a setrvačnost těles s plochami z hladkých křivek (jádro bylo až o 29 % vedle). */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import "../ext/index";
import "../feat/index";
import { interpolateCurve } from "../spline-occ";
import { emptyDoc, type Feature, type Vec3 } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { kernelInertia } from "./inertia";
import { splineMass, volumeOf } from "./spline-mass";

/** profil lopatky o `n` bodech, uzavřená křivka; obsah a statický moment z jemného mnohoúhelníku */
function blade(n: number, dy = 0) {
  const T = (x: number) => 60 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const pts = Array.from({ length: n }, (_, i): Vec3 => {
    const a = (2 * Math.PI * i) / n;
    const x = (1 + Math.cos(a)) / 2;
    return [100 * x, T(x) * Math.sign(Math.sin(a) + 1e-12) + 8 * Math.sin(Math.PI * x) + dy, 0];
  });
  const { edge } = interpolateCurve(pts, { periodic: true });
  const oc = r.getOC() as unknown as { BRepAdaptor_Curve: new (e: unknown) => { FirstParameter(): number; LastParameter(): number; Value(t: number): { X(): number; Y(): number } } };
  const ad = new oc.BRepAdaptor_Curve(edge.wrapped);
  const [a, b] = [ad.FirstParameter(), ad.LastParameter()];
  const Q = Array.from({ length: 20001 }, (_, i) => ad.Value(a + ((b - a) * i) / 20000)).map((p) => [p.X(), p.Y()]);
  let [area, my] = [0, 0];
  for (let i = 0; i + 1 < Q.length; i++) {
    const c = Q[i][0] * Q[i + 1][1] - Q[i + 1][0] * Q[i][1];
    area += c / 2;
    my += (c * (Q[i][1] + Q[i + 1][1])) / 6;
  }
  return { face: r.makeFace(r.assembleWire([edge])), area: Math.abs(area), my: Math.abs(my) };
}

describe("přesný objem těles z křivek (MO28-15)", () => {
  beforeAll(async () => void (await realKernel()), 120_000);

  it.each([8, 30])("lopatka z %i bodů: vysunutí, natočení, díra, rotace", (n) => {
    const b = blade(n);
    const s = r.basicFaceExtrusion(b.face, new r.Vector([0, 0, 20])) as r.Shape3D;
    const m = splineMass(s)!;
    expect(m.volume / (20 * b.area)).toBeCloseTo(1, 6);
    expect(m.com[2]).toBeCloseTo(10, 8);
    const turned = s.clone().rotate(30, [0, 0, 0], [1, 1, 0]).translate([50, 60, 70]) as r.Shape3D;
    expect(volumeOf(turned) / m.volume).toBeCloseTo(1, 9);
    // stopa tenzoru setrvačnosti se natočením nemění
    const tr = (I: readonly number[]) => I[0] + I[4] + I[8];
    expect(tr(splineMass(turned)!.inertia.I) / tr(m.inertia.I)).toBeCloseTo(1, 7);
    const drilled = s.cut(r.makeCylinder(2, 40, [40, 8, -5], [0, 0, 1]));
    expect(volumeOf(drilled)).toBeCloseTo(m.volume - Math.PI * 4 * 20, 4);
    const ring = blade(n, 60);
    expect(volumeOf(r.revolution(ring.face, [0, 0, 0], [1, 0, 0]) as r.Shape3D) / (2 * Math.PI * ring.my)).toBeCloseTo(1, 6);
  });

  it("pružina: racionální plocha vysokého stupně (objem = průřez × délka drátu)", async () => {
    const f = { id: "o", name: "Pružina 1", type: "spring", radius: 10, pitch: 5, turns: 8, wire: 2, position: [0, 0, 0], axis: "Z", mode: "new" } as Feature;
    const body = (await buildDoc({ ...emptyDoc("Pružina"), features: [f] })).body!;
    expect(splineMass(body)!.volume / (Math.PI * 8 * Math.hypot(20 * Math.PI, 5))).toBeCloseTo(1, 5);
  });

  it("na tělesech bez křivek souhlasí s jádrem (koule, válec, anuloid, zaoblení, průnik válců)", () => {
    const cyl = r.makeCylinder(20, 50, [5, 0, 0], [0, 0, 1]);
    const list = [
      r.makeSphere(15).translate([10, 5, 3]),
      r.drawCircle(5).translate(20, 3).sketchOnPlane("XZ").revolve(),
      r.makeBox([0, 0, 0], [30, 25, 40]).fillet(4),
      cyl.clone().cut(r.makeCylinder(12, 80, [-30, 3, 25], [1, 0, 0])),
      cyl,
    ] as r.Shape3D[];
    for (const s of list) {
      expect(splineMass(s)).toBeNull();
      const m = splineMass(s, true)!;
      const k = r.measureShapeVolumeProperties(s);
      const I = kernelInertia(k.wrapped)!;
      expect(m.volume / k.volume).toBeCloseTo(1, 7);
      expect(m.area / r.measureArea(s)).toBeCloseTo(1, 5);
      m.com.forEach((v, i) => expect(v).toBeCloseTo(I.com[i], 3));
      m.inertia.I.forEach((v, i) => expect(Math.abs(v - I.I[i])).toBeLessThan(0.1));
    }
  });
});
