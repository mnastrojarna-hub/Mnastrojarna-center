/** LT28-15: dlouhý šikmý díl z ploch volného tvaru a díl z rovin v jeho obálce – ve velké sestavě to rozhodne hrubá síť, ne přesný průnik */
import { beforeAll, expect, it } from "vitest";
import { buildDoc } from "../build";
import { clearPairGapCache, pairGap } from "../pair-gap";
import { realHost } from "../w22/real-host";
import type { CadDoc } from "../types";

beforeAll(async () => void (await realHost()), 120_000);
const doc = (features: unknown[]): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: "D", material: "ocel", features }) as never;
const quad = (x: number, w: number, tilt: number) => [{ id: "e1", type: "polyline", points: [[x, 0], [x + w, tilt], [x + w, 40 + tilt], [x, 40]], closed: true }];

it("v dávce dvojic stačí síť, samotná dvojice se dál počítá přesně", async () => {
  clearPairGapCache();
  const spar = await buildDoc(doc([
    { id: "s1", name: "s1", type: "sketch", plane: { kind: "base", name: "XZ", offset: 0 }, entities: quad(0, 60, 0) },
    { id: "s2", name: "s2", type: "sketch", plane: { kind: "base", name: "XZ", offset: -3000 }, entities: quad(3000, 30, 12) },
    { id: "l", name: "l", type: "loft", sketchIds: ["s1", "s2"], ruled: true, mode: "new" },
  ]));
  const box = await buildDoc(doc([{ id: "b", name: "b", type: "box", size: [20, 20, 20], position: [2600, 300, 10], centered: false, mode: "new" }]));
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const at = (wide: boolean) => pairGap("spar", spar.body as never, "box", box.body as never, I as never, wide, true);
  expect(at(false)).toBeNull();
  expect(at(true)?.separated).toBe(true);
}, 120_000);
