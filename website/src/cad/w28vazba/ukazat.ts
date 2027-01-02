/**
 * ZV28-08: `ukázat chybu [N]` – seznam míst chyb běhu a obrázek s kroužky. Model se kreslí programově (bez prohlížeče), list
 * výkresu čarami a texty. Obrázky vznikají až na konci běhu, kdy jsou známé i nálezy závěrečné stavby a kontroly listů.
 */
import { flattenLeaves } from "../asm-flatten";
import type { EngineHost } from "../engine/host";
import { tr } from "../i18n";
import { affine, basisOf, fitCamera, softRender, VIEW_ANGLES, type SoftCamera, type SoftItem, type SoftViewName } from "../soft-render";
import { encodePng } from "../title-logo";
import type { CadDoc, MeshData, Vec3 } from "../types";
import type { ModelMark, Spot } from "./misto";

const RED = [224, 57, 48] as const;
const COLORS: [number, number, number][] = [[150, 176, 208], [206, 186, 140], [158, 198, 158], [200, 164, 190], [176, 182, 190]];
const at = (c: SoftCamera, W: number, H: number, p: Vec3): [number, number] => {
  const d = [0, 1, 2].map((i) => p[i] - c.center[i]);
  return [W / 2 + c.scale * (d[0] * c.right[0] + d[1] * c.right[1] + d[2] * c.right[2]), H / 2 - c.scale * (d[0] * c.up[0] + d[1] * c.up[1] + d[2] * c.up[2])];
};

/** celek vlevo, přiblížené první místo vpravo; kroužek se kreslí přes díly, takže je vidět i místo uvnitř */
export async function modelPicture(items: SoftItem[], marks: readonly ModelMark[], view: SoftViewName = "iso"): Promise<Uint8Array> {
  const [W, H] = [800, 800];
  const rgba = new Uint8Array(2 * W * H * 4).fill(255);
  const cam = fitCamera(items, basisOf(VIEW_ANGLES[view]), W, H);
  const r0 = marks[0].r ?? 0;
  // přiblížení: místo přes třetinu obrázku, nejvýš dvanáctkrát blíž než celek
  const near: SoftCamera = { ...cam, center: marks[0].at, scale: Math.min(cam.scale * 12, Math.max(cam.scale * 2, W / 6 / Math.max(r0, 1))) };
  [cam, near].forEach((c, k) => {
    const pic = softRender({ width: W, height: H, items: items.map((i) => ({ ...i, wire: k === 1 ? false : i.wire })), camera: c, edges: true, background: [255, 255, 255] });
    for (let y = 0; y < H; y++) rgba.set(pic.data.subarray(4 * y * W, 4 * (y + 1) * W), 4 * (2 * y * W + k * W));
    for (const m of marks) {
      const [x, y] = at(c, W, H, m.at);
      const r = Math.max(16, Math.min(W / 3, (m.r ?? 0) * c.scale * 1.2));
      for (let j = Math.max(0, Math.floor(y - r - 4)); j <= Math.min(H - 1, y + r + 4); j++)
        for (let i = Math.max(0, Math.floor(x - r - 4)); i <= Math.min(W - 1, x + r + 4); i++) {
          const d = Math.hypot(i - x, j - y);
          if (Math.abs(d - r) < 2.2 || d < 3) rgba.set([...RED, 255], 4 * (2 * j * W + k * W + i));
        }
    }
  });
  return encodePng({ w: 2 * W, h: H, rgba: rgba as never });
}

const item = (m: MeshData, i: number, matrix?: number[]): SoftItem => ({ vertices: m.vertices, triangles: m.triangles, normals: m.normals, lines: m.lines, color: COLORS[i % COLORS.length], ...(matrix ? { matrix } : {}) });
/** sítě dokumentu k nakreslení (díl, nebo viditelné listy sestavy) */
export async function docItems(doc: CadDoc, kernel: Pick<EngineHost["kernel"], "build" | "asmParts">): Promise<SoftItem[]> {
  if (doc.kind !== "assembly") {
    const m = (await kernel.build(doc)).mesh;
    return m ? [item(m, 0)] : [];
  }
  const leaves = flattenLeaves(doc).filter((l) => !l.hidden);
  const keys = [...new Map(leaves.map((l) => [l.key, { key: l.key, source: l.comp.source }])).values()];
  const mesh = new Map((await kernel.asmParts(keys)).map((r) => [r.key, r.result?.mesh]));
  return leaves.flatMap((l, i) => {
    const m = mesh.get(l.key);
    return m ? [item(m, i, l.matrix)] : [];
  });
}
/** bod leží u modelu (místo z jiného dokumentu nebo z jiné polohy by kroužkem ukázalo do prázdna) */
export function nearModel(items: readonly SoftItem[], p: Vec3): boolean {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const it of items) {
    const a = affine(it.matrix);
    for (let j = 0; j + 2 < it.vertices.length; j += 3)
      for (let k = 0; k < 3; k++) {
        const v = a[3 * 0 + k] * it.vertices[j] + a[3 + k] * it.vertices[j + 1] + a[6 + k] * it.vertices[j + 2] + a[9 + k];
        lo[k] = Math.min(lo[k], v);
        hi[k] = Math.max(hi[k], v);
      }
  }
  const pad = 0.25 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) + 1;
  return p.every((v, k) => v > lo[k] - pad && v < hi[k] + pad);
}
/** stejné místo jen jednou; obrázků nejvýš pět, ať běh netrvá dlouho */
export const pickSpots = (all: readonly Spot[], no?: number): Spot[] => (no ? all.filter((s) => s.no === no) : all.slice(0, 5));
