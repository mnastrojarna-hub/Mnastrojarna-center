/**
 * Vlna 28, LT28-03 – síť vzduchu: uzly s objemem (hmota a energie vzduchu), zdroje a okolí se stálým tlakem, odpory mezi nimi
 * a písty. Stav uzlu je hmota m a vnitřní energie E; tlak p = (κ−1)·E/V, teplota T = E/(m·cv). Hmota, která odešla ze zdroje
 * a do okolí, se sčítá jako stav, takže bilance jde kdykoli zkontrolovat.
 */
import { CP, CV, flowTemp, KAPPA, massFlow, R_AIR, T0, type Orifice } from "./air";
import { Slide, type SlideSpec } from "./slide";
import type { Model } from "./solve";

/** výměna tepla se stěnou: součinitel přestupu W/(m²·K), 0 = žádná, Infinity = vzduch má stále teplotu stěny */
export type Heat = number;
type Node = {
  /** uzel se stálým tlakem: počítadlo hmoty je na `i`; jinak m na `i` a E na `i + 1` */
  fixed?: { p: number; t: number };
  i: number;
  /** pevný objem m³ a stěna m² */
  v: number;
  wall: number;
  /** pohyblivé čelo: plocha, obvod a smysl (+1 = objem roste s polohou) */
  face?: { slide: number; area: number; rim: number; sign: 1 | -1 };
  p: number;
  t: number;
  vol: number;
};
/** průchod z `a` do `b`: otevření (0–1) a odpor zvlášť pro každý směr */
type Link = { a: number; b: number; ab: Orifice; ba: Orifice; open?: (t: number, back: boolean) => number };

/** poměrný rozdíl tlaků, při kterém je zpětný ventil celý otevřený */
const CRACK = 0.005;

export class AirNet implements Model {
  nodes: Node[] = [];
  links: Link[] = [];
  slides: Slide[] = [];
  /** síla na píst mimo tlak vzduchu: tíha, pružina */
  private extra: ((x: number) => number)[] = [];
  scale: number[] = [];
  y0: number[] = [];
  private more: { guards: (t: number, y: Float64Array) => number[]; fire: (i: number, t: number, y: Float64Array) => boolean | void; next?: (t: number) => number }[] = [];
  constructor(readonly heat: Heat, readonly tw = T0) {}

