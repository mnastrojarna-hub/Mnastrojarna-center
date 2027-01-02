/**
 * Vlna 28, LT28-06 – systémová simulace: všechny prvky v jedné soustavě rovnic, řešené najednou (`w28pneu/solve`). Počítá se dvakrát:
 * nahrubo, aby se poznaly velikosti veličin, a přesně; rozdíl obou běhů je odhad chyby výpočtu. Bilance energie se počítá vedle
 * soustavy z vlastních měřidel, takže chyba ve vazbě oborů by se v ní ukázala.
 *
 * `Sim` jde i krokovat zvenčí (`set`, `advance`, `get`) – tak se připojí let letadla a pilot (LT28-09, 10).
 */
import { tr } from "../i18n";
import { solveTime, type Model } from "../w28pneu/solve";
import { Board, type Clock } from "./board";
import { addSignal, dimOf } from "./blocks";
import { addCircuit, motorName, motorsOf, nameCircuit } from "./circuit";
import { addCylinders, addModel, nameCylinder } from "./fluid";
import { Flow, type Loop } from "./graph";
import { Mech, rigid } from "./mech";
import { id, SysError, type Custom, type Dim, type El, type PlantEl, type SignalEl, type Sys, pullDim } from "./model";

const MECH = new Set(["mass", "gear", "spring", "damper", "stopper", "force"]);
const PLANT = new Set(["circuit", "motor", "hydro", "pneu", "model"]);
const isSignal = (e: El): e is { name: string } & SignalEl => !MECH.has(e.k) && !PLANT.has(e.k);

/** nejvíc uložených řádků průběhu */
const KEEP = 6000;
export type Balance = { rows: { name: string; kind: "in" | "loss" | "stored"; J: number }[]; in: number; loss: number; stored: number; /** nesoulad J a poměrně k největší energii v soustavě */ miss: number; err: number };
export type SimOpts = { tol?: number; maxSteps?: number; ms?: number; scale?: ArrayLike<number> };

export class Sim {
  readonly b = new Board();
  readonly loops: readonly Loop[];
  t = 0;
  y: Float64Array;
  steps = 0;
  /** průběh: čas a hodnoty všech signálů */
  ts: number[] = [];
  rows: Float64Array[] = [];
  readonly min: Float64Array;
  readonly max: Float64Array;
  readonly tmin: Float64Array;
  readonly tmax: Float64Array;
  /** největší velikost každého stavu */
  readonly peak: Float64Array;
  private flow: Flow;
  private model: Model;
  /** zásoby energie na začátku */
  private first = new Map<object, number>();
  private every = 1;
  private seen = 0;
  private energy0 = 0;
  private energyTop = 0;
  private started = Date.now();
  private fluid: boolean;

