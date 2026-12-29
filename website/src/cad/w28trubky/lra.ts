/**
 * TR28-02 – údaje pro ohýbačku. XYZ (průsečíky os) ↔ LRA: L = posuv (rovný kus před ohybem), R = natočení roviny ohybu proti
 * předchozí [°, kladně po směru šroubu do směru posuvu], A = úhel ohybu [°]. Dva ohyby bez rovného kusu ve stejné rovině a se
 * stejným poloměrem = jeden ohyb (180° U-ohyb nejde zadat jedním průsečíkem).
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { Vec3 } from "../types";
import { frameAt, spin, tubePath, type PathPoint, type TubePath } from "./path";

export type LraRow = { l: number; r: number; a: number; R: number };
export type Lra = { rows: LraRow[]; /** rovný kus za posledním ohybem */ last: number };
export type Start = { p: Vec3; d: Vec3; axis: Vec3 };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const DEG = 180 / Math.PI;

export function toLra(path: TubePath): Lra {
  const rows: LraRow[] = [];
  let l = 0;
  let prev: Vec3 | null = null;
  for (const s of path.segs) {
    if (s.kind === "line") {
      l += s.len;
      continue;
    }
    let r = 0;
    if (prev) {
      // znaménko podle směru posuvu na začátku ohybu; předchozí osa je kolmá na týž směr
      r = Math.atan2(dot(cross(prev, s.axis), s.dir), dot(prev, s.axis)) * DEG;
      if (Math.abs(r) < 1e-9) r = 0;
      if (r <= -180 + 1e-9) r = 180;
    }
    const p = rows[rows.length - 1];
    if (p && l < 1e-6 && Math.abs(r) < 1e-6 && Math.abs(p.R - s.r) < 1e-6) p.a += s.angle * DEG;
    else rows.push({ l, r, a: s.angle * DEG, R: s.r });
    l = 0;
    prev = s.axis;
  }
  return { rows, last: l };
}
/** kde trubka začíná a kam se poprvé ohýbá – aby se tabulka vrátila do stejného místa */
export function startOf(path: TubePath): Start {
  const s = path.segs[0];
  const b = path.segs.find((x) => x.kind === "bend");
  const d = s.dir;
  return { p: s.kind === "line" ? s.from : s.at, d, axis: b && b.kind === "bend" ? b.axis : Math.abs(d[2]) < 0.999 ? unit(cross(d, unit(cross([0, 0, 1], d)))) : [0, 1, 0] };
}
const unit = (v: Vec3): Vec3 => v.map((k) => k / (Math.hypot(...v) || 1)) as Vec3;
/** bez zadaného začátku: počátek, první kus podél X, první ohyb v rovině XY k ose Y */
export const HOME: Start = { p: [0, 0, 0], d: [1, 0, 0], axis: [0, 0, 1] };

/** `common` = společný poloměr trubky: ohyb s ním nedostane vlastní, takže se pozdější změna společného projeví */
export function toXyz(lra: Lra, start: Start = HOME, common = 0): PathPoint[] {
  const rows = lra.rows.flatMap((w, i): LraRow[] => {
    if (!(w.a > 0) || w.a > 340) throw new Error(tr("Ohyb {0}: úhel {1}° musí být větší než 0 a nejvýš 340.", i + 1, fmt(w.a)));
    if (!(w.R > 0)) throw new Error(tr("Ohyb {0}: chybí poloměr ohybu.", i + 1));
    if (w.l < 0) throw new Error(tr("Ohyb {0}: posuv {1} nesmí být záporný.", i + 1, fmt(w.l)));
    // velký úhel se rozdělí na víc průsečíků – jinak by ležel v nekonečnu
    const n = Math.max(1, Math.ceil(w.a / 150));
    return Array.from({ length: n }, (_, k) => ({ l: k ? 0 : w.l, r: k ? 0 : w.r, a: w.a / n, R: w.R }));
  });
  let { p, d, axis } = start;
  const pts: PathPoint[] = [{ p }];
  const go = (l: number) => (p = p.map((x, k) => x + d[k] * l) as Vec3);
  let t0 = 0;
  for (const w of rows) {
    axis = spin(axis, d, w.r / DEG);
    const t = w.R * Math.tan(w.a / DEG / 2);
    go(t0 + w.l + t);
    pts.push(Math.abs(w.R - common) < 1e-9 ? { p } : { p, r: w.R });
    d = unit(spin(d, axis, w.a / DEG));
    t0 = t;
  }
  go(t0 + lra.last);
  pts.push({ p });
  return pts;
}
/** kontrolní kolečko: největší vzdálenost bodů po převodu tam a zpět */
export function roundTrip(pts: PathPoint[], R: number, size: number): number {
  const a = tubePath(pts, R, size);
  const b = tubePath(toXyz(toLra(a), startOf(a)), R, size);
  // stejná místa po ose (začátky všech úseků a konec) – počet průsečíků se lišit smí (ohyb nad 150° se dělí)
  let l = 0;
  const at = [0, ...a.segs.map((q) => (l += q.len))];
  return Math.max(...at.map((x) => [frameAt(a, x).p, frameAt(b, x).p]).map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
}
/** text tabulky „L R A; L R A R60; L“ → LRA (poslední číslo = rovný konec) */
export const lraHint = () => tr("řádky posuv natočení úhel oddělené středníkem, na konci samotný rovný kus: 140 0 90; 80 90 45 r40; 120");
export function parseLra(text: string, R: number): Lra {
  const parts = text.split(";").map((s) => s.trim()).filter(Boolean);
  const N = String.raw`([+-]?[\d.,]+)`;
  const n = (s: string) => {
    const v = parseFloat(s.replace(",", "."));
    if (!Number.isFinite(v)) throw new Error(tr("Tabulka ohybů: „{0}“ není číslo", s));
    return v;
  };
  const rows: LraRow[] = [];
  let last = 0;
  parts.forEach((s, i) => {
    const m = new RegExp(`^${N}\\s+${N}\\s+${N}(?:\\s+r\\s*${N})?$`, "i").exec(s);
    if (m) return void rows.push({ l: n(m[1]), r: n(m[2]), a: n(m[3]), R: m[4] ? n(m[4]) : R });
    const e = new RegExp(`^${N}$`).exec(s);
    if (e && i === parts.length - 1) return void (last = n(e[1]));
    throw new Error(tr("Tabulka ohybů: řádek „{0}“ nejde přečíst – {1}", s, lraHint()));
  });
  if (!rows.length) throw new Error(tr("Tabulka ohybů: chybí aspoň jeden ohyb – {0}", lraHint()));
  return { rows, last };
}
