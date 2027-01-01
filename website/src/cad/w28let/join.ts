/**
 * Vlna 28 – spojka mezi tabulkou součinitelů (LT28-08, formát `mcad-aero/1`) a letem. Bere jen data, proto na ní nezávisí žádný modul draku.
 * Sada pro let se bere od úhlu `at`: vztlak a momenty přímkou, odpor parabolou přes spolehlivé řádky tabulky.
 * Příčné derivace se s úhlem náběhu mění (šípové křídlo asi 8 % na stupeň), proto se berou ze všech řádků tabulky (`tab`).
 * Derivace podle α̇ (CLad, Cmad) jsou ze zpoždění srázu na ocasní ploše (`lag`); bez něj nulové a krátký kmit tlumí o něco méně.
 * Rozdíl znamének je jediný: tabulka má kladné křidélko „klonění vpravo“, let „pravé křidélko dolů“, tady se otočí.
 */
import { tr } from "../i18n";
import { FlightError, RAD, type Aero, type AeroPoint, type Coef, type Ctrl, type CtrlId, type V3 } from "./plane";

type Six = { CL: number; CD: number; CY: number; Cl: number; Cm: number; Cn: number };
type D = { a: Six; b: Six; p: Six; q: Six; r: Six; ctrl: Record<string, Six> };
type Row = Six & { alpha: number; CDi: number; reliable: boolean; d: D };
/** část tabulky součinitelů, kterou let potřebuje: délky v m, úhly ve °, derivace na radián */
export type AeroSource = {
  format: string; mach: number; beta: number; defl: Record<string, number>;
  S: number; b: number; c: number; ref: readonly number[];
  rows: readonly (Pick<Row, "alpha" | "CL" | "CDi" | "reliable"> & { d?: D })[]; at: Row; cd0: number;
  limits: { alpha: readonly number[] | null; lift?: readonly number[] | null; korn?: readonly [number, number] };
  lag?: { CLad: number; Cmad: number } | null;
  controls: readonly { id: string; kind: string; min: number; max: number }[];
  /** rozdíl sklonu vztlaku proti hrubší síti % */
  grid: number; reliable: boolean;
};
const KIND: Record<string, CtrlId> = { elevator: "e", aileron: "a", rudder: "r", flap: "f" };
const SIDE = ["CY", "Cl", "Cn"] as const;
/** příčné derivace jednoho řádku tabulky v pojmech letu */
function lateral(d: D, controls: AeroSource["controls"]): Partial<Record<Coef, number>> {
  const c: Partial<Record<Coef, number>> = {};
  const add = (k: string, v: number) => void (c[k as Coef] = (c[k as Coef] ?? 0) + v);
  for (const n of SIDE) {
    for (const k of ["b", "p", "r"] as const) add(`${n}${k}`, d[k][n]);
    for (const q of controls) {
      const id = KIND[q.kind];
      if ((id === "a" || id === "r") && d.ctrl[q.id]) add(`${n}d${id}`, id === "a" ? -d.ctrl[q.id][n] : d.ctrl[q.id][n]);
    }
  }
  return c;
}
/** nejmenší čtverce y = k0 + k1·x + k2·x² */
function parabola(x: readonly number[], y: readonly number[]): [number, number, number] {
  const S = (p: number) => x.reduce((s, v) => s + v ** p, 0);
  const T = (p: number) => x.reduce((s, v, i) => s + y[i] * v ** p, 0);
  const A = [0, 1, 2].map((i) => [S(i), S(i + 1), S(i + 2), T(i)]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) {
    const k = A[j][i] / A[i][i];
    for (let q = i; q < 4; q++) A[j][q] -= k * A[i][q];
  }
  return [0, 1, 2].map((i) => A[i][3] / A[i][i]) as [number, number, number];
}
/** jedna tabulka = jedno Machovo číslo; `rate` = rychlost přestavení kormidel °/s, kterou tabulka nezná */
export function joinAero(tables: readonly AeroSource[], rate = 60): { aero: Aero; ctrls: Partial<Record<CtrlId, Ctrl>>; reliable: boolean } {
  const ts = [...tables].sort((a, b) => a.mach - b.mach);
  const t0 = ts[0];
  if (!t0) throw new FlightError(tr("chybí součinitele letadla"));
  const off = (a: number, b: number) => Math.abs(a - b) > 1e-6 * Math.abs(b);
  for (const t of ts) {
    if (t.format !== "mcad-aero/1") throw new FlightError(tr("tabulku součinitelů ve formátu „{0}“ neznám", t.format));
    if (t.beta !== 0) throw new FlightError(tr("tabulka součinitelů musí být bez vybočení"), tr("spočítej ji znovu s vybočením 0"));
    if (off(t.S, t0.S) || off(t.b, t0.b) || off(t.c, t0.c) || t.ref.some((v, i) => Math.abs(v - t0.ref[i]) > 1e-6)) throw new FlightError(tr("tabulky součinitelů mají různou vztažnou plochu nebo bod"));
  }
  const sets = ts.map((t): AeroPoint => {
    const d = t.at.d;
    const c = lateral(d, t.controls);
    const add = (k: string, v: number) => void (c[k as Coef] = (c[k as Coef] ?? 0) + v);
    for (const n of ["CL", "Cm"] as const) {
      add(`${n}a`, d.a[n]);
      add(`${n}0`, t.at[n] - d.a[n] * t.at.alpha * RAD);
      add(`${n}q`, d.q[n]);
      for (const q of t.controls) {
        const id = KIND[q.kind];
        const by = d.ctrl[q.id];
        if ((id !== "e" && id !== "f") || !by) continue;
        add(`${n}d${id}`, by[n]);
        // tabulka je od výchylky zadané v draku, let od nuly
        add(`${n}0`, -by[n] * (t.defl[q.id] ?? 0) * RAD);
      }
    }
    if (t.lag) Object.assign(c, { CLad: t.lag.CLad, Cmad: t.lag.Cmad });
    const ok = [t.limits.lift, t.limits.alpha].find((q) => q && q[1] > q[0]);
    // parabola odporu jen z úhlů, kde proud drží; Mach nad kritickým na tom nic nemění
    const good = t.rows.filter((r) => (ok ? r.alpha >= ok[0] - 1e-9 && r.alpha <= ok[1] + 1e-9 : r.reliable));
    const use = good.length >= 3 ? good : t.rows;
    if (use.length < 3) throw new FlightError(tr("tabulka součinitelů má málo úhlů náběhu, potřebuje aspoň tři"));
    const [k0, k1, k2] = parabola(use.map((r) => r.CL), use.map((r) => r.CDi));
    Object.assign(c, { CD0: t.cd0 + k0, CDk1: k1, CDk: k2 });
    const lim = ok ?? [Math.min(...t.rows.map((r) => r.alpha)), Math.max(...t.rows.map((r) => r.alpha))];
    const side = t.rows.every((r) => r.d) ? t.rows.map((r) => lateral(r.d!, t.controls)) : null;
    const tab = side && side.length > 1 ? { a: t.rows.map((r) => r.alpha * RAD), c: Object.fromEntries(Object.keys(side[0]).map((k) => [k, side.map((q) => q[k as Coef] ?? 0)])) } : null;
    return { M: t.mach, alpha: [lim[0] * RAD, lim[1] * RAD], c, ...(tab ? { tab } : {}) };
  });
  const ctrls: Partial<Record<CtrlId, Ctrl>> = {};
  for (const q of t0.controls) {
    const id = KIND[q.kind];
    if (!id) continue;
    const [lo, hi] = id === "a" ? [-q.max, -q.min] : [q.min, q.max];
    // víc ploch na jednom řídidle: společný rozsah je ten užší
    const was = ctrls[id];
    ctrls[id] = { min: Math.max(lo * RAD, was?.min ?? -Infinity), max: Math.min(hi * RAD, was?.max ?? Infinity), rate: rate * RAD };
  }
  const grid = Math.max(...ts.map((t) => Math.abs(t.grid))) / 100;
  return {
    aero: { S: t0.S, b: t0.b, c: t0.c, ref: [t0.ref[0], t0.ref[1], t0.ref[2]] as V3, axes: 0, sets, beta: 10 * RAD, defl: 15 * RAD, clean: true, ...(t0.limits.korn ? { korn: t0.limits.korn } : {}), unsure: { CDdf: 0.5, CDg: 0.5, CLa: Math.max(0.04, grid), CD0: 0.3 } },
    ctrls,
    reliable: ts.every((t) => t.reliable),
  };
}
