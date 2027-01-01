/** Vlna 28, 3T28-01 – soubor pro tisk: natočené kusy na podložce jako 3MF nebo STL a jeho zpětné přečtení. */
import { parse3MF, parseSTL, write3MF, writeBinarySTL, type TriMesh } from "../formats/mesh-io";
import type { Vec3 } from "../types";
import type { PrintIn, PrintOut } from "./job";
import { apply, shapeOf, solidMesh, widen, type Shape } from "./solid";

export type PrintFile = { data: Uint8Array; mime: string; /** kusů */ n: number; triangles: number; volume: number; box: [Vec3, Vec3]; /** soubor přečtený zpět souhlasí s tím, co se mělo zapsat */ ok: boolean; open: number };

export async function printFile(q: PrintIn, r: PrintOut, format: "3mf" | "stl"): Promise<PrintFile> {
  const v = r.cmd.grow > 0 ? widen(q.vertices, q.triangles, q.groups, q.holes, r.cmd.grow).vertices : q.vertices;
  const mesh = solidMesh(v, q.triangles);
  const one = Float32Array.from(mesh.x);
  const copies = r.at.map((a) => {
    const p = new Float32Array(one.length);
    for (let i = 0; i < p.length; i += 3) apply(a.m, mesh.x, i).forEach((w, k) => (p[i + k] = k === 2 ? Math.max(0, w + a.t[k]) : w + a.t[k]));
    return p;
  });
  const sum: TriMesh = { positions: new Float32Array(one.length * copies.length), indices: new Uint32Array(mesh.t.length * copies.length) };
  copies.forEach((p, k) => {
    sum.positions.set(p, k * one.length);
    for (let i = 0; i < mesh.t.length; i++) sum.indices[k * mesh.t.length + i] = mesh.t[i] + (k * one.length) / 3;
  });
  // 3MF: jeden díl a jeho kopie jako samostatné položky, v kráječi jdou posouvat zvlášť
  const data = format === "stl" ? writeBinarySTL(sum, "MCAD tisk") : write3MF({ positions: copies[0], indices: mesh.t }, q.name, r.at.map((a) => [0, 1, 2].map((k) => a.t[k] - r.at[0].t[k]) as Vec3));
  const back = format === "stl" ? parseSTL(data) : await parse3MF(data);
  const shapes = { want: measure(sum), got: measure(back) };
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const ok =
    shapes.got.triangles === shapes.want.triangles && near(shapes.got.volume, shapes.want.volume, 1e-3 * Math.abs(shapes.want.volume) + 0.01) &&
    [0, 1].every((s) => [0, 1, 2].every((k) => near(shapes.got.box[s][k], shapes.want.box[s][k], 0.01)));
  return { data, mime: format === "stl" ? "model/stl" : "model/3mf", n: copies.length, triangles: shapes.got.triangles, volume: shapes.got.volume, box: shapes.got.box, ok, open: shapes.got.open };
}
const measure = (m: TriMesh): Shape => shapeOf(solidMesh(m.positions, m.indices));
