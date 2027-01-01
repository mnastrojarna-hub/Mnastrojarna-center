/**
 * LT28-15 – příď a záď trupu po skutečných dílech: panely potahu a podélníky tažené přes všechny obrysy, přepážky odstupňované
 * podle zúžení, tlaková přepážka s výztuhami a podlaha. Díly jsou kreslené na svém místě; opakují se jen spojky.
 */
import { tr } from "../i18n";
import { probe, shiftInside, type Inside } from "./frame-clear";
import { ringAt, type Body, type V2, type V3 } from "./craft";
import { deg, GLUE as G, Oval, Pen, Rack, type Put, type Shop, type Unit } from "./frame";
import { dims, type Detail } from "./frame-body";
import { drill, type Hole } from "./outfit";

const TAU = 2 * Math.PI;
/** potah zúžené části se mezi obrysy prohne proti přímým podélníkům o desetiny mm */
const LOOSE = 0.8;
type Place = { o: Oval; z: number };
export type ConeIn = { b: Body; x0: number; x1: number; way: "nose" | "tail"; w: number; h: number; d: Detail; holes: readonly Hole[]; inside: Inside; notes: string[]; shop: Shop; group: string; sheet: number; pressure: boolean };

/** hmotnost stěny tloušťky `t` mezi dvěma řezy [mm³] */
export function shellVol(b: Body, x0: number, x1: number, t: number): number {
  const xs = [x0, ...b.rings.map((r) => r.x).filter((x) => x > x0 && x < x1), x1];
  const area = (x: number): number => { const r = ringAt(b, x); return (Math.PI * t * (r.w + r.h)) / 2 - Math.PI * t * t; };
  return xs.slice(1).reduce((v, x, i) => v + ((area(x) + area(xs[i])) / 2) * (x - xs[i]), 0);
}

