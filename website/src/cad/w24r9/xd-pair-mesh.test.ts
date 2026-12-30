/**
 * Vlna 24, kolo 9 (xd) – RES8-XB-VYKON: hrubá fáze kolizí a vůle (pair-mesh.ts) bez jádra.
 *  - vzdálenost trojúhelníků a sítí = hrubá síla (všechny dvojice trojúhelníků) na náhodných polohách;
 *  - bod uvnitř sítě (paprsky), těleso celé uvnitř druhého → NEROZHODNUTO (průnik nesmí zmizet), dotyk / průnik → nerozhodnuto,
 *    mezera větší než součet mezí odchylek → oddělené s dolní mezí ≤ skutečné vzdálenosti;
 *  - souosý čep v díře s vůlí 0,1 mm (síť válce) → oddělené, čep bez vůle → nerozhodnuto.
 */
import { describe, expect, it } from "vitest";
import { buildPairMesh, meshDistance, meshGap, pointInside, triTri2, type PairMesh } from "../pair-mesh";

/** deterministický generátor (testy se nesmí lišit běh od běhu) */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** kvádr [lo, hi] jako uzavřená síť (normály ven) */
function boxMesh(lo: number[], hi: number[], err = 1e-9): PairMesh {
  const v: number[] = [];
  for (let i = 0; i < 8; i++) v.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const q = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ];
  const t: number[] = [];
  for (const [a, b, c, d] of q) t.push(a, b, c, a, c, d);
  return buildPairMesh(v, t, err);
}

/** trubka (vnější Ø `ro`, vnitřní `ri`; ri = 0 → plný válec) osy Z, výška h, n úseků – vrcholy na přesných kružnicích */
function tubeMesh(ro: number, ri: number, h: number, n: number, err: number): PairMesh {
  const v: number[] = [];
  const t: number[] = [];
  const ring = (r: number, z: number) => {
    const s = v.length / 3;
    for (let k = 0; k < n; k++) v.push(r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n), z);
    return s;
  };
  const o0 = ring(ro, 0);
  const o1 = ring(ro, h);
  for (let k = 0; k < n; k++) {
    const a = o0 + k;
    const b = o0 + ((k + 1) % n);
    const c = o1 + ((k + 1) % n);
    const d = o1 + k;
    t.push(a, b, c, a, c, d);
  }
  if (ri > 0) {
    const i0 = ring(ri, 0);
    const i1 = ring(ri, h);
    for (let k = 0; k < n; k++) {
      const a = i0 + k;
      const b = i0 + ((k + 1) % n);
      const c = i1 + ((k + 1) % n);
      const d = i1 + k;
      t.push(a, c, b, a, d, c);
      // čela (mezikruží)
      t.push(o0 + k, i0 + ((k + 1) % n), o0 + ((k + 1) % n), o0 + k, i0 + k, i0 + ((k + 1) % n));
      t.push(o1 + k, o1 + ((k + 1) % n), i1 + ((k + 1) % n), o1 + k, i1 + ((k + 1) % n), i1 + k);
    }
  } else {
    const c0 = v.length / 3;
    v.push(0, 0, 0);
    const c1 = v.length / 3;
    v.push(0, 0, h);
    for (let k = 0; k < n; k++) {
      t.push(c0, o0 + ((k + 1) % n), o0 + k);
      t.push(c1, o1 + k, o1 + ((k + 1) % n));
    }
  }
  return buildPairMesh(v, t, err);
}

/** náhodná rotace (kvaternion) a posun → 12 čísel [R po řádcích, t] */
function randomM(r: () => number, span: number): number[] {
  let [a, b, c, d] = [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5];
  const l = Math.hypot(a, b, c, d);
  [a, b, c, d] = [a / l, b / l, c / l, d / l];
  return [
    a * a + b * b - c * c - d * d,
    2 * (b * c - a * d),
    2 * (b * d + a * c),
    2 * (b * c + a * d),
    a * a - b * b + c * c - d * d,
    2 * (c * d - a * b),
    2 * (b * d - a * c),
    2 * (c * d + a * b),
    a * a - b * b - c * c + d * d,
    (r() - 0.5) * span,
    (r() - 0.5) * span,
    (r() - 0.5) * span,
  ];
}

