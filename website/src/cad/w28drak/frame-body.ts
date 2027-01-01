/**
 * LT28-15 – rovná část trupu po skutečných dílech: přepážky z oblouků, podélníky, panely potahu, podlaha na nosnících a vzpěrách,
 * okna a dveře; od stupně 2 i spojky a příložky, od stupně 3 výztuhy podélníků. Rozteče jsou pravidelné, takže celé pole mezi
 * přepážkami i celé oddíly jsou podsestavy vložené mnohokrát.
 *
 * Stěna zadaná u trupu zastupuje potah i s kostrou. Tloušťka potahu se proto dopočítá tak, aby konstrukce vážila totéž.
 */
import { probe, shiftInside, type Inside } from "./frame-clear";
import { tr } from "../i18n";
import type { Body, V2, V3 } from "./craft";
import { deg, GLUE as G, Oval, Pen, Rack, Shop, type Made, type Put, type Unit } from "./frame";
import { drill, type Hole } from "./outfit";

export type Detail = { level: 1 | 2 | 3; /** rozteč přepážek a podélníků [mm] */ frame: number; str: number };
export const DETAIL: Detail = { level: 3, frame: 530, str: 180 };

/** rozměry odvozené z trupu: `u` podle průměru, `k` podle stěny */
type Dims = ReturnType<typeof dims>;
export function dims(w: number, skin: number, sheet: number) {
  const u = Math.max(0.3, Math.min(1.2, w / 5800));
  const k = Math.max(0.3, Math.min(2, skin / 5));
  const hs = 35 * u;
  const tc = 1.6 * k;
  return {
    u, k, ts: sheet, hs, tc, tS: 1.6 * k, foot: 20 * u, lip: 15 * u,
    /** stojina a pásnice přepážky, její hloubka a pásnice po X */
    tF: 2 * k, fd: 100 * u, fb: 22 * u, top: sheet + hs + tc + 2,
    /** vzdálenost přepážky od zadního konce pole */
    back: 60 * u,
  };
}

/** otvor ve válcové části: místo po X, úhel, poloměr a směr */
type Gap = { x: number; f: number; r: number; hole: Hole };

export type Built = { root: Unit; x: V2; /** tloušťka potahu a hmotnost zjednodušené stěny v témže úseku */ sheet: number; shell: number; shapes: number; notes: string[] };

/** nejdelší úsek se stálým průřezem */
export function straight(b: Body): { x0: number; x1: number; w: number; h: number; z: number } | null {
  let best: { x0: number; x1: number; w: number; h: number; z: number } | null = null;
  for (let i = 0; i < b.rings.length; i++) {
    const r = b.rings[i];
    let j = i;
    while (j + 1 < b.rings.length && ["w", "h", "z"].every((k) => Math.abs(b.rings[j + 1][k as "w"] - r[k as "w"]) < 1e-6)) j++;
    if (j > i && b.rings[j].x - r.x > (best ? best.x1 - best.x0 : 0)) best = { x0: r.x, x1: b.rings[j].x, w: r.w, h: r.h, z: r.z };
    i = j;
  }
  return best;
}

export function barrel(b: Body, d: Detail, holes: readonly Hole[], inside: Inside, material: string, group: string, density: number): Built | null {
  const s = straight(b);
  if (!s || s.x1 - s.x0 < 6 * d.frame || Math.min(s.w, s.h) < 900) return null;
  const o = new Oval(s.w / 2, s.h / 2);
  const t = Math.min(b.skin, o.a / 4);
  const gaps = holes.flatMap((h) => pierce(o, s.z, h)).filter((g) => g.x > s.x0 - g.r && g.x < s.x1 + g.r);
  const inner = new Oval(o.a - t, o.b - t);
  const area = Math.PI * (o.a * o.b - inner.a * inner.b);
  // potah nese, co z hmotnosti zbude po kostře; kostra na jeho tloušťce skoro nezávisí, stačí pár kroků
  let sheet = t * 0.5;
  let out = lay(o, s, b.skin, sheet, d, gaps, shiftInside(inside, [0, 0, s.z]), material, group);
  for (let i = 0; i < 4; i++) {
    const want = (area * (out.x[1] - out.x[0]) * density) / 1e6;
    const perMm = (o.girth * (out.x[1] - out.x[0]) * density) / 1e6;
    sheet = Math.max(0.16 * t, Math.min(t, sheet + (want - out.root.kg) / perMm));
    out = lay(o, s, b.skin, sheet, d, gaps, shiftInside(inside, [0, 0, s.z]), material, group);
  }
  const shell = (area * (out.x[1] - out.x[0]) * density) / 1e6;
  const notes = Math.abs(out.root.kg / shell - 1) > 0.05 ? [tr("konstrukce rovné části trupu váží {0} kg, zjednodušená stěna {1} kg: potah už tenčí než {2} mm být nemá, zvětši rozteče nebo stěnu", Math.round(out.root.kg), Math.round(shell), (Math.round(sheet * 100) / 100).toString())] : [];
  return { ...out, sheet, shell, notes: [...notes, ...out.notes] };
}