export function cone(c: ConeIn): Unit {
  const { b, d, shop } = c;
  const q = dims(c.w, b.skin, c.sheet);
  const at = (x: number): Place => { const r = ringAt(b, x); return { o: new Oval(r.w / 2, r.h / 2), z: r.z }; };
  const L = c.x1 - c.x0;
  const n = Math.max(3, Math.round(L / d.frame));
  const p = L / n;
  // kde vedení prochází potahem: přepážka a spoj panelů se od něj odsunou
  const gaps = c.holes.flatMap((h) => pierce(b, h)).filter((g) => g.x > c.x0 - g.r && g.x < c.x1 + g.r);
  const free = (x: number, by: number): number => {
    const ok = (v: number) => gaps.every((g) => Math.abs(g.x - v) > g.r + by);
    for (let s = 0; s < p / 2; s += 10) for (const v of [x - s, x + s]) if (ok(v)) return v;
    return x;
  };
  const frames = Array.from({ length: n }, (_, i) => free(c.x0 + (i + 1) * p - q.back, 50 * q.u));
  const per = Math.max(4, Math.round(3800 / p));
  const cuts = [c.x0];
  for (let i = per; i < n - 2; i += per) cuts.push(free(c.x0 + i * p, 40 * q.u));
  cuts.push(c.x1);
  const big = at(c.way === "nose" ? c.x1 : c.x0).o;
  const N = Math.max(12, 4 * Math.round(big.girth / d.str / 4));
  const panels = big.girth > 9000 ? 6 : 4;
  const k = new Rack(c.way === "nose" ? tr("Příď trupu") : tr("Záď trupu"), c.group);
  const strF = (o: Oval, i: number) => o.angle((i + 0.5) / N);

  /** těleso tažené přímkově přes všechny obrysy mezi `a` a `e`; `draw` dá uzavřený obrys v řezu */
  const pull = (pen: Pen, name: string, a: number, e: number, draw: (r: Place) => { e: object[]; area: number }): void => {
    const xs = [a, ...b.rings.map((r) => r.x).filter((x) => x > a + 1 && x < e - 1), e];
    const s = xs.map((x) => draw(at(x)));
    const ids = s.map((v, i) => pen.sketch({ kind: "base", name: "YZ", offset: xs[i] }, v.e));
    pen.loft(name, ids, xs.slice(1).reduce((v, x, i) => v + ((s[i].area + s[i + 1].area) / 2) * (x - xs[i]), 0));
  };
  /** pás průřezu mezi hloubkami a podíly obvodu; `trim` zkrátí konce o tolik mm */
  const strip = (r: Place, dep: V2, u: V2, trim: number): { e: object[]; area: number } => {
    const f: V2 = [r.o.shift(r.o.angle(u[0]), trim), r.o.shift(r.o.angle(u[1]), -trim)];
    const P = (g: number, v: number): V2 => { const [y, z] = r.o.at(g, v); return [y, z + r.z]; };
    const m = 14;
    const arc = (v: number, from: number, to: number) => ({ type: "spline", points: Array.from({ length: m + 1 }, (_, i) => P(from + ((to - from) * i) / m, v)), closed: false, smooth: true });
    const e = [arc(dep[0], f[0], f[1]), { type: "line", a: P(f[1], dep[0]), b: P(f[1], dep[1]) }, arc(dep[1], f[1], f[0]), { type: "line", a: P(f[0], dep[1]), b: P(f[0], dep[0]) }];
    let len = 0;
    for (let i = 0; i < 24; i++) { const g = f[0] + ((i + 0.5) * (f[1] - f[0])) / 24; len += (r.o.speed(g) * (1 - (dep[0] + dep[1]) / 2 / r.o.radius(g)) * (f[1] - f[0])) / 24; }
    return { e, area: len * (dep[1] - dep[0]) };
  };
  const sag = (o: Oval, w: number) => Math.max(...[0, 0.25, 0.5, 0.75].map((u) => (w * w) / (8 * o.radius(u * TAU)))) + G;
  /** o kolik se povrch na 30 mm délky přiblíží ke středu a posune po obvodu */
  const lean = (x: number): V2 => {
    const [r, e] = [at(Math.max(c.x0, x - 30)), at(x)];
    let [inw, side] = [0, 0];
    for (let i = 0; i < 16; i++) {
      const f = r.o.angle(i / 16);
      const m = e.o.normal(f);
      const [u, v] = [r.o.at(f), e.o.at(f)];
      const t: V2 = [v[0] - u[0], v[1] + e.z - u[1] - r.z];
      inw = Math.max(inw, Math.abs(t[0] * m[0] + t[1] * m[1]));
      side = Math.max(side, Math.abs(t[0] * m[1] - t[1] * m[0]));
    }
    return [Math.ceil(2 * inw) / 2, Math.ceil(2 * side) / 2];
  };
  const local = (r: Place, f: number, x: number): Put => { const [y, z] = r.o.at(f); const v = r.o.normal(f); return { pos: [x, y, z + r.z], rot: [deg(Math.atan2(v[1], v[0])), 0, 0] }; };
  /** každý druhý nebo čtvrtý podélník na zúženém konci končí */
  const stride = (x: number): number => { const v = at(x).o.girth / N / d.str; return v > 0.6 ? 1 : v > 0.3 ? 2 : 4; };

  const strides = cuts.slice(1).map((x, i) => Math.max(stride((x + cuts[i]) / 2), 1));
  cuts.slice(1).forEach((x1, s) => {
    const x0 = cuts[s];
    const [a, e] = [x0 + 0.5, x1 - 0.5];
    const mine = gaps.filter((g) => g.x > x0 - g.r && g.x < x1 + g.r);
    for (let i = 0; i < panels; i++) {
      const u: V2 = [Math.round((i * N) / panels) / N, Math.round(((i + 1) * N) / panels) / N];
      const through = mine.filter((g) => { const v = at(g.x).o; const w = (g.r + 5) / v.girth; return ((((g.f / TAU) % 1) + 1 - u[0] + w) % 1) < u[1] - u[0] + 2 * w; });
      k.put(shop.part(tr("Panel potahu"), { x0, x1, u }, "#dfe3e8", () => {
        const pen = new Pen();
        pull(pen, tr("Plech"), a, e, (r) => strip(r, [0, q.ts], u, 0.5));
        pen.f.push(...drill(through.map((g) => g.hole)).map((f, j) => ({ ...f, id: `p${j + 1}` })));
        return pen;
      }));
      if (d.level > 1) k.put(shop.part(tr("Příložka podélného spoje"), { x0, x1, u: u[0] }, "#b9c0c8", () => {
        const pen = new Pen();
        pull(pen, tr("Pásek"), a, e, (r) => { const w = (28 * q.u) / r.o.girth; return strip(r, [q.ts + G, q.ts + G + 1.5 * q.k], [u[0] - w, u[0] + w], 0); });
        return pen;
      }));
    }
    const foot = Math.max(...[x0, x1].map((x) => sag(at(x).o, 2 * q.foot))) + LOOSE;
    for (let i = 0; i < N; i += strides[s]) {
      const stop = mine.filter((g) => { const o = at(g.x).o; const f = strF(o, i); return Math.abs(((f - g.f + 3 * Math.PI) % TAU) - Math.PI) * o.speed(f) < g.r + 30 * q.u; }).sort((u, v) => u.x - v.x);
      let x = a;
      for (const [lo, hi] of [...stop.map((g): V2 => [g.x - g.r - 20 * q.u, g.x + g.r + 20 * q.u]), [e, e] as V2]) {
        const from = x;
        if (lo - from > 150 * q.u) k.put(shop.part(tr("Podélník"), { from, lo, i }, "#9fb0a2", () => {
          const pen = new Pen();
          const [r0, t, h] = [-q.ts - foot, q.tS, -q.ts - q.hs];
          const pts: V2[] = [[r0, 0], [r0, q.foot], [r0 - t, q.foot], [r0 - t, t], [h, t], [h, -q.lip], [h + t, -q.lip], [h + t, 0]];
          const area = Math.abs(pts.reduce((v, w, j) => { const z = pts[(j + 1) % pts.length]; return v + w[0] * z[1] - z[0] * w[1]; }, 0) / 2);
          pull(pen, tr("Profil Z"), from, lo, (r) => {
            const f = strF(r.o, i);
            const [[y, z], m] = [r.o.at(f), r.o.normal(f)];
            return { e: [{ type: "polyline", closed: true, points: pts.map(([v, w]): V2 => [y + v * m[0] - w * m[1], z + r.z + v * m[1] + w * m[0]]) }], area };
          });
          return pen;
        }));
        x = Math.max(x, hi);
      }
    }
  });

  const floor = -(c.h > 4500 ? 0.15 : 0.2) * c.h;
  const s0 = Math.max(0.35, Math.min(1, c.h / 4000));
  const roomy = c.h >= 1900;
  const mid = ringAt(b, c.way === "nose" ? c.x1 : c.x0).z;
  const zb = mid + floor - 10 * s0 - G;
  let boardFrom = 0;
  frames.forEach((x, i) => {
    // přepážka se vejde do menšího z obou okrajů
    const [r, e] = [at(x), at(Math.min(c.x1, x + q.fb))];
    const [top, bot] = [Math.min(r.z + r.o.b, e.z + e.o.b), Math.max(r.z - r.o.b, e.z - e.o.b)];
    const o: Place = { o: new Oval(Math.min(r.o.a, e.o.a), (top - bot) / 2), z: (top + bot) / 2 };
    const fd = Math.min(q.fd, 0.16 * Math.min(o.o.a, o.o.b));
    const last = c.way === "nose" ? 0 : n - 1;
    for (let j = 0; j < 4; j++) k.put(shop.part(tr("Oblouk přepážky"), { x, j }, "#8f9cab", () => {
      const pen = new Pen();
      const u: V2 = [j / 4 + 1 / 8, (j + 1) / 4 + 1 / 8];
      const ring = (name: string, dep: V2, w: number) => pen.slab(name, x, strip(o, dep, u, 0.5), w);
      ring(tr("Stojina"), [q.top, q.top + fd], q.tF);
      ring(tr("Vnější pásnice"), [q.top, q.top + q.tF], q.fb);
      ring(tr("Vnitřní pásnice"), [q.top + fd - q.tF, q.top + fd], q.fb);
      pen.vol *= 1 - (2 * q.tF * q.tF) / (fd * q.tF + 2 * q.fb * q.tF);
      return pen;
    }));
    const sec = Math.max(0, cuts.findIndex((v) => v > x) - 1);
    const step = strides[Math.min(sec, strides.length - 1)];
    if (d.level > 1) {
      for (let j = 0; j < 4; j++) k.put(shop.part(tr("Příložka přepážky"), { x, j }, "#b9c0c8", () => {
        const pen = new Pen();
        const w = (40 * q.u) / o.o.girth;
        pen.slab(tr("Deska"), x + q.tF + G, strip(o, [q.top + q.tF + 1, q.top + fd - q.tF - 1], [(j + 1) / 4 + 1 / 8 - w, (j + 1) / 4 + 1 / 8 + w], 0), q.tF);
        return pen;
      }));
      const [inw, side] = lean(x);
      const pa = (r.o.girth / N) * step;
      const deep = Math.min(0.4 * fd, 40 * q.u);
      const low = Math.min(...Array.from({ length: 16 }, (_, v) => r.o.radius((v * TAU) / 16)));
      const tieW = Math.floor((pa * (1 - (q.top + deep) / low) - 52 * q.u - 2 * side) / 10) * 10;
      const near = (f: number) => gaps.some((g) => Math.abs(g.x - x) < 60 * q.u + g.r && Math.abs(((f - g.f + 3 * Math.PI) % TAU) - Math.PI) * r.o.speed(f) < g.r + tieW / 2 + 10);
      const oT = Math.ceil(2 * (sag(r.o, Math.max(tieW, 1)) + inw)) / 2 + LOOSE;
      const oS = Math.ceil(2 * (sag(r.o, 2 * q.foot) + inw)) / 2 + LOOSE;
      const seam = (v: number) => Array.from({ length: panels + 1 }, (_, j) => Math.round((j * N) / panels)).some((w) => w > v && w <= v + step);
      for (let v = 0; v < N; v += step) {
        const f = strF(r.o, v);
        const ft = r.o.shift(r.o.angle((v + 0.5 + step / 2) / N), 4 * q.u);
        if (tieW > 30 * q.u && !seam(v) && !near(ft)) k.put(shop.part(tr("Smyková spojka přepážky"), { tieW, oT, deep }, "#c9b28a", () => new Pen()
          .box(tr("Stojina"), [-G - q.tc, -q.ts - oT, -tieW / 2], [-G, -q.top - deep, tieW / 2])
          .box(tr("Patka"), [-G - 20 * q.u, -q.ts - oT - q.tc, -tieW / 2], [-G, -q.ts - oT, tieW / 2])), local(r, ft, x));
        if (!near(f)) k.put(shop.part(tr("Spojka podélníku"), { oS, side, deep }, "#b89a63", () => new Pen()
          .box(tr("Rameno na přepážce"), [-G - q.tc, -q.ts - oS - q.tS - 1, q.tS + G + side], [-G, -q.top - deep, q.tS + G + side + 22 * q.u])
          .box(tr("Rameno na podélníku"), [-25 * q.u, -q.ts - oS - q.tS - 1, q.tS + G + side], [-G, -q.ts - q.hs, q.tS + G + side + q.tc])), local(r, f, x));
      }
    }
    const inner = q.top + fd;
    // tlaková přepážka uzavírá kabinu: na přídi první, na zádi ta, kde trup klesne na tři čtvrtiny průměru
    const isBulk = c.pressure && (c.way === "nose" ? i === last : r.o.a <= 0.375 * c.w && (!i || at(frames[i - 1]).o.a > 0.375 * c.w));
    if (isBulk) {
      const dep = q.top + 0.5 * fd;
      const t = 2.5 * q.k;
      const xb = x - G - t;
      // stojí-li v jejím místě kabina, přepážka se vynechá
      const wall = probe(c.inside, [xb, -o.o.a, o.z - o.o.b], [xb + t, o.o.a, o.z + o.o.b]);
      if (!wall) c.notes.push(tr("{0}: tlaková přepážka se nenakreslila, v jejím místě je kabina nebo skříň", k.name));
      if (wall) k.put(shop.part(tr("Tlaková přepážka"), { x }, "#8f9cab", () => {
        const pen = new Pen();
        const pts = Array.from({ length: 24 }, (_, j): V2 => { const [y, z] = o.o.at((j * TAU) / 24, dep); return [y, z + o.z]; });
        pen.slab(tr("Deska"), xb, { e: [{ type: "spline", points: pts, closed: true, smooth: true }], area: Math.PI * (o.o.a - dep) * (o.o.b - dep) }, t);
        pen.f.push(...drill(wall));
        return pen;
      }));
      const m = Math.max(1, Math.floor((o.o.a - dep - 60) / 300));
      for (let j = -m; j <= m; j++) {
        const y = (j * (o.o.a - dep - 60)) / (m + 0.5);
        const hz = (o.o.b - dep) * Math.sqrt(Math.max(0, 1 - ((Math.abs(y) + 20) / (o.o.a - dep)) ** 2)) - 15;
        if (hz < 80 || !wall) continue;
        const bores = probe(shiftInside(c.inside, [xb - G, y, o.z]), [-40 * q.u, 0, -hz], [0, 18 * q.u, hz]);
        if (bores) k.put(shop.part(tr("Výztuha tlakové přepážky"), { hz, bores }, "#a9b4c0", () => new Pen()
          .box(tr("Stojina"), [-40 * q.u, 0, -hz], [0, 2 * q.k, hz])
          .box(tr("Patka"), [-2 * q.k, 2 * q.k, -hz], [0, 18 * q.u, hz]).bore(bores)), { pos: [xb - G, y, o.z] });
      }
    }
    // podlaha jen v kabině: od přední po zadní tlakovou přepážku
    const before = c.way === "nose" ? true : r.o.a > 0.375 * c.w;
    const H = 120 * s0;
    const rel = zb - H - o.z;
    const yb = Math.abs(rel) < o.o.b - inner ? o.o.half(rel, inner) - 3 : 0;
    if (!roomy || !before || yb < 300 || isBulk) { boardFrom = isBulk ? x + q.fb + 2 : boardFrom; return; }
    const bores = probe(shiftInside(c.inside, [x, 0, zb]), [0, -yb, -H], [30 * q.u, yb, 0]);
    if (bores) k.put(shop.part(tr("Podlahový nosník"), { yb, bores }, "#a9b4c0", () => new Pen()
      .box(tr("Stojina"), [0, -yb, -H], [2.5 * q.k, yb, 0])
      .box(tr("Horní pásnice"), [2.5 * q.k, -yb, -2.5 * q.k], [30 * q.u, yb, 0])
      .box(tr("Dolní pásnice"), [2.5 * q.k, -yb, -H], [30 * q.u, yb, -H + 2.5 * q.k]).bore(bores)), { pos: [x, 0, zb] });
    const from = boardFrom || Math.max(c.x0 + 0.5, x - p + q.back);
    const wide = Math.min(...[from, x].map((v) => { const s = at(Math.max(c.x0, v)); const z = zb + 10 * s0 - s.z; return Math.abs(z) < s.o.b - inner ? s.o.half(z, inner) : 0; })) - 8;
    if (wide > 250) for (const m of [-1, 1]) {
      const pos: V3 = [from, m > 0 ? 0 : -wide - 1, zb + G];
      const size: V3 = [x - from - 1, wide, 10 * s0];
      const cut = probe(shiftInside(c.inside, pos), [1, 1, 0], size);
      if (cut) k.put(shop.part(tr("Podlahová deska"), { len: x - from, wide, cut }, "#cfd4d9", () => new Pen().box(tr("Deska"), [1, 1, 0], size).bore(cut), { kg: (wide * (x - from) * 6.5) / 1e6 }), { pos });
    }
    boardFrom = x;
  });
  return k.unit();
}

/** kde osa otvoru protne povrch trupu s proměnným průřezem */
function pierce(b: Body, h: Hole): { x: number; f: number; r: number; hole: Hole }[] {
  const F = (p: V3) => { const r = ringAt(b, p[0]); return ((2 * p[1]) / r.w) ** 2 + ((2 * (p[2] - r.z)) / r.h) ** 2 - 1; };
  const at = (q: number): V3 => h.a.map((v, i) => v + (h.b[i] - v) * q) as V3;
  const fa = F(h.a);
  if (fa * F(h.b) > 0) return [];
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (F(at(m)) * fa > 0) lo = m; else hi = m; }
  const p = at(lo);
  const r = ringAt(b, p[0]);
  return [{ x: p[0], f: Math.atan2((2 * (p[2] - r.z)) / r.h, (2 * p[1]) / r.w), r: h.r, hole: h }];
}