/** vzdálenost sítí hrubou silou (všechny dvojice trojúhelníků) */
function bruteDistance(A: PairMesh, B: PairMesh, m: number[]): number {
  const P = new Float64Array(18);
  let best = Infinity;
  for (let ta = 0; ta < A.triangles; ta++)
    for (let tb = 0; tb < B.triangles; tb++) {
      for (let k = 0; k < 3; k++) {
        const va = A.tri[ta * 3 + k] * 3;
        P[k * 3] = A.pos[va];
        P[k * 3 + 1] = A.pos[va + 1];
        P[k * 3 + 2] = A.pos[va + 2];
        const vb = B.tri[tb * 3 + k] * 3;
        const [x, y, z] = [B.pos[vb], B.pos[vb + 1], B.pos[vb + 2]];
        P[9 + k * 3] = m[0] * x + m[1] * y + m[2] * z + m[9];
        P[10 + k * 3] = m[3] * x + m[4] * y + m[5] * z + m[10];
        P[11 + k * 3] = m[6] * x + m[7] * y + m[8] * z + m[11];
      }
      best = Math.min(best, triTri2(P));
    }
  return Math.sqrt(best);
}

const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const shiftM = (x: number, y: number, z: number) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];

describe("RES8-XB-VYKON – hrubá fáze kolizí (sítě s mezí odchylky)", () => {
  it("vzdálenost dvou trojúhelníků = hustý vzorek bodů (náhodné polohy), protínající se = 0", () => {
    const r = rng(7);
    const P = new Float64Array(18);
    for (let it = 0; it < 300; it++) {
      for (let k = 0; k < 18; k++) P[k] = (r() - 0.5) * 4 + (k >= 9 && k % 3 === 0 ? r() * 2 : 0);
      const d = Math.sqrt(triTri2(P));
      // hustý vzorek barycentrických souřadnic obou trojúhelníků – horní mez skutečné vzdálenosti
      let s = Infinity;
      const N = 24;
      const pts = (o: number) => {
        const out: number[][] = [];
        for (let i = 0; i <= N; i++)
          for (let j = 0; i + j <= N; j++) {
            const u = i / N;
            const v = j / N;
            const w = 1 - u - v;
            out.push([0, 1, 2].map((c) => w * P[o + c] + u * P[o + 3 + c] + v * P[o + 6 + c]));
          }
        return out;
      };
      const pa = pts(0);
      const pb = pts(9);
      for (const a of pa) for (const b of pb) s = Math.min(s, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      expect(d).toBeLessThanOrEqual(s + 1e-9);
      // vzorek je hustý: skutečné minimum je nejvýš o krok vzorku menší
      expect(s - d).toBeLessThan(0.6);
    }
  });

  it("vzdálenost sítí = hrubá síla (kvádry, válce, náhodné polohy); zastavení pod mezí vrátí hodnotu ≤ mez", () => {
    const r = rng(11);
    const shapes = [boxMesh([0, 0, 0], [3, 2, 1]), tubeMesh(2, 0, 3, 24, 0), tubeMesh(3, 1.5, 2, 20, 0), boxMesh([-1, -1, -1], [1, 1, 1])];
    for (let it = 0; it < 60; it++) {
      const A = shapes[it % shapes.length];
      const B = shapes[(it * 7 + 1) % shapes.length];
      const m = randomM(r, 14);
      const d = meshDistance(A, B, m);
      const b = bruteDistance(A, B, m);
      expect(Math.abs(d - b), `poloha ${it}`).toBeLessThan(1e-9);
      for (const cap of [0.5, 3, 40]) expect(Math.abs(meshDistance(A, B, m, -1, undefined, cap) - Math.min(b, cap)), `mez ${cap}, poloha ${it}`).toBeLessThan(1e-9);
      if (b > 0.5) expect(meshDistance(A, B, m, 0.25)).toBeGreaterThan(0.25);
      else expect(meshDistance(A, B, m, 0.5)).toBeLessThanOrEqual(0.5);
    }
  });

  it("bod uvnitř sítě: kvádr a trubka (otvor je vně)", () => {
    const B = boxMesh([0, 0, 0], [4, 3, 2]);
    expect(pointInside(B, [1, 1, 1])).toBe(true);
    expect(pointInside(B, [3.9, 2.9, 1.9])).toBe(true);
    expect(pointInside(B, [5, 1, 1])).toBe(false);
    expect(pointInside(B, [2, 1.5, -0.1])).toBe(false);
    const T = tubeMesh(3, 1.5, 2, 32, 0);
    expect(pointInside(T, [2.2, 0, 1])).toBe(true);
    expect(pointInside(T, [0, 0, 1])).toBe(false); // v otvoru
    expect(pointInside(T, [0, 3.5, 1])).toBe(false);
  });

  it("oddělené kvádry → separated, dolní mez ≤ skutečná vzdálenost; dotyk a průnik → nerozhodnuto", () => {
    const A = boxMesh([0, 0, 0], [1, 1, 1], 0.01);
    const B = boxMesh([0, 0, 0], [1, 1, 1], 0.01);
    const g = meshGap(A, B, shiftM(1.5, 0, 0));
    expect(g.separated).toBe(true);
    expect(g.lb).toBeGreaterThan(0);
    expect(g.lb).toBeLessThanOrEqual(0.5);
    // mezera menší než součet mezí odchylek (0,02) → nerozhodnuto (přesný výpočet)
    expect(meshGap(A, B, shiftM(1.015, 0, 0)).separated).toBe(false);
    // dotyk ploch a průnik
    expect(meshGap(A, B, shiftM(1, 0, 0)).separated).toBe(false);
    expect(meshGap(A, B, shiftM(0.5, 0.2, 0.1)).separated).toBe(false);
  });

  it("těleso celé uvnitř druhého (plochy daleko od sebe) → NEROZHODNUTO – průnik nesmí zmizet; v otvoru trubky → oddělené", () => {
    const big = boxMesh([0, 0, 0], [10, 10, 10], 0.001);
    const small = boxMesh([0, 0, 0], [1, 1, 1], 0.001);
    expect(meshDistance(big, small, shiftM(4, 4, 4))).toBeGreaterThan(3);
    expect(meshGap(big, small, shiftM(4, 4, 4)).separated).toBe(false);
    expect(meshGap(small, big, shiftM(-4, -4, -4)).separated).toBe(false);
    // kvádr v otvoru trubky (vně materiálu) – oddělené
    const tube = tubeMesh(5, 3, 4, 48, 0.001);
    const g = meshGap(tube, small, shiftM(-0.5, -0.5, 1));
    expect(g.separated).toBe(true);
    expect(g.lb).toBeGreaterThan(1);
  });

  it("souosé díly: čep v díře s vůlí 0,1 mm → oddělené při každém natočení; bez vůle → nerozhodnuto", () => {
    const n = 64;
    // síť válce s vrcholy na kružnici leží uvnitř; mez odchylky = průhyb tětivy
    const sag = (r: number) => r * (1 - Math.cos(Math.PI / n));
    const hole = tubeMesh(8, 5.1, 10, n, 2 * sag(5.1) + 1e-6);
    const pin = tubeMesh(5, 0, 14, n, 2 * sag(5) + 1e-6);
    for (const deg of [0, 7.5, 33, 90]) {
      const a = (deg * Math.PI) / 180;
      const m = [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1, 0, 0, -2];
      const g = meshGap(hole, pin, m);
      expect(g.separated, `${deg}°`).toBe(true);
      expect(g.lb).toBeLessThanOrEqual(0.1);
      expect(g.lb).toBeGreaterThan(0.03);
    }
    const tight = tubeMesh(5.1, 0, 14, n, 2 * sag(5.1) + 1e-6);
    expect(meshGap(hole, tight, [...I.slice(0, 9), 0, 0, -2]).separated).toBe(false);
  });
});
