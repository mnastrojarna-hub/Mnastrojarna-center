/**
 * LT28-29: řada děr prořízlých drážkou (kolejnice sedadel, lišta s T drážkou). Ve směru osy zbudou z každé díry jen dva oblouky,
 * proto ji popis děr přeskočí; výkres pak dostal pro každou díru samostatnou kótu středu od kraje (32 kót přes sebe).
 * Tady se z oblouků seberou středy řady; polohy okótuje výkres stejně jako u celých děr („31× 25 (=775)“).
 */
import type { Vec2 } from "../types";
import type { ViewEnt } from "../drawing";

/** středy aspoň `min` shodných neúplných děr o poloměru `r` v pohledu (každá ≥ 2 viditelné oblouky), jinak [] */
export function openBoreCentres(ents: readonly ViewEnt[], r: number, min = 3): Vec2[] {
  const found: { c: Vec2; n: number; da: number }[] = [];
  for (const e of ents) {
    if (e.t !== "arc" || e.hidden || Math.abs(e.r - r) > 0.01) continue;
    const g = found.find((x) => Math.hypot(x.c[0] - e.c[0], x.c[1] - e.c[1]) < 0.01);
    if (g) {
      g.n++;
      g.da += Math.abs(e.da);
    } else found.push({ c: e.c, n: 1, da: Math.abs(e.da) });
  }
  const open = found.filter((x) => x.n >= 2 && x.da < 2 * Math.PI - 0.01);
  return open.length >= min ? open.map((x) => x.c) : [];
}
