/**
 * Vlna 28, LT28-06 – hydraulické a pneumatické válce a vlastní modely v soustavě. Tlaky, ventily a píst počítá tatáž síť jako
 * příkazy hydraulika a pneumatika (LT28-02, 03); sem patří jen vazba: signál řídí ventil a síla zátěže působí přímo na píst.
 */
import { tr } from "../i18n";
import type { OilNet } from "../w28hydro/net";
import { build as buildOil, checkSpec as checkOil } from "../w28hydro/sim";
import { PATM } from "../w28pneu/air";
import type { AirNet } from "../w28pneu/net";
import { area, type Ram } from "../w28pneu/ram";
import { build as buildAir, checkSpec as checkAir } from "../w28pneu/sim";
import { centerOf, IN, OUT, type Center, type Spool } from "../w28pneu/spool";
import type { Board } from "./board";
import type { Dof, Mech } from "./mech";
import { SysError, type El, type PlantEl } from "./model";

type Cyl = { name: string } & Extract<PlantEl, { k: "hydro" | "pneu" }>;
export function nameCylinder(b: Board, e: Cyl): void {
  b.output(e.name, "pa", "Pa");
  b.output(e.name, "pb", "Pa");
  b.output(e.name, "ps", "Pa");
  b.output(e.name, "F", "N");
}
/** válce na společném zdroji v jedné síti */
export function addCylinders(b: Board, mech: Mech, all: readonly Cyl[]): void {
  const first = all[0];
  for (const e of all) {
    try {
      if (e.k === "hydro") checkOil(e.c);
      else checkAir(e.c);
    } catch (x) {
      throw new SysError(e.name, (x as Error).message);
    }
    if (!(e.x0 >= 0 && e.x0 <= e.c.stroke)) throw new SysError(e.name, tr("počáteční poloha leží mimo zdvih"));
  }
  const cmd = new Map(all.map((e) => [e, b.arg(e.name, e.u).get]));
  const common = (e: Cyl) => ({ side: "in" as const, from: e.x0 });
  const p =
    first.k === "hydro"
      ? buildOil(all.flatMap((e) => (e.k === "hydro" ? [{ spec: e.c, ...common(e), ...(e.c.servo ? { drive: cmd.get(e) } : {}) }] : [])), first.s, first.oil)
      : buildAir(all.flatMap((e) => (e.k === "pneu" ? [{ spec: e.c, ...common(e), ...(e.prop ? { drive: cmd.get(e) } : {}) }] : [])), first.s, undefined, {});
  const net: OilNet | AirNet = p.net;
  const off = b.y0.length;
  const n = net.y0.length;
  net.y0.forEach((v, i) => {
    b.state(v, net.scale[i], false);
    if (net.idle.has(i)) b.idle.add(off + i);
  });
  const sub = (y: Float64Array) => y.subarray(off, off + n);
  const src = "src" in p && first.k === "hydro" ? p.src : (p as { sup: number }).sup;
  const cyls: { slot: Record<"pa" | "pb" | "ps" | "F", number>; a: number; b: number; A: number; B: number }[] = [];
  all.forEach((e, i) => {
    const q = p.cyl[i];
    const sl = net.slides[q.slide];
    const { a: A, b: B } = area(e.c);
    const slot = Object.fromEntries((["pa", "pb", "ps", "F"] as const).map((k) => [k, b.find(e.name, `${e.name}.${k}`)])) as Record<"pa" | "pb" | "ps" | "F", number>;
    cyls.push({ slot, a: q.a, b: q.b, A, B: e.c.spring ? 0 : B });
    const d: Dof = {
      name: e.name, ix: off + sl.i, iv: off + sl.i + 1, m: sl.s.m, pulls: [], load: 0, force: 0,
      acc: (y) => sl.acc(net.force(q.slide, sub(y)), sl.dir ? y[off + sl.i + 1] : 0),
      rub: (dry, hold) => {
        sl.s.slideOut += dry;
        sl.s.slideIn += dry;
        sl.s.holdOut += hold;
        sl.s.holdIn += hold;
      },
    };
    net.push(q.slide, () => d.force);
    // hmota přidaná převody a tělesy se započte, až když jsou zapsané všechny
    b.warm.push(() => void (sl.s.m = d.m));
    mech.add(d);
    mech.coord(e.name, d, 1, 0, false);
    const rub = b.meter(tr("tření"), "loss");
    b.rates.push((_t, y, dy) => {
      const v = sl.dir ? y[d.iv] : 0;
      dy[rub] = Math.abs(v) * (v > 0 ? sl.s.slideOut : sl.s.slideIn) + (sl.s.visc ?? 0) * v * v;
    });
    b.accounts.push({ name: tr("nárazy na doraz"), kind: "loss", at: () => sl.hits.reduce((s, h) => s + 0.5 * sl.s.m * h.v ** 2, 0) });
    const sp = (e.c as Ram).spring;
    b.accounts.push({ name: tr("okolní tlak na pístnici"), kind: "stored", at: (y) => PATM * (sp ? A : A - B) * y[d.ix] });
    if (sp) b.accounts.push({ name: tr("pružiny"), kind: "stored", at: (y) => sp.f0 * y[d.ix] + ((sp.f1 - sp.f0) * y[d.ix] ** 2) / (2 * e.c.stroke) });
    if (!("prop" in e && e.prop) && !(e.k === "hydro" && e.c.servo)) valve(b, q.spool, cmd.get(e)!, e.c.valve.center);
  });
  b.reads.push((y) => {
    net.read(sub(y));
    for (const c of cyls) {
      const g = [c.a, c.b, src].map((k) => net.nodes[k].p - PATM);
      b.val[c.slot.pa] = g[0];
      b.val[c.slot.pb] = g[1];
      b.val[c.slot.ps] = g[2];
      b.val[c.slot.F] = g[0] * c.A - g[1] * c.B;
    }
  });
  b.rates.push((t, y, dy) => net.rhs(t, sub(y), sub(dy)));
  const count = net.guards(0, sub(Float64Array.from(b.y0))).length;
  b.guards.push({ n: count, look: (t, y, to) => void to.push(...net.guards(t, sub(y))), fire: (i, t, y) => void net.fire(i, t, sub(y)) });
  // zlomy uvnitř sítě: konec přestavení ventilu
  b.breaks.push((t) => net.next(t));

  const own = (f: (y: Float64Array) => number) => (y: Float64Array) => f(sub(y));
  if (first.k === "hydro") {
    const oil = net as OilNet;
    const put = (name: string, kind: "in" | "loss", ...m: string[]) => b.accounts.push({ name, kind, at: own((y) => m.reduce((s, k) => s + oil.spent(k, y), 0)) });
    put(tr("pohon čerpadla"), "in", "shaft");
    put(tr("ztráty čerpadla"), "loss", "shaft", "pump");
    put(tr("přepouštěcí ventil"), "loss", "relief");
    put(tr("škrcení ve ventilu a vedení"), "loss", "valve", "choke", "line", "leak");
    b.accounts.push({ name: tr("stlačený olej"), kind: "stored", at: own((y) => oil.energy(y)) });
  } else {
    const air = net as AirNet;
    const q = p as { src: number; atm: number };
    const gone = (k: number) => own((y) => y[air.nodes[k].i + 1]);
    b.accounts.push({ name: tr("stlačený vzduch ze zdroje"), kind: "in", at: (y) => -gone(q.src)(y) });
    b.accounts.push({ name: tr("vzduch vypuštěný ven"), kind: "loss", at: gone(q.atm) });
    b.accounts.push({ name: tr("teplo stěnami"), kind: "loss", at: own((y) => -y[air.warmth]) });
    b.accounts.push({ name: tr("vzduch v objemech"), kind: "stored", at: own((y) => air.nodes.reduce((s, m) => s + (m.fixed ? 0 : y[m.i + 1]), 0)) });
  }
}
/** ventil s polohami: povel nad 0,5 vysouvá, pod −0,5 zasouvá, mezi tím střední poloha; bez střední polohy rozhoduje 0,5 */
function valve(b: Board, spool: Spool, cmd: () => number, center: Center | undefined): void {
  const want = (): -1 | 0 | 1 => (cmd() > 0.5 ? 1 : center && cmd() > -0.5 ? 0 : -1);
  const path = (k: -1 | 0 | 1) => (k > 0 ? OUT : k < 0 ? IN : centerOf(center!));
  let now = want();
  b.warm.push(() => spool.set(-1e9, path((now = want()))));
  b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(want() === now ? 1 : -1), fire: (_i, t) => spool.set(t, path((now = want()))) });
}

