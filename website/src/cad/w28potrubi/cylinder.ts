/** Vlna 28, SI28-02 – přímočarý hydraulický válec: síla, rychlost, průtok a výkon. Jednotky SI. */
import { cadLocale, tr } from "../i18n";
import type { Check } from "./flow";

export type CylIn = {
  /** píst a pístnice m */
  D: number;
  d: number;
  /** tlak a protitlak Pa */
  p: number;
  back?: number;
  /** průtok m³/s, nebo rychlost vysouvání m/s */
  q?: number;
  v?: number;
  stroke?: number;
  /** účinnost síly (tření těsnění) */
  eta?: number;
  /** síla, kterou má válec vyvinout N */
  need?: { f: number; pull: boolean };
};
export type Way = { area: number; force: number; v?: number; time?: number; /** průtok odcházející z druhé strany */ back?: number; power?: number };
export type CylOut = { out: Way; in: Way; q?: number; /** hydraulický příkon Pa·m³/s */ hydraulic?: number; checks: Check[]; notes: string[]; needP?: number };

export function solveCylinder(c: CylIn): CylOut {
  const notes: string[] = [];
  const checks: Check[] = [];
  if (!(c.d < c.D)) throw new Error(tr("hydraulika: pístnice musí být tenčí než píst"));
  const A = (Math.PI * c.D ** 2) / 4;
  const B = A - (Math.PI * c.d ** 2) / 4;
  const eta = c.eta ?? 1;
  if (c.eta === undefined) notes.push(tr("účinnost nezadána – síla je bez tření těsnění, skutečná bývá o 5–10 % menší"));
  const back = c.back ?? 0;
  if (c.back === undefined) notes.push(tr("protitlak nezadán, počítá se 0 bar"));
  const q = c.q ?? (c.v !== undefined ? c.v * A : undefined);
  if (q === undefined) notes.push(tr("průtok ani rychlost nezadány – rychlost, čas a výkon se nepočítají"));
  const way = (a: number, b: number): Way => {
    const force = eta * c.p * a - back * b;
    const v = q === undefined ? undefined : q / a;
    return { area: a, force, ...(v === undefined ? {} : { v, back: v * b, power: Math.max(0, force) * v, ...(c.stroke ? { time: c.stroke / v } : {}) }) };
  };
  const r: CylOut = { out: way(A, B), in: way(B, A), ...(q === undefined ? {} : { q, hydraulic: q * c.p }), checks, notes };
  for (const [w, t] of [[r.out, tr("vysouvání")], [r.in, tr("zasouvání")]] as const) if (w.force <= 0) checks.push({ id: "loss", state: "bad", text: tr("{0}: protitlak je silnější než tlak, válec se nepohne", t) });
  if (c.need) {
    const w = c.need.pull ? r.in : r.out;
    const o = c.need.pull ? A : B;
    r.needP = (c.need.f + back * o) / (eta * w.area);
    const kn = (x: number) => (x / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 2 });
    const t = c.need.pull ? tr("zasouvání") : tr("vysouvání");
    checks.push(w.force >= c.need.f
      ? { id: "loss", state: "ok", text: tr("{0}: síla {1} kN stačí na {2} kN", t, kn(w.force), kn(c.need.f)) }
      : { id: "loss", state: "bad", text: tr("{0}: síla {1} kN nestačí na {2} kN; je potřeba tlak {3} bar nebo větší píst", t, kn(w.force), kn(c.need.f), Math.ceil(r.needP / 1e5)) });
  }
  const vmax = Math.max(r.out.v ?? 0, r.in.v ?? 0);
  if (vmax > 0.5) checks.push({ id: "speed", state: "warn", text: tr("rychlost pístu {0} m/s je nad 0,5 m/s, kterou snesou běžná těsnění – ověřte v katalogu válce a počítejte s tlumením v koncích", vmax.toLocaleString(cadLocale(), { maximumFractionDigits: 2 })) });
  return r;
}
