/**
 * Vlna 28, LT28-06 – mechanika: tělesa s jednou volností (posuv, otáčení), pevně spojené převody, pružiny, tlumiče, suché tření se
 * stáním, pevné dorazy s odskokem a pružné dorazy. Píst válce a rotor motoru jsou tělesa jako každé jiné, takže síla zátěže jde
 * rovnou do tlaku a moment do proudu.
 */
import { tr } from "../i18n";
import { G } from "../w28pneu/ram";
import type { Board } from "./board";
import { moveDim, SysError, type El, type MechEl } from "./model";

/** poloha spojená s volností: x = r·q + x0 */
export type Coord = { name: string; dof: Dof; r: number; off: number; rot: boolean; /** místa hodnot poloha, rychlost, zrychlení */ x: number; v: number; a: number };
export type Dof = {
  name: string;
  /** stav polohy a rychlosti v y */
  ix: number;
  iv: number;
  m: number;
  /** síly od prvků: místo hodnoty a převod na tuto volnost */
  pulls: { slot: number; r: number }[];
  /** stálá síla (tíha) */
  load: number;
  force: number;
  acc: (y: Float64Array) => number;
  /** přidá suché tření (převod) */
  rub: (dry: number, hold: number) => void;
};

type Spec = { dry: number; hold: number; /** viskózní tření */ visc?: number; lo: number; hi: number; e: number };
/** volnost bez pohonu uvnitř: režimy stojí / jede / leží na dorazu */
class Rail {
  /** 0 stojí, ±1 jede s třením, 2 volně */
  dir: -1 | 0 | 1 | 2 = 2;
  rest: -1 | 0 | 1 = 0;
  lost = 0;
  private fast = 0;
  constructor(readonly d: Dof, readonly s: Spec) {}
  start(v0: number): void {
    this.dir = this.s.dry || this.s.hold ? (v0 ? (Math.sign(v0) as 1 | -1) : 0) : 2;
  }
  acc(v: number): number {
    return !this.dir || this.rest ? 0 : (this.d.force - (this.dir === 2 ? 0 : this.dir * this.s.dry) - (this.s.visc ?? 0) * v) / this.d.m;
  }
  look(y: Float64Array, to: number[]): void {
    const { s, d } = this;
    const [x, v] = [y[d.ix], y[d.iv]];
    if (!this.dir || this.rest) return void to.push(this.rest > 0 ? 1 : s.hold - d.force, this.rest < 0 ? 1 : s.hold + d.force);
    if (this.dir === 2) return void to.push(x - s.lo, s.hi - x);
    to.push(this.dir * v, this.dir > 0 ? s.hi - x : x - s.lo);
  }
  fire(i: number, y: Float64Array): void {
    const { s, d } = this;
    const loose = !s.dry && !s.hold;
    if (!this.dir || this.rest) {
      this.rest = 0;
      this.dir = loose ? 2 : i ? -1 : 1;
      return;
    }
    const was = this.dir === 2 ? (i ? 1 : -1) : this.dir;
    const v = y[d.iv];
    this.fast = Math.max(this.fast, Math.abs(v));
    if (this.dir === 2 || i) {
      // doraz: odskok, při malé rychlosti zůstane ležet
      y[d.ix] = was > 0 ? s.hi : s.lo;
      const back = s.e * Math.abs(v) > 1e-3 * this.fast ? -s.e * v : 0;
      this.lost += 0.5 * d.m * (v * v - back * back);
      y[d.iv] = back;
      if (back) return void (this.dir = loose ? 2 : (-was as 1 | -1));
      this.rest = was;
      this.dir = loose ? 2 : 0;
      return;
    }
    y[d.iv] = 0;
    this.dir = was > 0 ? (-d.force > s.hold ? -1 : 0) : d.force > s.hold ? 1 : 0;
  }
}

export class Mech {
  readonly coords = new Map<string, Coord>();
  readonly dofs: Dof[] = [];
  readonly rails: Rail[] = [];
  constructor(readonly b: Board) {}

