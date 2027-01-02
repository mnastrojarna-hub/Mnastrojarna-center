/** LT28-19: dutý dlouhý díl (válec podvozku) – hrubá síť řešiče dřív vznikla jen ze 60 krychlí celého kvádru a kroků bylo dvakrát víc */
import { expect, it } from "vitest";
import { tetMesh } from "./mesh";
import { cg, holds, loadVector, Precond, stiffness } from "./solve";

/** trubka: 0 vnější plášť, 1 díra, 2 spodek, 3 vršek */
const tube = (R: number, r: number, L: number, n = 64) => {
  const v: number[] = [];
  const t: number[] = [];
  const f: number[] = [];
  const ring = (q: number, z: number) => Array.from({ length: n }, (_, i) => (v.push(q * Math.cos((2 * Math.PI * i) / n), q * Math.sin((2 * Math.PI * i) / n), z), v.length / 3 - 1));
  const [a, b, c, d] = [ring(R, 0), ring(R, L), ring(r, 0), ring(r, L)];
  const quad = (p: number, q: number, s: number, u: number, face: number) => (t.push(p, q, s, p, s, u), f.push(face, face));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    quad(a[i], a[j], b[j], b[i], 0);
    quad(c[j], c[i], d[i], d[j], 1);
    quad(c[i], c[j], a[j], a[i], 2);
    quad(b[i], b[j], d[j], d[i], 3);
  }
  return { v, t, f };
};

it("trubka 240/180 × 900: ohyb podle vzorce a řešení do 110 kroků", { timeout: 180_000 }, () => {
  const m = tetMesh(tube(120, 90, 900), 22);
  const mat = { E: 210_000, nu: 0.3, rho: 7850 } as never;
  const sup = [{ faces: [3] }] as never;
  const K = stiffness(m, mat);
  const r = cg(K, new Precond(K, m.x, holds(m, sup)), loadVector(m, mat, { force: [{ faces: [2], f: [10_000, 0, 0] }] } as never));
  let end = 0;
  for (let i = 0; i < r.u.length; i += 3) if (m.x[i + 2] < 1) end = Math.max(end, r.u[i]);
  // konzola: F·L³/3EI + smyk tenké trubky 2·F·L/(G·A)
  const I = (Math.PI / 64) * (240 ** 4 - 180 ** 4);
  const A = (Math.PI / 4) * (240 ** 2 - 180 ** 2);
  const want = (10_000 * 900 ** 3) / (3 * 210_000 * I) + (2 * 10_000 * 900) / (80_769 * A);
  expect(Math.abs(end / want - 1)).toBeLessThan(0.03);
  expect(r.steps).toBeLessThan(110); // dřív 177
});
