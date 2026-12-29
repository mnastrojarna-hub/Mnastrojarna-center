/**
 * Délka oblouku na listu (ISO 129-1): soustředná kótovací čára, před hodnotou značka oblouku. Do středového úhlu 90° jsou
 * vynášecí čáry rovnoběžné s osou oblouku, nad 90° míří ze středu. Kóta se drží oblouku pohledu jako kóta poloměru.
 */
import type { PlacedView, ViewEnt } from "../drawing";
import { textWidth } from "../drawing-symbols";
import { fmtDimTol } from "../dim-tol";
import type { DrawingAnnotation, Vec2 } from "../types";
import { dimArrowSize, dimLook, dimNumber, dimTextSize, withSep } from "./dim-look";

export type ArcLenAnn = Extract<DrawingAnnotation, { type: "arclen" }>;
type ArcEnt = Extract<ViewEnt, { t: "arc" }>;
const FULL = 2 * Math.PI - 1e-6;

/** neúplné oblouky pohledu; navazující kusy téhož oblouku (řez, šev válce) se spojí */
export function viewArcs(ents: readonly ViewEnt[] | undefined): ArcEnt[] {
  const out: ArcEnt[] = [];
  for (const e of ents ?? []) {
    if (e.t !== "arc" || Math.abs(e.da) >= FULL) continue;
    const n: ArcEnt = e.da < 0 ? { ...e, a0: e.a0 + e.da, da: -e.da } : { ...e };
    out.push(n);
  }
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < out.length && !again; i++)
      for (let j = 0; j < out.length; j++) {
        const [p, q] = [out[i], out[j]];
        if (i === j || Math.abs(p.r - q.r) > 1e-3 || Math.hypot(p.c[0] - q.c[0], p.c[1] - q.c[1]) > 1e-3) continue;
        const gap = (((q.a0 - p.a0 - p.da) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
        if (Math.abs(gap) > 1e-4) continue;
        out[i] = { ...p, da: p.da + q.da };
        out.splice(j, 1);
        again = true;
        break;
      }
  }
  return out.filter((a) => a.da < FULL);
}
const inside = (a: { a0: number; da: number }, t: number) => (((t - a.a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) <= a.da + 1e-6;

/** oblouk pohledu se středem `c` a poloměrem `r`; je-li jich víc, ten, na kterém leží směr `ang` [rad, y dolů] */
export function findArc(ents: readonly ViewEnt[] | undefined, c: Vec2, r: number, ang?: number, tol = 1e-2): ArcEnt | null {
  const l = viewArcs(ents).filter((e) => Math.abs(e.r - r) <= tol && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= tol);
  return (ang === undefined ? undefined : l.find((e) => inside(e, ang))) ?? (l.length === 1 || ang === undefined ? (l[0] ?? null) : null);
}

/** kóta podle nynějšího pohledu: oblouk na tomtéž místě, i když se změnil jeho poloměr nebo rozsah */
export function resolveArcLen(views: readonly PlacedView[], a: ArcLenAnn): { a: ArcLenAnn; status: "ok" | "lost" | "noView" } {
  const v = views.find((x) => x.key === a.view);
  if (!v) return { a, status: "noView" };
  if (!v.ents) return { a, status: "ok" };
  const mid = a.a0 + a.da / 2;
  const same = viewArcs(v.ents).filter((e) => Math.hypot(e.c[0] - a.c[0], e.c[1] - a.c[1]) <= 1e-2 && inside(e, mid));
  const e = same.find((x) => Math.abs(x.r - a.r) <= 1e-2) ?? (same.length === 1 ? same[0] : undefined);
  return e ? { a: { ...a, c: e.c, r: e.r, a0: e.a0, da: e.da }, status: "ok" } : { a, status: "lost" };
}

export const arcLenValue = (a: Pick<ArcLenAnn, "r" | "da">): number => a.r * Math.abs(a.da);
/** text kóty bez značky oblouku (tu kreslí čára) */
export function arcLenText(a: ArcLenAnn): string {
  const base = withSep(`${a.prefix ?? ""}${dimNumber(arcLenValue(a), a.places, 2)}${a.suffix ?? ""}${a.tolerance ? ` ${fmtDimTol(a.tolerance)}` : ""}`);
  return a.text != null ? a.text.split("<>").join(base) : base;
}

export type ArcLenGeom = { lines: Vec2[][]; ends: { p: Vec2; dir: Vec2 }[]; text: { x: number; y: number; rotate?: number; s: string } };
/** kresba kóty na listu: C a R v mm listu */
export function arcLenGeom(a: ArcLenAnn, C: Vec2, R: number): ArcLenGeom {
  const at = (c: Vec2, r: number, t: number): Vec2 => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  const mid = a.a0 + a.da / 2;
  const par = a.da <= Math.PI / 2 + 1e-6;
  const off = Math.max(a.offset, -R + 3);
  // do 90° se oblouk posune po ose (kótovací čára je stejně dlouhá jako měřený oblouk), jinak soustředný větší / menší
  const c: Vec2 = par ? at(C, off, mid) : C;
  const r = par ? R : R + off;
  const n = Math.max(6, Math.ceil(a.da / (Math.PI / 36)));
  const arc = (t0: number, t1: number, k = n) => Array.from({ length: k + 1 }, (_, i) => at(c, r, t0 + ((t1 - t0) * i) / k));
  const [gap, over] = [dimLook().gap ?? 1, dimLook().over ?? 1.5];
  const sg = off < 0 ? -1 : 1;
  const ext = (t: number): Vec2[] => {
    const [p, q] = [at(C, R, t), at(c, r, t)];
    const u: Vec2 = par ? [Math.cos(mid) * sg, Math.sin(mid) * sg] : [Math.cos(t) * sg, Math.sin(t) * sg];
    return [[p[0] + u[0] * gap, p[1] + u[1] * gap], [q[0] + u[0] * over, q[1] + u[1] * over]];
  };
  const t1 = a.a0 + a.da;
  const size = dimArrowSize();
  const text = dimTextSize();
  const label = arcLenText(a);
  const tw = textWidth(label, text);
  const sym = text * 0.9;
  const w = sym + 0.8 + tw;
  const roomy = r * a.da > 2 * size + 2;
  const tan = (t: number, s: 1 | -1): Vec2 => [-Math.sin(t) * s, Math.cos(t) * s];
  const lines: Vec2[][] = [arc(a.a0, t1), ext(a.a0), ext(t1)];
  // šipky zvenku: kótovací čára se protáhne tečně za vynášecí čáry
  if (!roomy) for (const [t, s] of [[a.a0, -1], [t1, 1]] as const) lines.push([at(c, r, t), ((p, d) => [p[0] + d[0] * (size + 2), p[1] + d[1] * (size + 2)] as Vec2)(at(c, r, t), tan(t, s))]);
  // hodnota nad kótovací čarou, čte se zdola nebo zprava; u vyduté strany se odsadí o vzepětí oblouku pod textem
  let ang = (mid * 180) / Math.PI + 90;
  ang = ((((ang + 180) % 360) + 360) % 360) - 180;
  if (ang >= 90 - 1e-6) ang -= 180;
  else if (ang < -90 - 1e-6) ang += 180;
  const rad = (ang * Math.PI) / 180;
  const up: Vec2 = [Math.sin(rad), -Math.cos(rad)];
  const outward = up[0] * Math.cos(mid) + up[1] * Math.sin(mid) > 0;
  const half = Math.min(w / 2, r * 0.95);
  const sag = outward ? 0 : r - Math.sqrt(r * r - half * half);
  const p = at(c, r, mid);
  const along: Vec2 = [Math.cos(rad), Math.sin(rad)];
  const put = (x: number, y: number): Vec2 => [p[0] + along[0] * x + up[0] * y, p[1] + along[1] * x + up[1] * y];
  const base = 1.2 + sag;
  const sx = -w / 2 + sym / 2;
  lines.push(Array.from({ length: 9 }, (_, i) => put(sx - (sym / 2) * Math.cos((Math.PI * i) / 8), base + text * 0.22 + text * 0.4 * Math.sin((Math.PI * i) / 8))));
  const tp = put(w / 2 - tw / 2, base);
  return {
    lines,
    ends: roomy ? [{ p: at(c, r, a.a0), dir: tan(a.a0, -1) }, { p: at(c, r, t1), dir: tan(t1, 1) }] : [{ p: at(c, r, a.a0), dir: tan(a.a0, 1) }, { p: at(c, r, t1), dir: tan(t1, -1) }],
    text: { x: tp[0], y: tp[1], s: label, ...(Math.abs(ang) < 0.01 ? {} : { rotate: ang }) },
  };
}

/** odsazení při tažení kóty na bod listu */
export const arcLenOffsetAt = (a: ArcLenAnn, C: Vec2, R: number, q: Vec2): number => {
  const mid = a.a0 + a.da / 2;
  const d = a.da <= Math.PI / 2 + 1e-6 ? (q[0] - C[0]) * Math.cos(mid) + (q[1] - C[1]) * Math.sin(mid) : Math.hypot(q[0] - C[0], q[1] - C[1]);
  return Math.round((d - R) * 100) / 100;
};
