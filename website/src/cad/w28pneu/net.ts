/**
 * Vlna 28, LT28-03 – síť vzduchu: uzly s objemem (hmota a energie vzduchu), zdroje a okolí se stálým tlakem, odpory mezi nimi
 * a písty. Stav uzlu je hmota m a vnitřní energie E; tlak p = (κ−1)·E/V, teplota T = E/(m·cv). Hmota, která odešla ze zdroje
 * a do okolí, se sčítá jako stav, takže bilance jde kdykoli zkontrolovat.
 */
import { CP, CV, flowTemp, KAPPA, massFlow, R_AIR, T0, type Orifice } from "./air";
import { Plant, type Face } from "./plant";

/** výměna tepla se stěnou: součinitel přestupu W/(m²·K), 0 = žádná, Infinity = vzduch má stále teplotu stěny */
export type Heat = number;
type Node = {
  /** uzel se stálým tlakem: na `i` počítadlo hmoty, na `i + 1` energie, která do něj přitekla; jinak m na `i` a E na `i + 1` */
  fixed?: { p: number; t: number };
  i: number;
  /** pevný objem m³ a stěna m² */
  v: number;
  wall: number;
  face?: Face;
  p: number;
  t: number;
  vol: number;
};
/** průchod z `a` do `b`: otevření (0–1) a odpor zvlášť pro každý směr */
type Link = { a: number; b: number; ab: Orifice; ba: Orifice; open?: (t: number, back: boolean) => number };

/** poměrný rozdíl tlaků, při kterém je zpětný ventil celý otevřený */
const CRACK = 0.005;

export class AirNet extends Plant {
  nodes: Node[] = [];
  links: Link[] = [];
  readonly idle = new Set<number>();
  /** teplo, které stěny předaly vzduchu J */
  readonly warmth: number;
  constructor(readonly heat: Heat, readonly tw = T0) {
    super();
    this.warmth = this.count(1e9);
  }
  /** stav, který jen sčítá */
  private count(scale: number): number {
    const i = this.state(0, scale);
    this.idle.add(i);
    return i;
  }

  fixed(p: number): number {
    const i = this.count(1e-3);
    this.count(1e9);
    return this.nodes.push({ fixed: { p, t: this.tw }, i, v: 0, wall: 0, p, t: this.tw, vol: 0 }) - 1;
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
  /** tlaky, teploty a objemy všech uzlů ze stavu */
  read(y: Float64Array): void {
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.vol = n.v + (n.face ? this.facing(n.face, y[this.slides[n.face.slide].i]) : 0);
      n.t = this.heat === Infinity ? this.tw : y[n.i + 1] / (y[n.i] * CV);
      n.p = (y[n.i] * R_AIR * n.t) / n.vol;
    }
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
      dy[a.i + 1] -= e;
      dy[b.i + 1] += e;
    }
    this.move(y, dy);
    for (const n of this.nodes) {
      if (n.fixed) continue;
      let wall = n.wall;
      if (n.face) {
        const s = this.slides[n.face.slide];
        dy[n.i + 1] -= n.p * n.face.area * n.face.sign * (s.dir ? y[s.i + 1] : 0);
        wall += n.face.rim * (n.face.sign > 0 ? y[s.i] : s.s.stroke - y[s.i]);
      }
      // stálá teplota: stěna dodá přesně tolik, aby vzduch zůstal na její teplotě
      const q = iso ? dy[n.i] * CV * this.tw - dy[n.i + 1] : this.heat ? this.heat * wall * (this.tw - n.t) : 0;
      dy[n.i + 1] += q;
      dy[this.warmth] += q;
    }
  };
  /** součet hmoty v objemech a v počítadlech kg – stálý, ať se děje cokoli */
  mass(y: ArrayLike<number>): number {
    return this.nodes.reduce((a, n) => a + y[n.i], 0);
  }
  /** energie J ve vzduchu a v tom, co odešlo do zdroje a okolí, bez tepla od stěn; mění ji jen práce pístů */
  energy(y: ArrayLike<number>): number {
    return this.nodes.reduce((a, n) => a + y[n.i + 1], -y[this.warmth]);
  }
  /** nejrychlejší poměrná změna hmoty v uzlech 1/s */
  rate(t: number, y: Float64Array, dy: Float64Array): number {
    this.rhs(t, y, dy);
    return this.nodes.reduce((a, n) => (n.fixed ? a : Math.max(a, Math.abs(dy[n.i]) / y[n.i])), 0);
  }
}
