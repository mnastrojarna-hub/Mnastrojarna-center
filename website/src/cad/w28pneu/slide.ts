/**
 * Vlna 28, LT28-03 – hmota na vedení: suché tření se stáním, viskózní tření a dva pevné dorazy bez odskoku. Sílu dodá kdokoli
 * (vzduch, olej, pružina). Stání a pohyb jsou režimy přepínané událostmi (`solve.ts`), proto píst při zátěži neprokluzuje.
 */
export type SlideSpec = {
  m: number;
  stroke: number;
  /** tření za pohybu při vysouvání a zasouvání N (včetně odporu, který působí jen proti pohybu) */
  slideOut: number;
  slideIn: number;
  /** síla pro rozjezd N */
  holdOut: number;
  holdIn: number;
  /** viskózní tření N·s/m */
  visc?: number;
};
export type Hit = { t: number; end: "in" | "out"; v: number };

export class Slide {
  /** 0 = stojí, ±1 = jede */
  dir: -1 | 0 | 1 = 0;
  hits: Hit[] = [];
  /** okamžik prvního rozjezdu */
  start: number | null = null;
  constructor(readonly s: SlideSpec, readonly i: number) {}
  acc(force: number, v: number): number {
    if (!this.dir) return 0;
    const q = this.s;
    return (force - (this.dir > 0 ? q.slideOut : -q.slideIn) - (q.visc ?? 0) * v) / q.m;
  }
  atEnd(x: number): "in" | "out" | null {
    const eps = 1e-9 * this.s.stroke;
    return x <= eps ? "in" : x >= this.s.stroke - eps ? "out" : null;
  }
  /** dva hlídače: jede → rychlost a doraz; stojí → utržení jedním a druhým směrem */
  guards(force: number, x: number, v: number, to: number[]): void {
    const q = this.s;
    if (this.dir > 0) to.push(v, q.stroke - x);
    else if (this.dir < 0) to.push(-v, x);
    else {
      const end = this.atEnd(x);
      to.push(end === "out" ? 1 : q.holdOut - force, end === "in" ? 1 : q.holdIn + force);
    }
  }
  fire(k: 0 | 1, t: number, force: number, y: Float64Array): void {
    const q = this.s;
    const [x, v] = [this.i, this.i + 1];
    if (!this.dir) {
      this.dir = k ? -1 : 1;
      this.start ??= t;
      return;
    }
    if (k) {
      this.hits.push({ t, end: this.dir > 0 ? "out" : "in", v: Math.abs(y[v]) });
      y[x] = this.dir > 0 ? q.stroke : 0;
    }
    y[v] = 0;
    // obrat bez zastavení, když síla tření překoná; jinak stojí
    const was = this.dir;
    this.dir = 0;
    if (!k) this.dir = was > 0 ? (-force > q.holdIn ? -1 : 0) : force > q.holdOut ? 1 : 0;
  }
}
