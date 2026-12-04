/**
 * Vlna 24, kolo 4, stopa x3a – PL-020: G0 výplň PROSTOROVÉ smyčky = Coonsova plocha s přesnými hranicemi (hrany smyčky
 * jsou izočáry B-splajnu). Dřív MakeFilling hranice jen aproximoval a přesná kontrola výplň odmítla. Ověřuje 3/4/5/6/8 stran
 * (úsečky i oblouky), přesnou platnost plochy, STEP po zpětném načtení, žádné vyboulení mimo obálku smyčky; rovinná smyčka
 * a G1 / G2 zůstávají beze změny. Neutrální geometrie: lomené čáry v prostoru, plocha tvaru L.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { writeStepFile } from "../formats/export";
import { nSidedFill } from "../surf-a";
import { emptyDoc, type CadDoc, type Feature, type Vec3 } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

/** lomená čára v prostoru (uzavřená) s úsečkami; `arcAt` = strana k jako kruhový oblouk přes bod vychýlený o `bulge` */
function loopWire(P: Vec3[], arcAt: number[] = [], bulge: Vec3 = [0, 0, 0]): r.Wire {
  const edges = P.map((a, k) => {
    const b = P[(k + 1) % P.length];
    if (!arcAt.includes(k)) return r.makeLine(a, b);
    const m: Vec3 = [(a[0] + b[0]) / 2 + bulge[0], (a[1] + b[1]) / 2 + bulge[1], (a[2] + b[2]) / 2 + bulge[2]];
    return r.makeThreePointArc(a, m, b);
  });
  return r.assembleWire(edges);
}
/** K vrcholů na kružnici R se zvlněním výšky h·cos(2θ + φ) – smyčka není rovinná */
const skew = (K: number, R = 20, h = 6, phi = 0.3): Vec3[] => Array.from({ length: K }, (_, k) => {
  const t = (2 * Math.PI * k) / K;
  return [R * Math.cos(t), R * Math.sin(t), h * Math.cos(2 * t + phi)];
});
const bboxOf = (pts: Vec3[]) => [0, 1, 2].map((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]);

async function stepValid(face: r.Face) {
  const back = (await r.importSTEP(new Blob([writeStepFile(face as unknown as r.Shape3D) as BlobPart]))) as r.AnyShape;
  return exactCheck(back);
}

