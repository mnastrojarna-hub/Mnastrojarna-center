/**
 * TR28-02 – co nastavit na ohýbačce: délka polotovaru, odpružení, prodloužení, ztenčení. Odpružení a ztenčení jsou ODHADY,
 * vlastní zkouška má přednost.
 *
 * Zdroje:
 * - odpružení: klasická teorie (moment při odlehčení = moment při ohýbání), Al-Qureshi a Russo 2002 podle přehledu
 *   Zhan a kol. 2016, https://eprints.whiterose.ac.uk/103638/ . Tamtéž: odpružení roste s úhlem téměř přímo úměrně a tato
 *   teorie bez zpevnění ho PODHODNOCUJE (ve srovnání článku nejméně ze všech). Pro tenkou stěnu: M = 4·rm²·s·Re,
 *   I = π·rm³·s, změna křivosti = M / (E·I) = 4·Re / (π·E·rm).
 * - ztenčení a prodloužení vnější stěny: poměrné protažení D / (2·R) („Elongation % = 0,5 × OD / CLR“, ztenčení asi 3/4
 *   protažení – Tube Form Solutions, Basic Tube Bending Guide, https://www.scribd.com/doc/314596439/Basic-Tube-Bending-Guide).
 *   Se zachováním objemu vyjde s / (1 + D/2R), pro R = 1,5·D stejně jako ona poučka (25 %).
 */
import type { MassSource } from "../mass-model";
import { mechOf } from "../w28pevnost/material";
import type { LraRow, Lra } from "./lra";
import { toLra } from "./lra";
import type { TubeSpec } from "./spec";
import { endShift } from "./ends";

export type Spring = { by: "test" | "material" | "none"; /** nastavit = k · úhel + c */ k: (R: number) => number; c: number; re?: number; E?: number; name?: string };
export function springOf(spec: Pick<TubeSpec, "sec" | "mach">, mat: MassSource): Spring {
  const t = spec.mach.sbTest;
  if (t.length) {
    // jedna zkouška = poměr, víc zkoušek = přímka nejmenších čtverců (naměřeno → nastaveno)
    if (t.length === 1 || Math.max(...t.map((x) => x[1])) - Math.min(...t.map((x) => x[1])) < 1e-6) {
      const k = t.reduce((s, x) => s + x[0] / x[1], 0) / t.length;
      return { by: "test", k: () => k, c: 0 };
    }
    const n = t.length;
    const [mx, my] = [t.reduce((s, x) => s + x[1], 0) / n, t.reduce((s, x) => s + x[0], 0) / n];
    const k = t.reduce((s, x) => s + (x[1] - mx) * (x[0] - my), 0) / t.reduce((s, x) => s + (x[1] - mx) ** 2, 0);
    return { by: "test", k: () => k, c: my - k * mx };
  }
  const m = mechOf(mat);
  if (!m?.re || spec.sec.kind !== "round" || !(spec.sec.t > 0)) return { by: "none", k: () => 1, c: 0 };
  const dk = (4 * m.re) / (Math.PI * m.E * ((spec.sec.w - spec.sec.t) / 2));
  // oblouk drží délku: úhel ∝ křivost; při stejném segmentu R je nastavený úhel / hotový = 1 / (1 − R·Δκ)
  return { by: "material", k: (R) => 1 / (1 - Math.min(0.5, R * dk)), c: 0, re: m.re, E: m.E, name: m.name };
}
export const setAngle = (s: Spring, w: Pick<LraRow, "a" | "R">) => s.k(w.R) * w.a + s.c;

export type Bender = { lra: Lra; /** délka osy mezi konci dráhy */ axis: number; /** posun konců proti dráze (šikmý řez, výřez, lem) */ ends: [number, number]; /** hotová trubka v ose, špička ke špičce */ part: number; /** o kolik se oblouky při ohýbání prodlouží */ grow: number; /** délka polotovaru včetně přídavků */ blank: number; /** posuvy od konce polotovaru */ feed: Lra; spring: Spring };
export function benderOf(spec: TubeSpec, mat: MassSource): Bender {
  const lra = toLra(spec.path);
  const ends: [number, number] = [endShift(spec, "a"), endShift(spec, "b")];
  const arcs = lra.rows.reduce((s, r) => s + (r.R * r.a * Math.PI) / 180, 0);
  const grow = (arcs * spec.mach.stretch) / 100;
  const part = spec.path.length + ends[0] + ends[1];
  const A = ends[0] + spec.mach.allowA;
  const B = ends[1] + spec.mach.allowB;
  const feed: Lra = lra.rows.length ? { rows: lra.rows.map((r, i) => (i ? r : { ...r, l: r.l + A })), last: lra.last + B } : { rows: [], last: lra.last + A + B };
  return { lra, axis: spec.path.length, ends, part, grow, blank: part - grow + spec.mach.allowA + spec.mach.allowB, feed, spring: springOf(spec, mat) };
}
/** odhad stěny v ohybu: vnější a vnitřní strana */
export const wallAt = (size: number, t: number, R: number) => ({ out: t / (1 + size / (2 * R)), in: t / Math.max(0.05, 1 - size / (2 * R)), elong: size / (2 * R) });
