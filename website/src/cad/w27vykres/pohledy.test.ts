/** Vlna 27 (VM27-02 až VM27-07) nad skutečným jádrem: pohledy, ISO, řez, detail, druhy kót a značky – text, list i skript dokumentu. */
import { beforeAll, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import type { DrawingOptions } from "../drawing";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const DIL = ['nový díl "Držák"', "kvádr 80 40 50", "díra 12 skrz v 20 20", "materiál 1.0570", "výkres nový", "výkres list A2", "výkres měřítko 1:1", "výkres řez XZ Y=20"];
const optsOf = (r: Awaited<ReturnType<typeof run>>) => r.ws.present().drawings![0].options as Partial<DrawingOptions>;

it("pohledy: měřítko, posun, výřez, promítnutí, ISO, řez z druhé strany a detail oknem", async () => {
  const lines = [
    ...DIL,
    "výkres pohled iso směr přední-levý-horní styl stínovaný otočit 90 měřítko 1:2",
    "výkres pohled promítnout přední vlevo",
    "výkres pohled pravý měřítko 1:2 posun 10 -5",
    "výkres pohled horní výřez 0 -40 50 0",
    "výkres pohled řez otočit",
    "výkres detail řez v -60 45 okno 30 20 měřítko 2:1",
    "výkres stav",
  ];
  const r = await run(lines);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const o = optsOf(r);
  expect(o.isoView).toEqual({ dir: [-1, -1, 1], rot: 90, style: "shaded" });
  expect(o.views).toMatchObject({ right: true, iso: true });
  expect(o.viewOpts).toMatchObject({ iso: { scale: 0.5 }, right: { scale: 0.5, move: [10, 5] }, top: { crop: [0, 0, 50, 40] } });
  expect(o.section).toMatchObject({ flip: true });
  expect(o.details![0]).toMatchObject({ win: [15, 10], scale: 2, view: "section" });
  expect(r.txt).toMatch(/1:2/);
  // chyby řeknou co a jak
  const e = await run([...DIL, "výkres pohled levý styl stínovaný", "výkres pohled iso směr nikam", "výkres pohled zadní měřítko 1:2"]);
  expect(e.errors).toHaveLength(3);
}, 180000);

it("značky a druhy kót: zápis, úprava a chyby", async () => {
  const r = await run([
    ...DIL,
    'výkres značka drsnost Ra 1,6 s úběrem způsob "broušeno" směr ⊥ dokola pohled přední v 80 10',
    "výkres značka tolerance poloha Ø0,1(M) A B(M) C pohled přední v 20 26",
    "výkres značka svar koutový a5 délka 50 počet 3 rozteč 100 kolem metoda 135 pohled přední v 0 30",
    "výkres značka hrana -0,3 pohled přední v 80 50",
    "výkres upravit 80 druh=teoretický",
    "výkres upravit 40 druh=kontrolní místa=2",
    "výkres tolerance 50 +0,3 +0,1",
    "výkres stav",
  ]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const ann = r.ws.present().drawings![0].annotations;
  expect(ann.find((a) => a.type === "roughness")).toMatchObject({ ra: "Ra 1,6", mat: "remove", lay: "⊥", proc: "broušeno", around: true });
  expect(ann.find((a) => a.type === "gdt")).toMatchObject({ value: "Ø0,1Ⓜ", datum: "A|BⓂ|C" });
  expect(ann.filter((a) => a.type === "note" && (a.weld || a.edge))).toHaveLength(2);
  expect(ann.find((a) => a.role === "basic")).toBeTruthy();
  expect(ann.find((a) => a.role === "check")).toMatchObject({ places: 2 });
  expect(r.txt).toMatch(/40,00/);
  expect(ann.find((a) => a.type === "dim" && a.tolerance?.kind === "dev")).toMatchObject({ tolerance: { upper: 0.3, lower: 0.1 } });
}, 180000);

it("nastavení pohledů přežije skript dokumentu a zpětné přečtení", async () => {
  const r = await run([...DIL, "výkres pohled iso směr zadní-pravý-horní styl skryté", "výkres pohled horní měřítko 1:2", "výkres pohled levý posun 8 4", "výkres pohled řez otočit", "výkres detail přední v 20 40 okno 20 16 měřítko 2:1"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const s = docToScript(r.ws.present());
  const back = await run(s.text.split("\n"));
  if (back.errors.length) console.log(s.text);
  expect(back.errors.map((e) => e.text)).toEqual([]);
  const [a, b] = [optsOf(r), optsOf(back)];
  for (const k of ["isoView", "viewOpts", "section"] as const) expect(b[k], k).toEqual(a[k]);
  expect(b.details!.map(({ id: _i, at: _a, ...d }) => d)).toEqual(a.details!.map(({ id: _i, at: _a, ...d }) => d));
}, 240000);

it("PDF, DXF i DWG přečtené zpátky nesou všechna znaménka tolerancí, druhy kót a značky", async () => {
  const r = await run([
    ...DIL,
    "výkres pohled iso styl stínovaný měřítko 1:2",
    "výkres pohled horní výřez 0 -40 50 0",
    "výkres detail řez v 20 40 okno 20 16 měřítko 2:1",
    'výkres značka drsnost Ra 1,6 s úběrem způsob "broušeno" směr ⊥ dokola pohled přední v 80 10',
    "výkres značka tolerance poloha Ø0,1(M) A B(M) C pohled přední v 20 26",
    "výkres značka svar koutový a5 délka 50 počet 3 rozteč 100 kolem metoda 135 pohled přední v 0 30",
    "výkres značka hrana ±0,05 pohled přední v 80 50",
    "výkres tolerance 50 +0,3 +0,1",
    "výkres tolerance 80 -0,1 -0,3",
    "výkres tolerance 40 0 -0,2",
    "výkres stav",
    "výkres ověřit výstup pdf",
    "výkres ověřit výstup dxf",
    "výkres ověřit výstup dwg",
  ]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  for (const f of ["PDF", "DXF", "DWG"]) expect(r.txt).toMatch(new RegExp(`${f}[^\n]*ověřen`));
  expect(r.txt).toMatch(/okno 20 × 16/);
}, 300000);