/** vlastní model: výstupy jsou signály, sílu na těleso z nich dělá prvek síla */
export function addModel(b: Board, e: El & { k: "model" }, m: ReturnType<(El & { k: "model" })["make"]>): void {
  const q = e.in.map((a) => b.arg(e.name, a));
  const at = m.y0.map((v, i) => b.state(v, m.scale[i], !m.coarse));
  const i0 = at[0] ?? 0;
  const sub = (y: Float64Array) => y.subarray(i0, i0 + at.length);
  const slots = m.outputs.map((o) => b.find(e.name, `${e.name}.${o.key}`));
  const to = new Float64Array(slots.length);
  const u = () => q.map((a) => a.get());
  const due = (key: string) => m.direct === true || (!!m.direct && m.direct.includes(key));
  const all = m.outputs.map((o, i) => ({ i, slot: slots[i], direct: due(o.key) }));
  for (const direct of [false, true]) {
    const mine = all.filter((o) => o.direct === direct);
    if (!mine.length) continue;
    b.cell(e.name, direct ? q.flatMap((a) => a.needs) : [], mine.map((o) => o.slot), (t, y) => {
      m.out(t, sub(y), u(), to);
      for (const o of mine) b.val[o.slot] = to[o.i];
    });
  }
  b.rates.push((t, y, dy) => m.rate(t, sub(y), u(), sub(dy)));
  if (m.guards) {
    const n = m.guards(0, m.y0, q.map(() => 0)).length;
    b.guards.push({ n, look: (t, y, out) => void out.push(...m.guards!(t, sub(y), u())), fire: (i, t, y) => m.fire?.(i, t, sub(y), u()) });
  }
  if (m.power) {
    const [i, l] = [b.meter(e.name, "in"), b.meter(e.name, "loss")];
    b.rates.push((t, y, dy) => {
      const p = m.power!(t, sub(y), u());
      dy[i] = p.in;
      dy[l] = p.loss;
    });
  }
  if (m.energy) b.accounts.push({ name: e.name, kind: "stored", at: (y) => m.energy!(sub(y)) });
}
