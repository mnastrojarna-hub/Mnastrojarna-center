/** Vlna 27 (VM27-11): rozložený pohled sestavy na listu – pořadí demontáže, průmět, osy, pozice a zápis zpět. */
import fs from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import type { DrawingResult } from "../drawing";
import { readDwgPage } from "../drawing-readback";
import { drawExtras } from "../engine/asm-status";
import { drawingToDwg } from "../formats/dwg";
import { drawingToPdf } from "../pdf";
import type { Vec3 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { explodeOffsets, moveBox, uniqueLines, type Box3 } from "./explode";
import { viewSetLines } from "./view-cmd";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const box = (x: number, y: number, z: number, w: number, d: number, h: number): Box3 => [[x, y, z], [x + w, y + d, z + h]];
const cyl = (x: number, y: number, z: number, dia: number, h: number) => box(x - dia / 2, y - dia / 2, z, dia, dia, h);
describe("pořadí a posuny", () => {
  // základna, pouzdro v ní, víko, šroub skrz víko, boční kolík
  const B = [box(0, 0, 0, 120, 80, 20), cyl(60, 40, 2, 24, 30), box(0, 0, 20, 120, 80, 12), cyl(15, 15, 2, 13, 38), box(110, 17, 7, 30, 6, 6)];
  it("základna stojí, šroub nad víkem, pouzdro mezi víkem a základnou nebo nad víkem, kolík ven do strany", () => {
    const x = explodeOffsets(B, { pct: 100 });
    expect(x.axis).toBe(2);
    const m = B.map((b, i) => moveBox(b, x.off[i]));
    expect(x.off[0]).toEqual([0, 0, 0]);
    expect(m[2][0][2]).toBeGreaterThan(m[0][1][2] + 5);
    expect(m[3][0][2]).toBeGreaterThan(m[2][1][2]);
    expect(m[4][0][0]).toBeGreaterThan(m[0][1][0]);
    expect(x.off[4][2]).toBe(0);
    // nic se s ničím nepřekrývá
    m.forEach((p, i) => m.forEach((q, j) => i < j && expect([0, 1, 2].every((k) => p[0][k] < q[1][k] && q[0][k] < p[1][k]), `${i} × ${j}`).toBe(false)));
    expect(x.trails).toHaveLength(4);
  });
  it("díly zespodu jdou dolů, větší procento = větší mezery, hřídel se rozkládá podél své osy", () => {
    const dn = explodeOffsets([box(0, 0, 0, 100, 100, 30), cyl(20, 20, -8, 13, 30)], { pct: 100 });
    expect(dn.off[1][2]).toBeLessThan(0);
    const gap = (pct: number) => explodeOffsets(B, { pct }).off[2][2];
    expect(gap(200)).toBeGreaterThan(gap(100));
    const shaft = explodeOffsets([box(0, -20, -20, 200, 40, 40), box(0, -35, -35, 20, 70, 70), box(180, -35, -35, 20, 70, 70)], { pct: 100 });
    expect(shaft.axis).toBe(0);
    expect(Math.sign(shaft.off[1][0])).toBe(-Math.sign(shaft.off[2][0]));
    expect(explodeOffsets(B, { pct: 100, axis: "Y" }).axis).toBe(1);
  });
  it("jeden díl a kryjící se spojnice", () => {
    expect(explodeOffsets([B[0]], { pct: 100 }).off).toEqual([[0, 0, 0]] as Vec3[]);
    expect(uniqueLines([[[0, 0], [0, 9]], [[0, 9], [0, 0]], [[1, 1], [1, 1.1]]])).toHaveLength(1);
  });
});

const ASM = [
  'nový díl "Základna"', "kvádr 120 80 20", "díra 24 skrz v 60 40", "díra 8 skrz v 15 15", "díra 8 skrz v 105 65", "materiál 1.0570",
  'nový díl "Pouzdro"', "válec 24 30", "díra 16 skrz v 0 0", "materiál 1.0570",
  'nový díl "Víko"', "kvádr 120 80 12", "díra 24 skrz v 60 40", "díra 9 skrz v 15 15", "díra 9 skrz v 105 65", "materiál 1.0570",
  'nový díl "Čep"', "válec 16 60", "materiál 1.0570",
  'nový díl "Šroub"', "válec 8 30", "válec 13 8 v 0 0 30", "materiál 1.0570",
  'nový díl "Kolík"', "válec 6 30 osa x", "materiál 1.0570",
  'nová sestava "Upínač"', 'vložit "Základna" v 0 0 0 ukotvit', 'vložit "Pouzdro" v 60 40 2', 'vložit "Víko" v 0 0 20', 'vložit "Čep" v 60 40 0', 'vložit "Šroub" v 15 15 2', 'vložit "Šroub" v 105 65 2', 'vložit "Kolík" v 110 20 10',
  "výkres A3 na šířku pohledy přední,horní,iso",
];
async function sheetOf(lines: string[], name: string) {
  const r = await run([...ASM, ...lines]);
  const doc = r.ws.present();
  const s = doc.drawings![0];
  const ex = await drawExtras(r.ws, run.kernel as never, doc);
  const res = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0, ex), sheetOptions(s))) as DrawingResult;
  if (process.env.LAB) fs.writeFileSync(`${process.env.LAB}/${name}.pdf`, new Uint8Array(await (await drawingToPdf(res)).arrayBuffer()));
  return { r, s, res, errs: r.errors.map((e) => e.text).filter((t) => !/list sestavy neúplný/.test(t)) };
}

