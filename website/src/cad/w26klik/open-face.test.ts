import { describe, expect, it } from "vitest";
import { VIEW_ANGLES, basisOf, softRender, type SoftItem } from "../soft-render";
import { buildPickIndex, pickAt } from "../soft-pick";

/**
 * AU26-13: volná plocha (plášť bez tělesa) nebyla z rubu vidět a klik na ni prošel skrz – ve formuláři „Záplata z hran“ tak
 * nešla vybrat hrana na odvrácené ploše. `open` (MeshData) ji kreslí a vybírá z obou stran; uzavřené těleso se nemění.
 */
const quad = (open?: boolean): SoftItem => ({
  // normála −Z, díváme se shora → rub
  vertices: new Float32Array([-10, -10, 0, -10, 10, 0, 10, 10, 0, 10, -10, 0]),
  normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]),
  triangles: new Uint32Array([0, 1, 2, 0, 2, 3]),
  faceGroups: new Int32Array([0, 6, 0]),
  color: [200, 30, 30],
  ...(open ? { open: true } : {}),
});
const camera = { ...basisOf(VIEW_ANGLES.top), center: [0, 0, 0] as [number, number, number], scale: 5 };

describe("volná plocha z rubu", () => {
  const center = (o: boolean) => {
    const r = softRender({ width: 200, height: 200, items: [quad(o)], camera });
    return Array.from(r.data.slice((100 * 200 + 100) * 4, (100 * 200 + 100) * 4 + 4));
  };
  it("kreslí se jen s `open`", () => expect(center(true)).not.toEqual(center(false)));
  it("jde na ni kliknout jen s `open`", () => {
    const hit = (o: boolean) => pickAt(buildPickIndex([quad(o)], { width: 200, height: 200, camera, clip: null, cull: true, occlude: true }), 100, 100, "face");
    expect(hit(false)).toBeNull();
    expect(hit(true)).toMatchObject({ kind: "face", index: 0 });
  });
});
