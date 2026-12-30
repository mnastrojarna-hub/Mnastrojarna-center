/** VE28-13: těleso dílu, které už drží sestava, se pro výkres a export nestaví znovu */
import path from "node:path";
import { beforeAll, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { partEntry, shapeOfDoc } from "../asm-kernel";
import { sourceKey } from "../assembly";
import { buildShape, cachedSteps, clearBuildCache } from "../build";
import { emptyDoc, type CadDoc } from "../types";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const box = (id: string, size: number[], mode = "new", position = [0, 0, 0]) => ({ id, name: "Kvádr", type: "box", size, position, centered: false, mode });
const doc = { ...emptyDoc("Lopatka"), features: [box("a", [40, 20, 10]), box("b", [10, 20, 30], "add")] } as unknown as CadDoc;
const volume = (s: r.AnyShape | null) => r.measureVolume(s as r.Shape3D);

it("vezme se kopie tělesa ze sestavy; jiný obsah nebo materiál se postaví", async () => {
  await partEntry(sourceKey({ kind: "part", doc }), { kind: "part", doc });
  const built = (await buildShape(doc, Infinity, { noCache: true })).body;
  clearBuildCache();
  const got = await shapeOfDoc({ ...doc, name: "jiné jméno" });
  expect(cachedSteps(doc)).toHaveLength(0); // nic se nestavělo
  expect(volume(got)).toBe(volume(built));
  got!.delete(); // kopie: těleso sestavy zůstane
  expect(volume(await shapeOfDoc(doc))).toBe(volume(built));
  expect(cachedSteps(doc)).toHaveLength(0);
  const taller = { ...doc, features: [box("a", [40, 20, 12]), doc.features[1]] } as unknown as CadDoc;
  expect(volume(await shapeOfDoc(taller))).toBeGreaterThan(volume(built));
  expect(cachedSteps(taller).length).toBeGreaterThan(0);
  const other = { ...doc, material: "hliník" } as CadDoc;
  await shapeOfDoc(other);
  expect(cachedSteps(other).length).toBeGreaterThan(0);
}, 60_000);
