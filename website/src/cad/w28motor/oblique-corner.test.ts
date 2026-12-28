/** Poloha šikmé plochy: další roh stopy se kótuje od kraje dílu v pohledu podél plochy, ne shora do obrysu zaobleného konce trubky. */
import { expect, it } from "vitest";
import type { DimReq } from "../dim-complete";
import type { DrawingResult } from "../drawing";
import { obliqueCorner } from "../drawing-dimcheck";

const view = (key: string, d: number[], x: number[]) => ({ key, cam: { d, x }, vis: [], hid: [], edges: [], box: [0, 0, 0, 0] }) as unknown as DrawingResult["views"][number];
const TOP = view("top", [0, 0, 1], [1, 0, 0]);
const FRONT = view("front", [0, -1, 0], [1, 0, 0]);
const item = { id: "brep:oblpos:F5", kind: "pos", label: "", source: "", dim: "lin", value: 90, axis: 0, at: [90], point: [90, 7, 40], status: "missing" } as unknown as DimReq;

it("kóta vede v předním pohledu od kraje dílu k rohu stopy", () => {
  const s = obliqueCorner(item, { k: 0, c: 90, o: { k: 2, c: 40 } }, [TOP, FRONT], [[10, -20, 5], [120, 20, 60]]);
  expect(s.length).toBeGreaterThan(0);
  expect(s[0]).toMatchObject({ view: "front", kind: "horizontal", p1: [10, 40], p2: [90, 40] });
});
it("bez pohledu podél plochy se nic nenavrhne", () => {
  expect(obliqueCorner(item, { k: 0, c: 90, o: { k: 2, c: 40 } }, [TOP], [[10, -20, 5], [120, 20, 60]])).toEqual([]);
});
