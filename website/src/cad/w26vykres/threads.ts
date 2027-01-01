/**
 * Vlna 26, nálezy A2 a A3: závit na výkrese podle ISO 6410-1 a osy jen u prvků, které jsou v řezu vidět.
 *
 * Závit: velký průměr vnitřního (malý průměr vnějšího) závitu tenkou plnou čarou – v čelním pohledu 3/4 kružnice, v řezu a
 * v pohledu z boku dvě přímky rovnoběžné s osou; konec závitu před dnem díry tlustou čarou přes celý průměr. Kružnice
 * sražení u závitu se v čelním pohledu vynechává (ISO 6410-1, 4.2) – jinak by závit zakryla.
 * Čáry se přidávají do obrazu pohledu (souřadnice pohledu), takže platí i v detailu, v přerušeném pohledu a v souboru.
 */
import type { Vec2, Vec3 } from "../types";

/** závit dílu / komponenty: `r` = poloměr válce v modelu (vrták / velký průměr šroubu), `R` = druhý poloměr (velký / malý) */
export type ThreadMark = { r: number; R: number; internal: boolean; /** délka závitu, 0 = celý válec */ len: number; /** poloha a směr (vrtání, závitu), když jsou známé */ p?: Vec3; a?: Vec3; label?: string };
type Cyl = { a: Vec3; base: Vec3; r: number; tmin: number; tmax: number; inner?: boolean };
type Circ = { c: Vec3; r: number; a: Vec3; cyl: boolean };
/** závit na konkrétním válci tělesa: úsek závitu podél osy, poloha čáry konce závitu */
export type ThreadGeo = Cyl & { R: number; internal: boolean; s0: number; s1: number; end: number | null; /** poloměry kružnic sražení na ose */ bevel: number[] };
type Line = { t: "line"; a: Vec2; b: Vec2; hidden?: boolean };
type Arc = { t: "arc"; c: Vec2; r: number; da: number; hidden?: boolean };
type Ent = Line | (Arc & { a0: number });
type Cam = { d: Vec3; x: Vec3 };
type PolyLike = { pts: Vec2[]; layer: string; width?: number; arc?: { c: Vec2; r: number; a0: number; da: number } };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const at = (c: Cyl, t: number): Vec3 => [c.base[0] + c.a[0] * t, c.base[1] + c.a[1] * t, c.base[2] + c.a[2] * t];
/** vzdálenost bodu od osy válce */
const off = (c: Cyl, p: Vec3) => {
  const t = dot(p, c.a);
  const q = at(c, t);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
const up = (c: Cam): Vec3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];
const img = (c: Cam, p: Vec3): Vec2 => [dot(p, c.x), -dot(p, up(c))];

/**
 * Závity na válcích tělesa. Závit dílu se pozná podle poloměru válce (jako popis závitu), u sestavy (`placed`) musí sedět i
 * osa – válec stejného průměru v jiném dílu závit nedostane. `bottom(c, end)` = na konci válce je dno díry (hrot, ploché dno).
 */
