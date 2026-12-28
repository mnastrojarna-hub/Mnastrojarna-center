import { annotationGeometry, type DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { DIM_LOOK_DEFAULT, type DimLook } from "./dim-look";

/** ukázková deska 56 × 26 s dírou Ø8,5; při velkém písmu vyšší, aby se hodnota svislé kóty vešla mezi vynášecí čáry jako na listu */
export function lookPreview(look: DimLook | undefined) {
  const text = look?.text ?? DIM_LOOK_DEFAULT.text;
  const k = Math.max(1, text / 3.5);
  const h = Math.max(26, Math.ceil("26 ±0,1".length * 0.6 * text + 4));
  const [px, py, w] = [6, 8, 56];
  const view = { key: "front", px, py, s: 1, x0: 0, y0: 0, w, h };
  const r = 4.25;
  const c: [number, number] = [15, h / 2];
  const dims = [
    { id: "a", type: "dim", view: "front", kind: "horizontal", a: [0, h], b: [w, h], offset: 8 * k },
    { id: "b", type: "dim", view: "front", kind: "vertical", a: [w, 0], b: [w, h], offset: 9 * k, tolerance: { kind: "sym", v: 0.1 } },
    { id: "c", type: "dim", view: "front", kind: "diameter", c, r, ang: 0, offset: 5 },
  ] as unknown as DrawingAnnotation[];
  const [W, H] = [Math.ceil(px + w + 9 * k + 6), Math.ceil(py + h + 8 * k + 6)];
  const d = { sheet: { name: "A4", w: W, h: H }, views: [view], scaleValue: 1, dimLook: look ?? null } as unknown as DrawingResult;
  const g = annotationGeometry(d, dims);
  const ring = Array.from({ length: 37 }, (_, i): [number, number] => [px + c[0] + r * Math.cos((i * Math.PI) / 18), py + c[1] + r * Math.sin((i * Math.PI) / 18)]);
  const box: [number, number][] = [[px, py], [px + w, py], [px + w, py + h], [px, py + h], [px, py]];
  return { W, H, polys: [{ layer: "visible" as const, pts: box }, { layer: "visible" as const, pts: ring }, ...g.polys] as DrawingResult["polys"], texts: g.texts };
}