  private state(v: number, scale: number): number {
    this.scale.push(scale);
    return this.y0.push(v) - 1;
  }
  fixed(p: number): number {
    return this.nodes.push({ fixed: { p, t: this.tw }, i: this.state(0, 1e-3), v: 0, wall: 0, p, t: this.tw, vol: 0 }) - 1;
  }
  /** `near` = objem, ke kterému malý mezilehlý uzel patří: chyba v něm se měří proti setině tohoto objemu */
  volume(v: number, wall: number, p: number, face?: Node["face"], near = 0): number {
    const vol = v + (face ? this.facing(face, this.y0[this.slides[face.slide].i]) : 0);
    const big = v + (face ? face.area * this.slides[face.slide].s.stroke : 0);
    const m = (p * vol) / (R_AIR * this.tw);
    const ref = Math.max(vol, big * 0.05, near * 0.01) * 1e5;
    const i = this.state(m, ref / (R_AIR * this.tw));
    this.state(m * CV * this.tw, ref / (KAPPA - 1));
    return this.nodes.push({ i, v, wall, face, p, t: this.tw, vol }) - 1;
  }
  link(a: number, b: number, ab: Orifice, o: { back?: Orifice; open?: Link["open"] } = {}): void {
    this.links.push({ a, b, ab, ba: o.back ?? ab, open: o.open });
  }
  slide(s: SlideSpec, x: number, extra: (x: number) => number): number {
    const i = this.state(x, 1e-3);
    this.state(0, 1e-2);
    this.extra.push(extra);
    return this.slides.push(new Slide(s, i)) - 1;
  }
  /** další hlídače (řízení) */
  watch(w: (typeof this.more)[number]): void {
    this.more.push(w);
  }
  private facing(f: NonNullable<Node["face"]>, x: number): number {
    return f.area * (f.sign > 0 ? x : this.slides[f.slide].s.stroke - x);
  }
  /** tlaky, teploty a objemy všech uzlů ze stavu */
  read(y: Float64Array): void {
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.vol = n.v + (n.face ? this.facing(n.face, y[this.slides[n.face.slide].i]) : 0);
      n.t = this.heat === Infinity ? this.tw : y[n.i + 1] / (y[n.i] * CV);
      n.p = (y[n.i] * R_AIR * n.t) / n.vol;
    }
  }
  force(k: number, y: Float64Array): number {
    let f = this.extra[k](y[this.slides[k].i]);
    for (const n of this.nodes) if (n.face?.slide === k) f += n.face.sign * n.p * n.face.area;
    return f;
  }
  rhs = (t: number, y: Float64Array, dy: Float64Array): void => {
    this.read(y);
    dy.fill(0);
    const iso = this.heat === Infinity;
    for (const l of this.links) {
      const [a, b] = [this.nodes[l.a], this.nodes[l.b]];
      let q: number;
      if (l.ab === l.ba) q = massFlow(l.ab, a.p, a.t, b.p, b.t, l.open ? l.open(t, false) : 1);
      else {
        // zpětný ventil se otevírá postupně, naplno při rozdílu 0,5 % tlaku – u nuly propouštějí oba směry stejně
        const s = Math.min(1, Math.abs(a.p - b.p) / (CRACK * Math.max(a.p, b.p)));
        const [f, r] = [l.ab.C * (l.open?.(t, false) ?? 1), l.ba.C * (l.open?.(t, true) ?? 1)];
        const [dir, low] = a.p >= b.p ? [{ C: f, b: l.ab.b }, f <= r ? { C: f, b: l.ab.b } : { C: r, b: l.ba.b }] : [{ C: r, b: l.ba.b }, f <= r ? { C: f, b: l.ab.b } : { C: r, b: l.ba.b }];
        const w = s * s * (3 - 2 * s);
        q = massFlow({ C: low.C + (dir.C - low.C) * w, b: low.b + (dir.b - low.b) * w }, a.p, a.t, b.p, b.t);
      }
      if (!q) continue;
      const e = q * CP * flowTemp(a.p, a.t, b.p, b.t);
      dy[a.i] -= q;
      dy[b.i] += q;
      if (!a.fixed) dy[a.i + 1] -= e;
      if (!b.fixed) dy[b.i + 1] += e;
    }
    this.slides.forEach((s, k) => {
      const v = s.dir ? y[s.i + 1] : 0;
      dy[s.i] = v;
      dy[s.i + 1] = s.acc(this.force(k, y), v);
    });
    for (const n of this.nodes) {
      if (n.fixed) continue;
      if (iso) {
        dy[n.i + 1] = dy[n.i] * CV * this.tw;
        continue;
      }
      let wall = n.wall;
      if (n.face) {
        const s = this.slides[n.face.slide];
        dy[n.i + 1] -= n.p * n.face.area * n.face.sign * (s.dir ? y[s.i + 1] : 0);
        wall += n.face.rim * (n.face.sign > 0 ? y[s.i] : s.s.stroke - y[s.i]);
      }
      if (this.heat) dy[n.i + 1] += this.heat * wall * (this.tw - n.t);
    }
  };
  guards = (t: number, y: Float64Array): number[] => {
    this.read(y);
    const g: number[] = [];
    this.slides.forEach((s, k) => s.guards(this.force(k, y), y[s.i], y[s.i + 1], g));
    for (const w of this.more) g.push(...w.guards(t, y));
    return g;
  };
  fire = (i: number, t: number, y: Float64Array): boolean | void => {
    this.read(y);
    const n = 2 * this.slides.length;
    if (i < n) {
      const k = i >> 1;
      return this.slides[k].fire((i & 1) as 0 | 1, t, this.force(k, y), y);
    }
    i -= n;
    for (const w of this.more) {
      const c = w.guards(t, y).length;
      if (i < c) return w.fire(i, t, y);
      i -= c;
    }
  };
  next = (t: number): number => Math.min(Infinity, ...this.more.map((w) => w.next?.(t) ?? Infinity));
  /** součet hmoty v objemech a v počítadlech kg – stálý, ať se děje cokoli */
  mass(y: ArrayLike<number>): number {
    return this.nodes.reduce((a, n) => a + y[n.i], 0);
  }
  /** nejrychlejší poměrná změna hmoty v uzlech 1/s */
  rate(t: number, y: Float64Array, dy: Float64Array): number {
    this.rhs(t, y, dy);
    return this.nodes.reduce((a, n) => (n.fixed ? a : Math.max(a, Math.abs(dy[n.i]) / y[n.i])), 0);
  }
}