export function threadGeos(cyls: readonly Cyl[], circles: readonly Circ[], marks: readonly ThreadMark[], placed: boolean, bottom: (c: Cyl, end: 0 | 1) => boolean): ThreadGeo[] {
  const out: ThreadGeo[] = [];
  for (const c of cyls) {
    const near = marks.filter((m) => m.internal === !!c.inner && Math.abs(m.r - c.r) < 0.03);
    const on = (m: ThreadMark) => !!m.p && !!m.a && Math.abs(dot(m.a, c.a)) > 0.9999 && off(c, m.p) < 0.05;
    const m = near.find(on) ?? (placed ? near.find((q) => q.p && q.a && Math.abs(dot(q.a, c.a)) > 0.9999 && dot(q.p, c.a) > c.tmin - 3 && dot(q.p, c.a) < c.tmax + 3) : near[0]);
    if (!m) continue;
    const L = c.tmax - c.tmin;
    const b0 = !!c.inner && bottom(c, 0);
    const b1 = !!c.inner && bottom(c, 1);
    // ústí (začátek závitu): opačný konec než dno; u průchozí díry a šroubu konec blíž zadané poloze
    const p = m.p && on(m) ? dot(m.p, c.a) : null;
    // vnější závit má i směr: úsek od zadané polohy délky `len`, který leží na válci
    const dirK = p !== null && !c.inner && m.len > 0 && m.a ? Math.sign(dot(m.a, c.a)) : 0;
    const cover = (k: number) => (p === null ? 0 : Math.min(c.tmax, Math.max(p, p + k * m.len)) - Math.max(c.tmin, Math.min(p, p + k * m.len)));
    const fromMax = b0 !== b1 ? b0 : dirK ? (cover(dirK) > 0.05 ? dirK < 0 : dirK > 0) : p !== null ? Math.abs(p - c.tmax) < Math.abs(p - c.tmin) : true;
    const mouth = fromMax ? c.tmax : c.tmin;
    const k = fromMax ? 1 : -1;
    // sražení ústí: závit začíná tam, kde kužel dosáhne velkého průměru
    const cone = circles.filter((q) => !q.cyl && Math.abs(dot(q.a, c.a)) > 0.9999 && off(c, q.c) < 0.02 && q.r > c.r + 0.01 && k * (dot(q.c, c.a) - mouth) > 1e-3 && k * (dot(q.c, c.a) - mouth) < 3 * (q.r - c.r) + 0.01).sort((x, y) => x.r - y.r)[0];
    const start = cone && c.inner && cone.r > m.R ? mouth + (k * Math.abs(dot(cone.c, c.a) - mouth) * (m.R - c.r)) / (cone.r - c.r) : mouth;
    // délka se měří od povrchu (zadaná poloha, jinak konec sražení)
    const face = p !== null && Math.abs(p - mouth) < 3 * m.R ? p : cone ? dot(cone.c, c.a) : mouth;
    const stop = m.len > 0 ? face - k * m.len : null;
    const part = stop !== null && k * (stop - (fromMax ? c.tmin : c.tmax)) > 0.05 && Math.abs(face - stop) < L + 3 * m.R;
    const end = part ? stop! : fromMax ? c.tmin : c.tmax;
    const bevel = [...new Set(circles.filter((q) => !q.cyl && Math.abs(dot(q.a, c.a)) > 0.9999 && off(c, q.c) < 0.02 && (c.inner ? q.r > c.r + 0.01 && q.r < 1.4 * m.R : q.r < c.r - 0.01 && q.r > 0.6 * m.R)).map((q) => q.r))];
    // vnější závit se zadaným začátkem uprostřed čepu: kreslí se jen jeho úsek, čára konce je na tom okraji, který leží na válci
    const k1 = dirK && cover(dirK) > 0.05 ? dirK : -dirK;
    if (p !== null && dirK && cover(k1) > 0.05) {
      const [lo, hi] = [Math.max(c.tmin, Math.min(p, p + k1 * m.len)), Math.min(c.tmax, Math.max(p, p + k1 * m.len))];
      const inner = [lo, hi].find((t) => t > c.tmin + 0.05 && t < c.tmax - 0.05 && !circles.some((q) => !q.cyl && off(c, q.c) < 0.02 && Math.abs(dot(q.c, c.a) - t) < 0.02));
      out.push({ ...c, R: m.R, internal: false, s0: lo, s1: hi, end: inner ?? null, bevel });
      continue;
    }
    out.push({ ...c, R: m.R, internal: m.internal, s0: Math.min(start, end), s1: Math.max(start, end), end: part || (c.inner && b0 !== b1) ? end : null, bevel });
  }
  return out;
}

/** Je osa válce v obraze vidět? Obraz má čáry rovnoběžné s osou souměrně po obou stranách (stěna díry, obrys čepu); vrací jejich odstup. */
export function silhouette(cam: Cam, ents: readonly { t: string }[], c: Cyl): number | null {
  const [p, q] = [img(cam, at(c, c.tmin)), img(cam, at(c, c.tmax))];
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (L < 1e-6) return null;
  const u: Vec2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
  const sides: number[][] = [[], []];
  for (const e of ents as readonly Ent[]) {
    if (e.t !== "line" || e.hidden) continue;
    const w = (v: Vec2) => -(v[0] - p[0]) * u[1] + (v[1] - p[1]) * u[0];
    const s = (v: Vec2) => (v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1];
    const [wa, wb] = [w(e.a), w(e.b)];
    if (Math.abs(wa - wb) > 1e-3 || Math.abs(wa) < 1e-3 || Math.abs(wa) > c.r + 0.02) continue;
    if (Math.min(Math.max(s(e.a), s(e.b)), L) - Math.max(Math.min(s(e.a), s(e.b)), 0) < 1e-3) continue;
    sides[wa > 0 ? 1 : 0].push(Math.abs(wa));
  }
  const both = sides[0].filter((h) => sides[1].some((g) => Math.abs(g - h) < 0.02));
  return both.length ? Math.max(...both) : null;
}

