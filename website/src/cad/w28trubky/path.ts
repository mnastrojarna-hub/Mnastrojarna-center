/**
 * TR28-01: ohýbaná trubka – dráha z bodů (průsečíky os rovných kusů) a poloměrů ohybu na ose. Čistý výpočet bez jádra:
 * rovné kusy, ohyby (střed, osa, úhel) a rozvinutá délka. Zápis dráhy: „x y z; x y z r60; x y z“ (r = vlastní poloměr ohybu).
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { Vec3 } from "../types";

export type PathPoint = { p: Vec3; r?: number };
export type Straight = { kind: "line"; from: Vec3; dir: Vec3; len: number };
export type Bend = { kind: "bend"; at: Vec3; center: Vec3; axis: Vec3; dir: Vec3; angle: number; r: number; len: number };
export type TubePath = { segs: (Straight | Bend)[]; length: number; bends: number };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: Vec3, d: Vec3, k: number): Vec3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const N = String.raw`[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const POINT = new RegExp(String.raw`^\s*(${N})\s+(${N})\s+(${N})(?:\s+r\s*(${N}))?\s*$`, "i");
const num = (t: string) => parseFloat(t.replace(",", "."));

export const pathHint = () => tr("body oddělené středníkem: x y z; x y z; x y z – vlastní poloměr ohybu za bodem: x y z r60");

export function parsePath(text: string): PathPoint[] {
  const parts = text.split(";").filter((s) => s.trim());
  const pts = parts.map((s, i) => {
    const m = POINT.exec(s);
    if (!m) throw new Error(tr("Bod {0} dráhy „{1}“ nejde přečíst – {2}", i + 1, s.trim(), pathHint()));
    return { p: [num(m[1]), num(m[2]), num(m[3])] as Vec3, ...(m[4] ? { r: num(m[4]) } : {}) };
  });
  if (pts.length < 2) throw new Error(tr("Dráha trubky potřebuje aspoň dva body – {0}", pathHint()));
  return pts;
}

/** Rovné kusy a ohyby dráhy; nevyrobitelná dráha = chyba s číslem bodu a s hodnotou, která vyhoví. */
export function tubePath(pts: PathPoint[], R: number, outer: number): TubePath {
  const dirs: Vec3[] = [];
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const d = sub(pts[i].p, pts[i - 1].p);
    const l = Math.hypot(...d);
    if (l < 1e-6) throw new Error(tr("Body {0} a {1} dráhy jsou totožné.", i, i + 1));
    lens.push(l);
    dirs.push([d[0] / l, d[1] / l, d[2] / l]);
  }
  /** délka, kterou ohyb v bodě i ubere z obou sousedních rovných kusů */
  const cut = pts.map(() => 0);
  const bends = new Map<number, Bend>();
  for (let i = 1; i < pts.length - 1; i++) {
    const u = dirs[i - 1];
    const v = dirs[i];
    const c = cross(u, v);
    const s = Math.hypot(...c);
    const angle = Math.atan2(s, dot(u, v));
    if (angle < 1e-7) continue; // bod na přímce – žádný ohyb
    if (Math.PI - angle < 1e-4) throw new Error(tr("V bodě {0} se dráha vrací sama po sobě – posuňte bod.", i + 1));
    const r = pts[i].r ?? R;
    if (!(r > outer / 2)) throw new Error(tr("Poloměr ohybu {0} v bodě {1} musí být větší než polovina vnějšího průměru ({2}).", fmt(r), i + 1, fmt(outer / 2)));
    const axis: Vec3 = [c[0] / s, c[1] / s, c[2] / s];
    const t = r * Math.tan(angle / 2);
    const at = along(pts[i].p, u, -t);
    cut[i] = t;
    bends.set(i, { kind: "bend", at, center: along(at, cross(axis, u), r), axis, dir: u, angle, r, len: r * angle });
  }
  const segs: TubePath["segs"] = [];
  for (let i = 0; i < dirs.length; i++) {
    const free = lens[i] - cut[i] - cut[i + 1];
    if (free < -1e-6) throw new Error(tr("Mezi body {0} a {1} ({2} mm) se ohyby nevejdou – potřebují {3} mm. Zmenšete poloměr, nebo body oddalte.", i + 1, i + 2, fmt(lens[i]), fmt(cut[i] + cut[i + 1])));
    if (free > 1e-6) segs.push({ kind: "line", from: along(pts[i].p, dirs[i], cut[i]), dir: dirs[i], len: free });
    const b = bends.get(i + 1);
    if (b) segs.push(b);
  }
  return { segs, length: segs.reduce((a, s) => a + s.len, 0), bends: bends.size };
}
