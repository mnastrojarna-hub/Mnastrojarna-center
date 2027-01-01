/**
 * Vlna 28, LT28-02 – síť oleje: uzly se stlačitelným objemem, nádrž, clony a ventily, potrubí se setrvačností sloupce, čerpadlo.
 *
 * Stav uzlu je přebytek oleje e = (objem oleje při okolním tlaku) − (objem dutiny); tlak se z něj dopočítá stavovou rovnicí, takže součet
 * objemu je stálý na zaokrouhlení i při podtlaku a píst polohou nerozhodí tlak. Ztráty všech odporů se sčítají jako stav (měřidla),
 * proto jde zkontrolovat i bilance energie.
 */
import { PATM } from "../w28pneu/air";
import { Plant, type Face } from "../w28pneu/plant";
import { drag, emptyAt, enthalpy, gasWork, ratio, stored, type Gas, type Oil, type Tube } from "./oil";

type Node = { fixed?: true; i: number; v: number; /** poddajnost stěn m³/Pa */ give: number; gas?: Gas; face?: Face; p: number; vol: number };
type Flow = (pa: number, pb: number, t: number, y: Float64Array) => number;
type Link = { a: number; b: number; flow: Flow; meter: number };
type Pipe = { a: number; b: number; i: number; tube: Tube; meter: number };

