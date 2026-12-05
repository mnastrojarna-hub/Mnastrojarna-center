/** Čísla vadných ploch a hran přesné kontroly do protokolu (Q-B06, A2) – čistý modul bez jádra. */
import { tr } from "./i18n";

/** „plochy F3, F7 · hrany E12, E15“ – prázdné, když čísla nejsou */
export function badIdsText(x: { badFaceIds?: number[]; badEdgeIds?: number[] }): string {
  const f = (x.badFaceIds ?? []).map((i) => `F${i}`).join(", ");
  const e = (x.badEdgeIds ?? []).map((i) => `E${i}`).join(", ");
  return [f && tr("plochy {0}", f), e && tr("hrany {0}", e)].filter(Boolean).join(" · ");
}
