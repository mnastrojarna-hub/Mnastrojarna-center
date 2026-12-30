/**
 * Vlna 28 (MO28-48): podélně říznutá ramena, vzpěry a žebra v kruhovém poli se nešrafují (ISO 128-3), stejně jako prvek Žebro.
 * Který prvek je rameno, ví jen postup dílu: přidané vysunutí, kvádr nebo šablonování opakované kruhovým polem. Jestli ho řez
 * vede podél, rozhodne až jeho tvar (`lengthwise`). Čisté funkce bez jádra.
 */
import type { CadDoc, Feature } from "../types";

const adds = (f: Feature | undefined): boolean => !!f && !f.suppressed && (f.type === "rib" || ((f.type === "extrude" || f.type === "box" || f.type === "loft") && (f.mode === "add" || f.mode === "new") && !("thin" in f && f.thin)));

/** prvky, které na dílu dělají žebra a ramena (žebra, zdroje kruhových polí a ta pole) */
export function strutIds(doc: CadDoc): Set<string> {
  const out = new Set<string>();
  if (doc.kind === "assembly") return out;
  const by = new Map(doc.features.map((f) => [f.id, f]));
  for (const f of doc.features) if (f.type === "rib" && !f.suppressed) out.add(f.id);
  for (const f of doc.features) {
    if (f.suppressed || f.type !== "pattern") continue;
    const src = f.featureIds?.length ? f.featureIds : [f.featureId];
    if (f.kind === "circular" ? f.count > 1 && src.every((id) => adds(by.get(id))) : src.every((id) => out.has(id))) for (const id of [...src, f.id]) out.add(id);
  }
  return out;
}

/** dokument bez žeber a ramen (null = díl je nemá) */
export function withoutStruts(doc: CadDoc): CadDoc | null {
  const ids = strutIds(doc);
  if (!ids.size) return null;
  return { ...doc, features: doc.features.map((f) => (ids.has(f.id) ? { ...f, suppressed: true } : f)) };
}

/** řez vede podél ramene: kolmo k rovině řezu je rameno tenké, v rovině aspoň jedním směrem dlouhé */
export const lengthwise = (across: number, u: number, v: number): boolean => Math.max(u, v) >= 3 * across && Math.min(u, v) >= 1.2 * across;
