/**
 * Vlna 28, LT28-09 – odhad nejistoty: každý součinitel se změní o svou nejistotu, vyvážený let a kmity se spočítají znovu a rozdíly
 * se složí odmocninou součtu čtverců. Nejistotu dodá zdroj součinitelů (LT28-08), jinak platí výchozí odhad.
 */
import { noteBug } from "../w28hlaseni/quiet";
import { FlightError } from "./plane";
import type { Coef, Plane } from "./plane";
import { linearize, modesOf, type Mode } from "./modes";
import { trim, type Trim, type Want } from "./trim";
import type { Env } from "./body";

/** výchozí poměrná nejistota: sklony sil a účinnost kormidel 10 %, tlumení a křížové derivace 25 % */
export const UNSURE: Partial<Record<Coef, number>> = {
  CLa: 0.05, CD0: 0.1, CDk: 0.1, Cma: 0.1, Cmde: 0.1, Cmq: 0.25, Cmad: 0.25, CYb: 0.1, Clb: 0.2, Cnb: 0.1, Clp: 0.15, Cnr: 0.25, Clr: 0.25, Cnp: 0.25, Clda: 0.15, Cndr: 0.15,
};
export type Spread = { alpha: number; e: number; thr: number; /** poměrná nejistota periody a doby na poloviční výchylku, podle pořadí kmitů */ modes: { period?: number; half: number }[] };
export function spreadOf(p: Plane, env: Env, want: Want, t0: Trim, m0: readonly Mode[]): Spread {
  const u = { ...UNSURE, ...p.aero.unsure };
  const sum = { alpha: 0, e: 0, thr: 0, modes: m0.map(() => ({ p: 0, h: 0 })) };
  for (const k of Object.keys(u) as Coef[]) {
    const d = u[k]!;
    if (!d || !p.aero.sets.some((s) => s.c[k])) continue;
    const q: Plane = { ...p, ctrls: {}, aero: { ...p.aero, sets: p.aero.sets.map((s) => ({ ...s, c: { ...s.c, [k]: (s.c[k] ?? 0) * (1 + d) } })) } };
    try {
      const t = trim(q, env, want);
      sum.alpha += (t.alpha - t0.alpha) ** 2;
      sum.e += (t.u.e - t0.u.e) ** 2;
      sum.thr += (t.u.thr - t0.u.thr) ** 2;
      const m = modesOf(linearize(t), t.V);
      m0.forEach((a, i) => {
        const b = m.find((x) => x.name === a.name);
        if (!b) return;
        if (a.period && b.period) sum.modes[i].p += (b.period / a.period - 1) ** 2;
        // rychlost útlumu, ne její převrácená hodnota: kolem nuly by doba utekla do nekonečna
        sum.modes[i].h += (b.l.re / a.l.re - 1) ** 2;
      });
    } catch (e) {
      // s takovou odchylkou letadlo vyvážit nejde (plný plyn) – do odhadu se nepočítá
      if (!(e instanceof FlightError)) noteBug(e, "flight.spread");
    }
  }
  return { alpha: Math.sqrt(sum.alpha), e: Math.sqrt(sum.e), thr: Math.sqrt(sum.thr), modes: sum.modes.map((m, i) => ({ ...(m0[i].period ? { period: Math.sqrt(m.p) } : {}), half: Math.sqrt(m.h) })) };
}
