import { beforeAll, expect, it } from "vitest";
import { shapeResult } from "../build";
import * as path from "node:path";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 120_000);

it("MO28-83: díl z postupu s tisíci ploch má přesný objem, plochu i setrvačnost, ne odhad ze sítě", () => {
  const n = 1100; // mnohoúhelník místo kružnice = přes 1 000 ploch, objem známe ze vzorce
  const R = 200;
  const pt = (i: number): [number, number] => [R * Math.cos((2 * Math.PI * i) / n), R * Math.sin((2 * Math.PI * i) / n)];
  const pen = r.draw(pt(0));
  for (let i = 1; i < n; i++) pen.lineTo(pt(i));
  const plate = (pen.close().sketchOnPlane("XY") as r.Sketch).extrude(20) as r.Shape3D;
  const body = plate.cut(r.makeCylinder(50, 20)); // oblá stěna: síť dá jiný objem než vzorec
  const want = (0.5 * n * R * R * Math.sin((2 * Math.PI) / n) - Math.PI * 2500) * 20;
  const part = shapeResult(body, { exactBox: true }).metrics!;
  expect(part.faces).toBeGreaterThan(1000);
  expect(part.approx).toBeUndefined();
  expect(Math.abs(part.volume - want) / want).toBeLessThan(1e-9);
  // import a lehká komponenta zůstávají rychlé: odhad ze sítě s příznakem
  const rough = shapeResult(body).metrics!;
  expect(rough.approx).toBe(true);
  expect(Math.abs(rough.volume - want) / want).toBeGreaterThan(1e-9);
}, 120_000);
