/**
 * MO28-115: úzký úhel (3,91° u boku lopatky) má hodnotu uprostřed oblouku a tou často vede vynášecí čára jiné kóty. Hodnota se
 * posune podél oblouku nebo na jiný oblouk, kde ji nic nepřetíná; úhel ani měřené hrany se nemění.
 */
import { textBox, withAnnotations, type DrawingResult } from "../drawing";
import { segInBox, sheetOverlaps } from "../drawing-overlaps";
import { segsCross } from "../drawing-dims-layout";
import type { DrawingAnnotation, Vec2 } from "../types";

type AngleA = Extract<DrawingAnnotation, { type: "dim"; kind: "angle" }>;
const OFFS = [0, 4, 8, 12, 18];
const JOGS = [0, 5, -5, 6, -6, 7, -7, 10, -10, 14, -14];
/** každé místo znamená nakreslit list znovu – u listu plného úhlů se neposouvá nic */
const MAX = 6;

/** kolikrát čára jiné poznámky prochází hodnotou úhlu */
export function through(r: DrawingResult, id: string): number {
  const own = `dim:${id}`;
  let n = 0;
  for (const t of r.texts) {
    if (t.u !== own || !t.s.trim()) continue;
    const b = textBox(t);
    const q: [number, number, number, number] = [b[0] + 0.2, b[1] + 0.2, b[2] - 0.2, b[3] - 0.2];
    for (const p of r.polys) if (p.layer === "dim" && !p.img && !p.sym && !p.fill) for (let i = 0; i + 1 < p.pts.length; i++) if (segInBox(p.pts[i], p.pts[i + 1], q)) n++;
  }
  return n;
}

const textMid = (r: DrawingResult, id: string): Vec2 | null => {
  const t = r.texts.find((x) => x.u === `dim:${id}` && x.s.trim());
  const b = t && textBox(t);
  return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null;
};
/** kolik cizích čar kót leží mezi dosavadní a novou polohou hodnoty – za kótou jiného rozměru by se četla jako její */
function between(r: DrawingResult, id: string, from: Vec2 | null): number {
  const to = textMid(r, id);
  if (!from || !to) return 0;
  return r.polys.filter((p) => p.layer === "dim" && p.u !== `dim:${id}` && !p.img && !p.sym && !p.fill && p.pts.slice(1).some((q, i) => segsCross(from, to, p.pts[i], q))).length;
}

export function clearAngles(base: DrawingResult, anns: DrawingAnnotation[], ids: ReadonlySet<string>): DrawingAnnotation[] {
  const mine = anns.filter((a): a is AngleA => a.type === "dim" && a.kind === "angle" && ids.has(a.id));
  if (!mine.length || mine.length > MAX) return anns;
  let out = anns;
  for (const a of mine) {
    const now = withAnnotations(base, out);
    if (!through(now, a.id)) continue;
    const from = textMid(now, a.id);
    let best = { a, n: 10 * (through(now, a.id) + 2 * sheetOverlaps(now).total) };
    search: for (const jog of JOGS)
      for (const d of OFFS) {
        if (!jog && !d) continue;
        const c: AngleA = { ...a, offset: a.offset + d, ...(jog ? { jog } : {}) };
        const r = withAnnotations(base, out.map((x) => (x.id === a.id ? c : x)));
        const n = 10 * (through(r, a.id) + 2 * sheetOverlaps(r).total) + between(r, a.id, from);
        if (n < best.n) best = { a: c, n };
        if (n <= 1) break search;
      }
    if (best.a !== a) out = out.map((x) => (x.id === a.id ? best.a : x));
  }
  return out;
}
