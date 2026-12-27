/**
 * Doplněné kóty (`výkres dokótovat`, „Doplnit vše“) se odsazují od měřeného prvku, ne od obrysu: řada, která vyjde těsně
 * k obrysu, má hodnotu na obrysové hraně. Taková řada patří do první řady mimo obrys (ISO 129-1) a další řady za ní po
 * rozestupu; řady hluboko uvnitř pohledu zůstanou u svého prvku. Odstup roste s výškou písma kót.
 */
import type { PlacedView } from "../drawing";
import type { DrawingAnnotation, Vec2 } from "../types";
import { dimTextSize } from "./dim-look";

/** kolikrát větší rozestup řad potřebuje písmo kót proti výchozímu 3,5 mm (menší písmo řady nestahuje) */
export const rowScale = (): number => Math.max(1, dimTextSize() / 3.5);
const FIRST = 8;
const STEP = 7;

type Lin = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal" | "vertical"; a: Vec2; b: Vec2; offset: number };
const isLin = (a: DrawingAnnotation): a is Lin => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && !a.ord && !a.text;

/** vzdálenost řady od obrysu (kladně ven) a rozsah kóty podél ní [mm listu] */
export function dimRow(v: PlacedView, a: Pick<Lin, "kind" | "a" | "b" | "offset">) {
  const k = a.kind === "horizontal" ? 1 : 0;
  const at = (q: Vec2, i: 0 | 1) => (i ? v.py + (q[1] - v.y0) * v.s : v.px + (q[0] - v.x0) * v.s);
  const pos = at(a.a, k) + a.offset;
  const lo = k ? v.py : v.px;
  const hi = lo + (k ? v.h : v.w) * v.s;
  const side = a.offset < 0 ? -1 : 1;
  const [u, w] = [at(a.a, k ? 0 : 1), at(a.b, k ? 0 : 1)];
  return { side, dist: side > 0 ? pos - hi : lo - pos, from: Math.min(u, w), to: Math.max(u, w), pos };
}

export function rowsOutside(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], ids: ReadonlySet<string>): DrawingAnnotation[] {
  const out = [...anns];
  const k = rowScale();
  const cand = out.flatMap((a, i) => {
    const v = ids.has(a.id) && isLin(a) ? views.find((x) => x.key === a.view) : undefined;
    return v ? [{ i, v, r: dimRow(v, a as Lin) }] : [];
  });
  cand.sort((p, q) => p.r.dist - q.r.dist);
  for (const { i, v, r } of cand) {
    const a = out[i] as Lin;
    // hodnota stojí nad čarou / vlevo od ní: u horní a levé strany sahá ven, u spodní a pravé dovnitř k obrysu
    const inner = r.side > 0 ? -1 : -(1.2 + dimTextSize() + 0.8);
    if (r.dist <= inner) continue;
    let d = r.dist >= FIRST * k - 0.05 ? r.dist : FIRST * k;
    const other = out.flatMap((b, j) => (j !== i && isLin(b) && b.view === a.view && b.kind === a.kind ? [dimRow(v, b)] : [])).filter((b) => b.side === r.side && Math.min(b.to, r.to) - Math.max(b.from, r.from) > 1);
    // řady, které teprve přijdou na řadu, uhnou samy
    const fixed = other.filter((b) => !cand.some((c) => Math.abs(c.r.pos - b.pos) < 1e-6 && c.r.dist > r.dist + 1e-6));
    for (let guard = 0; guard < 12; guard++) {
      const hit = fixed.find((b) => Math.abs(b.dist - d) < STEP * k - 0.05);
      if (!hit) break;
      d = Math.max(d, hit.dist) + (Math.max(d, hit.dist) === hit.dist ? STEP * k : 0.5);
    }
    const move = (d - r.dist) * r.side;
    if (Math.abs(move) > 0.05) out[i] = { ...a, offset: Math.round((a.offset + move) * 100) / 100 };
  }
  return out;
}
