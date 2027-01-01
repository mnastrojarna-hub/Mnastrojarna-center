/** Vlna 28, MO28-08 – zadání (příkaz nebo panel) → požadavek jádra; plochy dodá volající (pravidlo, výběr). */
import type { StrengthReq } from "./job";
import type { Mech } from "./material";
import { hasLoads, type Rule, type StrengthCmd } from "./parse";

export function strengthReq(cmd: StrengthCmd, m: Mech, faces: (rule: Rule) => number[]): StrengthReq {
  return {
    mat: { E: m.E, nu: m.nu, rho: m.rho, alpha: m.alpha },
    supports: [...cmd.fixed.map((r) => ({ faces: faces(r) })), ...cmd.slide.map((r) => ({ faces: faces(r), slide: true }))],
    loads: hasLoads(cmd)
      ? {
          force: cmd.force.map((q) => ({ faces: faces(q.rule), f: q.f })),
          pressure: cmd.pressure.map((q) => ({ faces: faces(q.rule), p: q.p })),
          moment: cmd.moment.map((q) => ({ faces: faces(q.rule), m: [q.m[0] * 1000, q.m[1] * 1000, q.m[2] * 1000] })),
          ...(cmd.accel ? { accel: cmd.accel } : {}),
          ...(cmd.spin ? { spin: { p: cmd.spin.p, d: cmd.spin.d, w: (cmd.spin.rpm * 2 * Math.PI) / 60 } } : {}),
          ...(cmd.blades?.length && cmd.spin ? { pull: cmd.blades.map((q) => ({ faces: faces(q.rule), count: q.count, f: (q.count * q.kg * q.r * ((cmd.spin!.rpm * 2 * Math.PI) / 60) ** 2) / 1000 })) } : {}),
          ...(cmd.dT ? { dT: cmd.dT } : {}),
        }
      : null,
    ...(cmd.modes ? { modes: cmd.modes } : {}),
    ...(cmd.size ? { size: cmd.size } : {}),
  };
}
