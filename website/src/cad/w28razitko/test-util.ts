/** Pomůcka testů vlastního razítka: texty bloku, které leží přes sebe (hrubá šířka písma 0,6 výšky na znak). */
import type { DInsert } from "../draft/layout/types";
import type { DraftBlock, DraftModel } from "../draft/model";

export function overlaps(b: DraftBlock, _m: DraftModel, i: DInsert): string[] {
  type T = { s: string; x0: number; x1: number; y0: number; y1: number };
  const box = (s: string, p: number[], h: number, al: string | undefined, max: number): T => {
    const w = Math.min(max, s.length * h * 0.62);
    const x = al === "center" ? p[0] - w / 2 : al === "right" ? p[0] - w : p[0];
    return { s, x0: x, x1: x + w, y0: p[1], y1: p[1] + h };
  };
  const at = b.title?.widths ?? {};
  const list = b.entities.flatMap((e): T[] => {
    const q = e as unknown as { type: string; s: string; p: number[]; h: number; halign?: string; tag: string };
    if (q.type === "text") return [box(q.s, q.p, q.h, q.halign, 999)];
    if (q.type !== "attdef") return [];
    const v = i.attribs?.find((a) => a.tag === q.tag)?.value;
    return v ? [box(v, q.p, q.h, q.halign, at[q.tag] ?? 999)] : [];
  });
  return list.flatMap((a, k) => list.slice(k + 1).filter((c) => a.x0 < c.x1 - 0.2 && c.x0 < a.x1 - 0.2 && a.y0 < c.y1 - 0.1 && c.y0 < a.y1 - 0.1).map((c) => `${a.s} × ${c.s}`));
}
