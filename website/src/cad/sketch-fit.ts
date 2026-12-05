/**
 * Vlna 24, kolo 4, stopa a2 (KEY-039): body kót skici pro „Zobrazit vše“ ve skicáři. Dřív se pohled přizpůsoboval jen
 * geometrii – hodnota kóty odsazené nad obrys zůstala nad horním okrajem plátna. Body jsou v mm skici a počítají se
 * stejně jako vykreslení kóty (renderDim v components/cad/sketcher.tsx): popisek s hodnotou a konce kótovací čáry
 * (u kót poloměru / průměru i bod na kružnici, u úhlové kóty oblouk). Okraj na šířku textu dává `fitView` (pad 1,5).
 */
import { refCircle, refLine, refPoint } from "./sketch-solver";
import type { SketchDim, SketchEntity, Vec2 } from "./types";

const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Vec2, k: number): Vec2 => [a[0] * k, a[1] * k];

function foot(p: Vec2, l: [Vec2, Vec2]): Vec2 {
  const d = sub(l[1], l[0]);
  const t = ((p[0] - l[0][0]) * d[0] + (p[1] - l[0][1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1e-12);
  return add(l[0], mul(d, t));
}
function cross(a: [Vec2, Vec2], b: [Vec2, Vec2]): Vec2 | null {
  const r = sub(a[1], a[0]);
  const s = sub(b[1], b[0]);
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((b[0][0] - a[0][0]) * s[1] - (b[0][1] - a[0][1]) * s[0]) / den;
  return add(a[0], mul(r, t));
}

/** Body jedné kóty v mm (popisek jako první); kóta bez platných odkazů = []. */
export function dimPoints(m: Map<string, SketchEntity>, d: SketchDim): Vec2[] {
  const off: Vec2 = d.offset ?? [0, 10];
  if (d.type === "radius" || d.type === "diameter" || d.type === "arcLength") {
    const c = refCircle(m, d.refs[0]);
    if (!c) return [];
    const L = Math.hypot(off[0], off[1]);
    const u: Vec2 = L > 1e-9 ? [off[0] / L, off[1] / L] : [Math.SQRT1_2, Math.SQRT1_2];
    return [add(c.c, off), add(c.c, mul(u, c.r)), ...(d.type === "diameter" ? [sub(c.c, mul(u, c.r))] : [])];
  }
  if (d.type === "angle") {
    const la = refLine(m, d.refs[0]);
    const lb = d.refs[1] ? refLine(m, d.refs[1]) : null;
    if (!la || !lb) return [];
    const x = cross(la, lb) ?? la[0];
    const rad = Math.hypot(off[0], off[1]);
    let s = Math.atan2(la[1][1] - la[0][1], la[1][0] - la[0][0]);
    let e = Math.atan2(lb[1][1] - lb[0][1], lb[1][0] - lb[0][0]);
    let sw = (((e - s) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (sw > Math.PI) {
      [s, e] = [e, s];
      sw = 2 * Math.PI - sw;
    }
    const at = (k: number, r: number): Vec2 => [x[0] + r * Math.cos(s + sw * k), x[1] + r * Math.sin(s + sw * k)];
    return [at(0.5, rad * 1.25), at(0, rad), at(1, rad)];
  }
  // lineární kóty: body p1, p2 jako ve skicáři
  let p1: Vec2 | null = null;
  let p2: Vec2 | null = null;
  const [r0, r1] = d.refs;
  if (d.type === "length" || (d.type === "distance" && !r1)) {
    const l = refLine(m, r0);
    if (l) [p1, p2] = l;
  } else {
    const la = refLine(m, r0);
    const lb = r1 ? refLine(m, r1) : null;
    const pa = refPoint(m, r0);
    const pb = r1 ? refPoint(m, r1) : null;
    if (la && lb) {
      p1 = [(lb[0][0] + lb[1][0]) / 2, (lb[0][1] + lb[1][1]) / 2];
      p2 = foot(p1, la);
    } else if (pa && lb && !la) {
      p1 = pa;
      p2 = foot(pa, lb);
    } else if (pb && la && !lb) {
      p1 = pb;
      p2 = foot(pb, la);
    } else if (pa && pb) {
      p1 = pa;
      p2 = pb;
    }
  }
  if (!p1 || !p2) return [];
  let u: Vec2;
  if (d.type === "horizontal") u = [1, 0];
  else if (d.type === "vertical") u = [0, 1];
  else {
    const dd = sub(p2, p1);
    const L = Math.hypot(dd[0], dd[1]) || 1;
    u = [dd[0] / L, dd[1] / L];
  }
  const n: Vec2 = [-u[1], u[0]];
  const mid: Vec2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const o = off[0] * n[0] + off[1] * n[1];
  const along = off[0] * u[0] + off[1] * u[1];
  const base = (p: Vec2) => add(add(mid, mul(u, (p[0] - mid[0]) * u[0] + (p[1] - mid[1]) * u[1])), mul(n, o));
  return [add(add(mid, mul(n, o)), mul(u, along)), base(p1), base(p2)];
}

/** Body všech kót skici v mm – přidají se ke geometrii při „Zobrazit vše“. */
export function dimFitPoints(entities: readonly SketchEntity[], dims: readonly SketchDim[] | undefined): Vec2[] {
  if (!dims?.length) return [];
  const m = new Map(entities.map((e) => [e.id, e]));
  return dims.flatMap((d) => dimPoints(m, d)).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

/**
 * Pohled „Zobrazit vše“ skicáře (klávesa F, úvodní zaměření): obálka geometrie (+ podkladu) a bodů kót, okraj `pad`.
 * Nulový rozměr GEOMETRIE (jediná vodorovná / svislá úsečka, bod) má jako dřív 50 mm – kóty obálku jen rozšíří. Kdyby se
 * náhradní rozměr posuzoval až s kótami, popisek odsazený o pár mm nad vodorovnou úsečku by z výšky 0 udělal ~3 mm a pohled
 * by se přiblížil podle šířky: kolem úsečky by nezbylo místo na kreslení (tečný oblouk do [-20; 20]) ani na podklad (kolo 7 –
 * RES-INT3-B29, RES-INT3-U32). `null` = nic k zobrazení.
 */
export function sketchFitView(geom: readonly Vec2[], dimPts: readonly Vec2[], size: { w: number; h: number }, pad = 1.5): { cx: number; cy: number; scale: number } | null {
  const box = (pts: readonly Vec2[]) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const all = geom.length ? geom : dimPts;
  if (!all.length) return null;
  const b = box(all);
  // nulový rozměr geometrie → 50 mm kolem jejího středu (stejně jako dřív bez kót)
  if (b.x1 - b.x0 === 0) [b.x0, b.x1] = [b.x0 - 25, b.x1 + 25];
  if (b.y1 - b.y0 === 0) [b.y0, b.y1] = [b.y0 - 25, b.y1 + 25];
  if (geom.length && dimPts.length) {
    const d = box(dimPts);
    b.x0 = Math.min(b.x0, d.x0);
    b.x1 = Math.max(b.x1, d.x1);
    b.y0 = Math.min(b.y0, d.y0);
    b.y1 = Math.max(b.y1, d.y1);
  }
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, scale: Math.min(size.w / (w * pad), size.h / (h * pad)) };
}