describe("PL-020 (x3a): G0 výplň prostorové smyčky – Coonsova plocha s přesnými hranicemi", () => {
  it("4, 5, 6 a 8 stran (úsečky; trojúhelník z úseček je vždy rovinný): přesně platná, hrany smyčky leží na ploše přesně, STEP po načtení platný, bez vyboulení", async () => {
    for (const K of [4, 5, 6, 8]) {
      const P = skew(K);
      const w = loopWire(P);
      const res = nSidedFill(w, w.edges.map((_, i) => i), 0);
      expect(res.coons, `K=${K}`).toBe(true);
      expect(res.g0, `K=${K}`).toBe(0);
      expect(res.face.geomType, `K=${K}`).toBe("BSPLINE_SURFACE");
      expect(exactCheck(res.face).valid, `K=${K}`).toBe(true);
      // hrany smyčky na ploše: body každé hrany mají od plochy vzdálenost ~0
      for (const e of w.edges)
        for (const t of [0.13, 0.5, 0.87]) {
          const p = e.pointAt(t);
          expect(r.measureDistanceBetween(r.makeVertex([p.x, p.y, p.z]), res.face), `K=${K}`).toBeLessThan(1e-7);
        }
      // obálka plochy uvnitř obálky smyčky (mřížka bodů plochy)
      const bb = bboxOf(P);
      for (let i = 0; i <= 10; i++)
        for (let j = 0; j <= 10; j++) {
          const q = res.face.pointOnSurface(i / 10, j / 10);
          [q.x, q.y, q.z].forEach((x, k) => {
            expect(x, `K=${K}`).toBeGreaterThanOrEqual(bb[k][0] - 1e-6);
            expect(x, `K=${K}`).toBeLessThanOrEqual(bb[k][1] + 1e-6);
          });
        }
      const f = await stepValid(res.face);
      expect(f.valid, `K=${K} STEP`).toBe(true);
      expect(f.badFaces, `K=${K} STEP`).toBe(0);
    }
  }, 120_000);

  it("strany z oblouků (3, 4 a 5 stran, jeden / dva oblouky mimo rovinu): přesná výplň, STEP platný, bez vyboulení", async () => {
    for (const [K, arcs] of [[3, [0]], [4, [0]], [5, [1, 3]]] as [number, number[]][]) {
      const w = loopWire(skew(K), arcs, [0, 0, 3]);
      const res = nSidedFill(w, w.edges.map((_, i) => i), 0);
      expect(res.coons, `K=${K}`).toBe(true);
      expect(exactCheck(res.face).valid, `K=${K}`).toBe(true);
      expect((await stepValid(res.face)).valid, `K=${K}`).toBe(true);
      // obálka plochy uvnitř obálky smyčky (body hran včetně oblouků)
      const pts: Vec3[] = w.edges.flatMap((e) => Array.from({ length: 1025 }, (_, i) => e.pointAt(i / 1024)).map((p) => [p.x, p.y, p.z] as Vec3));
      const bb = bboxOf(pts);
      for (let i = 0; i <= 10; i++)
        for (let j = 0; j <= 10; j++) {
          const q = res.face.pointOnSurface(i / 10, j / 10);
          [q.x, q.y, q.z].forEach((x, k) => {
            expect(x, `K=${K}`).toBeGreaterThanOrEqual(bb[k][0] - 1e-6);
            expect(x, `K=${K}`).toBeLessThanOrEqual(bb[k][1] + 1e-6);
          });
        }
    }
  }, 120_000);

  it("rovinná smyčka zůstává přesnou rovinou (beze změny), G1 prostorové smyčky jde dál přes MakeFilling", () => {
    for (const flat of [loopWire(skew(5, 20, 0)), loopWire(skew(3))]) {
      const a = nSidedFill(flat, flat.edges.map((_, i) => i), 0);
      expect(a.coons).toBeUndefined();
      expect(a.face.geomType).toBe("PLANE");
    }
    // G1 bez sousedních ploch – hrany jen G0 přes MakeFilling (žádná Coonsova cesta)
    const sk = loopWire(skew(4));
    const b = nSidedFill(sk, sk.edges.map((_, i) => i), 1);
    expect(b.coons).toBeUndefined();
  });
});

describe("PL-020 (x3a): prvek Výplň N-stran G0 na okraji plochy tvaru L (prostorová šestiúhelníková smyčka)", () => {
  const F = (x: object) => x as unknown as Feature;
  const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Plocha L"), features });
  const sk = F({ id: "s", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "YZ", offset: 0 }, entities: [{ id: "a", type: "line", a: [0, 0], b: [10, 0] }, { id: "b", type: "line", a: [10, 0], b: [10, 5] }] });
  const ex = F({ id: "x", name: "Plošné vysunutí 1", type: "ext", ext: "surf.extrude", data: { sketchId: "s", distance: 20, symmetric: false, reverse: false } });
  it("G0: výplň přijata (dřív odmítnuta přesnou kontrolou), model i STEP přesně platné, obálka beze změny; G1 dál projde", async () => {
    for (const continuity of ["G0", "G1"]) {
      const res = await buildDoc(doc([sk, ex, F({ id: "f", name: "Výplň 1", type: "ext", ext: "surf.fill", data: { edges: [0, 1, 3, 4, 5, 6], continuity, sew: false } })]));
      const st = res.status.find((s) => s.id === "f");
      expect(st?.ok, `${continuity}: ${st?.error}`).toBe(true);
      const body = res.body as r.Shape3D;
      expect(body.faces.length, continuity).toBe(3);
      expect(exactCheck(body).valid, continuity).toBe(true);
      if (continuity === "G0") {
        // G0 bez vyboulení: obálka = obálka plochy L (G1 výplň se tečně k L vyklene pod z = 0 – tak je to správně)
        const bb = body.boundingBox.bounds;
        expect(bb[0].map((x) => Math.round(x * 1e6) / 1e6 + 0)).toEqual([0, 0, 0]);
        expect(bb[1].map((x) => Math.round(x * 1e6) / 1e6 + 0)).toEqual([20, 10, 5]);
        const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.AnyShape;
        expect(exactCheck(back).valid).toBe(true);
      }
    }
  }, 120_000);
});