export class OilNet extends Plant {
  nodes: Node[] = [];
  private links: Link[] = [];
  private pipes: Pipe[] = [];
  private own: ((t: number, y: Float64Array, dy: Float64Array) => void)[] = [];
  private meters = new Map<string, number>();
  readonly idle = new Set<number>();
  constructor(readonly oil: Oil, /** tlak, proti kterému se měří přesnost */ readonly ref: number) {
    super();
  }
  /** stav, který jen sčítá */
  private count(scale: number): number {
    const i = this.state(0, scale);
    this.idle.add(i);
    return i;
  }
  /** nádrž nebo ideální zdroj se stálým tlakem; stav je objem, který přitekl */
  fixed(p: number): number {
    return this.nodes.push({ fixed: true, i: this.count(1e-3), v: 0, give: 0, p, vol: 0 }) - 1;
  }
  volume(v: number, p: number, o: { give?: number; gas?: Gas; face?: Face } = {}): number {
    const f = o.face;
    const vol = v + (f ? this.facing(f, this.y0[this.slides[f.slide].i]) : 0);
    const big = v + (f ? f.area * this.slides[f.slide].s.stroke : 0);
    const give = o.give ?? 0;
    const n: Node = { i: 0, v, give, gas: o.gas, face: f, p, vol };
    const soft = Math.max(vol, 0.05 * big) / this.oil.K + give + (o.gas ? stored(o.gas, Math.max(p, o.gas.p0 * 1.01))[1] : 0);
    n.i = this.state(this.extraAt(n, p), soft * this.ref);
    const k = this.nodes.push(n) - 1;
    if (o.gas) {
      const pe = emptyAt(o.gas);
      let wet = p > pe;
      // olej v akumulátoru dojde: zlom v pružnosti, krok na něm skončí
      this.watch({ guards: () => [wet ? n.p - pe + 10 : pe + 10 - n.p], fire: () => void (wet = !wet) });
    }
    return k;
  }
  /** celkový objem dutiny při tlaku p (stěny povolí, olej zajde do akumulátoru) a jeho derivace */
  private room(n: Node, p: number): [number, number] {
    const [s, ds] = n.gas ? stored(n.gas, p) : [0, 0];
    return [n.vol + n.give * (p - PATM) + s, n.give + ds];
  }
  private extraAt(n: Node, p: number): number {
    return this.room(n, p)[0] / ratio(this.oil, p)[0] - n.vol;
  }
  meter(name: string): number {
    let i = this.meters.get(name);
    if (i === undefined) this.meters.set(name, (i = this.count(1e6)));
    return i;
  }
  /** energie J, kterou měřidlo nasčítalo */
  spent(name: string, y: ArrayLike<number>): number {
    const i = this.meters.get(name);
    return i === undefined ? 0 : y[i];
  }
  /** odpor mezi uzly; `flow` dává objemový průtok m³/s při tlaku na straně přítoku */
  link(a: number, b: number, meter: string, flow: Flow): void {
    this.links.push({ a, b, flow, meter: this.meter(meter) });
  }
  /** sloupec oleje v trubce: setrvačnost a tření; objem trubky patří do uzlů na koncích */
  pipe(a: number, b: number, tube: Tube): number {
    const i = this.state(0, 1e-4);
    return this.pipes.push({ a, b, i, tube, meter: this.meter("line") }) - 1;
  }
  /** výpočet do měřidel bez vlastního stavu */
  tally(rate: (t: number, y: Float64Array, dy: Float64Array) => void): void {
    this.own.push(rate);
  }
  /** vlastní stavy (šoupátko, regulátor čerpadla) */
  dynamics(y0: readonly number[], scale: readonly number[], rate: (t: number, y: Float64Array, dy: Float64Array, i: number) => void): number {
    const i = y0.map((v, k) => this.state(v, scale[k]))[0];
    this.own.push((t, y, dy) => rate(t, y, dy, i));
    return i;
  }
  read(y: Float64Array): void {
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.vol = n.v + (n.face ? this.facing(n.face, y[this.slides[n.face.slide].i]) : 0);
      n.p = this.pressure(n, n.vol + y[n.i]);
    }
  }
  /** tlak, při kterém olej objemu `v` (při okolním tlaku) vyplní dutinu: Newton s pojistkou půlením */
  private pressure(n: Node, v: number): number {
    if (!(v > 0)) return 1;
    let [lo, hi] = [1, 1e11];
    let p = n.p > 1 ? n.p : PATM;
    for (let k = 0; k < 100; k++) {
      const [r, dr] = ratio(this.oil, p);
      const [q, dq] = this.room(n, p);
      const f = r * v - q;
      if (f > 0) lo = p;
      else hi = p;
      const next = p - f / (dr * v - dq);
      const q1 = next > lo && next < hi ? next : Math.sqrt(lo * hi);
      if (Math.abs(q1 - p) <= 1e-12 * p + 1e-7) return q1;
      p = q1;
    }
    return p;
  }
  rhs = (t: number, y: Float64Array, dy: Float64Array): void => {
    this.read(y);
    dy.fill(0);
    const { oil, nodes } = this;
    const pass = (a: Node, b: Node, q: number, meter: number): void => {
      if (!q) return;
      const m = q / ratio(oil, q > 0 ? a.p : b.p)[0];
      dy[a.i] -= m;
      dy[b.i] += m;
      dy[meter] += m * (enthalpy(oil, a.p) - enthalpy(oil, b.p));
    };
    for (const l of this.links) {
      const [a, b] = [nodes[l.a], nodes[l.b]];
      pass(a, b, l.flow(a.p, b.p, t, y), l.meter);
    }
    for (const l of this.pipes) {
      const [a, b, q] = [nodes[l.a], nodes[l.b], y[l.i]];
      const A = (Math.PI * l.tube.d ** 2) / 4;
      dy[a.i] -= q;
      dy[b.i] += q;
      // hnací rozdíl energie, ne tlaku: práce sloupce pak sedí v bilanci
      const dh = enthalpy(oil, a.p) - enthalpy(oil, b.p);
      const loss = drag(oil, l.tube, q);
      dy[l.i] = ((dh - loss) * A) / (oil.rho * l.tube.l);
      dy[l.meter] += loss * q;
    }
    this.move(y, dy);
    this.slides.forEach((s) => {
      // přebytek = olej − dutina: pohyb čela mění dutinu
      const v = s.dir ? y[s.i + 1] : 0;
      for (const n of nodes) if (n.face && this.slides[n.face.slide] === s) dy[n.i] -= n.face.area * n.face.sign * v;
    });
    for (const f of this.own) f(t, y, dy);
  };
  /** součet oleje v síti m³ (při okolním tlaku) – stálý */
  oilSum(y: Float64Array): number {
    this.read(y);
    return nodesSum(this.nodes, (n) => (n.fixed ? y[n.i] : n.vol + y[n.i]));
  }
  /** energie uložená ve stlačeném oleji, stěnách, plynu a pohybu sloupců J */
  energy(y: Float64Array): number {
    this.read(y);
    const { oil } = this;
    let e = nodesSum(this.nodes, (n) => {
      if (n.fixed) return y[n.i] * enthalpy(oil, n.p);
      return (n.vol + y[n.i]) * (enthalpy(oil, n.p) - n.p * ratio(oil, n.p)[0]) + (n.give * (n.p ** 2 - PATM ** 2)) / 2 + (n.gas ? gasWork(n.gas, n.p) : 0);
    });
    for (const l of this.pipes) e += (0.5 * oil.rho * l.tube.l * y[l.i] ** 2) / ((Math.PI * l.tube.d ** 2) / 4);
    return e;
  }
}
const nodesSum = (all: readonly Node[], f: (n: Node) => number): number => all.reduce((a, n) => a + f(n), 0);
