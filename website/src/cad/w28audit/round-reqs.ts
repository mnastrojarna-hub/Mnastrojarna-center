/**
 * AU28-26 a AU28-30: co musí výkres určit u kulové plochy a u prstence z výsledného tělesa.
 *
 * - **kulová plocha** (kapsa kuličky, kulové dno) – popis „n× SR4,125“ na viditelném oblouku a poloha středů: kapsy rovnoměrně
 *   kolem osy dílu určuje průměr kružnice středů a poloha podél osy, ostatní každý střed souřadnicemi,
 * - **oříznutý prstenec** – poloměr průřezu, vnější poloměr a poloha roviny prstence.
 *
 * Dřív šly obě plochy do „plochy volného tvaru – nezkontrolováno“ a list bez jediného jejich rozměru měl plný počet bodů.
 * Koule v rohu zaoblení (týž poloměr jako zaoblení vedle) a polokulový konec válce téhož poloměru už určené jsou.
 */
import { tr } from "../i18n";
import type { GBox, GCyl, GOther, GTorus, PartGeom } from "../drawing-dims-geom";
import type { DimReq, DimSuggestion, CheckView } from "../dim-complete";
import type { Vec2, Vec3 } from "../types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const eq = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, 1e-4 * Math.max(Math.abs(a), Math.abs(b)));
const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",");
const AXN = ["X", "Y", "Z"] as const;
const kOf = (d: Vec3) => ([0, 1, 2] as const).find((k) => Math.abs(d[k]) > 1 - 1e-6);

/** kulová plocha jako anuloid s nulovým poloměrem kružnice středů – párování kóty s plochou je pak stejné jako u zaoblení */
type Ball = { c: Vec3; r: number; face: number; area: number };
const asTorus = (b: Ball): GTorus => ({ dir: [0, 0, 1], p: [b.c[0], b.c[1], 0], t: b.c[2], R: 0, r: b.r, area: b.area, face: b.face });
const touch = (a: GBox | undefined, b: GBox | undefined) => !a || !b || [0, 1, 2].every((k) => a[0][k] <= b[1][k] + 0.01 && b[0][k] <= a[1][k] + 0.01);

/** kulové plochy, které zatím žádný rozměr neurčuje */
export function ownBalls(g: PartGeom): Ball[] {
  const out: Ball[] = [];
  for (const o of g.others ?? []) {
    if (!o.ball || !(o.area > 1e-4)) continue;
    const { c, r } = o.ball;
    const corner = [...g.cyls.filter((x) => (x.sweep ?? 2 * Math.PI) < 1.5 * Math.PI), ...g.tori].some((x) => eq(x.r, r) && touch(x.box, o.box));
    const cap = g.cyls.some((x) => eq(x.r, r) && len(cross(sub(c, x.p), x.dir)) < 0.01);
    if (!corner && !cap) out.push({ c, r, face: o.face, area: o.area });
  }
  return out;
}

/** osa, kolem které kulové plochy leží rovnoměrně v jedné rovině (plochy půlené dělicí rovinou se počítají jednou) */
function ringOf(centers: readonly Vec3[], axes: readonly { p: Vec3; dir: Vec3 }[]): { p: Vec3; dir: Vec3; R: number; t: number } | null {
  if (centers.length < 2) return null;
  for (const a of axes) {
    const k = kOf(a.dir);
    if (k === undefined) continue;
    const t = dot(sub(centers[0], a.p), a.dir);
    const rad = centers.map((c) => sub(sub(c, a.p), mul(a.dir, dot(sub(c, a.p), a.dir))));
    const R = len(rad[0]);
    if (R < 0.01 || centers.some((c, i) => !eq(dot(sub(c, a.p), a.dir), t) || !eq(len(rad[i]), R))) continue;
    const [u, v] = [0, 1, 2].filter((x) => x !== k);
    const ang = rad.map((q) => Math.atan2(q[v], q[u])).sort((x, y) => x - y);
    const step = (2 * Math.PI) / ang.length;
    if (ang.every((x, i) => Math.abs((i ? x - ang[i - 1] : x + 2 * Math.PI - ang[ang.length - 1]) - step) < 1e-3)) return { p: a.p, dir: a.dir, R, t };
  }
  return null;
}

