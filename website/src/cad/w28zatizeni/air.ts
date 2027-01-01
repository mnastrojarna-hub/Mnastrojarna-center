/**
 * LT28-13 – vzdušné síly vyváženého letounu: úhel náběhu a výškovka, při kterých letoun nese zadaný násobek tíhy bez klopení.
 * Táž vírová mříž a moment trupu jako u součinitelů (LT28-08); výsledkem jsou síly na pásy ploch v osách modelu.
 */
import { tr } from "../i18n";
import { munk, bodyOf, isa } from "../w28drak/aero";
import { planform, RAD, type Craft, type V3 } from "../w28drak/craft";
import { lattice, Vlm, type Loads, type Strip } from "../w28drak/vlm";

export type AirStrip = { surf: string; side: 1 | -1; /** přes trup */ inner: boolean; at: V3; half: number; /** N */ f: V3; /** N·m k bodu `at` */ m: V3; /** cl·c [m] */ load: number };
export type Air = { alpha: number; de: number; CL: number; strips: AirStrip[]; /** svislá síla celého letounu kolmo k proudu [N] */ lift: number; tail: number; clTop: number; ok: boolean; trimmed: boolean };

const kept = new Map<string, Vlm>();
/** největší místní součinitel vztlaku kolmo k šípu, po který se počítá s přilehlým prouděním */
export const CL_TOP = 1.2;
/** mez výchylky, po kterou mříž platí */
const DE_TOP = 15;

/** `V` = EAS m/s, `L` = požadovaná svislá síla N, `cg` v mm */
export function balanced(c: Craft, cg: V3, V: number, h: number, L: number): Air {
  const wing = c.surfs.find((s) => s.kind === "wing")!;
  const pf = planform(c, wing);
  const air = isa(h);
  const mach = V / Math.sqrt(air.rho / 1.225) / air.a;
  if (!(mach < 0.95)) throw new Error(tr("zatížení: rychlost {0} m/s dává Machovo číslo {1}; počítá se jen podzvuk do 0,95", Math.round(V), mach.toFixed(2)));
  const key = JSON.stringify([c.text, cg, +mach.toFixed(4)]);
  let v = kept.get(key);
  if (!v) {
    v = new Vlm(lattice(c, cg, { S: pf.area, b: pf.span, c: pf.mac }, 24, 8), mach);
    if (kept.size > 7) kept.delete(kept.keys().next().value!);
    kept.set(key, v);
  }
  const { S, c: mac, strips } = v.L;
  const q = 0.5 * 1.225 * V * V;
  const body = bodyOf(c);
  const kb = body ? (munk(body.len / body.d) * body.vol) / (S * mac) : 0;
  const zero = Object.fromEntries(c.ctrls.map((x) => [x.id, 0]));
  const el = c.ctrls.filter((x) => x.kind === "elevator");
  const run = (a: number, d: number): Loads => {
    const r = v.solve({ alpha: a, beta: 0, p: 0, q: 0, r: 0, defl: { ...zero, ...Object.fromEntries(el.map((x) => [x.id, d])) } });
    return { ...r, Cm: r.Cm + kb * Math.sin(2 * a * RAD) };
  };
  const CL = L / (q * S);
  let [a, d] = [2, 0];
  let r = run(a, d);
  for (let i = 0; i < 12; i++) {
    const [ra, rd] = [run(a + 0.5, d), el.length ? run(a, d + 1) : null];
    const [la, ma] = [(ra.CL - r.CL) / 0.5, (ra.Cm - r.Cm) / 0.5];
    const [ld, md] = rd ? [rd.CL - r.CL, rd.Cm - r.Cm] : [0, 1];
    const [e1, e2] = [CL - r.CL, rd ? -r.Cm : 0];
    const D = la * md - ld * ma;
    const [da, dd] = [(e1 * md - ld * e2) / D, rd ? (la * e2 - ma * e1) / D : 0];
    a += da;
    d += dd;
    r = run(a, d);
    if (Math.abs(da) + Math.abs(dd) < 1e-7) break;
  }
  if (!(Math.abs(a) < 30)) throw new Error(tr("zatížení: vztlaku CL {0} letoun v rozsahu do 30° nedosáhne; zvětši rychlost", CL.toFixed(2)));
  const up = (f: V3) => f[2] * Math.cos(a * RAD) - f[0] * Math.sin(a * RAD);
  const s: AirStrip[] = strips.map((t: Strip, i) => ({
    surf: t.surf, side: t.side, inner: t.inner, at: t.c4, half: t.ds / 2, f: r.strip[i].map((x) => x * q) as V3, m: r.torque[i].map((x) => x * q) as V3, load: r.cl[i] * t.chord,
  }));
  const clTop = Math.max(...strips.map((t, i) => (t.surf === "wing" && !t.inner ? Math.abs(r.cl[i]) / t.cosL ** 2 : 0)));
  return {
    alpha: a, de: d, CL: r.CL, strips: s, lift: s.reduce((x, t) => x + up(t.f), 0), tail: s.reduce((x, t) => x + (t.surf === "htail" ? up(t.f) : 0), 0), clTop,
    ok: clTop <= CL_TOP && Math.abs(d) <= DE_TOP, trimmed: el.length > 0,
  };
}