it("list sestavy: rozložený pohled s osami a pozicemi, půdorys zůstává složený, DWG i PDF", async () => {
  const a = await sheetOf([], "slozeny");
  expect(a.errs).toEqual([]);
  const b = await sheetOf(["výkres pohled iso rozložit 100"], "rozlozeny");
  expect(b.errs).toEqual([]);
  expect((b.s.options as { isoView?: unknown }).isoView).toEqual({ explode: { pct: 100 } });
  const iso = b.res.isoRect!;
  expect(iso.h / iso.w).toBeGreaterThan((a.res.isoRect!.h / a.res.isoRect!.w) * 1.3);
  // každá položka má u rozloženého pohledu jednu pozici
  const at = b.res.balloons!.filter((x) => x.view === "iso").map((x) => x.pos).sort();
  expect(at).toEqual([1, 2, 3, 4, 5, 6]);
  expect(b.res.balloons).toHaveLength(6);
  expect(b.res.balloonInfo).toMatchObject({ lost: 0, crossings: 0 });
  const top = (x: DrawingResult) => x.views.find((v) => v.key === "top")!;
  expect([top(b.res).w, top(b.res).h]).toEqual([top(a.res).w, top(a.res).h]);
  const pg = await readDwgPage(new Uint8Array(await drawingToDwg(b.res, { version: "R2018" })), b.res.sheet);
  expect(pg.texts.filter((t) => /^[1-6]$/.test(t.s.trim())).length).toBeGreaterThanOrEqual(6);
}, 300000);

it("příkaz cs / en / de: procenta s čárkou i tečkou, osa, stínovaný pohled, složit; díl rozložit nejde", async () => {
  const b = await sheetOf(["drawing view iso explode 62.5% axis X", "výkres pohled iso styl stínovaný"], "osa-x");
  expect(b.errs).toEqual([]);
  expect((b.s.options as { isoView?: unknown }).isoView).toEqual({ explode: { pct: 62.5, axis: "X" }, style: "shaded" });
  expect(viewSetLines(b.s.options as never, String, 1, String)).toEqual(["view iso style shaded explode 62.5 axis X"]);
  const c = await sheetOf(["zeichnung ansicht iso explodieren 62,5 achse z", "výkres pozice pohled horní 1", "drawing view iso explode axis auto"], "auto");
  expect((c.s.options as { isoView?: unknown }).isoView).toEqual({ explode: { pct: 62.5 } });
  expect(c.res.balloons!.find((x) => x.pos === 1)!.view).toBe("top");
  const d = await sheetOf(["výkres pohled iso rozložit", "zeichnung ansicht iso zusammensetzen"], "zpet");
  expect((d.s.options as { isoView?: unknown }).isoView).toBeUndefined();
  const x = await run(['nový díl "Deska"', "kvádr 80 40 20", "materiál 1.0570", "výkres A3 na šířku pohledy přední,iso", "výkres pohled iso rozložit", "výkres pohled přední rozložit", "výkres pohled iso rozložit 5"]);
  expect(x.errors.map((e) => e.text).filter((t) => /rozlož/.test(t))).toHaveLength(3);
}, 300000);
