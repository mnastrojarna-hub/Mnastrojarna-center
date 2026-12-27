/** Technická podmínka na víc plochách (vlna 27, N19-19a): první plocha je v `face`, další v `also`; dohledání po změně modelu jde po plochách. */
import type { FunctionalMark } from "../types";

const SEP = "\u0001";

/** každá další plocha jako samostatná značka (jen pro dohledání ploch) */
export const expandAlso = (ms: readonly FunctionalMark[]): FunctionalMark[] =>
  ms.flatMap((m) => {
    if (!m.also?.length) return [m];
    const { also, ...first } = m;
    return [first, ...also.map((a, i) => ({ id: `${m.id}${SEP}${i}`, kind: m.kind, text: m.text, ...a }))];
  });

/** zpět do jedné značky */
export function collapseAlso(ms: readonly FunctionalMark[]): FunctionalMark[] {
  const out: FunctionalMark[] = [];
  for (const m of ms) {
    const id = m.id.split(SEP)[0];
    const first = m.id === id ? undefined : out.find((x) => x.id === id);
    if (!first) out.push({ ...m });
    else (first.also ??= []).push({ face: m.face, ...(m.geom ? { geom: m.geom } : {}), ...(m.print ? { print: m.print } : {}), ...(m.rev ? { rev: m.rev } : {}) });
  }
  return out;
}

/** všechny plochy podmínky */
export const facesOf = (m: FunctionalMark): Pick<FunctionalMark, "face" | "geom">[] => (m.face ? [{ face: m.face, ...(m.geom ? { geom: m.geom } : {}) }, ...(m.also ?? [])] : []);