/** kde osa otvoru protne povrch válce */
function pierce(o: Oval, zc: number, h: Hole): Gap[] {
  const F = (p: V3) => (p[1] / o.a) ** 2 + ((p[2] - zc) / o.b) ** 2 - 1;
  const at = (q: number): V3 => h.a.map((v, i) => v + (h.b[i] - v) * q) as V3;
  const [fa, fb] = [F(h.a), F(h.b)];
  if (fa * fb > 0) return [];
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (F(at(m)) * fa > 0) lo = m; else hi = m; }
  const p = at(lo);
  return [{ x: p[0], f: Math.atan2((p[2] - zc) / o.b, p[1] / o.a), r: h.r, hole: h }];
}

const TAU = 2 * Math.PI;
const near = (a: number, b: number): number => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);

type Flags = { win: boolean; /** přepážka přerušená dveřmi */ cut: boolean; /** pole s dveřmi: kde nejsou podélníky */ door: boolean };

function lay(o: Oval, s: { x0: number; x1: number; h: number; z: number }, skin: number, sheet: number, d: Detail, gaps: Gap[], inside: Inside, material: string, group: string): Omit<Built, "sheet" | "shell"> {
  const q = dims(2 * o.a, skin, sheet);
  const shop = new Shop(material, group);
  const notes: string[] = [];
  const nAll = Math.round((s.x1 - s.x0) / d.frame);
  // vedení prochází potahem mezi přepážkami: kostra se posune, aby žádný otvor nepadl na přepážku ani na spoj panelů
  const clear = (shift: number, n: number, p: number): boolean => gaps.every((g) => {
    const v = (((g.x - s.x0 - shift) % p) + p) % p;
    const m = g.r + 12;
    return v > 35 * q.u + m && v < p - q.back - 30 * q.u - m;
  });
  let [n, shift] = [nAll, 0];
  let p = (s.x1 - s.x0) / n;
  if (!clear(0, n, p)) {
    n = nAll - 1;
    p = d.frame;
    const room = s.x1 - s.x0 - n * p;
    const ok = Array.from({ length: 60 }, (_, i) => (room * i) / 59).find((v) => clear(v, n, p));
    if (ok === undefined) notes.push(tr("vedení trupem vychází na přepážku; změň rozteč přepážek"));
    else shift = ok;
  }
  const X0 = s.x0 + shift;
  const N = Math.max(12, 4 * Math.round(o.girth / d.str / 4));
  const pa = o.girth / N;
  const str = Array.from({ length: N }, (_, i) => o.angle((i + 0.5) / N));
  const slot = Array.from({ length: N }, (_, i) => o.angle(i / N)); // střed mezery před podélníkem i
  const c = Math.max(0.35, Math.min(1, s.h / 4000));
  const roomy = s.h >= 1900;
  const floor = -(s.h > 4500 ? 0.15 : 0.2) * s.h;
  const W = { z: floor + 1000 * c, w: 0, h: Math.min(360 * c, 0.2 * s.h) };
  W.w = Math.min(250 * c, p - q.back - 110 * q.u);
  const windows = s.h >= 1400 && W.w > 60;
  const doorN = roomy && n >= 12 ? (n * p >= 15_000 ? 2 : 1) : 0;
  const D = { z0: floor + 10, h: Math.min(1900 * c, 0.72 * o.b - floor), x0: p - q.back + 42 * q.u, x1: 3 * p - q.back - 65 * q.u };
  const fW = o.rise(W.z);
  const [f0, f1] = roomy ? [o.rise(D.z0), o.rise(D.z0 + D.h)] : [o.rise(W.z - 0.15 * s.h), o.rise(W.z + 0.15 * s.h)];
  // spoje přepážek: nad dveřmi, pod prahem, nahoře a dole
  const lowF = o.shift(f0, -45 * q.u);
  const topF = o.shift(f1, 60 * q.u);
  const cutsF = [-Math.PI / 2, lowF, topF, Math.PI / 2, Math.PI - topF, Math.PI - lowF, 1.5 * Math.PI];
  // spoje panelů jsou vždy uprostřed mezi podélníky
  const snap = (f: number, way: -1 | 1) => { const i = way * Math.ceil(way * ((f / TAU) * N) - 1e-9); return ((i % N) + N) % N; };
  const slotOf = (f: number, way: -1 | 1) => { if (o.round) return snap(f, way); let i = slot.findIndex((v) => v > (f + TAU) % TAU); if (i < 0) i = N; return (way > 0 ? i : i - 1 + N) % N; };
  const a0 = slotOf(o.shift(f0, -60 * q.u), -1);
  const a1 = slotOf(o.shift(f1, 60 * q.u), 1);
  const seams = [...new Set([a0, a1, N / 4, (N / 2 - a1 + N) % N, (N / 2 - a0 + N) % N, (3 * N) / 4])].sort((x, y) => x - y);
  const isSeam = (i: number) => seams.includes(i);

  /** malý díl kreslený v místní soustavě povrchu (Y ven, Z po obvodu) */
  const local = (f: number, x: number): Put => { const [y, z] = o.at(f); const v = o.normal(f); return { pos: [x, y, z], rot: [deg(Math.atan2(v[1], v[0])), 0, 0] }; };
  /** pás průřezu: na kruhu jeden tvar otočený, na elipse vlastní pro každý úhel */
  const sector = (name: string, color: string, spec: object, f: V2, draw: (pen: Pen, g: V2) => void): { m: Made; at: Put } => {
    const mid = o.round ? (f[0] + f[1]) / 2 : 0;
    const g: V2 = [f[0] - mid, f[1] - mid];
    return { m: shop.part(name, { ...spec, g }, color, () => { const pen = new Pen(); draw(pen, g); return pen; }), at: { rot: [deg(mid), 0, 0] } };
  };
  const box = (name: string, color: string, boxes: [string, V3, V3][], o2?: { kg?: number; material?: string; bores?: Hole[] }) => shop.part(name, [...boxes.map((b) => b.slice(1)), ...(o2?.bores ?? [])], color, () => { const pen = new Pen(); for (const b of boxes) pen.box(...b); pen.f.push(...drill(o2?.bores ?? [])); return pen; }, o2);
  const rho = (w: number, f: number) => (w * w) / (8 * o.radius(f)) + G;

  // ── podélník a jeho díly
  const lift = (f: number) => (o.round ? rho(2 * q.foot, f) : Math.max(...str.map((v) => rho(2 * q.foot, v))));
  const oS = lift(0);
  const stringer = (len: number): Made => shop.part(tr("Podélník"), { len }, "#9fb0a2", () => {
    const [r, t] = [-q.ts - oS, q.tS];
    const h = -q.ts - q.hs;
    return new Pen().profile(tr("Profil Z"), [[r, 0], [r, q.foot], [r - t, q.foot], [r - t, t], [h, t], [h, -q.lip], [h + t, -q.lip], [h + t, 0]], [0, len]);
  });
  // pod povrchem se spojky k sobě přibližují, na tenkém trupu znatelně
  const squeeze = Math.max(...str.map((v) => (q.top + 0.4 * q.fd) / o.radius(v)));
  const tieW = pa * (1 - squeeze) - 50 * q.u;
  const oT = o.round ? rho(tieW, 0) : Math.max(...str.map((v) => rho(tieW, v)));
  const deepT = -q.top - 0.4 * q.fd;
  const tie = () => box(tr("Smyková spojka přepážky"), "#c9b28a", [
    [tr("Stojina"), [-G - q.tc, -q.ts - oT, -tieW / 2], [-G, deepT, tieW / 2]],
    [tr("Patka"), [-G - 20 * q.u, -q.ts - oT - q.tc, -tieW / 2], [-G, -q.ts - oT, tieW / 2]],
  ]);
  const clip = () => box(tr("Spojka podélníku"), "#b89a63", [
    [tr("Rameno na přepážce"), [-G - q.tc, -q.ts - oS - q.tS - 1, q.tS + G], [-G, -q.top - 0.35 * q.fd, q.tS + G + 24 * q.u]],
    [tr("Rameno na podélníku"), [-25 * q.u, -q.ts - oS - q.tS - 1, q.tS + G], [-G, -q.ts - q.hs, q.tS + G + q.tc]],
  ]);
  const cleat = () => box(tr("Výztuha podélníku"), "#8d7a52", [
    [tr("Rameno na přepážce"), [-G - q.tc, -q.ts - q.hs - G, -q.lip], [-G, -q.top - 0.35 * q.fd, -1]],
    [tr("Rameno pod podélníkem"), [-22 * q.u, -q.ts - q.hs - G - q.tc, -q.lip], [-G, -q.ts - q.hs - G, -1]],
  ]);
  const coupler = () => box(tr("Spojka konců podélníku"), "#b89a63", [[tr("Příložka"), [-40 * q.u, -q.ts - q.hs + q.tS + 1, -G - q.tc], [60 * q.u, -q.ts - oS - 2, -G]]]);
  const strapW = pa - q.foot - 12 * q.u;
  const oP = o.round ? rho(strapW, 0) : Math.max(...str.map((v) => rho(strapW, v)));
  const strap = () => box(tr("Příložka příčného spoje"), "#b9c0c8", [[tr("Pásek"), [-25 * q.u, -q.ts - oP, -strapW / 2], [25 * q.u, -q.ts - oP - 1.5 * q.k, strapW / 2]]]);

  // ── přepážka
  const ring = (f: V2) => sector(tr("Oblouk přepážky"), "#8f9cab", {}, f, (pen, g) => {
    const [a, b] = [q.top, q.top + q.fd];
    const cut: V2 = [o.shift(g[0], 0.5), o.shift(g[1], -0.5)];
    pen.band(tr("Stojina"), o, [a, b], cut, [0, q.tF]);
    pen.band(tr("Vnější pásnice"), o, [a, a + q.tF], cut, [0, q.fb]);
    pen.band(tr("Vnitřní pásnice"), o, [b - q.tF, b], cut, [0, q.fb]);
    pen.vol -= 2 * pen.vol * ((q.tF * q.tF) / (q.fd * q.tF + 2 * q.fb * q.tF));
  });
  const splice = (f: number) => sector(tr("Příložka přepážky"), "#b9c0c8", {}, [o.shift(f, -40 * q.u), o.shift(f, 40 * q.u)], (pen, g) => void pen.band(tr("Deska"), o, [q.top + q.tF + 1, q.top + q.fd - q.tF - 1], g, [q.tF + G, 2 * q.tF + G]));

  // ── podlaha
  const Ri = q.top + q.fd;
  const B = { t: 10 * c, h: 120 * c };
  const zb = floor - B.t - G;
  const yb = o.half(zb - B.h, Ri) - 3;
  const beam = (bores: Hole[]) => box(tr("Podlahový nosník"), "#a9b4c0", [
    [tr("Stojina"), [0, -yb, zb - B.h], [2.5 * q.k, yb, zb]],
    [tr("Horní pásnice"), [2.5 * q.k, -yb, zb - 2.5 * q.k], [30 * q.u, yb, zb]],
    [tr("Dolní pásnice"), [2.5 * q.k, -yb, zb - B.h], [30 * q.u, yb, zb - B.h + 2.5 * q.k]],
  ], { bores });
  const yS = 0.55 * yb;
  const rim = (y: number) => -(o.b - Ri) * Math.sqrt(Math.max(0, 1 - (y / (o.a - Ri)) ** 2));
  const zs = [rim(yS + 20 * q.u) + 3, zb - B.h - 2];
  const strut = (bores: Hole[]) => box(tr("Vzpěra podlahy"), "#a9b4c0", [
    [tr("Stojina"), [0, -20 * q.u, zs[0]], [3 * q.k, 20 * q.u, zs[1]]],
    [tr("Pásnice 1"), [3 * q.k, -20 * q.u, zs[0]], [20 * q.u, -20 * q.u + 3 * q.k, zs[1]]],
    [tr("Pásnice 2"), [3 * q.k, 20 * q.u - 3 * q.k, zs[0]], [20 * q.u, 20 * q.u, zs[1]]],
  ], { bores });
  const plate = (name: string, y: V2, z: V2) => box(name, "#b89a63", [[tr("Deska"), [-G - 4 * q.k, y[0], z[0]], [-G, y[1], z[1]]]]);
  const zEnd: V2 = [zb - B.h + 5 * c, zb - B.h + 75 * c];
  const yEnd: V2 = [yb - 60 * q.u, Math.min(o.half(zEnd[1], Ri) + 12 * q.u, o.half(zEnd[0], Ri - 0.38 * q.fd))];
  const rails = [-0.78, -0.48, -0.17, 0.17, 0.48, 0.78].map((v) => v * yb);
  const rw = 32 * q.u;
  const rail = (len: number, bores: Hole[]) => box(tr("Kolejnice sedadel"), "#6c6d6f", [[tr("Profil"), [0, -rw / 2, zb + G], [len, rw / 2, zb + G + B.t]]], { bores });
  const edges = [-yb, ...rails, yb];
  const board = (i: number, len: number, e: number, q3: Inside) => {
    const y0 = edges[i] + (i ? rw / 2 : 0) + 1;
    const y1 = edges[i + 1] - (i < rails.length ? rw / 2 : 0) - 1;
    const kg = ((y1 - y0) * len * 6.5) / 1e6;
    const y = (y0 + y1) / 2;
    const bores = hit(q3, [e * len + 1, -(y1 - y0) / 2, zb + G], [(e + 1) * len - 1, (y1 - y0) / 2, zb + G + B.t], [0, y, 0]);
    return bores && { m: box(tr("Podlahová deska"), "#cfd4d9", [[tr("Deska"), [1, -(y1 - y0) / 2, zb + G], [len - 1, (y1 - y0) / 2, zb + G + B.t]]], { kg, bores: bores.map((h) => ({ ...h, a: move(h.a, e * len), b: move(h.b, e * len) })) }), y };
  };

  /** otvory pro vedení v dílu vloženém na místo `pos`, v jeho vlastních souřadnicích; null = stojí tam skříň */
  const hit = (q3: Inside, lo: V3, hi: V3, pos: V3): Hole[] | null => probe(shiftInside(q3, pos), lo, hi);

  // ── okno a dveře: kreslené kolem úhlu 0 (kruh), nebo na svém místě (elipsa)
  type Patch = { d: V2; w: number; h: number; r: number; in?: { w: number; h: number; r: number } };
  const patch = (name: string, color: string, f: number, x: number, v: Patch, extra?: { material?: string }): { m: Made; at: Put } => {
    const base = o.round ? 0 : f;
    return {
      m: shop.part(name, { v, base }, color, () => {
        const pen = new Pen();
        const m = v.h / 2 + 40;
        pen.band(tr("Pás"), o, v.d, [o.shift(base, -m), o.shift(base, m)], [-v.w / 2 - 10, v.w / 2 + 10]);
        pen.windows(tr("Obrys"), o, base, [{ x: 0, ...v }], "intersect", v.d[1] - v.d[0]);
        if (v.in) pen.windows(tr("Otvor"), o, base, [{ x: 0, ...v.in }], "cut", v.d[1] - v.d[0]);
        return pen;
      }, extra),
      at: { pos: [x, 0, 0], rot: [deg(f - base), 0, 0] },
    };
  };
  const PANE = { material: "pmma" };
  const windowAt = (rack: Rack, f: number, x: number) => {
    const r = 0.45 * W.w;
    const g = (v: number) => ({ w: W.w + 2 * v, h: W.h + 2 * v, r: Math.max(5, r + v) });
    const e = 30 * q.u;
    const T = 22 * q.u;
    const t0 = q.ts + G;
    const g1 = Math.min(c, (t0 + T - 3) / 17); // obě skla se vejdou do hloubky rámu
    for (const v of [
      patch(tr("Rám okna"), "#8f9cab", f, x, { d: [t0, t0 + T], ...g(e), in: g(0) }),
      patch(tr("Těsnění okna"), "#272425", f, x, { d: [1, t0 + T - 1], ...g(-0.5), in: g(-6 * c) }, { material: "pryz" }),
      patch(tr("Vnější sklo okna"), "#9fc3dc", f, x, { d: [1.5, 1.5 + 9 * g1], ...g(-6 * c - 0.3) }, PANE),
      patch(tr("Vnitřní sklo okna"), "#9fc3dc", f, x, { d: [t0 + T - 7 * g1, t0 + T - 2 * g1], ...g(-6 * c - 0.3) }, PANE),
      patch(tr("Přítlačný rámeček okna"), "#b9c0c8", f, x, { d: [t0 + T + G, t0 + T + G + 3 * q.k], ...g(0.6 * e), in: g(-15 * c) }),
    ]) rack.put(v.m, v.at);
  };
  const midF = (f0 + f1) / 2;
  const doorH = (o.round ? o.a * (f1 - f0) : Array.from({ length: 50 }, (_, i) => o.speed(f0 + ((i + 0.5) * (f1 - f0)) / 50)).reduce((v, w) => v + (w * (f1 - f0)) / 50, 0));
  // výřez je rovný hranol kolmo k povrchu uprostřed dveří, šířka po obvodu je jeho průmět
  const doorP = o.round ? 2 * o.a * Math.sin((f1 - f0) / 2) : doorH;
  const DW = D.x1 - D.x0;
  const doorUnit = (right: boolean): Unit => {
    const k = new Rack(tr("Dveře"), group);
    const f = right ? midF : Math.PI - midF;
    const open = { w: DW, h: doorP, r: 120 * c };
    const g = (v: number) => ({ w: open.w + 2 * v, h: open.h + 2 * v, r: Math.max(8, open.r + v) });
    const t0 = q.ts + G;
    const T = 32 * q.u;
    const add = (v: { m: Made; at: Put }) => k.put(v.m, v.at);
    const winF = right ? fW : Math.PI - fW;
    const mid = o.round ? 0 : f;
    add({ m: shop.part(tr("Potah dveří"), { right, mid }, "#dfe3e8", () => {
      const pen = new Pen();
      const m = doorP / 2 + 60;
      pen.band(tr("Plech"), o, [0, q.ts], [o.shift(mid, -m), o.shift(mid, m)], [-DW / 2, DW / 2]);
      pen.windows(tr("Obrys"), o, mid, [{ x: 0, ...g(-4) }], "intersect", q.ts);
      return pen.windows(tr("Otvor okna"), o, mid + winF - f, [{ x: 0, w: W.w, h: W.h, r: 0.45 * W.w }], "cut", q.ts);
    }), at: { rot: [deg(f - mid), 0, 0] } });
    add(patch(tr("Rám dveří"), "#8f9cab", f, 0, { d: [t0, t0 + T], ...g(-10 * q.u), in: g(-60 * q.u) }));
    const bar = 22 * q.u;
    const up = (v: number) => o.shift(f, (right ? 1 : -1) * v);
    const inner = doorH / 2 - 62 * q.u;
    const wOff = (right ? 1 : -1) * (o.round ? o.a * (winF - f) : 0) ;
    const lo = wOff - W.h / 2 - 37 * q.u - bar;
    const hi = wOff + W.h / 2 + 37 * q.u + bar;
    const rows = [...[0.25, 0.5, 0.75].map((v) => -inner + v * (lo + inner)), lo, hi, (hi + inner) / 2].filter((v) => Math.abs(v) < inner - bar);
    for (const v of rows) {
      const s2 = sector(tr("Příčka dveří"), "#a9b4c0", { x: DW }, [Math.min(up(v - bar), up(v + bar)), Math.max(up(v - bar), up(v + bar))], (pen, g2) => void pen.band(tr("Lišta"), o, [t0, t0 + T], g2, [-DW / 2 + 62 * q.u, DW / 2 - 62 * q.u]));
      add(s2);
    }
    windowAt(k, winF, 0);
    const flat = (v: number, x: number): Put => local(up(v), x);
    if (d.level > 1) {
      const e = [-0.36, -0.12, 0.12, 0.36].map((v) => v * doorH);
      const stop = box(tr("Doraz dveří"), "#7d8a99", [[tr("Kostka"), [-11 * q.u, -t0 - T - 14 * q.u, -15 * q.u], [11 * q.u, -t0 - T - 1, 15 * q.u]]], { material: "ocel" });
      for (const v of e) for (const x of [-1, 1]) k.put(stop, flat(v, x * (DW / 2 - 35 * q.u)));
      const arm = box(tr("Závěs dveří"), "#7d8a99", [[tr("Rameno"), [-60 * q.u, -t0 - T - 36 * q.u, -18 * q.u], [60 * q.u, -t0 - T - 16 * q.u, 18 * q.u]]], { material: "ocel" });
      for (const v of [-0.24, 0.24]) k.put(arm, flat(v * doorH, -DW / 2 + 70 * q.u));
      k.put(box(tr("Páka zámku dveří"), "#e03930", [[tr("Páka"), [-90 * q.u, -t0 - T - 30 * q.u, -12 * q.u], [90 * q.u, -t0 - T - 12 * q.u, 12 * q.u]]], { material: "ocel" }), flat(rows[2] ?? 0, 0));
    }
    return k.unit();
  };
  const doorZone = (f: number, by: number) => [midF, Math.PI - midF].some((m) => near(f, m) * o.speed(m) < doorP / 2 + by);
  const winZone = (f: number, by: number) => windows && [fW, Math.PI - fW].some((m) => near(f, m) * o.speed(m) < W.h / 2 + by);
  const xw = (p - q.back) / 2;

  // ── pole mezi přepážkami; přepážka je na jeho konci
  const bays = new Map<string, Unit>();
  const bay = (v: Flags, q3: Inside): Unit => {
    const xf0 = p - q.back;
    const bores = roomy ? { beam: hit(q3, [0, -yb, zb - B.h], [30 * q.u, yb, zb], [xf0, 0, 0]), strut: [-1, 1].map((m) => hit(q3, [0, -20 * q.u, zs[0]], [20 * q.u, 20 * q.u, zs[1]], [xf0, m * yS, 0])) } : null;
    const id = JSON.stringify([v, bores]);
    const old = bays.get(id);
    if (old) return old;
    const k = new Rack(v.cut ? tr("Pole s přerušenou přepážkou") : v.win ? tr("Pole trupu s okny") : tr("Pole trupu"), group);
    const xf = p - q.back;
    for (let i = 0; i < 6; i++) {
      const side = i === 1 || i === 4;
      if (v.cut && side) continue;
      const a = ring([cutsF[i], cutsF[i + 1]]);
      k.put(a.m, { ...a.at, pos: [xf, 0, 0] });
      const open = v.cut && (i === 0 || i === 3 || i === 2 || i === 5);
      if (d.level > 1 && (!open || i === 2 || i === 5)) {
        const c0 = splice(cutsF[i + 1]);
        k.put(c0.m, { ...c0.at, pos: [xf, 0, 0] });
      }
    }
    const off = (f: number, by: number) => (v.door || v.cut) && doorZone(f, by);
    for (let i = 0; i < N; i++) {
      const f = str[i];
      const seam = (i + 1) % N;
      if (d.level > 1) {
        // spojka leží mezi podélníkem i a i+1
        const ft = o.shift(f, 4 * q.u + pa / 2);
        if (!isSeam(seam) && !(v.cut && doorZone(ft, tieW / 2 + 50 * q.u))) k.put(tie(), local(ft, xf));
        if (!winZone(f, 52 * q.u) && !off(f, 62 * q.u)) {
          k.put(clip(), local(f, xf));
          if (d.level > 2) k.put(cleat(), local(f, xf));
        }
      }
    }
    if (v.win) for (const f of [fW, Math.PI - fW]) windowAt(k, f, xw);
    if (roomy) {
      if (bores?.beam) k.put(beam(bores.beam), { pos: [xf, 0, 0] });
      [-1, 1].forEach((m, i) => { const h = bores?.strut[i]; if (h) k.put(strut(h), { pos: [xf, m * yS, 0] }); });
      if (d.level > 1) for (const m of [-1, 1]) {
        const y2 = (a: V2): V2 => (m > 0 ? a : [-a[1], -a[0]]);
        k.put(plate(tr("Závěs podlahového nosníku"), y2(yEnd), zEnd), { pos: [xf, 0, 0] });
        const ys: V2 = [yS - 15 * q.u, yS + 15 * q.u];
        k.put(plate(tr("Úchyt vzpěry nahoře"), y2(ys), [zs[1] - 50 * c, zs[1] + 2 + 40 * c]), { pos: [xf, 0, 0] });
        k.put(plate(tr("Úchyt vzpěry dole"), y2(ys), [rim(yS) - 22 * q.u, zs[0] + 50 * c]), { pos: [xf, 0, 0] });
      }
    }
    const u = k.unit();
    bays.set(id, u);
    return u;
  };

  // ── oddíl z několika polí
  const parts = Math.max(1, Math.round(n / 10));
  const sizes = Array.from({ length: parts }, (_, i) => Math.floor(((i + 1) * n) / parts) - Math.floor((i * n) / parts));
  const units = new Map<string, Unit>();
  const section = (m: number, door: "none" | "front" | "rear", first: boolean, mine: Gap[], q3: Inside): Unit => {
    // do zápisu jen to, co zasahuje do pásma podlahy a vzpěr: bez soustav zůstanou oddíly stejné
    const near3 = roomy ? { boxes: q3.boxes.filter((v) => probe({ boxes: [v], rods: [] }, [0, -yb, zs[0]], [m * p, yb, floor + 1]) === null), rods: q3.rods.filter((v) => probe({ boxes: [], rods: [v] }, [0, -yb, zs[0]], [m * p, yb, floor + 1])!.length) } : { boxes: [], rods: [] };
    const id = JSON.stringify([near3, m, door, first, mine.length ? mine.map((g) => [g.x, g.f]) : 0]);
    const old = units.get(id);
    if (old) return old;
    const k = new Rack(door === "none" ? tr("Oddíl trupu") : tr("Oddíl trupu s dveřmi"), group);
    const L = m * p;
    const j = door === "front" ? 0 : m - 4; // dveře přes pole j+1 a j+2
    const mid = j * p + (D.x0 + D.x1) / 2;
    const hasDoor = door !== "none";
    const wins: number[] = [];
    for (let i = 0; i < m; i++) {
      const inDoor = hasDoor && (i === j + 1 || i === j + 2);
      const win = windows && !inDoor;
      if (win) wins.push(i * p + xw);
      k.put(bay({ win, cut: hasDoor && i === j + 1, door: false }, shiftInside(near3, [i * p, 0, 0])), { pos: [i * p, 0, 0] });
    }
    // panely potahu
    seams.forEach((a, i) => {
      const b = seams[(i + 1) % seams.length];
      const f: V2 = [slot[a], slot[b] + (b <= a ? TAU : 0)];
      const g = (f[0] + f[1]) / 2;
      const inside = (h: number) => near(h, g) < (f[1] - f[0]) / 2;
      const w = inside(fW) ? fW : inside(Math.PI - fW) ? Math.PI - fW : null;
      const dr = hasDoor && (inside(midF) ? midF : inside(Math.PI - midF) ? Math.PI - midF : null);
      const pipes = mine.filter((h) => inside(h.f));
      const open = { m, w: w !== null && wins.length ? wins : 0, d: dr !== null && dr !== false ? mid : 0, side: w !== null && w > Math.PI / 2, pipes: pipes.map((h) => [h.x, h.f]) };
      const v = sector(tr("Panel potahu"), "#dfe3e8", open, f, (pen, e) => {
        const turn = e[0] - f[0];
        pen.band(tr("Plech"), o, [0, q.ts], [o.shift(e[0], 0.5), o.shift(e[1], -0.5)], [0.5, L - 0.5]);
        if (w !== null && wins.length) pen.windows(tr("Otvory oken"), o, w + turn, wins.map((x) => ({ x, w: W.w, h: W.h, r: 0.45 * W.w })), "cut", q.ts);
        if (dr !== null && dr !== false) pen.windows(tr("Otvor dveří"), o, dr + turn, [{ x: mid, w: DW, h: doorP, r: 120 * c }], "cut", q.ts);
        for (const h of pipes) pen.f.push(bore(h, turn, s.z, pen.f.length));
      });
      k.put(v.m, v.at);
      // příložka podélného spoje
      if (d.level > 1) {
        const z = sector(tr("Příložka podélného spoje"), "#b9c0c8", { L }, [o.shift(f[0], -28 * q.u), o.shift(f[0], 28 * q.u)], (pen, e) => void pen.band(tr("Pásek"), o, [q.ts + G, q.ts + G + 1.5 * q.k], e, [0.5, L - 0.5]));
        k.put(z.m, z.at);
      }
    });
    for (let i = 0; i < N; i++) {
      const f = str[i];
      const stop: V2[] = [];
      if (winZone(f, 54 * q.u)) for (const x of wins) stop.push([x - p / 2, x + p / 2]);
      if (hasDoor && doorZone(f, 62 * q.u)) stop.push([mid - DW / 2 - 40 * q.u, mid + DW / 2 + 40 * q.u]);
      for (const h of mine) if (near(f, h.f) * o.speed(f) < h.r + 30 * q.u) stop.push([h.x - h.r - 20 * q.u, h.x + h.r + 20 * q.u]);
      let x = 0.5;
      for (const [a, b] of [...stop.sort((u, v) => u[0] - v[0]), [L - 0.5, L] as V2]) {
        if (a - x > 120 * q.u) k.put(stringer(a - x), local(f, x));
        x = Math.max(x, b);
      }
      const seamed = hasDoor && doorZone(f, 62 * q.u) && mid - DW / 2 < 120;
      if (d.level > 1 && !first) {
        if (!winZone(f, 54 * q.u) && !seamed) k.put(coupler(), local(f, 0));
        if (!isSeam((i + 1) % N)) k.put(strap(), local(o.shift(f, 6 * q.u + pa / 2), 0));
      }
    }
    if (roomy) {
      for (const y of rails) { const h = hit(near3, [0, -rw / 2, zb + G], [L - 1, rw / 2, zb + G + B.t], [0.5, y, 0]); if (h) k.put(rail(L - 1, h), { pos: [0.5, y, 0] }); }
      const c0 = Math.ceil(m / 4);
      for (let i = 0; i < edges.length - 1; i++) for (let e = 0; e < c0; e++) {
        const v = board(i, L / c0, e, near3);
        if (v) k.put(v.m, { pos: [(e * L) / c0, v.y, 0] });
      }
    }
    if (hasDoor) {
      const frame = patch(tr("Rám otvoru dveří"), "#8f9cab", midF, mid, { d: [q.ts + G, q.ts + q.hs - 5 * q.u], w: DW + 70 * q.u, h: doorP + 70 * q.u, r: 120 * c + 35 * q.u, in: { w: DW, h: doorP, r: 120 * c } });
      k.put(frame.m, frame.at);
      const left = patch(tr("Rám otvoru dveří"), "#8f9cab", Math.PI - midF, mid, { d: [q.ts + G, q.ts + q.hs - 5 * q.u], w: DW + 70 * q.u, h: doorP + 70 * q.u, r: 120 * c + 35 * q.u, in: { w: DW, h: doorP, r: 120 * c } });
      k.put(left.m, left.at);
      for (const r of [true, false]) k.put(doorUnit(r), { pos: [mid, 0, 0] });
    }
    const u = k.unit();
    units.set(id, u);
    return u;
  };
  const root = new Rack(tr("Trup – rovná část"), group);
  let at = 0;
  sizes.forEach((m, i) => {
    const x = X0 + at * p;
    const mine = gaps.filter((g) => g.x > x && g.x <= x + m * p).map((g) => ({ ...g, x: g.x - x, hole: { ...g.hole, a: move(g.hole.a, x), b: move(g.hole.b, x) } }));
    const door = doorN && !i ? "front" : doorN > 1 && i === parts - 1 ? "rear" : "none";
    root.put(section(m, door, !i, mine, shiftInside(inside, [x, 0, 0])), { pos: [x, 0, s.z] });
    at += m;
  });
  return { root: root.unit(), x: [X0, X0 + n * p], shapes: shop.shapes, notes };
}

const move = (p: V3, x: number): V3 => [p[0] - x, p[1], p[2]];
/** průchod vedení panelem; panel je kreslený otočený o `turn` */
function bore(g: Gap, turn: number, zc: number, n: number): Pen["f"][0] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (p: V3): V3 => [p[0], p[1] * c - (p[2] - zc) * s, p[1] * s + (p[2] - zc) * c];
  const [a, b] = [at(g.hole.a), at(g.hole.b)];
  const v = b.map((w, i) => w - a[i]) as V3;
  return { id: `p${n + 1}`, name: tr("Průchod vedení"), type: "cylinder", radius: g.r, height: Math.hypot(...v), position: a, axis: "X", dirDef: { kind: "vector", v }, mode: "cut" } as Pen["f"][0];
}
