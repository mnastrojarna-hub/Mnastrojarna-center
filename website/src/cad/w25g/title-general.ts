/**
 * Vlna 28 (BD28-14): obecná tolerance a drsnost dílu (`tolerance obecná ISO 2768-fH Ra 1,6`) platí i pro razítko výkresu.
 * Dřív nový list dostal výchozí hodnoty z Nastavení firmy, i když je díl měl určené jinak – výkres si s modelem odporoval.
 */
import type { CadDoc } from "../types";
import { confirmTitleKeys, isUnconfirmedDefault } from "./title-defaults";

const KEYS = [["tol", "tolerance"], ["ra", "roughness"]] as const;

/** hodnoty razítka podle dílu: co díl určuje, přebije výchozí hodnotu z Nastavení */
export function withGeneral<M extends Record<string, unknown>>(meta: M, doc: Pick<CadDoc, "mbd">): M {
  const g = doc.mbd?.general;
  if (!g) return meta;
  const m: Record<string, unknown> = { ...meta };
  for (const [from, to] of KEYS)
    if (g[from]) {
      m[to] = g[from];
      confirmTitleKeys(m, [to]);
    }
  return m as M;
}

/** po změně obecné tolerance dílu: buňky, které list vyplnil sám z Nastavení a nikdo je nepotvrdil, převezmou údaj dílu */
export function sheetsWithGeneral(doc: CadDoc): CadDoc {
  const g = doc.mbd?.general;
  if (!g || !doc.drawings?.length) return doc;
  let hit = false;
  const drawings = doc.drawings.map((s) => {
    const m: Record<string, unknown> = { ...(s.meta ?? {}) };
    const l = KEYS.filter(([from, to]) => g[from] && (isUnconfirmedDefault(m, to) || !m[to]) && m[to] !== g[from]);
    if (!l.length) return s;
    hit = true;
    for (const [from, to] of l) m[to] = g[from];
    confirmTitleKeys(m, l.map(([, to]) => to));
    return { ...s, meta: m };
  });
  return hit ? { ...doc, drawings } : doc;
}
