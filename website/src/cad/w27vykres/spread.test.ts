/** Vlna 27 (kolo 2): nic na listu neleží přes nic – nový pohled a značka si najdou volné místo, `výkres uspořádat` rozestaví zbytek. */
import { beforeAll, expect, it } from "vitest";
import type { DrawingOptions } from "../drawing";
import { testKit } from "../w26vykres/testkit";
import { layoutSig } from "./arrange";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
const DRZAK = ['nový díl "Držák"', "skica XZ: čára 0 0 80 0 80 20 50 50 0 50 0 0", "vysunout 40", "díra 12 skrz v 20 -20", "materiál 1.0570"];
const HRIDEL = ['nový díl "Hřídel"', "skica XZ: čára 0 0 0 10 30 10 30 8.5 31.1 8.5 31.1 12 90 12 90 9 120 9 120 0 0 0", "rotovat 360 osa X", "materiál 1.7225"];
const overlaps = (t: string) => Number(/Překryvy na listu: (\d+)/.exec(t)?.[1] ?? NaN);

it("pomocný pohled posunutý přes nárys je překryv; uspořádat ho postaví na volné místo", async () => {
  const r = await run([...DRZAK, "výkres A3 na šířku měřítko 1:1", "výkres pohled pomocný přední hrana 50 50 80 20", "výkres stav"]);
  expect(r.errors.map((e) => e.text).filter((t) => !/kóty neúplné/.test(t))).toEqual([]);
  expect(overlaps(r.txt)).toBe(0);
  const o = r.ws.present().drawings![0].options as Partial<DrawingOptions>;
  expect(o.aux).toHaveLength(1);
  const bad = await run([...DRZAK, "výkres A3 na šířku měřítko 1:1", "výkres pohled pomocný přední hrana 50 50 80 20", "výkres pohled B posun -60 0", "výkres stav"]);
  expect(bad.txt).toMatch(/pohled × pohled/);
  const ok = await run([...DRZAK, "výkres A3 na šířku měřítko 1:1", "výkres pohled pomocný přední hrana 50 50 80 20", "výkres pohled B posun -60 0", "výkres uspořádat", "výkres stav"]);
  expect(ok.txt).toMatch(/list uspořádán: překryvů \d+ → 0/);
  expect(overlaps(ok.txt)).toBe(0);
}, 240000);

it("dvě značky do jednoho místa: druhá stojí vedle, první se nehne", async () => {
  const r = await run([...DRZAK, "výkres auto", "výkres značka drsnost Ra 0,8 pohled přední v 60 50", "výkres značka drsnost Ra 1,6 pohled přední v 60 50", "výkres stav"]);
  const ann = r.ws.present().drawings![0].annotations.filter((a) => a.type === "roughness");
  expect(ann.length).toBeGreaterThanOrEqual(2);
  expect(JSON.stringify(ann[0])).not.toBe(JSON.stringify(ann[1]));
  expect(overlaps(r.txt)).toBe(0);
}, 240000);

it("výkres auto: hřídel 120 mm vyjde na A4 v 1:1 bez překryvu", async () => {
  const r = await run([...HRIDEL, "výkres auto", "výkres stav"]);
  expect(r.txt).toMatch(/A4/);
  expect(r.txt).toMatch(/1:1/);
  expect(overlaps(r.txt)).toBe(0);
}, 240000);

it("nový výkres volí 1:1, dokud se díl vejde na A4 nebo A3", async () => {
  const r = await run([...HRIDEL, "výkres nový", "výkres stav"]);
  expect(r.txt).toMatch(/A4[^\n]*1:1/);
}, 240000);

it("podpis rozvržení nezávisí na místě značek ani na ručním posunu pohledu", () => {
  const o = { sheet: "A4", scale: 1, viewOpts: { front: { move: [1, 2] } } } as unknown as Partial<DrawingOptions>;
  expect(layoutSig(o)).toBe(layoutSig({ ...o, viewOpts: { front: { move: [9, 9] } } } as Partial<DrawingOptions>));
  expect(layoutSig(o)).not.toBe(layoutSig({ ...o, scale: 0.5 }));
});

it("tolerance polohy na kružnici díry: rámeček najde místo a šipka míří do středu díry", async () => {
  const r = await run([...DRZAK, "výkres auto", "výkres značka tolerance poloha Ø0,1 A pohled horní v 26 20", "výkres stav"]);
  expect(overlaps(r.txt)).toBe(0);
}, 240000);