  constructor(readonly sys: Pick<Sys, "els" | "time">, readonly o: SimOpts = {}) {
    const { b } = this;
    const { els } = sys;
    if (!els.length) throw new SysError("", tr("soustava nemá žádné prvky"));
    const custom = new Map<El, Custom>();
    // ── jména: nejdřív vše, aby se prvky mohly odkazovat v libovolném pořadí
    const dims = new Map<string, Dim>();
    const by = new Map(els.map((e) => [id(e.name), e]));
    const busy = new Set<string>();
    const dim = (ref: string): Dim => {
      const known = dims.get(id(ref));
      if (known !== undefined) return known;
      const e = by.get(id(ref));
      if (!e || !isSignal(e) || busy.has(id(ref))) return "";
      busy.add(id(ref));
      const d = dimOf(e, dim);
      busy.delete(id(ref));
      dims.set(id(ref), d);
      return d;
    };
    const plain = (e: El) => {
      if (e.k === "mass" || e.k === "gear") return Mech.names(b, e.name, e.rot);
      if (e.k === "circuit" || e.k === "motor") {
        nameCircuit(b, e.name, e.net, e.k === "motor");
        return motorsOf(e.net).forEach((m) => Mech.names(b, motorName(e.name, m, e.k === "motor"), true));
      }
      if (e.k === "hydro" || e.k === "pneu") return Mech.names(b, e.name, false), nameCylinder(b, e);
      if (e.k === "model") {
        const m = e.make();
        custom.set(e, m);
        return m.outputs.forEach((q) => b.output(e.name, q.key, q.dim));
      }
      if (!isSignal(e)) b.output(e.name, "F", pullDim(e, els));
    };
    for (const e of els) plain(e);
    b.names.forEach((n, i) => dims.set(id(n), b.dims[i]));
    for (const e of els) if (isSignal(e)) b.output(e.name, "", dim(e.name));
    for (const e of els) if (isSignal(e)) dimOf(e, dim);
    b.seal();
    // ── tělesa a pohony, pak co na nich visí, nakonec řízení
    const mech = new Mech(b);
    for (const e of els) if (e.k === "circuit" || e.k === "motor") {
      for (const m of motorsOf(e.net)) {
        const name = motorName(e.name, m, e.k === "motor");
        const at = mech.free(name, m.J, 0, 0, { dry: m.load, hold: m.load, visc: m.b0, lo: -Infinity, hi: Infinity, e: 0 });
        mech.coord(name, at, 1, 0, true);
      }
    }
    for (const k of ["hydro", "pneu"] as const) {
      const all = els.filter((e): e is { name: string } & Extract<PlantEl, { k: typeof k }> => e.k === k);
      const head = (e: (typeof all)[number], n = 0): (typeof all)[number] => {
        if (e.with === undefined) return e;
        const to = all.find((q) => id(q.name) === id(e.with!));
        if (!to || n > all.length) throw new SysError(e.name, tr("zdroj {0} neexistuje", e.with), tr("napiš jméno jiného válce stejného druhu"));
        return head(to, n + 1);
      };
      for (const e of all) if (e.with === undefined) addCylinders(b, mech, [e, ...all.filter((q) => q !== e && head(q) === e)]);
      all.forEach((e) => head(e));
    }
    rigid(mech, els);
    for (const d of mech.dofs) if (!(d.m > 0)) throw new SysError(d.name, tr("chybí moment setrvačnosti"), tr("dopiš motoru J, třeba J 1e-4, nebo na něj připoj setrvačník"));
    for (const e of els) {
      if (e.k === "circuit" || e.k === "motor") {
        addCircuit(b, mech, e.name, e.net, e.ctl, e.k === "motor");
      } else if (e.k === "spring" || e.k === "damper" || e.k === "stopper" || e.k === "force") mech.element(e);
      else if (e.k === "model") addModel(b, e, custom.get(e)!);
      else if (isSignal(e)) addSignal(b, e);
    }
    mech.close();
    this.flow = new Flow(b.cells, b.val);
    this.loops = this.flow.loops;
    sampledLoops(b);
    this.fluid = els.some((e) => e.k === "hydro" || e.k === "pneu");
    const n = b.y0.length;
    this.y = Float64Array.from(b.y0);
    this.peak = new Float64Array(n);
    [this.min, this.max, this.tmin, this.tmax] = Array.from({ length: 4 }, () => new Float64Array(b.val.length)) as [Float64Array, Float64Array, Float64Array, Float64Array];
    const scale = b.scale.map((s, i) => (o.scale && b.learn.has(i) ? Math.max(o.scale[i], 1e-3 * s) : s));
    b.scale = scale;
    let at = 0;
    const clocks = b.clocks;
    const near = () => 1e-12 * Math.max(sys.time, at);
    this.model = {
      scale,
      idle: b.idle,
      rhs: (t, y, dy) => {
        this.look(t, y);
        dy.fill(0);
        for (const f of b.rates) f(t, y, dy);
      },
      guards: (t, y) => {
        this.look(t, y);
        const to: number[] = [];
        for (const g of b.guards) g.look(t, y, to);
        return to;
      },
      fire: (i, t, y) => {
        this.look(t, y);
        for (const g of b.guards) {
          if (i < g.n) {
            g.fire(i, t, y);
            break;
          }
          i -= g.n;
        }
        this.flow.refresh();
      },
      next: (t) => {
        at = t;
        let to = Infinity;
        for (const c of clocks) if (c.at > t + near() && c.at < to) to = c.at;
        for (const f of b.breaks) {
          const v = f(t);
          if (v > t + near() && v < to) to = v;
        }
        return to;
      },
      tick: (t, y) => this.tick(t, y, near()),
    };
    // ── stav těsně před nulou: filtry a režimy podle vstupů, které platily dosud
    for (let k = 0; k < 6 + b.cells.length; k++) {
      this.look(0, this.y);
      const was = Float64Array.from(b.val);
      const wasY = Float64Array.from(this.y);
      for (const f of b.warm) f(this.y);
      this.look(0, this.y);
      if (k > 1 && b.val.every((v, i) => v === was[i]) && this.y.every((v, i) => v === wasY[i])) break;
    }
    this.note(0, this.y);
    this.tick(0, this.y, near());
    this.look(0, this.y);
    this.energy0 = this.stored(this.y);
    for (const a of b.accounts) this.first.set(a, a.at(this.y));
    // energie na začátku: pohyb a pružiny, bez libovolné nuly tíže a stlačeného oleje
    this.energyTop = b.accounts.reduce((s, a) => s + (a.kind === "stored" && (a.name === tr("pohyb") || a.name === tr("pružiny") || a.name === tr("cívky a kondenzátory")) ? Math.abs(a.at(this.y)) : 0), 0);
  }