export type RoundReqs = { reqs: DimReq[]; /** plochy, které položky určují – do „ploch volného tvaru“ nepatří */ faces: Set<number>; area: number };
export function roundReqs(g: PartGeom, box: GBox, facesText: (fs: readonly number[]) => string, known: (k: number, c: number) => boolean, /** položky z historie – celkový rozměr určený poloměrem prstence */ hist: readonly DimReq[] = []): RoundReqs {
  const reqs: DimReq[] = [];
  const bound = (k: number, c: number) => eq(c, box[0][k]) || eq(c, box[1][k]);
  const full = g.cyls.filter((c: GCyl) => (c.sweep ?? 2 * Math.PI) > 1.5 * Math.PI);
  const place = (c: Vec3, label: string, faces: number[], skip: (k: number) => boolean) => {
    for (const k of [0, 1, 2] as const) {
      const v = c[k];
      if (skip(k) || bound(k, v) || known(k, v) || reqs.some((q) => q.kind === "pos" && q.axis === k && eq(q.value, v))) continue;
      reqs.push({ id: `brep:round-pos:${k}:${fmt(v)}`, kind: "pos", label: `${label} – ${AXN[k]} ${fmt(v)}`, source: facesText(faces), dim: "lin", value: v, axis: k, at: [v], point: c, entity: { t: "plane", faces }, status: "missing" });
    }
  };
  const balls = ownBalls(g);
  const groups: Ball[][] = [];
  for (const b of balls) (groups.find((x) => eq(x[0].r, b.r)) ?? (groups.push([]), groups[groups.length - 1])).push(b);
  for (const list of groups) {
    const r = list[0].r;
    const centers: Vec3[] = [];
    for (const b of list) if (!centers.some((c) => len(sub(c, b.c)) < 0.01)) centers.push(b.c);
    const faces = list.map((b) => b.face);
    // jedna položka na kouli, i když ji jádro dělí švem na víc ploch
    const one = centers.map((c) => list.find((b) => len(sub(b.c, c)) < 0.01)!);
    const n = centers.length;
    const head = `${n > 1 ? `${n}× ` : ""}SR${fmt(r)}`;
    reqs.push({ id: `brep:ball:${fmt(r)}`, kind: "size", label: tr("{0} (kulová plocha)", head), source: facesText(faces), dim: "rad", value: r, entity: { t: "round", faces: one.map((b) => b.face) }, brepGeom: { tori: one.map(asTorus) }, ball: head, status: "missing" });
    const ring = ringOf(centers, full);
    if (ring) {
      const k = kOf(ring.dir)!;
      const c = add(ring.p, mul(ring.dir, ring.t));
      reqs.push({ id: `brep:ballpcd:${fmt(r)}:${fmt(ring.R)}`, kind: "size", label: tr("Ø{0} (kružnice středů {1})", fmt(2 * ring.R), head), source: facesText(faces), dim: "dia", value: 2 * ring.R, byValue: true, coneEnd: { c, dir: ring.dir, r: ring.R }, status: "missing" });
      place(c, tr("poloha středů {0}", head), faces, (x) => x !== k);
    }
    // koule sahající na kraj dílu: střed je od něj právě o poloměr, polohu určuje SR s celkovým rozměrem
    else for (const c of centers) place(c, tr("poloha středu SR{0}", fmt(r)), faces, (k) => eq(box[0][k], c[k] - r) || eq(box[1][k], c[k] + r) || full.some((a) => Math.abs(a.dir[k]) < 1e-6 && len(cross(sub(c, a.p), a.dir)) < 0.01));
  }
  for (const t of g.tori) {
    if (!t.tube || (t.sweep ?? 2 * Math.PI) > 2 * Math.PI - 1e-3) continue;
    const c = add(t.p, mul(t.dir, t.t));
    const R = t.R + t.r;
    // celkový rozměr dílu přes prstenec („68“ u prstence Ø68) ho určuje sám – R34 vedle něj by byl týž rozměr podruhé
    const across = [0, 1, 2].filter((k) => Math.abs(t.dir[k]) < 1e-6);
    const whole = across.filter((k) => eq(box[0][k], c[k] - R) && eq(box[1][k], c[k] + R));
    // kraj dílu v ose prstence (čtvrtka): celkový rozměr je poloměr sám – splní ho kóta R
    for (const q of hist) if (q.id.startsWith("overall:") && q.axis !== undefined && !whole.length && across.includes(q.axis) && eq(q.value, R) && bound(q.axis, c[q.axis])) q.coax = `brep:ring:${fmt(R)}`;
    if (!whole.length && !reqs.some((q) => q.id === `brep:ring:${fmt(R)}`)) reqs.push({ id: `brep:ring:${fmt(R)}`, kind: "size", label: tr("R{0} (vnější poloměr prstence)", fmt(R)), source: facesText([t.face]), dim: "rad", value: R, entity: { t: "round", faces: [t.face] }, brepGeom: { cyls: [{ dir: t.dir, p: t.p, r: R, t0: t.t, t1: t.t, ext: true, area: t.area, face: t.face, sweep: t.sweep, ...(t.box ? { box: t.box } : {}) }] }, status: "missing" });
    place(c, tr("poloha středu prstence R{0}", fmt(R)), [t.face], (k) => whole.includes(k) || full.some((a) => Math.abs(a.dir[k]) < 1e-6 && len(cross(sub(c, a.p), a.dir)) < 0.01));
  }
  return { reqs, faces: new Set(balls.map((b) => b.face)), area: balls.reduce((s, b) => s + b.area, 0) };
}

/** popis „n× SR…“ s odkazem na viditelný oblouk kulové plochy (řez nebo obrys); null = v žádném pohledu není vidět */
export function ballSuggestions(q: DimReq, views: readonly CheckView[]): DimSuggestion[] {
  const out: DimSuggestion[] = [];
  for (const t of q.brepGeom?.tori ?? []) {
    const c: Vec3 = add(t.p, mul(t.dir, t.t));
    for (const v of views) {
      if (!v.cam || v.brk) continue;
      const up = cross(v.cam.d, v.cam.x);
      const P: Vec2 = [dot(c, v.cam.x), -dot(c, up)];
      const arc = (v.ents ?? []).find((e) => e.t === "arc" && !e.hidden && e.c && e.r !== undefined && Math.abs(e.r - t.r) < 0.02 && Math.hypot(e.c[0] - P[0], e.c[1] - P[1]) < 0.02) as { a0?: number; da?: number } | undefined;
      if (!arc) continue;
      const m = (arc.a0 ?? 0) + (arc.da ?? 0) / 2;
      const tip: Vec2 = [P[0] + t.r * Math.cos(m), P[1] + t.r * Math.sin(m)];
      const off = 10 / ((v as { s?: number }).s ?? 1);
      for (const [x, y] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) out.push({ kind: "callout", view: v.key, tip, at: [tip[0] + x * off, tip[1] + y * off], lines: [q.ball!] });
    }
  }
  return out;
}
/** kulové plochy bez těch, které nesou vlastní položku – zbytek patří do „ploch volného tvaru“ */
export const restOf = (others: readonly GOther[], r: RoundReqs) => others.filter((o) => !r.faces.has(o.face));
