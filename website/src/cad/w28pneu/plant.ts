/**
 * Vlna 28, LT28-02 a LT28-03 – společný základ soustavy s písty pro vzduch i olej: stav, písty s třením a dorazy, další hlídače
 * (řízení, tlumení) a jejich předávání řešiči. Co proudí a jak se z něj počítá tlak, doplní potomek.
 */
import { Slide, type SlideSpec } from "./slide";
import type { Model } from "./solve";

/** pohyblivé čelo objemu: plocha m², obvod m a smysl (+1 = objem roste s polohou) */
export type Face = { slide: number; area: number; rim: number; sign: 1 | -1 };
export type Watch = { guards: (t: number, y: Float64Array) => number[]; fire: (i: number, t: number, y: Float64Array) => boolean | void; next?: (t: number) => number };

export abstract class Plant implements Model {
  slides: Slide[] = [];
  /** síla na píst mimo tlak v komorách: tíha, pružina, okolní tlak */
  private extra: ((x: number) => number)[] = [];
  scale: number[] = [];
  y0: number[] = [];
  private more: Watch[] = [];
  abstract readonly nodes: readonly { p: number; face?: Face }[];
  abstract rhs: Model["rhs"];
  /** tlaky všech uzlů ze stavu */
  abstract read(y: Float64Array): void;

  protected state(v: number, scale: number): number {
    this.scale.push(scale);
    return this.y0.push(v) - 1;
  }
  slide(s: SlideSpec, x: number, extra: (x: number) => number): number {
    const i = this.state(x, 1e-3);
    this.state(0, 1e-2);
    this.extra.push(extra);
    return this.slides.push(new Slide(s, i)) - 1;
  }
  /** přidá k pístu sílu zvenčí (zátěž ze systémové simulace) */
  push(k: number, f: () => number): void {
    const own = this.extra[k];
    this.extra[k] = (x) => own(x) + f();
  }
  /** další hlídače (řízení) */
  watch(w: Watch): void {
    this.more.push(w);
  }
  /** koncová poloha: true, když je píst blíž než `l` ke konci, kde se objem s čelem `sign` zavírá */
  nearEnd(k: number, l: number, sign: 1 | -1): () => boolean {
    const s = this.slides[k];
    let on = false;
    const left = (y: Float64Array) => (sign > 0 ? y[s.i] : s.s.stroke - y[s.i]) - l;
    this.watch({ guards: (_t, y) => [on ? -left(y) : left(y)], fire: (_i, _t, y) => void (on = left(y) < 0) });
    return () => on;
  }
  protected facing(f: Face, x: number): number {
    return f.area * (f.sign > 0 ? x : this.slides[f.slide].s.stroke - x);
  }
  force(k: number, y: Float64Array): number {
    let f = this.extra[k](y[this.slides[k].i]);
    for (const n of this.nodes) if (n.face?.slide === k) f += n.face.sign * n.p * n.face.area;
    return f;
  }
  protected move(y: Float64Array, dy: Float64Array): void {
    this.slides.forEach((s, k) => {
      const v = s.dir ? y[s.i + 1] : 0;
      dy[s.i] = v;
      dy[s.i + 1] = s.acc(this.force(k, y), v);
    });
  }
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
}
