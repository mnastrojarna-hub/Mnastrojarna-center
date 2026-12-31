/** VE28-15: úsporný zápis STEP – shodné body a křivky jednou, obsah beze změny. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { exactCheck } from "../check";
import { writeStepFile } from "../formats/export";
import { refinePcurves } from "../formats/step-pcurves";
import { realKernel } from "../w26drobnosti/real-run";
import { volumeOf } from "../w28motor/spline-mass";
import { nurbsAt } from "./slim-nurbs";
import { compactStep } from "./step-compact";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const file = (data: string) => `ISO-10303-21;\nHEADER;\nFILE_NAME('a','2000-01-01T00:00:00',(''),(\n    ''),'','','');\nENDSEC;\nDATA;\n${data}ENDSEC;\nEND-ISO-10303-21;\n`;
const data = (s: string) => s.slice(s.indexOf("DATA;\n") + 6, s.lastIndexOf("ENDSEC;"));
const pack = (s: string) => data(dec(compactStep(enc(file(s)))));

describe("úsporný zápis STEP (VE28-15)", () => {
  it("shodné body, přímky a obrazy křivek jsou jednou, vrcholy a plochy zůstanou zvlášť", () => {
    const out = pack(`#1 = VERTEX_POINT('',#2);
#2 = CARTESIAN_POINT('',(1.,2.,3.));
#3 = VERTEX_POINT('',#4);
#4 = CARTESIAN_POINT('',(1.,2.,3.
    ));
#5 = LINE('',#6,#7);
#6 = CARTESIAN_POINT('',(1.,2.,3.));
#7 = VECTOR('',#8,1.);
#8 = DIRECTION('',(0.,0.,1.));
#9 = LINE('',#10,#11);
#10 = CARTESIAN_POINT('',(1.,2.,3.));
#11 = VECTOR('',#12,1.);
#12 = DIRECTION('',(-0.,0.,1.));
#13 = CYLINDRICAL_SURFACE('',#5,8.);
#14 = CYLINDRICAL_SURFACE('',#9,8.);
`);
    expect(out).toBe(`#1=VERTEX_POINT('',#2);
#2=CARTESIAN_POINT('',(1.,2.,3.));
#3=VERTEX_POINT('',#2);
#4=LINE('',#2,#5);
#5=VECTOR('',#6,1.);
#6=DIRECTION('',(0.,0.,1.));
#7=CYLINDRICAL_SURFACE('',#4,8.);
#8=CYLINDRICAL_SURFACE('',#4,8.);
`);
  });

  it("čísla mají stejnou hodnotu, texty se nemění", () => {
    const nums = ["3.538377108868E+03", "-1.67E-02", "9.72529158485E-02", "1.E+03", "1.E+12", "-3.5E+01", "4.2E-07", "2.5E+00", "-1.234E-03", "7.E-01", "12.5", "-397.55263157894"];
    const out = pack(`#1 = TEST('a  E+03 #7 ''x''; 1.5E+03',(${nums.join(",\n    ")}),.ELLIPTIC_ARC.,$,*);\n`).replace(/,\n/g, ",");
    expect(out).toContain("'a  E+03 #7 ''x''; 1.5E+03'");
    expect(out).toContain(".ELLIPTIC_ARC.,$,*");
    const got = out.slice(out.lastIndexOf("',(") + 3).split(")")[0].split(",");
    expect(got.map(Number)).toEqual(nums.map(Number));
    expect(got.every((x) => x.includes("."))).toBe(true);
    expect(got.join().length).toBeLessThan(nums.join().length);
  });

  it("neznámý zápis zůstane, jak je; podruhé už se nic nemění", () => {
    for (const s of ["něco jiného", file("#1 = A(\n"), file("/* pozn */ #1 = A();\n"), file("#1 = LINE('',#2,#3);\n")]) {
      const b = enc(s);
      expect(compactStep(b)).toBe(b);
    }
    const once = compactStep(enc(file("#5 = CARTESIAN_POINT('',(1.E+01,2.));\n#9 = CARTESIAN_POINT('',(10.,\n  2.));\n#12 = X(#9,#5);\n")));
    expect(data(dec(once))).toBe("#1=CARTESIAN_POINT('',(10.,2.));\n#2=X(#1,#1);\n");
    expect(dec(compactStep(once))).toBe(dec(once));
  });

  it("volná plocha: bod a derivace racionální plochy (čtvrtina válce)", () => {
    const q = Math.SQRT1_2;
    const f = nurbsAt([9, 1, 0, 0, 0, 2, 1, 3, 2, 2, 2, 1, 0, 0, 1, 1, 0, 5, 1, 1, 1, 0, q, 1, 1, 5, q, 0, 1, 0, 1, 0, 1, 5, 1, 0, 3, 1, 3, 0, 2, 5, 2])!;
    for (const [u, v] of [[0, 0], [0.3, 1], [0.77, 4.5], [1, 5]]) {
      const { p, du, dv } = f.at(u, v);
      expect(Math.hypot(p[0], p[1])).toBeCloseTo(1, 12);
      expect(p[2]).toBeCloseTo(v, 12);
      expect(p[0] * du[0] + p[1] * du[1]).toBeCloseTo(0, 12);
      expect(dv).toEqual([expect.closeTo(0, 12), expect.closeTo(0, 12), expect.closeTo(1, 12)]);
      const h = u < 0.5 ? 1e-6 : -1e-6;
      expect((f.at(u + h, v).p[0] - p[0]) / h).toBeCloseTo(du[0], 4);
    }
  });

  describe("s jádrem", () => {
    beforeAll(async () => void (await realKernel()), 120_000);

    it("trubka s řadou příčných děr: soubor aspoň o třetinu menší a po načtení totéž přesně platné těleso", async () => {
      let body = r.makeCylinder(40, 60).cut(r.makeCylinder(37, 60)) as r.Shape3D;
      const holes = Array.from({ length: 16 }, (_, i) => r.makeCylinder(5, 60, [0, 0, 30], [1, 0, 0]).rotate((360 / 16) * i, [0, 0, 0], [0, 0, 1]) as r.Shape3D);
      for (const h of holes) body = body.cut(h) as r.Shape3D;
      const bytes = writeStepFile(body);
      const old = await body.blobSTEP().arrayBuffer();
      expect(bytes.length).toBeLessThan(0.66 * old.byteLength);
      const back = (await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D;
      expect(exactCheck(back).valid).toBe(true);
      expect([back.faces.length, back.edges.length]).toEqual([body.faces.length, body.edges.length]);
      expect(r.measureVolume(back) / r.measureVolume(body)).toBeCloseTo(1, 7);
      const [a, b] = [back.boundingBox.bounds.flat(), body.boundingBox.bounds.flat()];
      a.forEach((x, i) => expect(Math.abs(x - b[i])).toBeLessThan(1e-3));
    }, 120_000);

    it("lopatka s volným listem: průsečnice s přírubou o stovkách bodů se zjednoduší a těleso zůstane přesně platné", async () => {
      const section = (z: number, k: number, turn: number) =>
        (r.drawPointsInterpolation(Array.from({ length: 13 }, (_, i): [number, number] => {
          const a = (2 * Math.PI * (i % 12)) / 12;
          const [x, y] = [30 * k * Math.cos(a), k * (6 * Math.sin(a) + 5 * Math.cos(2 * a))];
          return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
        }), {}, { closeShape: true }).sketchOnPlane("XY", z) as r.Sketch);
      const blade = section(0, 1, 0).loftWith([section(50, 0.9, 0.2), section(100, 0.75, 0.5)], { ruled: false }) as r.Shape3D;
      const hub = r.makeCylinder(70, 200, [0, -100, -50], [0, 1, 0]) as r.Shape3D;
      const body = blade.fuse(hub) as r.Shape3D;
      const log: string[] = [];
      refinePcurves(body, (m) => log.push(m));
      const [, edges, before, after] = log.map((l) => /zjednodušeno hran (\d+): řídicích bodů (\d+) → (\d+)/.exec(l)).find(Boolean)!.map(Number);
      const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
      expect(exactCheck(back).valid).toBe(true);
      expect(edges).toBeGreaterThan(0);
      expect(after).toBeLessThan(0.6 * before);
      expect(volumeOf(back) / volumeOf(body)).toBeCloseTo(1, 7);
    }, 120_000);
  });
});