/** Je osa v obraze vidět? Stěna válce (`silhouette`), jinak souměrná dvojice čar kužele nebo oblouk se středem na ose. */
export function axisSeen(cam: Cam, ents: readonly { t: string }[], c: Cyl): boolean {
  if (silhouette(cam, ents, c) !== null) return true;
  const [p, q] = [img(cam, at(c, c.tmin)), img(cam, at(c, c.tmax))];
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (L < 1e-6) return false;
  const u: Vec2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
  const loc = (v: Vec2): Vec2 => [(v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1], -(v[0] - p[0]) * u[1] + (v[1] - p[1]) * u[0]];
  const inside = (v: Vec2) => v[0] > -0.02 && v[0] < L + 0.02 && Math.abs(v[1]) < c.r + 0.02;
  const slant: [Vec2, Vec2][] = [];
  for (const e of ents as readonly Ent[]) {
    if (e.hidden) continue;
    if (e.t === "arc") {
      if (Math.abs(loc(e.c)[1]) < 0.02 && e.r < c.r + 0.02 && Math.abs(e.da) > 0.5) return true;
      continue;
    }
    const s: [Vec2, Vec2] = [loc(e.a), loc(e.b)];
    if (inside(s[0]) && inside(s[1]) && Math.abs(s[0][0] - s[1][0]) > 0.02 && Math.max(Math.abs(s[0][1]), Math.abs(s[1][1])) > 0.05) slant.push(s);
  }
  const eq = (x: Vec2, y: Vec2) => Math.abs(x[0] - y[0]) < 0.03 && Math.abs(x[1] + y[1]) < 0.03;
  return slant.some((x, i) => slant.some((y, j) => j > i && ((eq(x[0], y[0]) && eq(x[1], y[1])) || (eq(x[0], y[1]) && eq(x[1], y[0])))));
}

const circleAt = (e: Ent, c: Vec2, r: number) => e.t === "arc" && !e.hidden && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) < 0.02 && Math.abs(e.r - r) < 0.02;

/** Doplní do obrazu pohledu čáry závitů (vrací nový seznam čar; bez závitu v pohledu tentýž). */
export function withThreads<P extends PolyLike>(cam: Cam, polys: P[], ents: readonly { t: string }[], ths: readonly ThreadGeo[]): P[] {
  let out = polys;
  const add = (l: P) => (out = [...out, l]);
  const W = 0.25;
  const drawn: { c: Vec2; R: number }[] = [];
  for (const g of ths) {
    const face = Math.abs(dot(g.a, cam.d));
    if (face > 0.9999) {
      const c = img(cam, at(g, g.tmin));
      if (!(ents as readonly Ent[]).some((e) => circleAt(e, c, g.r))) continue;
      // kružnice sražení se u závitu nekreslí
      const bevel = (l: P) => l.layer === "visible" && l.pts.length > 4 && g.bevel.some((r) => l.pts.every((q) => Math.abs(Math.hypot(q[0] - c[0], q[1] - c[1]) - r) < 0.02));
      if (out.some(bevel)) out = out.filter((l) => !bevel(l));
      // dva závity za sebou v téže ose (příčný závit skrz trubku) mají v pohledu jednu kružnici, ne dvě na sobě
      if (drawn.some((q) => Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) < 0.02 && Math.abs(q.R - g.R) < 0.02)) continue;
      drawn.push({ c, R: g.R });
      const pts: Vec2[] = [];
      for (let i = 0; i <= 54; i++) {
        const t = ((-5 + 5 * i) * Math.PI) / 180;
        pts.push([c[0] + g.R * Math.cos(t), c[1] + g.R * Math.sin(t)]);
      }
      add({ pts, layer: "thin", width: W, arc: { c, r: g.R, a0: (-5 * Math.PI) / 180, da: 1.5 * Math.PI } } as P);
    } else if (face < 1e-3) {
      const h = silhouette(cam, ents, g);
      if (h === null) continue;
      const R = Math.sqrt(Math.max(0, g.R * g.R - g.r * g.r + h * h));
      if (!(R > 0)) continue;
      const [p, q] = [img(cam, at(g, g.s0)), img(cam, at(g, g.s1))];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 0.05) continue;
      const n: Vec2 = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L];
      for (const k of [-R, R]) add({ pts: [[p[0] + n[0] * k, p[1] + n[1] * k], [q[0] + n[0] * k, q[1] + n[1] * k]], layer: "thin", width: W } as P);
      if (g.end !== null) {
        const e = img(cam, at(g, g.end));
        const w = Math.max(R, h);
        add({ pts: [[e[0] - n[0] * w, e[1] - n[1] * w], [e[0] + n[0] * w, e[1] + n[1] * w]], layer: "visible" } as P);
      }
    }
  }
  return out;
}

/** závity, jejichž kružnice je v čelním pohledu vidět (souřadnice pohledu) */
export function faceMarks(cam: Cam, ents: readonly { t: string }[], ths: readonly ThreadGeo[]): { c: Vec2; r: number; R: number }[] {
  return ths.flatMap((g) => {
    if (Math.abs(dot(g.a, cam.d)) < 0.9999) return [];
    const c = img(cam, at(g, g.tmin));
    return (ents as readonly Ent[]).some((e) => circleAt(e, c, g.r)) ? [{ c, r: g.r, R: g.R }] : [];
  }).filter((m, i, l) => l.findIndex((q) => Math.hypot(q.c[0] - m.c[0], q.c[1] - m.c[1]) < 0.02 && Math.abs(q.R - m.R) < 0.02) === i);
}
