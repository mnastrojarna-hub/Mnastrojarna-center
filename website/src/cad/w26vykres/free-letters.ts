/** Písmeno řezu, kterým nebo těsně u kterého vede čára kóty: posune se o kousek na volné místo u své šipky (kóty zná až hotový list). */
import { textBox, type DText, type Poly } from "../drawing";
import { segInBox } from "../drawing-overlaps";
import type { Vec2 } from "../types";

type Box = [number, number, number, number];
const STEPS = [0.5, 1, 1.5, 2, 2.5, 3];

export function freeLetters(texts: DText[], sheet: { polys: readonly Poly[] }, ag: { polys: readonly Poly[]; texts: readonly DText[] }, keep: ReadonlySet<string>): DText[] {
  const dims = ag.polys.filter((p) => !p.img);
  if (!dims.length) return texts;
  const hit = (ps: readonly Poly[], r: Box) => ps.some((p) => p.pts.some((q, k) => k > 0 && segInBox(p.pts[k - 1], q, r)));
  let out = texts;
  texts.forEach((t, i) => {
    if (!t.bold || t.size < 5 || t.u || !/^[A-Z]$/.test(t.s) || keep.has(t.s)) return;
    // stejný rámeček jako kontrola listu (frame-gap.ts letterHits)
    const box = (d: Vec2, m: number): Box => {
      const b = textBox({ ...t, x: t.x + d[0], y: t.y + d[1] });
      return [b[0] - m, b[1] + 0.2, b[2] + m, b[3] - 0.4];
    };
    if (!hit(dims, box([0, 0], 0.8))) return;
    const lines = sheet.polys.filter((p) => !p.img);
    const others = [...out.filter((_, k) => k !== i), ...ag.texts].map(textBox);
    const free = (d: Vec2) => {
      const b = box(d, 0.8);
      return !hit(dims, b) && !hit(lines, box(d, 0.2)) && !others.some((o) => o[0] < b[2] && b[0] < o[2] && o[1] < b[3] && b[1] < o[3]);
    };
    for (const s of STEPS)
      for (const d of [[s, 0], [-s, 0], [0, -s], [0, s]] as Vec2[])
        if (free(d)) {
          out = out.map((x, k) => (k === i ? { ...t, x: t.x + d[0], y: t.y + d[1] } : x));
          return;
        }
  });
  return out;
}
