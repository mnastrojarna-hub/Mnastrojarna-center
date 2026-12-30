/** průměry, kterým drsnost předepisuje model – výkres pro ně drsnost nenavrhuje */
import { holeDrillD } from "../hole-spec";
import type { CadDoc } from "../types";

export const modelRaDias = (doc: Pick<CadDoc, "features" | "functional">): number[] =>
  (doc.functional ?? []).flatMap((m) => {
    if (m.kind !== "spec" || !m.ra) return [];
    const f = m.feature ? doc.features.find((x) => x.id === m.feature) : undefined;
    return f?.type === "hole" ? [holeDrillD(f)] : m.geom?.t === "cyl" ? [2 * m.geom.r] : [];
  });

/** díry, které kóta skupiny („2× Ø10“) popisuje také, ale v modelu mají jinou toleranci nebo žádnou – popis pak toleranci nedostane */
export function mixedGroup(doc: Pick<CadDoc, "features" | "functional">, t: { source: string; tol: string }): string[] {
  const names = t.source.split(", ");
  if (names.length < 2) return [];
  return names.filter((n) => {
    const f = doc.features.find((x) => x.name === n && x.type === "hole");
    return f && !doc.functional?.some((m) => m.kind === "functional" && m.feature === f.id && m.tol === t.tol);
  });
}
/** „Díra 1 H6, Díra 2 –“ */
export const groupTols = (doc: Pick<CadDoc, "features" | "functional">, source: string): string =>
  source.split(", ").map((n) => {
    const f = doc.features.find((x) => x.name === n && x.type === "hole");
    return `${n} ${doc.functional?.find((m) => m.kind === "functional" && f && m.feature === f.id)?.tol ?? "–"}`;
  }).join(", ");