  /** všechny signály a síly pro daný čas a stav */
  private look(t: number, y: Float64Array): void {
    for (const f of this.b.reads) f(y);
    this.flow.run(t, y);
  }
  /** přepnutí v čase: výstupy vzorkovačů v pořadí závislostí, pak zapamatování vstupů */
  private tick(t: number, y: Float64Array, near: number): void {
    const due = this.b.clocks.filter((c) => c.at <= t + near);
    if (!due.length) return;
    for (const c of due) {
      this.look(t, y);
      c.out?.(t);
    }
    this.flow.refresh();
    this.look(t, y);
    for (const c of due) c.keep?.(t);
    for (const c of due) c.move(t);
    this.look(t, y);
  }
  private stored(y: Float64Array): number {
    return this.b.accounts.reduce((s, a) => s + (a.kind === "stored" ? a.at(y) : 0), 0);
  }
  private note(t: number, y: Float64Array): void {
    const { b } = this;
    this.look(t, y);
    for (const f of b.after) f(t, y);
    this.look(t, y);
    for (let i = 0; i < b.val.length; i++) {
      const v = b.val[i];
      if (!Number.isFinite(v)) throw new SysError(b.names[i], tr("hodnota v čase {0} s přestala být konečná", String(Number(t.toPrecision(4)))), tr("soustava je nestabilní, nebo prvek dělí nulou"));
      if (!this.seen || v < this.min[i]) (this.min[i] = v), (this.tmin[i] = t);
      if (!this.seen || v > this.max[i]) (this.max[i] = v), (this.tmax[i] = t);
    }
    for (const i of b.learn) {
      const v = Math.abs(y[i]);
      if (v > this.peak[i]) this.peak[i] = v;
      if (!this.o.scale && v > b.scale[i]) b.scale[i] = v;
    }
    // zásoba proti začátku a to, co proteklo
    let [flow, e] = [0, 0];
    for (const a of b.accounts) {
      const v = a.at(y);
      if (a.kind === "stored") e += v;
      else flow += Math.abs(v);
    }
    if (this.seen) this.energyTop = Math.max(this.energyTop, flow, Math.abs(e - this.energy0));
    this.seen++;
    const jump = this.ts.length > 0 && t === this.ts[this.ts.length - 1];
    if (jump || this.seen % this.every === 0 || t >= this.sys.time) this.ts.push(t), this.rows.push(Float64Array.from(b.val));
    if (this.ts.length > KEEP) {
      this.every *= 2;
      const keep = (_: unknown, i: number, all: readonly unknown[]) => i % 2 === 0 || i === all.length - 1;
      this.ts = this.ts.filter(keep);
      this.rows = this.rows.filter(keep);
    }
  }
  slot(ref: string): number {
    return this.b.find("", ref);
  }
  get(ref: string): number {
    return this.b.val[this.slot(ref)];
  }
  /** změní hodnotu vstupu zvenčí; platí od této chvíle */
  set(ref: string, v: number): void {
    this.put({ [ref]: v });
  }
  /** změní víc vstupů ve stejné chvíli */
  put(vals: Record<string, number>): void {
    for (const ref in vals) {
      let e = this.ports.get(ref);
      if (e === undefined) {
        if (this.sys.els.find((q) => id(q.name) === id(ref))?.k !== "input") throw new SysError(ref, tr("zvenčí jde měnit jen vstup"));
        this.ports.set(ref, (e = this.slot(ref)));
      }
      this.b.val[e] = vals[ref];
    }
    this.flow.refresh();
    this.note(this.t, this.y);
  }
  private ports = new Map<string, number>();
  advance(to: number): void {
    const { o } = this;
    if (!(to > this.t)) return;
    // přepnutí, které padlo přesně na konec minulého úseku
    if (this.b.clocks.some((c) => c.at <= this.t + 1e-12 * Math.max(this.sys.time, this.t))) {
      this.tick(this.t, this.y, 1e-12 * Math.max(this.sys.time, this.t));
      this.note(this.t, this.y);
    }
    try {
      const end = solveTime(this.model, this.y, this.t, to, {
        fine: !this.fluid, tol: o.tol ?? 1e-6, maxSteps: o.maxSteps ?? 400_000, hmax: Math.min((this.sys.time || to - this.t) / 300, this.b.hmax),
        step: (t, y) => {
          this.note(t, y);
          if (this.seen % 64 === 0 && o.ms !== undefined && Date.now() - this.started > o.ms) throw new SysError("", tr("výpočet trvá moc dlouho a skončil v čase {0} s z {1} s", String(Number(t.toPrecision(3))), String(this.sys.time)), tr("zkrať čas, zmenši tuhosti, nebo vynech prvky s velmi krátkou časovou konstantou"));
        },
      });
      this.t = to;
      this.y = Float64Array.from(end.y);
      this.steps += end.steps;
      this.look(this.t, this.y);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (m === "solve: events do not settle" || m === "solve: too many steps" || m === "solve: step too small")
        throw new SysError("", tr("výpočet uvázl: něco se přepíná nekonečně rychle, nebo je některý prvek příliš tuhý"), tr("relé a porovnání dej hysterezi, doraz a pružinu změkči, ke skoku přidej filtr"));
      if (m === "solve: singular") throw new SysError("", tr("soustava rovnic nemá řešení"));
      throw e;
    }
  }
  balance(): Balance {
    const { b } = this;
    const rows: Balance["rows"] = [];
    for (const a of b.accounts) {
      const v = a.at(this.y) - (a.kind === "stored" ? this.first.get(a)! : 0);
      const same = rows.find((r) => r.name === a.name && r.kind === a.kind);
      if (same) same.J += v;
      else rows.push({ name: a.name, kind: a.kind, J: v });
    }
    const sum = (k: string) => rows.reduce((s, r) => s + (r.kind === k ? r.J : 0), 0);
    const [i, l, s] = [sum("in"), sum("loss"), sum("stored")];
    const miss = i - l - s;
    return { rows, in: i, loss: l, stored: s, miss, err: Math.abs(miss) / Math.max(this.energyTop, 1e-12) };
  }
}
/** vzorkovače, které se ve stejném okamžiku potřebují navzájem: pořadí by rozhodovalo o výsledku */
function sampledLoops(b: Board): void {
  const cells = b.cells.map((c) => {
    const k = b.clocks.find((q) => q.gives.some((s) => c.gives.includes(s)));
    return k ? { ...c, needs: k.needs } : c;
  });
  const order = new Flow(cells, new Float64Array(b.val.length));
  const clock = (n: string) => b.clocks.find((c) => c.gives.length && c.name === n);
  const bad = order.loops.find((l) => l.names.some((n) => clock(n)));
  if (bad) throw new SysError(bad.names.join(" → "), tr("vzorkované prvky se ve smyčce potřebují ve stejném okamžiku"), tr("vlož mezi ně zpoždění o jeden vzorek nebo spojitý prvek"));
  const rank = new Map(order.names().map((n, i) => [n, i]));
  b.clocks.sort((p, q) => (rank.get(p.name) ?? 0) - (rank.get(q.name) ?? 0));
}

