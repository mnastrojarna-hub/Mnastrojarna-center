/**
 * Popisy s odkazem, jak je vidí oko: text popisu, kterého se dotýká čára nebo šipka jiné kóty či cizího popisu, a odkaz, který
 * míří na skrytou hranu, ačkoli tutéž hranu jiný pohled nebo řez listu ukazuje viditelně.
 */
import type { DText, PlacedView, Poly } from "../drawing";
import { textBox } from "../drawing-symbols";
import type { Vec2 } from "../types";

type Box = [number, number, number, number];
export type CalloutHit = { /** text popisu */ text: DText; /** jednotka, která ho protíná */ by: string; at: Box; arrow: boolean };
type Res = { polys: readonly Poly[]; texts: readonly DText[] };

const isUnit = (u: string | undefined): u is string => !!u && /^(gen:)?(dim|callout):/.test(u);
const isCallout = (u: string | undefined): u is string => !!u && /^(gen:)?callout:/.test(u);
export const unitId = (u: string): string => u.slice(u.lastIndexOf(":") + 1);

const crosses = (p: Vec2, q: Vec2, r: Box): boolean => {
  let t0 = 0;
  let t1 = 1;
  for (const i of [0, 1] as const) {
    const d = q[i] - p[i];
    if (Math.abs(d) < 1e-12) {
      if (p[i] < r[i] || p[i] > r[i + 2]) return false;
      continue;
    }
    const [a, b] = [(r[i] - p[i]) / d, (r[i + 2] - p[i]) / d];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
};

/** texty popisů, do jejichž písma zasahuje čára nebo šipka jiné kóty či popisu (šířka textu podle skutečných šířek znaků) */
export function calloutTextHits(res: Res): CalloutHit[] {
  const lines = res.polys.filter((p) => isUnit(p.u) && !p.img && !p.sym);
  const out: CalloutHit[] = [];
  if (!lines.length) return out;
  for (const t of res.texts) {
    if (!isCallout(t.u) || !t.s.trim() || t.rotate) continue;
    const b = textBox(t);
    const at: Box = [b.x0, b.y0, b.x1, b.y1];
    // tělo písma od účaří po výšku verzálek
    const core: Box = [b.x0 + 0.1, t.y - 0.72 * t.size, b.x1 - 0.1, t.y - 0.1];
    const h = lines.find((p) => p.u !== t.u && p.pts.some((q, i) => i > 0 && crosses(p.pts[i - 1], q, core)));
    if (h) out.push({ text: t, by: h.u!, at, arrow: !!h.fill });
  }
  return out;
}

/** texty popisů na šrafované ploše řezu (ISO 128-50: šrafy textem nevedou) */
export function calloutsOnHatch(res: Res): { text: DText; at: Box }[] {
  const texts = res.texts.filter((t) => isCallout(t.u) && t.s.trim() && !t.rotate);
  if (!texts.length) return [];
  const hatch = res.polys.filter((p) => p.layer === "hatch" && !p.img);
  return texts.flatMap((t) => {
    const b = textBox(t);
    const core: Box = [b.x0 + 0.1, t.y - 0.72 * t.size, b.x1 - 0.1, t.y - 0.1];
    return hatch.some((p) => p.pts.some((q, i) => i > 0 && crosses(p.pts[i - 1], q, core))) ? [{ text: t, at: [b.x0, b.y0, b.x1, b.y1] as Box }] : [];
  });
}

type Ents = NonNullable<PlacedView["ents"]>;
/** hrana pohledu v bodě `q` (souřadnice pohledu): viditelná / jen skrytá / žádná */
function edgeAt(ents: Ents, q: Vec2, tol: number): "seen" | "hidden" | null {
  let hidden = false;
  for (const e of ents) {
    let d: number;
    if (e.t === "line") {
      const [dx, dy] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((q[0] - e.a[0]) * dx + (q[1] - e.a[1]) * dy) / l2)) : 0;
      d = Math.hypot(e.a[0] + u * dx - q[0], e.a[1] + u * dy - q[1]);
    } else {
      const a = Math.atan2(q[1] - e.c[1], q[0] - e.c[0]);
      const turn = ((a - e.a0) * Math.sign(e.da || 1)) % (2 * Math.PI);
      if ((turn < 0 ? turn + 2 * Math.PI : turn) > Math.abs(e.da) + 1e-6) continue;
      d = Math.abs(Math.hypot(q[0] - e.c[0], q[1] - e.c[1]) - e.r);
    }
    if (d > tol) continue;
    if (!e.hidden) return "seen";
    hidden = true;
  }
  return hidden ? "hidden" : null;
}

/** tentýž bod v jiném pohledu na díl ve stejném nebo opačném směru */
function sameSpot(v: PlacedView, w: PlacedView, q: Vec2): Vec2 | null {
  if (!v.cam || !w.cam || w === v || w.brk?.length || v.brk?.length) return null;
  const c = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const dd = c(v.cam.d, w.cam.d);
  const xx = c(v.cam.x, w.cam.x);
  if (Math.abs(Math.abs(dd) - 1) > 1e-6 || Math.abs(Math.abs(xx) - 1) > 1e-6) return null;
  // svislá osa pohledu = d × x
  return [q[0] * xx, q[1] * dd * xx];
}

/** pohled nebo řez, který hranu v bodě `q` pohledu `v` ukazuje viditelně, i když ji `v` má jen čárkovaně */
export function shownElsewhere(views: readonly PlacedView[], v: PlacedView, q: Vec2): { view: PlacedView; at: Vec2 } | null {
  if (!v.ents || edgeAt(v.ents, q, 0.05 / v.s) !== "hidden") return null;
  for (const w of [...views].sort((a, b) => Number(b.key === "section") - Number(a.key === "section"))) {
    const p = sameSpot(v, w, q);
    if (p && w.ents && edgeAt(w.ents, p, 0.02) === "seen") return { view: w, at: p };
  }
  return null;
}

export type HiddenLeader = { u: string; text: string; at: Box; view: string; /** pohled, kde je hrana vidět */ to: string; q: Vec2 };
/** odkazy popisů, které míří na skrytou hranu, ačkoli ji jiný pohled nebo řez ukazuje */
export function hiddenLeaders(res: Res & { views?: readonly PlacedView[] }): HiddenLeader[] {
  const views = res.views ?? [];
  if (views.length < 2) return [];
  const out: HiddenLeader[] = [];
  for (const p of res.polys) {
    if (!p.fill || !isCallout(p.u) || p.pts.length !== 4) continue;
    const tip = p.pts[0];
    for (const v of views) {
      if (!v.ents || tip[0] < v.px - 0.1 || tip[1] < v.py - 0.1 || tip[0] > v.px + v.w * v.s + 0.1 || tip[1] > v.py + v.h * v.s + 0.1) continue;
      const w = shownElsewhere(views, v, [v.x0 + (tip[0] - v.px) / v.s, v.y0 + (tip[1] - v.py) / v.s]);
      if (!w) continue;
      const text = res.texts.find((t) => t.u === p.u && t.s.trim())?.s ?? "";
      out.push({ u: p.u, text, at: [tip[0] - 1.5, tip[1] - 1.5, tip[0] + 1.5, tip[1] + 1.5], view: v.key, to: w.view.key, q: w.at });
      break;
    }
  }
  return out;
}

