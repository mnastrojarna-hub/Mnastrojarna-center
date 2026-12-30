/** Vlna 28, SI28-03 – zadání (příkaz nebo okno) → požadavek jádra; plochy dodá volající (pravidlo, výběr). */
import { tr } from "../i18n";
import type { Mech } from "../w28pevnost/material";
import type { Rule } from "../w28pevnost/parse";
import { strengthReq } from "../w28pevnost/request";
import type { HeatReq } from "./job";
import type { Therm } from "./material";
import { isRest, type HeatCmd } from "./parse";
import type { Bound } from "./solve";

export const START = 20;
/** zadání, které si odporuje – věta pro uživatele, ne chyba programu */
export class HeatInput extends Error {}
export type Prepared = { req: HeatReq; /** plochy podmínek v pořadí zadání */ faces: number[][]; /** plochy bez podmínky = izolované */ bare: number };

export function heatReq(cmd: HeatCmd, th: Therm, mech: Mech | null, count: number, faces: (rule: Rule) => number[]): Prepared {
  const list = cmd.bounds.map((b) => (isRest(b.rule) ? [] : faces(b.rule)));
  const used = new Set(list.flat());
  const rest = Array.from({ length: count }, (_, i) => i).filter((i) => !used.has(i));
  const nRest = cmd.bounds.filter((b) => isRest(b.rule)).length;
  if (nRest > 1) throw new HeatInput(tr("teplo: slovo ostatní smí být v zadání jen jednou"));
  if (nRest && !rest.length) throw new HeatInput(tr("teplo: žádná plocha na „ostatní“ nezbyla – všechny už podmínku mají"));
  const all = cmd.bounds.map((b, i) => (isRest(b.rule) ? rest : list[i]));
  const kinds = new Map<number, string>();
  cmd.bounds.forEach((b, i) => {
    for (const f of all[i]) {
      const was = kinds.get(f);
      // tok a proudění na jedné ploše smějí být spolu (slunce a vzduch), daná teplota jen sama
      if (was && (was === "temp" || b.kind === "temp" || was === b.kind)) throw new HeatInput(tr("teplo: plocha F{0} je v zadání dvakrát", f + 1));
      kinds.set(f, b.kind);
    }
  });
  const bounds = cmd.bounds.map((b, i): Bound => {
    const F = { faces: all[i] };
    return b.kind === "temp" ? { kind: "temp", ...F, t: b.t } : b.kind === "flux" ? { kind: "flux", ...F, q: b.q * 1e-6 } : b.kind === "power" ? { kind: "power", ...F, p: b.p } : { kind: "conv", ...F, h: b.h * 1e-6, t: b.t };
  });
  let stress: HeatReq["stress"];
  if (cmd.stress && mech) {
    if (cmd.stress.free) stress = { mat: { E: mech.E, nu: mech.nu, rho: mech.rho, alpha: mech.alpha }, supports: [], loads: {}, free: true };
    else {
      const q = strengthReq(cmd.stress.cmd, mech, faces);
      stress = { mat: q.mat, supports: q.supports, loads: q.loads ?? {}, free: false };
    }
  }
  return {
    req: {
      mat: { k: th.lambda / 1000, rc: th.rho * 1e-9 * th.c },
      bounds,
      source: cmd.source ?? 0,
      ...(cmd.time ? { time: cmd.time } : {}),
      start: cmd.start ?? START,
      ...(stress ? { stress } : {}),
      ...(cmd.size ? { size: cmd.size } : {}),
    },
    faces: all,
    bare: count - new Set(all.flat()).size,
  };
}