export type SimRun = { sim: Sim; balance: Balance; /** odhad chyby výpočtu: největší rozdíl hrubého a přesného běhu poměrně k rozsahu signálu */ error: number };
/** hrubý a přesný běh */
export function simulate(sys: Pick<Sys, "els" | "time">, o: { ms?: number; /** signály, které se vypíšou; jinak se porovnají všechny kromě zrychlení */ watch?: readonly string[] } = {}): SimRun {
  const fluid = sys.els.some((e) => e.k === "hydro" || e.k === "pneu");
  const rough = new Sim(sys, { tol: fluid ? 2e-5 : 1e-4, ms: o.ms });
  rough.advance(sys.time);
  const sim = new Sim(sys, { tol: fluid ? 2e-6 : 1e-6, ms: o.ms, scale: rough.peak });
  sim.advance(sys.time);
  let error = 0;
  const watch = o.watch && new Set(o.watch.map((n) => sim.slot(n)));
  sim.b.names.forEach((n, i) => {
    if (watch ? !watch.has(i) : n.endsWith(".a")) return;
    const size = Math.max(sim.max[i] - sim.min[i], 1e-3 * Math.max(Math.abs(sim.max[i]), Math.abs(sim.min[i])), 1e-9);
    for (const k of ["min", "max"] as const) error = Math.max(error, Math.abs(rough[k][i] - sim[k][i]) / size);
    error = Math.max(error, Math.abs(rough.b.val[i] - sim.b.val[i]) / size);
  });
  return { sim, balance: sim.balance(), error };
}