  /** jména výstupů tělesa; volá se, dokud se signály teprve sbírají */
  static names(b: Board, name: string, rot: boolean): void {
    for (const k of ["x", "v", "a"] as const) b.output(name, k, moveDim(rot, k));
  }
  coord(name: string, dof: Dof, r: number, off: number, rot: boolean): Coord {
    const at = (k: string) => this.b.find(name, `${name}.${k}`);
    const c: Coord = { name, dof, r, off, rot, x: at("x"), v: at("v"), a: at("a") };
    this.coords.set(name.toLowerCase(), c);
    const { val } = this.b;
    this.b.reads.push((y) => {
      val[c.x] = r * y[dof.ix] + off;
      val[c.v] = r * y[dof.iv];
    });
    return c;
  }
  /** nová volnost s vlastním pohybem */
  free(name: string, m: number, x0: number, v0: number, s: Spec): Dof {
    const { b } = this;
    const ix = b.state(x0, 1e-3);
    const iv = b.state(v0, 1e-2);
    const rail: Rail = new Rail({ name, ix, iv, m, pulls: [], load: 0, force: 0, acc: (y) => rail.acc(y[iv]), rub: (dry, hold) => ((rail.s.dry += dry), (rail.s.hold += hold)) }, { ...s });
    this.rails.push(rail);
    b.warm.push((y) => rail.start(y[iv]));
    b.rates.push((_t, y, dy) => {
      dy[ix] = y[iv];
      dy[iv] = rail.acc(y[iv]);
    });
    b.guards.push({ n: 2, look: (_t, y, to) => rail.look(y, to), fire: (i, _t, y) => rail.fire(i, y) });
    b.accounts.push({ name: tr("nárazy na doraz"), kind: "loss", at: () => rail.lost });
    const rub = b.meter(tr("tření"), "loss");
    b.rates.push((_t, y, dy) => void (dy[rub] = rail.s.dry * Math.abs(y[iv]) + (rail.s.visc ?? 0) * y[iv] ** 2));
    return this.add(rail.d);
  }
  add(d: Dof): Dof {
    this.dofs.push(d);
    return d;
  }
  at(who: string, name: string): Coord {
    const c = this.coords.get(name.toLowerCase());
    if (!c) throw new SysError(who, tr("těleso {0} neexistuje", name), this.coords.size ? tr("k dispozici je {0}", [...this.coords.values()].map((q) => q.name).slice(0, 8).join(", ")) : tr("nejdřív zadej hmotu, rotor, motor nebo válec"));
    return c;
  }
  /** síla na těleso (a opačně na druhé): hodnota se počítá jako signál `jméno.F` */
  private pull(e: { name: string }, a: Coord, c: Coord | null, needs: readonly number[], f: () => number): number {
    const slot = this.b.find(e.name, `${e.name}.F`);
    this.b.cell(e.name, needs, [slot], () => void (this.b.val[slot] = f()));
    a.dof.pulls.push({ slot, r: a.r });
    c?.dof.pulls.push({ slot, r: -c.r });
    return slot;
  }
  element(e: { name: string } & Exclude<MechEl, { k: "mass" | "gear" }>): void {
    const { b } = this;
    const { val } = b;
    if (e.k === "force") {
      const a = this.at(e.name, e.on);
      const v = b.arg(e.name, e.v);
      if (v.dim && v.dim !== (a.rot ? "Nm" : "N")) throw new SysError(e.name, tr("{0} je v {1}, ne v {2}", String(e.v), v.dim, a.rot ? "Nm" : "N"), tr("na sílu signál převeď zesílením nebo regulátorem"));
      const s = this.pull(e, a, null, v.needs, v.get);
      const w = b.meter(tr("vnější síly"), "in");
      b.rates.push((_t, _y, dy) => void (dy[w] = val[s] * val[a.v]));
      return;
    }
    const [a, c] = [this.at(e.name, e.a), e.b === undefined ? null : this.at(e.name, e.b)];
    if (c && c.rot !== a.rot) throw new SysError(e.name, tr("{0} se otáčí a {1} posouvá", ...((a.rot ? [a.name, c.name] : [c.name, a.name]) as [string, string])), tr("spoj je převodem (pastorek, šroub, páka)"));
    const dx = () => val[a.x] - (c ? val[c.x] : 0);
    const dv = () => val[a.v] - (c ? val[c.v] : 0);
    const kept = (f: (x: number) => number) => b.accounts.push({ name: tr("pružiny"), kind: "stored", at: (y) => f(a.r * y[a.dof.ix] + a.off - (c ? c.r * y[c.dof.ix] + c.off : 0)) });
    const lost = (name: string, f: () => number) => {
      const w = b.meter(name, "loss");
      b.rates.push((_t, _y, dy) => void (dy[w] = f()));
    };
    if (e.k === "spring") {
      this.pull(e, a, c, [], () => e.pre - e.c * (dx() - e.x0));
      kept((x) => 0.5 * e.c * (x - e.x0) ** 2 - e.pre * (x - e.x0));
    } else if (e.k === "damper") {
      const s = this.pull(e, a, c, [], () => -e.c * dv() * (e.quad ? Math.abs(dv()) : 1));
      lost(tr("tlumiče"), () => -val[s] * dv());
    } else {
      const deep = (x: number) => Math.max(0, e.side * (x - e.at));
      const s = this.pull(e, a, c, [], () => {
        const p = deep(dx());
        return p ? -e.side * Math.max(0, e.c * p + e.d * e.side * dv()) : 0;
      });
      kept((x) => 0.5 * e.c * deep(x) ** 2);
      lost(tr("tlumiče"), () => (deep(dx()) ? -(val[s] + e.side * e.c * deep(dx())) * dv() : 0));
    }
  }
  /** po zapsání všech prvků: součty sil a zrychlení jako signály */
  close(): void {
    const { b } = this;
    for (const d of this.dofs) {
      const mine = [...this.coords.values()].filter((c) => c.dof === d);
      b.cell(mine[0].name, d.pulls.map((p) => p.slot), mine.map((c) => c.a), (_t, y) => {
        d.force = d.load + d.pulls.reduce((s, p) => s + p.r * b.val[p.slot], 0);
        const a = d.acc(y);
        for (const c of mine) b.val[c.a] = c.r * a;
      });
      b.accounts.push({ name: tr("pohyb"), kind: "stored", at: (y) => 0.5 * d.m * y[d.iv] ** 2 });
      if (d.load) b.accounts.push({ name: tr("poloha v tíži"), kind: "stored", at: (y) => -d.load * y[d.ix] });
    }
  }
}
/** hmoty, převody a na sobě závislá jména: od volností k tomu, co je na ně pevně připojené */
export function rigid(m: Mech, els: readonly El[]): void {
  const todo = els.filter((e): e is El & { k: "mass" | "gear" } => e.k === "mass" || e.k === "gear");
  for (const e of todo) if (e.k === "mass" && e.on === undefined) {
    if (!(e.m > 0)) throw new SysError(e.name, e.rot ? tr("chybí moment setrvačnosti") : tr("chybí hmotnost"), e.rot ? tr("napiš třeba 0,01 kgm2") : tr("napiš třeba 5 kg"));
    if (!(e.x0 >= e.lo && e.x0 <= e.hi)) throw new SysError(e.name, tr("počáteční poloha leží za dorazem"));
    const d = m.free(e.name, e.m, e.x0, e.v0, { dry: e.dry, hold: Math.max(e.hold, e.dry), lo: e.lo, hi: e.hi, e: e.e });
    d.load = -e.m * G * Math.sin(e.tilt);
    m.coord(e.name, d, 1, 0, e.rot);
  }
  let rest = todo.filter((e) => !m.coords.has(e.name.toLowerCase()));
  while (rest.length) {
    const ready = rest.filter((e) => m.coords.has((e.k === "gear" ? e.of : e.on!).toLowerCase()));
    if (!ready.length) m.at(rest[0].name, rest[0].k === "gear" ? rest[0].of : rest[0].on!);
    for (const e of ready) {
      const base = m.at(e.name, e.k === "gear" ? e.of : e.on!);
      if (e.k === "mass" && e.rot !== base.rot) throw new SysError(e.name, tr("posuvnou hmotu nejde pevně spojit s otočným tělesem"), tr("spoj je převodem (pastorek, šroub, páka)"));
      const r = e.k === "gear" ? e.r : 1;
      const c = m.coord(e.name, base.dof, base.r * r, base.off * r, e.rot);
      const d = base.dof;
      d.m += e.m * c.r ** 2;
      if (e.dry) d.rub(e.dry * Math.abs(c.r), (e.k === "mass" ? Math.max(e.hold, e.dry) : e.dry) * Math.abs(c.r));
      if (e.k === "mass" && e.tilt) d.load -= e.m * G * Math.sin(e.tilt) * c.r;
      if (e.k === "mass" && (Number.isFinite(e.lo) || Number.isFinite(e.hi))) throw new SysError(e.name, tr("pevný doraz patří k tělesu, které se hýbe samo"), tr("použij pružný doraz: D = doraz {0} nad 100 mm tuhost 1e6 N/m", e.name));
    }
    rest = rest.filter((e) => !ready.includes(e));
  }
}
