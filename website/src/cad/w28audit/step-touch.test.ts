/** AU28-27: prstenec a náboj se dotýkají v jediném bodě – soubor STEP musí po zpětném načtení projít přesnou kontrolou. */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { placesText } from "./places-text";
import { snapTouchPoints } from "./step-snap";

beforeAll(() => realKernel());

const fork = (d: number, hub: number, off: number, axis = "") => `nový díl "Vidlice"
torus ${62 + 2 * d} ${d} v 0 0 9
kvádr 200 200 200 v 100 0 -91 odebrat
válec ${hub} 18 v ${off} 0 0
díra 10 skrz v ${off} 0 18${axis}`;

async function bodyOf(text: string): Promise<r.AnyShape> {
  const ws = new MemoryWorkspace();
  await runReal(text, {}, ws);
  const { shapeOfDoc } = await import("../asm-kernel");
  return (await shapeOfDoc(ws.present()))!;
}

describe("vidlice s anuloidem", () => {
  // vnitřní poloměr prstence je 31 mm a náboj sahá přesně k němu
  for (const [d, hub, off] of [[6, 26, -44], [3, 16, -39], [5, 20, -41]] as const)
    it(`průřez ${d}, náboj Ø${hub}`, async () => {
      const body = await bodyOf(fork(d, hub, off));
      expect(exactCheck(body).valid).toBe(true);
      const { points } = snapTouchPoints(body, false);
      expect(points).toHaveLength(1);
      expect(points[0].at.map((v) => Math.round(v * 1e3) / 1e3 + 0)).toEqual([-31, 0, 9]);
      const back = await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
      expect(Math.abs(solidsVolume(back) / solidsVolume(body) - 1)).toBeLessThan(1e-6);
    }, 120_000);

  it("obyčejný průnik dotykový bod nemá", async () => {
    const body = await bodyOf(fork(6, 26, -43));
    expect(snapTouchPoints(body)).toEqual({ points: [], shape: null });
  }, 120_000);
});

// příčná díra se zevnitř dotkne stěny větší díry: na jejím švu obě průsečnice přejely společný bod o 2e-7 mm
describe("díra dotýkající se zevnitř jiné díry", () => {
  for (const d of [12, 16, 20])
    it(`Ø${d} v Ø${2 * d}`, async () => {
      const body = await bodyOf(`nový díl "Blok"\nkvádr 412 172 283\nválec ${2 * d} 240 v 200 60 20 odebrat\nválec ${d} 420 v -4 ${60 + d / 2} 140 osa X odebrat`);
      expect(exactCheck(body).valid).toBe(true);
      const back = await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
      expect(Math.abs(solidsVolume(back) / solidsVolume(body) - 1)).toBeLessThan(1e-6);
    }, 120_000);
});

it("hláška řekne místo i nejspíš příčinu", () => {
  const t = placesText({ badPlaces: ["F1 válec u [-44; 0; 9]"], touchPlaces: ["[-31; 0; 9]"] });
  expect(t).toContain("místo vady: F1 válec u [-44; 0; 9]");
  expect(t).toContain("dotýkají v jednom bodě: [-31; 0; 9]");
  expect(placesText({})).toBe("");
});
